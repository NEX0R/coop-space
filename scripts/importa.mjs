// Porta una mod fatta fuori dal repository (.mcaddon, .mcpack o .zip) dentro addon/, come un progetto personale.
// Uso: npm run importa -- <file> <soprannome> [--nome <cartella>] [--aggiorna]
//   <soprannome>  chi ha fatto la mod (solo il soprannome: il repository è pubblico)
//   --nome        nome delle cartelle dei pack (predefinito: dal nome della mod), diventa <nome>_bp e <nome>_rp
//   --aggiorna    sostituisce una mod già importata con lo stesso nome (nuova versione dello stesso autore)
// Fa solo la parte meccanica: estrae i pack, li mette in addon/, aggiunge la mod a mods.json e segnala
// quello che va corretto. Le correzioni le fa l'assistente, poi npm run verify. Procedura: guide/progetti-personali.md
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync } from "node:fs";
import { join, dirname, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { leggiZip } from "./zip.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const opzione = (nome) => {
  const i = args.indexOf(nome);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const aggiorna = args.includes("--aggiorna");
if (aggiorna) args.splice(args.indexOf("--aggiorna"), 1);
const nomeScelto = opzione("--nome");
const [file, soprannome] = args;
const ferma = (msg) => {
  console.error(`ERRORE: ${msg}`);
  process.exit(1);
};
if (!file || !soprannome) ferma("uso: npm run importa -- <file.mcaddon> <soprannome> [--nome <cartella>] [--aggiorna]");
if (!existsSync(file)) ferma(`il file ${file} non esiste`);

const avvisi = [];
const team = JSON.parse(readFileSync(join(root, "team.json"), "utf8")).membri.map((m) => m.nome);
if (!team.some((n) => n.toLowerCase() === soprannome.toLowerCase()))
  avvisi.push(`"${soprannome}" non è un soprannome di team.json (${team.join(", ")}): controlla, il repository è pubblico.`);

// 1. Tutti i file, aprendo anche i .mcpack e .zip dentro il .mcaddon.
function apri(buf, prefisso) {
  const voci = [];
  for (const v of leggiZip(buf)) {
    const nome = prefisso + v.nome.replace(/\\/g, "/");
    if (nome.endsWith("/") || /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/.test(nome)) continue;
    if (/\.(mcpack|zip)$/i.test(nome)) voci.push(...apri(v.dati, nome.replace(/\.(mcpack|zip)$/i, "") + "/"));
    else voci.push({ nome, dati: v.dati });
  }
  return voci;
}
let voci;
try {
  voci = apri(readFileSync(file), "");
} catch (e) {
  ferma(`non riesco ad aprire ${file} come .mcaddon (${e.message})`);
}

// 2. I pack: ogni manifest.json è la radice di un pack.
const leggiJson = (buf) => {
  const testo = buf.toString("utf8").replace(/^\uFEFF/, "");
  try {
    return JSON.parse(testo);
  } catch {
    // Alcuni manifest hanno commenti // o /* */: si tolgono (fuori dalle stringhe) e si riprova.
    return JSON.parse(testo.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, s) => s || ""));
  }
};
const pacchi = voci
  .filter((v) => posix.basename(v.nome) === "manifest.json")
  .map((v) => ({ radice: posix.dirname(v.nome) === "." ? "" : posix.dirname(v.nome) + "/", manifest: leggiJson(v.dati) }))
  .map((p) => {
    const tipi = (p.manifest.modules || []).map((m) => m.type);
    return { ...p, tipo: tipi.includes("resources") ? "rp" : tipi.some((t) => t === "data" || t === "script") ? "bp" : "altro" };
  });
const bp = pacchi.filter((p) => p.tipo === "bp");
const rp = pacchi.filter((p) => p.tipo === "rp");
if (pacchi.some((p) => p.tipo === "altro")) ferma("dentro ci sono pack che non sono né logica né grafica (skin, mondi, modelli di mondo): non si importano così");
if (bp.length > 1 || rp.length > 1 || !bp.length)
  ferma(`servono 1 pack di logica e al massimo 1 di grafica; qui ci sono ${bp.length} di logica e ${rp.length} di grafica`);

// 3. Nomi: cartelle <nome>_bp / <nome>_rp, voce in mods.json.
const pulisci = (s) => String(s ?? "").replace(/§./g, "").trim();
const nomeMod = pulisci(bp[0].manifest.header?.name)
  .replace(/\s+v?\d+(\.\d+)+.*$/i, "") // "Katana 0.15.6" -> "Katana"
  .replace(/\s*\b(BP|behaviou?r( pack)?)\b\s*$/i, "")
  .trim();
const nome = (nomeScelto || nomeMod)
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "_")
  .replace(/^_+|_+$/g, "")
  .slice(0, 30);
if (!nome) ferma("non riesco a ricavare un nome per le cartelle: usa --nome <nome>");
const cartelle = { bp: join(root, "addon", "behavior_packs", `${nome}_bp`), rp: join(root, "addon", "resource_packs", `${nome}_rp`) };

