// Fotografa nel gioco vero la scena d'apertura e tutto quello che di Eclissi Viola si vede (elenco.js).
//   node progetti/eclissi-viola/foto/scatta.mjs                 tutto, circa 5 minuti
//   node progetti/eclissi-viola/foto/scatta.mjs radura rifugio  la scena e solo questi gruppi
// Fogli in out/foto-eclissi/ (fuori da git): scena.png (un fotogramma al secondo), foglio-1.png... e le foto intere.
// Solo Windows, con Minecraft chiuso; serve Python con Pillow. Usa un mondo suo ("Eclissi Viola - foto"), tolto alla
// fine: gli altri non si toccano. Dentro c'è la mod vera, con identificativi diversi da quella installata, più regia.js.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { leggiZip } from "../../../scripts/zip.mjs";
import { ELENCO } from "./elenco.js";

const qui = dirname(fileURLToPath(import.meta.url));
const radice = join(qui, "..", "..", "..");
const PROCESSO = "Minecraft.Windows.exe";
const ferma = (msg) => {
  console.error(`✗ ${msg}`);
  process.exit(3);
};
// Il numero del processo di Minecraft, o undefined se è chiuso.
const aperto = () => spawnSync("tasklist", ["/FI", `IMAGENAME eq ${PROCESSO}`, "/NH", "/FO", "CSV"], { encoding: "utf8" }).stdout.match(/^"Minecraft\.Windows\.exe","(\d+)"/m)?.[1];
const aspetta = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

const gruppi = process.argv.slice(2);
const sbagliati = gruppi.filter((g) => !ELENCO[g]);
if (sbagliati.length) ferma(`Gruppi sconosciuti: ${sbagliati.join(", ")}. Ci sono: ${Object.keys(ELENCO).join(", ")}.`);
const scelta = gruppi.length ? Object.keys(ELENCO).filter((g) => gruppi.includes(g)) : Object.keys(ELENCO);
if (process.platform !== "win32") ferma("Funziona solo su Windows, dove è installato Minecraft Bedrock.");
if (aperto()) ferma("Minecraft è aperto: esci dal mondo, chiudi il gioco e rilancia. Non lo chiudo io.");
if (spawnSync(process.execPath, [join(radice, "scripts", "package.mjs")], { cwd: radice, stdio: "ignore" }).status !== 0) ferma("npm run package non è riuscito.");

// ---------- il mondo: quello di prova della mod, con nome e identificativi suoi e la regia dentro ----------
const utenti = join(process.env.APPDATA || "", "Minecraft Bedrock", "Users");
const mondi = (existsSync(utenti) ? readdirSync(utenti) : []).filter((x) => x !== "Shared").map((x) => join(utenti, x, "games", "com.mojang", "minecraftWorlds"))
  .filter((d) => existsSync(d)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
if (!mondi) ferma("Non trovo la cartella dei mondi di Minecraft.");
const NOME = "Eclissi Viola - foto";
const mondo = join(mondi, "eclissiFoto");
rmSync(mondo, { recursive: true, force: true });
const nuovoId = (id) => {
  const h = createHash("sha256").update(`foto-eclissi ${id}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const versione = [1, 0, Math.floor(Date.now() / 60000) % 60000]; // Minecraft tiene in memoria i pack per versione
const voci = leggiZip(readFileSync(join(radice, "dist", "eclissi-viola-mondo-prova.mcworld"))).filter((v) => !v.nome.endsWith("/"));
const eManifest = (n) => /^(behavior|resource)_packs\/[^/]+\/manifest\.json$/.test(n);
const leggi = (v) => JSON.parse(v.dati.toString("utf8").replace(/^\uFEFF/, ""));
const nostri = new Set(voci.filter((v) => eManifest(v.nome)).map((v) => leggi(v).header.uuid));
const u16 = (n) => Buffer.from([n & 255, n >> 8]);
const tag = (tipo, nome) => Buffer.concat([Buffer.from([tipo]), u16(Buffer.byteLength(nome)), Buffer.from(nome)]);
function levelDat(buf) {
  const n = tag(8, "LevelName");
  const i = buf.indexOf(n) + n.length;
  buf = Buffer.concat([buf.subarray(0, i), u16(Buffer.byteLength(NOME)), Buffer.from(NOME), buf.subarray(i + 2 + buf.readUInt16LE(i))]);
  buf.writeInt32LE(buf.length - 8, 4);
  const l = tag(4, "LastPlayed"); // il mondo giocato per ultimo sta in cima alla lista
  buf.writeBigInt64LE(BigInt(Math.floor(Date.now() / 1000) + 120), buf.indexOf(l) + l.length);
  return buf;
}
const scrivi = (file, dati) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, dati);
};
const attivi = { behavior_packs: [], resource_packs: [] };
for (const v of voci) {
  if (/^world_(behavior|resource)_pack/.test(v.nome)) continue;
  let dati = v.dati;
  if (v.nome.startsWith("level.dat")) dati = levelDat(Buffer.from(dati));
  if (v.nome === "levelname.txt") dati = NOME;
  if (eManifest(v.nome)) {
    const m = leggi(v);
    m.header.uuid = nuovoId(m.header.uuid);
    m.header.version = versione;
    for (const x of m.modules) Object.assign(x, { uuid: nuovoId(x.uuid), version: versione });
    for (const d of m.dependencies ?? []) if (nostri.has(d.uuid)) Object.assign(d, { uuid: nuovoId(d.uuid), version: versione });
    attivi[v.nome.split("/")[0]].push({ pack_id: m.header.uuid, version: versione });
    dati = JSON.stringify(m, null, 2);
  }
  if (/^behavior_packs\/[^/]+\/scripts\/main\.js$/.test(v.nome)) {
    dati = `${dati.toString("utf8")}\nimport "./regia.js";\n`;
    for (const f of ["regia.js", "elenco.js"]) scrivi(join(mondo, dirname(v.nome), f), readFileSync(join(qui, f)));
    scrivi(join(mondo, dirname(v.nome), "scelta.js"), `export const SCELTA = ${JSON.stringify(scelta)};\n`);
  }
  scrivi(join(mondo, v.nome), dati);
}
scrivi(join(mondo, "world_behavior_packs.json"), JSON.stringify(attivi.behavior_packs));
scrivi(join(mondo, "world_resource_packs.json"), JSON.stringify(attivi.resource_packs));

// ---------- le foto ----------
const uscita = join(radice, "out", "foto-eclissi");
rmSync(uscita, { recursive: true, force: true });
scrivi(join(uscita, "nomi.json"), JSON.stringify(scelta.flatMap((g) => ELENCO[g])));
spawnSync("cmd", ["/c", "start", "", "minecraft:"], { stdio: "ignore" });
console.log("Minecraft si apre e fa da solo, da 2 a 5 minuti. Non toccarlo.");
const r = spawnSync("python", ["-X", "utf8", join(qui, "fotografo.py"), uscita, join(uscita, "nomi.json")], { encoding: "utf8" });
process.stdout.write(r.stdout ?? "");
if (r.stderr) process.stderr.write(r.stderr);
// Si chiude solo se il mondo è già stato salvato, e solo quello aperto da qui (prima non ce n'erano). Poi si toglie il mondo.
if (r.stdout?.includes("USCITO")) {
  spawnSync("taskkill", ["/PID", aperto() ?? "0"]);
  for (let i = 0; i < 40 && aperto(); i++) aspetta(500);
  if (!aperto()) rmSync(mondo, { recursive: true, force: true });
}
process.exit(r.status ?? 1);
