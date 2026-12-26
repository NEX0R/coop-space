// Fotografa nel gioco vero le armi in mano: prima persona, da dietro e da davanti, accanto alla spada di Minecraft.
//   npm run foto-armi                            tutte le armi di addon/
//   npm run foto-armi -- braccio mannaia         solo quelle con queste parole nel nome
//   npm run foto-armi -- --da ../coop-space-ev   le armi di un'altra cartella di lavoro (un ramo senza questo strumento)
//   npm run foto-armi -- --prepara               crea solo il mondo, senza aprire Minecraft
// I fogli finiscono in out/foto-armi/ (fuori da git). Solo Windows; serve Python con Pillow.
// Usa un mondo tutto suo ("Coop Space - foto armi"), rifatto ogni volta: gli altri mondi non si toccano. I pack hanno
// identificativi diversi da quelli installati e niente script: conta solo come si vedono gli oggetti.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { guardaArmi } from "./armi-in-mano.mjs";
import { leggiZip } from "./zip.mjs";

const radice = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const iDa = args.indexOf("--da");
const da = iDa >= 0 ? resolve(args[iDa + 1]) : radice;
const cerca = args.filter((a, i) => !a.startsWith("--") && !(iDa >= 0 && i === iDa + 1));
const ferma = (msg) => {
  console.error(`✗ ${msg}`);
  process.exit(3);
};
const PROCESSO = "Minecraft.Windows.exe";
const aperto = () => spawnSync("tasklist", ["/FI", `IMAGENAME eq ${PROCESSO}`, "/NH"], { encoding: "utf8" }).stdout.includes(PROCESSO);
const json = (file) => JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const scrivi = (file, x) => writeFileSync(file, JSON.stringify(x, null, 2) + "\n");

if (process.platform !== "win32") ferma("Funziona solo su Windows, dove è installato Minecraft Bedrock.");
const soloPrepara = args.includes("--prepara");
if (!soloPrepara && aperto()) ferma("Minecraft è aperto: esci dal mondo, chiudi il gioco e rilancia. Non lo chiudo io.");

// Le copie "_tasto" servono ai pulsanti del telefono e in mano sono identiche.
const armi = guardaArmi(join(da, "addon")).map((a) => a.id).filter((id) => !id.endsWith("_tasto") && (!cerca.length || cerca.some((c) => id.includes(c))));
if (!armi.length) ferma("Nessuna arma da fotografare con questi nomi.");
const elenco = ["minecraft:iron_sword", ...armi];

