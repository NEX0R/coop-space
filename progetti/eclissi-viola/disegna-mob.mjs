// Mob di Eclissi Viola (Boia degli Scarti, Mutato e il suo cadavere), icone del Braccio-spada e del Braccio-mannaia, sole eclissato, disegnati da
// codice con un seme fisso. Per ogni mob scrive insieme il modello (.geo.json) e la texture: le coordinate UV
// vengono dallo stesso elenco di cubi, così combaciano sempre. Il Braccio-spada del Mutato e l'icona usano la
// stessa tavolozza, così il braccio sul cadavere è la stessa spada che si raccoglie.
// Uso: node progetti/eclissi-viola/disegna-mob.mjs addon/resource_packs/eclissi_viola_rp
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

// Disegna un mob: cubi = [nome, osso, origine, misura, pittore]; ossa = { nome: { parent, pivot } }.
// geometrie = [{ id, radice, rotazioni }]: la stessa texture può servire più modelli (es. il mob vivo e il
// suo cadavere sdraiato, che ha un osso "radice" ruotato e le braccia in un'altra posa).
function disegnaMob({ nome, cubi, ossa, limiti, geometrie, cartella = "entity", tinte = {} }) {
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

  png(join(rp, `textures/${cartella}/${nome}.png`), LARGO, ALTO, (x, y) => {
    const t = faccia(x, y);
    if (!t) return [0, 0, 0, 0];
    return [...t.c[4](x, y, t.f, t.lx, t.ly, t.a ?? 0), 255];
  });
  // Varianti di colore della stessa texture (es. Bruto e Sentinella del Mutato, regola 26).
  for (const [suffisso, tinta] of Object.entries(tinte)) {
    png(join(rp, `textures/${cartella}/${nome}_${suffisso}.png`), LARGO, ALTO, (x, y) => {
      const t = faccia(x, y);
      if (!t) return [0, 0, 0, 0];
      return [...tinta(t.c[4](x, y, t.f, t.lx, t.ly, t.a ?? 0), t.c[0]), 255];
    });
  }

  const modelli = geometrie.map(({ id, radice, rotazioni = {} }) => {
    const bones = Object.entries(ossa).map(([name, o]) => ({
      name,
      ...(o.parent ? { parent: o.parent } : radice ? { parent: "radice" } : {}),
      ...(o.binding ? { binding: o.binding } : {}),
      pivot: o.pivot,
      ...(rotazioni[name] ? { rotation: rotazioni[name] } : {}),
      cubes: cubi.filter((c) => c[1] === name).map((c) => ({ origin: c[2], size: c[3], uv: c.uv })),
    }));
    if (radice) bones.unshift({ name: "radice", pivot: radice.pivot, rotation: radice.rotation });
    return { description: { identifier: id, texture_width: LARGO, texture_height: ALTO, ...limiti }, bones };
  });
  mkdirSync(join(rp, `models/${cartella}`), { recursive: true });
  writeFileSync(join(rp, `models/${cartella}/${nome}.geo.json`), JSON.stringify({ format_version: "1.12.0", "minecraft:geometry": modelli }, null, 2) + "\n");
  console.log(`${nome}: texture ${LARGO}x${ALTO}, ${cubi.length} cubi, ${modelli.length} modelli.`);
}

// Un corpo sdraiato, alto `alto` da terra e con il centro (a `meta` dai piedi) sul punto dell'entità: è quello che
// si colpisce. Girando intorno ai piedi il petto finiva a un blocco di distanza, fuori dalla zona sensibile (24/12).
const sdraiato = (alto, meta, prono) => ({ pivot: [0, (alto + meta) / 2, ((meta - alto) / 2) * (prono ? 1 : -1)], rotation: [prono ? 90 : -90, 0, 0] });
const OSSA_UMANOIDE = (y, braccio, gamba) => ({
  body: { pivot: [0, y, 0] },
  head: { parent: "body", pivot: [0, y, 0] },
  rightArm: { parent: "body", pivot: [-braccio, y - 2, 0] },
  leftArm: { parent: "body", pivot: [braccio, y - 2, 0] },
  rightLeg: { parent: "body", pivot: [-gamba, 12, 0] },
  leftLeg: { parent: "body", pivot: [gamba, 12, 0] },
});

