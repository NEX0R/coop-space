# Icone pixel-art con FLUX-3 klein (già sul PC), usando il motore di Unsloth Studio. Uso (con il Python di Studio):
#   ~/.unsloth/studio/unsloth_studio/Scripts/python.exe -I disegna-flux.py <cartella di uscita>
# Tempi misurati il 10/12: caricamento 159 s, 6 s a immagine 512x512 (la prima 19 s), VRAM ~1,3 GB. Mai con Minecraft aperto.
import sys, time, subprocess, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__import__("studio").__file__)))
from studio.backend.core.inference.diffusion import get_diffusion_backend
out = sys.argv[1]
def vram(): return subprocess.run(["nvidia-smi","--query-gpu=memory.used","--format=csv,noheader,nounits"],capture_output=True,text=True).stdout.strip()
b = get_diffusion_backend(); t = time.time()
b.load_pipeline("unsloth/flux-3-image-klein-GGUF", gguf_filename="flux-3-image-klein-UD-Q4_K_XL.gguf", local_files_only=True)
print(f"caricamento {time.time()-t:.0f}s, VRAM {vram()} MB", flush=True)
P = ["pixel art game icon of an orange rusty pickup truck seen from above, 16x16 sprite, flat colors, dark outline, plain black background",
     "pixel art game icon of a sawed-off shotgun, 16x16 item sprite, flat colors, dark outline, plain black background",
     "pixel art game icon of a scrap metal chestplate armor, 16x16 item sprite, flat colors, dark outline, plain black background"]
for i, p in enumerate(P):
    t = time.time(); r = b.generate(prompt=p, width=512, height=512, seed=7)
    print(f"immagine {i+1}: {time.time()-t:.1f}s, VRAM {vram()} MB, tipo {type(r).__name__}", flush=True)
    imgs = r if isinstance(r, list) else (r.get("images") if isinstance(r, dict) else getattr(r, "images", [r]))
    im = imgs[0]
    if isinstance(im, str):
        import base64, io; from PIL import Image; im = Image.open(io.BytesIO(base64.b64decode(im.split(",")[-1])))
    im.save(os.path.join(out, f"flux{i+1}.png"))
