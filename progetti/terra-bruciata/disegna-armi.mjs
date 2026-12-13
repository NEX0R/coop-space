// Terra Bruciata, regola 66 (11/12, Nexor: "in mano sembrano mirare in basso", "armi lunghe fatte meglio"):
// le 6 armi da fuoco disegnate di profilo, pixel per pixel. Dallo stesso disegno escono:
// - il modello 3D in mano (ogni riga di pixel diventa un parallelepipedo spesso 4: geometry.coop.<id>), con
//   l'attachable che lo aggancia alla mano e due animazioni (prima e terza persona) che lo puntano in avanti;
// - l'icona 32x32 con il bordo scuro (le armi lunghe ora ci stanno intere).
// Uso: node progetti/terra-bruciata/disegna-armi.mjs   (rilanciabile)
import { join } from "node:path";
import { png, json, aggiorna } from "./png.mjs";

const RP = process.argv[2] || "addon/resource_packs/terra_bruciata_rp";
// Solo per regolare le pose: TB_POSE_PROVA=<file json> { "<id>": { prima: {...}, terza: {...} } } dà a ogni arma la sua posa.
import { readFileSync } from "node:fs";
const PROVA = process.env.TB_POSE_PROVA ? JSON.parse(readFileSync(process.env.TB_POSE_PROVA, "utf8")) : null;
// Regola 84 (12/12): spesse 4 pixel (prima 2: da dietro, in prima persona, sembravano una riga).
const SPESSORE = 4;
const COLORI = {
  S: [62, 64, 68], // acciaio scuro
  s: [92, 95, 98], // acciaio
  F: [150, 154, 156], // acciaio chiaro
  R: [146, 78, 38], // ruggine
  r: [112, 60, 34], // ruggine scura
  W: [118, 78, 44], // legno
  w: [152, 104, 62], // legno chiaro
  G: [46, 42, 40], // impugnatura di gomma
  B: [206, 166, 76], // ottone
  C: [88, 178, 190], // Aurora: azzurro
  c: [56, 120, 132], // Aurora: azzurro scuro
  P: [140, 92, 192], // Aurora: viola
  Y: [244, 232, 150], // Aurora: luce
};
// Il disegno: la canna verso destra, il calcio o l'impugnatura a sinistra. `presa` = il pixel dove sta la mano.
const ARMI = {
  pistola_arrugginita: {
    presa: [3, 5],
    righe: [
      "..........r.",
      "rRRRRrRRRRRR",
      "RrRRRRRrRRRr",
      "rRRGsssr....",
      ".GGG.s......",
      ".GGG........",
      ".GGr........",
    ],
  },
  pistola_revisionata: {
    presa: [3, 5],
    righe: [
      "...........F",
      "SFFFFFFFFFFS",
      "SssssssssssS",
      "SSSGSSSS....",
      ".GGG.S......",
      ".GGG........",
      ".GGS........",
    ],
  },
  revolver: {
    presa: [2, 5],
    righe: [
      "S.............",
      "SSSssssssssssF",
      "SsBBBSSSSSSSSS",
      "SWBBBS........",
      "WWWSS.........",
      "WwW...........",
      "WwW...........",
      "WWS...........",
    ],
  },
  carabina: {
    presa: [7, 5],
    righe: [
      "..........SS.........F..",
      "WW.....SSSSSSSSSSSSSSSSS",
      "WwWWWWWsFFFFFsssWWWWWSSS",
      "WwwwwWWSSSSSSSSSWWWWW...",
      "WWWWWWGGSSSS............",
      ".......GG.SS............",
      ".......GG.SS............",
      "...........S............",
    ],
  },
  fucile_caccia: {
    presa: [8, 5],
    righe: [
      "..........S..............F",
      "...........SSSSSSSSSSSSSSS",
      "WW.......SsFFFFFFFFFFFFFFs",
      "WwWWWWWWWSSSSSSSSSSSSSSSSS",
      "WwwwwwwWWSS.WWWWWWWW......",
      "WWWWW..GWS................",
      ".......GG.................",
    ],
  },
  fucile_aurora: {
    presa: [8, 6],
    righe: [
      "...........ScS............",
      "..........SYYYS...........",
      "CC.......cCCCCCCCCCCCCCCCY",
      "CcCCCCCCCcPPPPPPPPPPPCCCcc",
      "CccccccCCcCCCCCCCCCCcc....",
      "CCCCCC..PcSS..............",
      "........PP.S..............",
      "........PP................",
    ],
  },
};

