# Taratura dei glifi della minimappa (metodo controlli visivi, passo G0).
#   python taratura.py scrivi <cartella del mondo>   -> glyph_E7.png "a righello" nel resource pack del MONDO (non nel progetto)
#   python taratura.py misura <foto.png>             -> numeri: come Bedrock scala, taglia e sovrappone le celle
# Ogni cella 16x16: la riga y ha il colore PAL[y]; colonna 15 e riga 15 trasparenti (si vedono i passi tra i glifi).
import sys, colorsys, os
from PIL import Image

PAL = [tuple(int(c * 255) for c in colorsys.hsv_to_rgb(i / 16, 1, 1)) for i in range(16)]

def scrivi(mondo):
    im = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    px = im.load()
    for n in range(32):
        ox, oy = (n % 16) * 16, (n // 16) * 16
        for y in range(15):
            for x in range(15):
                px[ox + x, oy + y] = PAL[y] + (255,)
    dest = os.path.join(mondo, "resource_packs", "terra_bruciata_rp", "font", "glyph_E7.png")
    im.save(dest)
    print("taratura scritta in", dest)

def varianti(mondo, spec):
    # spec: "f:padding,f:padding,..." -> un riquadro per variante, affiancati in alto a sinistra (larghi 100 unità)
    import json
    ctr = {}
    for i, v in enumerate(spec.split(",")):
        f, pad = (float(t) for t in v.split(":"))
        ctr[f"tb_var{i}"] = {"type": "panel", "anchor_from": "top_left", "anchor_to": "top_left", "size": [100, 170], "offset": [4 + 104 * i, 4], "layer": 5,
            "controls": [{"t": {"type": "label", "anchor_from": "top_left", "anchor_to": "top_left", "size": ["100%", "default"], "font_scale_factor": f, "line_padding": pad,
                "color": [1, 1, 1], "shadow": False, "text": "#testo", "layer": 1,
                "bindings": [{"binding_name": "#hud_title_text_string"}, {"binding_type": "view", "source_property_name": "(#hud_title_text_string - 'TBMAP1')", "target_property_name": "#testo"}]}}]}
    hud = {"namespace": "hud", **ctr, "root_panel": {"modifications": [{"array_name": "controls", "operation": "insert_back", "value": [{f"{k}@hud.{k}": {}} for k in ctr]}]},
        "hud_title_text": {"modifications": [{"array_name": "bindings", "operation": "insert_back", "value": [{"binding_name": "#hud_title_text_string"}, {"binding_type": "view", "source_property_name": "(((#hud_title_text_string - 'TBMAP1') - 'TBMAP2') = #hud_title_text_string)", "target_property_name": "#visible"}]}]}}
    dest = os.path.join(mondo, "resource_packs", "terra_bruciata_rp", "ui", "hud_screen.json")
    json.dump(hud, open(dest, "w"), indent=1); print("varianti scritte:", spec)

def vicino(c):
    best, bd = None, 1e9
    for i, p in enumerate(PAL):
        d = sum((a - b) ** 2 for a, b in zip(c, p))
        if d < bd: best, bd = i, d
    return best if bd < 40 ** 2 * 3 else None

def misura(foto, x0=None, x1=None, y0=None, y1=None):
    im = Image.open(foto).convert("RGB")
    W, H = im.size
    px = im.load()
    # solo la metà sinistra dello schermo (la minimappa del PC sta in basso a sinistra)
    righe = {}   # colore -> insieme di y
    colonne = []  # per la riga di schermo più piena: tratti orizzontali
    conta = [[0] * W for _ in range(0)]
    ys = {}
    X0, X1 = int(x0 or 0), int(x1 or W // 2)
    Y0, Y1 = int(y0 or H // 3), int(y1 or H)
    for y in range(Y0, Y1):
        for x in range(X0, X1):
            k = vicino(px[x, y])
            if k is not None:
                righe.setdefault(k, set()).add(y)
                ys[y] = ys.get(y, 0) + 1
    if not righe:
        print("nessun pixel della taratura trovato"); return
    tutti = sorted(ys)
    print(f"foto {W}x{H}; righe di schermo con pixel di taratura: {len(tutti)} (y {tutti[0]}-{tutti[-1]})")
    for k in range(16):
        s = sorted(righe.get(k, []))
        # gruppi consecutivi di y = una riga della cella per ogni riga di testo
        gruppi, ini = [], None
        for i, y in enumerate(s):
            if ini is None: ini = y
            if i + 1 == len(s) or s[i + 1] != y + 1:
                gruppi.append((ini, y)); ini = None
        alt = sorted(set(b - a + 1 for a, b in gruppi))
        print(f"riga sorgente {k:2d}: {len(gruppi)} fasce, alte {alt} px, prime: {gruppi[:4]}")
    # tratti orizzontali sulla riga di schermo più piena
    ymax = max(ys, key=ys.get)
    tratti, ini = [], None
    for x in range(X0, X1 + 1):
        dentro = x < X1 and vicino(px[x, ymax]) is not None
        if dentro and ini is None: ini = x
        if not dentro and ini is not None: tratti.append((ini, x - 1)); ini = None
    larg = [b - a + 1 for a, b in tratti]
    passi = [tratti[i + 1][0] - tratti[i][0] for i in range(len(tratti) - 1)]
    print(f"riga di schermo y={ymax}: {len(tratti)} tratti, larghi {sorted(set(larg))}, passo {sorted(set(passi))}, x {tratti[0][0]}-{tratti[-1][1]}")

def griglia(foto, atteso="15"):
    # Minimappa vera: cerca i fili scuri della griglia (colore BORDO 40,32,24 di disegna-minimappa.mjs) nel quarto in basso a sinistra.
    im = Image.open(foto).convert("RGB"); W, H = im.size; px = im.load()
    bordo = lambda c: abs(c[0] - 40) < 14 and abs(c[1] - 32) < 14 and abs(c[2] - 24) < 14
    X0, X1, Y0, Y1 = 0, W // 3, H // 3, H
    col = [sum(bordo(px[x, y]) for y in range(Y0, Y1)) for x in range(X0, X1)]
    rig = [sum(bordo(px[x, y]) for x in range(X0, X1)) for y in range(Y0, Y1)]
    def fili(v, base):
        m = max(v); sel = [i for i, n in enumerate(v) if n > m * 0.5]
        gr, ini = [], None
        for i, x in enumerate(sel):
            if ini is None: ini = x
            if i + 1 == len(sel) or sel[i + 1] != x + 1: gr.append(base + (ini + x) // 2); ini = None
        return gr
    fx, fy = fili(col, X0), fili(rig, Y0)
    px_ = lambda f: sorted(set(f[i + 1] - f[i] for i in range(len(f) - 1)))
    print(f"fili verticali: {len(fx)} (x {fx[:1]}..{fx[-1:]}), passi {px_(fx)}")
    print(f"fili orizzontali: {len(fy)} (y {fy[:1]}..{fy[-1:]}), passi {px_(fy)}")
    ok = len(fx) == int(atteso) and len(fy) == int(atteso) and px_(fx) and px_(fx) == px_(fy)
    print("ESITO:", "caselle quadrate e complete" if ok else "NON come atteso (attese %s x %s caselle con passo uguale)" % (atteso, atteso))

if __name__ == "__main__":
    {"scrivi": scrivi, "misura": misura, "varianti": varianti, "griglia": griglia}[sys.argv[1]](*sys.argv[2:])
