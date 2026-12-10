// Oggetti di Terra Bruciata (regole 15-17, 23): icone 16x16 disegnate da codice, file degli oggetti,
// armature con le texture da indossare (64x32) e gli attachable. Rilanciabile.
// Uso: node progetti/terra-bruciata/disegna-oggetti.mjs   (SCALA=8: solo anteprime ingrandite in out/anteprima-tb)
import { join } from "node:path";
import { png, hash, mix, json, aggiorna } from "./png.mjs";

const ANTEPRIMA = Number(process.env.SCALA || 1) > 1;
const BP = "addon/behavior_packs/terra_bruciata_bp";
const RP = ANTEPRIMA ? "out/anteprima-tb" : "addon/resource_packs/terra_bruciata_rp";

// Tela 16x16: si disegna con poche forme, poi si salva.
function tela() {
  const px = Array.from({ length: 16 }, () => Array(16).fill(null));
  const t = {
    px,
    punto(x, y, c) { if (x >= 0 && y >= 0 && x < 16 && y < 16) px[y][x] = typeof c === "function" ? c(x, y) : c; return t; },
    rett(x1, y1, x2, y2, c) { for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) t.punto(x, y, c); return t; },
    linea(x1, y1, x2, y2, c, spessore = 1) {
      const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
      for (let i = 0; i <= n; i++) { const x = Math.round(x1 + ((x2 - x1) * i) / n), y = Math.round(y1 + ((y2 - y1) * i) / n); t.rett(x, y, x + spessore - 1, y + spessore - 1, c); }
      return t;
    },
    cerchio(cx, cy, r, c) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) t.punto(x, y, c); return t; },
    // Bordo scuro intorno a tutto quello che è disegnato (come le icone di Minecraft).
    bordo() {
      const copia = px.map((r) => r.slice());
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        if (copia[y][x]) continue;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => copia[y + dy]?.[x + dx])) px[y][x] = [30, 26, 22];
      }
      return t;
    },
    salva(file) { png(file, 16, 16, (x, y) => px[y][x] ?? [0, 0, 0, 0]); },
  };
  return t;
}
const rumore = (a, b, s) => (x, y) => mix(a, b, hash(x, y, s));
const FERRO = rumore([96, 100, 100], [140, 144, 142], 1);
const SCURO = rumore([52, 54, 56], [76, 78, 80], 2);
const RUGG = rumore([128, 64, 32], [166, 92, 46], 3);
const ruggineFerro = (x, y) => (hash(x, y, 4) > 0.6 ? RUGG(x, y) : FERRO(x, y));
const OTTONE = rumore([196, 150, 60], [226, 186, 90], 5);

