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
function disegnaMob({ nome, cubi, ossa, limiti, geometrie, larghezza = 128 }) {
  // UV a scatola: ogni cubo occupa 2*(p+l) x (p+a). Disposti a scaffali su una tela larga 128.
  const LARGO = larghezza;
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
    const c = t.c[4](x, y, t.f, t.lx, t.ly, t.a ?? 0);
    return c.length === 4 ? c : [...c, 255]; // un pittore può dare anche la trasparenza
  });

  if (!geometrie.length) return console.log(`${nome}: texture ${LARGO}x${ALTO} (modello di un altro mob).`);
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

// ---------------------------------------------------------------------------------------------
// Pick-up malandato (regola 25): 2 blocchi di larghezza, 3 di lunghezza; il davanti è verso -z.
// Vernice rossa sbiadita con la ruggine, cabina con i vetri rotti (trasparenti, con qualche scheggia
// sul bordo: così da fuori si vede chi guida; corretto il 10/12), cassone aperto, ruote nere.
// ---------------------------------------------------------------------------------------------
const RUGGINE = [[96, 58, 30], [128, 80, 40]];
const VETRO = [[38, 48, 54], [58, 72, 80]];
// I pittori della carrozzeria per una vernice (il pick-up e, dalla regola 43, le auto abbandonate dei 5 colori).
// `rotta`: più ruggine e vetri quasi tutti spariti.
function pittoriCarrozzeria(VERNICE, rotta = false) {
  const soglia = rotta ? 0.6 : 0.78;
  // Regola 75 (11/12, "l'auto bianca e marrone da lontano sembra una mucca"): le auto rotte non hanno più macchie
  // grandi di ruggine, ma puntini e colature verticali corte, e la vernice è un po' annerita (bruciata).
  const vernice = rotta
    ? (x, y) => {
        if (hash(x, y, 41) > 0.93 || hash(x, y >> 3, 39) > 0.95) return mix(...RUGGINE, hash(x, y, 42));
        const c = mix(...VERNICE, hash(x, y, 43)), s = 0.78 + 0.12 * hash(x >> 2, y >> 2, 40);
        return c.map((v) => Math.round(v * s));
      }
    : (x, y) => (hash(x >> 1, y >> 1, 41) > soglia ? mix(...RUGGINE, hash(x, y, 42)) : mix(...VERNICE, hash(x, y, 43)));
  const carrozzeria = (x, y, f, lx, ly, a) => (f !== "sopra" && f !== "sotto" && ly === a - 1 ? mix([30, 28, 26], [44, 40, 36], hash(x, y, 44)) : vernice(x, y));
  const cofano = (x, y, f, lx, ly) => (f === "fronte" && ly === 1 && (lx === 3 || lx === 4 || lx === 23 || lx === 24) ? (rotta ? [70, 66, 54] : [236, 224, 170]) : vernice(x, y));
  const cabina = (x, y, f, lx, ly, a) => {
    const largo = f === "fronte" || f === "retro" ? 28 : 14;
    if (f !== "sopra" && f !== "sotto" && ly >= 1 && ly <= 6 && lx >= 2 && lx < largo - 2) {
      const bordo = ly === 1 || ly === 6 || lx === 2 || lx === largo - 3;
      return bordo && hash(x, y, 45) > (rotta ? 0.75 : 0.45) ? [...mix(...VETRO, hash(x, y, 48)), 255] : [0, 0, 0, 0];
    }
    return vernice(x, y);
  };
  return { carrozzeria, cofano, cabina };
}
const VERNICE = [[118, 50, 38], [140, 66, 48]];
const { carrozzeria, cofano, cabina } = pittoriCarrozzeria(VERNICE);
const metallo = (x, y) => mix([88, 88, 84], [118, 116, 110], hash(x, y, 46));
const gomma = (x, y, f, lx, ly) => {
  const centro = (f === "destra" || f === "sinistra") && Math.abs(lx - 3.5) < 2 && Math.abs(ly - 3.5) < 2;
  return centro ? metallo(x, y) : mix([22, 22, 22], [36, 34, 32], hash(x, y, 47));
};

