// Controllo obbligatorio: nessun lavoro è "finito" finché questo script non esce con codice 0.
// 1) Controlla la sintassi degli script JavaScript del behavior pack.
// 2) Controlli del progetto che il validatore Mojang non fa (errori trovati provando nel gioco):
//    forma dei blocchi, dipendenza circolare tra i pack, nomi italiano e inglese, armi in mano (armi-in-mano.mjs).
// 3) Ricette rotte (controlla-ricette.mjs) e 4) comandi che non esistono negli script (controlla-script.mjs).
// 5) Lancia il validatore ufficiale Mojang (Minecraft Creator Tools) tramite lo script
//    della skill "debug-addon", che filtra i falsi positivi e controlla le dipendenze tra pack.
import { spawnSync } from "node:child_process";
import { readdirSync, statSync, existsSync, readFileSync, mkdtempSync, openSync, closeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// fileURLToPath dà un percorso valido anche su Windows (C:\...), a differenza di URL.pathname.
const root = fileURLToPath(new URL("..", import.meta.url));
const addonDir = join(root, "addon");
let failed = false;
let syntaxErrors = 0;

function listJs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? listJs(p) : p.endsWith(".js") ? [p] : [];
  });
}

// Gli strumenti nuovi arrivano con package.json: chi ha aggiornato il progetto ma non gli strumenti riceve un messaggio chiaro.
async function importa(modulo) {
  try {
    return await import(modulo);
  } catch (e) {
    if (e.code !== "ERR_MODULE_NOT_FOUND") throw e;
    console.error(`  Manca uno strumento del progetto: esegui prima \`npm install\`. (${e.message.split("\n")[0]})`);
    process.exit(2);
  }
}

console.log("1/6 Controllo sintassi degli script...");
const bpRoot = join(addonDir, "behavior_packs");
const jsFiles = existsSync(bpRoot)
  ? readdirSync(bpRoot).flatMap((pack) => listJs(join(bpRoot, pack, "scripts")))
  : [];
for (const file of jsFiles) {
  const r = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (r.status !== 0) {
    failed = true;
    syntaxErrors++;
    console.error(`  ERRORE di sintassi in ${file}\n${r.stderr}`);
  }
}
console.log(`  ${jsFiles.length} file controllati.`);

console.log("2/6 Controlli del progetto (quello che il validatore Mojang non vede)...");
let projectErrors = 0;
const problema = (testo) => {
  projectErrors++;
  failed = true;
  console.error(`  ERRORE: ${testo}`);
};
// Il repository è pubblico: niente percorsi del PC, numeri di account o email (regola "Privacy" di AGENTS.md).
const { controllaPrivacy } = await importa("./controlla-privacy.mjs");
const privacy = controllaPrivacy(root);
for (const e of privacy.errori) problema(`${e.file}, riga ${e.riga}: ${e.tipo}. Il repository è pubblico: togli il dato o usa un segnaposto (%USERPROFILE%, $HOME, <nome>).`);
console.log(`  ${privacy.controllati} file controllati per i dati personali.`);
// I file Bedrock possono avere commenti // e il BOM: li togliamo prima di leggere il JSON.
const leggiJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, "").replace(/^\s*\/\/.*$/gm, ""));
  } catch {
    return null;
  }
};
const elencaJson = (dir) =>
  !existsSync(dir)
    ? []
    : readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        return statSync(p).isDirectory() ? elencaJson(p) : p.endsWith(".json") ? [p] : [];
      });
const leggiLang = (file) =>
  !existsSync(file)
    ? new Set()
    : new Set(
        readFileSync(file, "utf8")
          .split(/\r?\n/)
          .map((r) => r.split("=")[0].trim())
          .filter((k) => k && !k.startsWith("#")),
      );
