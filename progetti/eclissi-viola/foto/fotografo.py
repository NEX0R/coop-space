# Guida Minecraft fino al mondo delle foto e scatta (lo lancia scatta.mjs). Guarda e comanda SOLO la finestra di
# Minecraft, anche se sta dietro alle altre: niente foto del resto dello schermo. Le funzioni della finestra sono le
# stesse di scripts/foto-armi.py (PR #90). Uso: python fotografo.py <cartella di uscita> <json con i nomi delle foto>
import ctypes, ctypes.wintypes as w, json, os, sys, time
from PIL import Image, ImageDraw

u, g = ctypes.windll.user32, ctypes.windll.gdi32
u.SetProcessDPIAware()
for f, r, a in ((u.GetDC, w.HDC, [w.HWND]), (u.ReleaseDC, ctypes.c_int, [w.HWND, w.HDC]), (g.CreateCompatibleDC, w.HDC, [w.HDC]),
                (g.CreateCompatibleBitmap, w.HBITMAP, [w.HDC, ctypes.c_int, ctypes.c_int]), (g.SelectObject, w.HGDIOBJ, [w.HDC, w.HGDIOBJ]),
                (u.PrintWindow, w.BOOL, [w.HWND, w.HDC, w.UINT]), (g.DeleteObject, w.BOOL, [w.HGDIOBJ]), (g.DeleteDC, w.BOOL, [w.HDC]),
                (g.GetDIBits, ctypes.c_int, [w.HDC, w.HBITMAP, w.UINT, w.UINT, ctypes.c_void_p, ctypes.c_void_p, w.UINT])):
    f.restype, f.argtypes = r, a

class BI(ctypes.Structure):
    _fields_ = [("a", w.DWORD), ("w", w.LONG), ("h", w.LONG), ("p", w.WORD), ("b", w.WORD), ("c", w.DWORD), ("s", w.DWORD), ("x", w.LONG), ("y", w.LONG), ("u", w.DWORD), ("i", w.DWORD)]

def finestra():
    trovate = []
    def cb(h, _):
        n = u.GetWindowTextLengthW(h)
        if n and u.IsWindowVisible(h):
            b = ctypes.create_unicode_buffer(n + 1); u.GetWindowTextW(h, b, n + 1)
            if b.value.strip() == "Minecraft": trovate.append(h)
        return True
    u.EnumWindows(ctypes.WINFUNCTYPE(ctypes.c_bool, w.HWND, w.LPARAM)(cb), 0)
    return trovate[0] if trovate else None

def foto(h):
    r = w.RECT(); u.GetClientRect(h, ctypes.byref(r)); W, H = r.right, r.bottom
    if W < 100 or H < 100: return None
    hdc = u.GetDC(h); mdc = g.CreateCompatibleDC(hdc); bmp = g.CreateCompatibleBitmap(hdc, W, H); g.SelectObject(mdc, bmp)
    u.PrintWindow(h, mdc, 3)
    bi = BI(40, W, -H, 1, 32, 0, 0, 0, 0, 0, 0); buf = ctypes.create_string_buffer(W * H * 4)
    g.GetDIBits(mdc, bmp, 0, H, buf, ctypes.byref(bi), 0)
    g.DeleteObject(bmp); g.DeleteDC(mdc); u.ReleaseDC(h, hdc)
    return Image.frombuffer("RGBA", (W, H), buf, "raw", "BGRA", 0, 1).convert("RGB")

def tasti(h, *vk):
    for k in vk:
        sc = u.MapVirtualKeyW(k, 0)
        u.PostMessageW(h, 0x0100, k, 1 | (sc << 16)); time.sleep(0.05)
        u.PostMessageW(h, 0x0101, k, 1 | (sc << 16) | 0xC0000000); time.sleep(0.35)
ESC, INVIO, SU, GIU = 0x1B, 0x0D, 0x26, 0x28

def verde(h, fx, fy):
    im = foto(h)
    if not im: return False
    r, gg, _ = im.getpixel((int(im.width * fx), int(im.height * fy)))
    return gg > r + 40

COLORI = {"magenta": (255, 0, 255), "ciano": (0, 255, 255), "rosso": (255, 0, 0), "verde": (0, 255, 0)}
def lampo(im):
    punti = [im.getpixel((int(im.width * x), int(im.height * y))) for x, y in ((.2, .2), (.8, .2), (.5, .5), (.2, .8), (.8, .8))]
    for nome, c in COLORI.items():
        if all(max(abs(a - b) for a, b in zip(p, c)) < 40 for p in punti): return nome
    return None

def ferma(uscita, h, msg):
    im = h and foto(h)
    if im: im.thumbnail((800, 800)); im.save(os.path.join(uscita, "dove-si-e-fermato.png"))
    print("FERMO:", msg); sys.exit(3)

