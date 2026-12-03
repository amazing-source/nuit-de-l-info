"""Cuit l'éclairage d'une scène dans des textures et exporte un GLB léger pour le web.

Les lumières sont calculées une fois par Cycles, puis affichées par un matériau "unlit"
(KHR_materials_unlit = MeshBasicMaterial dans three.js) : le rendu coûte presque zéro au navigateur.

Utilisation (Blender 5.2, voir docs/ASSETS-3D.md) :
  # une scène Blender (ses lumières sont utilisées)
  blender -b scene.blend --factory-startup --python-exit-code 1 -P tools/blender/bake.py -- --out public/models/scene.glb
  # un modèle .glb / .gltf (par exemple généré par IA) ; sans lumière, un éclairage studio est ajouté
  blender -b --factory-startup --python-exit-code 1 -P tools/blender/bake.py -- --in modele.glb --out public/models/modele.glb --clean --decimate 0.5

Options : --res 1024 (taille des textures), --samples 64, --device CPU|ONEAPI|CUDA|OPTIX|HIP,
          --compress none|draco|meshopt, --clean (fusion des sommets doublons), --decimate 0.0-1.0.
"""
import argparse
import math
import os
import sys
import tempfile
import time

import bpy


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser(prog="bake.py")
    p.add_argument("--in", dest="src", help=".glb ou .gltf à importer (sinon : la scène ouverte)")
    p.add_argument("--out", required=True, help="chemin du .glb produit")
    p.add_argument("--res", type=int, default=1024)
    p.add_argument("--samples", type=int, default=64)
    p.add_argument("--device", default="CPU", choices=["CPU", "ONEAPI", "CUDA", "OPTIX", "HIP"])
    p.add_argument("--compress", default="none", choices=["none", "draco", "meshopt"])
    p.add_argument("--clean", action="store_true")
    p.add_argument("--decimate", type=float, default=1.0)
    return p.parse_args(argv)


def inside_project(value, extensions):
    """Refuse un chemin qui sort du dossier où la commande est lancée, ou qui n'a pas la bonne extension."""
    root = os.path.realpath(os.getcwd())
    path = os.path.realpath(os.path.join(root, value))
    if not path.startswith(root + os.sep) or not path.lower().endswith(extensions):
        raise SystemExit(f"[bake] chemin refusé : {value} (attendu : un fichier {' ou '.join(extensions)} dans {root})")
    return path


def select_only(objects, active=None):
    for o in bpy.context.view_layer.objects:
        o.select_set(o in objects)
    bpy.context.view_layer.objects.active = active or (objects[0] if objects else None)


def ensure_lighting(scene):
    """Ajoute un soleil et un ciel doux si la scène n'a aucune lumière."""
    if any(o.type == "LIGHT" for o in scene.objects):
        return
    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 3.0
    sun_data.angle = math.radians(8)  # ombres légèrement douces
    sun = bpy.data.objects.new("Sun", sun_data)
    sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(35))
    scene.collection.objects.link(sun)
    scene.world = scene.world or bpy.data.worlds.new("World")
    bg = scene.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.75, 0.8, 0.9, 1)
    bg.inputs["Strength"].default_value = 0.8
    print("[bake] aucune lumière trouvée : soleil + ciel ajoutés")


def prepare_mesh(ob, args):
    # Mesh propre à cet objet, pour ne pas écrire les UV de cuisson dans un mesh partagé.
    if ob.data.users > 1:
        ob.data = ob.data.copy()
    select_only([ob])
    if ob.parent:
        bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    for mod in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if args.clean:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.remove_doubles(threshold=0.0001)
        bpy.ops.mesh.delete_loose()
        bpy.ops.object.mode_set(mode="OBJECT")
    if args.decimate < 1.0:
        dec = ob.modifiers.new("Decimate", "DECIMATE")
        dec.ratio = args.decimate
        bpy.ops.object.modifier_apply(modifier=dec.name)
    # Un modifier "geometry nodes" appliqué peut laisser un emplacement de matériau vide.
    bpy.ops.object.material_slot_remove_unused()

    me = ob.data
    if me.uv_layers.active:
        me.uv_layers.active.active_render = True  # les textures d'origine gardent leurs UV
    bake_uv = me.uv_layers.new(name="BakeUV")
    me.uv_layers.active = bake_uv  # la cuisson écrit dans l'UV actif
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)  # en radians
    bpy.ops.object.mode_set(mode="OBJECT")