// UUID già usati da altre mod del repository: due pack con lo stesso UUID non si caricano insieme.
const uuidEsistenti = new Map();
for (const tipo of ["behavior_packs", "resource_packs"]) {
  const base = join(root, "addon", tipo);
  if (!existsSync(base)) continue;
  for (const d of readdirSync(base, { withFileTypes: true }).filter((x) => x.isDirectory())) {
    const m = join(base, d.name, "manifest.json");
    if (existsSync(m)) uuidEsistenti.set(leggiJson(readFileSync(m)).header?.uuid, d.name);
  }
}
for (const p of [...bp, ...rp]) {
  const dove = uuidEsistenti.get(p.manifest.header?.uuid);
  if (dove && !(aggiorna && dove === `${nome}_${p.tipo}`)) ferma(`l'UUID del pack "${pulisci(p.manifest.header?.name)}" è già usato da addon/*/${dove}: è la stessa mod? Allora usa --aggiorna --nome ${dove.replace(/_(bp|rp)$/, "")}`);
}
for (const [tipo, cartella] of Object.entries(cartelle)) {
  if (tipo === "rp" && !rp.length) continue;
  if (existsSync(cartella)) {
    if (!aggiorna) ferma(`${cartella} esiste già: per una nuova versione della stessa mod aggiungi --aggiorna`);
    rmSync(cartella, { recursive: true, force: true });
  }
}

// 4. Copia dei file. I manifest si riscrivono in JSON pulito (npm run package non accetta commenti).
let scritti = 0;
for (const p of [...bp, ...rp]) {
  const dest = cartelle[p.tipo];
  for (const v of voci.filter((x) => x.nome.startsWith(p.radice))) {
    const rel = v.nome.slice(p.radice.length);
    if (!rel || rel.split("/").includes("..")) continue;
    const pieno = join(dest, ...rel.split("/"));
    mkdirSync(dirname(pieno), { recursive: true });
    writeFileSync(pieno, rel === "manifest.json" ? JSON.stringify(p.manifest, null, 2) + "\n" : v.dati);
    scritti++;
  }
}

// 5. mods.json
const percorsoMods = join(root, "mods.json");
const mods = JSON.parse(readFileSync(percorsoMods, "utf8"));
const voce = {
  id: nome,
  nome: nomeMod || nome,
  descrizione: pulisci(bp[0].manifest.header?.description) || "(da scrivere: cosa aggiunge la mod, in italiano)",
  behavior_pack: `${nome}_bp`,
  ...(rp.length ? { resource_pack: `${nome}_rp` } : {}),
  file: `${nome.replace(/_/g, "-")}.mcaddon`,
  autori: [soprannome],
};
const i = mods.mods.findIndex((m) => m.id === nome);
if (i >= 0) mods.mods[i] = { ...mods.mods[i], ...voce, autori: [...new Set([...(mods.mods[i].autori || []), soprannome])] };
else mods.mods.push(voce);
writeFileSync(percorsoMods, JSON.stringify(mods, null, 2) + "\n");

// 6. Cosa controllare: le regole di AGENTS.md che una mod fatta fuori di solito non rispetta.
const mb = bp[0].manifest;
const mr = rp[0]?.manifest;
if (mr && (mr.dependencies || []).some((d) => d.uuid === mb.header?.uuid))
  avvisi.push("La grafica dipende dalla logica (dipendenza circolare, i pack non si caricano): togli la dipendenza dal manifest della grafica.");
if (mr && !(mb.dependencies || []).some((d) => d.uuid === mr.header?.uuid))
  avvisi.push("La logica non dipende dalla grafica: aggiungi la dipendenza nel manifest della logica (npm run verify lo richiede).");
for (const d of mb.dependencies || []) {
  if (!d.module_name) continue;
  const versione = Array.isArray(d.version) ? d.version.join(".") : String(d.version);
  if (/beta|preview|rc/i.test(versione) || /gametest|server-admin|server-net/.test(d.module_name))
    avvisi.push(`Modulo ${d.module_name} ${versione}: non è stabile. Si usano solo moduli stabili (AGENTS.md, "Script").`);
  else if (d.module_name === "@minecraft/server" && versione !== JSON.parse(readFileSync(join(root, "package.json"), "utf8")).devDependencies["@minecraft/server"])
    avvisi.push(`@minecraft/server ${versione}: il progetto usa la versione di package.json; allinea il manifest e controlla gli script.`);
}
const privati = [mb, mr].filter(Boolean).flatMap((m) => [...(m.metadata?.authors || []), m.metadata?.url].filter(Boolean));
if (privati.length) avvisi.push(`Autori e link nei manifest: ${privati.map((x) => `"${x}"`).join(", ")}. Il repository è pubblico: se c'è un nome vero, un'email o un profilo personale, sostituiscilo con il soprannome.`);
const spazi = new Set();
for (const v of voci.filter((x) => /\/(blocks|items|entities)\/.+\.json$/.test(x.nome) && x.nome.startsWith(bp[0].radice))) {
  try {
    const j = leggiJson(v.dati);
    const id = (j["minecraft:block"] || j["minecraft:item"] || j["minecraft:entity"])?.description?.identifier;
    if (id) spazi.add(id.split(":")[0]);
  } catch {}
}
if (spazi.has("minecraft")) avvisi.push('Ci sono contenuti con nomi "minecraft:": se sono contenuti nuovi (non modifiche a quelli del gioco) vanno sotto il nome della mod.');

console.log(`Importata "${voce.nome}" di ${soprannome}: ${scritti} file in addon/behavior_packs/${nome}_bp${rp.length ? ` e addon/resource_packs/${nome}_rp` : ""}.`);
console.log(`Nomi dei contenuti: ${[...spazi].map((s) => s + ":").join(", ") || "nessuno trovato"}. UUID dei pack invariati.`);
console.log(`mods.json: voce "${nome}" ${i >= 0 ? "aggiornata" : "aggiunta"}. Dopo il commit aggiungi "importata": ["<commit>"], così il sito non conta l'importazione come lavoro di chi l'ha copiata.`);
if (avvisi.length) console.log("\nDa sistemare o controllare:\n" + avvisi.map((a) => `- ${a}`).join("\n"));
console.log("\nPoi: npm run verify (0 errori, 0 avvisi). Procedura completa: guide/progetti-personali.md");
