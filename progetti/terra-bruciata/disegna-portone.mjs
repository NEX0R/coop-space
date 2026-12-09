// Terra Bruciata, regole 8-10: il portone del bunker (5 di larghezza, 6 di altezza, 30 blocchi).
// Scrive da codice (rilanciando esce uguale): le 30 parti della texture, il rullo, l'icona, il modello,
// il blocco con i suoi stati e l'oggetto. Uso: node progetti/terra-bruciata/disegna-portone.mjs
// (con SCALA=8 davanti scrive anche out/portone-anteprima.png, il portone intero ingrandito da guardare)
import { deflateSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const RP = "addon/resource_packs/terra_bruciata_rp";
const BP = "addon/behavior_packs/terra_bruciata_bp";
export const LARGO = 5, ALTO = 4, PORTA_COL = 2, PORTA_RIGHE = 2;

// --- PNG minimo (RGBA) ---
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
const pezzo = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(file, w, h, px) {
  const righe = [];
  for (let y = 0; y < h; y++) { const r = [0]; for (let x = 0; x < w; x++) r.push(...px(x, y)); righe.push(Buffer.from(r)); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzo("IHDR", ihdr), pezzo("IDAT", deflateSync(Buffer.concat(righe))), pezzo("IEND", Buffer.alloc(0))]));
}
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const json = (file, dati) => { mkdirSync(join(file, ".."), { recursive: true }); writeFileSync(file, JSON.stringify(dati, null, 2) + "\n"); };

// --- Il disegno intero: 80x96 pixel, y = 0 in alto. Serranda d'acciaio a lamelle orizzontali, ruggine,
// telaio scuro, strisce gialle e nere in basso, porticina al centro (colonna 2, righe 0-1) con spioncino.
const W = LARGO * 16, H = ALTO * 16;
const ACCIAIO = [104, 108, 106], ACCIAIO_CHIARO = [136, 140, 134], SCURO = [44, 44, 42], RUGGINE = [128, 70, 34], RUGGINE_CHIARA = [168, 98, 46];
const portaX0 = PORTA_COL * 16, portaY0 = H - PORTA_RIGHE * 16;
function disegno(x, y) {
  // Lamelle: ogni 4 pixel, la riga in alto chiara e quella in basso scura.
  const l = y % 4;
  let c = l === 0 ? ACCIAIO_CHIARO : l === 3 ? mix(ACCIAIO, SCURO, 0.45) : mix(ACCIAIO, ACCIAIO_CHIARO, hash(x >> 2, y, 1) * 0.3);
  // Ruggine: macchie che colano verso il basso, più fitte in basso.
  const r = hash(x >> 1, (y >> 3) + (x % 7), 2) + (y / H) * 0.35;
  if (r > 1.05) c = mix(RUGGINE, RUGGINE_CHIARA, hash(x, y, 3));
  else if (r > 0.97) c = mix(c, RUGGINE, 0.5);
  // Strisce di pericolo in fondo (ultimi 5 pixel), tranne la porticina.
  if (y >= H - 5 && !(x >= portaX0 && x < portaX0 + 16)) c = Math.floor((x + y) / 4) % 2 ? [208, 164, 36] : [34, 30, 26];
  // Porticina: telaio scuro, pannello più chiaro, spioncino a griglia, maniglia a destra.
  const px = x - portaX0, py = y - portaY0;
  if (px >= 0 && px < 16 && py >= 0) {
    c = mix([96, 100, 96], [118, 122, 116], hash(px >> 2, py >> 2, 4));
    if (hash(px, py >> 1, 5) > 0.93) c = mix(c, RUGGINE, 0.6);
    if (px >= 5 && px <= 10 && py >= 4 && py <= 8) c = (px + py) % 2 ? [24, 24, 22] : [70, 72, 70];
    if (px >= 12 && px <= 13 && py >= 17 && py <= 19) c = [180, 176, 160];
    if (py >= 24 && py <= 25 && px >= 2 && px <= 13) c = mix(c, SCURO, 0.4);
    if (px === 0 || px === 15 || py === 0) c = SCURO;
  }
  // Telaio intorno a tutto il portone.
  if (x < 2 || x >= W - 2 || y < 2) c = mix(SCURO, [64, 62, 58], hash(x, y, 6));
  // Bulloni sul telaio.
  if ((x === 0 || x === W - 1 || y === 0) && (x + y) % 8 === 4) c = [150, 146, 136];
  return [...c, 255];
}
const parte = (c, r) => `textures/blocks/portone/c${c}_r${r}`;
for (let c = 0; c < LARGO; c++)
  for (let r = 0; r < ALTO; r++) {
    const x0 = c * 16, y0 = H - (r + 1) * 16;
    png(join(RP, `${parte(c, r)}.png`), 16, 16, (x, y) => disegno(x0 + x, y0 + y));
  }