// ---------------------------------------------------------------------------------------------
// Boia degli Scarti: corpo da umanoide grosso (ossa con i nomi delle animazioni vanilla), cappuccio
// da boia con due fori viola, grembiule sporco di sangue, braccia pallide ricucite; l'avambraccio destro è la mannaia.
// ---------------------------------------------------------------------------------------------
const PELLE = [[150, 146, 136], [178, 172, 160]];
const CAPPUCCIO = [[26, 20, 30], [44, 34, 50]];
const GREMBIULE = [[108, 92, 70], [132, 114, 88]];
const SANGUE = [[96, 14, 26], [130, 24, 36]];
const CALZONI = [[42, 36, 34], [58, 50, 46]];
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
// Braccio-mannaia (regola 17): tendini scoperti dove la carne diventa osso, lama d'osso annerito con vene viola
// e il filo chiaro e scheggiato in fondo (la parte che colpisce, quando il Boia abbatte il braccio).
const OSSO_NERO = [[92, 82, 90], [126, 114, 118]];
const VENA = [150, 70, 210];
const tendini = (x, y, faccia, lx, ly) => {
  if ((lx + (ly >> 1)) % 3 === 0) return mix([206, 190, 170], [232, 220, 200], hash(x, y, 25)); // fasci chiari
  return mix(...SANGUE, hash(x, y, 26) * 0.7 + 0.3);
};
const lamaNera = (x, y, faccia, lx, ly, a) => {
  if (faccia === "sotto" || (a > 4 && ly >= a - 2)) return hash(x, y, 27) > 0.25 ? [196, 188, 178] : [120, 110, 104]; // filo scheggiato
  let c = mix(...OSSO_NERO, hash(x, y, 28));
  if (a > 4 && (lx * 2 + ly) % 7 === 0 && hash(x >> 1, y, 29) > 0.3) c = VENA; // vene viola di sbieco
  return c;
};

disegnaMob({
  nome: "boia_scarti",
  cubi: [
    ["testa", "head", [-4, 26, -4], [8, 8, 8], cappuccio],
    ["punta", "head", [-2, 34, -2], [4, 2, 4], cappuccio],
    ["busto", "body", [-5, 12, -3], [10, 14, 6], corpo],
    ["grembiule", "body", [-4, 5, -3.5], [8, 18, 1], grembiule],
    ["braccio_d", "rightArm", [-9, 17, -2.5], [4, 9, 5], pelle],
    ["tendini_d", "rightArm", [-9.5, 11, -3], [5, 6, 6], tendini],
    ["braccio_s", "leftArm", [5, 11, -2.5], [4, 15, 5], pelle],
    ["gamba_d", "rightLeg", [-5, 0, -2.5], [5, 12, 5], calzoni],
    ["gamba_s", "leftLeg", [0, 0, -2.5], [5, 12, 5], calzoni],
    // Regola 17 (23/12): niente manico, l'avambraccio destro si allarga in una lama d'osso annerito.
    ["polso_d", "rightArm", [-8.5, 9, -3.5], [3, 3, 7], lamaNera],
    ["mannaia", "rightArm", [-7.75, 0, -6], [1.5, 10, 11], lamaNera],
    ["spina_1", "rightArm", [-7.5, 8, 4], [1, 2, 1.5], lamaNera],
    ["spina_2", "rightArm", [-7.5, 3, 4], [1, 2, 1.5], lamaNera],
  ],
  ossa: { ...OSSA_UMANOIDE(26, 7, 2.5), head: { parent: "body", pivot: [0, 26, 0] } },
  limiti: { visible_bounds_width: 3, visible_bounds_height: 3.5, visible_bounds_offset: [0, 1.5, 0] },
  geometrie: [{ id: "geometry.coop.boia_scarti" }],
});

// ---------------------------------------------------------------------------------------------
// Braccio-spada: avambraccio di carne viva (rosso, vene viola) che finisce in una lama d'osso.
// Stessi colori nell'icona e sulle braccia del Mutato.
// ---------------------------------------------------------------------------------------------
const TAVOLOZZA = {
  o: [34, 18, 26], l: [238, 232, 214], m: [204, 194, 168], d: [150, 138, 112],
  R: [176, 82, 96], r: [128, 40, 56], v: [120, 52, 160], s: [70, 12, 24],
};
const muscolo = (x, y, faccia, lx, ly) => {
  let c = mix(TAVOLOZZA.r, TAVOLOZZA.R, hash(x, y, 31));
  if ((lx + ly) % 4 === 0 && hash(x, y >> 1, 32) > 0.35) c = TAVOLOZZA.v; // vene viola di sbieco
  return c;
};
const lamaOsso = (x, y, faccia, lx, ly, a) => {
  // Sopra e lungo il filo (la riga in alto delle facce di lato) è chiara; scende al grigio-osso in basso.
  if (faccia === "sopra") return TAVOLOZZA.l;
  if (faccia === "sotto") return TAVOLOZZA.d;
  if (ly === 0) return TAVOLOZZA.l;
  if (ly >= a - 1) return TAVOLOZZA.d;
  return hash(x, y, 33) > 0.8 ? TAVOLOZZA.d : TAVOLOZZA.m;
};
const attaccatura = (x, y) => (hash(x, y, 34) > 0.5 ? TAVOLOZZA.d : TAVOLOZZA.m);