const fustoPickup = (x, y, f, lx, ly) => (f !== "sopra" && f !== "sotto" && (ly === 1 || ly === 6) ? [64, 26, 20] : f === "fronte" && ly >= 3 && ly <= 4 && lx >= 1 && lx <= 4 ? [222, 184, 48] : mix([118, 34, 28], [150, 50, 38], hash(x, y, 49)));
const tubo = (x, y) => mix([58, 58, 56], [84, 82, 78], hash(x, y, 50));
const lama = (x, y) => mix([170, 172, 168], [206, 208, 204], hash(x, y, 51));
// Regola 57: il superstite seduto nel cassone (giacca marrone, pantaloni scuri, pelle chiara, occhi blu).
const giacca = (x, y) => mix([104, 76, 46], [124, 92, 58], hash(x, y, 60));
const pantaloni = (x, y) => mix([52, 54, 62], [66, 68, 78], hash(x, y, 61));
const pelleS = (x, y) => mix([196, 150, 116], [212, 166, 130], hash(x, y, 62));
const testaS = (x, y, f, lx, ly) => (f === "fronte" && ly === 2 && (lx === 1 || lx === 3) ? [50, 80, 120] : f === "fronte" && ly === 4 && lx >= 1 && lx <= 3 ? [120, 70, 56] : f === "sopra" || (f !== "sotto" && ly === 0) ? mix([70, 46, 28], [88, 60, 36], hash(x, y, 63)) : pelleS(x, y));

const cubiPickup = ({ carrozzeria, cofano, cabina }) => [
    ["telaio", "body", [-15, 4, -24], [30, 5, 48], carrozzeria],
    ["cofano", "body", [-14, 9, -24], [28, 4, 11], cofano],
    ["cabina", "body", [-14, 9, -13], [28, 13, 14], cabina],
    ["sponda_d", "body", [-15, 9, 1], [2, 6, 23], carrozzeria],
    ["sponda_s", "body", [13, 9, 1], [2, 6, 23], carrozzeria],
    ["sponda_r", "body", [-13, 9, 22], [26, 6, 2], carrozzeria],
    ["paraurti", "body", [-15, 3, -26], [30, 3, 2], metallo],
    ["ruota_ad", "body", [-17, 0, -21], [3, 8, 8], gomma],
    ["ruota_as", "body", [14, 0, -21], [3, 8, 8], gomma],
    ["ruota_pd", "body", [-17, 0, 10], [3, 8, 8], gomma],
    ["ruota_ps", "body", [14, 0, 10], [3, 8, 8], gomma],
    // Regola 39: fino a 6 barili nel cassone (ognuno è un osso: lo script dice quanti se ne vedono).
    ...[[-12, 3], [6, 3], [-3, 3], [-12, 14], [6, 14], [-3, 14]].map(([x, z], i) => [`barile_${i + 1}`, `barile_${i + 1}`, [x, 9, z], [6, 8, 6], fustoPickup]),
    // Regola 41: il paraurti da guerra (griglia di tubi con le lame davanti) e gli spuntoni sui 4 mozzi.
    ["pg_basso", "paraurti_guerra", [-16, 4, -30], [32, 2, 2], tubo],
    ["pg_alto", "paraurti_guerra", [-16, 11, -30], [32, 2, 2], tubo],
    ...[-15, -6, 4, 13].map((x, i) => [`pg_palo_${i}`, "paraurti_guerra", [x, 4, -30], [2, 9, 2], tubo]),
    ...[-11, 9].map((x, i) => [`pg_attacco_${i}`, "paraurti_guerra", [x, 6, -28], [2, 2, 4], tubo]),
    ...[-13, -9, -4, 1, 6, 11].map((x, i) => [`pg_lama_${i}`, "paraurti_guerra", [x, 7, -33], [2, 2, 3], lama]),
    ...[[-17, -18, -1], [17, -18, 1], [-17, 13, -1], [17, 13, 1]].flatMap(([x, z, lato], i) => [
      [`spuntone_${i}`, "spuntoni", [lato < 0 ? x - 4 : x, 3, z], [4, 2, 2], lama],
      [`punta_${i}`, "spuntoni", [lato < 0 ? x - 6 : x + 4, 3.5, z + 0.5], [2, 1, 1], lama],
    ]),
    // Regola 57: seduto in fondo al cassone, con la schiena alla sponda e lo sguardo verso la cabina
    // (al posto dei barili 4-6: con lui a bordo se ne caricano al massimo 2).
    ["s_busto", "superstite", [0, 9, 16], [7, 9, 4], giacca],
    ["s_testa", "superstite", [1, 18, 15.5], [5, 5, 5], testaS],
    ["s_braccio_d", "superstite", [-2, 11, 13], [2, 6, 3], giacca],
    ["s_braccio_s", "superstite", [7, 11, 13], [2, 6, 3], giacca],
    ["s_gamba_d", "superstite", [0.5, 9, 9], [3, 3, 7], pantaloni],
    ["s_gamba_s", "superstite", [3.5, 9, 9], [3, 3, 7], pantaloni],
];
disegnaMob({
  nome: "pickup",
  larghezza: 256,
  cubi: cubiPickup({ carrozzeria, cofano, cabina }),
  ossa: {
    body: { pivot: [0, 0, 0] },
    ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`barile_${i}`, { parent: "body", pivot: [0, 0, 0] }])),
    paraurti_guerra: { parent: "body", pivot: [0, 0, 0] },
    spuntoni: { parent: "body", pivot: [0, 0, 0] },
    superstite: { parent: "body", pivot: [0, 0, 0] },
  },
  limiti: { visible_bounds_width: 4, visible_bounds_height: 3, visible_bounds_offset: [0, 1, 0] },
  geometrie: [{ id: "geometry.coop.pickup" }],
});
// Regola 43: le auto abbandonate usano il modello del pick-up (senza barili, paraurti, spuntoni e superstite:
// li nasconde il render controller), con una texture per colore. L'ordine è quello di VEICOLI in luoghi_dati.js.
export const COLORI_AUTO = {
  rosso: [[118, 50, 38], [140, 66, 48]],
  blu: [[62, 84, 112], [80, 102, 130]],
  verde: [[72, 84, 50], [90, 102, 62]],
  bianco: [[150, 148, 140], [168, 166, 158]], // grigio sporco: col bianco vero la ruggine faceva le macchie di una mucca
  giallo: [[196, 156, 40], [216, 178, 60]],
};
for (const [colore, v] of Object.entries(COLORI_AUTO))
  disegnaMob({ nome: `auto_${colore}`, larghezza: 256, cubi: cubiPickup(pittoriCarrozzeria(v, true)), ossa: {}, geometrie: [] });

