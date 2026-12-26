// Prova del sito del team: costruisce out/sito, lo apre con Chrome automatico come PC e come telefono
// e controlla gli adesivi delle mod (sito/adesivi.js). GitHub è simulato: nessuna lettura vera, niente limiti.
// Poi apre ogni scheda in ogni vista del menu e si ferma se una finestra resta vuota.
//   npm run prova-sito                         foto in out/prova-sito/ (pc.png, telefono.png, viste/)
//   npm run prova-sito -- --prima <cartella>   dice quali viste sono cambiate rispetto alle foto di un giro precedente
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sito = path.join(root, "out", "sito");
const foto = path.join(root, "out", "prova-sito");
// --prima: si controlla subito, così una cartella sbagliata non diventa "tutte le viste sono nuove".
// Va bene la copia di out/prova-sito/ o solo la sua viste/, non quella vera: questo giro la riscrive.
const iPrima = process.argv.indexOf("--prima");
const conFoto = (d) => fs.existsSync(d) && fs.readdirSync(d).some((f) => f.endsWith(".png"));
const data = iPrima > 0 ? path.resolve(process.argv[iPrima + 1] || "") : null;
const prima = data && [path.join(data, "viste"), data].find(conFoto);
const daFoto = prima ? path.relative(foto, prima) : "";
if (data && !(daFoto.startsWith("..") || path.isAbsolute(daFoto))) {
  console.error(prima ? `${prima} viene riscritta da questo giro: copiala prima altrove e passa la copia.` : `Con --prima serve una cartella con le foto di un giro precedente: in ${data} non ce ne sono.`);
  process.exit(1);
}
const errori = [];
const ok = (testo) => console.log("  ok  " + testo);
const prova = async (nome, fn) => {
  try {
    await fn();
    ok(nome);
  } catch (e) {
    errori.push(nome);
    const testo = String(e.message || e);
    console.log("  NO  " + nome + "\n      " + (e.generatedMessage === false ? testo : testo.split("\n")[0]));
  }
};