// ---------------------------------------------------------------------------------------------
// Mutato: umanoide magro e curvo, pelle grigio-viola con vene, costole che sporgono, occhi viola, bocca
// da cui escono denti; al posto delle mani due Braccia-spada puntate avanti. Il corpo a terra (chi si
// uccide) è lo stesso modello caduto a faccia in giù, con le lame distese lungo i fianchi: non deve somigliare al
// cadavere dell'inizio che dà il Braccio-spada (Nexor, 24/12).
// ---------------------------------------------------------------------------------------------
const PELLE_M = [[106, 98, 112], [134, 124, 134]];
const pelleM = (x, y) => {
  let c = mix(...PELLE_M, hash(x, y, 41));
  if (hash(x, y >> 1, 42) > 0.88) c = TAVOLOZZA.v;
  else if (hash(x >> 1, y >> 1, 43) > 0.93) c = mix(...SANGUE, hash(x, y, 44));
  return c;
};
const testaM = (x, y, faccia, lx, ly) => {
  if (faccia === "fronte") {
    if (ly === 2 && (lx === 1 || lx === 5)) return [200, 120, 255]; // occhi
    if (ly === 2 && (lx === 2 || lx === 4)) return [120, 40, 170];
    if (ly >= 4 && ly <= 6 && lx >= 1 && lx <= 5) return ly === 5 ? TAVOLOZZA.s : (lx % 2 ? TAVOLOZZA.l : TAVOLOZZA.s); // bocca e denti
  }
  return pelleM(x, y);
};
const bustoM = (x, y, faccia, lx, ly) => {
  if (faccia === "fronte" && ly % 2 === 1 && ly < 8 && lx >= 1 && lx <= 6 && lx !== 3 && lx !== 4) return mix(...OSSO, hash(x, y, 45)); // costole
  return pelleM(x, y);
};
const spina = (x, y) => mix(...OSSO, hash(x, y, 46));

const ossaMutato = {
  ...OSSA_UMANOIDE(25, 5.5, 2),
  lama_d: { parent: "rightArm", pivot: [-5.5, 11, 0] },
  lama_s: { parent: "leftArm", pivot: [5.5, 11, 0] },
  // Solo la parte d'osso: nel corpo a terra si piega e si distende.
  filo_d: { parent: "lama_d", pivot: [-5.5, 12.5, 0] },
  filo_s: { parent: "lama_s", pivot: [5.5, 12.5, 0] },
};
disegnaMob({
  nome: "mutato",
  // Regola 26: il Bruto è più rosso e scuro (carne gonfia), la Sentinella pallida e giallastra.
  tinte: {
    bruto: ([r, g, b]) => [Math.min(255, Math.round(r * 1.1 + 30)), Math.round(g * 0.6), Math.round(b * 0.6)],
    sentinella: ([r, g, b]) => [Math.round((r + 190) / 2), Math.round((g + 176) / 2), Math.round((b + 110) / 2)],
  },
  cubi: [
    ["testa", "head", [-3.5, 25, -5], [7, 7, 7], testaM],
    ["busto", "body", [-4, 13, -2], [8, 12, 4], bustoM],
    ["spina", "body", [-1, 15, 2], [2, 9, 1], spina],
    ["omero_d", "rightArm", [-7, 17, -1.5], [3, 7, 3], pelleM],
    ["omero_s", "leftArm", [4, 17, -1.5], [3, 7, 3], pelleM],
    ["avambraccio_d", "lama_d", [-7.5, 10, -2], [4, 7, 4], muscolo],
    ["avambraccio_s", "lama_s", [3.5, 10, -2], [4, 7, 4], muscolo],
    ["attacco_d", "filo_d", [-6.5, 10.5, -5], [2, 3, 3], attaccatura],
    ["attacco_s", "filo_s", [4.5, 10.5, -5], [2, 3, 3], attaccatura],
    ["filo_d", "filo_d", [-6, 11, -16], [1, 3, 11], lamaOsso],
    ["filo_s", "filo_s", [5, 11, -16], [1, 3, 11], lamaOsso],
    ["punta_d", "filo_d", [-6, 12, -19], [1, 1, 3], lamaOsso],
    ["punta_s", "filo_s", [5, 12, -19], [1, 1, 3], lamaOsso],
    ["gamba_d", "rightLeg", [-3.5, 0, -1.5], [3, 13, 3], pelleM],
    ["gamba_s", "leftLeg", [0.5, 0, -1.5], [3, 13, 3], pelleM],
  ],
  ossa: ossaMutato,
  limiti: { visible_bounds_width: 3, visible_bounds_height: 3, visible_bounds_offset: [0, 1.25, 0] },
  geometrie: [
    { id: "geometry.coop.mutato" },
    {
      // Caduto a faccia in giù: tutto ruota intorno a un punto vicino a terra, testa di lato, braccia aperte.
      id: "geometry.coop.mutato_corpo",
      radice: sdraiato(2, 16, true),
      rotazioni: { head: [0, 90, 0], rightArm: [0, 0, 35], leftArm: [0, 0, -55], filo_d: [90, 0, 0], filo_s: [90, 0, 0], rightLeg: [0, 0, 10], leftLeg: [0, 0, -14] },
    },
  ],
});