// ---------------------------------------------------------------------------------------------
// Zombie di Terra Bruciata (regola 26): il modello dello zombie di Minecraft (geometry.zombie.v1.8, 64x32),
// con le nostre texture marroni: pelle grigio-terra, vestiti strappati color fango. Il corridore è più
// magro e scuro, con gli occhi gialli.
// ---------------------------------------------------------------------------------------------
function zombie(nome, pelle, vestiti, occhi) {
  // Zone della texture dello zombie (UV a scatola). Il modello geometry.zombie.v1.8 vuole una texture
  // 64x32 (corretto il 10/12: con 64x64 il gioco la schiacciava a metà e le skin sembravano rotte):
  // testa 0,0 (8x8x8), cappello 32,0 (vuoto), corpo 16,16 (8x12x4), braccio 40,16 e gamba 0,16
  // (4x12x4); braccio e gamba sinistri usano le stesse zone dei destri, specchiate.
  const zone = [
    { u: 0, v: 0, l: 8, a: 8, p: 8, tipo: "testa" },
    { u: 16, v: 16, l: 8, a: 12, p: 4, tipo: "corpo" },
    { u: 40, v: 16, l: 4, a: 12, p: 4, tipo: "braccio" },
    { u: 0, v: 16, l: 4, a: 12, p: 4, tipo: "gamba" },
  ];
  png(join(rp, `textures/entity/${nome}.png`), 64, 32, (x, y) => {
    for (const z of zone) {
      if (x < z.u || y < z.v || x >= z.u + 2 * (z.p + z.l) || y >= z.v + z.p + z.a) continue;
      const dx = x - z.u, dy = y - z.v;
      if (dy < z.p && (dx < z.p || dx >= z.p + 2 * z.l)) return [0, 0, 0, 0];
      const fronte = dy >= z.p && dx >= z.p && dx < z.p + z.l, ly = dy - z.p, lx = dx - z.p;
      const macchia = hash(x >> 1, y >> 1, nome.length) > 0.82;
      if (z.tipo === "testa") {
        if (fronte && ly === 4 && (lx === 1 || lx === 2 || lx === 5 || lx === 6)) return [...occhi, 255];
        if (fronte && ly === 6 && lx >= 2 && lx <= 5) return [40, 26, 20, 255];
        return [...mix(...pelle, hash(x, y, 51)), 255];
      }
      if (z.tipo === "corpo" || (z.tipo === "gamba" && ly < 10) || (z.tipo === "braccio" && ly < 4)) {
        if (macchia) return [...mix(...pelle, hash(x, y, 52)), 255]; // strappi
        return [...mix(...vestiti, hash(x, y, 53)), 255];
      }
      return [...mix(...pelle, hash(x, y, 54)), 255];
    }
    return [0, 0, 0, 0];
  });
  console.log(`${nome}: texture 64x32.`);
}
zombie("zombie_lento", [[104, 104, 82], [124, 120, 94]], [[92, 66, 42], [112, 82, 52]], [176, 30, 24]);
zombie("zombie_corridore", [[86, 80, 64], [104, 96, 76]], [[60, 44, 30], [78, 58, 38]], [236, 200, 40]);
// Regola 93: annegato zombie, pelle verde-acqua gonfia, vestiti fradici color alga, occhi azzurri.
zombie("annegato_zombie", [[70, 110, 104], [92, 132, 122]], [[46, 84, 64], [62, 104, 70]], [90, 220, 230]);
// Regola 67 (11/12, "più diverso dai predoni"): predone e superstite non sono più zombie ricolorati ma persone
// disegnate faccia per faccia. Predone: cappuccio nero, fazzoletto rosso sul viso, giubbotto di cuoio con borchie,
// pantaloni mimetici, guanti e anfibi. Superstite: capelli castani, viso pulito, giacca verde aperta sulla maglietta
// bianca, fascia bianca con la croce rossa sul braccio, jeans e scarponcini. Stessa disposizione UV dello zombie (64x32).
function umano(nome, pittore) {
  const zone = [
    { u: 0, v: 0, l: 8, a: 8, p: 8, tipo: "testa" },
    { u: 16, v: 16, l: 8, a: 12, p: 4, tipo: "corpo" },
    { u: 40, v: 16, l: 4, a: 12, p: 4, tipo: "braccio" },
    { u: 0, v: 16, l: 4, a: 12, p: 4, tipo: "gamba" },
  ];
  png(join(rp, `textures/entity/${nome}.png`), 64, 32, (x, y) => {
    for (const z of zone) {
      if (x < z.u || y < z.v || x >= z.u + 2 * (z.p + z.l) || y >= z.v + z.p + z.a) continue;
      const dx = x - z.u, dy = y - z.v;
      if (dy < z.p) {
        if (dx < z.p || dx >= z.p + 2 * z.l) return [0, 0, 0, 0];
        return [...pittore(z.tipo, dx < z.p + z.l ? "sopra" : "sotto", (dx - z.p) % z.l, dy, x, y), 255];
      }
      const ly = dy - z.p;
      const facce = [["destra", 0, z.p], ["fronte", z.p, z.l], ["sinistra", z.p + z.l, z.p], ["retro", 2 * z.p + z.l, z.l]];
      const [faccia, da] = facce.find(([, d, w]) => dx >= d && dx < d + w);
      return [...pittore(z.tipo, faccia, dx - da, ly, x, y), 255];
    }
    return [0, 0, 0, 0];
  });
  console.log(`${nome}: texture 64x32 (persona).`);
}
const n = (c, x, y, s, f = 0.25) => mix(c, c.map((v) => Math.round(v * 0.72)), hash(x, y, s) * f * 2);
umano("predone", (tipo, f, lx, ly, x, y) => {
  const pelle = [176, 128, 96], cappuccio = [34, 32, 34], rosso = [150, 28, 26], cuoio = [58, 42, 32], borchia = [176, 176, 168];
  const mimetico = hash(x >> 1, y >> 1, 7) > 0.55 ? [74, 70, 50] : hash(x >> 1, y >> 1, 8) > 0.5 ? [52, 50, 38] : [92, 84, 60];
  if (tipo === "testa") {
    if (f === "fronte") {
      if (ly < 2 || lx === 0 || lx === 7) return n(cappuccio, x, y, 1);
      if (ly === 3 && (lx === 2 || lx === 5)) return [230, 220, 200];
      if (ly === 3 && (lx === 3 || lx === 4)) return [40, 28, 22];
      if (ly === 2) return [70, 46, 34]; // sopracciglia scure
      if (ly >= 4) return ly === 4 ? mix(rosso, [0, 0, 0], 0.2) : n(rosso, x, y, 2); // fazzoletto
      return n(pelle, x, y, 3);
    }
    if ((f === "destra" || f === "sinistra") && ly >= 4 && ly <= 5) return n(rosso, x, y, 4);
    return n(cappuccio, x, y, 5);
  }
  if (tipo === "corpo") {
    if (f === "fronte" && (lx === 3 || lx === 4) && ly < 9) return [24, 22, 22]; // cerniera
    if (ly === 8 || ly === 9) return lx % 3 === 1 ? borchia : [30, 24, 20]; // cintura con borchie
    if (ly < 2 && lx % 2 === 0) return borchia; // borchie sulle spalle
    if (ly >= 10) return mimetico;
    return n(cuoio, x, y, 6);
  }
  if (tipo === "braccio") {
    if (ly < 2) return lx % 2 ? borchia : n(cuoio, x, y, 7);
    if (ly < 7) return n(cuoio, x, y, 8);
    if (ly < 9) return n(pelle, x, y, 9);
    return n([28, 26, 26], x, y, 10); // guanti
  }
  if (ly >= 9 || f === "sotto") return n([26, 24, 24], x, y, 11); // anfibi
  return mimetico;
});
umano("superstite", (tipo, f, lx, ly, x, y) => {
  const pelle = [214, 170, 136], capelli = [92, 58, 32], verde = [72, 104, 64], maglia = [226, 222, 208], jeans = [62, 92, 140];
  if (tipo === "testa") {
    if (f === "sotto") return n(pelle, x, y, 20, 0.1);
    if (f === "sopra" || f === "retro") return n(capelli, x, y, 21);
    if (f === "fronte") {
      if (ly < 2 || (ly === 2 && (lx === 0 || lx === 7))) return n(capelli, x, y, 22);
      if (ly === 3 && (lx === 1 || lx === 6)) return [244, 244, 240];
      if (ly === 3 && (lx === 2 || lx === 5)) return [40, 110, 170]; // occhi azzurri
      if (ly === 6 && lx >= 3 && lx <= 4) return [150, 84, 76];
      if (ly === 5 && (lx === 1 || lx === 6)) return mix(pelle, [220, 120, 110], 0.4); // guance
      return n(pelle, x, y, 23, 0.1);
    }
    if (ly < 4 || (f === "destra" ? lx < 2 : lx > 5)) return n(capelli, x, y, 24);
    return n(pelle, x, y, 25, 0.1);
  }
  if (tipo === "corpo") {
    if (f === "fronte" && lx >= 2 && lx <= 5 && ly < 10) return lx === 2 || lx === 5 ? mix(verde, [0, 0, 0], 0.35) : n(maglia, x, y, 26, 0.1);
    if (ly === 10) return [96, 66, 40]; // cintura
    if (ly > 10) return n(jeans, x, y, 27);
    return n(verde, x, y, 28);
  }
  if (tipo === "braccio") {
    if (ly >= 2 && ly <= 3) return lx === 1 || ly === 2 && lx === 0 ? [200, 30, 30] : [236, 236, 230]; // fascia con la croce rossa
    if (ly < 9) return n(verde, x, y, 29);
    if (ly === 9) return mix(verde, [0, 0, 0], 0.3); // polsino
    return n(pelle, x, y, 30, 0.1);
  }
  if (ly >= 10 || f === "sotto") return n([110, 74, 44], x, y, 31); // scarponcini
  return n(jeans, x, y, 32);
});