const rpRoot = join(addonDir, "resource_packs");
const bpDirs = existsSync(bpRoot) ? readdirSync(bpRoot).map((d) => join(bpRoot, d)) : [];
const rpDirs = existsSync(rpRoot) ? readdirSync(rpRoot).map((d) => join(rpRoot, d)) : [];
const it = new Set(rpDirs.flatMap((d) => [...leggiLang(join(d, "texts", "it_IT.lang"))]));
const en = new Set(rpDirs.flatMap((d) => [...leggiLang(join(d, "texts", "en_US.lang"))]));
const nomi = (chiave, cosa, file) => {
  if (!it.has(chiave)) problema(`${cosa} (${file}) non ha il nome italiano: aggiungi "${chiave}=..." in texts/it_IT.lang.`);
  if (!en.has(chiave)) problema(`${cosa} (${file}) non ha il nome inglese: aggiungi "${chiave}=..." in texts/en_US.lang.`);
};
// Doppioni che l'unione automatica dei file comuni può lasciare (.gitattributes, merge=union).
const doppioni = (file, chiaveDi, messaggio) => {
  if (!existsSync(file)) return;
  const viste = new Set();
  for (const riga of readFileSync(file, "utf8").split(/\r?\n/)) {
    const k = chiaveDi(riga);
    if (!k) continue;
    if (viste.has(k)) problema(messaggio(k));
    viste.add(k);
  }
};
for (const d of rpDirs)
  for (const lingua of ["it_IT.lang", "en_US.lang"])
    doppioni(
      join(d, "texts", lingua),
      (r) => (r.trim().startsWith("#") ? "" : r.split("=")[0].trim()),
      (k) => `la chiave ${k} compare due volte in texts/${lingua}: tieni una sola riga.`,
    );
