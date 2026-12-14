# Seconda prova alla cieca dell'occhio locale (11/12 sera) con le foto vere della sessione delle pose e delle armature.
# Uso: python occhio-prova2.py <cartella delle foto> <modello> [modello...]
import sys, os, time
sys.path.insert(0, r"C:/Users/ASUS/coop-space/progetti/terra-bruciata/schermo")
import occhio
from PIL import Image
S = sys.argv.pop(1)  # cartella con le foto della sessione (s1, a_*, fp1...)
C = os.path.join(S, "cieca2")
def ritaglio(src, box, out):
    im = Image.open(os.path.join(S, src)); W, H = im.size
    c = im.crop((int(box[0]*W), int(box[1]*H), int(box[2]*W), int(box[3]*H))); c.thumbnail((640, 640)); c.save(os.path.join(C, out))
LATO = (0.36, 0.3, 0.66, 0.75); ARM = (0.45, 0.35, 0.55, 0.66); FP = (0.3, 0.3, 1, 1)
for f in ["s1", "s2", "s4", "s5"]: ritaglio(f + ".png", LATO, f + ".png")
for f in ["a_antisommossa", "a_militare", "a_fortuna", "a_rinforzata", "a_lamiera"]: ritaglio(f + ".png", ARM, f + ".png")
for f in ["fp1", "fp4"]: ritaglio(f + ".png", FP, f + ".png")
INCL = "A character holds a gun. Look only at the gun. Is the gun barrel level (horizontal) or clearly tilted upward? Answer LEVEL or UP."
VETRO = "Look at the character's head. Is the face covered by a large blue-grey glass visor? Answer YES or NO."
MAGLIA = "Look at the character's arms below the shoulders. Are they covered by a grey and dark grey checkerboard pattern (chain mail)? Answer YES or NO."
MANO = "Is there a gun held in the lower part of the image (first person view of a weapon)? Answer YES or NO."
D = [("s1", INCL, "UP"), ("s2", INCL, "LEVEL"), ("s4", INCL, "UP"), ("s5", INCL, "LEVEL"),
     ("a_antisommossa", VETRO, "YES"), ("a_militare", VETRO, "NO"), ("a_fortuna", VETRO, "NO"),
     ("a_rinforzata", MAGLIA, "YES"), ("a_lamiera", MAGLIA, "NO"), ("fp1", MANO, "YES"), ("fp4", MANO, "YES")]
voti = {}
for nome in sys.argv[1:]:
    m = occhio.Modello(nome)
    try:
        ok, t = 0, []
        for f, d, a in D:
            r, s, v, rss = m.chiedi(os.path.join(C, f + ".png"), d); t.append(s); ok += r == a
            voti.setdefault(f, []).append(r)
            print(f"  {nome} {f}: {r} (atteso {a}) {'OK' if r == a else 'NO'} {s:.1f}s", flush=True)
        print(f"== {nome}: {ok}/{len(D)}; caricamento {m.caricamento:.0f}s; {sum(t[1:])/(len(t)-1):.1f}s a foto; VRAM +{v-m.v0} MB", flush=True)
    finally:
        m.chiudi()
from collections import Counter
mg = sum(Counter(voti[f]).most_common(1)[0][0] == a for f, d, a in D)
print(f"== maggioranza: {mg}/{len(D)}")
