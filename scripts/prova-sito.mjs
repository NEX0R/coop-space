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

// ---------- 1-bis. attachable e copertura, sui dati ----------
console.log("Attachable e anteprima parziale:");
const { preparaAttachable, geometriaArmaturaVanilla, posaPrimaPersona, schermoPrimaPersona } = await import(pathToFileURL(path.join(root, "sito", "attachable.js")));
// Caso fisso: un'arma con attachable come quelle del Deathmatch (ancora solo nella proposta #76).
const arma = preparaAttachable({
  descrizione: {
    identifier: "coop:prova_arma",
    geometry: { default: "geometry.coop.prova_arma" },
    textures: { default: "textures/entity/prova_arma" },
    animations: { prima: "animation.coop.prova.prima_persona", terza: "animation.coop.prova.terza_persona" },
    scripts: { animate: [{ prima: "context.is_first_person == 1.0" }, { terza: "context.is_first_person == 0.0" }] },
    render_controllers: ["controller.render.item_default"],
  },
  geo: { description: { identifier: "geometry.coop.prova_arma", texture_width: 32, texture_height: 32 }, bones: [{ name: "arma", pivot: [0, 0, 0], cubes: [{ origin: [-1, 0, -8], size: [2, 2, 16], uv: [0, 0] }] }] },
  texture: "prova_arma.png",
  animazioni: {
    prima: { completo: "animation.coop.prova.prima_persona", dati: { loop: true, bones: { arma: { rotation: [91.2, -53.1, 133.9], position: [5.3, 10.6, 2.4] } } } },
    terza: { completo: "animation.coop.prova.terza_persona", dati: { loop: true, bones: { arma: { rotation: [-20, 180, 0], position: [0, 20, -4] } } } },
  },
  renderControllers: [],
});
await prova("arma con attachable: viste prima e terza persona", () => assert.deepEqual(Object.keys(arma.viste).sort(), ["prima", "terza"]));
await prova("prima persona: posa cotta nelle coordinate degli occhi, un osso per cubo", () => {
  assert.equal(arma.viste.prima.primaPersona, true);
  assert.deepEqual(arma.viste.prima.geo.bones.map((o) => o.name), ["__prima_arma_0"]);
  assert.deepEqual(arma.viste.prima.avvia, ["__prima_arma_0"]);
  assert.ok(arma.viste.prima.animazioni.__prima_arma_0.bones.__prima_arma_0.rotation.every(Number.isFinite));
  assert.deepEqual(arma.viste.terza.animazioni.terza.bones.arma.rotation, [-20, 180, 0]);
});
// Rotazioni che la prima persona cotta non sa rendere esatte: devono essere dichiarate in
// "anteprima parziale", non mostrate sbagliate in silenzio (revisione di Claude Code, PR #82).
const armaCon = (geo) =>
  preparaAttachable({
    descrizione: {
      identifier: "coop:prova_arma",
      geometry: { default: "geometry.coop.prova_arma" },
      textures: { default: "textures/entity/prova_arma" },
      animations: { prima: "animation.coop.prova.prima_persona" },
      scripts: { animate: [{ prima: "context.is_first_person == 1.0" }] },
      render_controllers: ["controller.render.item_default"],
    },
    geo,
    texture: "prova_arma.png",
    animazioni: {
      prima: { completo: "animation.coop.prova.prima_persona", dati: { loop: true, bones: { arma: { rotation: [91.2, -53.1, 133.9], position: [5.3, 10.6, 2.4] } } } },
    },
    renderControllers: [],
  });
