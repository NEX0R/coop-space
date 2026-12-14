# Anteprima del colpo col calcio delle armi realistiche (Deathmatch) in prima persona, senza aprire Minecraft.
# Ricostruisce mani e arma di Jowa con i loro ossi (perni, rotazioni, genitori) e l'animazione vera di
# addon/resource_packs/deathmatch_rp/animations/dm_calcio.animation.json, e disegna una striscia di fotogrammi.
# Uso: python scripts/anteprima-calcio.py [pistola|assalto|precisione] [tempi separati da virgola] [uscita.png]
#   es. python scripts/anteprima-calcio.py pistola 0,0.1,0.17,0.3 calcio.png
# Convenzioni (provate il 14/12 sulle tre armi a riposo: la bocca della canna cade proprio sul mirino, come le ha messe Jowa):
# rotazione = Rz(z) · Ry(y) · Rx(-x), con x e z invertiti; posizione presa così com'è; telecamera che guarda +z, +x a destra.
# L'arma è attaccata all'osso rightItem del braccio con il suo punto [0,24,0] sul perno di rightItem [-6,15,1].
import json, sys
import numpy as np
from PIL import Image, ImageDraw

RP = "addon/resource_packs/deathmatch_rp/"
W, H, FOV = 480, 270, 70
CAM = np.array([0, 24.0, 0])

def Rx(a): a = np.radians(a); return np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
def Ry(a): a = np.radians(a); return np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
def Rz(a): a = np.radians(a); return np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
def R(r): return Rz(-r[2]) @ Ry(r[1]) @ Rx(-r[0])

def T(pivot, rot=(0, 0, 0), pos=(0, 0, 0), scala=1.0):
    P = np.array(pivot, float); M = R(rot) * scala
    A = np.eye(4); A[:3, :3] = M; A[:3, 3] = P - M @ P + np.array(pos, float)
    return A

def schermo(p):
    v = p - CAM
    if v[2] <= 0.3: return None
    f = (H / 2) / np.tan(np.radians(FOV / 2))
    return (W / 2 + f * v[0] / v[2], H / 2 - f * v[1] / v[2])

FACCE = {"north": ([(1, 0, 0), (0, 0, 0), (0, 1, 0), (1, 1, 0)], (0, 0, -1)), "south": ([(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)], (0, 0, 1)),
         "west": ([(1, 0, 1), (1, 0, 0), (1, 1, 0), (1, 1, 1)], (1, 0, 0)), "east": ([(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)], (-1, 0, 0)),
         "up": ([(0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)], (0, 1, 0)), "down": ([(0, 0, 1), (0, 0, 0), (1, 0, 0), (1, 0, 1)], (0, -1, 0))}

def colore(tex, k, uv):
    if tex is None or uv is None: return np.array([214, 160, 125])  # pelle delle mani
    (u, v), (su, sv) = uv["uv"], uv["uv_size"]
    x0, x1 = sorted([int(u * k), int((u + su) * k)]); y0, y1 = sorted([int(v * k), int((v + sv) * k)])
    reg = np.array(tex)[max(0, y0):max(y0 + 1, y1), max(0, x0):max(x0 + 1, x1)].reshape(-1, 4)
    reg = reg[reg[:, 3] > 10]
    return reg[:, :3].mean(0) if len(reg) else np.array([255, 0, 255])

def disegna(geo, anim, base, tex, k, out):
    ossa = {b["name"].lower(): b for b in geo["bones"]}
    fatte = {}
    def mat(n):
        if n not in fatte:
            b, a = ossa[n], anim.get(n, {})
            rot = np.array(b.get("rotation", [0, 0, 0]), float) + np.array(a.get("rot", [0, 0, 0]), float)
            M = T(b.get("pivot", [0, 0, 0]), rot, a.get("pos", [0, 0, 0]), a.get("scala", 1.0))
            fatte[n] = (mat(b["parent"].lower()) if b.get("parent") else base) @ M
        return fatte[n]
    for n, b in ossa.items():
        for c in b.get("cubes", []):
            o, s = np.array(c["origin"], float), np.array(c["size"], float)
            Mc = mat(n) @ (T(c.get("pivot", [0, 0, 0]), c["rotation"]) if "rotation" in c else np.eye(4))
            ap = lambda p: (Mc @ np.append(p, 1))[:3]
            for nome, (vert, nn) in FACCE.items():
                pts = [ap(o + np.array(v) * s) for v in vert]
                cen = sum(pts) / 4
                nrm = ap(o + s / 2 + np.array(nn)) - ap(o + s / 2)
                if np.dot(nrm, cen - CAM) >= 0: continue
                prj = [schermo(p) for p in pts]
                if any(p is None for p in prj): continue
                luce = 0.55 + 0.45 * max(0, np.dot(nrm / (np.linalg.norm(nrm) or 1), np.array([0.3, 0.8, -0.5])))
                uv = c["uv"].get(nome) if isinstance(c.get("uv"), dict) else None
                out.append((np.linalg.norm(cen - CAM), prj, tuple(int(x) for x in np.clip(colore(tex, k, uv) * luce, 0, 255))))