// Il rullo (la serranda arrotolata in alto quando è aperta): cassone scuro con righe.
png(join(RP, "textures/blocks/portone/rullo.png"), 16, 16, (x, y) => {
  let c = y % 3 === 0 ? SCURO : mix([78, 80, 78], [98, 100, 96], hash(x, y, 7));
  if (hash(x >> 1, y, 8) > 0.9) c = mix(c, RUGGINE, 0.6);
  return [...c, 255];
});
// Icona dell'oggetto: il portone in piccolo.
png(join(RP, "textures/items/portone.png"), 16, 16, (x, y) => {
  if (x < 2 || x > 13 || y < 1 || y > 15) return [0, 0, 0, 0];
  if (x === 2 || x === 13 || y === 1) return [...SCURO, 255];
  if (x >= 7 && x <= 8 && y >= 11) return [...(y === 11 ? SCURO : [112, 116, 110]), 255];
  if (y === 15) return [...(x % 2 ? [208, 164, 36] : [34, 30, 26]), 255];
  const c = y % 2 ? ACCIAIO_CHIARO : mix(ACCIAIO, SCURO, 0.4);
  return [...(hash(x, y, 9) > 0.85 ? RUGGINE : c), 255];
});
if (process.env.SCALA) {
  const k = Number(process.env.SCALA);
  mkdirSync("out", { recursive: true });
  png("out/portone-anteprima.png", W * k, H * k, (x, y) => disegno(Math.floor(x / k), Math.floor(y / k)));
}

// --- Modello: pannello sottile (4 pixel) al centro del blocco; rullo in alto (solo riga 5 aperta);
// porticina aperta, girata su un fianco. Il retro del pannello è specchiato, così da dietro si legge uguale.
const faccia = (u, v, w, h) => ({ uv: [u, v], uv_size: [w, h] });
const geo = {
  format_version: "1.12.0",
  "minecraft:geometry": [
    {
      description: { identifier: "geometry.coop.portone", texture_width: 16, texture_height: 16, visible_bounds_width: 2, visible_bounds_height: 2, visible_bounds_offset: [0, 0.5, 0] },
      bones: [
        {
          name: "pannello",
          pivot: [0, 0, 0],
          cubes: [{ origin: [-8, 0, -2], size: [16, 16, 4], uv: { north: faccia(0, 0, 16, 16), south: faccia(16, 0, -16, 16), east: faccia(0, 0, 4, 16), west: faccia(12, 0, 4, 16), up: faccia(0, 0, 16, 4), down: faccia(0, 12, 16, 4) } }],
        },
        {
          name: "rullo",
          pivot: [0, 0, 0],
          cubes: [{ origin: [-8, 10, -4], size: [16, 6, 8], uv: { north: { ...faccia(0, 0, 16, 6), material_instance: "rullo" }, south: { ...faccia(0, 0, 16, 6), material_instance: "rullo" }, east: { ...faccia(0, 0, 8, 6), material_instance: "rullo" }, west: { ...faccia(0, 0, 8, 6), material_instance: "rullo" }, up: { ...faccia(0, 0, 16, 8), material_instance: "rullo" }, down: { ...faccia(0, 8, 16, 8), material_instance: "rullo" } } }],
        },
        {
          name: "porta_aperta",
          pivot: [0, 0, 0],
          cubes: [{ origin: [-8, 0, -8], size: [2, 16, 16], uv: { east: faccia(0, 0, 16, 16), west: faccia(16, 0, -16, 16), north: faccia(0, 0, 2, 16), south: faccia(14, 0, 2, 16), up: faccia(0, 0, 2, 16), down: faccia(0, 0, 2, 16) } }],
        },
      ],
    },
  ],
};
json(join(RP, "models/blocks/portone.geo.json"), geo);

// --- Cataloghi del resource pack (si aggiungono solo le voci del portone).
const aggiorna = (file, base, cambia) => { const d = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : base; cambia(d); json(file, d); };
aggiorna(join(RP, "textures/terrain_texture.json"), { resource_pack_name: "terra_bruciata_rp", texture_name: "atlas.terrain", padding: 8, num_mip_levels: 4, texture_data: {} }, (d) => {
  for (const k of Object.keys(d.texture_data)) if (/^coop_portone_c\d+_r\d+$/.test(k)) delete d.texture_data[k]; // parti vecchie
  for (let c = 0; c < LARGO; c++) for (let r = 0; r < ALTO; r++) d.texture_data[`coop_portone_c${c}_r${r}`] = { textures: parte(c, r) };
  d.texture_data.coop_portone_rullo = { textures: "textures/blocks/portone/rullo" };
});
aggiorna(join(RP, "textures/item_texture.json"), { resource_pack_name: "terra_bruciata_rp", texture_name: "atlas.items", texture_data: {} }, (d) => {
  d.texture_data.coop_portone_bunker = { textures: "textures/items/portone" };
});
aggiorna(join(RP, "blocks.json"), { format_version: "1.21.40" }, (d) => {
  d["coop:portone"] = { sound: "metal" };
});