// ---------------------------------------------------------------------------------------------
// Regole 80-81 (giro 4): scheletro, ragno, strega ed Enderman zombie. I primi tre usano i modelli di Minecraft
// (geometry.skeleton.v1.8, geometry.spider.v1.8, geometry.enderman.v1.8, tutte 64x32) con texture nostre
// disegnate zona per zona; la strega ha un modello nostro (persona con naso e cappello a punta).
// ---------------------------------------------------------------------------------------------
// Texture su zone a scatola note (u, v, l, a, p): il pittore riceve tipo, faccia, punto della faccia.
function conZone(nome, W, H, zone, pittore) {
  png(join(rp, `textures/entity/${nome}.png`), W, H, (x, y) => {
    for (const z of zone) {
      if (x < z.u || y < z.v || x >= z.u + 2 * (z.p + z.l) || y >= z.v + z.p + z.a) continue;
      const dx = x - z.u, dy = y - z.v;
      if (dy < z.p) {
        if (dx < z.p || dx >= z.p + 2 * z.l) continue; // angolo vuoto: può servire a un'altra zona
        return [...pittore(z.tipo, dx < z.p + z.l ? "sopra" : "sotto", (dx - z.p) % z.l, dy, x, y), 255];
      }
      const ly = dy - z.p;
      const facce = [["destra", 0, z.p], ["fronte", z.p, z.l], ["sinistra", z.p + z.l, z.p], ["retro", 2 * z.p + z.l, z.l]];
      const [faccia, da] = facce.find(([, d, w]) => dx >= d && dx < d + w);
      return [...pittore(z.tipo, faccia, dx - da, ly, x, y), 255];
    }
    return [0, 0, 0, 0];
  });
  console.log(`${nome}: texture ${W}x${H} (zone).`);
}
const marcio = (c, x, y, s) => (hash(x >> 1, y >> 1, s) > 0.78 ? n([96, 112, 70], x, y, s + 1) : hash(x, y, s + 2) > 0.93 ? n([112, 66, 52], x, y, s + 3) : n(c, x, y, s + 4));