// ---------- il mondo ----------
const base = join(radice, "dist", "coop-space-mondo-prova.mcworld");
if (!existsSync(base)) {
  console.log("Creo il mondo di partenza (npm run package)...");
  if (spawnSync(process.execPath, [join(radice, "scripts", "package.mjs")], { cwd: radice, stdio: "ignore" }).status !== 0) ferma("npm run package non è riuscito.");
}
const utenti = join(process.env.APPDATA || "", "Minecraft Bedrock", "Users");
const mondi = (existsSync(utenti) ? readdirSync(utenti) : []).filter((x) => x !== "Shared").map((x) => join(utenti, x, "games", "com.mojang", "minecraftWorlds"))
  .filter((d) => existsSync(d)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
if (!mondi) ferma("Non trovo la cartella dei mondi di Minecraft.");
const NOME = "Coop Space - foto armi";
const mondo = join(mondi, "coopFotoArmi");
rmSync(mondo, { recursive: true, force: true });
mkdirSync(mondo, { recursive: true });

const u16 = (n) => Buffer.from([n & 255, n >> 8]);
const tag = (tipo, nome) => Buffer.concat([Buffer.from([tipo]), u16(Buffer.byteLength(nome)), Buffer.from(nome)]);
function levelDat(buf) {
  const n = tag(8, "LevelName");
  const i = buf.indexOf(n) + n.length;
  buf = Buffer.concat([buf.subarray(0, i), u16(Buffer.byteLength(NOME)), Buffer.from(NOME), buf.subarray(i + 2 + buf.readUInt16LE(i))]);
  buf.writeInt32LE(buf.length - 8, 4);
  const l = tag(4, "LastPlayed"); // il mondo giocato per ultimo sta in cima alla lista
  buf.writeBigInt64LE(BigInt(Math.floor(Date.now() / 1000) + 60), buf.indexOf(l) + l.length);
  return buf;
}
for (const v of leggiZip(readFileSync(base))) if (v.nome === "level.dat") writeFileSync(join(mondo, v.nome), levelDat(Buffer.from(v.dati)));
writeFileSync(join(mondo, "levelname.txt"), NOME);

// ---------- i pack: copie con identificativi nuovi e senza script ----------
const nuovoId = (id) => {
  const h = createHash("sha256").update(`foto-armi ${id}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const versione = [1, 0, Math.floor(Date.now() / 60000) % 60000]; // Minecraft tiene in memoria i pack per versione
// Senza script i componenti nostri (es. "coop:tecnica") non esistono, e il gioco scarta tutto l'oggetto, disegno
// compreso: l'arma non si vedrebbe in mano. Nelle copie si tolgono; quelli di Minecraft restano com'erano.
function togliComponentiNostri(dir) {
  if (!existsSync(dir)) return;
  for (const n of readdirSync(dir)) {
    const f = join(dir, n);
    if (statSync(f).isDirectory()) togliComponentiNostri(f);
    if (!n.endsWith(".json")) continue;
    const j = JSON.parse(readFileSync(f, "utf8").replace(/^\uFEFF/, "").replace(/^\s*\/\/.*$/gm, ""));
    const cosa = j["minecraft:item"] ?? j["minecraft:block"];
    for (const c of [cosa?.components, ...(cosa?.permutations ?? []).map((p) => p.components)])
      for (const k of Object.keys(c ?? {})) if (!/^(minecraft|tag):/.test(k)) delete c[k];
    scrivi(f, j);
  }
}
const nostri = new Set();
for (const tipo of ["behavior_packs", "resource_packs"])
  for (const p of readdirSync(join(da, "addon", tipo))) nostri.add(json(join(da, "addon", tipo, p, "manifest.json")).header.uuid);
for (const [tipo, elencoPack] of [["behavior_packs", "world_behavior_packs.json"], ["resource_packs", "world_resource_packs.json"]]) {
  const attivi = [];
  for (const p of readdirSync(join(da, "addon", tipo))) {
    const dest = join(mondo, tipo, p);
    cpSync(join(da, "addon", tipo, p), dest, { recursive: true });
    const m = json(join(dest, "manifest.json"));
    m.header.uuid = nuovoId(m.header.uuid);
    m.header.version = versione;
    m.modules = m.modules.filter((x) => x.type !== "script").map((x) => ({ ...x, uuid: nuovoId(x.uuid), version: versione }));
    m.dependencies = (m.dependencies ?? []).filter((d) => nostri.has(d.uuid)).map((d) => ({ uuid: nuovoId(d.uuid), version: versione }));
    scrivi(join(dest, "manifest.json"), m);
    rmSync(join(dest, "scripts"), { recursive: true, force: true });
    for (const d of ["items", "blocks"]) togliComponentiNostri(join(dest, d));
    rmSync(join(dest, "functions", "tick.json"), { force: true });
    attivi.push({ pack_id: m.header.uuid, version: versione });
  }
  if (tipo === "behavior_packs") {
    const dest = join(mondo, tipo, "foto_armi");
    cpSync(join(radice, "scripts", "foto-armi"), dest, { recursive: true });
    writeFileSync(join(dest, "scripts", "armi.js"), `export const ARMI = ${JSON.stringify(elenco)};\n`);
    const m = json(join(dest, "manifest.json"));
    m.header.version = versione;
    scrivi(join(dest, "manifest.json"), m);
    attivi.unshift({ pack_id: m.header.uuid, version: versione });
  }
  scrivi(join(mondo, elencoPack), attivi);
}
console.log(`Mondo "${NOME}" pronto con ${armi.length} armi: ${armi.join(", ")}`);
if (soloPrepara) process.exit(0);

// ---------- le foto ----------
const uscita = join(radice, "out", "foto-armi");
rmSync(uscita, { recursive: true, force: true });
mkdirSync(uscita, { recursive: true });
scrivi(join(uscita, "armi.json"), elenco);
spawnSync("cmd", ["/c", "start", "", "minecraft:"], { stdio: "ignore" });
console.log(`Minecraft si apre e fa da solo: circa ${Math.ceil((90 + elenco.length * 9) / 60)} minuti. Non toccarlo.`);
const r = spawnSync("python", ["-X", "utf8", join(radice, "scripts", "foto-armi.py"), uscita, join(uscita, "armi.json")], { encoding: "utf8" });
process.stdout.write(r.stdout ?? "");
if (r.stderr) process.stderr.write(r.stderr);
// Si chiude solo se il mondo è già stato salvato, e solo perché l'abbiamo aperto noi.
if (r.stdout?.includes("USCITO")) spawnSync("taskkill", ["/IM", PROCESSO]);
process.exit(r.status ?? 1);
