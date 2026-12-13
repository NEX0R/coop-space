// Costruisce il sito del team in out/sito: progressi (da TASKS.md), contenuti dell'add-on e visore 3D.
// Non usa pacchetti npm: gira anche senza `npm install`.
//   npm run sito             costruisce out/sito
//   npm run sito -- --serve  costruisce e lo apre su http://localhost:8765 (Ctrl+C per fermare)
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { leggiContenuti } from "./sito-contenuti.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "out", "sito");
const addon = process.env.SITO_ADDON || path.join(root, "addon"); // SITO_ADDON: solo per le prove
const REPO = "NEX0R/coop-space";

// ---------- utilità ----------
const leggiJson = (file) => {
  try {
    // i file Bedrock possono avere commenti // e il BOM
    const testo = fs.readFileSync(file, "utf8").replace(/^﻿/, "").replace(/^\s*\/\/.*$/gm, "");
    return JSON.parse(testo);
  } catch {
    return null;
  }
};
const git = (cmd, riserva) => {
  try {
    return execSync(`git ${cmd}`, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return riserva;
  }
};

// ---------- TASKS.md ----------
function leggiCompiti() {
  const righe = fs.readFileSync(path.join(root, "TASKS.md"), "utf8").split(/\r?\n/);
  const sezioni = [];
  let sezione = null;
  let gruppo = null;
  let ultimo = null;
  for (const riga of righe) {
    let m;
    if ((m = riga.match(/^##\s+(.*)/))) {
      sezione = { titolo: m[1].trim(), gruppi: [] };
      gruppo = { titolo: "", compiti: [] };
      sezione.gruppi.push(gruppo);
      sezioni.push(sezione);
      ultimo = null;
    } else if (sezione && (m = riga.match(/^\*\*(.+?)\*\*\s*$/))) {
      gruppo = { titolo: m[1].trim(), compiti: [] };
      sezione.gruppi.push(gruppo);
      ultimo = null;
    } else if (sezione && (m = riga.match(/^-\s+\[( |x|X)\]\s+(.*)/))) {
      let testo = m[2].trim();
      let chi = "";
      const c = testo.match(/\*\*Chi:\*\*\s*(.*)$/);
      if (c) {
        chi = c[1].trim();
        testo = testo.slice(0, c.index).trim();
      }
      ultimo = { fatto: m[1] !== " ", testo, chi: chi === "?" ? "" : chi, note: [] };
      gruppo.compiti.push(ultimo);
    } else if (ultimo && (m = riga.match(/^\s{2,}-\s+(.*)/))) {
      ultimo.note.push(m[1].trim());
    }
  }
  for (const s of sezioni) s.gruppi = s.gruppi.filter((g) => g.compiti.length || g.titolo);
  return sezioni;
}

// I contenuti dell'add-on (mod, autori, modelli, suoni) li legge scripts/sito-contenuti.mjs.

// ---------- costruzione ----------
async function costruisci() {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.cpSync(path.join(root, "sito"), out, { recursive: true });
  const { mods, contenuti, suoni } = await leggiContenuti(root, addon);
  const versione = mods[0]?.versione || "";
  for (const m of mods) fs.cpSync(path.join(addon, "resource_packs", m.rp), path.join(out, "rp", m.rp), { recursive: true });
  // Impronta dell'immagine: due contenuti con la stessa icona non diventano due adesivi uguali (sito/adesivi.js).
  for (const c of contenuti) {
    const file = c.texture && path.join(out, c.texture);
    if (file && fs.existsSync(file)) c.impronta = createHash("sha1").update(fs.readFileSync(file)).digest("hex").slice(0, 12);
  }
  const dati = {
    repo: REPO,
    generato: new Date().toISOString(),
    commit: git("rev-parse --short HEAD", (process.env.GITHUB_SHA || "").slice(0, 7)),
    dataCommit: git("log -1 --format=%cI", ""),
    versione,
    download: `https://github.com/${REPO}/releases/download/ultima-versione/coop-space.mcaddon`,
    compiti: leggiCompiti(),
    team: (leggiJson(path.join(root, "team.json"))?.membri || []).map(({ github, nome, assistente, accoglienza }) => ({ github, nome, assistente, accoglienza })),
    mods,
    suoni,
    contenuti,
  };
  fs.writeFileSync(path.join(out, "dati.json"), JSON.stringify(dati));
  const n = dati.compiti.flatMap((s) => s.gruppi.flatMap((g) => g.compiti)).length;
  console.log(`Sito pronto in out/sito: ${n} compiti, ${contenuti.length} contenuti, versione add-on ${versione}.`);
  // Copertura dichiarata: le anteprime parziali si stampano, così il limite non resta silenzioso.
  const parziali = contenuti.filter((c) => c.parziale?.length);
  if (parziali.length) {
    const perNota = new Map();
    for (const c of parziali) for (const nota of c.parziale) {
      const chiave = nota.replace(/\s*\(.*$/, "").replace(/:.*$/, "");
      if (!perNota.has(chiave)) perNota.set(chiave, []);
      perNota.get(chiave).push(c.id);
    }
    console.log(`Anteprima parziale: ${parziali.length} contenuti su ${contenuti.length} (dettaglio in ogni scheda):`);
    for (const [nota, id] of [...perNota].sort((a, b) => b[1].length - a[1].length))
      console.log(`  - ${nota}: ${id.length} (${id.slice(0, 3).join(", ")}${id.length > 3 ? ", …" : ""})`);
  }
}

await costruisci();

if (process.argv.includes("--serve")) {
  const tipi = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
  http
    .createServer((req, res) => {
      const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html");
      const file = path.join(out, path.normalize(rel));
      if (!file.startsWith(out) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404).end("Non trovato");
        return;
      }
      res.writeHead(200, { "Content-Type": tipi[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
      fs.createReadStream(file).pipe(res);
    })
    .listen(8765, "127.0.0.1", () => console.log("Apri http://localhost:8765 (Ctrl+C per fermare)"));
}