# arma: geometria, mani, texture, posa in prima persona dell'osso "presa" (rotazione, posizione, scala), animazione del calcio
ARMI = {
    "pistola": ("pistola", "dm_mani_pistola", "pistola", [67.59, 59.629, -65.405], [-3.351, 1.277, -8.846], 1.0, "pistola"),
    "assalto": ("m16", "dm_mani", "m16", [64.948, 58.912, -69.06], [-5.763, 2.983, -7.338], 0.85, "fucile"),
    "precisione": ("fucile_dardi", "dm_mani", "fucile_dardi", [64.948, 58.912, -69.06], [-5.763, 2.983, -7.338], 0.85, "fucile"),
}
BRACCIO = {"rot": [95, -45, 115], "pos": [13.5, -10, 12]}  # braccio destro della prima persona di Minecraft

def valore(canale, t):
    if not canale: return [0, 0, 0]
    ks = sorted((float(k), v) for k, v in canale.items())
    if t <= ks[0][0]: return ks[0][1]
    for (t0, v0), (t1, v1) in zip(ks, ks[1:]):
        if t0 <= t <= t1: f = (t - t0) / (t1 - t0); return [a + (b - a) * f for a, b in zip(v0, v1)]
    return ks[-1][1]

def fotogramma(nome, t):
    g, gm, tx, rot, pos, sc, tipo = ARMI[nome]
    leggi = lambda p: json.load(open(p, encoding="utf8"))
    geo = leggi(f"{RP}models/entity/realistiche/{g}.geo.json")["minecraft:geometry"][0]
    mani = leggi(f"{RP}models/entity/realistiche/{gm}.geo.json")["minecraft:geometry"][0]
    an = leggi(f"{RP}animations/dm_calcio.animation.json")["animations"]
    tex = Image.open(f"{RP}textures/entity/dm_realistiche/{tx}.png").convert("RGBA")
    k = tex.size[0] / geo["description"]["texture_width"]
    # Nel gioco la rotazione Y delle animazioni gira al contrario di questa ricostruzione (visto da Nexor il 14/12: con Y positivo
    # i fucili colpivano con la canna): qui la si inverte, così il disegno fa come il gioco.
    giro = lambda r: [r[0], -r[1], r[2]]
    canali = lambda ossa: {o.lower(): {"rot": giro(valore(c.get("rotation"), t)), "pos": valore(c.get("position"), t)} for o, c in ossa.items()}
    ca, cm = canali(an[f"animation.coop_dm.calcio.{tipo}_arma"]["bones"]), canali(an[f"animation.coop_dm.calcio.{tipo}_mani"]["bones"])
    presa = {"rot": rot, "pos": pos, "scala": sc}
    pol = []
    disegna(mani, {**cm, "rightarm": BRACCIO, "mani_presa": presa}, np.eye(4), None, 1, pol)
    sposta = np.eye(4); sposta[:3, 3] = [-6, -9, 1]
    disegna(geo, {**ca, "presa": presa}, T([-5, 22, 0], BRACCIO["rot"], BRACCIO["pos"]) @ sposta, tex, k, pol)
    img = Image.new("RGB", (W, H), (120, 170, 255)); d = ImageDraw.Draw(img)
    d.rectangle([0, H * 0.55, W, H], fill=(95, 150, 70))
    for _, pts, col in sorted(pol, key=lambda x: -x[0]):
        d.polygon(pts, fill=col, outline=tuple(max(0, c - 40) for c in col))
    d.line([W / 2 - 6, H / 2, W / 2 + 6, H / 2], fill="white", width=2); d.line([W / 2, H / 2 - 6, W / 2, H / 2 + 6], fill="white", width=2)
    d.text((6, 6), f"{nome}  t = {t:.2f} s", fill="black")
    return img

def main():
    nome = sys.argv[1] if len(sys.argv) > 1 else "pistola"
    tempi = [float(x) for x in (sys.argv[2] if len(sys.argv) > 2 else "0,0.07,0.12,0.17,0.27,0.38,0.45,0.55").split(",")]
    uscita = sys.argv[3] if len(sys.argv) > 3 else f"calcio-{nome}.png"
    imgs = [fotogramma(nome, t) for t in tempi]
    col = min(4, len(imgs)); righe = (len(imgs) + col - 1) // col
    out = Image.new("RGB", (W * col, H * righe))
    for i, im in enumerate(imgs): out.paste(im, ((i % col) * W, (i // col) * H))
    out.save(uscita)
    print("scritto", uscita)

main()
