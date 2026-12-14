# "Occhio locale" del metodo dei controlli visivi: un modello sul PC guarda una foto e risponde con una parola.
#   python occhio.py prova <modello> <cartella delle foto>   prova alla cieca (domande con risposta nota), con i tempi
#   python occhio.py chiedi <modello> <png> "<domanda>"      una domanda sola (avvia e spegne il modello)
# Modelli: vedi MODELLI. Il server (llama.cpp di Unsloth) si spegne sempre alla fine. Guardia: se la RAM libera
# scende sotto 1 GB il modello si ferma subito. Mai insieme a Minecraft per Qwen4 (non sta nei 16 GB).
import base64, json, os, subprocess, sys, time, urllib.request
import psutil

HOME = os.path.expanduser("~")
HF = os.path.join(HOME, ".cache", "huggingface", "hub")
LMS = os.path.join(HOME, ".lmstudio", "models")
LLAMA = os.path.join(HOME, ".unsloth", "llama.cpp", "build", "bin", "Release", "llama-server.exe")
MODELLI = {
    "qwen35_9b": ([os.path.join(LMS, "lmstudio-community", "Qwen3.5-9B-GGUF", "Qwen3.5-9B-Q4_K_M.gguf"), os.path.join(LMS, "lmstudio-community", "Qwen3.5-9B-GGUF", "mmproj-Qwen3.5-9B-BF16.gguf")], []),
    "nemotron_e4b": ([os.path.join(HF, "models--unsloth--NVIDIA-Nemotron-3.5-Bolt-E4B-GGUF", "snapshots", "b738967d6da3441a7d1c71fcec15e49e32e16ecd", f) for f in ("NVIDIA-Nemotron-3.5-Bolt-E4B-UD-Q2_K_XL.gguf", "mmproj-F16.gguf")], []),
    "minicpm_1b": ([os.path.join(HF, "models--saidutta69--MiniCPM-V-4.7-1B-heretic", "snapshots", "13e4240ac4ae89121a247a7d43002f1d17d2eb10", f) for f in ("MiniCPM-V-4.7-1B-heretic-F16.gguf", "MiniCPM-V-4.7-1B-heretic-mmproj-F16.gguf")], []),
    "qwen4": ([os.path.join(HF, "models--unsloth--Qwen4-35B-A3B-GGUF", "snapshots", "252c8a4e6592fd0e6e9a603f0230eb55eddcbe5c", f) for f in ("UD-IQ2_XXS/Qwen4-35B-A3B-UD-IQ2_XXS-00001-of-00002.gguf", "mmproj-F16.gguf")], ["--n-cpu-moe", os.environ.get("CPU_MOE", "26")]),
}
PORTA = 8093
# Le librerie CUDA (cudart, cublas) stanno in questa cartella: senza, il server gira solo sul processore.
CUDA = os.path.join(HOME, "rizzo-flow", "runtimes", "llama-b11081-win32-x64-cuda")

GRIGLIA = "Look at the small map made of square tiles. Are ALL the tiles arranged in one clean regular square grid, every row complete and aligned, with no tiles stacked in a column on the left and no rows overlapping? Answer YES or NO."
BARRA = "This is the dark green bar above a video game hotbar. Is there a small colored marker (a green square or a red star) on that bar? Answer YES or NO."
SCHERMATA = "Is this screenshot taken inside a 3D game world (gameplay view) or is it a menu screen? Answer WORLD or MENU."
TABELLA = "This is a text panel. Is every line of text fully visible, with no word cut off at the left or right edge of the image? Answer YES or NO."
DOMANDE = [("f1", GRIGLIA, "NO"), ("f2", GRIGLIA, "YES"), ("f3", BARRA, "NO"), ("f4", BARRA, "YES"), ("f5", SCHERMATA, "MENU"),
           ("f6", SCHERMATA, "WORLD"), ("f9", SCHERMATA, "MENU"), ("f7", TABELLA, "YES"), ("f8", TABELLA, "NO")]

def vram():
    try:
        return int(subprocess.run(["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"], capture_output=True, text=True).stdout.split()[0])
    except Exception:
        return -1

def libera():
    return psutil.virtual_memory().available // 2**20

STRATA = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Strata", "terminal", "current", "bin", "strata.cmd")

