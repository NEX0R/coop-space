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
// Blocco pieno con lati e cima; `varianti`: stato booleano che cambia le texture (es. rotto/riparato).
function bloccoPieno({ id, nome, tex, stato, componenti = {} }) {
  const mat = (t) => ({ "*": { texture: t.lato, render_method: "opaque" }, up: { texture: t.sopra, render_method: "opaque" }, down: { texture: t.sopra, render_method: "opaque" } });
  json(join(BP, `blocks/${nome}.json`), {
    format_version: "1.26.60",
    "minecraft:block": {
      description: { identifier: id, menu_category: { category: "items" }, ...(stato ? { states: { [stato]: [false, true] } } : {}) },
      components: {
        "minecraft:geometry": "minecraft:geometry.full_block",
        "minecraft:material_instances": mat(tex[0]),
        "minecraft:destructible_by_mining": { seconds_to_destroy: 4 },
        "minecraft:destructible_by_explosion": { explosion_resistance: 30 },
        "minecraft:map_color": "#5A5E58",
        "minecraft:tags": ["coop:da_piccone", "minecraft:is_pickaxe_item_destructible"],
        ...componenti,
      },
      ...(stato ? { permutations: [{ condition: `q.block_state('${stato}')`, components: { "minecraft:material_instances": mat(tex[1]) } }] } : {}),
    },
  });
}
const piastra = (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? [40, 42, 40] : null);
// Rastrelliera (regola 15): assi di legno con due tubi e una pistola appesi.
png(join(RP, "textures/blocks/rastrelliera.png"), 16, 16, (x, y) => {
  if ([2, 13].includes(x) || [3, 12].includes(y)) return mix([92, 62, 36], [118, 82, 50], hash(x, y, 40));
  if ((x === 5 || x === 6) && y > 3 && y < 12) return metallo(x, y, 41);
  if ((x === 8 || x === 9) && y > 3 && y < 12) return metallo(x, y, 42);
  if (y >= 5 && y <= 6 && x >= 10 && x <= 12) return [50, 50, 54];
  if (x >= 11 && x <= 12 && y >= 7 && y <= 9) return [80, 56, 40];
  return [0, 0, 0, 0];
});
json(join(RP, "models/blocks/rastrelliera.geo.json"), {
  format_version: "1.12.0",
  "minecraft:geometry": [{
    description: { identifier: "geometry.coop.rastrelliera", texture_width: 16, texture_height: 16, visible_bounds_width: 1, visible_bounds_height: 1, visible_bounds_offset: [0, 0.5, 0] },
    bones: [{ name: "rastrelliera", pivot: [0, 0, 0], cubes: [cubo([-8, 0, 5], [16, 16, 3], { north: { uv: [0, 0], uv_size: [16, 16] }, lato: { uv: [2, 0], uv_size: [1, 16] } })] }],
  }],
});
// Serbatoio (regola 21): cisterna verde militare con l'indicatore e le fasce.
const serb = (x, y, s) => (y === 3 || y === 12 ? [60, 64, 56] : mix([84, 96, 64], [104, 118, 80], hash(x, y, s)));
png(join(RP, "textures/blocks/serbatoio_lato.png"), 16, 16, (x, y) => piastra(x, y) ?? ((x - 8) ** 2 + (y - 7) ** 2 <= 6 ? ((x - 8) ** 2 + (y - 7) ** 2 <= 3 ? [230, 226, 200] : [30, 30, 30]) : serb(x, y, 43)));
png(join(RP, "textures/blocks/serbatoio_sopra.png"), 16, 16, (x, y) => piastra(x, y) ?? ((x - 8) ** 2 + (y - 8) ** 2 <= 8 ? [44, 46, 44] : serb(x, y, 44)));
// Estrattore (regola 19): rotto = ferro arrugginito e annerito; riparato = giallo e nero da cantiere.
png(join(RP, "textures/blocks/estrattore_rotto.png"), 16, 16, (x, y) => piastra(x, y) ?? (hash(x, y, 45) > 0.75 ? [36, 32, 30] : metallo(x, y, 46)));
png(join(RP, "textures/blocks/estrattore_rotto_sopra.png"), 16, 16, (x, y) => piastra(x, y) ?? ((x - 8) ** 2 + (y - 8) ** 2 <= 9 ? [20, 18, 16] : metallo(x, y, 47)));
png(join(RP, "textures/blocks/estrattore.png"), 16, 16, (x, y) => piastra(x, y) ?? (y < 4 || y > 11 ? (((x + y) >> 1) % 2 ? [220, 180, 40] : [30, 30, 30]) : metallo(x, y, 48)));
png(join(RP, "textures/blocks/estrattore_sopra.png"), 16, 16, (x, y) => piastra(x, y) ?? ((x - 8) ** 2 + (y - 8) ** 2 <= 9 ? [24, 20, 16] : mix([200, 164, 40], [226, 190, 60], hash(x, y, 49))));
if (!ANTEPRIMA) {
  bloccoAMuro({ id: "coop:rastrelliera", nome: "rastrelliera", geo: "geometry.coop.rastrelliera", texture: "coop_rastrelliera", selezione: { origin: [-8, 0, 5], size: [16, 16, 3] }, componenti: { "coop:rastrelliera": {} } });
  bloccoPieno({ id: "coop:serbatoio", nome: "serbatoio", tex: [{ lato: "coop_serbatoio_lato", sopra: "coop_serbatoio_sopra" }], componenti: { "coop:serbatoio": {} } });
  bloccoPieno({ id: "coop:estrattore", nome: "estrattore", stato: "coop:riparato", tex: [{ lato: "coop_estrattore_rotto", sopra: "coop_estrattore_rotto_sopra" }, { lato: "coop_estrattore", sopra: "coop_estrattore_sopra" }], componenti: { "coop:estrattore": {} } });
  aggiorna(join(RP, "textures/terrain_texture.json"), {}, (d) => {
    for (const t of ["rastrelliera", "serbatoio_lato", "serbatoio_sopra", "estrattore_rotto", "estrattore_rotto_sopra", "estrattore", "estrattore_sopra"]) d.texture_data[`coop_${t}`] = { textures: `textures/blocks/${t}` };
  });
  aggiorna(join(RP, "blocks.json"), {}, (d) => { d["coop:rastrelliera"] = { sound: "wood" }; d["coop:serbatoio"] = { sound: "metal" }; d["coop:estrattore"] = { sound: "metal" }; });
}

