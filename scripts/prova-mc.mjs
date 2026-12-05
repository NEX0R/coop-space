// Prepara Minecraft sul PC (Windows) per provare l'add-on e lo avvia: niente da importare a mano.
//
//   npm run prova-mc              crea il pacchetto da addon/ (npm run package) e lo installa
//   npm run prova-mc -- 31        scarica l'anteprima della pull request #31 e la installa
//   opzioni: --mondo-nuovo        rifà da zero i due mondi di prova (solo se serve davvero)
//            --salva-inizio       salva i due mondi come "punto iniziale" (dopo il primo ingresso, a tutorial costruiti)
//            --ripristina         riporta i due mondi al punto iniziale (con l'add-on nuovo), dopo una copia di riserva
//            --nuovo-separate     rifà da zero i mondi delle mod separate (es. "Eclissi Viola - prova": riparte il prologo)
//            --pulisci            cancella i mondi di prova "Coop Space ..." vecchi (non quelli tuoi)
//            --non-avviare        installa senza aprire Minecraft
//            --chiudi             chiude Minecraft se è aperto (solo se la persona è già uscita dal mondo)
//
// Cosa fa: si ferma se Minecraft è aperto (mai chiuderlo con la persona dentro un mondo), salva una copia dei mondi di prova, sostituisce i pack "Coop Space" installati con quelli
// nuovi (riconosciuti dall'UUID del manifest, non dal nome), aggiorna l'add-on nei due mondi fissi (li crea la prima volta),
// li mette in cima alla lista e avvia il gioco. Codici: 0 = pronto, 3 = non è stato possibile prepararlo.
//   "Coop Space - laboratorio" (coopLaboratorio): tutto insieme: Coop Space, Sangue Immortale e i progetti personali
//      del gruppo (rami personale-* e proposte con l'etichetta "personale"), questi ultimi solo dentro questo mondo;
//   "Coop Space - le mie mod" (coopMieMod): solo Coop Space (bacchette, scavo, tubi, compattatore), senza i vampiri.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { leggiZip } from "./zip.mjs";

const radice = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = "NEX0R/coop-space";
const PROCESSO = "Minecraft.Windows.exe";
const args = process.argv.slice(2);
const pr = args.find((a) => /^\d+$/.test(a));
const pulisci = args.includes("--pulisci");
const avvia = !args.includes("--non-avviare");

// Uscita con codice 3. Non usa process.exit: dopo un download, su Windows Node si blocca chiudendo.
const FERMATO = Symbol("fermato");
process.on("uncaughtException", (e) => {
  if (e !== FERMATO) {
    console.error(e);
    process.exitCode = 1;
  }
});
const ferma = (msg) => {
  console.error(`\n✗ ${msg}`);
  process.exitCode = 3;
  throw FERMATO;
};
// Fine anticipata senza errori (per --salva-inizio).
const finisci = (msg) => {
  console.log(`
✓ ${msg}`);
  throw FERMATO;
};
const leggiJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, ""));
  } catch {
    return null;
  }
};

if (process.platform !== "win32") ferma("Funziona solo su Windows, dove è installato Minecraft Bedrock.");
const utenti = join(process.env.APPDATA || "", "Minecraft Bedrock", "Users");
const condivisa = join(utenti, "Shared", "games", "com.mojang");
if (!existsSync(condivisa)) ferma(`Non trovo Minecraft Bedrock (${condivisa}). Aprilo una volta e riprova.`);
// La cartella dei mondi è quella del profilo Xbox usato più di recente.
const cartelleMondi = readdirSync(utenti)
  .filter((u) => u !== "Shared")
  .map((u) => join(utenti, u, "games", "com.mojang", "minecraftWorlds"))
  .filter((d) => existsSync(d))
  .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
if (!cartelleMondi.length) ferma("Non trovo la cartella dei mondi: entra una volta in Minecraft con il tuo profilo e riprova.");
const mondi = cartelleMondi[0];

