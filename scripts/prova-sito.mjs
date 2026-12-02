// Prova del sito del team: costruisce out/sito, lo apre con Chrome automatico come PC e come telefono
// e controlla gli adesivi delle mod (sito/adesivi.js). GitHub è simulato: nessuna lettura vera, niente limiti.
//   npm run prova-sito      foto in out/prova-sito/ (pc.png, telefono.png)
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sito = path.join(root, "out", "sito");
const foto = path.join(root, "out", "prova-sito");
const errori = [];
const ok = (testo) => console.log("  ok  " + testo);
const prova = async (nome, fn) => {
  try {
    await fn();
    ok(nome);
  } catch (e) {
    errori.push(nome);
    console.log("  NO  " + nome + "\n      " + String(e.message || e).split("\n")[0]);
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

await browser.close();
server.close();
console.log(errori.length ? `\n${errori.length} controlli non passati.` : `\nTutto a posto. Foto in out/prova-sito/.`);
process.exit(errori.length ? 1 : 0);
