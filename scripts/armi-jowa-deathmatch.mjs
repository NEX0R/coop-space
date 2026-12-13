// Porta nel Deathmatch le armi realistiche di Jowa (Dino Genesis): Fucile di precisione, Pistola semiautomatica, Fucile d'assalto.
// Legge i file dal ramo del suo progetto personale e li scrive nei pack del Deathmatch cambiando i nomi
// (dino:fucile_dardi -> coop:dm_precisione, geometry.dino.* -> geometry.coop_dm.*, variable.dino_* -> variable.dm_*),
// così le due mod possono stare nello stesso mondo. La logica (script) NON si copia: è in deathmatch_bp/scripts/realistiche.js.
// Uso: node scripts/armi-jowa-deathmatch.mjs [ramo]   (predefinito: origin/personale-jowa-dino-genesis; prima: git fetch origin)
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const RAMO = process.argv[2] ?? "origin/personale-jowa-dino-genesis";
const DA_RP = "addon/resource_packs/dino_genesis_rp/";
const DA_BP = "addon/behavior_packs/dino_genesis_bp/";
const RP = "addon/resource_packs/deathmatch_rp/";
const BP = "addon/behavior_packs/deathmatch_bp/";

// Nome di Jowa -> nome nel Deathmatch (prima i più lunghi: "pistola_mira" prima di "pistola").
const ARMI = [
  ["fucile_dardi", "precisione"],
  ["fucile_mira", "precisione_mira"],
  ["pistola_mira", "semiauto_mira"],
  ["pistola", "semiauto"],
  ["m16_mira", "assalto_mira"],
  ["m16", "assalto"],
];

const leggi = (p) => execFileSync("git", ["show", `${RAMO}:${p}`], { maxBuffer: 1 << 26 });
const testo = (p) => leggi(p).toString("utf8");
function scrivi(p, dati) {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, dati);
}

function rinomina(s) {
  for (const [da, a] of ARMI) s = s.replaceAll(`dino:${da}"`, `coop:dm_${a}"`).replaceAll(`dino:${da}'`, `coop:dm_${a}'`);
  s = s
    .replaceAll("textures/entity/dino/", "textures/entity/dm_realistiche/")
    .replaceAll("textures/items/dino/", "textures/items/dm_realistiche/")
    .replaceAll("textures/ui/dino/", "textures/ui/dm_realistiche/")
    .replaceAll("dino:scia", "coop:dm_scia")
    .replaceAll("dino:foro_", "coop:dm_foro_")
    .replace(/\.dino\./g, ".coop_dm.")
    .replace(/\bdino_(?!genesis)/g, "dm_");
  const resto = s.match(/dino[:.][a-z_]+/g);
  if (resto) throw new Error(`nomi di Dino Genesis rimasti: ${[...new Set(resto)].join(", ")}`);
  return s;
}
const json = (s) => JSON.stringify(JSON.parse(s), null, 2) + "\n";

// ---------- resource pack ----------
for (const [da, a] of ARMI) scrivi(`${RP}attachables/realistiche/dm_${a}.json`, json(rinomina(testo(`${DA_RP}attachables/${da}.json`))));
for (const m of ["fucile_dardi", "pistola", "m16", "dino_mani", "dino_mani_pistola"])
  scrivi(`${RP}models/entity/realistiche/${m.replace("dino_", "dm_")}.geo.json`, json(rinomina(testo(`${DA_RP}models/entity/${m}.geo.json`))));
for (const f of ["fucile", "armi"]) {
  scrivi(`${RP}animations/dm_realistiche_${f}.animation.json`, json(rinomina(testo(`${DA_RP}animations/${f}.animation.json`))));
  scrivi(`${RP}animation_controllers/dm_realistiche_${f}.ac.json`, json(rinomina(testo(`${DA_RP}animation_controllers/${f}.ac.json`))));
}
scrivi(`${RP}entity/player.entity.json`, json(rinomina(testo(`${DA_RP}entity/player.entity.json`))));

// Render controller: solo quelli delle armi e delle mani (gli altri sono dei dinosauri).
const rc = JSON.parse(testo(`${DA_RP}render_controllers/dino.render_controllers.json`));
rc.render_controllers = Object.fromEntries(Object.entries(rc.render_controllers).filter(([k]) => /fucile|mani|arma|mirino/.test(k)));
scrivi(`${RP}render_controllers/dm_realistiche.render_controllers.json`, json(rinomina(JSON.stringify(rc))));

// Pulsanti sullo schermo (telefono): Mira, Spara, Ricarica. Tolti quelli del T-Rex in sella.
const hud = JSON.parse(rinomina(testo(`${DA_RP}ui/hud_screen.json`)));
hud.dm_tasti_gruppo.controls = hud.dm_tasti_gruppo.controls.filter((c) => !/sella/.test(Object.keys(c)[0]));
scrivi(`${RP}ui/hud_screen.json`, JSON.stringify(hud, null, 2) + "\n");

for (const p of ["scia", "foro_xy", "foro_xz", "foro_yz"]) scrivi(`${RP}particles/dm_${p}.particle.json`, json(rinomina(testo(`${DA_RP}particles/${p}.particle.json`))));
for (const t of ["foro", "fumo"]) scrivi(`${RP}textures/particle/dm_${t}.png`, leggi(`${DA_RP}textures/particle/dino_${t}.png`));

for (const t of ["fucile_dardi", "fucile_mirino", "pistola", "m16"]) scrivi(`${RP}textures/entity/dm_realistiche/${t}.png`, leggi(`${DA_RP}textures/entity/dino/${t}.png`));
for (const t of ["fucile_dardi", "pistola", "m16"]) scrivi(`${RP}textures/items/dm_realistiche/${t}.png`, leggi(`${DA_RP}textures/items/dino/${t}.png`));
const tasti = execFileSync("git", ["ls-tree", "--name-only", RAMO, `${DA_RP}textures/ui/dino/`]).toString().split("\n").filter((f) => /tasto_(mira|spara|ricarica)/.test(f));
for (const f of tasti) scrivi(`${RP}textures/ui/dm_realistiche/${f.split("/").pop()}`, leggi(f));

// ---------- behavior pack: gli oggetti (la logica è in realistiche.js) ----------
for (const [da, a] of ARMI) {
  const it = JSON.parse(rinomina(testo(`${DA_BP}items/${da}.json`)));
  const d = it["minecraft:item"];
  d.description.identifier = `coop:dm_${a}`;
  const base = a.replace("_mira", "");
  d.components["minecraft:icon"] = `coop_dm_${base}`;
  d.components["minecraft:display_name"] = { value: `item.coop:dm_${base}.name` };
  d.components["minecraft:tags"] = { tags: ["coop:dm_arma_fuoco", "coop:dm_realistica"] };
  it.format_version = "1.26.60";
  scrivi(`${BP}items/realistiche/dm_${a}.json`, JSON.stringify(it, null, 2) + "\n");
}
console.log(`Armi di Jowa copiate da ${RAMO}.`);
