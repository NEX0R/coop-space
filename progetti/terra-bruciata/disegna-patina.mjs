// Terra Bruciata, regola 5: la patina. Colori di erba e foglie spenti (textures/colormap), cielo giallastro,
// acqua torbida e nebbia marrone in tutti i biomi del mondo normale (biomes/*.client_biome.json), icone dei pack. Tutto da codice:
// rilanciando esce uguale. Uso: node progetti/terra-bruciata/disegna-patina.mjs
import { deflateSync } from "node:zlib";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RP = "addon/resource_packs/terra_bruciata_rp";
const BP = "addon/behavior_packs/terra_bruciata_bp";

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

// --- Colormap: 256x256, x = caldo→freddo, y = umido→secco (come quelle di Minecraft). I tre angoli del
// triangolo, invece del verde: paglia bruciata (caldo e secco), oliva spento (umido), grigio-verde (freddo).
function colormap(file, caldoSecco, umido, freddo) {
  png(file, 256, 256, (x, y) => {
    const t = x / 255, u = y / 255;
    const base = mix(mix(umido, caldoSecco, u), freddo, t * (1 - u * 0.5));
    return [...mix(base, [base[0] - 10, base[1] - 10, base[2] - 8], hash(x >> 3, y >> 3, 7) * 0.5), 255];
  });
}
colormap(join(RP, "textures/colormap/grass.png"), [158, 132, 78], [112, 116, 62], [118, 120, 96]);
colormap(join(RP, "textures/colormap/foliage.png"), [130, 104, 58], [88, 92, 48], [96, 100, 78]);

// --- Biomi: tutti quelli del mondo normale (elenco dagli esempi Mojang, deferred_lighting_starter). Cielo
// giallastro, acqua torbida e la nebbia marrone di Terra Bruciata (fogs/nebbia_terra.json): così c'è sempre,
// anche all'orizzonte, senza comandi. Senza grass_appearance e foliage_appearance tutti i biomi, paludi
// comprese, usano le colormap spente qui sopra.
// (Cambiato il 09/12: prima la nebbia si accendeva con /fog e ai bordi del cielo restava l'azzurro di Minecraft.)
const CIELO = "#C9B07A";
const ACQUA = "#6B6440";
const BIOMI = `bamboo_jungle bamboo_jungle_hills beach birch_forest birch_forest_hills birch_forest_hills_mutated
  birch_forest_mutated cherry_grove cold_beach cold_ocean cold_taiga cold_taiga_hills cold_taiga_mutated deep_cold_ocean
  deep_dark deep_frozen_ocean deep_lukewarm_ocean deep_ocean deep_warm_ocean desert desert_hills desert_mutated
  dripstone_caves extreme_hills extreme_hills_edge extreme_hills_mutated extreme_hills_plus_trees
  extreme_hills_plus_trees_mutated flower_forest forest forest_hills frozen_ocean frozen_peaks frozen_river grove
  ice_mountains ice_plains ice_plains_spikes jagged_peaks jungle jungle_edge jungle_edge_mutated jungle_hills
  jungle_mutated legacy_frozen_ocean lukewarm_ocean lush_caves mangrove_swamp meadow mega_taiga mega_taiga_hills mesa
  mesa_bryce mesa_plateau mesa_plateau_mutated mesa_plateau_stone mesa_plateau_stone_mutated mushroom_island
  mushroom_island_shore ocean pale_garden plains redwood_taiga_hills_mutated redwood_taiga_mutated river roofed_forest
  roofed_forest_mutated savanna savanna_mutated savanna_plateau savanna_plateau_mutated snowy_slopes stone_beach
  stony_peaks sunflower_plains swampland swampland_mutated taiga taiga_hills taiga_mutated warm_ocean`.split(/\s+/);
rmSync(join(RP, "biomes"), { recursive: true, force: true });
mkdirSync(join(RP, "biomes"), { recursive: true });
for (const b of BIOMI) {
  const componenti = {
    "minecraft:fog_appearance": { fog_identifier: "coop:nebbia_terra" },
    "minecraft:sky_color": { sky_color: CIELO },
    "minecraft:water_appearance": { surface_color: ACQUA, surface_opacity: 0.9 },
  };
  const json = { format_version: "1.21.70", "minecraft:client_biome": { description: { identifier: b }, components: componenti } };
  writeFileSync(join(RP, "biomes", `${b}.client_biome.json`), JSON.stringify(json, null, 2) + "\n");
}

// --- Icone dei pack (64x64): sole velato sopra la terra bruciata, con una crepa.
function icona(file) {
  png(file, 64, 64, (x, y) => {
    const d = Math.hypot(x - 40, y - 22);
    let c = mix([214, 178, 104], [150, 110, 62], y / 40);
    if (d < 9) c = mix([250, 214, 140], [214, 178, 104], d / 9);
    if (y > 38 + Math.sin(x / 6) * 2) c = mix([92, 62, 38], [58, 38, 26], hash(x >> 1, y >> 1, 3) * 0.7 + (y - 38) / 60);
    const crepa = Math.abs(x - (20 + Math.sin(y / 3) * 3 + (y - 40) * 0.6));
    if (y > 42 && crepa < 1) c = [24, 16, 12];
    if (x < 2 || y < 2 || x > 61 || y > 61) c = [40, 28, 20];
    return [...c, 255];
  });
}
icona(join(RP, "pack_icon.png"));
icona(join(BP, "pack_icon.png"));
console.log(`Patina: 2 colormap, ${BIOMI.length} biomi, 2 icone.`);