// ---------- 1. scelta degli adesivi, senza browser ----------
console.log("Scelta degli adesivi:");
const { scegliAdesivi } = await import(pathToFileURL(path.join(root, "sito", "adesivi.js")));
const mods = [{ id: "a", nome: "Mod A", rp: "a_rp" }, { id: "b", nome: "Mod B", rp: "b_rp" }];
const c = (mod, id, tipo, modificato, extra = {}) => ({ mod, id, tipo, modificato, texture: `t/${id}.png`, ...extra });
const contenuti = [
  c("a", "a:vecchio", "oggetto", "2026-01-01"),
  c("a", "a:nuovo", "oggetto", "2026-11-30"),
  c("a", "a:blocco", "blocco", "2026-06-01"),
  c("a", "a:mob", "entita", "2026-12-01"),
  c("a", "a:senza", "oggetto", "2026-12-01", { texture: null }),
  c("a", "a:freccia", "oggetto", "2026-12-01", { dentro: "a:arco" }),
  c("b", "b:uno", "oggetto", "2026-11-27"),
  c("b", "b:due", "oggetto", "2026-11-27"),
  c("b", "b:fiala", "oggetto", "2026-01-01", { impronta: "uguale" }),
  c("b", "b:potere_sangue", "oggetto", "2026-01-01", { impronta: "uguale" }),
];
const proto = [
  { id: "k:katana", tipo: "oggetto", texture: "x/katana.png", aggiornato: "2026-12-01T10:00:00Z" },
  { id: "k:fodero", tipo: "oggetto", texture: "x/fodero.png", aggiornato: "2026-12-02T10:00:00Z" },
  { id: "k:mob", tipo: "entita", texture: "x/mob.png", aggiornato: "2026-12-02T10:00:00Z" },
];
const scelti = scegliAdesivi({ mods, contenuti, prototipi: proto, seme: 20261202 });
const chiavi = scelti.map((a) => a.chiave);
await prova("prima i prototipi, dal più aggiornato", () => assert.deepEqual(chiavi.slice(0, 2), ["k:fodero", "k:katana"]));
await prova("poi l'icona di ogni mod, alternate", () => assert.deepEqual(chiavi.slice(2, 4), ["pack:a", "pack:b"]));
await prova("dentro una mod, il contenuto più recente prima", () => assert.ok(chiavi.indexOf("a:nuovo") < chiavi.indexOf("a:blocco") && chiavi.indexOf("a:blocco") < chiavi.indexOf("a:vecchio")));
await prova("le mod si alternano", () => assert.deepEqual(scelti.slice(2, 8).map((a) => a.mod), ["a", "b", "a", "b", "a", "b"]));
await prova("niente entità, contenuti senza icona o dentro un altro", () => assert.ok(!["a:mob", "a:senza", "a:freccia", "k:mob"].some((k) => chiavi.includes(k))));
await prova("stesso giorno, stesso ordine", () => assert.deepEqual(scegliAdesivi({ mods, contenuti, prototipi: proto, seme: 20261202 }).map((a) => a.chiave), chiavi));
await prova("rispetta il massimo", () => assert.equal(scegliAdesivi({ mods, contenuti, massimo: 3 }).length, 3));
await prova("nessun doppione", () => assert.equal(new Set(chiavi).size, chiavi.length));
await prova("la stessa immagine una volta sola", () => assert.equal(chiavi.filter((k) => ["b:fiala", "b:potere_sangue"].includes(k)).length, 1));
const famiglie = [1, 2, 3, 4].map((n) => c("a", `a:bacchetta_${n}`, "oggetto", "2026-11-26")).concat([1, 2].map((n) => c("a", `a:anello_${n}`, "oggetto", "2026-11-26")));
await prova("la stessa famiglia non si ripete di fila", () => {
  const f = scegliAdesivi({ mods: [mods[0]], contenuti: famiglie, seme: 5 }).slice(1).map((a) => a.chiave.split(":")[1].split("_")[0]);
  for (let k = 1; k < 4; k++) assert.notEqual(f[k], f[k - 1], f.join(" "));
});

