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
// da cui escono denti; al posto delle mani due Braccia-spada puntate avanti. Il cadavere è lo stesso
// modello sdraiato sulla schiena, con le lame verso l'alto (si vedono da lontano).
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
  // Le Braccia-spada sono ossa a parte: sul cadavere spariscono quando si prendono.
  lama_d: { parent: "rightArm", pivot: [-5.5, 11, 0] },
  lama_s: { parent: "leftArm", pivot: [5.5, 11, 0] },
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
    ["attacco_d", "lama_d", [-6.5, 10.5, -5], [2, 3, 3], attaccatura],
    ["attacco_s", "lama_s", [4.5, 10.5, -5], [2, 3, 3], attaccatura],
    ["filo_d", "lama_d", [-6, 11, -16], [1, 3, 11], lamaOsso],
    ["filo_s", "lama_s", [5, 11, -16], [1, 3, 11], lamaOsso],
    ["punta_d", "lama_d", [-6, 12, -19], [1, 1, 3], lamaOsso],
    ["punta_s", "lama_s", [5, 12, -19], [1, 1, 3], lamaOsso],
    ["gamba_d", "rightLeg", [-3.5, 0, -1.5], [3, 13, 3], pelleM],
    ["gamba_s", "leftLeg", [0.5, 0, -1.5], [3, 13, 3], pelleM],
  ],
  ossa: ossaMutato,
  limiti: { visible_bounds_width: 3, visible_bounds_height: 3, visible_bounds_offset: [0, 1.25, 0] },
  geometrie: [
    { id: "geometry.coop.mutato" },
    {
      // Sdraiato sulla schiena: tutto ruota intorno a un punto vicino a terra; braccia un po' aperte.
      id: "geometry.coop.mutato_cadavere",
      radice: { pivot: [0, 2, 0], rotation: [-90, 0, 0] },
      rotazioni: { head: [0, 0, 15], rightArm: [0, 0, -25], leftArm: [0, 0, 20], rightLeg: [0, 0, -8], leftLeg: [0, 0, 6] },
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
const ICONA_MANNAIA = [
  "     oooooooo",
  "    ofBBbBBBBo",
  "    ofBvBBbBBo",
  "    ofBBvBBBBo",
  "    ofbBBvBBbo",
  "    ofBBBBvBBo",
  "    ofBbBBBvBo",
  "    ofBBBBBBbo",
  "     ooBtBtoo",
  "      oRtRro",
  "      orRvRo",
  "      oRrvro",
  "      orRvRo",
  "      oRrRro",
  "      osssso",
  "       oooo",
].map((r) => r.padEnd(16));
png(join(rp, "textures/items/mannaia_boia.png"), 16, 16, (x, y) => {
  const ch = ICONA_MANNAIA[y][x];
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
// Le armi in mano (regola 21, rifatta il 23/12): modelli degli attachable, legati all'osso della mano
// (`rightitem`). Le coordinate PARTONO DALLA MANO, come l'anello di Sangue Immortale che nel gioco si vede
// bene: il braccio del giocatore va da y -3 (nocche) a y 9 (spalla), x da -2 a 2, z da -3 a 1; avanti è -z.
// (La prima versione partiva da y 24 e l'arma finiva nel busto.) Due parti, mostrate dal render controller:
// "terza" (guaina sull'avambraccio, lama che esce dalle nocche verso il basso) e "prima", piccola, per la
// prima persona (come la parte "anello_fp": vicino all'origine, alta circa 10).
// ---------------------------------------------------------------------------------------------
const MANO = {
  arma: { pivot: [0, 0, 0], binding: "q.item_slot_to_bone_name(c.item_slot)" },
  terza: { parent: "arma", pivot: [0, 0, 0] },
  prima: { parent: "arma", pivot: [0, 0, 0] },
};
const LIMITI_ARMA = { visible_bounds_width: 3, visible_bounds_height: 3, visible_bounds_offset: [0, 0, 0] };
disegnaMob({
  nome: "braccio_spada_mano",
  cubi: [
    ["guaina", "terza", [-2.4, -3.4, -3.4], [4.8, 8, 4.8], muscolo],
    ["nocche", "terza", [-1.5, -5.4, -2.5], [3, 2, 3], attaccatura],
    ["filo", "terza", [-0.5, -16.4, -2.5], [1, 11, 3], lamaOsso],
    ["punta", "terza", [-0.5, -19.4, -1.5], [1, 3, 1], lamaOsso],
    ["guaina_fp", "prima", [-1.5, -3, -1.5], [3, 3, 3], muscolo],
    ["filo_fp", "prima", [-0.5, 0, -1], [1, 7, 2], lamaOsso],
    ["punta_fp", "prima", [-0.5, 7, -0.5], [1, 2, 1], lamaOsso],
  ],
  ossa: MANO,
  limiti: LIMITI_ARMA,
  geometrie: [{ id: "geometry.coop.braccio_spada_mano" }],
});
disegnaMob({
  nome: "mannaia_mano",
  cubi: [
    ["guaina", "terza", [-2.4, -3.4, -3.4], [4.8, 8, 4.8], tendini],
    ["polso", "terza", [-1.5, -6.4, -2.5], [3, 3, 3], lamaNera],
    ["lama", "terza", [-0.75, -16.4, -8], [1.5, 10, 7], lamaNera],
    ["spina_1", "terza", [-0.5, -10, -1], [1, 1.5, 1.5], lamaNera],
    ["spina_2", "terza", [-0.5, -14.5, -1], [1, 1.5, 1.5], lamaNera],
    ["guaina_fp", "prima", [-1.5, -3, -1.5], [3, 3, 3], tendini],
    ["lama_fp", "prima", [-0.5, 0, -3], [1, 7, 4], lamaNera],
  ],
  ossa: MANO,
  limiti: LIMITI_ARMA,
  geometrie: [{ id: "geometry.coop.mannaia_mano" }],
});
