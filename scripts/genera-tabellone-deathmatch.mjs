// Crea il tabellone 3D della hub del Deathmatch (al posto dei cartelli, che non si leggevano):
// modello, texture, entità (comportamento e grafica) del pannello e delle righe di testo disegnate sullo schermo.
// Le scritte sono FERME sullo schermo (non girano verso chi guarda): ogni riga è un'entità coop:dm_riga con 24
// caselle; ogni casella mostra una lettera di un carattere a pixel disegnato qui sotto (stampatello 5x7), scelta da
// una proprietà dell'entità (coop:c0 ... coop:c23) che lo script imposta. Colore e grandezza della riga: coop:colore, coop:grande.
// Uso: node scripts/genera-tabellone-deathmatch.mjs   (i file creati vanno nel repository: non serve rilanciarlo)
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const bp = join(root, "addon/behavior_packs/deathmatch_bp");
const rp = join(root, "addon/resource_packs/deathmatch_rp");
const scrivi = (file, dati) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof dati === "string" || Buffer.isBuffer(dati) ? dati : JSON.stringify(dati, null, 2) + "\n");
  console.log(`Creato ${file.slice(root.length)}`);
};

// ---------- texture 32x32: zone di colore pieno, ognuna 8x8 ----------
function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pezzoPng(tipo, dati) {
  const nome = Buffer.from(tipo, "ascii"), l = Buffer.alloc(4), c = Buffer.alloc(4);
  l.writeUInt32BE(dati.length);
  c.writeUInt32BE(crc32(Buffer.concat([nome, dati])));
  return Buffer.concat([l, nome, dati, c]);
}
function png(lato, colore, alto = lato) {
  const righe = [];
  for (let y = 0; y < alto; y++) {
    righe.push(0);
    for (let x = 0; x < lato; x++) righe.push(...colore(x, y));
  }
  const h = Buffer.alloc(13);
  h.writeUInt32BE(lato, 0);
  h.writeUInt32BE(alto, 4);
  h[8] = 8;
  h[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzoPng("IHDR", h), pezzoPng("IDAT", deflateSync(Buffer.from(righe))), pezzoPng("IEND", Buffer.alloc(0))]);
}
// Zone (colonna, riga) di 8x8: telaio, schermo, striscia arancione, gambe, luce.
const ZONE = { telaio: [0, 0], schermo: [1, 0], striscia: [2, 0], gamba: [3, 0], luce: [0, 1], bordo: [1, 1] };
const texture = png(32, (x, y) => {
  const zx = Math.floor(x / 8), zy = Math.floor(y / 8), px = x % 8, py = y % 8;
  const zona = Object.entries(ZONE).find(([, [c, r]]) => c === zx && r === zy)?.[0];
  if (zona === "telaio") return (px + py) % 7 === 0 ? [74, 80, 86, 255] : [58, 63, 69, 255]; // metallo scuro graffiato
  if (zona === "schermo") return py % 2 ? [14, 22, 30, 255] : [18, 28, 38, 255]; // schermo spento con righe
  if (zona === "striscia") return (px + py) % 4 < 2 ? [226, 132, 34, 255] : [30, 30, 30, 255]; // strisce di pericolo
  if (zona === "gamba") return [40, 43, 47, 255];
  if (zona === "luce") return [255, 214, 120, 255];
  if (zona === "bordo") return [96, 104, 112, 255];
  return [0, 0, 0, 0];
});