// I due mondi di prova e il loro "punto iniziale" (copia fatta dopo il primo ingresso, a tutorial costruiti).
const MONDI_PROVA = [
  { cartella: "coopLaboratorio", nome: "Coop Space - laboratorio", tutto: true },
  { cartella: "coopMieMod", nome: "Coop Space - le mie mod", tutto: false },
];
const PUNTO_INIZIALE = join(radice, "out", "prova-mc", "punto iniziale");
const aperto = () => spawnSync("tasklist", ["/FI", `IMAGENAME eq ${PROCESSO}`, "/NH"], { encoding: "utf8" }).stdout.includes(PROCESSO);
if (args.includes("--salva-inizio")) {
  if (aperto()) ferma("Minecraft è aperto: esci dal mondo (Salva ed esci), chiudi il gioco e rilancia. Il mondo va copiato a gioco chiuso.");
  const salvati = [];
  for (const m of MONDI_PROVA) {
    const da = join(mondi, m.cartella);
    if (!existsSync(join(da, "level.dat"))) continue;
    const a = join(PUNTO_INIZIALE, m.cartella);
    // il punto iniziale di prima resta come "precedente", per sicurezza
    if (existsSync(a)) {
      rmSync(a + " (precedente)", { recursive: true, force: true });
      cpSync(a, a + " (precedente)", { recursive: true });
      rmSync(a, { recursive: true, force: true });
    }
    cpSync(da, a, { recursive: true });
    salvati.push(`"${m.nome}"`);
  }
  if (!salvati.length) ferma('Non ci sono mondi di prova da salvare: prima "npm run prova-mc", poi entra nei mondi.');
  finisci(`Punto iniziale salvato per ${salvati.join(" e ")} in out/prova-mc/punto iniziale. Per tornarci: npm run prova-mc -- --ripristina`);
}

// ---------- 1. i file da installare ----------
let addon, addonSolo, mondo;
if (pr) {
  const cartella = join(radice, "out", "prova-mc");
  mkdirSync(cartella, { recursive: true });
  for (const nome of ["coop-space.mcaddon", "coop-space-solo.mcaddon", "coop-space-mondo-prova.mcworld"]) {
    const url = `https://github.com/${REPO}/releases/download/anteprima-pr-${pr}/${nome}`;
    console.log(`Scarico ${url}`);
    const r = await fetch(url).catch((e) => ({ ok: false, statusText: e.message }));
    if (!r.ok) {
      await r.body?.cancel().catch(() => {}); // senza, Node su Windows si blocca uscendo
      ferma(`Anteprima della pull request #${pr} non trovata (${r.status || r.statusText}): la build è finita? Dopo la fusione l'anteprima non c'è più, usa "npm run prova-mc" senza numero.`);
    }
    writeFileSync(join(cartella, nome), Buffer.from(await r.arrayBuffer()));
  }
  addon = join(cartella, "coop-space.mcaddon");
  addonSolo = join(cartella, "coop-space-solo.mcaddon");
  mondo = join(cartella, "coop-space-mondo-prova.mcworld");
} else {
  console.log("Creo il pacchetto da addon/ (npm run package)...");
  const r = spawnSync(process.execPath, [join(radice, "scripts", "package.mjs")], { cwd: radice, stdio: "inherit" });
  if (r.status !== 0) ferma("npm run package non è riuscito: correggi l'add-on (npm run verify) e riprova.");
  addon = join(radice, "dist", "coop-space.mcaddon");
  addonSolo = join(radice, "dist", "coop-space-solo.mcaddon");
  mondo = join(radice, "dist", "coop-space-mondo-prova.mcworld");
}
// Mod separate di mods.json (es. Eclissi Viola): .mcaddon e mondo di prova loro, in un mondo fisso a parte
// ("<mod> - prova"). Se l'anteprima non le contiene (pull request che non le tocca) si saltano.
const separate = [];
for (const mod of (leggiJson(join(radice, "mods.json"))?.mods || []).filter((m) => m.separata && m.file && m.mondo)) {
  const cartella = pr ? join(radice, "out", "prova-mc") : join(radice, "dist");
  const file = { addon: join(cartella, mod.file), mondo: join(cartella, mod.mondo) };
  if (pr) {
    for (const [k, nome] of [["addon", mod.file], ["mondo", mod.mondo]]) {
      rmSync(file[k], { force: true });
      const r = await fetch(`https://github.com/${REPO}/releases/download/anteprima-pr-${pr}/${nome}`).catch(() => ({ ok: false }));
      if (r.ok) writeFileSync(file[k], Buffer.from(await r.arrayBuffer()));
      else await r.body?.cancel().catch(() => {});
    }
  }
  if (existsSync(file.addon) && existsSync(file.mondo)) separate.push({ mod, ...file });
}