class Modello:
    def __init__(self, nome):
        global PORTA
        if nome == "strata_balanced":  # Qwen4 Balanced di Strata (porta 8080), avviato e spento qui
            PORTA = 8080; self.strata = True; self.v0, t0 = vram(), time.time(); self.ram_min = libera()
            self.p = subprocess.Popen(["cmd", "/c", STRATA, "launch", "--model", "balanced", "--family", "qwen4-35b-a3b", "--context", "8k", "--vision", "gpu",
                                       "--thinking", "off", "--tune", "skip", "--access", "local", "--port", "8080", "--no-tui", "--yes"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            while True:
                self.guardia()
                try:
                    if b"ok" in urllib.request.urlopen("http://127.0.0.1:8080/health", timeout=2).read(): break
                except Exception:
                    pass
                if time.time() - t0 > 600: self.chiudi(); raise RuntimeError("Strata non è partito in 10 minuti")
                time.sleep(2)
            self.caricamento = time.time() - t0
            return
        self.strata = False
        file, extra = MODELLI[nome]
        self.v0, t0 = vram(), time.time()
        self.p = subprocess.Popen([LLAMA, "-m", file[0], "--mmproj", file[1], "-ngl", "99", "-fa", "on", "--jinja", "-c", "8192", "-np", "1",
                                   "--port", str(PORTA), "--no-webui", *extra], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                  env={**os.environ, "PATH": CUDA + os.pathsep + os.environ["PATH"]})
        self.ram_min = libera()
        while True:
            self.guardia()
            try:
                if b"ok" in urllib.request.urlopen(f"http://127.0.0.1:{PORTA}/health", timeout=2).read(): break
            except Exception:
                pass
            if self.p.poll() is not None: raise RuntimeError("il server si è chiuso durante il caricamento")
            time.sleep(1)
        self.caricamento = time.time() - t0

    def guardia(self):
        f = libera(); self.ram_min = min(self.ram_min, f)
        if f < 1000:
            self.chiudi(); raise RuntimeError(f"RAM libera {f} MB: modello fermato")

    def chiedi(self, png, domanda):
        self.guardia()
        img = base64.b64encode(open(png, "rb").read()).decode()
        corpo = {"messages": [{"role": "user", "content": [{"type": "image_url", "image_url": {"url": "data:image/png;base64," + img}}, {"type": "text", "text": domanda + " Reply with one word only."}]}],
                 "max_tokens": 400, "temperature": 0, "model": "balanced", "chat_template_kwargs": {"enable_thinking": False}}
        t0 = time.time()
        r = urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{PORTA}/v1/chat/completions", json.dumps(corpo).encode(), {"Content-Type": "application/json"}), timeout=600)
        testo = json.loads(r.read())["choices"][0]["message"]["content"] or ""
        self.guardia()
        parole = [w.strip(".,!*\"' \n").upper() for w in testo.split()]
        return (parole[-1] if parole else ""), time.time() - t0, vram(), (-1 if self.strata else psutil.Process(self.p.pid).memory_info().rss // 2**20)

    def chiudi(self):
        if getattr(self, "strata", False):
            subprocess.run(["cmd", "/c", STRATA, "launch", "--stop"], capture_output=True); return
        if self.p.poll() is None:
            self.p.kill(); self.p.wait()

def prova(nome, cartella):
    m = Modello(nome)
    try:
        giuste, tempi, righe = 0, [], []
        for f, d, atteso in DOMANDE:
            r, s, v, rss = m.chiedi(os.path.join(cartella, f + ".png"), d)
            ok = r == atteso; giuste += ok; tempi.append(s)
            righe.append(f"{f}: {r or '?'} (atteso {atteso}) {'OK' if ok else 'SBAGLIATO'} {s:.1f}s")
        print(f"== {nome}: {giuste}/{len(DOMANDE)} giuste; caricamento {m.caricamento:.0f}s; {sum(tempi[1:]) / max(1, len(tempi) - 1):.1f}s a foto (prima {tempi[0]:.1f}s); "
              f"VRAM {v - m.v0} MB in più; RAM del server {rss} MB; RAM libera minima {m.ram_min} MB")
        print("\n".join(righe))
    finally:
        m.chiudi()

if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "prova": prova(a[1], a[2])
    elif a[0] == "chiedi":
        m = Modello(a[1])
        try: print(m.chiedi(a[2], a[3])[0])
        finally: m.chiudi()