// ---------- modello: pannello 3x2,5 blocchi su due gambe, schermo sui due lati ----------
const faccia = (zona, lato = 8) => ({ uv: [ZONE[zona][0] * 8, ZONE[zona][1] * 8], uv_size: [lato, lato] });
const cubo = (origin, size, zone) => ({
  origin,
  size,
  uv: Object.fromEntries(["north", "south", "east", "west", "up", "down"].map((f) => [f, faccia(typeof zone === "string" ? zone : (zone[f] ?? zone.altro))])),
});
const geo = {
  format_version: "1.16.0",
  "minecraft:geometry": [
    {
      description: { identifier: "geometry.coop.dm_tabellone", texture_width: 32, texture_height: 32, visible_bounds_width: 5, visible_bounds_height: 5, visible_bounds_offset: [0, 2, 0] },
      bones: [
        {
          name: "tabellone",
          pivot: [0, 0, 0],
          cubes: [
            cubo([-21, 0, -1], [2, 18, 2], "gamba"),
            cubo([19, 0, -1], [2, 18, 2], "gamba"),
            cubo([-24, 16, -2], [48, 40, 4], "telaio"),
            cubo([-22, 18, -2.5], [44, 36, 5], { north: "schermo", south: "schermo", altro: "bordo" }),
            cubo([-24, 56, -1.5], [48, 2, 3], "striscia"),
            cubo([-24, 14, -1.5], [48, 2, 3], "striscia"),
            cubo([-20, 58, -1], [3, 2, 2], "luce"),
            cubo([17, 58, -1], [3, 2, 2], "luce"),
          ],
        },
      ],
    },
  ],
};
// ---------- carattere a pixel: stampatello 5x7, caselle 6x8 (una colonna e una riga vuote fanno da spazio) ----------
// L'ordine (quello di Object.keys: prima le cifre) è quello usato dallo script (scripts/carattere.js: CARATTERI): la lettera n sta nella colonna n%8, riga n/8.
const LETTERE = {
  " ": [],
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  0: [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  1: ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  2: [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  3: ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
  4: ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  5: ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  6: ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
  7: ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  8: [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  9: [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", "..#..", ".#..."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  _: [".....", ".....", ".....", ".....", ".....", ".....", "#####"],
  "#": [".#.#.", ".#.#.", "#####", ".#.#.", "#####", ".#.#.", ".#.#."],
  "%": ["##..#", "##..#", "...#.", "..#..", ".#...", "#..##", "#..##"],
  "=": [".....", ".....", "#####", ".....", "#####", ".....", "....."],
  ">": [".#...", "..#..", "...#.", "....#", "...#.", "..#..", ".#..."],
  "<": ["...#.", "..#..", ".#...", "#....", ".#...", "..#..", "...#."],
  "*": [".....", "..#..", "#.#.#", ".###.", "#.#.#", "..#..", "....."],
  "·": [".....", ".....", ".....", ".##..", ".##..", ".....", "....."],
};
export const CARATTERI = Object.keys(LETTERE).join("");
const GLIFI = Object.values(LETTERE);
const font = png(48, (x, y) => {
  const n = Math.floor(y / 8) * 8 + Math.floor(x / 6);
  const riga = GLIFI[n]?.[y % 8];
  return riga?.[x % 6] === "#" ? [255, 255, 255, 255] : [0, 0, 0, 0];
}, 64);

// ---------- riga di testo: 24 caselle 1,8 x 2,4 pixel (grande: 16 caselle 2,7 x 3,6), davanti e dietro lo schermo ----------
export const CASELLE = 24;
const geoRiga = (nome, larga, alta) => ({
  identifier: `geometry.coop.dm_riga${nome}`,
  bones: Array.from({ length: CASELLE }, (_, i) => {
    const x = -21.6 + i * larga;
    return {
      name: `c${i}`,
      pivot: [x, 0, 0],
      cubes: [
        // Chi guarda la faccia sud (da +z) ha +x a sinistra: lì la casella 0 sta a x più alto, così si legge da sinistra.
        { origin: [-x - larga, 0, 2.7], size: [larga, alta, 0], uv: { south: { uv: [0, 0], uv_size: [6, 8] } } },
        { origin: [x, 0, -2.7], size: [larga, alta, 0], uv: { north: { uv: [0, 0], uv_size: [6, 8] } } },
      ],
    };
  }),
});
const geoRighe = {
  format_version: "1.16.0",
  "minecraft:geometry": [
    ["", 1.8, 2.4],
    ["_grande", 2.7, 3.6],
  ].map(([nome, larga, alta]) => {
    const g = geoRiga(nome, larga, alta);
    return { description: { identifier: g.identifier, texture_width: 48, texture_height: 64, visible_bounds_width: 4, visible_bounds_height: 1.5, visible_bounds_offset: [0, 0.2, 0] }, bones: g.bones };
  }),
};
// Colori (coop:colore): 0 bianco, 1 giallo, 2 azzurro, 3 rosso, 4 blu, 5 verde, 6 grigio, 7 oro.
export const COLORI = [[1, 1, 1], [1, 1, 0.33], [0.33, 1, 1], [1, 0.33, 0.33], [0.4, 0.55, 1], [0.33, 1, 0.33], [0.6, 0.6, 0.6], [1, 0.67, 0]];
const coloreMolang = (k) => COLORI.reduceRight((resto, c, n) => (n === 0 ? `${resto}` : `(q.property('coop:colore') == ${n}) ? ${c[k]} : (${resto})`), String(COLORI[0][k]));
const controlliRighe = Object.fromEntries(
  Array.from({ length: CASELLE }, (_, i) => [
    `controller.render.coop.dm_riga_${i}`,
    {
      arrays: { geometries: { "Array.forme": ["Geometry.default", "Geometry.grande"] } },
      geometry: "Array.forme[q.property('coop:grande') ? 1 : 0]",
      materials: [{ "*": "Material.default" }],
      textures: ["Texture.default"],
      // Il titolo grande ha solo 16 caselle (24 da 2,7 pixel uscirebbero dal pannello): le ultime 8 si nascondono.
      part_visibility: [{ "*": false }, { [`c${i}`]: i < 16 ? true : "!q.property('coop:grande')" }],
      uv_anim: { offset: [`math.mod(q.property('coop:c${i}'), 8) / 8`, `math.floor(q.property('coop:c${i}') / 8) / 8`], scale: [1, 1] },
      overlay_color: { r: coloreMolang(0), g: coloreMolang(1), b: coloreMolang(2), a: 1 },
    },
  ]),
);
const proprietaRiga = {
  ...Object.fromEntries(Array.from({ length: CASELLE }, (_, i) => [`coop:c${i}`, { type: "int", range: [0, 63], default: CARATTERI.indexOf(" "), client_sync: true }])),
  "coop:colore": { type: "int", range: [0, 7], default: 0, client_sync: true },
  "coop:grande": { type: "bool", default: false, client_sync: true },
};

const entitaBp = (id, famiglia, nome, properties) => ({
  format_version: "1.21.0",
  "minecraft:entity": {
    description: { identifier: `coop:${id}`, is_spawnable: false, is_summonable: true, ...(properties ? { properties } : {}) },
    components: {
      "minecraft:collision_box": { width: 0.1, height: 0.1 },
      "minecraft:physics": { has_gravity: false, has_collision: false },
      "minecraft:pushable": { is_pushable: false, is_pushable_by_piston: false },
      "minecraft:damage_sensor": { triggers: { deals_damage: "no" } },
      "minecraft:knockback_resistance": { value: 1 },
      "minecraft:fire_immune": {},
      "minecraft:persistent": {},
      "minecraft:renders_when_invisible": {}, // invisibili (arena.js, senzaOmbra) ma disegnate: così non hanno ombra
      "minecraft:health": { value: 20, max: 20 },
      ...(nome ? { "minecraft:nameable": { always_show: true, allow_name_tag_renaming: false } } : {}),
      "minecraft:type_family": { family: ["inanimate", famiglia] },
    },
  },
});
// Le righe usano il materiale di Minecraft "conduit_wind" (entity_alphatest con USE_UV_ANIM): senza quella define
// uv_anim non sposta la texture e ogni casella mostra la prima lettera ("0").
const entitaRp = (id, geometria, texture = "textures/entity/dm_tabellone", controlli = ["controller.render.coop.dm_tabellone"], materiale = "entity_alphatest") => ({
  format_version: "1.10.0",
  "minecraft:client_entity": {
    description: {
      identifier: `coop:${id}`,
      materials: { default: materiale },
      textures: { default: texture },
      geometry: typeof geometria === "string" ? { default: geometria } : geometria,
      render_controllers: controlli,
    },
  },
});
const controller = {
  format_version: "1.10.0",
  render_controllers: { "controller.render.coop.dm_tabellone": { geometry: "Geometry.default", materials: [{ "*": "Material.default" }], textures: ["Texture.default"] }, ...controlliRighe },
};

scrivi(join(rp, "textures/entity/dm_tabellone.png"), texture);
scrivi(join(rp, "models/entity/dm_tabellone.geo.json"), geo);
scrivi(join(rp, "textures/entity/dm_carattere.png"), font);
scrivi(join(rp, "models/entity/dm_riga.geo.json"), geoRighe);
scrivi(join(rp, "entity/dm_tabellone.entity.json"), entitaRp("dm_tabellone", "geometry.coop.dm_tabellone"));
scrivi(
  join(rp, "entity/dm_riga.entity.json"),
  entitaRp("dm_riga", { default: "geometry.coop.dm_riga", grande: "geometry.coop.dm_riga_grande" }, "textures/entity/dm_carattere", Array.from({ length: CASELLE }, (_, i) => `controller.render.coop.dm_riga_${i}`), "conduit_wind"),
);
scrivi(join(rp, "render_controllers/dm_tabellone.render_controllers.json"), controller);
scrivi(join(bp, "entities/dm_tabellone.json"), entitaBp("dm_tabellone", "coop_dm_tabellone", false));
scrivi(join(bp, "entities/dm_riga.json"), entitaBp("dm_riga", "coop_dm_tabellone", false, proprietaRiga));
scrivi(join(bp, "scripts/carattere.js"), `// Creato da scripts/genera-tabellone-deathmatch.mjs: non modificare a mano.\n// Le lettere del carattere a pixel del tabellone, nell'ordine delle caselle della texture dm_carattere.\nexport const CARATTERI = ${JSON.stringify(CARATTERI)};\nexport const CASELLE = ${CASELLE};\n`);