// --- Barile di petrolio (regola 39): fusto di ferro rosso scuro con la ruggine, due nervature e l'etichetta
// gialla del petrolio; sopra il coperchio con il tappo. Non cade niente rompendolo (si prende toccandolo).
const FUSTO = [[118, 34, 28], [146, 48, 36]];
const fusto = (x, y, s) => (hash(x >> 1, y >> 1, s) > 0.8 ? mix(...RUGGINE, hash(x, y, s + 1)) : mix(...FUSTO, hash(x, y, s + 2)));
png(join(RP, "textures/blocks/barile_lato.png"), 16, 16, (x, y) => {
  if (y === 3 || y === 12) return mix([60, 24, 20], [78, 32, 26], hash(x, y, 60)); // nervature
  if (y === 0 || y === 15) return [52, 22, 18];
  if (x >= 5 && x <= 10 && y >= 6 && y <= 9) return (x + y) % 3 === 0 ? [30, 28, 24] : [222, 184, 48]; // etichetta
  return fusto(x, y, 61);
});
png(join(RP, "textures/blocks/barile_sopra.png"), 16, 16, (x, y) => {
  const r = Math.hypot(x - 7.5, y - 7.5);
  if (r > 5.6) return [60, 24, 20]; // bordo
  if (Math.hypot(x - 5, y - 5) <= 1.2) return [28, 26, 24]; // tappo
  return r > 4.8 ? [84, 34, 26] : fusto(x, y, 62);
});
json(join(RP, "models/blocks/barile_petrolio.geo.json"), {
  format_version: "1.12.0",
  "minecraft:geometry": [{
    description: { identifier: "geometry.coop.barile_petrolio", texture_width: 16, texture_height: 16, visible_bounds_width: 1, visible_bounds_height: 1, visible_bounds_offset: [0, 0.5, 0] },
    bones: [{
      name: "barile",
      pivot: [0, 0, 0],
      cubes: [
        { origin: [-6, 0, -6], size: [12, 16, 12], uv: Object.fromEntries([...["north", "south", "east", "west"].map((f) => [f, { uv: [2, 0], uv_size: [12, 16] }]), ...["up", "down"].map((f) => [f, { uv: [2, 2], uv_size: [12, 12], material_instance: "sopra" }])]) },
        ...[3, 12].map((y) => ({ origin: [-6.5, y, -6.5], size: [13, 1, 13], uv: Object.fromEntries(["north", "south", "east", "west", "up", "down"].map((f) => [f, { uv: [1, 3], uv_size: [13, 1] }])) })),
      ],
    }],
  }],
});
if (!ANTEPRIMA) {
  json(join(BP, "blocks/barile_petrolio.json"), {
    format_version: "1.26.60",
    "minecraft:block": {
      description: { identifier: "coop:barile_petrolio", menu_category: { category: "items" } },
      components: {
        "minecraft:geometry": "geometry.coop.barile_petrolio",
        "minecraft:material_instances": { "*": { texture: "coop_barile_lato", render_method: "alpha_test" }, sopra: { texture: "coop_barile_sopra", render_method: "alpha_test" } },
        "minecraft:collision_box": [{ origin: [-6, 0, -6], size: [12, 16, 12] }], // con il formato 1.26.60 vuole una lista di scatole
        "minecraft:selection_box": { origin: [-6, 0, -6], size: [12, 16, 12] },
        "minecraft:light_dampening": 0,
        "minecraft:destructible_by_mining": { seconds_to_destroy: 2 },
        "minecraft:destructible_by_explosion": { explosion_resistance: 10 },
        "minecraft:map_color": "#7A2A20",
        "minecraft:loot": "loot_tables/vuoto.json",
        "minecraft:tags": ["coop:da_piccone", "minecraft:is_pickaxe_item_destructible"],
        "coop:barile": {},
      },
    },
  });
  aggiorna(join(RP, "textures/terrain_texture.json"), {}, (d) => { for (const t of ["barile_lato", "barile_sopra"]) d.texture_data[`coop_${t}`] = { textures: `textures/blocks/${t}` }; });
  aggiorna(join(RP, "blocks.json"), {}, (d) => { d["coop:barile_petrolio"] = { sound: "metal" }; });
}
// --- Recinzione di ferro (regola 85): rete metallica a maglie romboidali tesa tra paletti, come nei campi militari.
// Un pannello sottile (16x16x1) al centro del blocco con un paletto su un lato; gira con minecraft:cardinal_direction
// (nord/sud = pannello lungo x, est/ovest = lungo z). Si impila: intorno agli insediamenti è alta 2.
png(join(RP, "textures/blocks/recinzione_ferro.png"), 16, 16, (x, y) => {
  if (x <= 1) return mix([84, 88, 86], [110, 114, 110], hash(x, y, 70)); // paletto
  if (y === 0 || y === 15) return mix([92, 96, 94], [120, 124, 120], hash(x, y, 71)); // fili di bordo
  const a = (x + y) % 4, b = (x - y + 32) % 4;
  if (a === 0 || b === 0) return hash(x, y, 72) > 0.85 ? mix(...RUGGINE, hash(x, y, 73)) : mix([128, 132, 130], [160, 164, 160], hash(x, y, 74));
  return [0, 0, 0, 0];
});
json(join(RP, "models/blocks/recinzione_ferro.geo.json"), {
  format_version: "1.12.0",
  "minecraft:geometry": [{
    description: { identifier: "geometry.coop.recinzione_ferro", texture_width: 16, texture_height: 16, visible_bounds_width: 1, visible_bounds_height: 1, visible_bounds_offset: [0, 0.5, 0] },
    bones: [{
      name: "rete",
      pivot: [0, 0, 0],
      cubes: [
        cubo([-8, 0, -0.5], [16, 16, 1], { north: { uv: [0, 0], uv_size: [16, 16] }, south: { uv: [16, 0], uv_size: [-16, 16] }, lato: { uv: [0, 0], uv_size: [1, 16] }, up: { uv: [0, 0], uv_size: [16, 1] }, down: { uv: [0, 15], uv_size: [16, 1] } }),
        cubo([-8, 0, -1], [2, 16, 2], { lato: { uv: [0, 0], uv_size: [2, 16] }, up: { uv: [0, 0], uv_size: [2, 2] }, down: { uv: [0, 0], uv_size: [2, 2] } }),
      ],
    }],
  }],
});

