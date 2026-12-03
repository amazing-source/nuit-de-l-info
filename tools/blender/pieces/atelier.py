"""Outils communs aux modèles du musée, faits dans Blender en ligne de commande (Blender 5.2).

Chaque pièce a son script dans ce dossier. Il construit le modèle avec de vraies formes (biseaux, perçages,
courbes), cuit l'occlusion ambiante dans les couleurs des sommets, exporte un .glb compressé pour le site
et rend une image d'aperçu à regarder avant d'intégrer le modèle.

  blender -b --factory-startup --python-exit-code 1 -P tools/blender/pieces/grille_pain.py -- \
      --out public/models/grille-pain.glb --apercu apercu.png
"""
import argparse
import math
import sys

import bmesh
import bpy
from mathutils import Vector

# Les trois couleurs du musée, en valeurs linéaires (Blender) : papier #f2efe9, encre #0d0d10, signal #ff5a1f.
IVOIRE = (0.888, 0.863, 0.815, 1.0)
ENCRE = (0.012, 0.012, 0.016, 1.0)
SIGNAL = (1.0, 0.102, 0.014, 1.0)


def arguments():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--out", required=True, help="chemin du .glb produit")
    p.add_argument("--apercu", help="chemin d'une image PNG d'aperçu")
    p.add_argument("--echantillons", type=int, default=48)
    return p.parse_args(argv)


def vider():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def matiere(nom, couleur, rugosite=0.5, metal=0.0, emission=0.0):
    """Une matière simple. Sa couleur est multipliée par l'occlusion cuite dans les sommets (attribut « AO »)."""
    m = bpy.data.materials.new(nom)
    arbre = m.node_tree
    bsdf = arbre.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rugosite
    bsdf.inputs["Metallic"].default_value = metal
    ombre = arbre.nodes.new("ShaderNodeVertexColor")
    ombre.layer_name = "AO"
    melange = arbre.nodes.new("ShaderNodeMix")
    melange.data_type = "RGBA"
    melange.blend_type = "MULTIPLY"
    melange.inputs[0].default_value = 1.0
    melange.inputs[6].default_value = couleur
    arbre.links.new(ombre.outputs["Color"], melange.inputs[7])
    arbre.links.new(melange.outputs[2], bsdf.inputs["Base Color"])
    if emission:
        bsdf.inputs["Emission Color"].default_value = couleur
        bsdf.inputs["Emission Strength"].default_value = emission
    return m


def activer(objet):
    for autre in bpy.context.view_layer.objects:
        if autre is not None:
            autre.select_set(autre is objet)
    bpy.context.view_layer.objects.active = objet


def appliquer(objet):
    """Applique tous les modificateurs de l'objet."""
    activer(objet)
    for modificateur in list(objet.modifiers):
        bpy.ops.object.modifier_apply(modifier=modificateur.name)


def biseauter(objet, largeur, segments=4, angle=40):
    if largeur <= 0:
        return
    m = objet.modifiers.new("Biseau", "BEVEL")
    m.width = largeur
    m.segments = segments
    m.limit_method = "ANGLE"
    m.angle_limit = math.radians(angle)
    appliquer(objet)


def lisser(objet, angle=40):
    activer(objet)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))


def finir(objet, mat, biseau=0.0, segments=4, rotation=None):
    if rotation:
        objet.rotation_euler = rotation
    activer(objet)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    biseauter(objet, biseau, segments)
    lisser(objet)
    if mat:
        objet.data.materials.append(mat)
    return objet


def boite(nom, taille, position, mat=None, biseau=0.0, segments=4, rotation=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=position)
    objet = bpy.context.active_object
    objet.name = nom
    objet.scale = taille
    return finir(objet, mat, biseau, segments, rotation)


def cylindre(nom, rayon, hauteur, position, mat=None, biseau=0.0, segments=3, rotation=None, cotes=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=cotes, radius=rayon, depth=hauteur, location=position)
    objet = bpy.context.active_object
    objet.name = nom
    return finir(objet, mat, biseau, segments, rotation)


def sphere(nom, rayon, position, mat=None, echelle=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=rayon, location=position)
    objet = bpy.context.active_object
    objet.name = nom
    objet.scale = echelle
    return finir(objet, mat)


def tube(nom, points, rayon, mat=None):
    """Un tube qui suit une courbe lisse passant près des points donnés."""
    courbe = bpy.data.curves.new(nom, "CURVE")
    courbe.dimensions = "3D"
    courbe.bevel_depth = rayon
    courbe.bevel_resolution = 6
    courbe.resolution_u = 16
    courbe.use_fill_caps = True
    trace = courbe.splines.new("NURBS")
    trace.points.add(len(points) - 1)
    for point, (x, y, z) in zip(trace.points, points):
        point.co = (x, y, z, 1)
    trace.use_endpoint_u = True
    trace.order_u = min(4, len(points))
    objet = bpy.data.objects.new(nom, courbe)
    bpy.context.scene.collection.objects.link(objet)
    activer(objet)
    bpy.ops.object.convert(target="MESH")
    objet = bpy.context.active_object
    lisser(objet, 60)
    if mat:
        objet.data.materials.append(mat)
    return objet


