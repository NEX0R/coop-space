# Conta i pixel dei segnalini nella Locator Bar (fascia sopra la barra degli oggetti). Uso: python conta-barra.py <foto piena>
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGB"); W, H = im.size; px = im.load()
rossi = verdi = 0; xr = []; xv = []
for y in range(H - 300, H - 120):
    for x in range(W // 2 - 700, W // 2 + 700):
        r, g, b = px[x, y]
        if r > 200 and g < 110 and b < 100: rossi += 1; xr.append(x)
        if g > 170 and r < 140 and b < 150: verdi += 1; xv.append(x)
f = lambda l: f"x {min(l)}-{max(l)}" if l else "-"
print(f"segnalino rosso (obiettivo): {rossi} px {f(xr)}; verde (bunker): {verdi} px {f(xv)}")
