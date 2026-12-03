"""2033, le grille-pain qu'on se transmet : un grille-pain deux fentes, quatre vis apparentes, son tournevis posé à côté."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from atelier import ENCRE, IVOIRE, SIGNAL, arguments, boite, cuire_occlusion, cylindre, exporter, matiere, percer, rendre_apercu, tube, vider  # noqa: E402

args = arguments()
vider()

email = matiere("Email ivoire", IVOIRE, rugosite=0.3)
sombre = matiere("Sombre", ENCRE, rugosite=0.55)
orange = matiere("Orange", SIGNAL, rugosite=0.42, emission=0.6)
acier = matiere("Acier", (0.55, 0.55, 0.57, 1), rugosite=0.3, metal=1.0)
mie = matiere("Mie", (0.78, 0.58, 0.33, 1), rugosite=0.95)
croute = matiere("Croute", (0.33, 0.16, 0.05, 1), rugosite=0.85)

# Dimensions réelles d'un grille-pain deux fentes, en mètres.
L, P, H = 0.30, 0.17, 0.185
PIED = 0.03

# Le corps, aux arêtes très arrondies, percé de deux fentes.
corps = boite("Corps", (L, P, H), (0, 0, PIED + H / 2), email, biseau=0.042, segments=12)
for y in (-0.036, 0.036):
    fente = boite("Fente", (0.212, 0.03, 0.16), (0, y, PIED + H - 0.05), sombre, biseau=0.01, segments=4)
    percer(corps, fente)
# La glissière du levier, sur le petit côté.
glissiere = boite("Glissiere", (0.02, 0.014, 0.1), (L / 2, 0, PIED + 0.095), sombre, biseau=0.005, segments=3)
percer(corps, glissiere)

# Le socle, en retrait, et ses quatre pieds.
boite("Socle", (L - 0.03, P - 0.03, 0.02), (0, 0, PIED - 0.008), sombre, biseau=0.006, segments=3)
for x in (-0.11, 0.11):
    for y in (-0.055, 0.055):
        cylindre("Pied", 0.013, 0.014, (x, y, 0.007), sombre, biseau=0.003)

# Deux tartines qui dépassent.
# Deux tartines qui dépassent : une croûte arrondie, et la mie qui affleure sur chaque face.
for y, z in ((-0.036, 0.02), (0.036, 0.034)):
    boite("Croute", (0.122, 0.017, 0.124), (0, y, PIED + H - 0.03 + z), croute, biseau=0.0083, segments=6)
    boite("Mie", (0.104, 0.0185, 0.106), (0, y, PIED + H - 0.03 + z), mie, biseau=0.009, segments=5)

# Le levier et le bouton de réglage.
boite("Levier", (0.034, 0.05, 0.02), (L / 2 + 0.014, 0, PIED + 0.125), orange, biseau=0.008, segments=5)
cylindre("Bouton", 0.024, 0.016, (0.085, -P / 2 - 0.007, PIED + 0.058), orange, biseau=0.004, rotation=(math.pi / 2, 0, 0))
boite("Repere", (0.004, 0.004, 0.016), (0.085, -P / 2 - 0.0155, PIED + 0.066), sombre)

# Quatre vis apparentes, fendues : tout se démonte avec un seul tournevis.
for x in (-0.095, 0.095):
    for z in (0.064, 0.156):
        if x > 0 and z < 0.1:
            continue  # la place du bouton
        cylindre("Vis", 0.0085, 0.006, (x, -P / 2 - 0.002, PIED + z), orange, biseau=0.0015, rotation=(math.pi / 2, 0, 0))
        boite("Fente de vis", (0.012, 0.003, 0.0022), (x, -P / 2 - 0.0052, PIED + z), sombre, rotation=(0, 0.6, 0))
# La quatrième vis est sortie : elle attend à côté du tournevis.
cylindre("Vis sortie", 0.0085, 0.006, (0.2, -0.17, 0.003), orange, biseau=0.0015)
cylindre("Filetage", 0.0032, 0.03, (0.2, -0.17, 0.018), acier)

# Le cordon, qui sort de l'arrière et s'enroule au sol, et sa prise.
tube(
    "Cordon",
    [(0, P / 2 - 0.005, 0.05), (0, P / 2 + 0.03, 0.045), (0.005, P / 2 + 0.07, 0.008), (0.06, P / 2 + 0.11, 0.005), (0.15, P / 2 + 0.09, 0.005), (0.2, P / 2 + 0.02, 0.005), (0.24, 0.02, 0.005)],
    0.0042,
    sombre,
)
boite("Prise", (0.03, 0.04, 0.022), (0.245, 0.0, 0.011), sombre, biseau=0.006, segments=4)
for x in (0.238, 0.252):
    cylindre("Broche", 0.0022, 0.02, (x, -0.03, 0.011), acier, rotation=(math.pi / 2, 0, 0))

# Le tournevis, posé devant.
angle = 0.5
dx, dy = math.cos(angle), math.sin(angle)
base = (-0.03, -0.19)
cylindre("Manche", 0.0135, 0.1, (base[0] - 0.05 * dx, base[1] - 0.05 * dy, 0.0135), orange, biseau=0.005, segments=5, rotation=(0, math.pi / 2, angle), cotes=10)
cylindre("Tige", 0.0033, 0.12, (base[0] + 0.06 * dx, base[1] + 0.06 * dy, 0.0135), acier, rotation=(0, math.pi / 2, angle))
boite("Lame", (0.014, 0.0075, 0.0016), (base[0] + 0.125 * dx, base[1] + 0.125 * dy, 0.0135), acier, rotation=(0, 0, angle))

cuire_occlusion(longueur=0.008, echantillons=args.echantillons)
exporter(args.out)
if args.apercu:
    rendre_apercu(args.apercu)