def percer(objet, outil):
    """Enlève la forme de l'outil dans l'objet. Les parois creusées prennent la matière de l'outil."""
    m = objet.modifiers.new("Percer", "BOOLEAN")
    m.operation = "DIFFERENCE"
    m.object = outil
    m.solver = "EXACT"
    m.material_mode = "TRANSFER"
    appliquer(objet)
    bpy.data.objects.remove(outil, do_unlink=True)
    bpy.context.view_layer.update()
    lisser(objet)


def densifier(objet, longueur):
    """Coupe les grandes faces : l'occlusion est cuite par sommet, il en faut assez pour un dégradé propre."""
    bm = bmesh.new()
    bm.from_mesh(objet.data)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    for _ in range(6):
        longues = [e for e in bm.edges if e.calc_length() > longueur]
        if not longues:
            break
        bmesh.ops.subdivide_edges(bm, edges=longues, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(objet.data)
    bm.free()
    objet.data.update()


def maillages():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def cuire_occlusion(longueur=0.012, echantillons=48):
    """Cuit l'occlusion ambiante de toute la scène dans l'attribut de couleur « AO » de chaque maillage."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = echantillons
    for objet in maillages():
        densifier(objet, longueur)
        couleurs = objet.data.color_attributes
        attribut = couleurs.get("AO") or couleurs.new("AO", "BYTE_COLOR", "CORNER")
        couleurs.active_color = attribut
        couleurs.render_color_index = list(couleurs).index(attribut)
    for objet in maillages():
        activer(objet)
        bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    print(f"[atelier] occlusion cuite sur {len(maillages())} maillages")


def boite_englobante():
    mini = Vector((1e9, 1e9, 1e9))
    maxi = Vector((-1e9, -1e9, -1e9))
    for objet in maillages():
        for coin in objet.bound_box:
            point = objet.matrix_world @ Vector(coin)
            mini = Vector(map(min, mini, point))
            maxi = Vector(map(max, maxi, point))
    return mini, maxi


def compter():
    return sum(len(o.data.loop_triangles) if o.data.loop_triangles else sum(len(p.vertices) - 2 for p in o.data.polygons) for o in maillages())


def exporter(chemin):
    bpy.ops.export_scene.gltf(
        filepath=chemin,
        export_format="GLB",
        export_apply=True,
        export_vertex_color="ACTIVE",
        export_cameras=False,
        export_lights=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"[atelier] {chemin} : {compter()} triangles")


def rendre_apercu(chemin, taille=900, echantillons=48, vue=(0.75, -1.0, 0.5)):
    """Une image du modèle dans une lumière proche de celle du musée : fond sombre, lumière du dessus, un contre-jour orange.

    `vue` : d'où regarde la caméra (le devant du modèle est du côté -Y, le haut est +Z).
    On peut appeler la fonction plusieurs fois, avec des vues différentes.
    """
    scene = bpy.context.scene
    for ancien in [o for o in scene.objects if o.type in {'CAMERA', 'LIGHT'}]:
        bpy.data.objects.remove(ancien, do_unlink=True)
    mini, maxi = boite_englobante()
    centre = (mini + maxi) / 2
    rayon = (maxi - mini).length / 2

    camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    scene.collection.objects.link(camera)
    camera.data.lens = 70
    direction = Vector(vue).normalized()
    camera.location = centre + direction * rayon * 3.3
    camera.rotation_euler = (centre - camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera

    def lampe(nom, position, energie, taille_lampe, couleur=(1, 1, 1)):
        data = bpy.data.lights.new(nom, "AREA")
        data.energy = energie
        data.size = taille_lampe
        data.color = couleur
        objet = bpy.data.objects.new(nom, data)
        objet.location = centre + Vector(position) * rayon
        objet.rotation_euler = (centre - objet.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(objet)

    watts = 330 * rayon * rayon
    lampe("Dessus", (0.6, -0.8, 3.0), watts, rayon * 3)
    lampe("Cote", (-3.0, -1.5, 1.0), watts * 0.35, rayon * 3)
    lampe("Contre", (2.5, 2.5, 1.2), watts * 0.5, rayon * 2, (1.0, 0.45, 0.2))

    monde = bpy.data.worlds.new("Reserve")
    scene.world = monde
    fond = monde.node_tree.nodes["Background"]
    fond.inputs["Color"].default_value = (0.004, 0.004, 0.006, 1)
    fond.inputs["Strength"].default_value = 1.0

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = echantillons
    scene.cycles.use_denoising = True
    scene.render.resolution_x = taille
    scene.render.resolution_y = taille
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = chemin
    bpy.ops.render.render(write_still=True)
    print(f"[atelier] aperçu : {chemin}")
