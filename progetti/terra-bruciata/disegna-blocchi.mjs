// Blocchi di Terra Bruciata disegnati da codice (texture, modello, file del blocco, cataloghi).
// Uso: node progetti/terra-bruciata/disegna-blocchi.mjs   (SCALA=8 per un'anteprima ingrandita in out/anteprima-tb)
import { join } from "node:path";
import { png, hash, mix, json, aggiorna } from "./png.mjs";

const ANTEPRIMA = Number(process.env.SCALA || 1) > 1;
const BP = "addon/behavior_packs/terra_bruciata_bp";
const RP = ANTEPRIMA ? "out/anteprima-tb" : "addon/resource_packs/terra_bruciata_rp";

const FERRO = [[70, 74, 72], [96, 100, 96]];
const RUGGINE = [[120, 64, 34], [150, 86, 44]];
const metallo = (x, y, s) => (hash(x >> 1, y, s) > 0.86 ? mix(...RUGGINE, hash(x, y, s + 1)) : mix(...FERRO, hash(x, y, s + 2)));

// Blocchi a muro che girano con minecraft:cardinal_direction (modello rivolto a nord, appoggiato a sud).
const ROTAZIONI = { north: 0, west: 90, south: 180, east: -90 };
function bloccoAMuro({ id, nome, geo, texture, selezione, componenti = {} }) {
  json(join(BP, `blocks/${nome}.json`), {
    format_version: "1.26.60",
    "minecraft:block": {
      description: {
        identifier: id,
        menu_category: { category: "items" },
        traits: { "minecraft:placement_direction": { enabled_states: ["minecraft:cardinal_direction"], y_rotation_offset: 180 } },
      },
      components: {
        "minecraft:geometry": geo,
        "minecraft:material_instances": { "*": { texture, render_method: "alpha_test" } },
        "minecraft:collision_box": false,
        "minecraft:selection_box": selezione,
        "minecraft:light_dampening": 0,
        "minecraft:destructible_by_mining": { seconds_to_destroy: 3 },
        "minecraft:destructible_by_explosion": { explosion_resistance: 30 },
        "minecraft:tags": ["coop:da_piccone", "minecraft:is_pickaxe_item_destructible"],
        ...componenti,
      },
      permutations: Object.entries(ROTAZIONI).map(([dir, r]) => ({
        condition: `q.block_state('minecraft:cardinal_direction') == '${dir}'`,
        components: { "minecraft:transformation": { rotation: [0, r, 0] } },
      })),
    },
  });
}
// Un cubo con le 6 facce che leggono la stessa zona della texture.
const cubo = (origin, size, uv) => ({ origin, size, uv: Object.fromEntries(["north", "south", "east", "west", "up", "down"].map((f) => [f, uv[f] ?? uv.lato])) });

// --- Pannello del bunker (regola 12): lastra di ferro con uno schermo verde e tre pulsanti.
png(join(RP, "textures/blocks/pannello.png"), 16, 16, (x, y) => {
  if (x === 0 || y === 0 || x === 15 || y === 15) return [44, 46, 44];
  if (x >= 2 && x <= 13 && y >= 2 && y <= 9) {
    if (x === 2 || x === 13 || y === 2 || y === 9) return [30, 32, 30];
    return (y === 4 || y === 6) && x >= 4 && x <= 4 + ((x * 7 + y) % 9) ? [150, 230, 120] : mix([40, 90, 50], [56, 120, 64], hash(x, y, 5));
  }
  if (y >= 11 && y <= 13 && [3, 7, 11].some((b) => x >= b && x <= b + 1)) return x < 5 ? [200, 50, 40] : x < 9 ? [220, 180, 50] : [70, 160, 70];
  return metallo(x, y, 7);
});
json(join(RP, "models/blocks/pannello.geo.json"), {
  format_version: "1.12.0",
  "minecraft:geometry": [{
    description: { identifier: "geometry.coop.pannello", texture_width: 16, texture_height: 16, visible_bounds_width: 1, visible_bounds_height: 1, visible_bounds_offset: [0, 0.5, 0] },
    bones: [{ name: "pannello", pivot: [0, 0, 0], cubes: [cubo([-6, 2, 6], [12, 12, 2], { north: { uv: [2, 2], uv_size: [12, 12] }, lato: { uv: [0, 0], uv_size: [2, 12] } })] }],
  }],
});
if (!ANTEPRIMA) {
  bloccoAMuro({
    id: "coop:pannello",
    nome: "pannello",
    geo: "geometry.coop.pannello",
    texture: "coop_pannello",
    selezione: { origin: [-6, 2, 6], size: [12, 12, 2] },
    componenti: { "coop:pannello": {} },
  });
  aggiorna(join(RP, "textures/terrain_texture.json"), {}, (d) => { d.texture_data.coop_pannello = { textures: "textures/blocks/pannello" }; });
  aggiorna(join(RP, "blocks.json"), {}, (d) => { d["coop:pannello"] = { sound: "metal" }; });
}
console.log(ANTEPRIMA ? "Anteprime in out/anteprima-tb." : "Blocchi: pannello.");
