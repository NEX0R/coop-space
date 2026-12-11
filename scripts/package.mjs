// Crea dist/coop-space.mcaddon, il file da aprire sul telefono per importare l'add-on.
// Esegue prima la verifica: un add-on con errori non viene impacchettato.
import { spawnSync } from "node:child_process";
import { mkdirSync, existsSync, rmSync, cpSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { leggiZip, scriviZip } from "./zip.mjs";

// fileURLToPath dà un percorso valido anche su Windows (C:\...), a differenza di URL.pathname.
const root = fileURLToPath(new URL("..", import.meta.url));
const addonDir = join(root, "addon");
const dist = join(root, "dist");
const out = join(dist, "coop-space.mcaddon");

const verify = spawnSync(process.execPath, [join(root, "scripts/verify.mjs")], { stdio: "inherit" });
if (verify.status !== 0) process.exit(verify.status ?? 1);

if (existsSync(out)) rmSync(out);
mkdirSync(dist, { recursive: true });

// Versione automatica: Minecraft rifiuta un pacchetto con UUID e versione già installati
// ("Pacchetto doppio rilevato"), anche se quello installato è rovinato. Ogni pacchetto prende
// quindi una versione che cresce sempre: <prima cifra del repo>.<giorno dal 1/1/2026>.<minuto del giorno>
// (UTC), per esempio 0.319.874. Minecraft tiene ogni cifra in 16 bit (massimo 65535): con questo
// schema non si sfora per oltre un secolo.
// Si modifica solo una copia in out/pacchetto: i manifest in addon/ restano come sono.
const minuti = Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 60000);
const giorno = Math.floor(minuti / 1440) + 1;
const minuto = minuti % 1440;
const copia = join(root, "out", "pacchetto");
rmSync(copia, { recursive: true, force: true });
cpSync(addonDir, copia, { recursive: true });
const manifest = [];
for (const tipo of ["behavior_packs", "resource_packs"]) {
  const base = join(copia, tipo);
  if (!existsSync(base)) continue;
  for (const pack of readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const file = join(base, pack.name, "manifest.json");
    if (existsSync(file)) manifest.push({ file, dati: JSON.parse(readFileSync(file, "utf8")) });
  }
}
// Il nome mostrato in Minecraft contiene la versione (e, per le anteprime, il numero della pull
// request, passato da build.yml in COOP_ETICHETTA): così nella lista dei pacchetti si distinguono.
const etichetta = (process.env.COOP_ETICHETTA || "").trim();
const nuove = new Map();
for (const m of manifest) {
  m.dati.header.version = [m.dati.header.version[0], giorno, minuto];
  m.dati.header.name = `${m.dati.header.name} ${m.dati.header.version.join(".")}${etichetta ? ` (${etichetta})` : ""}`;
  nuove.set(m.dati.header.uuid, m.dati.header.version);
}
for (const m of manifest) {
  for (const d of m.dati.dependencies || []) if (d.uuid && nuove.has(d.uuid)) d.version = [...nuove.get(d.uuid)];
  writeFileSync(m.file, JSON.stringify(m.dati, null, 2) + "\n");
}
const versione = manifest[0]?.dati.header.version.join(".");
const nomeVersione = `${versione}${etichetta ? ` (${etichetta})` : ""}`;

// Gli script scrivono in chat la versione attiva: se il messaggio non compare, la logica non è attiva.
const elencaJs = (dir) =>
  !existsSync(dir) ? [] : readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? elencaJs(join(dir, d.name)) : d.name.endsWith(".js") ? [join(dir, d.name)] : []));
for (const file of elencaJs(join(copia, "behavior_packs"))) {
  const testo = readFileSync(file, "utf8");
  if (testo.includes("__VERSIONE_COOP__")) writeFileSync(file, testo.replaceAll("__VERSIONE_COOP__", nomeVersione));
}

// Lanciamo il file JS di mct direttamente con node: il collegamento in node_modules/.bin
// su Windows è un .cmd e non si può avviare così.
const mct = join(root, "node_modules/@minecraft/creator-tools/cli/index.mjs");
// Ci sono più pack separati (Coop Space, Sangue Immortale e Deathmatch): "mct export addon" ne mette
// nel file una sola coppia (provato il 27/11), quindi lo zip con tutti i pack lo componiamo noi.
// Un .mcaddon è solo uno zip con una cartella per pack.
const vociDi = (dir, prefisso) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory()
      ? [{ nome: `${prefisso}${d.name}/`, dati: Buffer.alloc(0) }, ...vociDi(join(dir, d.name), `${prefisso}${d.name}/`)]
      : [{ nome: `${prefisso}${d.name}`, dati: readFileSync(join(dir, d.name)) }],
  );
const packs = manifest.map((m) => ({
  cartella: dirname(m.file),
  nome: basename(dirname(m.file)),
  tipo: basename(dirname(dirname(m.file))),
  uuid: m.dati.header.uuid,
  versione: m.dati.header.version,
}));
writeFileSync(out, scriviZip(packs.flatMap((p) => vociDi(p.cartella, `${p.nome}/`))));