// ---------- 2. il sito vero, nel browser ----------
console.log("Il sito nel browser:");
execFileSync(process.execPath, [path.join(root, "scripts", "sito.mjs")], { cwd: root, stdio: "ignore" });
fs.mkdirSync(foto, { recursive: true });
const tipi = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html");
  const file = path.join(sito, path.normalize(rel));
  if (!file.startsWith(sito) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": tipi[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const indirizzo = `http://127.0.0.1:${server.address().port}/`;

const { chromium } = await import("playwright");
let browser;
for (const channel of [undefined, "chrome", "msedge"]) {
  try {
    browser = await chromium.launch(channel ? { channel } : {});
    break;
  } catch {}
}
if (!browser) {
  console.log("Nessun Chrome disponibile per la prova nel browser.");
  process.exit(1);
}

async function pagina(opzioni) {
  const ctx = await browser.newContext(opzioni);
  const p = await ctx.newPage();
  const problemi = [];
  p.on("pageerror", (e) => problemi.push(e.message));
  // GitHub simulato: nessuna proposta, nessuna release.
  await p.route("https://api.github.com/**", (r) => r.fulfill({ status: r.request().url().includes("/releases/") ? 404 : 200, contentType: "application/json", body: "[]" }));
  await p.goto(indirizzo);
  await p.waitForSelector(".adesivo img", { state: "attached", timeout: 15000 });
  await p.waitForTimeout(800);
  return { p, ctx, problemi };
}

// PC
{
  const { p, ctx, problemi } = await pagina({ viewport: { width: 1440, height: 900 } });
  const misure = await p.evaluate(() => {
    const main = document.querySelector("main").getBoundingClientRect();
    const testata = document.querySelector(".testata").getBoundingClientRect();
    const ad = [...document.querySelectorAll("#adesivi .adesivo")].map((a) => a.getBoundingClientRect());
    return { main: { left: main.left, right: main.right }, fondoTestata: testata.bottom + scrollY, ad: ad.map((r) => ({ left: r.left, right: r.right, top: r.top + scrollY })), img: [...document.querySelectorAll("#adesivi img")].map((i) => i.getAttribute("src")), lato: document.querySelector("#adesivi .adesivo")?.offsetWidth || 0, striscia: !document.getElementById("striscia").hidden, larga: document.documentElement.scrollWidth > innerWidth };
  });
  await prova("PC: almeno 30 adesivi nei margini, grandi almeno 100 px", () => assert.ok(misure.ad.length >= 30 && misure.lato >= 100, `sono ${misure.ad.length}, lato ${misure.lato}`));
  await prova("PC: nessuna immagine ripetuta", () => assert.equal(new Set(misure.img).size, misure.img.length));
  await prova("PC: nessun adesivo sopra il testo", () => assert.ok(misure.ad.every((r) => r.right <= misure.main.left || r.left >= misure.main.right)));
  await prova("PC: nessun adesivo sopra la testata", () => assert.ok(misure.ad.every((r) => r.top >= misure.fondoTestata)));
  await prova("PC: adesivi su tutti e due i lati", () => assert.ok(misure.ad.some((r) => r.right <= misure.main.left) && misure.ad.some((r) => r.left >= misure.main.right)));
  await prova("PC: niente striscia, niente scorrimento di lato", () => assert.ok(!misure.striscia && !misure.larga));
  await prova("PC: le icone si caricano", async () => {
    const rotte = await p.evaluate(() => [...document.querySelectorAll("#adesivi img")].filter((i) => i.complete && !i.naturalWidth).map((i) => i.alt));
    assert.deepEqual(rotte, []);
  });
  await p.screenshot({ path: path.join(foto, "pc.png") });
  await p.screenshot({ path: path.join(foto, "pc-intera.png"), fullPage: true });
  await prova("PC: un adesivo apre il visore 3D", async () => {
    await p.locator("#adesivi .adesivo:not(.pack)").first().click();
    await p.waitForSelector("dialog#finestra[open]", { timeout: 5000 });
  });
  await prova("PC: nessun errore nella pagina", () => assert.deepEqual(problemi, []));
  await ctx.close();
}

// Telefono
{
  const { p, ctx, problemi } = await pagina({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const m = await p.evaluate(() => ({
    striscia: !document.getElementById("striscia").hidden,
    nellaStriscia: document.querySelectorAll("#striscia .adesivo").length,
    neiMargini: document.querySelectorAll("#adesivi .adesivo").length,
    larga: document.documentElement.scrollWidth > innerWidth,
  }));
  await prova("Telefono: striscia \"Ultime novità\" con almeno 20 adesivi", () => assert.ok(m.striscia && m.nellaStriscia >= 20, JSON.stringify(m)));
  await prova("Telefono: niente adesivi nei margini", () => assert.equal(m.neiMargini, 0));
  await prova("Telefono: la pagina non scorre di lato", () => assert.ok(!m.larga));
  await p.screenshot({ path: path.join(foto, "telefono.png") });
  await prova("Telefono: nessun errore nella pagina", () => assert.deepEqual(problemi, []));
  await ctx.close();
}

// ---------- 3. ogni scheda, ogni vista ----------
// Apre tutte le schede e tutte le viste e misura l'immagine del riquadro 3D: una vista vuota, o con
// l'oggetto così piccolo che non si capisce cos'è, per chi guarda è una finestra rotta.
// Salva una foto per vista in out/prova-sito/viste/. Con --prima <cartella> (le foto di un giro
// fatto su main) elenca le viste nuove e quelle cambiate: sono quelle da guardare a occhio.
console.log("Ogni scheda, ogni vista:");
// Rotta = oggetto piccolo e rado: meno del 2% del riquadro E tutto dentro un rettangolo sotto il 5%
// (un puntino, un bastoncino, niente). Una piantina sottile ma grande passa.
const MIN_PIENO = 0.02, MIN_INGOMBRO = 0.05;
const cartellaViste = path.join(foto, "viste");
fs.rmSync(cartellaViste, { recursive: true, force: true });
fs.mkdirSync(cartellaViste, { recursive: true });
{
  const { p, ctx, problemi } = await pagina({ viewport: { width: 1280, height: 900 } });
  // Parte del riquadro diversa dallo sfondo (colore dell'angolo) e, se c'è, parte diversa dalla foto di prima.
  const misura = (png, vecchia) => p.evaluate(async ([a, b]) => {
    const pixel = async (b64) => {
      const img = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))], { type: "image/png" }));
      const c = new OffscreenCanvas(img.width, img.height);
      c.getContext("2d").drawImage(img, 0, 0);
      return c.getContext("2d").getImageData(0, 0, img.width, img.height);
    };
    const d = await pixel(a);
    const lontano = (x, y, i, j) => Math.max(Math.abs(x[i] - y[j]), Math.abs(x[i + 1] - y[j + 1]), Math.abs(x[i + 2] - y[j + 2])) > 24;
    // Lo sfondo è il colore del riquadro, lo stesso che usa il visore (sito/visore.js, coloreSfondo).
    const sfondo = getComputedStyle(document.getElementById("tela-box")).backgroundColor.match(/\d+/g).map(Number);
    // Senza i 3 pixel del bordo; ingombro = rettangolo che contiene tutto l'oggetto.
    let pieni = 0, x0 = d.width, y0 = d.height, x1 = -1, y1 = -1;
    for (let y = 3; y < d.height - 3; y++)
      for (let x = 3; x < d.width - 3; x++)
        if (lontano(d.data, sfondo, (y * d.width + x) * 4, 0)) {
          pieni++;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
    const area = (d.width - 6) * (d.height - 6);
    const r = { pieno: pieni / area, ingombro: x1 < 0 ? 0 : ((x1 - x0 + 1) * (y1 - y0 + 1)) / area };
    if (b) {
      const v = await pixel(b);
      let diversi = 0;
      if (v.width !== d.width || v.height !== d.height) diversi = d.width * d.height;
      else for (let i = 0; i < d.data.length; i += 4) if (lontano(d.data, v.data, i, i)) diversi++;
      r.cambiato = diversi / (d.width * d.height);
    }
    return r;
  }, [png.toString("base64"), vecchia ? vecchia.toString("base64") : null]);

  const rotte = [], nuove = [], cambiate = [], siMuovono = [], misure = [], fatte = new Set();
  let quante = 0;
  const n = await p.locator("#contenuti .scheda").count();
  for (let i = 0; i < n; i++) {
    const scheda = p.locator("#contenuti .scheda").nth(i);
    await scheda.scrollIntoViewIfNeeded();
    await scheda.click();
    await p.waitForSelector("dialog#finestra[open]", { timeout: 5000 });
    const id = (await p.locator("#finestra code").first().textContent().catch(() => "")) || `scheda-${i}`;
    const viste = await p.evaluate(() => [...document.querySelectorAll("#scelta-vista option")].map((o) => o.value));
    for (const vista of viste.length ? viste : [""]) {
      if (vista) await p.selectOption("#scelta-vista", vista);
      const nome = `${id}${vista ? " · " + vista : ""}`;
      const file = `${id.replace(/[^a-z0-9_]/gi, "_")}${vista ? "__" + vista : ""}.png`;
      quante++;
      let s = "";
      for (let k = 0; k < 60 && (!s || /Caricamento/.test(s)); k++) {
        await p.waitForTimeout(250);
        s = await p.locator("#visore-stato").textContent();
      }
      await p.waitForTimeout(250);
      if (/Caricamento/.test(s)) { rotte.push(`${nome}: ferma su "Caricamento…" dopo 15 s`); continue; }
      if (/Non riesco/.test(s)) { rotte.push(`${nome}: ${s.slice(0, 90)}`); continue; }
      if (await p.locator("#tela").isHidden()) {
        // Solo una scritta: va bene per una scheda senza scelte (es. entità invisibile), non per una
        // vista che si sceglie dal menu (es. "In mano" di un oggetto invisibile in mano).
        if (vista) rotte.push(`${nome}: vista senza immagine, solo la scritta "${s.slice(0, 60)}"`);
        if (prima && vista && !fs.existsSync(path.join(prima, file))) nuove.push(nome + " (solo scritta)");
        if (prima && fs.existsSync(path.join(prima, file))) cambiate.push(`${nome} (ora solo la scritta "${s.slice(0, 50)}")`);
        fatte.add(file);
        continue;
      }
      // La foto senza la scritta sopra il riquadro.
      await p.locator("#visore-stato").evaluate((e) => (e.style.visibility = "hidden"));
      const png = await p.locator("#tela").screenshot({ path: path.join(cartellaViste, file) });
      await p.locator("#visore-stato").evaluate((e) => (e.style.visibility = ""));
      const vecchia = prima && fs.existsSync(path.join(prima, file)) ? fs.readFileSync(path.join(prima, file)) : null;
      const m = await misura(png, vecchia);
      misure.push([m.pieno, nome, m.ingombro]);
      fatte.add(file);
      if (m.pieno < MIN_PIENO && m.ingombro < MIN_INGOMBRO)
        rotte.push(`${nome}: riquadro ${m.pieno === 0 ? "vuoto" : `quasi vuoto (oggetto su ${(m.pieno * 100).toFixed(2)}% del riquadro, dentro un rettangolo del ${(m.ingombro * 100).toFixed(1)}%)`}`);
      if (prima && !vecchia) nuove.push(nome);
      else if (prima && m.cambiato > 0.002) {
        // Se si muove (animazione), due foto di fila sono già diverse: il confronto con prima non dice niente.
        await p.locator("#visore-stato").evaluate((e) => (e.style.visibility = "hidden"));
        await p.waitForTimeout(500);
        const dopo = await p.locator("#tela").screenshot();
        await p.locator("#visore-stato").evaluate((e) => (e.style.visibility = ""));
        if ((await misura(png, dopo)).cambiato > 0.002) siMuovono.push(nome);
        else cambiate.push(`${nome} (${(m.cambiato * 100).toFixed(1)}% diverso)`);
      }
    }
    await p.locator("#chiudi").click();
  }
  await prova(`${n} schede, ${quante} viste: nessuna vuota, ferma o in errore`, () => assert.ok(!rotte.length, `${rotte.length} viste rotte:${rotte.map((x) => "\n        " + x).join("")}`));
  await prova("Visore: nessun errore nella pagina", () => assert.deepEqual(problemi, []));
  misure.sort((a, b) => a[0] - b[0]);
  console.log(`      le più piccole: ${misure.slice(0, 3).map(([x, nome, r]) => `${nome} ${(x * 100).toFixed(1)}% (rettangolo ${(r * 100).toFixed(1)}%)`).join(", ")}`);
  if (prima) {
    const sparite = fs.readdirSync(prima).filter((f) => f.endsWith(".png") && !fatte.has(f));
    console.log(`  Confronto con ${prima}: guarda a occhio queste foto in out/prova-sito/viste/`);
    console.log(`    viste nuove (${nuove.length}):${nuove.map((x) => "\n      " + x).join("") || " nessuna"}`);
    console.log(`    viste sparite (${sparite.length}):${sparite.map((x) => "\n      " + x).join("") || " nessuna"}`);
    if (siMuovono.length) console.log(`    si muovono, confronto non affidabile (${siMuovono.length}): ${siMuovono.join(", ")}`);
    console.log(`    viste cambiate (${cambiate.length}):${cambiate.map((x) => "\n      " + x).join("") || " nessuna"}`);
  }
  await ctx.close();
}

await browser.close();
server.close();
console.log(errori.length ? `\n${errori.length} controlli non passati.` : `\nTutto a posto. Foto in out/prova-sito/.`);
process.exit(errori.length ? 1 : 0);