doppioni(
  join(root, "TASKS.md"),
  (r) => (r.match(/^- \[[ xX]\] (.+)$/) || [])[1]?.trim(),
  (k) => `in TASKS.md il compito "${k.slice(0, 70)}" compare due volte: tieni una sola riga (di solito quella con [x]).`,
);
// Una riga nuova in cima a "Fatto" manda in conflitto tutte le altre proposte a ogni fusione, perché su GitHub
// merge=union non vale. Solo sul computer: nella build fermerebbe le proposte aperte prima di questa regola.
const primaFatta = (testo) => testo.split(/^## Fatto\s*$/m)[1]?.split(/\r?\n/).find((r) => /^- \[[xX]\] /.test(r));
const compitiMain = process.env.CI ? null : spawnSync("git", ["show", "origin/main:TASKS.md"], { cwd: root, encoding: "utf8" });
if (compitiMain?.status === 0 && existsSync(join(root, "TASKS.md"))) {
  const prima = primaFatta(readFileSync(join(root, "TASKS.md"), "utf8"));
  if (prima && !compitiMain.stdout.includes(prima))
    problema(`in TASKS.md la riga nuova "${prima.slice(6, 66)}…" è la prima di "Fatto": spostala subito sotto una riga dello stesso argomento, altrimenti a ogni fusione le altre proposte vanno in conflitto.`);
}
let contenuti = 0;
for (const bp of bpDirs) {
  for (const file of elencaJson(join(bp, "blocks"))) {
    const blocco = leggiJson(file)?.["minecraft:block"];
    const id = blocco?.description?.identifier;
    if (!id) continue;
    contenuti++;
    const rel = file.slice(addonDir.length + 1);
    // Senza forma il gioco scarta il blocco senza avvisi: non c'è nell'inventario e /give dà errore.
    if (!blocco.components?.["minecraft:geometry"]) problema(`il blocco ${id} (${rel}) non ha "minecraft:geometry": il gioco lo scarta. Per un cubo pieno: "minecraft:geometry": "minecraft:geometry.full_block".`);
    nomi(`tile.${id}.name`, `il blocco ${id}`, rel);
  }
  for (const file of elencaJson(join(bp, "entities"))) {
    const id = leggiJson(file)?.["minecraft:entity"]?.description?.identifier;
    if (!id) continue;
    contenuti++;
    nomi(`entity.${id}.name`, `il mob ${id}`, file.slice(addonDir.length + 1));
  }
  for (const file of elencaJson(join(bp, "items"))) {
    const item = leggiJson(file)?.["minecraft:item"];
    const id = item?.description?.identifier;
    if (!id) continue;
    contenuti++;
    // Per gli oggetti il gioco NON legge "item.<id>.name" dai .lang da solo (nel gioco compare la
    // chiave grezza, scoperto il 26/11 con le bacchette): serve il componente minecraft:display_name,
    // che punta alla chiave dei .lang così il nome è tradotto in italiano e in inglese.
    const rel = file.slice(addonDir.length + 1);
    const chiave = item.components?.["minecraft:display_name"]?.value;
    if (!chiave) problema(`l'oggetto ${id} (${rel}) non ha il nome: aggiungi "minecraft:display_name": { "value": "item.${id}.name" } nei componenti e la riga "item.${id}.name=..." nei .lang.`);
    else if (!/\s/.test(chiave)) nomi(chiave, `l'oggetto ${id}`, rel);
  }
}
// La guida Mojang (debug-addon) avverte: dipendenze circolari tra pack possono impedirne il caricamento.
const uuidBp = new Set(bpDirs.map((d) => leggiJson(join(d, "manifest.json"))?.header?.uuid).filter(Boolean));
// Il behavior pack deve dipendere dal resource pack: così attivando "Coop Space" nei Pacchetti
// comportamento si attiva da sola anche la grafica (senza, i blocchi sono senza texture o nomi).
const uuidRp = new Set(rpDirs.map((d) => leggiJson(join(d, "manifest.json"))?.header?.uuid).filter(Boolean));
for (const bp of bpDirs) {
  const deps = leggiJson(join(bp, "manifest.json"))?.dependencies || [];
  if (uuidRp.size && !deps.some((d) => uuidRp.has(d.uuid))) problema(`il behavior pack ${bp.slice(addonDir.length + 1)} non dipende dal resource pack: attivandolo non arriverebbe la grafica. Aggiungi l'uuid e la versione del resource pack nelle sue "dependencies".`);
}
for (const rp of rpDirs) {
  const deps = leggiJson(join(rp, "manifest.json"))?.dependencies || [];
  if (deps.some((d) => uuidBp.has(d.uuid))) problema(`il resource pack ${rp.slice(addonDir.length + 1)} dipende dal behavior pack: dipendenza circolare. Togli quella dipendenza (deve dipendere solo il behavior pack dal resource pack).`);
}
// Armi da fuoco in prima persona: la canna (asse +z del modello) deve puntare verso il mirino.
// Stessa catena di scripts/anteprima-prima-persona.py: braccio destro di Minecraft -> osso "arma"
// -> osso "corpo" (figlio di "arma"). Il 13/12 una rotazione Y del "corpo" aveva girato la canna di
// lato (98 gradi per le pistole, 51 per i fucili; dritte = sotto i 9): il controllo lo ferma senza foto.
const rotazione = ([x, y, z]) => {
  const r = (a) => (a * Math.PI) / 180;
  const per = (A, B) => A.map((riga) => B[0].map((_, j) => riga.reduce((s, v, k) => s + v * B[k][j], 0)));
  const Rx = [[1, 0, 0], [0, Math.cos(r(x)), -Math.sin(r(x))], [0, Math.sin(r(x)), Math.cos(r(x))]];
  const Ry = [[Math.cos(r(-y)), 0, Math.sin(r(-y))], [0, 1, 0], [-Math.sin(r(-y)), 0, Math.cos(r(-y))]];
  const Rz = [[Math.cos(r(z)), -Math.sin(r(z)), 0], [Math.sin(r(z)), Math.cos(r(z)), 0], [0, 0, 1]];
  return per(per(Rx, Ry), Rz);
};
const ANGOLO_MAX_CANNA = 25;
for (const rp of rpDirs)
  for (const file of elencaJson(join(rp, "animations")))
    for (const [nome, anim] of Object.entries(leggiJson(file)?.animations || {})) {
      const ossa = anim.bones || {};
      if (!nome.endsWith(".prima_persona") || !ossa.arma) continue;
      let M = rotazione([95, -45, 115]);
      for (const osso of ["arma", "corpo"]) {
        const rot = ossa[osso]?.rotation;
        if (Array.isArray(rot) && rot.every((v) => typeof v === "number")) M = M.map((riga) => rotazione(rot)[0].map((_, j) => riga.reduce((s, v, k) => s + v * rotazione(rot)[k][j], 0)));
      }
      const canna = [M[0][2], M[1][2], M[2][2]];
      const angolo = (Math.acos(canna[2] / Math.hypot(...canna)) * 180) / Math.PI;
      if (angolo > ANGOLO_MAX_CANNA)
        problema(`in prima persona ${nome} (${file.slice(addonDir.length + 1)}) gira la canna di ${angolo.toFixed(0)} gradi rispetto al mirino (massimo ${ANGOLO_MAX_CANNA}): l'arma si vede storta, di lato. Non ruotare l'osso "corpo"; aggiusta solo rotazione e posizione dell'osso "arma".`);
    }
// Standard delle armi in mano (guide/armi-in-mano.md): un aggiornamento non deve spostare un'arma che si vedeva bene.
// Sul PC le armi nuove con la presa di Minecraft entrano da sole nel registro; nella build di GitHub no (non può salvarlo).
const { controllaArmi, registraPrese, COME_CONFERMARE } = await importa("./armi-in-mano.mjs");
const registrate = process.env.CI ? [] : registraPrese(addonDir);
if (registrate.length) console.log(`  Armi nuove aggiunte a scripts/armi-in-mano.json (va caricato con il lavoro): ${registrate.join(", ")}`);
const armi = controllaArmi(addonDir);
for (const e of armi.errori) problema(e);
if (armi.errori.length) console.error(`  ${COME_CONFERMARE}`);
for (const n of armi.note) console.log(`  Nota, non blocca: ${n}`);
console.log(`  ${armi.armi.length} armi e attrezzi in mano controllati.`);
console.log(`  ${contenuti} contenuti controllati, ${projectErrors} problemi.`);

console.log("3/6 Ricette...");
let recipeErrors = 0;
const { controllaRicette, idNoti } = await importa("./controlla-ricette.mjs");
const ricette = controllaRicette(bpRoot, idNoti(bpRoot));
for (const e of ricette.errori) {
  recipeErrors++;
  failed = true;
  console.error(`  ERRORE: ricetta ${e.file.replace(/\\/g, "/")}: ${e.testo}`);
}
console.log(`  ${ricette.controllate} ricette controllate, ${recipeErrors} problemi.`);

console.log("4/6 Comandi usati negli script...");
let scriptErrors = 0;
const { controllaScript } = await importa("./controlla-script.mjs");
const comandi = controllaScript(bpRoot, join(root, "node_modules"));
for (const e of comandi.errori) {
  scriptErrors++;
  failed = true;
  console.error(`  ERRORE: ${e.file}, riga ${e.riga}: ${e.testo}`);
}
for (const e of comandi.noti) console.log(`  Già noto, non blocca: ${e.file}, riga ${e.riga}: ${e.testo} (${e.nota})`);
if (scriptErrors) console.error("  Se è un falso allarme, aggiungilo con il motivo a GIA_NOTI in scripts/controlla-script.mjs.");
console.log(`  ${comandi.controllati} script controllati, ${scriptErrors} problemi.`);

console.log("5/6 Prove automatiche della logica Deathmatch...");
const proveDeathmatch = spawnSync(process.execPath, [join(root, "scripts/prove-deathmatch.mjs")], { stdio: "inherit" });
if (proveDeathmatch.status !== 0) problema("una prova automatica Deathmatch non è passata (vedi i dettagli sopra).");

console.log("6/6 Validatore ufficiale Mojang...");
const summary = join(
  root,
  "node_modules/@minecraft/creator-tools/skills/debug-addon/scripts/validate-summary.mjs",
);
if (!existsSync(summary)) {
  console.error("  Creator Tools non installato: esegui prima `npm install`.");
  process.exit(2);
}
// Prima il resoconto leggibile, poi i conteggi in JSON per decidere.
spawnSync(process.execPath, [summary, addonDir], { stdio: "inherit" });
// Il JSON va su un file, non su una pipe: con molte voci "likely noise" una pipe arrivava tagliata a 64 KB.
const jsonFile = join(mkdtempSync(join(tmpdir(), "verify-")), "validate.json");
const jsonFd = openSync(jsonFile, "w");
const j = spawnSync(process.execPath, [summary, addonDir, "--json"], { stdio: ["ignore", jsonFd, "inherit"] });
closeSync(jsonFd);
let counts;
try {
  counts = JSON.parse(readFileSync(jsonFile, "utf8")).counts;
} catch {
  console.error("  Il validatore non ha prodotto un risultato leggibile (codice " + j.status + ").");
  process.exit(2);
}
// Anche gli avvisi bloccano: la skill ufficiale "debug-addon" li considera problemi reali
// (es. [PACKDEP]: i pack non si attivano insieme). Il "likely noise" invece è accettato da Bedrock.
if (counts.errors > 0 || counts.warnings > 0) failed = true;

if (failed) {
  console.error(
    `\nVERIFICA FALLITA (${counts.errors} errori e ${counts.warnings} avvisi Mojang, ${projectErrors} problemi del progetto, ${recipeErrors} nelle ricette, ${scriptErrors} nei comandi degli script, ${syntaxErrors} script con errori di sintassi): correggi prima di considerare il lavoro finito.`,
  );
  process.exit(1);
}
console.log("\nVERIFICA OK: nessun errore e nessun avviso.");