// Scheletro zombie: ossa grigio-giallastre con muffa verde e brandelli di carne, orbite vuote con un punto rosso.
const OSSO = [196, 190, 168];
conZone("scheletro_zombie", 64, 32, [
  { u: 0, v: 0, l: 8, a: 8, p: 8, tipo: "testa" },
  { u: 16, v: 16, l: 8, a: 12, p: 4, tipo: "corpo" },
  { u: 40, v: 16, l: 2, a: 12, p: 2, tipo: "arto" },
  { u: 0, v: 16, l: 2, a: 12, p: 2, tipo: "arto" },
], (tipo, f, lx, ly, x, y) => {
  if (tipo === "testa" && f === "fronte") {
    if ((ly === 3 || ly === 4) && (lx === 1 || lx === 2 || lx === 5 || lx === 6)) return ly === 4 && (lx === 2 || lx === 5) ? [176, 30, 24] : [26, 22, 20];
    if (ly === 5 && (lx === 3 || lx === 4)) return [40, 32, 28];
    if (ly === 6 && lx >= 1 && lx <= 6) return lx % 2 ? [30, 26, 24] : OSSO;
  }
  if (tipo === "corpo" && (f === "fronte" || f === "retro")) {
    if (lx === 3 || lx === 4) return n(OSSO, x, y, 70); // colonna
    if (ly < 8 && ly % 2 === 1) return [34, 30, 28, 0].slice(0, 3); // spazi tra le costole
    if (ly >= 8 && ly < 10) return [34, 30, 28];
  }
  return marcio(OSSO, x, y, 71);
});

