// Crea il tabellone 3D della hub del Deathmatch (al posto dei cartelli, che non si leggevano):
// modello, texture, entità (comportamento e grafica) del pannello e della scritta che ci galleggia davanti.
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
function png(lato, colore) {
  const righe = [];
  for (let y = 0; y < lato; y++) {
    righe.push(0);
    for (let x = 0; x < lato; x++) righe.push(...colore(x, y));
  }
  const h = Buffer.alloc(13);
  h.writeUInt32BE(lato, 0);
  h.writeUInt32BE(lato, 4);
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
// La scritta non ha forma: si vede solo il suo nome (il testo), sempre girato verso chi guarda.
const geoScritta = {
  format_version: "1.16.0",
  "minecraft:geometry": [{ description: { identifier: "geometry.coop.dm_scritta", texture_width: 32, texture_height: 32 }, bones: [{ name: "vuoto", pivot: [0, 0, 0] }] }],
};

const entitaBp = (id, famiglia, nome) => ({
  format_version: "1.21.0",
  "minecraft:entity": {
    description: { identifier: `coop:${id}`, is_spawnable: false, is_summonable: true },
    components: {
      "minecraft:collision_box": { width: 0.1, height: 0.1 },
      "minecraft:physics": { has_gravity: false, has_collision: false },
      "minecraft:pushable": { is_pushable: false, is_pushable_by_piston: false },
      "minecraft:damage_sensor": { triggers: { deals_damage: "no" } },
      "minecraft:knockback_resistance": { value: 1 },
      "minecraft:fire_immune": {},
      "minecraft:persistent": {},
      "minecraft:health": { value: 20, max: 20 },
      ...(nome ? { "minecraft:nameable": { always_show: true, allow_name_tag_renaming: false } } : {}),
      "minecraft:type_family": { family: ["inanimate", famiglia] },
    },
  },
});
const entitaRp = (id, geometria) => ({
  format_version: "1.10.0",
  "minecraft:client_entity": {
    description: {
      identifier: `coop:${id}`,
      materials: { default: "entity_alphatest" },
      textures: { default: "textures/entity/dm_tabellone" },
      geometry: { default: geometria },
      render_controllers: ["controller.render.coop.dm_tabellone"],
    },
  },
});
const controller = {
  format_version: "1.10.0",
  render_controllers: { "controller.render.coop.dm_tabellone": { geometry: "Geometry.default", materials: [{ "*": "Material.default" }], textures: ["Texture.default"] } },
};

scrivi(join(rp, "textures/entity/dm_tabellone.png"), texture);
scrivi(join(rp, "models/entity/dm_tabellone.geo.json"), geo);
scrivi(join(rp, "models/entity/dm_scritta.geo.json"), geoScritta);
scrivi(join(rp, "entity/dm_tabellone.entity.json"), entitaRp("dm_tabellone", "geometry.coop.dm_tabellone"));
scrivi(join(rp, "entity/dm_scritta.entity.json"), entitaRp("dm_scritta", "geometry.coop.dm_scritta"));
scrivi(join(rp, "render_controllers/dm_tabellone.render_controllers.json"), controller);
scrivi(join(bp, "entities/dm_tabellone.json"), entitaBp("dm_tabellone", "coop_dm_tabellone", false));
scrivi(join(bp, "entities/dm_scritta.json"), entitaBp("dm_scritta", "coop_dm_tabellone", true));