const ICONE = {
  tubo_ferro: (t) => t.linea(3, 13, 12, 4, ruggineFerro, 2).rett(11, 2, 13, 4, SCURO).bordo(),
  tubo_chiodato: (t) => { t.linea(3, 13, 12, 4, ruggineFerro, 2); for (const [x, y] of [[9, 4], [12, 7], [7, 6], [10, 9]]) t.punto(x, y, [200, 204, 200]); return t.rett(11, 2, 13, 4, SCURO).bordo(); },
  pistola_arrugginita: (t) => t.rett(2, 5, 13, 7, ruggineFerro).rett(9, 7, 12, 13, rumore([90, 60, 40], [116, 80, 52], 6)).rett(7, 8, 8, 9, SCURO).bordo(),
  pistola_revisionata: (t) => t.rett(2, 5, 13, 7, SCURO).rett(3, 5, 12, 5, FERRO).rett(9, 7, 12, 13, rumore([40, 40, 44], [60, 60, 64], 7)).rett(7, 8, 8, 9, FERRO).bordo(),
  proiettili: (t) => { for (const x of [3, 7, 11]) t.rett(x, 6, x + 1, 13, OTTONE).rett(x, 4, x + 1, 5, [180, 100, 60]); return t.bordo(); },
  crediti_aurora: (t) => t.cerchio(7.5, 7.5, 6, rumore([70, 150, 160], [110, 190, 200], 8)).cerchio(7.5, 7.5, 4, rumore([120, 70, 170], [150, 100, 200], 9)).linea(6, 10, 7, 5, [240, 230, 160]).linea(8, 5, 9, 10, [240, 230, 160]).rett(6, 8, 9, 8, [240, 230, 160]).bordo(),
  rottami: (t) => t.rett(2, 10, 7, 13, RUGG).rett(6, 8, 12, 12, FERRO).linea(9, 4, 13, 9, ruggineFerro, 2).rett(3, 7, 5, 9, SCURO).bordo(),
  pezzi_ricambio: (t) => { t.cerchio(7.5, 7.5, 6, FERRO); for (let a = 0; a < 8; a++) t.punto(Math.round(7.5 + 7 * Math.cos((a * Math.PI) / 4)), Math.round(7.5 + 7 * Math.sin((a * Math.PI) / 4)), FERRO); return t.cerchio(7.5, 7.5, 2, null).bordo(); },
  tanica_benzina: (t) => t.rett(3, 4, 12, 14, rumore([170, 30, 26], [200, 50, 40], 10)).rett(5, 2, 9, 3, SCURO).rett(11, 2, 12, 4, SCURO).linea(4, 5, 11, 13, [130, 20, 20]).bordo(),
  bende: (t) => t.cerchio(7.5, 8.5, 5, rumore([226, 222, 212], [246, 244, 236], 11)).cerchio(7.5, 8.5, 1.5, [190, 186, 176]).rett(11, 9, 14, 11, [236, 232, 222]).rett(6, 4, 9, 5, [200, 30, 34]).bordo(),
  cibo_scatola: (t) => t.rett(4, 3, 11, 13, FERRO).rett(4, 6, 11, 10, rumore([60, 110, 60], [80, 140, 80], 12)).rett(6, 7, 9, 9, [230, 200, 120]).rett(4, 3, 11, 3, [180, 184, 184]).bordo(),
  // Regola 39: il barile di petrolio portato in mano (fusto rosso con l'etichetta gialla).
  barile_in_mano: (t) => t.rett(4, 2, 11, 14, rumore([118, 34, 28], [150, 50, 38], 15)).rett(4, 5, 11, 5, [64, 26, 20]).rett(4, 11, 11, 11, [64, 26, 20]).rett(6, 7, 9, 9, [222, 184, 48]).rett(5, 2, 10, 2, [84, 34, 26]).punto(6, 2, [28, 26, 24]).bordo(),
  // Regola 41: i progetti, fogli azzurri con il disegno bianco (paraurti a griglia, ruota con gli spuntoni).
  progetto_paraurti: (t) => { t.rett(2, 2, 13, 13, rumore([40, 80, 150], [56, 100, 170], 16)); t.rett(3, 6, 12, 6, [230, 236, 240]).rett(3, 10, 12, 10, [230, 236, 240]); for (const x of [3, 6, 9, 12]) t.rett(x, 6, x, 10, [230, 236, 240]); for (const x of [4, 8, 11]) t.punto(x, 4, [230, 236, 240]).punto(x, 5, [230, 236, 240]); return t.rett(2, 2, 13, 2, [190, 210, 230]).bordo(); },
  progetto_spuntoni: (t) => { t.rett(2, 2, 13, 13, rumore([40, 80, 150], [56, 100, 170], 17)); for (let a = 0; a < 8; a++) t.punto(Math.round(7.5 + 5 * Math.cos((a * Math.PI) / 4)), Math.round(7.5 + 5 * Math.sin((a * Math.PI) / 4)), [230, 236, 240]); return t.cerchio(7.5, 7.5, 3.2, [230, 236, 240]).cerchio(7.5, 7.5, 1.6, rumore([40, 80, 150], [56, 100, 170], 18)).rett(2, 2, 13, 2, [190, 210, 230]).bordo(); },
  // Regola 45: armi dei livelli 3-6.
  mazza: (t) => t.linea(3, 13, 10, 6, rumore([110, 76, 46], [140, 100, 62], 30), 2).rett(8, 2, 13, 6, SCURO).rett(9, 3, 12, 5, FERRO).bordo(),
  machete: (t) => t.linea(2, 14, 4, 12, rumore([30, 30, 30], [50, 48, 46], 31), 2).linea(5, 11, 13, 3, rumore([170, 174, 170], [206, 208, 204], 32), 2).linea(6, 11, 13, 4, [220, 222, 218]).bordo(),
  ascia_pompiere: (t) => t.linea(3, 14, 11, 4, rumore([110, 76, 46], [140, 100, 62], 33), 2).rett(9, 2, 14, 6, rumore([170, 30, 26], [200, 50, 40], 34)).rett(13, 2, 14, 6, [200, 204, 200]).bordo(),
  lama_dentata: (t) => { t.linea(2, 14, 4, 12, SCURO, 2).linea(5, 11, 13, 3, rumore([80, 84, 88], [116, 120, 124], 35), 2); for (let k = 0; k < 4; k++) t.punto(7 + 2 * k, 11 - 2 * k, [200, 204, 200]); return t.bordo(); },
  revolver: (t) => t.rett(2, 5, 12, 6, SCURO).cerchio(9, 7.5, 2, FERRO).rett(9, 8, 12, 13, rumore([90, 60, 40], [116, 80, 52], 36)).rett(7, 8, 8, 9, SCURO).bordo(),
  carabina: (t) => t.rett(1, 6, 14, 7, SCURO).rett(9, 7, 14, 9, rumore([110, 76, 46], [140, 100, 62], 37)).rett(7, 8, 8, 10, SCURO).bordo(),
  fucile_caccia: (t) => t.rett(0, 7, 15, 8, SCURO).rett(10, 8, 15, 10, rumore([96, 60, 34], [126, 84, 48], 38)).rett(5, 5, 9, 6, [30, 30, 34]).rett(7, 9, 8, 11, SCURO).bordo(),
  fucile_aurora: (t) => t.rett(0, 6, 15, 8, rumore([70, 150, 160], [110, 190, 200], 39)).rett(2, 7, 13, 7, rumore([120, 70, 170], [150, 100, 200], 40)).rett(10, 8, 14, 10, SCURO).rett(6, 4, 9, 5, [240, 230, 160]).bordo(),
  pick_up: (t) => t.rett(1, 7, 14, 11, rumore([130, 90, 50], [160, 110, 66], 13)).rett(4, 4, 9, 7, rumore([120, 80, 46], [150, 100, 60], 14)).rett(5, 5, 8, 6, [150, 190, 200]).cerchio(4, 12, 2, [30, 30, 30]).cerchio(11.5, 12, 2, [30, 30, 30]).bordo(),
};
// Armature: due materiali, quattro pezzi. Le icone hanno la forma dei pezzi di Minecraft.
const ARMATURE = {
  fortuna: { colore: (x, y) => [rumore([110, 76, 46], [140, 100, 62], 20), RUGG, rumore([90, 96, 70], [120, 126, 92], 21), FERRO][Math.floor(hash(x >> 2, y >> 2, 22) * 4)](x, y), nome: "Armatura di fortuna", en: "Scrap Armor", protezione: [1, 3, 2, 1], durata: [80, 110, 100, 70] },
  rinforzata: { colore: (x, y) => ((x + y) % 5 === 0 && hash(x, y, 23) > 0.5 ? [210, 210, 200] : hash(x >> 2, y >> 2, 24) > 0.8 ? RUGG(x, y) : rumore([96, 100, 102], [128, 132, 134], 25)(x, y)), nome: "Armatura rinforzata", en: "Reinforced Armor", protezione: [2, 5, 4, 1], durata: [165, 240, 225, 195] },
  // Regola 45: livelli 3-6 (protezione da quasi maglia a quasi diamante, durata che cresce).
  lamiera: { colore: (x, y) => (x % 8 === 3 && y % 6 === 2 ? [70, 72, 74] : hash(x >> 2, y >> 2, 26) > 0.85 ? RUGG(x, y) : rumore([150, 156, 160], [176, 182, 186], 27)(x, y)), nome: "Armatura di lamiera", en: "Sheet Metal Armor", protezione: [2, 5, 5, 2], durata: [200, 290, 270, 235] },
  antisommossa: { colore: (x, y) => (y % 8 === 0 ? [90, 96, 110] : rumore([36, 40, 52], [54, 60, 74], 28)(x, y)), nome: "Armatura antisommossa", en: "Riot Armor", protezione: [2, 6, 5, 2], durata: [240, 350, 330, 280] },
  militare: { colore: (x, y) => [rumore([80, 92, 52], [104, 112, 66], 29), rumore([60, 56, 40], [78, 72, 52], 30), rumore([120, 112, 80], [140, 130, 94], 31)][Math.floor(hash(x >> 2, y >> 2, 32) * 3)](x, y), nome: "Armatura militare", en: "Military Armor", protezione: [3, 7, 6, 2], durata: [300, 430, 400, 350] },
  aurora: { colore: (x, y) => ((x + 2 * y) % 9 === 0 ? [240, 230, 160] : hash(x >> 2, y >> 2, 33) > 0.7 ? rumore([120, 70, 170], [150, 100, 200], 34)(x, y) : rumore([70, 150, 160], [110, 190, 200], 35)(x, y)), nome: "Armatura Aurora", en: "Aurora Armor", protezione: [3, 8, 6, 3], durata: [380, 540, 500, 440] },
};
const PEZZI = [
  { id: "elmo", it: "Elmo", en: "Helmet", slot: "slot.armor.head", geo: "helmet", vis: "helmet", strato: 1, icona: (t, c) => t.rett(3, 3, 12, 6, c).rett(3, 7, 4, 10, c).rett(11, 7, 12, 10, c) },
  { id: "corpetto", it: "Corpetto", en: "Chestplate", slot: "slot.armor.chest", geo: "chestplate", vis: "chest", strato: 1, icona: (t, c) => t.rett(2, 2, 5, 5, c).rett(10, 2, 13, 5, c).rett(4, 4, 11, 14, c).rett(6, 2, 9, 3, null) },
  { id: "gambali", it: "Gambali", en: "Leggings", slot: "slot.armor.legs", geo: "leggings", vis: "leg", strato: 2, icona: (t, c) => t.rett(3, 2, 12, 5, c).rett(3, 6, 6, 14, c).rett(9, 6, 12, 14, c) },
  { id: "stivali", it: "Stivali", en: "Boots", slot: "slot.armor.feet", geo: "boots", vis: "boot", strato: 1, icona: (t, c) => t.rett(2, 6, 5, 12, c).rett(10, 6, 13, 12, c).rett(1, 11, 5, 13, c).rett(10, 11, 14, 13, c) },
];