// ---------- 2. chiudere Minecraft (i pack nuovi si leggono solo all'avvio) ----------
const aspetta = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// Mai chiuderlo a forza: il 27/11 la persona era dentro il laboratorio e le zone non ancora salvate
// sono andate perse. Se è aperto ci si ferma; con --chiudi lo si chiude solo se l'ha chiesto la persona.
if (aperto()) {
  if (!args.includes("--chiudi")) ferma("Minecraft è aperto: esci dal mondo (Salva ed esci), chiudi il gioco e rilancia. Non lo chiudo io: chiudendolo a forza si perdono le zone non ancora salvate.");
  console.log("Minecraft è aperto: lo chiudo (richiesto con --chiudi).");
  spawnSync("taskkill", ["/IM", PROCESSO]);
  for (let i = 0; i < 20 && aperto(); i++) aspetta(500);
  if (aperto()) ferma("Minecraft non si è chiuso: esci dal mondo, chiudilo tu e rilancia.");
}

// Scrive le voci di uno zip (già lette) in una cartella, togliendo il prefisso indicato.
function estrai(voci, prefisso, destinazione) {
  for (const v of voci) {
    if (!v.nome.startsWith(prefisso) || v.nome.endsWith("/")) continue;
    const file = join(destinazione, v.nome.slice(prefisso.length));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, v.dati);
  }
}

// ---------- 3. i pack: sostituiti quelli con lo stesso UUID ----------
const pack = [];
let uuidBp;
for (const file of [addon, ...separate.map((s) => s.addon)]) {
  const vociAddon = leggiZip(readFileSync(file));
  const questi = [];
  for (const v of vociAddon.filter((x) => /^[^/]+\/manifest\.json$/.test(x.nome))) {
    const m = JSON.parse(v.dati.toString("utf8").replace(/^﻿/, ""));
    const risorse = (m.modules || []).some((x) => x.type === "resources");
    questi.push({ prefisso: v.nome.replace("manifest.json", ""), uuid: m.header.uuid, nome: m.header.name, tipo: risorse ? "resource_packs" : "behavior_packs" });
  }
  if (!questi.length) ferma(`${file} non contiene pack.`);
  uuidBp ??= questi.find((p) => p.tipo === "behavior_packs")?.uuid;
  pack.push(...questi);
  for (const p of questi) {
    const base = join(condivisa, p.tipo);
    mkdirSync(base, { recursive: true });
    for (const d of readdirSync(base)) {
      if (leggiJson(join(base, d, "manifest.json"))?.header?.uuid === p.uuid) {
        rmSync(join(base, d), { recursive: true, force: true });
        console.log(`Tolto il pack vecchio ${p.tipo}/${d}`);
      }
    }
    // Una cartella per pack (Coop Space e Sangue Immortale, logica e grafica): con un nome fisso il
    // secondo pack sovrascriveva il primo (successo il 27/11 con la PR #48).
    const cartella = p.prefisso.replace(/\/$/, "");
    estrai(vociAddon, p.prefisso, join(base, cartella));
    console.log(`Installato "${p.nome}" in ${p.tipo}/${cartella}`);
  }
}