// Un .mcaddon anche per ogni mod di mods.json (solo i suoi pack), per chi ne vuole una sola.
// Nella copia del manifest si tolgono le dipendenze dai pack di altre mod (il BP di Coop Space dipende
// da quello di Sangue Immortale): altrimenti Minecraft non attiverebbe la mod da sola. UUID invariati.
const fileMods = [];
for (const mod of JSON.parse(readFileSync(join(root, "mods.json"), "utf8")).mods) {
  const suoi = packs.filter((p) => p.nome === mod.behavior_pack || p.nome === mod.resource_pack);
  if (!mod.file || suoi.length < 2) continue;
  const uuidSuoi = new Set(suoi.map((p) => p.uuid));
  const tuttiUuid = new Set(packs.map((p) => p.uuid));
  const voci = suoi.flatMap((p) =>
    vociDi(p.cartella, `${p.nome}/`).map((v) => {
      if (v.nome !== `${p.nome}/manifest.json`) return v;
      const m = JSON.parse(v.dati.toString("utf8"));
      m.dependencies = (m.dependencies || []).filter((d) => !d.uuid || !tuttiUuid.has(d.uuid) || uuidSuoi.has(d.uuid));
      return { nome: v.nome, dati: Buffer.from(JSON.stringify(m, null, 2) + "\n", "utf8") };
    }),
  );
  const file = join(dist, mod.file);
  writeFileSync(file, scriviZip(voci));
  fileMods.push(file);
}