// --- Filo spinato (regola 86): rotoli di filo con le punte, su due piani incrociati come la ragnatela.
// Niente collisione: ci si passa dentro, ma lo script (luoghi.js) rallenta e ferisce chi ci sta dentro.
png(join(RP, "textures/blocks/filo_spinato.png"), 16, 16, (x, y) => {
  for (const base of [3, 8, 13]) {
    const yy = Math.round(base + 1.6 * Math.sin((x + base) * 0.9));
    if (y === yy) return mix([96, 98, 96], [140, 142, 138], hash(x, y, 75));
    if (x % 4 === 1 && Math.abs(y - yy) === 1) return [70, 72, 70]; // punte
  }
  return [0, 0, 0, 0];
});
json(join(RP, "models/blocks/filo_spinato.geo.json"), {
  format_version: "1.12.0",
  "minecraft:geometry": [{
    description: { identifier: "geometry.coop.filo_spinato", texture_width: 16, texture_height: 16, visible_bounds_width: 1, visible_bounds_height: 1, visible_bounds_offset: [0, 0.5, 0] },
    bones: [45, -45].map((r, i) => ({
      name: `piano${i}`,
      pivot: [0, 0, 0],
      rotation: [0, r, 0],
      cubes: [{ origin: [-8, 0, 0], size: [16, 16, 0], uv: { north: { uv: [0, 0], uv_size: [16, 16] }, south: { uv: [16, 0], uv_size: [-16, 16] } } }],
    })),
  }],
});
if (!ANTEPRIMA) {
  json(join(BP, "blocks/recinzione_ferro.json"), {
    format_version: "1.26.60",
    "minecraft:block": {
      description: {
        identifier: "coop:recinzione_ferro",
        menu_category: { category: "construction" },
        traits: { "minecraft:placement_direction": { enabled_states: ["minecraft:cardinal_direction"], y_rotation_offset: 180 } },
      },
      components: {
        "minecraft:geometry": "geometry.coop.recinzione_ferro",
        "minecraft:material_instances": { "*": { texture: "coop_recinzione_ferro", render_method: "alpha_test" } },
        "minecraft:collision_box": [{ origin: [-8, 0, -1], size: [16, 16, 2] }],
        "minecraft:selection_box": { origin: [-8, 0, -1], size: [16, 16, 2] },
        "minecraft:light_dampening": 0,
        "minecraft:destructible_by_mining": { seconds_to_destroy: 4 },
        "minecraft:destructible_by_explosion": { explosion_resistance: 20 },
        "minecraft:map_color": "#8A8E8A",
        "minecraft:tags": ["coop:da_piccone", "minecraft:is_pickaxe_item_destructible"],
      },
      permutations: Object.entries(ROTAZIONI).map(([dir, r]) => ({
        condition: `q.block_state('minecraft:cardinal_direction') == '${dir}'`,
        components: { "minecraft:transformation": { rotation: [0, r, 0] } },
      })),
    },
  });
  json(join(BP, "blocks/filo_spinato.json"), {
    format_version: "1.26.60",
    "minecraft:block": {
      description: { identifier: "coop:filo_spinato", menu_category: { category: "construction" } },
      components: {
        "minecraft:geometry": "geometry.coop.filo_spinato",
        "minecraft:material_instances": { "*": { texture: "coop_filo_spinato", render_method: "alpha_test" } },
        "minecraft:collision_box": false,
        "minecraft:selection_box": { origin: [-7, 0, -7], size: [14, 14, 14] },
        "minecraft:light_dampening": 0,
        "minecraft:destructible_by_mining": { seconds_to_destroy: 1 },
        "minecraft:destructible_by_explosion": { explosion_resistance: 5 },
        "minecraft:map_color": "#6A6C6A",
        "minecraft:tags": ["coop:da_piccone"],
      },
    },
  });
  aggiorna(join(RP, "textures/terrain_texture.json"), {}, (d) => { for (const t of ["recinzione_ferro", "filo_spinato"]) d.texture_data[`coop_${t}`] = { textures: `textures/blocks/${t}` }; });
  aggiorna(join(RP, "blocks.json"), {}, (d) => { d["coop:recinzione_ferro"] = { sound: "metal" }; d["coop:filo_spinato"] = { sound: "metal" }; });
}