def attach_bake_image(ob, res):
    img = bpy.data.images.new(f"{ob.name}_bake", res, res, alpha=False)
    if not ob.material_slots:
        ob.data.materials.append(bpy.data.materials.new(f"{ob.name}_mat"))
    for slot in ob.material_slots:
        if slot.material is None:
            slot.material = bpy.data.materials.new(f"{ob.name}_mat")
        # Copie propre à l'objet : chaque objet cuit dans sa propre image.
        slot.material = slot.material.copy()
        nt = slot.material.node_tree
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        for n in nt.nodes:
            n.select = False
        tex.select = True
        nt.nodes.active = tex  # la cible de cuisson est le nœud image actif
    return img


def swap_to_unlit(ob, img):
    mat = bpy.data.materials.new(f"{ob.name}_baked")
    nt = mat.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.uv_map = "BakeUV"
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    bg = nt.nodes.new("ShaderNodeBackground")  # exporté en KHR_materials_unlit
    nt.links.new(uv.outputs["UV"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], nt.nodes["Material Output"].inputs["Surface"])
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    for layer in [l for l in ob.data.uv_layers if l.name != "BakeUV"]:
        ob.data.uv_layers.remove(layer)


def main():
    args = parse_args()
    # Les chemins sont vérifiés avant tout travail : inutile de cuire pendant des minutes pour refuser à la fin.
    out = inside_project(args.out, (".glb",))
    src = inside_project(args.src, (".glb", ".gltf")) if args.src else None
    start = time.perf_counter()
    scene = bpy.context.scene

    if args.src:
        for ob in list(bpy.data.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.ops.import_scene.gltf(filepath=src)

    meshes = [o for o in scene.objects if o.type == "MESH" and o.visible_get()]
    if not meshes:
        sys.exit("[bake] aucun mesh visible dans la scène")
    ensure_lighting(scene)

    for ob in meshes:
        prepare_mesh(ob, args)
    images = {ob.name: attach_bake_image(ob, args.res) for ob in meshes}

    scene.render.engine = "CYCLES"
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = False
    if args.device != "CPU":
        # Réglage pour cette session seulement : rien n'est enregistré dans les préférences.
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = args.device
        prefs.refresh_devices()
        for d in prefs.devices:
            d.use = d.type == args.device
        scene.cycles.device = "GPU"

    select_only(meshes)
    t = time.perf_counter()
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT", "COLOR"}, margin=4, use_clear=True)
    print(f"[bake] cuisson de {len(meshes)} objet(s) en {time.perf_counter() - t:.1f} s")

    tmp = tempfile.mkdtemp(prefix="bake_")
    for name, img in images.items():
        img.filepath_raw = os.path.join(tmp, f"{name}_bake.png")
        img.file_format = "PNG"
        img.save()
    for ob in meshes:
        swap_to_unlit(ob, images[ob.name])

    os.makedirs(os.path.dirname(out), exist_ok=True)
    select_only(meshes)
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_image_format="WEBP",
        export_lights=False,
        export_cameras=False,
        export_draco_mesh_compression_enable=args.compress == "draco",
        export_meshopt_compression_enable=args.compress == "meshopt",
    )
    print(f"[bake] {out} : {os.path.getsize(out) / 1024:.0f} Ko, total {time.perf_counter() - start:.1f} s")


main()
