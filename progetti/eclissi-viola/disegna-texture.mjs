// Texture della Discarica (Eclissi Viola), disegnate da codice con un seme fisso: rilanciando escono uguali.
// Uso: node progetti/eclissi-viola/disegna-texture.mjs addon/resource_packs/eclissi_viola_rp/textures/blocks
// (con SCALA=12 davanti fa anteprime ingrandite da guardare)
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
const pezzo = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(file, w0, h0, px0) {
  const k = Number(process.env.SCALA || 1), w = w0 * k, h = h0 * k, px = (x, y) => px0(Math.floor(x / k), Math.floor(y / k));
  const righe = [];
  for (let y = 0; y < h; y++) { const r = [0]; for (let x = 0; x < w; x++) r.push(...px(x, y)); righe.push(Buffer.from(r)); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  writeFileSync(join(out, file), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzo("IHDR", ihdr), pezzo("IDAT", deflateSync(Buffer.concat(righe))), pezzo("IEND", Buffer.alloc(0))]));
}
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgba = (c) => [...c, 255];

// Ammasso di carne: rosso scuro-viola, venature chiare, pieghe scure, qualche osso.
png("ammasso_carne.png", 16, 16, (x, y) => {
  const n = hash(x, y, 1), v = Math.sin((x + y * 0.6) * 1.3 + hash(x >> 2, y >> 2, 2) * 4);
  let c = mix([92, 22, 34], [140, 40, 52], n);
  if (v > 0.85) c = [176, 82, 88];
  if (hash(x >> 1, y >> 1, 3) > 0.86) c = [52, 10, 22];
  if (hash(x, y >> 1, 4) > 0.95) c = [214, 200, 170];
  return rgba(c);
});
// Mucchio d'ossa: ossa corte che si incrociano (con le teste tonde) e un teschio, su fondo grigio-bruno.
const OSSA = [[1, 2, 6, 6], [9, 1, 14, 3], [2, 12, 8, 9], [10, 13, 15, 8], [6, 14, 11, 15], [0, 7, 3, 5]];
const suSegmento = (x, y, [x1, y1, x2, y2]) => {
  const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
};
png("mucchio_ossa.png", 16, 16, (x, y) => {
  let c = mix([54, 44, 40], [76, 62, 54], hash(x, y, 5));
  for (const o of OSSA) {
    const d = suSegmento(x, y, o), testa = Math.min(Math.hypot(x - o[0], y - o[1]), Math.hypot(x - o[2], y - o[3]));
    if (d < 0.75 || testa < 1.1) c = mix([190, 180, 156], [226, 218, 196], hash(x, y, 6));
  }
  const teschio = (x - 9) ** 2 + (y - 7) ** 2 < 6;
  if (teschio) c = [222, 214, 192];
  if (teschio && (x === 8 || x === 10) && y === 7) c = [30, 24, 22];
  if (teschio && x === 9 && y === 9) c = [60, 50, 44];
  return rgba(c);
});
// Cadavere mutato (32x32): 4 quadranti. 0,0 pelle grigio-verde con vene viola; 16,0 lama d'osso;
// 0,16 carne lacerata; 16,16 stracci scuri.
png("cadavere_mutato.png", 32, 32, (x, y) => {
  const qx = x >> 4, qy = y >> 4, lx = x & 15, ly = y & 15, n = hash(x, y, 8);
  let c;
  if (qx === 0 && qy === 0) {
    c = mix([110, 118, 104], [132, 140, 122], n);
    if (Math.abs(Math.sin(lx * 0.9 + ly * 0.3) * 4 + 8 - ly) < 0.7) c = [96, 54, 120];
    if (hash(lx >> 1, ly >> 1, 9) > 0.9) c = [80, 30, 40];
  } else if (qx === 1 && qy === 0) {
    c = mix([196, 190, 172], [232, 228, 214], ly / 15);
    if (lx === 0 || lx === 15) c = [150, 142, 124];
    if (hash(lx, ly, 10) > 0.9) c = [120, 30, 40];
  } else if (qx === 0) {
    c = mix([120, 20, 30], [168, 48, 56], n);
    if (hash(lx >> 1, ly, 11) > 0.8) c = [70, 8, 18];
  } else {
    c = mix([34, 28, 36], [52, 44, 54], n);
    if (hash(lx, ly >> 2, 12) > 0.85) c = [70, 22, 30];
  }
  return rgba(c);
});
// Altare di carne (regola 24): lati di carne pulsante con costole d'ossa, sopra una conca con un cuore viola.
png("altare_carne_lato.png", 16, 16, (x, y) => {
  const n = hash(x, y, 20);
  let c = mix([92, 14, 30], [140, 34, 52], n);
  if (x % 5 === 2 && y > 2 && y < 14) c = mix([206, 198, 178], [232, 226, 210], n); // costole
  if (y <= 1 || y >= 14) c = mix([60, 40, 48], [84, 60, 66], n); // bordi d'osso scuro
  if (Math.abs(Math.sin(x * 0.7) * 3 + 8 - y) < 0.6 && x % 5 !== 2) c = [130, 60, 170]; // vena viola
  return rgba(c);
});
png("altare_carne_sopra.png", 16, 16, (x, y) => {
  const d = Math.hypot(x - 7.5, y - 7.5), n = hash(x, y, 21);
  let c = mix([206, 198, 178], [232, 226, 210], n); // anello d'ossa
  if (d < 6) c = mix([70, 10, 24], [110, 22, 40], n); // conca di carne
  if (d < 3.2) c = mix([150, 70, 210], [196, 120, 250], n); // il cuore viola
  if (d < 1.4) c = [240, 200, 255];
  return rgba(c);
});
// Fucina di carne (regola 37): pietra nera con una bocca di brace, sopra la carne che ribolle su una griglia d'osso.
png("fucina_carne_lato.png", 16, 16, (x, y) => {
  const n = hash(x, y, 30), bocca = Math.hypot((x - 7.5) / 5, (y - 10) / 4);
  if (bocca < 0.55) return rgba(mix([255, 150, 40], [255, 214, 110], n));
  if (bocca < 0.85) return rgba(mix([176, 44, 20], [220, 84, 28], n));
  if (bocca < 1.15) return rgba(mix([206, 198, 178], [232, 226, 210], n)); // denti d'osso intorno alla bocca
  if (y < 3) return rgba(mix([110, 22, 40], [150, 40, 56], n));
  return rgba(y % 5 === 2 || (x + (y > 7 ? 4 : 0)) % 8 === 0 ? [26, 22, 30] : mix([44, 38, 48], [62, 54, 66], n));
});
png("fucina_carne_sopra.png", 16, 16, (x, y) => {
  const n = hash(x, y, 31), bordo = Math.min(x, y, 15 - x, 15 - y);
  if (bordo < 2) return rgba(mix([44, 38, 48], [62, 54, 66], n));
  if (x % 4 === 0 || y % 4 === 0) return rgba(mix([190, 182, 160], [226, 218, 196], n)); // griglia
  return rgba(n > 0.6 ? [255, 160, 60] : mix([170, 36, 24], [214, 78, 34], n));
});
// Ricordo degli Scarti (regola 38): a sinistra osso per lo zoccolo, a destra cristallo viola.
png("ricordo.png", 16, 16, (x, y) => {
  const n = hash(x, y, 32);
  if (x < 9) return rgba(n > 0.85 ? [150, 138, 112] : mix([204, 194, 168], [232, 226, 210], n));
  return rgba(x - y === 9 || n > 0.85 ? [244, 220, 255] : mix([140, 70, 210], [196, 130, 250], n));
});
// Velo di un varco acceso: viola che scorre, 8 fotogrammi uno sotto l'altro (flipbook_textures.json). Continua da un
// blocco all'altro in tutte le direzioni, e dall'ultimo fotogramma al primo.
png("velo.png", 16, 16 * 8, (x, y0) => {
  const y = y0 % 16, t = (Math.floor(y0 / 16) / 8) * 2 * Math.PI, g = (v) => (v / 16) * 2 * Math.PI;
  const onda = Math.sin(g(x) + 1.6 * Math.sin(g(y) + t)) + Math.sin(g(y) * 2 - t + 1.2 * Math.sin(g(x) + t));
  const v = Math.round(((onda + 2) / 4) * 5) / 5; // sei toni, da pixel art
  return [...mix([52, 12, 104], [206, 134, 255], v), Math.round(150 + 80 * v)];
});
console.log("ok");