// Ragno zombie: corpo grigio-bruno spelacchiato, chiazze pallide, costole scoperte sulla schiena, 8 occhi rossi.
const RAGNO = [54, 46, 40];
conZone("ragno_zombie", 64, 32, [
  { u: 32, v: 4, l: 8, a: 8, p: 8, tipo: "testa" },
  { u: 0, v: 0, l: 6, a: 6, p: 6, tipo: "collo" },
  { u: 0, v: 12, l: 10, a: 8, p: 12, tipo: "corpo" },
  { u: 18, v: 0, l: 16, a: 2, p: 2, tipo: "zampa" },
], (tipo, f, lx, ly, x, y) => {
  if (tipo === "testa" && f === "fronte") {
    if ((ly === 2 && [1, 2, 5, 6].includes(lx)) || (ly === 3 && (lx === 3 || lx === 4))) return [200, 30, 28];
    if (ly === 7 && (lx === 2 || lx === 5)) return OSSO; // zanne
  }
  if (tipo === "corpo" && f === "sopra" && ly % 3 === 1 && lx > 1 && lx < 8) return n(OSSO, x, y, 72); // costole
  if (tipo === "zampa" && lx % 5 === 4) return n([120, 128, 96], x, y, 73);
  return hash(x >> 1, y >> 1, 74) > 0.8 ? n([132, 132, 104], x, y, 75) : n(RAGNO, x, y, 76);
});

