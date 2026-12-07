// Boia degli Scarti (Eclissi Viola) e icona del Braccio-spada, disegnati da codice con un seme fisso.
// Scrive insieme il modello (.geo.json) e la texture: le coordinate UV vengono dallo stesso elenco di cubi,
// così combaciano sempre. Uso: node progetti/eclissi-viola/disegna-boia.mjs addon/resource_packs/eclissi_viola_rp
// (con SCALA=8 davanti le texture escono ingrandite, da guardare; non caricarle così).
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

const rp = process.argv[2];
if (!rp) throw new Error("manca la cartella del resource pack");
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
const pezzo = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(file, w0, h0, px0) {
  const k = Number(process.env.SCALA || 1), w = w0 * k, h = h0 * k, px = (x, y) => px0(Math.floor(x / k), Math.floor(y / k));
  const righe = [];
  for (let y = 0; y < h; y++) { const r = [0]; for (let x = 0; x < w; x++) r.push(...px(x, y)); righe.push(Buffer.from(r)); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzo("IHDR", ihdr), pezzo("IDAT", deflateSync(Buffer.concat(righe))), pezzo("IEND", Buffer.alloc(0))]));
}
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// ---------------------------------------------------------------------------------------------
// Boia degli Scarti: corpo da umanoide grosso (ossa con i nomi delle animazioni vanilla), cappuccio
// da boia con due fori viola, grembiule sporco di sangue, braccia pallide ricucite, mannaia arrugginita.
// ---------------------------------------------------------------------------------------------
const PELLE = [[150, 146, 136], [178, 172, 160]];
const CAPPUCCIO = [[26, 20, 30], [44, 34, 50]];
const GREMBIULE = [[108, 92, 70], [132, 114, 88]];
const SANGUE = [[96, 14, 26], [130, 24, 36]];
const CALZONI = [[42, 36, 34], [58, 50, 46]];
const FERRO = [[96, 88, 84], [140, 132, 126]];
const RUGGINE = [[120, 58, 30], [150, 80, 40]];
const OSSO = [[196, 186, 160], [226, 218, 196]];

const pelle = (x, y, faccia, lx, ly) => {
  let c = mix(...PELLE, hash(x, y, 11));
  if (Math.abs(ly - 5) < 0.6 || (faccia === "fronte" && lx === 2)) c = [60, 40, 52]; // cuciture
  if (hash(x >> 1, y >> 1, 12) > 0.9) c = mix(...SANGUE, hash(x, y, 13));
  return c;
};
const cappuccio = (x, y, faccia, lx, ly) => {
  let c = mix(...CAPPUCCIO, hash(x, y, 14));
  if (faccia === "fronte" && ly >= 3 && ly <= 4 && (lx === 2 || lx === 3 || lx === 5 || lx === 6)) c = lx === 2 || lx === 6 ? [120, 40, 170] : [200, 120, 255];
  if (faccia === "fronte" && ly === 6 && lx >= 3 && lx <= 5) c = [14, 8, 16];
  return c;
};
const corpo = (x, y) => {
  let c = mix(...CAPPUCCIO, hash(x, y, 15) * 0.5);
  if (hash(x, y, 16) > 0.93) c = [70, 56, 74];
  return c;
};
const grembiule = (x, y, faccia, lx, ly) => {
  let c = mix(...GREMBIULE, hash(x, y, 17));
  if (hash(lx >> 1, (ly + 3) >> 2, 18) > 0.6 && ly > 3) c = mix(...SANGUE, hash(x, y, 19));
  return c;
};
const calzoni = (x, y, faccia, lx, ly, h) => (ly >= h - 3 ? [30, 24, 22] : mix(...CALZONI, hash(x, y, 20)));
const lama = (x, y, faccia, lx, ly) => {
  let c = mix(...FERRO, hash(x, y, 21));
  if (hash(x >> 1, y, 22) > 0.7) c = mix(...RUGGINE, hash(x, y, 23));
  if (faccia === "fronte" || faccia === "retro") if (ly === 0) c = [190, 186, 180];
  return c;
};
const manico = (x, y) => mix(...OSSO, hash(x, y, 24));

// [nome, osso, origine, misura, pittore, inflate]
const CUBI = [
  ["testa", "head", [-4, 26, -4], [8, 8, 8], cappuccio],
  ["punta", "head", [-2, 34, -2], [4, 2, 4], cappuccio],
  ["busto", "body", [-5, 12, -3], [10, 14, 6], corpo],
  ["grembiule", "body", [-4, 5, -3.5], [8, 18, 1], grembiule],
  ["braccio_d", "rightArm", [-9, 11, -2.5], [4, 15, 5], pelle],
  ["braccio_s", "leftArm", [5, 11, -2.5], [4, 15, 5], pelle],
  ["gamba_d", "rightLeg", [-5, 0, -2.5], [5, 12, 5], calzoni],
  ["gamba_s", "leftLeg", [0, 0, -2.5], [5, 12, 5], calzoni],
  ["manico", "rightArm", [-7.5, 11, -7], [1, 1, 6], manico],
  ["mannaia", "rightArm", [-7.5, 4, -14], [1, 8, 8], lama],
];
const OSSA = {
  body: { pivot: [0, 26, 0] },
  head: { parent: "body", pivot: [0, 26, 0] },
  rightArm: { parent: "body", pivot: [-7, 24, 0] },
  leftArm: { parent: "body", pivot: [7, 24, 0] },
  rightLeg: { parent: "body", pivot: [-2.5, 12, 0] },
  leftLeg: { parent: "body", pivot: [2.5, 12, 0] },
};