const icone = {};
for (const [id, a] of Object.entries(ARMI)) {
  const W = Math.max(...a.righe.map((r) => r.length)), H = a.righe.length;
  const px = (x, y) => COLORI[a.righe[y]?.[x]];
  // Solo per regolare le pose (TB_MARCATORI=1): punta della canna rossa, calcio blu, facce di sopra verdi, fianco
  // "west" giallo, così uno script misura dove stanno nella foto (righe H e H+1 della texture: verde e giallo).
  const MARC = process.env.TB_MARCATORI ? 2 : 0;
  const colore = (x, y) => (y === H ? [0, 255, 0] : y === H + 1 ? [255, 255, 0] : !px(x, y) ? null : MARC && x >= W - 2 ? [255, 0, 0] : MARC && x <= 1 ? [0, 0, 255] : px(x, y));
  // Texture del modello: il disegno così com'è.
  png(join(RP, `textures/entity/armi/${id}.png`), W, H + MARC, (x, y) => (colore(x, y) ? [...colore(x, y), 255] : [0, 0, 0, 0]));
  // Modello: una fila di pixel pieni = un parallelepipedo largo SPESSORE (x), alto 1 (y), lungo quanto la fila (z, verso la
  // canna). Le facce di lato mostrano la fila del disegno; sopra, sotto e le punte il colore di un pixel della fila.
  const [gx, gy] = a.presa, cubi = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; ) {
      if (!px(x, y)) { x++; continue; }
      let x2 = x;
      while (px(x2 + 1, y)) x2++;
      const l = x2 - x + 1, m = x + Math.floor(l / 2);
      cubi.push({
        origin: [-SPESSORE / 2, gy - y, x - gx],
        size: [SPESSORE, 1, l],
        uv: {
          east: { uv: [x, y], uv_size: [l, 1] },
          west: MARC ? { uv: [0, H + 1], uv_size: [1, 1] } : { uv: [x2 + 1, y], uv_size: [-l, 1] },
          up: { uv: MARC ? [0, H] : [m, y], uv_size: [1, 1] },
          down: { uv: [m, y], uv_size: [1, 1] },
          north: { uv: [x, y], uv_size: [1, 1] },
          south: { uv: [x2, y], uv_size: [1, 1] },
        },
      });
      x = x2 + 1;
    }
  json(join(RP, `models/entity/armi/${id}.geo.json`), {
    format_version: "1.16.0",
    "minecraft:geometry": [{
      description: { identifier: `geometry.coop.${id}`, texture_width: W, texture_height: H + MARC, visible_bounds_width: 3, visible_bounds_height: 3, visible_bounds_offset: [0, 1, 0] },
      bones: [
        { name: "arma", binding: "q.item_slot_to_bone_name(context.item_slot)", pivot: [0, 0, 0] },
        { name: "corpo", parent: "arma", pivot: [0, 0, 0], cubes: cubi },
      ],
    }],
  });
  const lunga = W > 16;
  json(join(RP, `attachables/${id}.json`), {
    format_version: "1.10.0",
    "minecraft:attachable": {
      description: {
        identifier: `coop:${id}`,
        materials: { default: "entity_alphatest", enchanted: "entity_alphatest_glint" },
        textures: { default: `textures/entity/armi/${id}`, enchanted: "textures/misc/enchanted_item_glint" },
        geometry: { default: `geometry.coop.${id}` },
        animations: PROVA ? { prima: `animation.coop.${id}.prima_persona`, terza: `animation.coop.${id}.terza_persona` } : { prima: `animation.coop.arma${lunga ? "_lunga" : ""}.prima_persona`, terza: `animation.coop.arma${lunga ? "_lunga" : ""}.terza_persona` },
        scripts: { animate: [{ prima: "context.is_first_person == 1.0" }, { terza: "context.is_first_person == 0.0" }] },
        render_controllers: ["controller.render.item_default"],
      },
    },
  });
  // Icona 32x32: il disegno al centro, con il bordo scuro.
  const S = 32, k = W <= 14 ? 2 : 1, ox = Math.floor((S - W * k) / 2), oy = Math.floor((S - H * k) / 2); // pistole ingrandite 2 volte
  const dentro = (x, y) => (x < ox || y < oy ? undefined : px(Math.floor((x - ox) / k), Math.floor((y - oy) / k)));
  png(join(RP, `textures/items/${id}.png`), S, S, (x, y) => {
    if (dentro(x, y)) return [...dentro(x, y), 255];
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => dentro(x + dx, y + dy))) return [30, 26, 22, 255];
    return [0, 0, 0, 0];
  });
  icone[`coop_${id}`] = `textures/items/${id}`;
  console.log(`${id}: ${W}x${H}, ${cubi.length} parallelepipedi${lunga ? ", lunga" : ""}.`);
}
aggiorna(join(RP, "textures/item_texture.json"), { resource_pack_name: "terra_bruciata_rp", texture_name: "atlas.items", texture_data: {} }, (d) => {
  for (const [k, v] of Object.entries(icone)) d.texture_data[k] = { textures: v };
});

// Terza persona (regolata l'11/12 con le foto nel gioco): [0, 180, 0] porta la canna in avanti, -20 in x la mette
// orizzontale; y 20 compensa lo spostamento di -24 che il gioco dà alle ossa agganciate.
// Prima persona (13/12, insieme alla sessione del Deathmatch, che usa gli stessi modelli): la posa dell'osso "arma"
// è calcolata dal braccio di Minecraft (scripts/anteprima-prima-persona.py sul ramo deathmatch-1v1); poi l'osso
// "corpo" girato in y porta la canna verso il mirino: -90 per le armi corte (provato nel gioco), per i fucili
// -45 (CORPO_LUNGA; a 0 la canna va in profondità, a -90 sta di fianco: commit 778edc4 sul ramo deathmatch-1v1).
const TERZA = { rotation: [-20, 180, 0], position: [0, 20, -4] };
const CORPO_LUNGA = -45;
const POSE = {
  arma: { prima: { arma: { rotation: [91.2, -53.1, 133.9], position: [5.3, 10.6, 2.4] }, corpo: { rotation: [0, -90, 0] } }, terza: TERZA },
  arma_lunga: { prima: { arma: { rotation: [94.6, -53.8, 131.0], position: [7.7, 10.1, 4.8] }, corpo: { rotation: [0, CORPO_LUNGA, 0] } }, terza: TERZA },
};
const animazioni = {};
// Una posa è { rotation, position } dell'osso "arma", oppure { arma: {...}, corpo: {...} } per due ossa.
for (const [nome, p] of Object.entries(PROVA ?? POSE))
  for (const [chi, v] of Object.entries(p))
    animazioni[`animation.coop.${nome}.${chi === "prima" ? "prima_persona" : "terza_persona"}`] = { loop: true, bones: v.arma ? v : { arma: v } };
json(join(RP, "animations/armi.animation.json"), { format_version: "1.10.0", animations: animazioni });
console.log("Attachable, modelli, icone e animazioni scritti.");