// --- Icone
const icone = {};
for (const [id, disegna] of Object.entries(ICONE)) { disegna(tela()).salva(join(RP, `textures/items/${id}.png`)); icone[`coop_${id}`] = `textures/items/${id}`; }
for (const [mat, a] of Object.entries(ARMATURE)) {
  for (const p of PEZZI) { p.icona(tela(), a.colore).bordo().salva(join(RP, `textures/items/${mat}_${p.id}.png`)); icone[`coop_${mat}_${p.id}`] = `textures/items/${mat}_${p.id}`; }
  // Texture da indossare: tutta la tela 64x32 con il materiale (le zone vuote non si vedono).
  for (const s of [1, 2]) png(join(RP, `textures/models/armor/${mat}_${s}.png`), 64, 32, (x, y) => [...a.colore(x + s * 64, y), 255]);
}
if (ANTEPRIMA) { console.log("Anteprime in out/anteprima-tb."); process.exit(0); }
aggiorna(join(RP, "textures/item_texture.json"), { resource_pack_name: "terra_bruciata_rp", texture_name: "atlas.items", texture_data: {} }, (d) => {
  for (const [k, v] of Object.entries(icone)) d.texture_data[k] = { textures: v };
});

// --- File degli oggetti
const oggetto = (id, categoria, componenti) => json(join(BP, `items/${id}.json`), {
  // Con un componente nostro ("coop:...") serve il formato 1.26.60, se no lo script non lo aggancia.
  format_version: Object.keys(componenti).some((k) => k.startsWith("coop:")) ? "1.26.60" : "1.21.60",
  "minecraft:item": {
    description: { identifier: `coop:${id}`, menu_category: { category: categoria } },
    components: { "minecraft:icon": `coop_${id}`, "minecraft:display_name": { value: `item.coop:${id}.name` }, ...componenti },
  },
});
const arma = (id, danno, durata, extra = {}) => oggetto(id, "equipment", {
  "minecraft:max_stack_size": { value: 1 }, "minecraft:hand_equipped": { value: true }, "minecraft:damage": { value: danno },
  "minecraft:durability": { max_durability: durata }, "minecraft:enchantable": { slot: "sword", value: 8 }, "minecraft:tags": { tags: ["minecraft:is_sword", "coop:arma_tb"] }, ...extra,
});
arma("tubo_ferro", 5, 180);
arma("tubo_chiodato", 7, 300);
// Regola 45: livelli 3-6 (danno come DANNO_MISCHIA in gradi.js; la durata cresce con il livello).
arma("mazza", 8, 420);
arma("machete", 9, 560);
arma("ascia_pompiere", 10, 720);
arma("lama_dentata", 12, 900);
// Le pistole sparano da script (raggio dritto): un uso breve, poi lo script fa il resto.
const pistola = { "minecraft:use_modifiers": { use_duration: 0.25, movement_modifier: 1 }, "minecraft:damage": { value: 2 }, "minecraft:tags": { tags: ["coop:pistola_tb"] }, "coop:pistola": {} };
arma("pistola_arrugginita", 2, 150, pistola);
arma("pistola_revisionata", 2, 300, pistola);
for (const [id, durata] of [["revolver", 450], ["carabina", 600], ["fucile_caccia", 800], ["fucile_aurora", 1000]]) arma(id, 2, durata, pistola);
for (const id of ["proiettili", "crediti_aurora", "rottami", "pezzi_ricambio"]) oggetto(id, "items", { "minecraft:max_stack_size": { value: 64 } });
oggetto("tanica_benzina", "items", { "minecraft:max_stack_size": { value: 4 } });
oggetto("bende", "items", { "minecraft:max_stack_size": { value: 16 }, "minecraft:use_modifiers": { use_duration: 1, movement_modifier: 0.5 }, "coop:bende": {} });
oggetto("cibo_scatola", "items", { "minecraft:max_stack_size": { value: 16 }, "minecraft:use_modifiers": { use_duration: 1.6, movement_modifier: 0.35 }, "minecraft:use_animation": { value: "eat" }, "minecraft:food": { nutrition: 6, saturation_modifier: 0.8, can_always_eat: false } });
// Regola 39: il barile in mano (uno alla volta, lo script lo blocca nello slot) e i progetti della regola 41.
oggetto("barile_in_mano", "items", { "minecraft:max_stack_size": { value: 1 } });
for (const id of ["progetto_paraurti", "progetto_spuntoni"]) oggetto(id, "items", { "minecraft:max_stack_size": { value: 1 } });
for (const [mat, a] of Object.entries(ARMATURE))
  PEZZI.forEach((p, i) => {
    oggetto(`${mat}_${p.id}`, "equipment", {
      "minecraft:max_stack_size": { value: 1 },
      "minecraft:wearable": { slot: p.slot, protection: a.protezione[i] },
      "minecraft:durability": { max_durability: a.durata[i] },
      "minecraft:enchantable": { slot: `armor_${["head", "torso", "legs", "feet"][i]}`, value: 9 },
      "minecraft:tags": { tags: [`coop:armatura_${mat}`] },
    });
    json(join(RP, `attachables/${mat}_${p.id}.json`), {
      format_version: "1.10.0",
      "minecraft:attachable": {
        description: {
          identifier: `coop:${mat}_${p.id}`,
          materials: { default: "armor", enchanted: "armor_enchanted" },
          textures: { default: `textures/models/armor/${mat}_${p.strato}`, enchanted: "textures/misc/enchanted_actor_glint" },
          geometry: { default: `geometry.humanoid.armor.${p.geo}` },
          scripts: { parent_setup: `variable.${p.vis}_layer_visible = 0.0;` },
          render_controllers: ["controller.render.armor"],
        },
      },
    });
  });

