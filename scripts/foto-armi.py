# Guida Minecraft e scatta le foto delle armi (lo lancia scripts/foto-armi.mjs). Guarda e comanda SOLO la finestra di
# Minecraft, anche se sta dietro alle altre: niente foto del resto dello schermo.
# Uso: python foto-armi.py <cartella di uscita> <file json con l'elenco delle armi>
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
            b = ctypes.create_unicode_buffer(n + 1)
            u.GetWindowTextW(h, b, n + 1)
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

def verde(h, fx, fy):  # il pulsante scelto nei menu di Minecraft è verde
    im = foto(h)
    if not im: return False
    r, gg, _ = im.getpixel((int(im.width * fx), int(im.height * fy)))
    return gg > r + 40

COLORI = {"prima": (255, 0, 255), "dietro": (0, 255, 255), "davanti": (255, 255, 0), "non esiste": (255, 0, 0), "fine": (0, 255, 0)}
def lampo(im):  # tutto lo schermo di uno dei colori?
    punti = [im.getpixel((int(im.width * x), int(im.height * y))) for x, y in ((.2, .2), (.8, .2), (.5, .5), (.2, .8), (.8, .8))]
    for nome, c in COLORI.items():
        if all(max(abs(a - b) for a, b in zip(p, c)) < 40 for p in punti): return nome
    return None

def ferma(uscita, h, msg):
    im = h and foto(h)
    if im:
        im.thumbnail((640, 640)); im.save(os.path.join(uscita, "dove-si-e-fermato.png"))
    print(f"FERMO: {msg}" + (" (schermata in dove-si-e-fermato.png)" if im else "")); sys.exit(3)

def ritaglia(im, vista):
    if vista != "prima":  # la persona sta al centro: si tiene quello
        W, H = im.size; a = int(H * 0.66); l = int(a * 16 / 9)
        im = im.crop(((W - l) // 2, int(H * 0.17), (W + l) // 2, int(H * 0.17) + a)) if l <= W else im
    return im.resize((432, 243), Image.LANCZOS)

def main():
    uscita, armi = sys.argv[1], json.load(open(sys.argv[2], encoding="utf8"))
    os.makedirs(uscita, exist_ok=True)
    h = None
    for _ in range(60):
        h = finestra()
        if h: break
        time.sleep(1)
    if not h: ferma(uscita, h, "Minecraft non si è aperto")
    # Menu principale -> Gioca -> primo mondo della lista (quello delle foto, messo in cima dal .mjs)
    for _ in range(12):
        time.sleep(5); tasti(h, SU, GIU)
        if verde(h, 0.5, 0.47): break
    else: ferma(uscita, h, "non trovo il pulsante Gioca")
    tasti(h, INVIO); time.sleep(4); tasti(h, GIU, GIU); time.sleep(0.7); tasti(h, INVIO)
    attese = [(a, v) for a in armi for v in ("prima", "dietro", "davanti")]
    scatti, limite = {}, time.time() + 180
    for arma, vista in attese:
        while True:
            im = foto(h); visto = im and lampo(im)
            if visto: break
            if time.time() > limite: ferma(uscita, h, f"aspettavo {arma} ({vista}) e non è arrivata")
            time.sleep(0.04)
        if visto not in (vista, "non esiste"): ferma(uscita, h, f"aspettavo {arma} ({vista}) e ho visto '{visto}': persa un'inquadratura")
        while (im := foto(h)) and lampo(im): time.sleep(0.04)
        time.sleep(0.8)
        scatti[(arma, vista)] = None if visto == "non esiste" else foto(h)
        limite = time.time() + 30
    # Fogli da 4 armi: una riga per arma, tre viste. Il primo foglio comincia con la spada di Minecraft, per confronto.
    for n in range(0, len(armi), 4):
        gruppo = armi[n:n + 4]
        foglio = Image.new("RGB", (3 * 436, 265 * len(gruppo)), (25, 25, 25)); d = ImageDraw.Draw(foglio)
        for i, arma in enumerate(gruppo):
            d.text((6, i * 265 + 5), arma + "   (prima persona, da dietro, da davanti)", fill="white")
            for j, vista in enumerate(("prima", "dietro", "davanti")):
                im = scatti[(arma, vista)]
                if im is None: d.text((j * 436 + 10, i * 265 + 60), "QUESTA ARMA NON ESISTE NEL GIOCO", fill="red")
                else: foglio.paste(ritaglia(im, vista), (j * 436, i * 265 + 20))
        file = os.path.join(uscita, f"foglio-{n // 4 + 1}.png"); foglio.save(file); print("FOGLIO", file)
    # Salva ed esci, così il mondo si chiude bene. Il gioco lo chiude il .mjs, che l'ha aperto.
    time.sleep(4); tasti(h, ESC); time.sleep(1.5); tasti(h, GIU, GIU, GIU); time.sleep(0.5)
    if verde(h, 0.29, 0.66): tasti(h, INVIO); time.sleep(12); print("USCITO")
    else: print("Foto fatte, ma non sono riuscito a uscire dal mondo: Minecraft resta aperto.")

main()