// UV a scatola: ogni cubo occupa 2*(p+l) x (p+a). Disposti a scaffali su una tela larga 128.
const LARGO = 128;
let ux = 0, uy = 0, riga = 0;
for (const cubo of CUBI) {
  const [l, a, p] = cubo[3].map(Math.ceil);
  const w = 2 * (p + l), h = p + a;
  if (ux + w > LARGO) { ux = 0; uy += riga; riga = 0; }
  cubo.uv = [ux, uy];
  ux += w; riga = Math.max(riga, h);
}
const ALTO = 2 ** Math.ceil(Math.log2(uy + riga));

// Quale faccia e quale punto della faccia c'è in un pixel della texture.
function faccia(x, y) {
  for (const c of CUBI) {
    const [u, v] = c.uv, [l, a, p] = c[3].map(Math.ceil);
    if (x < u || y < v || x >= u + 2 * (p + l) || y >= v + p + a) continue;
    const dx = x - u, dy = y - v;
    if (dy < p) {
      if (dx >= p && dx < p + l) return { c, f: "sopra", lx: dx - p, ly: dy };
      if (dx >= p + l && dx < p + 2 * l) return { c, f: "sotto", lx: dx - p - l, ly: dy };
      return null;
    }
    const ly = dy - p;
    if (dx < p) return { c, f: "destra", lx: dx, ly, a };
    if (dx < p + l) return { c, f: "fronte", lx: dx - p, ly, a };
    if (dx < 2 * p + l) return { c, f: "sinistra", lx: dx - p - l, ly, a };
    return { c, f: "retro", lx: dx - 2 * p - l, ly, a };
  }
  return null;
}

png(join(rp, "textures/entity/boia_scarti.png"), LARGO, ALTO, (x, y) => {
  const t = faccia(x, y);
  if (!t) return [0, 0, 0, 0];
  return [...t.c[4](x, y, t.f, t.lx, t.ly, t.a ?? 0), 255];
});

const ossa = Object.entries(OSSA).map(([name, o]) => ({
  name,
  ...(o.parent ? { parent: o.parent } : {}),
  pivot: o.pivot,
  cubes: CUBI.filter((c) => c[1] === name).map((c) => ({ origin: c[2], size: c[3], uv: c.uv })),
}));
const geo = {
  format_version: "1.12.0",
  "minecraft:geometry": [
    {
      description: { identifier: "geometry.coop.boia_scarti", texture_width: LARGO, texture_height: ALTO, visible_bounds_width: 3, visible_bounds_height: 3.5, visible_bounds_offset: [0, 1.5, 0] },
      bones: ossa,
    },
  ],
};
mkdirSync(join(rp, "models/entity"), { recursive: true });
writeFileSync(join(rp, "models/entity/boia_scarti.geo.json"), JSON.stringify(geo, null, 2) + "\n");

// ---------------------------------------------------------------------------------------------
// Icona del Braccio-spada (16x16): lama d'osso in diagonale (punta in alto a destra) che esce da un
// avambraccio mutato con vene viola; in basso a sinistra la mano chiusa.
// ---------------------------------------------------------------------------------------------
const ICONA = [
  "                ",
  "            oo  ",
  "           ollo ",
  "          olmdo ",
  "         olmdo  ",
  "        olmdo   ",
  "       olmdo    ",
  "   oo olmdo     ",
  "  oRRoomdo      ",
  "   oRrrdo       ",
  "    orvro       ",
  "   orrvRo       ",
  "  ovrrRo        ",
  " oppro o        ",
  " oppo           ",
  "  oo            ",
];
const TAVOLOZZA = {
  o: [34, 18, 26], l: [238, 232, 214], m: [204, 194, 168], d: [150, 138, 112],
  R: [176, 82, 96], r: [128, 40, 56], v: [120, 52, 160], p: [150, 146, 136],
};
png(join(rp, "textures/items/braccio_spada.png"), 16, 16, (x, y) => {
  const ch = ICONA[y][x];
  return ch === " " ? [0, 0, 0, 0] : [...TAVOLOZZA[ch], 255];
});
console.log(`Boia: texture ${LARGO}x${ALTO}, ${CUBI.length} cubi. Icona del Braccio-spada scritta.`);