const geoArma = (osso) => ({
  description: { identifier: "geometry.coop.prova_arma", texture_width: 32, texture_height: 32 },
  bones: [{ name: "arma", pivot: [0, 0, 0], cubes: [{ origin: [-1, 0, -8], size: [2, 2, 16], uv: [0, 0] }], ...osso }],
});
await prova("prima persona con cubo ruotato: dichiarato in anteprima parziale", () => {
  const a = armaCon(geoArma({ cubes: [{ origin: [-1, 0, -8], size: [2, 2, 16], uv: [0, 0], pivot: [0, 1, 0], rotation: [0, 45, 0] }] }));
  assert.ok(a.parziale.some((n) => n.includes("cubi ruotati")), a.parziale.join("; "));
});
await prova("prima persona con osso ruotato nel modello e nell'animazione: dichiarato", () => {
  const a = armaCon(geoArma({ rotation: [0, 10, 0] }));
  assert.ok(a.parziale.some((n) => n.includes("sia nel modello sia nell'animazione")), a.parziale.join("; "));
});
await prova("prima persona senza rotazioni nel modello: nessun avviso di rotazione", () => {
  assert.ok(!arma.parziale.some((n) => n.includes("cubi ruotati") || n.includes("sia nel modello")), arma.parziale.join("; "));
  const zero = armaCon(geoArma({ rotation: [0, 0, 0], cubes: [{ origin: [-1, 0, -8], size: [2, 2, 16], uv: [0, 0], rotation: [0, 0, 0] }] }));
  assert.ok(!zero.parziale.some((n) => n.includes("cubi ruotati") || n.includes("sia nel modello")), zero.parziale.join("; "));
});
// Riferimento fisso: scripts/anteprima-prima-persona.py (ramo deathmatch-1v1).
// Punta della canna [0,3,17] vicino al mirino (centro), impugnatura [0,3,-7] in basso a
// destra; con i valori storti di 778edc4 (osso "corpo" ruotato) la punta deve stare lontana
// dal centro: se questa prova passa anche con i valori storti, non sta controllando niente.
const ARMI_PRIMA_PERSONA = [
  ["Revolver", [91.2, -53.1, 133.9], [5.3, 10.6, 2.4], [0, -90, 0]],
  ["Carabina", [94.6, -53.8, 131.0], [7.7, 10.1, 4.8], [0, -45, 0]],
];
for (const [nome, rotation, position, corpoStorto] of ARMI_PRIMA_PERSONA) {
  await prova(`prima persona ${nome}: punta vicino al mirino, impugnatura in basso a destra`, () => {
    const catena = [{ pivot: [0, 0, 0], rotation, position }];
    const punta = schermoPrimaPersona(posaPrimaPersona([0, 3, 17], catena));
    const impugnatura = schermoPrimaPersona(posaPrimaPersona([0, 3, -7], catena));
    assert.ok(punta.x > 0.53 && punta.x < 0.62 && punta.y > 0.52 && punta.y < 0.6, `punta ${JSON.stringify(punta)}`);
    assert.ok(impugnatura.x > 0.8 && impugnatura.y > 0.75, `impugnatura ${JSON.stringify(impugnatura)}`);
  });
  await prova(`prima persona ${nome} storta (778edc4): la punta NON è vicino al mirino`, () => {
    const catena = [
      { pivot: [0, 0, 0], rotation, position },
      { pivot: [0, 0, 0], rotation: corpoStorto },
    ];
    const punta = schermoPrimaPersona(posaPrimaPersona([0, 3, 17], catena));
    assert.ok(punta.x < 0.45, `punta storta ${JSON.stringify(punta)}: la prova non distingue dritto da storto`);
  });
}
await prova("armatura del gioco base: solo la vista indossato, con le ossa giuste", () => {
  const campioni = {
    "geometry.player.armor.base": { texturewidth: 64, textureheight: 32, bones: [
      { name: "body", pivot: [0, 24, 0], cubes: [{ origin: [-4, 12, -2], size: [8, 12, 4], uv: [16, 16] }] },
      { name: "head", pivot: [0, 24, 0], parent: "body", cubes: [{ origin: [-4, 24, -4], size: [8, 8, 8], uv: [0, 0] }] },
      { name: "hat", pivot: [0, 24, 0], parent: "head", neverRender: true, cubes: [{ origin: [-4, 24, -4], size: [8, 8, 8], uv: [32, 0], inflate: 0.5 }] },
    ] },
    "geometry.player.armor1:geometry.player.armor.base": { bones: [{ name: "head", inflate: 1 }, { name: "hat", inflate: 1.5, neverRender: false }] },
    "geometry.player.armor.helmet:geometry.player.armor1": { bones: [{ name: "body", reset: true }] },
  };
  const geo = geometriaArmaturaVanilla(campioni, "geometry.humanoid.armor.helmet");
  assert.deepEqual(geo.bones.filter((o) => (o.cubes || []).length && !o.neverRender).map((o) => o.name), ["head", "hat"]);
  const elmo = preparaAttachable({
    descrizione: { identifier: "coop:prova_elmo", geometry: { default: "geometry.humanoid.armor.helmet" }, textures: { default: "textures/models/armor/prova_1" }, render_controllers: ["controller.render.armor"] },
    geo, texture: "prova_1.png", slotIndossato: "head",
  });
  assert.deepEqual(Object.keys(elmo.viste), ["indossato"]);
});