// ---------- 4. i due mondi di prova, sempre gli stessi ----------
// Ogni mondo si porta dentro la sua copia dei pack: nei mondi si sostituiscono solo quelle copie e l'elenco dei
// pack attivi (world_*_packs.json). Il resto (db/ = costruzioni, level.dat = impostazioni) resta. Con --mondo-nuovo
// si rifanno da zero (solo per le cose che nascono quando il mondo viene generato); con --ripristina si torna al
// punto iniziale salvato con --salva-inizio.
const vociMondo = leggiZip(readFileSync(mondo));
const versione = vociMondo.find((v) => v.nome === "levelname.txt")?.dati.toString("utf8").trim().replace(/^Coop Space /, "") || "?";
const json = (x) => Buffer.from(JSON.stringify(x, null, 2) + "\n");
const manifestDi = (voci, prefisso) => JSON.parse(voci.find((v) => v.nome === prefisso + "manifest.json").dati.toString("utf8").replace(/^\uFEFF/, ""));
const ePack = (n) => /^(behavior_packs|resource_packs)\//.test(n) || /^world_(behavior|resource)_pack(s|_history)\.json$/.test(n);
// I pack di un mondo: [{ tipo, cartella, voci (con il nome dentro la cartella), manifest }] -> voci del mondo con gli elenchi.
function vociDeiPack(lista) {
  const voci = [];
  for (const p of lista) for (const v of p.voci) voci.push({ nome: `${p.tipo}/${p.cartella}/${v.nome}`, dati: v.dati });
  for (const [tipo, chiave] of [["behavior_packs", "behavior"], ["resource_packs", "resource"]]) {
    const questi = lista.filter((p) => p.tipo === tipo).map((p) => p.manifest.header);
    voci.push({ nome: `world_${chiave}_packs.json`, dati: json(questi.map((h) => ({ pack_id: h.uuid, version: h.version }))) });
    voci.push({ nome: `world_${chiave}_pack_history.json`, dati: json({ packs: questi.map((h) => ({ uuid: h.uuid, version: h.version, name: h.name, can_be_redownloaded: false })) }) });
  }
  return voci;
}
// Pack dentro uno zip con una cartella per pack (.mcaddon, archivio git): prefisso -> pack.
function packDaZip(voci, radiceZip = "") {
  const lista = [];
  for (const v of voci.filter((x) => x.nome.startsWith(radiceZip) && /^[^/]+\/manifest\.json$/.test(x.nome.slice(radiceZip.length)))) {
    const prefisso = v.nome.replace("manifest.json", "");
    const manifest = manifestDi(voci, prefisso);
    const tipo = (manifest.modules || []).some((x) => x.type === "resources") ? "resource_packs" : "behavior_packs";
    const cartella = prefisso.slice(radiceZip.length).replace(/\/$/, "");
    const suoi = voci.filter((x) => x.nome.startsWith(prefisso) && !x.nome.endsWith("/")).map((x) => ({ nome: x.nome.slice(prefisso.length), dati: x.dati }));
    lista.push({ tipo, cartella, voci: suoi, manifest });
  }
  return lista;
}
const packMondo = (tipo) => packDaZip(vociMondo.filter((v) => v.nome.startsWith(tipo + "/")).map((v) => ({ nome: v.nome.slice(tipo.length + 1), dati: v.dati })));
const packTutti = [...packMondo("behavior_packs"), ...packMondo("resource_packs")];

