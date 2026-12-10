# Manda tasti e clic alla sola finestra di Minecraft (anche se è dietro).
# Uso: python mc.py esc | invio | clic <fx> <fy> (frazioni 0-1 della finestra) | scrivi "<testo>" | comando "<testo senza />"
import ctypes, ctypes.wintypes as w, sys, time
u=ctypes.windll.user32; u.SetProcessDPIAware()
trov=[]
def cb(h,l):
    n=u.GetWindowTextLengthW(h)
    if n and u.IsWindowVisible(h):
        b=ctypes.create_unicode_buffer(n+1); u.GetWindowTextW(h,b,n+1)
        if b.value.strip()=="Minecraft": trov.append(h)
    return True
u.EnumWindows(ctypes.WINFUNCTYPE(ctypes.c_bool,w.HWND,w.LPARAM)(cb),0)
h=trov[0]
def tasto(vk):
    sc=u.MapVirtualKeyW(vk,0)
    u.PostMessageW(h,0x0100,vk,1|(sc<<16)); time.sleep(0.05); u.PostMessageW(h,0x0101,vk,1|(sc<<16)|0xC0000000); time.sleep(0.1)
def scrivi(t):
    for c in t: u.PostMessageW(h,0x0102,ord(c),1); time.sleep(0.02)
a=sys.argv[1:]
if a[0]=="esc": tasto(0x1B)
elif a[0]=="invio": tasto(0x0D)
elif a[0]=="tasti":
    for k in a[1].split(","): tasto(int(k,16)); time.sleep(0.25)
elif a[0]=="clic":
    r=w.RECT(); u.GetClientRect(h,ctypes.byref(r)); x=int(float(a[1])*r.right); y=int(float(a[2])*r.bottom); lp=(y<<16)|x
    u.PostMessageW(h,0x0200,0,lp); time.sleep(0.1); u.PostMessageW(h,0x0201,1,lp); time.sleep(0.08); u.PostMessageW(h,0x0202,0,lp)
elif a[0]=="scrivi": scrivi(a[1])
elif a[0]=="comando":
    tasto(0xBF if False else 0x54); time.sleep(0.4)  # T apre la chat
    scrivi("/"+a[1]); time.sleep(0.2); tasto(0x0D)
print("ok")