// --- Armadietto di ferro dell'Armeria (regola 90): due blocchi uno sopra l'altro (stato coop:sopra), due ante grigio-verdi
// con la riga in mezzo, maniglie a metà, prese d'aria in alto. Gira con minecraft:cardinal_direction (fronte a nord nel modello).
const ARMADIO = [[74, 84, 76], [88, 98, 88]];
const armadio = (x, y, s) => (hash(x >> 1, y >> 1, s) > 0.88 ? mix(...RUGGINE, hash(x, y, s + 1)) : mix(...ARMADIO, hash(x, y, s + 2)));
const fronteArmadio = (x, y) => { // y da 0 a 31: 0-15 il blocco di sopra, 16-31 quello di sotto
  if (x === 0 || x === 15 || y === 0 || y === 31) return [40, 44, 40];
  if (x === 7 || x === 8) return x === 7 ? [36, 40, 36] : [104, 112, 104];
  if (y >= 3 && y <= 9 && y % 2 === 1 && x >= 2 && x <= 13 && x !== 7 && x !== 8) return [30, 32, 30]; // prese d'aria
  if (y >= 15 && y <= 17 && (x === 5 || x === 10)) return [196, 196, 184]; // maniglie
  return armadio(x, y, 70);
};
png(join(RP, "textures/blocks/armadietto_alto.png"), 16, 16, (x, y) => fronteArmadio(x, y));
png(join(RP, "textures/blocks/armadietto_basso.png"), 16, 16, (x, y) => fronteArmadio(x, y + 16));
png(join(RP, "textures/blocks/armadietto_lato.png"), 16, 16, (x, y) => (x === 0 || x === 15 ? [40, 44, 40] : armadio(x, y, 71)));
if (!ANTEPRIMA) {
  const mat = (fronte) => ({ "*": { texture: "coop_armadietto_lato", render_method: "opaque" }, north: { texture: fronte, render_method: "opaque" } });
  json(join(BP, "blocks/armadietto.json"), {
    format_version: "1.26.60",
    "minecraft:block": {
      description: {
        identifier: "coop:armadietto",
        menu_category: { category: "items" },
        states: { "coop:sopra": [false, true] },
        traits: { "minecraft:placement_direction": { enabled_states: ["minecraft:cardinal_direction"], y_rotation_offset: 180 } },
      },
      components: {
        "minecraft:geometry": "minecraft:geometry.full_block",
        "minecraft:material_instances": mat("coop_armadietto_basso"),
        "minecraft:destructible_by_mining": { seconds_to_destroy: 4 },
        "minecraft:destructible_by_explosion": { explosion_resistance: 30 },
        "minecraft:map_color": "#58625A",
        "minecraft:tags": ["coop:da_piccone", "minecraft:is_pickaxe_item_destructible"],
        "coop:armadietto": {},
      },
      permutations: [
        ...Object.entries(ROTAZIONI).map(([dir, r]) => ({ condition: `q.block_state('minecraft:cardinal_direction') == '${dir}'`, components: { "minecraft:transformation": { rotation: [0, r, 0] } } })),
        { condition: "q.block_state('coop:sopra')", components: { "minecraft:material_instances": mat("coop_armadietto_alto") } },
      ],
    },
  });
  aggiorna(join(RP, "textures/terrain_texture.json"), {}, (d) => { for (const t of ["armadietto_alto", "armadietto_basso", "armadietto_lato"]) d.texture_data[`coop_${t}`] = { textures: `textures/blocks/${t}` }; });
  aggiorna(join(RP, "blocks.json"), {}, (d) => { d["coop:armadietto"] = { sound: "metal" }; });
}
console.log(ANTEPRIMA ? "Anteprime in out/anteprima-tb." : "Blocchi: pannello, rastrelliera, serbatoio, estrattore, barile di petrolio, recinzione di ferro, filo spinato, armadietto.");