// --- Il blocco: stati colonna (0-4), riga (0-5), asse (0 = lungo x, 1 = lungo z), aperto (serranda),
// porta (porticina aperta). Lo mette e lo toglie solo lo script (menu "none", niente bottino).
const STATO = (s) => `q.block_state('coop:${s}')`;
const permutazioni = [];
for (let c = 0; c < LARGO; c++)
  for (let r = 0; r < ALTO; r++)
    permutazioni.push({
      condition: `${STATO("colonna")} == ${c} && ${STATO("riga")} == ${r}`,
      components: { "minecraft:material_instances": { "*": { texture: `coop_portone_c${c}_r${r}`, render_method: "alpha_test" }, rullo: { texture: "coop_portone_rullo", render_method: "alpha_test" } } },
    });
permutazioni.push(
  { condition: `${STATO("asse")} == 1`, components: { "minecraft:transformation": { rotation: [0, 90, 0] } } },
  // Porticina aperta (serranda chiusa): si passa, si tocca la porticina girata per richiuderla.
  { condition: `${STATO("porta")} && !${STATO("aperto")}`, components: { "minecraft:collision_box": false, "minecraft:selection_box": { origin: [-8, 0, -8], size: [2, 16, 16] } } },
  // Serranda aperta: si passa ovunque; si tocca solo il rullo in alto per richiuderla.
  { condition: `${STATO("aperto")}`, components: { "minecraft:collision_box": false, "minecraft:selection_box": false } },
  { condition: `${STATO("aperto")} && ${STATO("riga")} == ${ALTO - 1}`, components: { "minecraft:selection_box": { origin: [-8, 10, -4], size: [16, 6, 8] } } },
);
json(join(BP, "blocks/portone.json"), {
  format_version: "1.26.60",
  "minecraft:block": {
    description: {
      identifier: "coop:portone",
      menu_category: { category: "none" },
      states: { "coop:colonna": [0, 1, 2, 3, 4], "coop:riga": [...Array(ALTO).keys()], "coop:asse": [0, 1], "coop:aperto": [false, true], "coop:porta": [false, true] },
    },
    components: {
      "minecraft:geometry": {
        identifier: "geometry.coop.portone",
        bone_visibility: {
          pannello: `!${STATO("aperto")} && !${STATO("porta")}`,
          rullo: `${STATO("aperto")} && ${STATO("riga")} == ${ALTO - 1}`,
          porta_aperta: `!${STATO("aperto")} && ${STATO("porta")}`,
        },
      },
      "minecraft:material_instances": { "*": { texture: "coop_portone_c0_r0", render_method: "alpha_test" }, rullo: { texture: "coop_portone_rullo", render_method: "alpha_test" } },
      // Con il formato 1.26.60 la collisione è un ELENCO di riquadri origin/size (un riquadro solo, o min/max, fa scartare il blocco).
      "minecraft:collision_box": [{ origin: [-8, 0, -2], size: [16, 16, 4] }],
      "minecraft:selection_box": { origin: [-8, 0, -2], size: [16, 16, 4] },
      "minecraft:light_dampening": 0,
      "minecraft:destructible_by_mining": { seconds_to_destroy: 6 },
      "minecraft:destructible_by_explosion": { explosion_resistance: 30 },
      "minecraft:loot": "loot_tables/vuoto.json",
      "minecraft:map_color": "#686C6A",
      "minecraft:tags": ["coop:da_piccone", "minecraft:is_pickaxe_item_destructible"],
      "coop:portone": {},
    },
    permutations: permutazioni,
  },
});
json(join(BP, "loot_tables/vuoto.json"), { pools: [] });

// --- L'oggetto che piazza il portone intero.
json(join(BP, "items/portone_bunker.json"), {
  format_version: "1.26.60",
  "minecraft:item": {
    description: { identifier: "coop:portone_bunker", menu_category: { category: "construction" } },
    components: {
      "minecraft:display_name": { value: "item.coop:portone_bunker.name" },
      "minecraft:icon": "coop_portone_bunker",
      "minecraft:max_stack_size": 1,
      "coop:portone_bunker": {},
    },
  },
});
console.log(`Portone: ${LARGO * ALTO} parti, rullo, icona, modello, blocco (${permutazioni.length} permutazioni), oggetto.`);