// Mondo Coop Space di prova: copia del mondo tutorial di Sangue Immortale, con Coop Space e Sangue Immortale attivi.
// Aprendolo non si deve scegliere nessun pacchetto: è il modo più sicuro per provare, su PC e telefono.
// Lo esporta Creator Tools; noi cambiamo il nome e spegniamo l'esperimento "Beta API" (gametest),
// che Creator Tools accende ma a noi non serve (usiamo solo API stabili).
const mondo = join(dist, "coop-space-mondo-prova.mcworld");
const mondoDeathmatch = join(dist, "deathmatch-1v1.mcworld");
for (const file of [mondo, mondoDeathmatch]) if (existsSync(file)) rmSync(file);
const rw = spawnSync(process.execPath, [mct, "-i", copia, "-o", dist, "--of", mondo, "export", "world"], { stdio: "inherit" });
if (rw.status !== 0 || !existsSync(mondo)) {
  console.error("Mondo di prova non creato.");
  process.exit(1);
}
const nomeMondo = `Coop Space ${nomeVersione}`;
const nomeMondoDeathmatch = `Deathmatch 1v1 ${nomeVersione}`;
const u16 = (n) => {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
};
const STRATI_TUTORIAL = {
  biome_id: 1,
  block_layers: [
    { block_name: "minecraft:bedrock", count: 1 },
    { block_name: "minecraft:deepslate", count: 1 },
    { block_name: "minecraft:dirt", count: 2 },
    { block_name: "minecraft:grass_block", count: 1 },
  ],
  encoding_version: 6,
  structure_options: null,
  world_version: "version.post_1_18",
};
// [tipo NBT (1 = sì/no, 3 = numero), nome, valore], presi dal level.dat del tutorial di Jowa.
const IMPOSTAZIONI_TUTORIAL = [
  [3, "GameType", 0],
  [1, "keepinventory", 1],
  [1, "showcoordinates", 1],
  [1, "domobspawning", 0],
  [1, "doweathercycle", 0],
];
const tagNbt = (tipo, nome) => Buffer.concat([Buffer.from([tipo]), u16(Buffer.byteLength(nome)), Buffer.from(nome)]);
function sistemaLevelDat(buf, nomeMondoDaUsare) {
  const i = buf.indexOf(tagNbt(8, "LevelName"));
  if (i >= 0) {
    const s = i + tagNbt(8, "LevelName").length;
    const nuovo = Buffer.from(nomeMondoDaUsare, "utf8");
    buf = Buffer.concat([buf.subarray(0, s), u16(nuovo.length), nuovo, buf.subarray(s + 2 + buf.readUInt16LE(s))]);
  }
  const g = buf.indexOf(tagNbt(1, "gametest"));
  if (g >= 0) buf[g + tagNbt(1, "gametest").length] = 0;
  // Il mondo di prova è una copia del mondo "Tutorial Sangue Immortale" di Jowa: stesso terreno piatto
  // con uno strato di ardesia profonda (è il segno da cui i due tutorial capiscono dove sono e si
  // costruiscono da soli), sopravvivenza, inventario che resta, coordinate, niente mob spontanei né meteo.
  const strati = Buffer.from(JSON.stringify(STRATI_TUTORIAL), "utf8");
  const f = buf.indexOf(tagNbt(8, "FlatWorldLayers"));
  if (f >= 0) {
    const s = f + tagNbt(8, "FlatWorldLayers").length;
    buf = Buffer.concat([buf.subarray(0, s), u16(strati.length), strati, buf.subarray(s + 2 + buf.readUInt16LE(s))]);
  }
  for (const [tipo, nome, valore] of IMPOSTAZIONI_TUTORIAL) {
    const t = buf.indexOf(tagNbt(tipo, nome));
    if (t < 0) continue;
    if (tipo === 1) buf[t + tagNbt(tipo, nome).length] = valore;
    else buf.writeInt32LE(valore, t + tagNbt(tipo, nome).length);
  }
  buf.writeInt32LE(buf.length - 8, 4); // l'intestazione del level.dat contiene la lunghezza del resto
  return buf;
}
// Dal mondo esportato teniamo terreno e impostazioni. Il mondo tutorial standard non attiva la modalità
// Deathmatch; il mondo dedicato attiva solo la sua coppia di pack.
const json = (d) => Buffer.from(JSON.stringify(d, null, 2), "utf8");
const modelloMondo = leggiZip(readFileSync(mondo)).filter((v) => !/^(behavior_packs|resource_packs)\//.test(v.nome) && !/^world_(behavior|resource)_pack/.test(v.nome));
function scriviMondo(destinazione, nome, packsMondo) {
  const voci = modelloMondo.map((v) => ({ nome: v.nome, dati: Buffer.from(v.dati) }));
  for (const v of voci) {
    if (v.nome === "level.dat" || v.nome === "level.dat_old") v.dati = sistemaLevelDat(v.dati, nome);
    if (v.nome === "levelname.txt") v.dati = Buffer.from(nome, "utf8");
  }
  for (const [tipo, chiave] of [["behavior_packs", "behavior"], ["resource_packs", "resource"]]) {
    const questi = packsMondo.filter((p) => p.tipo === tipo);
    voci.push({ nome: `${tipo}/`, dati: Buffer.alloc(0) }, ...questi.flatMap((p) => vociDi(p.cartella, `${tipo}/${p.nome}/`)));
    voci.push({ nome: `world_${chiave}_packs.json`, dati: json(questi.map((p) => ({ pack_id: p.uuid, version: p.versione }))) });
    voci.push({ nome: `world_${chiave}_pack_history.json`, dati: json({ packs: questi.map((p) => ({ uuid: p.uuid, version: p.versione, name: p.nome, can_be_redownloaded: false })) }) });
  }
  writeFileSync(destinazione, scriviZip(voci));
}
function verificaMondo(file, attesi) {
  const voci = leggiZip(readFileSync(file));
  for (const [tipo, chiave] of [["behavior_packs", "behavior"], ["resource_packs", "resource"]]) {
    const elenco = JSON.parse(voci.find((v) => v.nome === `world_${chiave}_packs.json`)?.dati.toString("utf8") ?? "[]");
    const necessari = attesi.filter((p) => p.tipo === tipo);
    if (elenco.length !== necessari.length || necessari.some((p) => !elenco.some((x) => x.pack_id === p.uuid))) {
      throw new Error(`${basename(file)}: elenco ${tipo} non corrisponde ai pack previsti.`);
    }
    for (const pack of necessari) {
      if (!voci.some((v) => v.nome === `${tipo}/${pack.nome}/manifest.json`)) {
        throw new Error(`${basename(file)}: manca ${pack.nome}/manifest.json.`);
      }
    }
  }
}
const packsDeathmatch = packs.filter((p) => ["deathmatch_bp", "deathmatch_rp"].includes(p.nome));
if (packsDeathmatch.length !== 2) throw new Error("Il pack Deathmatch deve avere una coppia behavior/resource.");
const packsCoop = packs.filter((p) => !["deathmatch_bp", "deathmatch_rp"].includes(p.nome));
scriviMondo(mondo, nomeMondo, packsCoop);
scriviMondo(mondoDeathmatch, nomeMondoDeathmatch, packsDeathmatch);
verificaMondo(mondo, packsCoop);
verificaMondo(mondoDeathmatch, packsDeathmatch);
const vociAddonDeathmatch = leggiZip(readFileSync(join(dist, "deathmatch-1v1.mcaddon")));
for (const pack of packsDeathmatch) {
  if (!vociAddonDeathmatch.some((v) => v.nome === `${pack.nome}/manifest.json`)) {
    throw new Error(`deathmatch-1v1.mcaddon: manca ${pack.nome}/manifest.json.`);
  }
}

console.log(`\nPronto: ${out} (versione ${versione})`);
for (const f of fileMods) console.log(`Pronto: ${f} (una mod sola)`);
console.log(`Pronto: ${mondo} (mondo "${nomeMondo}")`);
console.log(`Pronto: ${mondoDeathmatch} (mondo "${nomeMondoDeathmatch}")`);
