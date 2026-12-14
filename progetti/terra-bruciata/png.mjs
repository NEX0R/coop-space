// Aiuti comuni ai disegnatori di Terra Bruciata: PNG senza librerie, numeri "casuali" fissi, colori.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";

const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
const pezzo = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
// px(x, y) -> [r, g, b] o [r, g, b, a]. Con SCALA=8 nell'ambiente esce ingrandito (solo da guardare).
export function png(file, w0, h0, px0) {
  const k = Number(process.env.SCALA || 1), w = w0 * k, h = h0 * k;
  const righe = [];
  for (let y = 0; y < h; y++) {
    const r = [0];
    for (let x = 0; x < w; x++) { const c = px0(Math.floor(x / k), Math.floor(y / k)); r.push(c[0], c[1], c[2], c[3] ?? 255); }
    righe.push(Buffer.from(r));
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzo("IHDR", ihdr), pezzo("IDAT", deflateSync(Buffer.concat(righe))), pezzo("IEND", Buffer.alloc(0))]));
}
export const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
export const json = (file, d) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(d, null, 2) + "\n"); };
// Legge un catalogo JSON (o parte da `base`), lo cambia e lo riscrive.
export const aggiorna = (file, base, cambia) => { const d = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : base; cambia(d); json(file, d); };
