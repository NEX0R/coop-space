// Anteprima di un modello 3D dell'add-on, senza aprire Minecraft.
//
//   npm run anteprima                     elenca i modelli
//   npm run anteprima -- <nome>           lo apre in Blockbench, per la persona: guardarlo e sistemarlo
//   npm run anteprima -- <nome> --foto    una sola immagine con 4 viste in out/anteprima/<nome>.png
//
// Perché: guardare costa token all'IA, non alla persona. La persona guarda in Blockbench e dice a parole
// cosa cambiare; l'IA scrive i file e usa --foto (una foto, 4 viste) solo quando deve giudicare l'aspetto.
// Animazioni: in Blockbench, scheda Animate → Import Animations (il percorso lo stampa questo script).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const radice = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const nome = args.find((a) => !a.startsWith("--"));
const foto = args.includes("--foto");
const rel = (p) => relative(radice, p).replaceAll("\\", "/");
const leggi = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const tutti = (dir, fine) => !existsSync(dir) ? [] : readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
  d.isDirectory() ? tutti(join(dir, d.name), fine) : d.name.endsWith(fine) ? [join(dir, d.name)] : []);

const rp = join(radice, "addon", "resource_packs");
const modelli = readdirSync(rp).flatMap((p) => tutti(join(rp, p, "models"), ".geo.json").map((f) => ({ file: f, pack: join(rp, p) })));
const corto = (f) => basename(f).replace(/\.geo\.json$/, "");

if (!nome) {
  console.log("Modelli dell'add-on (npm run anteprima -- <nome>):");
  for (const m of modelli) console.log(`  ${corto(m.file).padEnd(28)} ${rel(m.file)}`);
  process.exit(0);
}
const trovati = modelli.filter((m) => corto(m.file) === nome).length ? modelli.filter((m) => corto(m.file) === nome) : modelli.filter((m) => corto(m.file).includes(nome));
if (trovati.length !== 1) {
  console.log(trovati.length ? `"${nome}" è ambiguo: ${trovati.map((m) => corto(m.file)).join(", ")}` : `Nessun modello con "${nome}". Lancia "npm run anteprima" per l'elenco.`);
  process.exit(3);
}
const { file, pack } = trovati[0];

// Texture e animazioni: dal file client dell'entità che usa questo modello (i blocchi non lo hanno).
const ids = (leggi(file)?.["minecraft:geometry"] || []).map((g) => g.description?.identifier);
const client = tutti(join(pack, "entity"), ".json").map(leggi).map((j) => j?.["minecraft:client_entity"]?.description)
  .find((d) => d && Object.values(d.geometry || {}).some((g) => ids.includes(g)));
const texture = Object.values(client?.textures || {}).map((t) => join(pack, t + ".png")).filter(existsSync);
const animIds = new Set(Object.values(client?.animations || {}));
const animazioni = tutti(join(pack, "animations"), ".json").filter((f) => Object.keys(leggi(f)?.animations || {}).some((a) => animIds.has(a)));

console.log(`Modello:     ${rel(file)}`);
if (texture.length) console.log(`Texture:     ${texture.map(rel).join(", ")}`);
if (animazioni.length) console.log(`Animazioni:  ${animazioni.map(rel).join(", ")}  (Blockbench: Animate → Import Animations)`);

if (foto) {
  const out = join(radice, "out", "anteprima");
  mkdirSync(out, { recursive: true });
  const png = join(out, corto(file) + ".png");
  const mct = join(radice, "node_modules/@minecraft/creator-tools/cli/index.mjs");
  const r = spawnSync(process.execPath, [mct, "render", "model", basename(file), png, "-i", pack, "--all-views", "--no-grid"], { encoding: "utf8" });
  if (r.status !== 0 || !existsSync(png)) {
    console.log("Foto non riuscita:\n" + (r.stdout + r.stderr).split("\n").filter((l) => /error|errore/i.test(l)).slice(0, 5).join("\n"));
    process.exit(3);
  }
  console.log(`Foto:        ${rel(png)}  (4 viste in una immagine)`);
} else {
  const exe = join(process.env.LOCALAPPDATA || "", "Programs", "Blockbench", "Blockbench.exe");
  if (!existsSync(exe)) {
    console.log("Blockbench non è installato: winget install JannisX11.Blockbench (oppure https://web.blockbench.net, File → Open Model).");
    process.exit(3);
  }
  spawn(exe, [file], { detached: true, stdio: "ignore" }).unref();
  console.log("Aperto in Blockbench. Se lo modifichi: File → Save (Ctrl+S) e il file nel progetto si aggiorna.");
}