// --- Nomi (si riscrive solo il blocco degli oggetti, il resto dei .lang resta)
const NOMI = {
  tubo_ferro: ["Tubo di ferro", "Iron Pipe"], tubo_chiodato: ["Tubo chiodato", "Spiked Pipe"],
  pistola_arrugginita: ["Pistola arrugginita", "Rusty Pistol"], pistola_revisionata: ["Pistola revisionata", "Overhauled Pistol"],
  proiettili: ["Proiettili", "Bullets"], crediti_aurora: ["Crediti Aurora", "Aurora Credits"], rottami: ["Rottami", "Scrap"],
  pezzi_ricambio: ["Pezzi di ricambio", "Spare Parts"], tanica_benzina: ["Tanica di benzina", "Fuel Can"], bende: ["Bende", "Bandages"],
  cibo_scatola: ["Cibo in scatola", "Canned Food"], barile_in_mano: ["Barile di petrolio", "Oil Barrel"],
  progetto_paraurti: ["Progetto: paraurti", "Bumper Blueprint"], progetto_spuntoni: ["Progetto: spuntoni", "Wheel Spikes Blueprint"],
  mazza: ["Mazza da cantiere", "Sledgehammer"], machete: ["Machete", "Machete"], ascia_pompiere: ["Ascia da pompiere", "Fire Axe"], lama_dentata: ["Lama dentata", "Serrated Blade"],
  revolver: ["Revolver", "Revolver"], carabina: ["Carabina", "Carbine"], fucile_caccia: ["Fucile da caccia", "Hunting Rifle"], fucile_aurora: ["Fucile Aurora", "Aurora Rifle"],
};
for (const [mat, a] of Object.entries(ARMATURE)) for (const p of PEZZI) NOMI[`${mat}_${p.id}`] = [`${p.it} (${a.nome.toLowerCase()})`, `${a.en} ${p.en}`];
export { NOMI };
import { readFileSync, writeFileSync } from "node:fs";
for (const [file, i] of [["it_IT", 0], ["en_US", 1]]) {
  const f = join(RP, `texts/${file}.lang`);
  const righe = readFileSync(f, "utf8").split(/\r?\n/).filter((r) => r && !Object.keys(NOMI).some((k) => r.startsWith(`item.coop:${k}.name=`)));
  for (const [k, v] of Object.entries(NOMI)) righe.push(`item.coop:${k}.name=${v[i]}`);
  writeFileSync(f, righe.join("\n") + "\n");
}
console.log(`Oggetti: ${Object.keys(NOMI).length}, icone ${Object.keys(icone).length}.`);
