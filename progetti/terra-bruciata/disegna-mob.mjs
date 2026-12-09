// Mob di Terra Bruciata disegnati da codice (modello .geo.json + texture insieme: le UV vengono dagli stessi cubi).
// Parte generica presa da progetti/eclissi-viola/disegna-mob.mjs. Uso: node progetti/terra-bruciata/disegna-mob.mjs
// (con SCALA=8 davanti le texture escono ingrandite, da guardare; non caricarle così).
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

const rp = process.argv[2] || "addon/resource_packs/terra_bruciata_rp";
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

// Disegna un mob: cubi = [nome, osso, origine, misura, pittore]; ossa = { nome: { parent, pivot } }.
// geometrie = [{ id, radice, rotazioni }]: la stessa texture può servire più modelli (es. il mob vivo e il
// suo cadavere sdraiato, che ha un osso "radice" ruotato e le braccia in un'altra posa).
function disegnaMob({ nome, cubi, ossa, limiti, geometrie }) {
  // UV a scatola: ogni cubo occupa 2*(p+l) x (p+a). Disposti a scaffali su una tela larga 128.
  const LARGO = 128;
  let ux = 0, uy = 0, riga = 0;
  for (const cubo of cubi) {
    const [l, a, p] = cubo[3].map(Math.ceil);
    const w = 2 * (p + l), h = p + a;
    if (ux + w > LARGO) { ux = 0; uy += riga; riga = 0; }
    cubo.uv = [ux, uy];
    ux += w; riga = Math.max(riga, h);
  }
  const ALTO = 2 ** Math.ceil(Math.log2(uy + riga));

  // Quale faccia e quale punto della faccia c'è in un pixel della texture.
  function faccia(x, y) {
    for (const c of cubi) {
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

  png(join(rp, `textures/entity/${nome}.png`), LARGO, ALTO, (x, y) => {
    const t = faccia(x, y);
    if (!t) return [0, 0, 0, 0];
    return [...t.c[4](x, y, t.f, t.lx, t.ly, t.a ?? 0), 255];
  });

  const modelli = geometrie.map(({ id, radice, rotazioni = {} }) => {
    const bones = Object.entries(ossa).map(([name, o]) => ({
      name,
      ...(o.parent ? { parent: o.parent } : radice ? { parent: "radice" } : {}),
      pivot: o.pivot,
      ...(rotazioni[name] ? { rotation: rotazioni[name] } : {}),
      cubes: cubi.filter((c) => c[1] === name).map((c) => ({ origin: c[2], size: c[3], uv: c.uv })),
    }));
    if (radice) bones.unshift({ name: "radice", pivot: radice.pivot, rotation: radice.rotation });
    return { description: { identifier: id, texture_width: LARGO, texture_height: ALTO, ...limiti }, bones };
  });
  mkdirSync(join(rp, "models/entity"), { recursive: true });
  writeFileSync(join(rp, `models/entity/${nome}.geo.json`), JSON.stringify({ format_version: "1.12.0", "minecraft:geometry": modelli }, null, 2) + "\n");
  console.log(`${nome}: texture ${LARGO}x${ALTO}, ${cubi.length} cubi, ${modelli.length} modelli.`);
}

// ---------------------------------------------------------------------------------------------
// Infermiere golem di rame (regola 22): piccolo (un blocco), testa larga con naso e antenna da
// parafulmine come il golem di rame di Minecraft, ma nostro: rame lucido con qualche macchia verde,
// croce rossa su un riquadro bianco sul petto e sulla testa. Ossa con i nomi delle animazioni vanilla.
// ---------------------------------------------------------------------------------------------
const RAME = [[178, 98, 66], [214, 128, 86]];
const RAME_SCURO = [[132, 68, 46], [160, 86, 58]];
const VERDIGRIS = [[86, 150, 120], [110, 176, 140]];
const BIANCO = [[222, 222, 214], [240, 240, 232]];
const ROSSO = [200, 30, 34];

const rame = (x, y, scuro) => {
  let c = mix(...(scuro ? RAME_SCURO : RAME), hash(x, y, 31));
  if (hash(x >> 1, y >> 1, 32) > 0.9) c = mix(...VERDIGRIS, hash(x, y, 33));
  return c;
};
// Croce rossa 3x3 su un riquadro bianco 5x5, centrata in (cx, cy) della faccia.
const croce = (lx, ly, cx, cy) => {
  const dx = Math.abs(lx - cx), dy = Math.abs(ly - cy);
  if (dx > 2 || dy > 2) return null;
  if ((dx === 0 && dy <= 1) || (dy === 0 && dx <= 1)) return ROSSO;
  return mix(...BIANCO, 0.5);
};
const testa = (x, y, f, lx, ly) => {
  if (f === "fronte") {
    if (ly === 2 && (lx === 1 || lx === 2 || lx === 5 || lx === 6)) return [40, 26, 20]; // occhi
  }
  if (f === "sopra" && lx >= 2 && lx <= 6 && ly >= 2 && ly <= 6) return croce(lx, ly, 4, 4) ?? rame(x, y);
  return rame(x, y, f === "sotto");
};
const petto = (x, y, f, lx, ly) => (f === "fronte" ? croce(lx, ly, 4, 2) ?? rame(x, y) : rame(x, y, f === "sotto"));
const arto = (x, y, f) => rame(x, y, true);
const antenna = (x, y, f, lx, ly) => (ly <= 1 ? mix(...RAME, 0.9) : rame(x, y, true));

disegnaMob({
  nome: "golem_infermiere",
  cubi: [
    ["testa", "head", [-4, 10, -4], [8, 5, 8], testa],
    ["naso", "head", [-1, 10, -6], [2, 3, 2], arto],
    ["asta", "head", [-1, 15, -1], [2, 3, 2], arto],
    ["pomo", "head", [-2, 18, -2], [4, 2, 4], antenna],
    ["corpo", "body", [-4, 4, -2], [8, 6, 5], petto],
    ["braccio_d", "rightArm", [-6, 3, -1], [2, 7, 2], arto],
    ["braccio_s", "leftArm", [4, 3, -1], [2, 7, 2], arto],
    ["gamba_d", "rightLeg", [-3, 0, -1], [2, 4, 2], arto],
    ["gamba_s", "leftLeg", [1, 0, -1], [2, 4, 2], arto],
  ],
  ossa: {
    body: { pivot: [0, 10, 0] },
    head: { parent: "body", pivot: [0, 10, 0] },
    rightArm: { parent: "body", pivot: [-5, 9, 0] },
    leftArm: { parent: "body", pivot: [5, 9, 0] },
    rightLeg: { parent: "body", pivot: [-2, 4, 0] },
    leftLeg: { parent: "body", pivot: [2, 4, 0] },
  },
  limiti: { visible_bounds_width: 1.5, visible_bounds_height: 1.75, visible_bounds_offset: [0, 0.75, 0] },
  geometrie: [{ id: "geometry.coop.golem_infermiere" }],
});
