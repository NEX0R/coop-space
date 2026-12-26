# Anteprima delle armi in prima persona, senza aprire Minecraft: ricostruisce la catena del gioco
# (braccio destro della prima persona di Minecraft, osso rightitem, animazione dell'attachable) e disegna
# i cubi del modello in prospettiva, con le loro texture, sopra un cielo e un prato finti.
# Uso: python scripts/anteprima-prima-persona.py <geo.json> <texture.png> "<rot x,y,z>" "<pos x,y,z>" <uscita.png>
# Convenzioni verificate sul braccio vuoto di Minecraft (animation.player.first_person.empty_hand):
# rotazioni applicate Z, poi Y, poi X; Y con il segno invertito; posizione X delle animazioni invertita.
import json, sys
import numpy as np
from PIL import Image, ImageDraw

def Rx(a): a = np.radians(a); return np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
def Ry(a): a = np.radians(a); return np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
def Rz(a): a = np.radians(a); return np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
def R(r): return Rx(r[0]) @ Ry(-r[1]) @ Rz(r[2])

def trasf(pivot, rot, pos):
    pivot, pos = np.array(pivot, float), np.array([-pos[0], pos[1], pos[2]], float)
    M = R(rot)
    return lambda p: M @ (p - pivot) + pivot + pos

braccio = trasf([-5, 22, 0], [95, -45, 115], [13.5, -10, 12])
CAM = np.array([0, 24.0, 0])
W, H, FOV = 960, 540, 70

def schermo(p):
    v = p - CAM
    if v[2] <= 0.5: return None
    f = (H / 2) / np.tan(np.radians(FOV / 2))
    return (W / 2 - f * v[0] / v[2], H / 2 - f * v[1] / v[2]), v[2]

FACCE = {  # vertici (in unità 0/1 del cubo) e normale
    "north": ([(1, 0, 0), (0, 0, 0), (0, 1, 0), (1, 1, 0)], (0, 0, -1)),
    "south": ([(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)], (0, 0, 1)),
    "west": ([(1, 0, 1), (1, 0, 0), (1, 1, 0), (1, 1, 1)], (1, 0, 0)),
    "east": ([(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)], (-1, 0, 0)),
    "up": ([(0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)], (0, 1, 0)),
    "down": ([(0, 0, 1), (0, 0, 0), (1, 0, 0), (1, 0, 1)], (0, -1, 0)),
}

def colore_faccia(tex, uv, luce):
    if tex is None or uv is None: c = np.array([200, 150, 120])
    else:
        (u, v), (su, sv) = uv
        x0, x1 = sorted([int(u), int(u + su)]); y0, y1 = sorted([int(v), int(v + sv)])
        reg = np.array(tex)[max(0, y0):max(y0 + 1, y1), max(0, x0):max(x0 + 1, x1)]
        reg = reg.reshape(-1, reg.shape[-1])
        reg = reg[reg[:, 3] > 10] if reg.shape[-1] == 4 else reg
        c = reg[:, :3].mean(0) if len(reg) else np.array([255, 0, 255])
    return tuple(int(x) for x in np.clip(c * luce, 0, 255))

def poligoni(cubi, mappa, tex):
    out = []
    for c in cubi:
        o, s = np.array(c["origin"], float), np.array(c["size"], float)
        for nome, (vert, n) in FACCE.items():
            pts = [mappa(o + np.array(v) * s) for v in vert]
            cen = sum(pts) / 4
            nn = mappa(o + s / 2 + np.array(n)) - mappa(o + s / 2)
            if np.dot(nn, cen - CAM) >= 0: continue  # faccia girata dall'altra parte
            luce = 0.55 + 0.45 * max(0, np.dot(nn / (np.linalg.norm(nn) or 1), np.array([0.3, 0.8, -0.5])))
            uv = c.get("uv", {}).get(nome) if isinstance(c.get("uv"), dict) else None
            uv = (uv["uv"], uv["uv_size"]) if uv else None
            prj = [schermo(p) for p in pts]
            if any(p is None for p in prj): continue
            out.append((np.linalg.norm(cen - CAM), [p[0] for p in prj], colore_faccia(tex, uv, luce)))
    return out

def main():
    geo, texp, rot, pos, uscita = sys.argv[1:6]
    rot = [float(x) for x in rot.split(",")]; pos = [float(x) for x in pos.split(",")]
    g = json.load(open(geo, encoding="utf8"))["minecraft:geometry"][0]
    tex = Image.open(texp).convert("RGBA")
    anim = trasf([0, 0, 0], rot, pos)
    mappa = lambda p: braccio(anim(p))
    cubi = [c for b in g["bones"] for c in b.get("cubes", [])]
    pol = poligoni(cubi, mappa, tex)
    # il braccio del giocatore (cubo [-8,12,-2] 4x12x4), pelle
    pol += poligoni([{"origin": [-8, 12, -2], "size": [4, 12, 4]}], braccio, None)
    img = Image.new("RGB", (W, H), (120, 170, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([0, H * 0.55, W, H], fill=(95, 150, 70))
    for _, pts, col in sorted(pol, key=lambda x: -x[0]):
        d.polygon(pts, fill=col, outline=tuple(max(0, k - 40) for k in col))
    d.line([W / 2 - 8, H / 2, W / 2 + 8, H / 2], fill="white", width=2); d.line([W / 2, H / 2 - 8, W / 2, H / 2 + 8], fill="white", width=2)
    img.save(uscita)
    # direzione della canna (asse +z del modello) sullo schermo
    a, b = mappa(np.array([0, 3.0, -7])), mappa(np.array([0, 3.0, 17]))
    print("canna:", (b - a).round(1), "punta a schermo:", schermo(b)[0] if schermo(b) else None)

main()