def striscia(uscita, luci):  # la scena in un foglio solo: un fotogramma al secondo, dal primo schermo nero
    inizio = next((t for t, l in luci if l < 3), 0); L, A, scelti, prossimo = 308, 192, [], inizio
    for t, _ in luci:
        if t >= prossimo: scelti.append(t); prossimo = t + 1000
    f = Image.new("RGB", (5 * (L + 4), -(-len(scelti) // 5) * (A + 16)), (25, 25, 25)); d = ImageDraw.Draw(f)
    for i, t in enumerate(scelti):
        x, y = (i % 5) * (L + 4), (i // 5) * (A + 16)
        f.paste(Image.open(os.path.join(uscita, "scena", f"{t:06d}.jpg")).resize((L, A), Image.LANCZOS), (x, y + 14)); d.text((x + 3, y + 1), f"{(t - inizio) / 1000:.0f}s", fill="white")
    f.save(os.path.join(uscita, "scena.png")); print("SCENA", os.path.join(uscita, "scena.png"))

def main():
    uscita, nomi = sys.argv[1], json.load(open(sys.argv[2], encoding="utf8"))
    os.makedirs(os.path.join(uscita, "scena"), exist_ok=True)
    h = None
    for _ in range(90):
        h = finestra()
        if h: break
        time.sleep(1)
    if not h: ferma(uscita, h, "Minecraft non si è aperto")
    for _ in range(14):
        time.sleep(5); tasti(h, SU, GIU)
        if verde(h, 0.5, 0.47): break
    else: ferma(uscita, h, "non trovo il pulsante Gioca")
    tasti(h, INVIO); time.sleep(4); tasti(h, GIU, GIU); time.sleep(0.7); tasti(h, INVIO)
    # 1. La scena d'apertura: tutti i fotogrammi, piccoli, fino al primo lampo.
    t0, n, luci = time.time(), 0, []
    while True:
        im = foto(h)
        if im is None: time.sleep(0.05); continue
        if lampo(im): break
        t = time.time() - t0
        if t > 240: ferma(uscita, h, "la scena non è finita in 4 minuti")
        p = im.resize((960, 600), Image.BILINEAR)
        luce = sum(p.resize((16, 9)).convert("L").getdata()) / 144
        p.save(os.path.join(uscita, "scena", f"{int(t * 1000):06d}.jpg"), quality=82); luci.append((int(t * 1000), round(luce, 1))); n += 1
    json.dump(luci, open(os.path.join(uscita, "scena.json"), "w"))
    print(f"scena: {n} fotogrammi in {time.time() - t0:.0f} secondi")
    # 2. Le foto della regia.
    fatte, i, limite = [], 0, time.time() + 90
    while i < len(nomi):
        im = foto(h); visto = im and lampo(im)
        if not visto:
            if time.time() > limite: ferma(uscita, h, f"aspettavo '{nomi[i]}' e non è arrivata")
            time.sleep(0.04); continue
        if visto == "verde": print(f"la regia ha finito prima: {i} foto su {len(nomi)}"); break
        if visto not in ("rosso", "magenta" if i % 2 == 0 else "ciano"):  # un lampo perso: si salta quella foto e si continua
            print(f"persa: {nomi[i]}"); Image.new("RGB", (1280, 800)).save(os.path.join(uscita, f"{i + 1:02d}.png")); fatte.append((nomi[i], True)); i += 1
        while (im := foto(h)) and lampo(im): time.sleep(0.04)
        time.sleep(1.0)
        im = foto(h); file = os.path.join(uscita, f"{i + 1:02d}.png"); im.save(file)
        fatte.append((nomi[i], visto == "rosso")); i += 1; limite = time.time() + 90
    print("non riuscite:", [n for n, male in fatte if male] or "nessuna")
    # 3. I fogli: la scena, poi le foto a 12 per volta su tre colonne. Solo adesso: comporli prima faceva perdere un lampo.
    striscia(uscita, luci)
    L, A = 512, 288
    for k in range(0, len(fatte), 12):
        gruppo = fatte[k:k + 12]; righe = (len(gruppo) + 2) // 3
        foglio = Image.new("RGB", (3 * (L + 4), righe * (A + 22)), (25, 25, 25)); d = ImageDraw.Draw(foglio)
        for j, (nome, male) in enumerate(gruppo):
            x, y = (j % 3) * (L + 4), (j // 3) * (A + 22)
            d.text((x + 6, y + 5), f"{k + j + 1}. {nome}" + ("  NON RIUSCITA" if male else ""), fill="red" if male else "white")
            im = Image.open(os.path.join(uscita, f"{k + j + 1:02d}.png")); W, H = im.size; a = min(H, W * 9 // 16)
            foglio.paste(im.crop((0, (H - a) // 2, W, (H + a) // 2)).resize((L, A), Image.LANCZOS), (x, y + 20))
        file = os.path.join(uscita, f"foglio-{k // 12 + 1}.png"); foglio.save(file); print("FOGLIO", file)
    time.sleep(4); tasti(h, ESC); time.sleep(1.5); tasti(h, GIU, GIU, GIU); time.sleep(0.5)
    if verde(h, 0.29, 0.66): tasti(h, INVIO); time.sleep(12); print("USCITO")
    else: print("Foto fatte, ma non sono riuscito a uscire dal mondo: Minecraft resta aperto.")

if __name__ == "__main__": main()
