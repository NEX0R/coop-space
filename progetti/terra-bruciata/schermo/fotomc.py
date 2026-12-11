# Uso: python fotomc.py <png> [piena]  (piena = senza rimpicciolire, per misurare)
# Foto della sola finestra di Minecraft (anche se è coperta), con PrintWindow + PW_RENDERFULLCONTENT.
import ctypes, ctypes.wintypes as w, sys
from PIL import Image
u=ctypes.windll.user32; g=ctypes.windll.gdi32
u.SetProcessDPIAware()
trov=[]
def cb(h,l):
    n=u.GetWindowTextLengthW(h)
    if n and u.IsWindowVisible(h):
        b=ctypes.create_unicode_buffer(n+1); u.GetWindowTextW(h,b,n+1)
        if b.value.strip()=="Minecraft": trov.append(h)
    return True
u.EnumWindows(ctypes.WINFUNCTYPE(ctypes.c_bool,w.HWND,w.LPARAM)(cb),0)
h=trov[0]; r=w.RECT(); u.GetClientRect(h,ctypes.byref(r)); W,H=r.right,r.bottom
hdc=u.GetDC(h); mdc=g.CreateCompatibleDC(hdc); bmp=g.CreateCompatibleBitmap(hdc,W,H); g.SelectObject(mdc,bmp)
ok=u.PrintWindow(h,mdc,3)
class BI(ctypes.Structure): _fields_=[("a",w.DWORD),("w",w.LONG),("h",w.LONG),("p",w.WORD),("b",w.WORD),("c",w.DWORD),("s",w.DWORD),("x",w.LONG),("y",w.LONG),("u",w.DWORD),("i",w.DWORD)]
bi=BI(40,W,-H,1,32,0,0,0,0,0,0); buf=ctypes.create_string_buffer(W*H*4)
g.GetDIBits(mdc,bmp,0,H,buf,ctypes.byref(bi),0)
im=Image.frombuffer("RGBA",(W,H),buf,"raw","BGRA",0,1).convert("RGB")
if "piena" not in sys.argv[2:] and W>1400: im.thumbnail((1400,1400))
im.save(sys.argv[1]); print("ok",ok,W,H)