// ---------- 2. il sito vero, nel browser ----------
console.log("Il sito nel browser:");
execFileSync(process.execPath, [path.join(root, "scripts", "sito.mjs")], { cwd: root, stdio: "ignore" });
const datiSito = JSON.parse(fs.readFileSync(path.join(sito, "dati.json"), "utf8"));
const contenuto = (id) => datiSito.contenuti.find((x) => x.id === id);
await prova("geometria vuota (vamp:potere_morso): in mano è invisibile, niente viste 3D", () => {
  const c = contenuto("vamp:potere_morso");
  assert.equal(c.attachable.invisibile, true);
  assert.deepEqual(Object.keys(c.attachable.viste), []);
});
await prova("anello diurno: prima persona con la parte giusta, terza con la mano destra", () => {
  const viste = contenuto("vamp:anello_diurno").attachable.viste;
  assert.deepEqual(Object.keys(viste).sort(), ["prima", "terza"]);
  assert.ok(viste.prima.geo.bones.some((o) => o.name.startsWith("__prima_anello_fp_")) && !viste.prima.geo.bones.some((o) => o.name.includes("anello_dx")));
  assert.ok(viste.terza.geo.bones.some((o) => o.name === "anello_dx") && !viste.terza.geo.bones.some((o) => o.name === "anello_fp"));
});
await prova("medaglione: solo indossato (in mano il gioco non lo mostra)", () =>
  assert.deepEqual(Object.keys(contenuto("vamp:medaglione").attachable.viste), ["indossato"]));