// Enderman zombie: nero violaceo con crepe viola e chiazze di muffa verde, occhi verde malato, bocca rossa.
const ENDER = [28, 24, 32];
const pittoreEnder = (tipo, f, lx, ly, x, y) => {
  if (tipo === "testa" && f === "fronte") {
    if (ly === 4 && [1, 2, 5, 6].includes(lx)) return lx === 2 || lx === 5 ? [150, 230, 90] : [90, 160, 60];
    if (ly === 6 && lx >= 2 && lx <= 5) return [96, 20, 24];
  }
  if (hash(x, y, 77) > 0.9) return [66, 26, 70]; // crepe
  return hash(x >> 1, y >> 1, 78) > 0.82 ? n([70, 88, 64], x, y, 79) : n(ENDER, x, y, 80);
};
conZone("enderman_zombie", 64, 32, [
  { u: 0, v: 0, l: 8, a: 8, p: 8, tipo: "testa" },
  { u: 0, v: 16, l: 8, a: 8, p: 8, tipo: "testa" },
  { u: 32, v: 16, l: 8, a: 12, p: 4, tipo: "corpo" },
  { u: 56, v: 0, l: 2, a: 30, p: 2, tipo: "arto" },
], pittoreEnder);

// Regola 93 (giro 4, Nexor rifiuta "creeper, ragno delle grotte e annegato restano quelli di Minecraft").
// Creeper zombie (geometry.creeper.v1.8, 64x32): verde marcio a chiazze grigie, carne che si stacca e lascia
// vedere costole chiare, faccia nera da creeper con gli occhi rossi.
const CREEPER = [78, 110, 58];
conZone("creeper_zombie", 64, 32, [
  { u: 0, v: 0, l: 8, a: 8, p: 8, tipo: "testa" },
  { u: 16, v: 16, l: 8, a: 12, p: 4, tipo: "corpo" },
  { u: 0, v: 16, l: 4, a: 6, p: 4, tipo: "zampa" },
], (tipo, f, lx, ly, x, y) => {
  if (tipo === "testa" && f === "fronte") {
    if ((ly === 2 || ly === 3) && (lx === 1 || lx === 2 || lx === 5 || lx === 6)) return ly === 3 && (lx === 2 || lx === 5) ? [190, 30, 26] : [20, 18, 16];
    if ((ly === 4 && (lx === 3 || lx === 4)) || (ly >= 5 && ly <= 6 && lx >= 2 && lx <= 5) || (ly === 7 && (lx === 2 || lx === 5))) return [20, 18, 16];
  }
  if (tipo === "corpo" && (f === "fronte" || f === "retro") && ly >= 3 && ly <= 8 && lx >= 2 && lx <= 5 && hash(x >> 2, 0, 90) > 0.3) return ly % 2 ? [40, 32, 28] : n(OSSO, x, y, 91); // costole scoperte
  if (tipo === "zampa" && ly === 5) return [36, 30, 26];
  return hash(x >> 1, y >> 1, 92) > 0.72 ? n([104, 104, 90], x, y, 93) : hash(x, y, 94) > 0.9 ? n([112, 66, 52], x, y, 95) : n(CREEPER, x, y, 96);
});

// Ragno delle grotte zombie: stesse zone del ragno, blu-verde scuro come il ragno delle grotte, chiazze di
// muffa azzurrina, occhi rossi, zanne. Nel gioco è più piccolo (scala 0,7 nel file grafico).
const GROTTA = [28, 52, 58];
conZone("ragno_grotte_zombie", 64, 32, [
  { u: 32, v: 4, l: 8, a: 8, p: 8, tipo: "testa" },
  { u: 0, v: 0, l: 6, a: 6, p: 6, tipo: "collo" },
  { u: 0, v: 12, l: 10, a: 8, p: 12, tipo: "corpo" },
  { u: 18, v: 0, l: 16, a: 2, p: 2, tipo: "zampa" },
], (tipo, f, lx, ly, x, y) => {
  if (tipo === "testa" && f === "fronte") {
    if ((ly === 2 && [1, 2, 5, 6].includes(lx)) || (ly === 3 && (lx === 3 || lx === 4))) return [210, 34, 30];
    if (ly === 7 && (lx === 2 || lx === 5)) return OSSO;
  }
  if (tipo === "corpo" && f === "sopra" && ly % 3 === 1 && lx > 1 && lx < 8) return n(OSSO, x, y, 97);
  if (tipo === "zampa" && lx % 5 === 4) return n([70, 130, 140], x, y, 98);
  return hash(x >> 1, y >> 1, 99) > 0.8 ? n([84, 140, 150], x, y, 100) : n(GROTTA, x, y, 101);
});