// ---------------------------------------------------------------------------------------------
// Icona del Braccio-spada (16x16): la lama d'osso in diagonale (punta in alto a destra) che esce
// dall'avambraccio strappato (in basso a sinistra, carne rossa con vene viola e lo strappo scuro).
// ---------------------------------------------------------------------------------------------
const ICONA = [
  "                ",
  "            oo  ",
  "           ollo ",
  "          olmdo ",
  "         olmdo  ",
  "        olmdo   ",
  "       olmdo    ",
  "    o olmdo     ",
  "   omoomdo      ",
  "   oRrrdo       ",
  "   orvRro       ",
  "  oRrvRo        ",
  " orRrvro        ",
  " ossRro         ",
  " osso           ",
  "  oo            ",
];
png(join(rp, "textures/items/braccio_spada.png"), 16, 16, (x, y) => {
  const ch = ICONA[y][x];
  return ch === " " ? [0, 0, 0, 0] : [...TAVOLOZZA[ch], 255];
});
console.log("Icona del Braccio-spada scritta.");

// Icona del Grumo di sangue (regola 29): un grumo rosso scuro che pulsa, con un riflesso e una vena viola.
const GRUMO = [
  "                ",
  "                ",
  "      dddd      ",
  "    ddrrrrdd    ",
  "   drrrrrrrrd   ",
  "   drrbbrrrrd   ",
  "  drrbbrrrrrrd  ",
  "  drrrrrrvrrrd  ",
  "  drrrrrvrrrrd  ",
  "  drrrrvrrrrrd  ",
  "   drrrvrrrrd   ",
  "   drrrrrrrrd   ",
  "    ddrrrrdd    ",
  "      dddd      ",
  "                ",
  "                ",
];
const COLORI_GRUMO = { d: [70, 6, 16], r: [150, 20, 34], b: [235, 120, 130], v: [130, 60, 180] };
png(join(rp, "textures/items/grumo_sangue.png"), 16, 16, (x, y) => {
  const ch = GRUMO[y][x];
  return ch === " " ? [0, 0, 0, 0] : [...COLORI_GRUMO[ch], 255];
});
console.log("Icona del Grumo di sangue scritta.");

// ---------------------------------------------------------------------------------------------
// Icona del Braccio-mannaia (16x16, regola 17): l'avambraccio strappato (in basso, carne con i tendini e lo
// strappo scuro) che si allarga in una lama d'osso annerito, con il filo chiaro a sinistra e le vene viola.
// Stessi colori della mannaia nel modello del Boia.
// ---------------------------------------------------------------------------------------------
const TAVOLOZZA_MANNAIA = {
  o: [26, 18, 24], // contorno
  f: [200, 192, 182], // filo
  B: OSSO_NERO[0],
  b: OSSO_NERO[1],
  v: VENA,
  t: [226, 214, 194], // tendini
  R: SANGUE[1],
  r: SANGUE[0],
  s: [40, 8, 16], // lo strappo
};
// In diagonale come tutte le armi (guide/armi-in-mano.md): u = quanto si è avanti dall'impugnatura (in basso a
// sinistra) alla punta (in alto a destra), v = di lato (negativo = verso il filo, in alto a sinistra). Fino al 24/12
// era disegnata dritta, e in mano stava storta di 45 gradi.
const pezzoMannaia = (x, y) => {
  const u = (x + 15 - y) / 2;
  const v = (x - (15 - y)) / 2;
  if (u >= 7.5 && u <= 13 && v >= -3.5 && v <= 1.5 && u - v <= 15.5) return v <= -3 ? "f" : Math.abs(v + 1 - Math.sin(u * 1.1)) < 0.4 ? "v" : hash(x, y, 51) > 0.6 ? "b" : "B"; // la lama
  if (u >= 1 && u < 7.5 && Math.abs(v) <= 1.5) return u < 2 ? "s" : u >= 6 && (x + y) % 2 ? "t" : Math.abs(v) < 0.3 && u < 5 ? "v" : hash(x, y, 52) > 0.45 ? "R" : "r"; // l'avambraccio
  return " ";
};
png(join(rp, "textures/items/mannaia_boia.png"), 16, 16, (x, y) => {
  let ch = pezzoMannaia(x, y);
  if (ch === " " && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => pezzoMannaia(x + a, y + b) !== " ")) ch = "o"; // contorno
  return ch === " " ? [0, 0, 0, 0] : [...TAVOLOZZA_MANNAIA[ch], 255];
});
console.log("Icona del Braccio-mannaia scritta.");

// ---------------------------------------------------------------------------------------------
// Sole eclissato (32x32, sostituisce textures/environment/sun.png): disco nero con un anello viola che
// sfuma verso l'esterno. Il gioco disegna il sole sommando la luce, quindi il nero sparisce e resta l'anello.
// ---------------------------------------------------------------------------------------------
png(join(rp, "textures/environment/sun.png"), 32, 32, (x, y) => {
  const d = Math.hypot(x - 15.5, y - 15.5);
  if (d < 7.5) return [0, 0, 0, 255];
  const anello = Math.max(0, 1 - Math.abs(d - 8.5) / 1.5); // il bordo acceso
  const alone = Math.max(0, 1 - (d - 8.5) / 7) * 0.55; // la corona che sfuma
  const t = Math.min(1, Math.max(anello, d > 8.5 ? alone : 0));
  return [Math.round(200 * t), Math.round(110 * t), Math.round(255 * t), 255];
});
console.log("Sole eclissato scritto.");

