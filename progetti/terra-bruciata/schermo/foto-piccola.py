# Foto minuscola (320 px, ~100 token) solo per sapere in che schermata è Minecraft. Uso: python foto-piccola.py <png>
import subprocess, sys
from PIL import Image
subprocess.run([sys.executable, __file__.replace("foto-piccola.py", "fotomc.py"), sys.argv[1]], check=True, capture_output=True)
im = Image.open(sys.argv[1]); im.thumbnail((320, 320)); im.save(sys.argv[1]); print("ok")
