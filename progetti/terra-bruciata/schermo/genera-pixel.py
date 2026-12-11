# Generatore di pixel (metodo controlli visivi, G0): un modello locale propone varianti di un piccolo disegno come
# griglia di caratteri in JSON, lo script le trasforma in PNG e scrive una pagina (finestra) che le mostra ingrandite
# e dentro un finto HUD di Minecraft.
#   python genera-pixel.py <cartella di uscita> <lato> <varianti> "<descrizione in inglese>" [sfondo.png]
# Il modello (default qwen35_9b, cambia con OCCHIO=...) gira con occhio.py e si spegne alla fine.
import json, os, re, sys, time, urllib.request
from PIL import Image
import occhio

def chiedi_testo(m, prompt, seme):
    corpo = {"messages": [{"role": "user", "content": prompt}], "max_tokens": 1500, "temperature": 0.9, "seed": seme,
             "chat_template_kwargs": {"enable_thinking": False}, "response_format": {"type": "json_object"}}
    r = urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{occhio.PORTA}/v1/chat/completions", json.dumps(corpo).encode(),
                                                      {"Content-Type": "application/json"}), timeout=600)
    return json.loads(r.read())["choices"][0]["message"]["content"]

def griglia_in_png(dati, lato):
    pal = {k: tuple(int(v.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)) + (255,) for k, v in dati["palette"].items() if re.fullmatch(r"#?[0-9a-fA-F]{6}", v)}
    righe = [str(r).ljust(lato, ".")[:lato] for r in dati["rows"]][:lato]
    righe += ["." * lato] * (lato - len(righe))
    im = Image.new("RGBA", (lato, lato), (0, 0, 0, 0))
    for y, r in enumerate(righe):
        for x, c in enumerate(r):
            if c in pal: im.putpixel((x, y), pal[c])
    return im

def main(uscita, lato, n, descrizione, sfondo=None):
    lato, n = int(lato), int(n)
    os.makedirs(uscita, exist_ok=True)
    prompt = (f"Design a {lato}x{lato} pixel-art icon: {descrizione}. Reply with JSON only: "
              '{"palette": {"<one char>": "#rrggbb", ...}, "rows": [' + f"{lato} strings of exactly {lato} characters" + "]}. "
              "Use '.' for transparent pixels, at most 6 colors, a dark outline, and keep the shape readable at small size.")
    t0 = time.time(); m = occhio.Modello(os.environ.get("OCCHIO", "qwen35_9b")); carica = time.time() - t0
    fatti, tempi = [], []
    try:
        for i in range(n):
            t = time.time()
            try:
                im = griglia_in_png(json.loads(chiedi_testo(m, prompt, 100 + i)), lato)
            except Exception as e:
                print(f"variante {i + 1}: non valida ({e})"); continue
            tempi.append(time.time() - t)
            nome = f"variante{i + 1}.png"; im.save(os.path.join(uscita, nome)); fatti.append(nome)
    finally:
        m.chiudi()
    # La finestra: ogni variante ingrandita 12 volte e a misura vera sopra lo sfondo (es. ritaglio dell'HUD).
    sf = f'<img src="{os.path.basename(sfondo)}" class="hud">' if sfondo else ""
    if sfondo: Image.open(sfondo).save(os.path.join(uscita, os.path.basename(sfondo)))
    celle = "".join(f'<figure><img src="{f}" class="big"><div class="prova">{sf}<img src="{f}" class="vera"></div><figcaption>{f[:-4]}</figcaption></figure>' for f in fatti)
    html = f"""<!DOCTYPE html><html lang="it"><meta charset="utf-8"><title>Varianti: {descrizione}</title><style>
body{{background:#222;color:#eee;font-family:sans-serif}} figure{{display:inline-block;margin:12px;text-align:center}}
img{{image-rendering:pixelated}} .big{{width:{lato * 12}px;background:repeating-conic-gradient(#555 0 25%,#444 0 50%) 0 0/16px 16px}}
.prova{{position:relative;margin-top:8px}} .hud{{display:block;max-width:320px}} .vera{{position:absolute;left:20px;top:20px;width:{lato * 3}px}}
</style><h1>{descrizione}</h1><p>Varianti proposte dal modello locale. Scegli il numero in chat.</p>{celle}</html>"""
    open(os.path.join(uscita, "finestra.html"), "w", encoding="utf8").write(html)
    print(f"{len(fatti)}/{n} varianti valide; caricamento {carica:.0f}s; {sum(tempi) / max(1, len(tempi)):.1f}s a variante; finestra: {os.path.join(uscita, 'finestra.html')}")

if __name__ == "__main__":
    main(*sys.argv[1:])
