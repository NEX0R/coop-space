// Mette i pack di Terra Bruciata del progetto nel mondo "Terra Bruciata - prova", con una versione nuova
// (Minecraft tiene in memoria i pack per versione). Minecraft deve essere fuori dal mondo.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const addon = new URL("../../../addon", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const mondo = process.env.MONDO_TB;
// Terzo numero sotto 65535 (12/12: con 98936 Minecraft ha svuotato la lista dei pack del mondo; forse per questo).
// Attenzione: una copia di Terra Bruciata installata a parte (Users/Shared/.../behavior_packs) vince su quella del mondo.
const ver = [0, 345, Math.floor(Date.now() / 60000) % 60000];
const coppie = [["behavior_packs", "terra_bruciata_bp", "world_behavior_packs.json"], ["resource_packs", "terra_bruciata_rp", "world_resource_packs.json"]];
const uuids = coppie.map(([t, n]) => JSON.parse(readFileSync(join(addon, t, n, "manifest.json"), "utf8")).header.uuid);
for (const [t, n, f] of coppie) {
  const dest = join(mondo, t, n);
  rmSync(dest, { recursive: true, force: true });
  cpSync(join(addon, t, n), dest, { recursive: true });
  const man = JSON.parse(readFileSync(join(dest, "manifest.json"), "utf8"));
  man.header.version = ver;
  man.header.name = `Terra Bruciata ${ver.join(".")}`;
  for (const m of man.modules ?? []) m.version = ver;
  for (const d of man.dependencies ?? []) if (uuids.includes(d.uuid)) d.version = ver;
  writeFileSync(join(dest, "manifest.json"), JSON.stringify(man, null, 2));
  writeFileSync(join(mondo, f), JSON.stringify([{ pack_id: man.header.uuid, version: ver }], null, 2));
}
console.log("pack nel mondo:", ver.join("."));