await prova("geometrie attachable attuali: nessuna segnalata per cubi/ossa ruotati", () => {
  const segnalati = datiSito.contenuti.filter((x) => (x.parziale || []).some((n) => n.includes("cubi ruotati") || n.includes("sia nel modello")));
  assert.deepEqual(segnalati.map((x) => x.id), []);
});
await prova("anteprima parziale dichiarata: part_visibility, scala, stati", () => {
  assert.ok(contenuto("coop:progetto_compattatore").parziale.some((n) => n.includes("part_visibility")));
  assert.ok(contenuto("vamp:pipistrello").parziale.some((n) => n.includes("scripts.scale")));
  assert.ok(contenuto("coop:tubo").parziale.some((n) => n.includes("stati del blocco")));
});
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
  // Le librerie del visore (three, bridge-model-viewer) le scarica Node: così la prova
  // del visore funziona anche dove il browser automatico non arriva alla CDN.
  await p.route("https://cdn.jsdelivr.net/**", async (r) => {
    try {
      const risposta = await fetch(r.request().url());
      await r.fulfill({ status: risposta.status, contentType: "text/javascript", body: await risposta.text() });
    } catch {
      await r.abort();
    }
  });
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
    await p.locator("#chiudi").click();
  });
  // Viste in mano/indossato nel visore vero: si cerca il contenuto e si apre la scheda.
  const apriScheda = async (cerca) => {
    await p.fill("#cerca", cerca);
    await p.waitForTimeout(300);
    await p.locator("#contenuti .scheda:visible").first().click();
    await p.waitForSelector("dialog#finestra[open]", { timeout: 5000 });
  };
  const opzioniVista = () => p.evaluate(() => [...document.querySelectorAll("#scelta-vista option")].map((o) => o.textContent));
  const statoVisore = () => p.evaluate(() => document.getElementById("visore-stato").textContent);
  await prova("PC: anello diurno con Inventario, prima e terza persona", async () => {
    await apriScheda("anello_diurno");
    const opzioni = await opzioniVista();
    assert.ok(opzioni.includes("Inventario") && opzioni.includes("In mano · prima persona") && opzioni.includes("In mano · terza persona"), opzioni.join(" | "));
    await p.waitForFunction(() => document.getElementById("visore-stato").textContent.includes("prima persona"), null, { timeout: 15000 });
    // Prima persona: camera fissa negli occhi [0,24,0], FOV 70°, schermo 16:9, mirino
    // al centro, niente trascinamento. Se la camera inquadra il modello, è la vista
    // sbagliata (arma di profilo) e questa prova deve fallire.
    const prima = await p.evaluate(() => {
      const box = document.getElementById("tela-box").getBoundingClientRect();
      const didascalia = document.getElementById("visore-stato").getBoundingClientRect();
      return {
        camera: window.__visore.camera.position.toArray(),
        fov: window.__visore.camera.fov,
        trascinamento: window.__visore.controls.enabled,
        mirino: !document.getElementById("mirino").hidden,
        rapporto: box.width / box.height,
        // La didascalia sta sotto il riquadro: dentro copriva l'arma in basso a destra.
        didascaliaSotto: didascalia.top >= box.bottom - 1 && didascalia.height > 0,
      };
    });
    assert.equal(prima.didascaliaSotto, true, JSON.stringify(prima));
    assert.ok(prima.camera.every((v, i) => Math.abs(v - [0, 24, 0][i]) < 1e-9), JSON.stringify(prima));
    assert.equal(prima.fov, 70);
    assert.equal(prima.trascinamento, false);
    assert.equal(prima.mirino, true);
    assert.ok(Math.abs(prima.rapporto - 16 / 9) < 0.02, `rapporto schermo ${prima.rapporto}`);
    await p.screenshot({ path: path.join(foto, "visore-prima-persona.png") });
    await p.selectOption("#scelta-vista", "inventario");
    await p.waitForFunction(() => document.getElementById("visore-stato").textContent.includes("Icona piatta"), null, { timeout: 15000 });
    assert.equal(await p.evaluate(() => document.getElementById("mirino").hidden), true);
    assert.equal(await p.evaluate(() => window.__visore.controls.enabled), true);
    // Cambi vista rapidi di fila (come alla prima apertura, mentre carica): alla fine
    // deve vincere l'ultima vista scelta, senza restare su "Caricamento…".
    await p.selectOption("#scelta-vista", "prima");
    await p.selectOption("#scelta-vista", "terza");
    await p.selectOption("#scelta-vista", "prima");
    // Non basta lo stato: durante i cambi rapidi può essere quello di una vista intermedia.
    // Deve risultare insieme vista scelta, mirino e camera finale negli occhi.
    await p.waitForFunction(
      () =>
        document.getElementById("scelta-vista").value === "prima" &&
        document.getElementById("visore-stato").textContent.includes("prima persona") &&
        !document.getElementById("mirino").hidden &&
        window.__visore.camera.position.toArray().every((v, i) => Math.abs(v - [0, 24, 0][i]) < 1e-9),
      null,
      { timeout: 15000 },
    );
    assert.equal(await p.evaluate(() => document.getElementById("mirino").hidden), false);
    assert.ok((await p.evaluate(() => window.__visore.camera.position.toArray())).every((v, i) => Math.abs(v - [0, 24, 0][i]) < 1e-9));
    await p.locator("#chiudi").click();
  });
  await prova("PC: potere con geometria vuota, in mano è invisibile", async () => {
    await apriScheda("potere_morso");
    assert.deepEqual(await opzioniVista(), ["Inventario", "In mano"]);
    await p.selectOption("#scelta-vista", "mano");
    await p.waitForFunction(() => document.getElementById("visore-stato").textContent.includes("In mano è invisibile"), null, { timeout: 15000 });
    assert.equal(await p.evaluate(() => document.getElementById("tela").hidden), true);
    await p.locator("#chiudi").click();
  });
  await prova("PC: medaglione indossato, con anteprima parziale in scheda", async () => {
    await apriScheda("medaglione");
    assert.deepEqual(await opzioniVista(), ["Inventario", "Indossato"]);
    await p.waitForFunction(() => document.getElementById("visore-stato").textContent.includes("Indossato"), null, { timeout: 15000 });
    assert.ok((await p.evaluate(() => document.getElementById("f-dettagli").innerText)).includes("Anteprima parziale"));
    await p.locator("#chiudi").click();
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