// Strega zombie: pelle grigio-verde con le verruche, veste viola strappata, cappello nero a punta con la fascia verde.
const PELLE_STREGA = [104, 120, 84], VESTE = [72, 40, 86], CAPPELLO = [30, 26, 36];
const pelleStrega = (x, y, f, lx, ly) => (hash(x, y, 81) > 0.94 ? [70, 86, 56] : n(PELLE_STREGA, x, y, 82));
const testaStrega = (x, y, f, lx, ly) => {
  if (f === "fronte") {
    if (ly === 3 && (lx === 2 || lx === 5)) return [176, 32, 28];
    if (ly === 3 && (lx === 1 || lx === 6)) return [196, 186, 140];
    if (ly === 6 && lx >= 2 && lx <= 5) return [44, 28, 30];
    if (ly < 2) return n([36, 34, 38], x, y, 83);
  }
  if (f !== "fronte" && f !== "sotto" && (ly < 5 || f === "retro")) return n([36, 34, 38], x, y, 84); // capelli neri
  return pelleStrega(x, y, f, lx, ly);
};
const veste = (x, y, f, lx, ly) => (hash(x >> 1, y >> 1, 85) > 0.86 ? pelleStrega(x, y) : ly === 6 && f !== "sopra" && f !== "sotto" ? [70, 48, 30] : n(VESTE, x, y, 86));
const manica = (x, y, f, lx, ly) => (ly < 8 || f === "sopra" ? veste(x, y, f, lx, ly) : pelleStrega(x, y));
const gambaStrega = (x, y, f, lx, ly) => (ly < 6 && f !== "sotto" ? veste(x, y, f, lx, 0) : ly >= 10 || f === "sotto" ? [40, 32, 30] : pelleStrega(x, y));
const cappello = (fascia) => (x, y, f, lx, ly) => (fascia && f !== "sopra" && f !== "sotto" && ly === 2 ? n([70, 110, 40], x, y, 87) : n(CAPPELLO, x, y, 88));
disegnaMob({
  nome: "strega_zombie",
  larghezza: 64,
  ossa: {
    body: { pivot: [0, 24, 0] },
    head: { parent: "body", pivot: [0, 24, 0] },
    rightArm: { parent: "body", pivot: [-5, 22, 0] },
    leftArm: { parent: "body", pivot: [5, 22, 0] },
    rightLeg: { parent: "body", pivot: [-1.9, 12, 0] },
    leftLeg: { parent: "body", pivot: [1.9, 12, 0] },
  },
  cubi: [
    ["testa", "head", [-4, 24, -4], [8, 8, 8], testaStrega],
    ["naso", "head", [-1, 25, -6], [2, 3, 2], pelleStrega],
    ["falda", "head", [-5, 32, -5], [10, 1, 10], cappello(false)],
    ["cono1", "head", [-3.5, 33, -3.5], [7, 3, 7], cappello(true)],
    ["cono2", "head", [-2.5, 36, -2.5], [5, 2, 5], cappello(false)],
    ["punta", "head", [-1, 38, -1], [2, 2, 2], cappello(false)],
    ["corpo", "body", [-4, 12, -2], [8, 12, 4], veste],
    ["braccioD", "rightArm", [-8, 12, -2], [4, 12, 4], manica],
    ["braccioS", "leftArm", [4, 12, -2], [4, 12, 4], manica],
    ["gambaD", "rightLeg", [-3.9, 0, -2], [4, 12, 4], gambaStrega],
    ["gambaS", "leftLeg", [-0.1, 0, -2], [4, 12, 4], gambaStrega],
  ],
  limiti: { visible_bounds_width: 2, visible_bounds_height: 3, visible_bounds_offset: [0, 1.5, 0] },
  geometrie: [{ id: "geometry.coop.strega_zombie" }],
});

// Fiala marcia lanciata dalla strega (16x16): bottiglietta di vetro con un liquido verde scuro.
png(join(rp, "textures/entity/fiala_marcia.png"), 16, 16, (x, y) => {
  const dx = Math.abs(x - 7.5);
  if (y >= 3 && y <= 5 && dx < 1.5) return y === 3 ? [110, 80, 50, 255] : [190, 210, 200, 255]; // tappo e collo
  if (y >= 6 && y <= 13 && dx < 4 - (y === 6 || y === 13 ? 1 : 0)) return dx > 2.6 || y === 13 ? [200, 220, 210, 255] : [...mix([60, 110, 40], [90, 140, 50], hash(x, y, 89)), 255];
  return [0, 0, 0, 0];
});
console.log("fiala_marcia: texture 16x16.");
