# Scansione veloce delle pose: per ogni slot e ogni k (0..N-1) mette l'ora, fotografa e misura i segni colorati.
# Uso: python scansione.py <file uscita> <slot,slot,...> <N> [k,k,... solo questi]
import ctypes, ctypes.wintypes as w, sys, time
import numpy as np
from PIL import Image
u=ctypes.windll.user32; g=ctypes.windll.gdi32; u.SetProcessDPIAware()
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
def comando(t):
    tasto(0x54); time.sleep(0.35)
    for c in "/"+t: u.PostMessageW(h,0x0102,ord(c),1); time.sleep(0.01)
    time.sleep(0.1); tasto(0x0D)
class BI(ctypes.Structure): _fields_=[("a",w.DWORD),("w",w.LONG),("h",w.LONG),("p",w.WORD),("b",w.WORD),("c",w.DWORD),("s",w.DWORD),("x",w.LONG),("y",w.LONG),("u",w.DWORD),("i",w.DWORD)]
def foto():
    r=w.RECT(); u.GetClientRect(h,ctypes.byref(r)); W,H=r.right,r.bottom
    hdc=u.GetDC(h); mdc=g.CreateCompatibleDC(hdc); bmp=g.CreateCompatibleBitmap(hdc,W,H); g.SelectObject(mdc,bmp)
    u.PrintWindow(h,mdc,3); bi=BI(40,W,-H,1,32,0,0,0,0,0,0); buf=ctypes.create_string_buffer(W*H*4)
    g.GetDIBits(mdc,bmp,0,H,buf,ctypes.byref(bi),0); g.DeleteObject(bmp); g.DeleteDC(mdc); u.ReleaseDC(h,hdc)
    a=np.frombuffer(buf,dtype=np.uint8).reshape(H,W,4)[::4,::4,[2,1,0]].astype(int)
    return a
def misura(im):
    H,W,_=im.shape; r,gg,b=im[...,0],im[...,1],im[...,2]; ys,xs=np.mgrid[0:H,0:W]
    fuori=((xs>W*0.28)&(xs<W*0.72)&(ys>H*0.84))|((xs<W*0.22)&(ys<H*0.5))
    col={'R':(r>90)&(gg<r*0.3)&(b<r*0.3),'B':(b>90)&(r<b*0.3)&(gg<b*0.45),'G':(gg>90)&(r<gg*0.35)&(b<gg*0.35),'Y':(r>90)&(gg>r*0.8)&(b<r*0.3)}
    out=[]
    for k,m in col.items():
        m=m&~fuori; n=int(m.sum())
        out.append(f"{k}{n}"+(f"@{xs[m].mean()/W:.2f},{ys[m].mean()/H:.2f}" if n>15 else ""))
    return ' '.join(out)
out=open(sys.argv[1],'w'); slots=sys.argv[2].split(','); N=int(sys.argv[3])
ks=[int(x) for x in sys.argv[4].split(',')] if len(sys.argv)>4 else range(N)
for s in slots:
    tasto(0x30+int(s)); time.sleep(0.8)
    for k in ks:
        t=int(((((k+0.5)/N-0.25)%1)*24000)); comando(f"time set {t}"); time.sleep(0.9)
        out.write(f"slot{s} k{k} {misura(foto())}\n"); out.flush()
out.write("FINE\n"); out.close()