// Progetti personali del gruppo (solo nel laboratorio, mai nell'add-on): i pack che un ramo personale-* o una
// proposta aperta con l'etichetta "personale" ha in più rispetto ad addon/.
async function progettiPersonali() {
  const git = (...a) => spawnSync("git", a, { cwd: radice, encoding: "buffer", maxBuffer: 1 << 30 });
  git("fetch", "-q", "origin");
  const rami = new Set(git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin/personale-*").stdout.toString("utf8").split(/\r?\n/).filter(Boolean));
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/pulls?state=open&per_page=100`, { headers: { "User-Agent": "coop-space-prova-mc" }, signal: AbortSignal.timeout(15000) });
    if (r.ok) for (const p of await r.json()) if (p.labels?.some((l) => l.name === "personale") && p.head?.repo?.full_name === REPO) rami.add("origin/" + p.head.ref);
    else await r.body?.cancel().catch(() => {});
  } catch { /* senza rete: solo i rami personale-* già scaricati */ }
  const nostri = new Set(packTutti.map((p) => p.manifest.header.uuid));
  const lista = [];
  for (const ramo of [...rami].sort()) {
    const cartelle = git("ls-tree", "-d", "--name-only", ramo, "addon/behavior_packs/", "addon/resource_packs/").stdout.toString("utf8").split(/\r?\n/).filter(Boolean)
      .filter((c) => !existsSync(join(radice, c)));
    if (!cartelle.length) continue;
    const zip = git("archive", "--format=zip", ramo, ...cartelle);
    if (zip.status !== 0) continue;
    const voci = leggiZip(zip.stdout);
    for (const tipo of ["behavior_packs", "resource_packs"]) {
      for (const p of packDaZip(voci, `addon/${tipo}/`)) {
        if (nostri.has(p.manifest.header.uuid) || lista.some((q) => q.manifest.header.uuid === p.manifest.header.uuid)) continue;
        lista.push(p);
        console.log(`Progetto personale nel laboratorio: "${p.manifest.header.name}" (${ramo.replace("origin/", "")})`);
      }
    }
  }
  return lista;
}

// Mondo "le mie mod": i pack di coop-space-solo.mcaddon (logica senza la dipendenza da Sangue Immortale). La
// logica ha lo stesso UUID di quella installata con i vampiri: le si dà una versione sua (minuto + 2000, che un
// pacchetto vero non ha mai), così Minecraft non le confonde.
function packSoloCoop() {
  if (!existsSync(addonSolo)) return null;
  const lista = packDaZip(leggiZip(readFileSync(addonSolo)));
  for (const p of lista.filter((x) => x.tipo === "behavior_packs")) {
    const v = p.manifest.header.version;
    p.manifest.header.version = [v[0], v[1], v[2] + 2000];
    p.manifest.header.name = `${p.manifest.header.name} (solo Coop Space)`;
    p.voci = p.voci.map((x) => (x.nome === "manifest.json" ? { nome: x.nome, dati: json(p.manifest) } : x));
  }
  return lista;
}

const u16 = (n) => Buffer.from([n & 255, n >> 8]);
const tagNbt = (tipo, nome) => Buffer.concat([Buffer.from([tipo]), u16(Buffer.byteLength(nome)), Buffer.from(nome)]);
// Nel level.dat: nome del mondo, "LastPlayed" (Minecraft ordina i mondi così: va in cima) e, se serve, il punto di partenza.
function sistemaLevelDat(buf, nome, giocato, partenza) {
  const tn = tagNbt(8, "LevelName");
  const i = nome ? buf.indexOf(tn) : -1;
  if (i >= 0) {
    const p = i + tn.length;
    const n = Buffer.from(nome, "utf8");
    buf = Buffer.concat([buf.subarray(0, p), u16(n.length), n, buf.subarray(p + 2 + buf.readUInt16LE(p))]);
    buf.writeInt32LE(buf.length - 8, 4); // l'intestazione contiene la lunghezza del resto
  }
  const tl = tagNbt(4, "LastPlayed");
  const j = buf.indexOf(tl);
  if (j >= 0) buf.writeBigInt64LE(BigInt(giocato), j + tl.length);
  for (const [k, val] of Object.entries(partenza || {})) {
    const t = tagNbt(3, k);
    const q = buf.indexOf(t);
    if (q >= 0) buf.writeInt32LE(val, q + t.length);
  }
  return buf;
}

const copie = join(radice, "out", "prova-mc", "copie del laboratorio");
const ora = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const personali = await progettiPersonali();
const soloCoop = packSoloCoop();
const adesso = Math.floor(Date.now() / 1000);
const pronti = [];
for (const [k, m] of MONDI_PROVA.entries()) {
  const dir = join(mondi, m.cartella);
  let lista = m.tutto ? [...packTutti, ...personali] : soloCoop;
  if (!lista) {
    console.log(`(Salto "${m.nome}": manca coop-space-solo.mcaddon.)`);
    continue;
  }
  if (!m.tutto) lista = lista.sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === "behavior_packs" ? -1 : 1));
  // Il punto di partenza: nel laboratorio la piazza dei vampiri (0, 0); nelle mie mod sulla strada verso il quartiere
  // Coop Space (x 110): abbastanza vicino a 0, 0 perché il tutorial riconosca il mondo e veda il quartiere.
  const partenza = m.tutto ? null : { SpawnX: 64, SpawnZ: 2 };
  // Copia di riserva prima di toccarlo (le ultime 3 per mondo).
  if (existsSync(join(dir, "level.dat"))) {
    const sue = join(copie, m.cartella === "coopLaboratorio" ? "" : m.cartella);
    mkdirSync(sue, { recursive: true });
    cpSync(dir, join(sue, ora), { recursive: true });
    for (const vecchia of readdirSync(sue).filter((d) => /^\d{12}$/.test(d)).sort().slice(0, -3)) rmSync(join(sue, vecchia), { recursive: true, force: true });
    console.log(`Copia di riserva di "${m.nome}": out/prova-mc/copie del laboratorio/${m.cartella === "coopLaboratorio" ? "" : m.cartella + "/"}${ora}`);
  }
  const giocato = adesso - k * 60; // il laboratorio primo della lista, poi le mie mod
  const punto = join(PUNTO_INIZIALE, m.cartella);
  let nuovo = args.includes("--mondo-nuovo") || !existsSync(join(dir, "level.dat"));
  if (args.includes("--ripristina") && !args.includes("--mondo-nuovo")) {
    if (existsSync(join(punto, "level.dat"))) {
      rmSync(dir, { recursive: true, force: true });
      cpSync(punto, dir, { recursive: true });
      nuovo = false;
      console.log(`"${m.nome}" riportato al punto iniziale`);
    } else {
      nuovo = true;
      console.log(`"${m.nome}": nessun punto iniziale salvato, lo rifaccio da zero (dopo il primo ingresso: npm run prova-mc -- --salva-inizio)`);
    }
  }
  const pack = vociDeiPack(lista);
  if (nuovo) {
    rmSync(dir, { recursive: true, force: true });
    const voci = vociMondo.filter((v) => !ePack(v.nome)).map((v) => {
      if (v.nome === "level.dat" || v.nome === "level.dat_old") return { nome: v.nome, dati: sistemaLevelDat(Buffer.from(v.dati), m.nome, giocato, partenza) };
      if (v.nome === "levelname.txt") return { nome: v.nome, dati: Buffer.from(m.nome, "utf8") };
      return v;
    });
    estrai([...voci, ...pack], "", dir);
    console.log(`Creato il mondo "${m.nome}" da zero`);
  } else {
    for (const d of ["behavior_packs", "resource_packs"]) rmSync(join(dir, d), { recursive: true, force: true });
    estrai(pack, "", dir);
    for (const n of ["level.dat", "level.dat_old"]) {
      if (existsSync(join(dir, n))) writeFileSync(join(dir, n), sistemaLevelDat(readFileSync(join(dir, n)), null, giocato));
    }
    console.log(`Aggiornati i pack nel mondo "${m.nome}" (costruzioni e impostazioni restano)`);
  }
  pronti.push(`"${m.nome}" (${lista.filter((p) => p.tipo === "behavior_packs").map((p) => p.manifest.header.name.replace(/ \d+\.\d+\.\d+.*$/, "")).join(", ")})`);
}
// Mondi delle mod separate: uno fisso per mod ("<mod> - prova"), terreno normale. Creato la prima volta o con
// --nuovo-separate (serve per riprovare quello che succede solo in un mondo nuovo, come il prologo di Eclissi
// Viola); le altre volte si aggiornano solo i pack e le costruzioni restano.
for (const [k, s] of separate.entries()) {
  const nome = `${s.mod.nome} - prova`;
  const dir = join(mondi, `${s.mod.id}_prova`);
  const voci = leggiZip(readFileSync(s.mondo));
  const lista = ["behavior_packs", "resource_packs"].flatMap((tipo) =>
    packDaZip(voci.filter((v) => v.nome.startsWith(tipo + "/")).map((v) => ({ nome: v.nome.slice(tipo.length + 1), dati: v.dati }))),
  );
  const giocato = adesso + 60 * (k + 1); // in cima alla lista: è il mondo che si sta provando
  if (existsSync(join(dir, "level.dat"))) {
    const sue = join(copie, `${s.mod.id}_prova`);
    mkdirSync(sue, { recursive: true });
    cpSync(dir, join(sue, ora), { recursive: true });
    for (const vecchia of readdirSync(sue).filter((d) => /^\d{12}$/.test(d)).sort().slice(0, -3)) rmSync(join(sue, vecchia), { recursive: true, force: true });
  }
  if (args.includes("--nuovo-separate") || !existsSync(join(dir, "level.dat"))) {
    rmSync(dir, { recursive: true, force: true });
    const base = voci.filter((v) => !ePack(v.nome)).map((v) => {
      if (v.nome === "level.dat" || v.nome === "level.dat_old") return { nome: v.nome, dati: sistemaLevelDat(Buffer.from(v.dati), nome, giocato) };
      if (v.nome === "levelname.txt") return { nome: v.nome, dati: Buffer.from(nome, "utf8") };
      return v;
    });
    estrai([...base, ...vociDeiPack(lista)], "", dir);
    console.log(`Creato il mondo "${nome}" da zero (mondo nuovo: parte tutto dall'inizio)`);
  } else {
    for (const d of ["behavior_packs", "resource_packs"]) rmSync(join(dir, d), { recursive: true, force: true });
    estrai(vociDeiPack(lista), "", dir);
    for (const n of ["level.dat", "level.dat_old"]) {
      if (existsSync(join(dir, n))) writeFileSync(join(dir, n), sistemaLevelDat(readFileSync(join(dir, n)), null, giocato));
    }
    console.log(`Aggiornati i pack nel mondo "${nome}" (per ripartire da un mondo nuovo: --nuovo-separate)`);
  }
  pronti.unshift(`"${nome}" (${s.mod.nome})`);
}
// Mondi di prova vecchi: nome "Coop Space ..." e il nostro behavior pack dentro il mondo.
const vecchi = readdirSync(mondi).filter((d) => {
  if (MONDI_PROVA.some((m) => m.cartella === d)) return false;
  const nome = existsSync(join(mondi, d, "levelname.txt")) ? readFileSync(join(mondi, d, "levelname.txt"), "utf8").trim() : "";
  const usa = JSON.stringify(leggiJson(join(mondi, d, "world_behavior_packs.json")) || []).includes(uuidBp);
  return nome.startsWith("Coop Space ") && usa && existsSync(join(mondi, d, "behavior_packs"));
});
if (pulisci) {
  for (const d of vecchi) {
    console.log(`Cancellato il mondo di prova vecchio "${readFileSync(join(mondi, d, "levelname.txt"), "utf8").trim()}"`);
    rmSync(join(mondi, d), { recursive: true, force: true });
  }
} else if (vecchi.length) {
  console.log(`(Ci sono ${vecchi.length} mondi di prova vecchi: "npm run prova-mc -- --pulisci" li cancella.)`);
}

// ---------- 5. avvio ----------
if (avvia) {
  spawnSync("cmd", ["/c", "start", "", "minecraft:"], { stdio: "ignore" });
  console.log("\nAvvio Minecraft.");
}
console.log(`\n✓ Pronto, add-on ${versione}. In Minecraft, in cima alla lista: ${pronti.join("; ")}.`);
console.log(`  Entrando, la chat deve dire "Coop Space ... attivo."${separate.map((s) => ` (in "${s.mod.nome} - prova": "${s.mod.nome} ... attivo.")`).join("")}`);
