// Server Bedrock da tenere acceso per guardare Terra Bruciata nel gioco vero (screenshot).
// Uso: node bds-schermo.mjs <cartella-server-copiata> <cartella-addon> <mondo-estratto>
// I comandi si scrivono, uno per riga, in <server>/comandi.txt: lo script li manda alla console e svuota il file.
// La console del server finisce in <server>/console.log.
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";

const [srv, addon, mondoSorgente] = process.argv.slice(2);
const packs = { behavior_packs: "development_behavior_packs", resource_packs: "development_resource_packs" };
const rif = { behavior_packs: [], resource_packs: [] };
// Versione nuova a ogni avvio: Minecraft tiene in memoria i pack del server per versione.
const ver = [0, 1, Math.floor(Date.now() / 1000) % 1000000];
const uuidPack = new Set();
for (const da of Object.keys(packs)) for (const nome of readdirSync(join(addon, da))) if (nome.startsWith("terra_bruciata")) uuidPack.add(JSON.parse(readFileSync(join(addon, da, nome, "manifest.json"), "utf8")).header.uuid);
for (const [da, a] of Object.entries(packs)) {
  rmSync(join(srv, a), { recursive: true, force: true });
  mkdirSync(join(srv, a), { recursive: true });
  for (const nome of readdirSync(join(addon, da))) {
    if (!nome.startsWith("terra_bruciata")) continue;
    cpSync(join(addon, da, nome), join(srv, a, nome), { recursive: true });
    const man = JSON.parse(readFileSync(join(addon, da, nome, "manifest.json"), "utf8"));
    man.header.version = ver;
    for (const m of man.modules ?? []) m.version = ver;
    for (const d of man.dependencies ?? []) if (uuidPack.has(d.uuid)) d.version = ver;
    writeFileSync(join(srv, a, nome, "manifest.json"), JSON.stringify(man, null, 2));
    rif[da].push({ pack_id: man.header.uuid, version: ver });
  }
}
const mondo = join(srv, "worlds", "schermo");
if (!existsSync(join(mondo, "level.dat")) || process.env.NUOVO) {
  rmSync(mondo, { recursive: true, force: true });
  cpSync(mondoSorgente, mondo, { recursive: true });
  rmSync(join(mondo, "behavior_packs"), { recursive: true, force: true });
  rmSync(join(mondo, "resource_packs"), { recursive: true, force: true });
}
writeFileSync(join(mondo, "world_behavior_packs.json"), JSON.stringify(rif.behavior_packs, null, 2));
writeFileSync(join(mondo, "world_resource_packs.json"), JSON.stringify(rif.resource_packs, null, 2));

const imp = {
  "server-name": "Schermo Terra Bruciata", "level-name": "schermo", gamemode: "creative", difficulty: "easy",
  "allow-cheats": "true", "online-mode": "true", "allow-list": "false", "enable-lan-visibility": "true",
  "server-port": "19132", "server-portv6": "19133", "texturepack-required": "true", "default-player-permission-level": "operator",
  "content-log-console-output-enabled": "true", "content-log-level": "warning", "emit-server-telemetry": "false",
};
const righe = readFileSync(join(srv, "server.properties.originale"), "utf8").split(/\r?\n/);
const fatte = new Set();
const out = righe.map((r) => { const k = r.split("=")[0].trim(); if (!(k in imp)) return r; fatte.add(k); return `${k}=${imp[k]}`; });
for (const k of Object.keys(imp)) if (!fatte.has(k)) out.push(`${k}=${imp[k]}`);
writeFileSync(join(srv, "server.properties"), out.join("\n"));

const log = join(srv, "console.log"), cmd = join(srv, "comandi.txt");
writeFileSync(log, ""); writeFileSync(cmd, "");
const p = spawn(join(srv, "bedrock_server.exe"), [], { cwd: srv });
p.stdout.on("data", (d) => appendFileSync(log, d));
p.stderr.on("data", (d) => appendFileSync(log, d));
p.on("exit", (c) => { appendFileSync(log, `\n[USCITO ${c}]\n`); process.exit(0); });
setInterval(() => {
  const t = readFileSync(cmd, "utf8");
  if (!t.trim()) return;
  writeFileSync(cmd, "");
  for (const r of t.split(/\r?\n/)) if (r.trim()) { appendFileSync(log, `> ${r}\n`); p.stdin.write(r.trim() + "\n"); }
}, 300);