// ---------------------------------------------------------------------------------------------
// 24/12 (regole 36, 39 e 41): Sputatore, Strisciante, Custode, manichino e scheggia d'osso.
// ---------------------------------------------------------------------------------------------
// Sputatore: gonfio e verdastro, gola a sacca piena di schegge, bocca spalancata, braccia sottili.
const PELLE_S = [[104, 112, 84], [136, 142, 104]];
const pelleS = (x, y) => (hash(x, y >> 1, 62) > 0.9 ? TAVOLOZZA.v : hash(x >> 1, y >> 1, 63) > 0.92 ? [92, 60, 48] : mix(...PELLE_S, hash(x, y, 61)));
const testaS = (x, y, faccia, lx, ly) => {
  if (faccia === "fronte") {
    if (ly === 1 && (lx === 1 || lx === 6)) return [214, 235, 120]; // occhi
    if (ly >= 3 && lx >= 1 && lx <= 6) return ly === 3 || ly === 7 ? (lx % 2 ? TAVOLOZZA.l : TAVOLOZZA.s) : [30, 8, 16]; // la bocca
  }
  return pelleS(x, y);
};
const sacca = (x, y, faccia, lx, ly) => (hash(x, y, 64) > 0.8 ? TAVOLOZZA.l : (lx + ly) % 4 === 0 ? [150, 60, 70] : mix([176, 104, 96], [204, 140, 118], hash(x, y, 65)));
disegnaMob({
  nome: "sputatore",
  cubi: [
    ["testa", "head", [-4, 24, -6], [8, 8, 8], testaS],
    ["sacca", "head", [-3, 20, -6], [6, 4, 5], sacca],
    ["busto", "body", [-5, 12, -3], [10, 12, 7], pelleS],
    ["pancia", "body", [-4, 12, -5], [8, 7, 2], sacca],
    ["spine_1", "body", [-3, 18, 4], [1, 5, 3], spina],
    ["spine_2", "body", [2, 16, 4], [1, 6, 3], spina],
    ["braccio_d", "rightArm", [-7, 11, -1], [2, 12, 2], pelleS],
    ["braccio_s", "leftArm", [5, 11, -1], [2, 12, 2], pelleS],
    ["gamba_d", "rightLeg", [-4.5, 0, -2], [4, 12, 4], pelleS],
    ["gamba_s", "leftLeg", [0.5, 0, -2], [4, 12, 4], pelleS],
  ],
  ossa: { ...OSSA_UMANOIDE(24, 6, 2.5) },
  limiti: { visible_bounds_width: 3, visible_bounds_height: 3, visible_bounds_offset: [0, 1.25, 0] },
  geometrie: [
    { id: "geometry.coop.sputatore" },
    // Morto: sulla schiena, con la sacca all'aria e le spine piantate a terra.
    { id: "geometry.coop.sputatore_corpo", radice: sdraiato(3.5, 16, false), rotazioni: { head: [0, 0, 20], rightArm: [0, 0, 70], leftArm: [0, 0, -45], rightLeg: [0, 0, 12], leftLeg: [0, 0, -16] } },
  ],
});
// ---------------------------------------------------------------------------------------------
// Gli Scarti morti della radura (regole 10 e 43): umani di cui la trasformazione è riuscita a metà. Metà pelle umana
// e capelli, vestiti da prigioniero a brandelli; l'altra metà grigio-viola come i Mutati, con le vene, un occhio
// viola, le costole di fuori e il braccio gonfio con gli artigli. Tre aspetti (0-2) in tre pose; lo 0 può avere le
// Braccia-spada al posto delle mani (ossa lama_* e mano_*: le accende il render controller), con le lame verso
// l'alto, così si trova.
// ---------------------------------------------------------------------------------------------
const SCARTI = [
  { pelle: [[198, 158, 130], [214, 176, 148]], capelli: [[58, 40, 28], [78, 56, 38]], meta: "sinistra", iride: [70, 110, 150] },
  { pelle: [[140, 98, 74], [160, 116, 90]], capelli: [[24, 20, 22], [42, 36, 38]], meta: "destra", iride: [84, 56, 34] },
  { pelle: [[186, 152, 134], [204, 170, 150]], capelli: [[140, 104, 60], [166, 126, 76]], meta: "sinistra", iride: [70, 120, 80] },
];
const STRACCI = [[104, 94, 78], [126, 114, 96]];
SCARTI.forEach(({ pelle, capelli: chioma, meta, iride }, n) => {
  const umana = (x, y) => (hash(x >> 1, y >> 1, 101 + n) > 0.94 ? mix(...SANGUE, hash(x, y, 102)) : mix(...pelle, hash(x, y, 103)));
  // Il pixel sta nella metà trasformata? Confine irregolare in mezzo alle facce davanti, dietro, sopra e sotto.
  const mutata = (faccia, lx, ly, largo) => {
    if (faccia === "destra" || faccia === "sinistra") return faccia === meta;
    const versoSinistra = faccia === "retro" ? largo - 1 - lx : lx;
    const q = meta === "sinistra" ? versoSinistra : largo - 1 - versoSinistra;
    return q + (hash(ly, 7, 104 + n) > 0.5 ? 1 : 0) >= largo / 2;
  };
  const testaU = (x, y, faccia, lx, ly) => {
    const m = mutata(faccia, lx, ly, 8);
    if (faccia === "fronte") {
      if (ly === 4 && (lx === 1 || lx === 6)) return m ? [120, 40, 170] : [236, 232, 226];
      if (ly === 4 && (lx === 2 || lx === 5)) return m ? [200, 120, 255] : iride;
      if (ly === 6 && lx >= 2 && lx <= 5) return m ? (lx % 2 ? TAVOLOZZA.l : TAVOLOZZA.s) : [120, 60, 58];
      if (ly < 2 && !m) return mix(...chioma, hash(x, y, 105));
    } else if (!m && faccia !== "sotto" && (faccia !== "sopra" ? ly < 5 : true)) return mix(...chioma, hash(x, y >> 1, 105));
    return m ? pelleM(x, y) : umana(x, y);
  };
  const bustoU = (x, y, faccia, lx, ly) => {
    const m = mutata(faccia, lx, ly, 8);
    if (m && faccia === "fronte" && ly % 2 === 1 && ly < 9) return mix(...OSSO, hash(x, y, 45)); // costole scoperte
    if (hash(lx >> 1, ly >> 1, 106 + n) > (m ? 0.45 : 0.88)) return m ? pelleM(x, y) : umana(x, y); // strappi
    return hash(x, y, 107) > 0.93 ? mix(...SANGUE, hash(x, y, 108)) : mix(...STRACCI, hash(x, y, 109));
  };
  const braccio = (lato) => (x, y, faccia, lx, ly) => (lato === meta ? pelleM(x, y) : ly < 3 ? mix(...STRACCI, hash(x, y, 110)) : umana(x, y));
  const mano = (lato) => (lato === meta ? (x, y) => (hash(x, y >> 1, 111) > 0.75 ? TAVOLOZZA.v : mix(...PELLE_M, hash(x, y, 112))) : umana);
  const gamba = (lato) => (x, y, faccia, lx, ly) => {
    if (ly < 7 + Math.floor(hash(lx, 3, 113 + n) * 3)) return hash(x, y, 114) > 0.94 ? mix(...SANGUE, hash(x, y, 115)) : mix(...STRACCI, hash(x, y, 116) * 0.6);
    return lato === meta ? pelleM(x, y) : umana(x, y);
  };
  const k = meta === "sinistra" ? 1 : -1; // da che parte sta la metà trasformata
  const lato = k > 0 ? "s" : "d";
  const dito = (i) => [`artiglio_${i}`, `mano_${lato}`, [(k > 0 ? 4.5 : -7.5) + i * 1.25, 9, -1], [0.75, 3, 1], lamaOsso];
  const armato = n === 0 ? [
    ["avambraccio_d", "lama_d", [-8, 11, -2], [4, 7, 4], muscolo],
    ["avambraccio_s", "lama_s", [4, 11, -2], [4, 7, 4], muscolo],
    ["attacco_d", "lama_d", [-7, 11.5, -5], [2, 3, 3], attaccatura],
    ["attacco_s", "lama_s", [5, 11.5, -5], [2, 3, 3], attaccatura],
    ["filo_d", "lama_d", [-6.5, 12, -16], [1, 3, 11], lamaOsso],
    ["filo_s", "lama_s", [5.5, 12, -16], [1, 3, 11], lamaOsso],
    ["punta_d", "lama_d", [-6.5, 13, -19], [1, 1, 3], lamaOsso],
    ["punta_s", "lama_s", [5.5, 13, -19], [1, 1, 3], lamaOsso],
  ] : [];
  disegnaMob({
    nome: `scarto_${n}`,
    cubi: [
      ["testa", "head", [-4, 24, -6], [8, 8, 8], testaU],
      ["corno", "head", [k > 0 ? 1.5 : -3.5, 31, -4], [2, 3, 2], spina],
      ["busto", "body", [-4, 12, -2], [8, 12, 4], bustoU],
      ["costole", "body", [k > 0 ? 0.5 : -3.5, 16, -2.75], [3, 6, 1], (x, y, faccia, lx, ly) => (ly % 2 ? TAVOLOZZA.s : mix(...OSSO, hash(x, y, 117)))],
      ["spalla", k > 0 ? "leftArm" : "rightArm", [k > 0 ? 3.5 : -8.5, 20, -2.5], [5, 5, 5], pelleM],
      ["omero_d", "rightArm", [-8, 18, -2], [4, 6, 4], braccio("destra")],
      ["omero_s", "leftArm", [4, 18, -2], [4, 6, 4], braccio("sinistra")],
      ["mano_d", "mano_d", [-8, 12, -2], [4, 6, 4], mano("destra")],
      ["mano_s", "mano_s", [4, 12, -2], [4, 6, 4], mano("sinistra")],
      ...[0, 1, 2].map(dito),
      ["gamba_d", "rightLeg", [-4, 0, -2], [4, 12, 4], gamba("destra")],
      ["gamba_s", "leftLeg", [0, 0, -2], [4, 12, 4], gamba("sinistra")],
      ...armato,
    ],
    ossa: {
      ...OSSA_UMANOIDE(24, 6, 2),
      mano_d: { parent: "rightArm", pivot: [-6, 18, 0] },
      mano_s: { parent: "leftArm", pivot: [6, 18, 0] },
      ...(n === 0 ? { lama_d: { parent: "rightArm", pivot: [-6, 18, 0] }, lama_s: { parent: "leftArm", pivot: [6, 18, 0] } } : {}),
    },
    limiti: { visible_bounds_width: 4, visible_bounds_height: 3, visible_bounds_offset: [0, 0.75, 0] },
    geometrie: [
      [
        // sulla schiena, braccia un po' aperte
        { radice: sdraiato(2, 17, false), rotazioni: { head: [0, 0, 15], rightArm: [0, 0, 30], leftArm: [0, 0, -22], rightLeg: [0, 0, 9], leftLeg: [0, 0, -6] } },
        // a faccia in giù, un braccio in avanti come se si trascinasse
        { radice: sdraiato(2, 17, true), rotazioni: { head: [0, -90, 0], rightArm: [0, 0, 150], leftArm: [0, 0, -30], rightLeg: [0, 0, 14], leftLeg: [0, 0, -4] } },
        // sulla schiena, scomposto
        { radice: sdraiato(2, 17, false), rotazioni: { head: [0, 0, -22], rightArm: [0, 0, 100], leftArm: [0, 0, -60], rightLeg: [0, 0, 20], leftLeg: [0, 0, -18] } },
      ][n],
    ].map((g) => ({ id: `geometry.coop.scarto_${n}`, ...g })),
  });
});
// Strisciante: mezzo corpo che si trascina sulle braccia-lama, con le budella dietro.
disegnaMob({
  nome: "strisciante",
  cubi: [
    ["testa", "head", [-3, 4, -11], [6, 6, 6], (x, y, faccia, lx, ly) => testaM(x, y, faccia, lx, ly)],
    ["busto", "body", [-4, 2, -5], [8, 5, 10], (x, y, faccia, lx, ly) => (faccia === "sopra" && ly % 3 === 1 && lx >= 1 && lx <= 6 ? mix(...OSSO, hash(x, y, 71)) : pelleM(x, y))],
    ["strappo", "body", [-3, 2, 5], [6, 4, 2], muscolo],
    ["budella_1", "budella", [-2, 0, 7], [2, 2, 7], muscolo],
    ["budella_2", "budella", [1, 0, 7], [1, 1, 5], muscolo],
    ["omero_d", "rightArm", [-7, 1, -6], [3, 4, 4], pelleM],
    ["omero_s", "leftArm", [4, 1, -6], [3, 4, 4], pelleM],
    ["lama_d", "rightArm", [-6, 0, -15], [1, 3, 9], lamaOsso],
    ["lama_s", "leftArm", [5, 0, -15], [1, 3, 9], lamaOsso],
  ],
  ossa: {
    body: { pivot: [0, 4, 0] },
    head: { parent: "body", pivot: [0, 6, -5] },
    rightArm: { parent: "body", pivot: [-5.5, 4, -4] },
    leftArm: { parent: "body", pivot: [5.5, 4, -4] },
    budella: { parent: "body", pivot: [0, 1, 7] },
  },
  limiti: { visible_bounds_width: 3, visible_bounds_height: 1.5, visible_bounds_offset: [0, 0.5, 0] },
  geometrie: [
    { id: "geometry.coop.strisciante" },
    // Morto: rovesciato sul dorso, con le braccia aperte.
    { id: "geometry.coop.strisciante_corpo", radice: { pivot: [0, 3.5, 0], rotation: [0, 0, 172] }, rotazioni: { head: [0, 0, 18], rightArm: [0, 40, 0], leftArm: [0, -55, 0] } },
  ],
});
// La Custode: anziana, veste viola scuro lunga fino a terra, capelli grigi raccolti, lanterna viola in mano.
const VESTE = [[54, 38, 70], [74, 54, 92]];
const veste = (x, y, faccia, lx, ly, a) => (ly >= a - 1 ? [120, 92, 60] : hash(lx, 3, 81) > 0.7 ? mix(VESTE[0], [30, 20, 42], 0.6) : mix(...VESTE, hash(x, y, 82)));
const scialle = (x, y, faccia, lx, ly) => ((lx + ly) % 3 === 0 ? [126, 112, 96] : mix([98, 86, 74], [112, 98, 84], hash(x, y, 83)));
const PELLE_C = [[196, 158, 132], [210, 172, 146]];
const pelleC = (x, y) => mix(...PELLE_C, hash(x, y, 84));
const capelli = (x, y) => mix([158, 154, 158], [196, 192, 196], hash(x, y >> 1, 85));
const testaC = (x, y, faccia, lx, ly) => {
  if (faccia === "sopra" || faccia === "retro" || ly < 2) return capelli(x, y);
  if (faccia !== "fronte") return lx < 4 === (faccia === "sinistra") && ly > 2 ? pelleC(x, y) : capelli(x, y);
  if (lx === 0 || lx === 7) return capelli(x, y);
  if (ly === 3 && (lx === 2 || lx === 5)) return [240, 236, 230];
  if (ly === 3 && (lx === 1 || lx === 6)) return [92, 60, 130]; // iride viola
  if (ly === 4 && (lx === 2 || lx === 5)) return [172, 132, 112]; // rughe
  if (ly === 6 && lx >= 3 && lx <= 4) return [150, 92, 84];
  return pelleC(x, y);
};
disegnaMob({
  nome: "custode",
  cubi: [
    ["testa", "head", [-4, 23, -4.5], [8, 8, 8], testaC],
    ["crocchia", "head", [-2, 27, 3.5], [4, 4, 3], capelli],
    ["naso", "head", [-0.5, 25, -5.5], [1, 2, 1], pelleC],
    ["busto", "body", [-4, 12, -2.5], [8, 11, 5], veste],
    ["scialle", "body", [-5, 18, -3], [10, 5, 6], scialle],
    ["gonna", "body", [-5, 0, -3.5], [10, 12, 7], veste],
    ["braccio_d", "rightArm", [-7, 12, -1.5], [3, 9, 3], veste],
    ["mano_d", "rightArm", [-6.5, 10, -1], [2, 2, 2], pelleC],
    ["manico", "rightArm", [-6, 8, -0.5], [1, 2, 1], (x, y) => mix([70, 62, 70], [96, 86, 96], hash(x, y, 86))],
    ["lanterna", "rightArm", [-7, 4, -1.5], [3, 4, 3], (x, y, faccia, lx, ly) => (ly === 0 || ly === 3 || faccia === "sopra" || faccia === "sotto" ? [58, 50, 60] : lx === 1 ? [240, 200, 255] : [176, 96, 236])],
    ["braccio_s", "leftArm", [4, 12, -1.5], [3, 9, 3], veste],
    ["mano_s", "leftArm", [4.5, 10, -1], [2, 2, 2], pelleC],
  ],
  ossa: { body: { pivot: [0, 0, 0] }, head: { parent: "body", pivot: [0, 23, 0] }, rightArm: { parent: "body", pivot: [-5.5, 20, 0] }, leftArm: { parent: "body", pivot: [5.5, 20, 0] } },
  limiti: { visible_bounds_width: 2, visible_bounds_height: 2.5, visible_bounds_offset: [0, 1.25, 0] },
  geometrie: [{ id: "geometry.coop.custode" }],
});
// Manichino: palo, sacco di paglia cucito e una maschera da Mutato dipinta.
const legno = (x, y) => mix([96, 70, 44], [124, 94, 60], hash(x >> 1, y, 91));
const sacco = (x, y, faccia, lx, ly) => (ly % 5 === 4 ? [92, 70, 44] : hash(x, y, 92) > 0.9 ? [222, 190, 96] : mix([176, 146, 92], [196, 166, 108], hash(x, y, 93)));
disegnaMob({
  nome: "manichino",
  cubi: [
    ["base", "base", [-5, 0, -5], [10, 2, 10], legno],
    ["asta", "palo", [-1, 2, -1], [2, 10, 2], legno],
    ["busto", "palo", [-4, 10, -3], [8, 12, 6], sacco],
    ["traversa", "palo", [-9, 18, -1], [18, 2, 2], legno],
    ["testa", "palo", [-3.5, 22, -3.5], [7, 7, 7], (x, y, faccia, lx, ly) => (faccia === "fronte" && ((ly === 2 && (lx === 1 || lx === 5)) || (ly === 5 && lx >= 1 && lx <= 5)) ? [120, 40, 170] : sacco(x, y, faccia, lx, ly))],
  ],
  ossa: { base: { pivot: [0, 0, 0] }, palo: { pivot: [0, 2, 0] } },
  limiti: { visible_bounds_width: 2, visible_bounds_height: 2.5, visible_bounds_offset: [0, 1, 0] },
  geometrie: [{ id: "geometry.coop.manichino" }],
});
disegnaMob({
  nome: "scheggia_ossa",
  cubi: [
    ["corpo", "scheggia", [-1, 1, -3], [2, 2, 6], lamaOsso],
    ["punta", "scheggia", [-0.5, 1.5, -6], [1, 1, 3], lamaOsso],
  ],
  ossa: { scheggia: { pivot: [0, 2, 0] } },
  limiti: { visible_bounds_width: 1, visible_bounds_height: 1, visible_bounds_offset: [0, 0, 0] },
  geometrie: [{ id: "geometry.coop.scheggia_ossa" }],
});

// Le armi in mano: presa di Minecraft con il disegno in diagonale (guide/armi-in-mano.md). I modelli 3D (attachable)
// sono stati tolti due volte, il 23/12 (nel busto, poi impugnatura sbagliata): si rifanno solo guardandoli nel gioco
// con Nexor.
