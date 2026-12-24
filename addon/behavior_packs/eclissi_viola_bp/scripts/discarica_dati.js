// Eclissi Viola: com'è fatta la Discarica, colonna per colonna. Regole pure (senza @minecraft/server),
// così le prove automatiche le controllano da sole. Stesso punto = sempre la stessa colonna (seme fisso).
//
// Regola 26 (23/12 pomeriggio): circa 520 blocchi di sentiero più le strade alternative (altura, vicolo laterale,
// crepa verso l'angolo segreto), i cunicoli coperti e il cimitero. Prima (regola 20): un livello di circa 400 blocchi lungo un sentiero che gira, sale e scende, in cinque zone:
//   1. radura del risveglio  |x| <= 8, -16 <= z <= 6  (si apre solo sul vicolo)
//   2. vicolo delle ossa     stretto e tortuoso, sale fino a 6 blocchi sopra il fondo
//   3. fossa di scarico      fossa rotonda (centro FOSSA): si scende lungo una rampa a spirale sulla parete
//   4. gola delle costole    archi d'ossa sopra il sentiero, un ponte d'ossa sul vuoto, un bivio verso il premio
//   5. macello del Boia      arena rotonda (centro ARENA) con pilastri di sbarre e il portale in fondo
// Tutto sta in SENTIERO (una linea di punti): per ogni colonna conta la distanza dal sentiero e da radura,
// fossa, arena e angolo del premio. Intorno: muri di cumuli alti 7-9 sopra il sentiero; oltre, cumuli a perdita
// d'occhio; intorno al ponte, il vuoto.
import { GRUPPI } from "./logica.js";

export const SEME = 412; // l'anno dell'Eclissi
export const FONDO = 60; // il pavimento più basso: sotto c'è il vuoto
export const Y_SEGNO = FONDO - 42; // dove sta il segno "chunk costruito": lontano, giù nel vuoto (cambiato il 24/12: la pianta nuova si ricostruisce)
export const RAGGIO_CHUNK = 3; // quanti chunk intorno al giocatore si costruiscono
export const MARGINE_MURO = 4; // quanto sono spessi i muri intorno alle zone aperte
export const VUOTO_PONTE = 10; // intorno al ponte, per tanti blocchi, niente
export const FOSSA = { x: 10, z: 135, r: 14, bordo: 6 }; // bordo = altezza dei muri e dell'ingresso
export const ARENA = { x: 18, z: 378, r: 14 };
export const CIMITERO = { x: 44, z: 334, r: 15 }; // regola 26: spiazzo aperto con lapidi d'ossa, si gira dove si vuole
export const ANGOLO_SEGRETO = { x: 40, z: 100, r: 3 }; // regola 26: in fondo al vicolo laterale, 1 punto mutazione
export const ANGOLO_PREMIO = { x: 64, z: 128, r: 3 };
export const PREMIO = { x: 64.5, y: FONDO + 1, z: 128.5 }; // il piedistallo: 2 mele d'oro, una volta per giocatore
export const SEGRETO = { x: 40.5, y: FONDO + 3, z: 100.5 }; // il piedistallo dell'angolo segreto (sopra l'altezza del vicolo laterale)
export const PORTALE = { x: ARENA.x, y: FONDO + 1, z: ARENA.z + 12 };
// Regola 40: l'arena della Discarica senza fine, lontana dal sentiero, con il suo varco per tornare al Rifugio.
export const ONDE = { x: 300, z: 60, r: 18 };
export const PORTA_ONDE = { x: ONDE.x, y: FONDO + 1, z: ONDE.z + 15 };
export const CENTRO_ONDE = { x: ONDE.x + 0.5, y: FONDO + 1, z: ONDE.z + 0.5 };
export const PARTENZA = { x: 0.5, y: FONDO + 3, z: -9.5 }; // in piedi sul cumulo del risveglio
export const CENTRO_RADURA = { x: 0.5, y: FONDO + 1, z: -5.5 };
export const IMBOCCO = { x: 0.5, y: FONDO + 1, z: 4.5 }; // l'imbocco del vicolo: lì guarda la telecamera della scena
export const ARENA_BOIA = { x: ARENA.x + 0.5, y: FONDO + 1, z: ARENA.z + 0.5 }; // il Boia boss, in mezzo all'arena
// Il Boia boss è già davanti al portale quando si arriva: ci si mette quando un giocatore è a PREPARA_BOIA dal centro
// dell'arena (la nebbia, 24 blocchi, lo nasconde) e aspetta fermo; ad ARRIVO_ARENA si sveglia.
export const PREPARA_BOIA = ARENA.r + 20;
export const ARRIVO_ARENA = ARENA.r + 10;
export const CAMERA_SCENA = { x: 2.5, y: FONDO + 5.5, z: -14.5 }; // la telecamera della scena d'apertura: alle spalle del giocatore, verso il vicolo
// Quando il Boia è a DISTANZA_COLPO dal giocatore la telecamera gira di lato: da dietro, il giocatore copriva il colpo.
export const CAMERA_COLPO = { x: 4.8, y: FONDO + 4.2, z: -6.6 };
export const MIRA_COLPO = { x: 0.5, y: FONDO + 3.5, z: -8.3 };
export const DISTANZA_COLPO = 7;
export const NUM_CADAVERI = 12;
export const ALTEZZA_MAX = 14; // cumuli fuori dai muri
export const ARIA_LIBERA = 20; // sopra le zone aperte: sempre aria per tanti blocchi

// Il sentiero. Ogni punto: x, z, e (altezza del pavimento sopra FONDO), w (mezza larghezza); il tratto che parte
// da un punto ha la sua larghezza, la sua `zona` e, se c'è, `ponte`. La rampa della fossa: 10 punti su un cerchio di raggio 12,5,
// da nord girando verso ovest, sud ed est (270 gradi), da 6 blocchi di altezza fino al fondo.
const rampa = Array.from({ length: 10 }, (_, k) => {
  const a = (-30 * k * Math.PI) / 180;
  return { x: FOSSA.x + 12.5 * Math.sin(a), z: FOSSA.z - 12.5 * Math.cos(a), e: FOSSA.bordo * (1 - k / 9), w: 1.5, zona: "fossa" };
});
export const SENTIERO = [
  { x: 0, z: 6, e: 0, w: 2.5, zona: "vicolo" },
  { x: 0, z: 28, e: 0, w: 2.5, zona: "vicolo" },
  { x: 7, z: 44, e: 0, w: 2.5, zona: "vicolo" },
  { x: 7, z: 58, e: 1, w: 2.5, zona: "vicolo" },
  { x: -4, z: 74, e: 3, w: 2.5, zona: "vicolo" },
  { x: -4, z: 88, e: 5, w: 2.5, zona: "vicolo" },
  { x: -14, z: 100, e: 6, w: 2.5, zona: "vicolo" },
  { x: -10, z: 114, e: 6, w: 2.5, zona: "vicolo" },
  { x: 0, z: 118, e: 6, w: 2.5, zona: "vicolo" },
  { x: 10, z: 121, e: 6, w: 2, zona: "fossa" },
  ...rampa,
  { x: 19, z: 126, e: 0, w: 2, zona: "gola" },
  { x: 27, z: 118, e: 0, w: 2.5, zona: "gola" },
  { x: 40, z: 122, e: 0, w: 2.5, zona: "gola" },
  { x: 46, z: 138, e: 0, w: 2.5, zona: "gola" },
  { x: 46, z: 146, e: 0, w: 1.5, zona: "gola", ponte: true },
  { x: 46, z: 170, e: 0, w: 2.5, zona: "gola" },
  { x: 58, z: 182, e: 0, w: 2.5, zona: "gola" },
  { x: 52, z: 198, e: 0, w: 2.5, zona: "gola" },
  // Regola 26: i cunicoli, coperti e bui (la strada bassa, da fare in silenzio).
  { x: 60, z: 212, e: 0, w: 2, zona: "cunicoli" },
  { x: 60, z: 240, e: 0, w: 2, zona: "cunicoli" },
  { x: 48, z: 256, e: 0, w: 2, zona: "cunicoli" },
  { x: 48, z: 280, e: 0, w: 2, zona: "cunicoli" },
  { x: 62, z: 296, e: 0, w: 2, zona: "cunicoli" },
  // Il cimitero dei giganti: lo spiazzo CIMITERO.
  { x: 62, z: 312, e: 0, w: 2.5, zona: "cimitero" },
  { x: 50, z: 330, e: 0, w: 2.5, zona: "cimitero" },
  { x: 34, z: 346, e: 0, w: 2.5, zona: "cimitero" },
  { x: 24, z: 360, e: 0, w: 2.5, zona: "macello" },
  { x: ARENA.x, z: ARENA.z, e: 0, w: 2.5, zona: "macello" },
];
// Il bivio della gola: un passaggio stretto fino all'angolo del premio (non conta nel progresso).
export const RAMO = [
  { x: 46, z: 138, e: 0, w: 1.5, zona: "gola" },
  { x: 58, z: 136, e: 0, w: 1.5, zona: "gola" },
  { x: ANGOLO_PREMIO.x, z: ANGOLO_PREMIO.z, e: 0, w: 1.5, zona: "gola" },
];

// Regola 26: strade alternative che lasciano il sentiero e lo ritrovano più avanti (non contano nel progresso).
// 0. L'altura: sopra i cunicoli, all'aperto, sale fino a 8 blocchi; ci girano le Sentinelle.
// 1. Il vicolo laterale: a destra del vicolo delle ossa, con una crepa verso l'angolo segreto.
// 2. La crepa: stretta, dal vicolo laterale all'angolo segreto.
export const VARIANTI = [
  [
    { x: 60, z: 212, e: 0, w: 2, zona: "altura" },
    { x: 72, z: 220, e: 0, w: 2, zona: "altura" },
    { x: 80, z: 232, e: 6, w: 2, zona: "altura" },
    { x: 84, z: 256, e: 8, w: 2, zona: "altura" },
    { x: 80, z: 280, e: 8, w: 2, zona: "altura" },
    { x: 76, z: 298, e: 4, w: 2, zona: "altura" },
    { x: 62, z: 312, e: 0, w: 2, zona: "altura" },
  ],
  [
    { x: 7, z: 58, e: 1, w: 2, zona: "vicolo" },
    { x: 20, z: 72, e: 2, w: 2, zona: "vicolo" },
    { x: 22, z: 92, e: 2, w: 2, zona: "vicolo" },
    { x: 14, z: 108, e: 6, w: 2, zona: "vicolo" },
    { x: 0, z: 118, e: 6, w: 2, zona: "vicolo" },
  ],
  [
    { x: 22, z: 92, e: 2, w: 1, zona: "vicolo" },
    { x: 34, z: 94, e: 2, w: 1, zona: "vicolo" },
    { x: ANGOLO_SEGRETO.x, z: ANGOLO_SEGRETO.z, e: 2, w: 1, zona: "vicolo" },
  ],
];

// Lunghezza di ogni tratto e progresso (s) all'inizio di ogni punto.
function misura(punti) {
  const inizio = [0];
  for (let i = 1; i < punti.length; i++) inizio.push(inizio[i - 1] + Math.hypot(punti[i].x - punti[i - 1].x, punti[i].z - punti[i - 1].z));
  return inizio;
}
const S_PUNTI = misura(SENTIERO);
export const LUNGHEZZA = S_PUNTI[S_PUNTI.length - 1];
export const S_ARENA = S_PUNTI[SENTIERO.length - 2]; // dove il sentiero entra nell'arena

// Il punto di un tratto più vicino a (x, z): distanza d, frazione f lungo il tratto, scostamento laterale t
// (con segno: positivo a destra di chi cammina).
function sulTratto(a, b, x, z) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l2 = dx * dx + dz * dz || 1;
  const f = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
  const px = a.x + dx * f;
  const pz = a.z + dz * f;
  const l = Math.sqrt(l2);
  return { d: Math.hypot(x - px, z - pz), f, t: ((x - a.x) * dz - (z - a.z) * dx) / l };
}
function vicinoA(punti, inizio, x, z) {
  let meglio = null;
  for (let i = 0; i < punti.length - 1; i++) {
    const a = punti[i];
    const b = punti[i + 1];
    const q = sulTratto(a, b, x, z);
    // Conta la distanza dal bordo (d - w), così i tratti larghi vincono su quelli stretti. La larghezza è quella
    // del punto di partenza per tutto il tratto; l'altezza invece sale e scende piano tra un punto e l'altro.
    const w = a.w;
    if (meglio && q.d - w >= meglio.d - meglio.w) continue;
    meglio = { ...q, i, w, e: a.e + (b.e - a.e) * q.f, s: inizio[i] + q.f * (inizio[i + 1] - inizio[i]), zona: a.zona, ponte: a.ponte === true };
  }
  return meglio;
}
const S_RAMO = misura(RAMO);
const S_VARIANTI = VARIANTI.map(misura);

// Il punto della strada alternativa `via` al suo progresso s (per i gruppi fuori dal sentiero).
export function puntoSu(via, s) {
  const punti = VARIANTI[via];
  const inizio = S_VARIANTI[via];
  const ss = Math.max(0, Math.min(inizio[inizio.length - 1], Number(s) || 0));
  let i = 0;
  while (i < punti.length - 2 && inizio[i + 1] < ss) i++;
  const a = punti[i];
  const b = punti[i + 1];
  const l = inizio[i + 1] - inizio[i] || 1;
  const f = (ss - inizio[i]) / l;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, e: a.e + (b.e - a.e) * f, w: a.w, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l, zona: a.zona };
}
export const lunghezzaVia = (via) => S_VARIANTI[via][S_VARIANTI[via].length - 1];

// Dove si trova (x, z) rispetto al sentiero: s = progresso (blocchi dall'imbocco del vicolo), d = distanza dalla
// linea, w = mezza larghezza lì, e = altezza del pavimento lì, zona, ponte.
export const progresso = (x, z) => vicinoA(SENTIERO, S_PUNTI, x, z);

// Il punto del sentiero al progresso s (con altezza del pavimento e direzione di marcia).
export function puntoA(s) {
  const ss = Math.max(0, Math.min(LUNGHEZZA, Number(s) || 0));
  let i = 0;
  while (i < SENTIERO.length - 2 && S_PUNTI[i + 1] < ss) i++;
  const a = SENTIERO[i];
  const b = SENTIERO[i + 1];
  const l = S_PUNTI[i + 1] - S_PUNTI[i] || 1;
  const f = (ss - S_PUNTI[i]) / l;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, e: a.e + (b.e - a.e) * f, w: a.w, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l, zona: a.zona, ponte: a.ponte === true };
}

const dentroDisco = (c, x, z) => Math.hypot(x + 0.5 - c.x - 0.5, z + 0.5 - c.z - 0.5) - c.r;

// La zona aperta più vicina a (x, z) e la distanza dal suo bordo (<= 0 = dentro). base = altezza del pavimento
// accanto (per l'altezza dei muri); ponte = la più vicina è il ponte (allora intorno c'è il vuoto).
function piuVicina(x, z) {
  const ax = Math.abs(x);
  const candidati = [];
  candidati.push({ nome: "radura", dist: Math.max(ax - 8, -16 - z, z - 6), base: 0 });
  const p = progresso(x, z);
  candidati.push({ nome: "sentiero", dist: p.d - p.w, base: Math.round(p.e), ponte: p.ponte, p });
  const r = vicinoA(RAMO, S_RAMO, x, z);
  candidati.push({ nome: "ramo", dist: r.d - r.w, base: 0, p: r });
  VARIANTI.forEach((punti, i) => {
    const v = vicinoA(punti, S_VARIANTI[i], x, z);
    candidati.push({ nome: "ramo", dist: v.d - v.w, base: Math.round(v.e), p: v });
  });
  candidati.push({ nome: "cimitero", dist: dentroDisco(CIMITERO, x, z), base: 0 });
  candidati.push({ nome: "segreto", dist: dentroDisco(ANGOLO_SEGRETO, x, z), base: 2 });
  candidati.push({ nome: "fossa", dist: dentroDisco(FOSSA, x, z), base: FOSSA.bordo });
  candidati.push({ nome: "arena", dist: dentroDisco(ARENA, x, z), base: 0 });
  candidati.push({ nome: "onde", dist: dentroDisco(ONDE, x, z), base: 0 });
  candidati.push({ nome: "premio", dist: dentroDisco(ANGOLO_PREMIO, x, z), base: 0 });
  // Dentro più zone: vince il sentiero (la rampa sta dentro la fossa, l'ingresso dentro l'arena), poi le
  // strade più alte (dove l'altura riscende sul sentiero), poi il resto.
  const dentro = candidati.filter((c) => c.dist <= 0);
  if (dentro.length) {
    const sent = dentro.find((c) => c.nome === "sentiero");
    if (sent) return sent;
    const rami = dentro.filter((c) => c.nome === "ramo");
    if (rami.length) return rami.reduce((m, c) => (c.p.e > m.p.e ? c : m));
    return dentro[0];
  }
  return candidati.reduce((m, c) => (c.dist < m.dist ? c : m));
}

const modulo = (n, m) => ((n % m) + m) % m;

// "radura", "vicolo", "fossa", "gola", "macello", "muro", "vuoto" o "fuori".
export function zona(x, z) {
  const c = piuVicina(x, z);
  if (c.dist <= 0) {
    if (c.nome === "sentiero") return c.p.zona;
    if (c.nome === "ramo") return c.p.zona;
    if (c.nome === "premio") return "gola";
    if (c.nome === "cimitero") return "cimitero";
    if (c.nome === "segreto") return "vicolo";
    if (c.nome === "fossa") return "fossa";
    if (c.nome === "arena") return "macello";
    if (c.nome === "onde") return "onde";
    return "radura";
  }
  if (c.ponte && c.dist <= VUOTO_PONTE) return "vuoto";
  if (c.dist <= MARGINE_MURO) return "muro";
  return "fuori";
}

const APERTE = new Set(["radura", "vicolo", "fossa", "gola", "macello", "cunicoli", "altura", "cimitero", "onde"]);
export const eAperta = (x, z) => APERTE.has(zona(x, z));

export const CARNE = "coop:ammasso_carne";
export const OSSA = "coop:mucchio_ossa";
export const CADAVERE = "coop:cadavere_mutato";
export const TERRA = "minecraft:packed_mud";
export const SANGUE = "minecraft:nether_wart_block";
export const LUCE = "minecraft:crying_obsidian";
export const CORNICE = "minecraft:obsidian";
export const VELO = "coop:velo"; // il velo viola di un varco acceso; "coop:asse" 0 = varco lungo x, 1 = lungo z

// Numero "casuale" in [0, 1) che dipende solo da x, z e sale.
export function caso(x, z, sale) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul((sale + SEME) | 0, -1028477379);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Rumore morbido: valori casuali su una griglia di lato `passo`, raccordati tra loro.
function rumore(x, z, passo, sale) {
  const gx = Math.floor(x / passo);
  const gz = Math.floor(z / passo);
  const fx = x / passo - gx;
  const fz = z / passo - gz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = caso(gx, gz, sale);
  const b = caso(gx + 1, gz, sale);
  const c = caso(gx, gz + 1, sale);
  const d = caso(gx + 1, gz + 1, sale);
  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}

// Altezza dei cumuli fuori dai muri (0-14 blocchi sopra il pavimento).
export function altezzaCumulo(x, z) {
  const n = 0.65 * rumore(x, z, 11, 1) + 0.35 * rumore(x, z, 5, 2);
  return Math.min(ALTEZZA_MAX, Math.floor((Math.max(0, n - 0.15) / 0.85) * 15));
}

const materiale = (x, z) => (rumore(x, z, 7, 3) > 0.68 ? OSSA : CARNE);

export const SBARRE = "minecraft:iron_bars";
export const PIETRA_CREPATA = "minecraft:cracked_polished_blackstone_bricks";
export const PIEDISTALLO = "minecraft:gilded_blackstone";
export const ALTARE = "coop:altare_carne";
export const RICORDO = "coop:ricordo";

// Regola 24: un Altare di carne a ogni punto di ripresa (i gruppi sul sentiero), sul bordo destro del sentiero.
export const ALTARI = GRUPPI.filter((g) => g.via === undefined).map((g) => {
  const p = puntoA(g.s);
  // Sul bordo destro; se lì c'è già il muro (in curva), sul bordo sinistro, se no più verso il centro.
  return { s: g.s, ...sulBordo(p, [-(p.w - 0.7), p.w - 0.7, -(p.w - 1.2), p.w - 1.2]) };
});
function sulBordo(p, lati) {
  for (const lato of lati) {
    const x = Math.floor(p.x - p.dz * lato);
    const z = Math.floor(p.z + p.dx * lato);
    if (eAperta(x, z) && Math.hypot(x - p.x, z - p.z) <= p.w) return { x, z };
  }
  return { x: Math.floor(p.x), z: Math.floor(p.z) };
}
// Regola 38: gli 8 Ricordi degli Scarti, sul bordo sinistro (gli altari stanno a destra), lontani dagli altari;
// il quarto e il settimo sulle strade alternative.
export const RICORDI = [{ s: 15 }, { s: 95 }, { s: 245 }, { s: 50, via: 1 }, { s: 360 }, { s: 400 }, { s: 60, via: 0 }, { s: 480 }].map((r) => {
  const p = r.via === undefined ? puntoA(r.s) : puntoSu(r.via, r.s);
  return { ...r, ...sulBordo(p, [p.w - 0.7, -(p.w - 0.7), p.w - 1.2, -(p.w - 1.2)]) };
});
const DOVE_RICORDI = new Set(RICORDI.map((r) => `${r.x},${r.z}`));
const DOVE_ALTARI = new Set(ALTARI.map((a) => `${a.x},${a.z}`));

// La cornice di un varco (larga 5, alta 6, varco 3x5) nella colonna (x, z), con la soglia che fa luce. Con `velo`
// il varco è sempre acceso (quello del portale lo accende portale.js quando il Boia è morto).
function cornice(porta, x, z, pezzi, singoli, velo = false) {
  if (z !== porta.z || Math.abs(x - porta.x) > 2) return;
  pezzi[pezzi.length - 1].blocco = LUCE;
  if (Math.abs(x - porta.x) === 2) pezzi.push({ da: FONDO + 1, a: FONDO + 6, blocco: CORNICE });
  else {
    singoli.push({ y: FONDO + 6, blocco: CORNICE });
    if (velo) for (let y = FONDO + 1; y <= FONDO + 5; y++) singoli.push({ y, blocco: VELO, stati: { "coop:asse": 0 } });
  }
}

// Una colonna: `pezzi` da riempire ({ da, a, blocco }, y compresi), `singoli` da mettere dopo
// ({ y, blocco, stati? }) e `aria` ({ da, a } o null) da svuotare prima.
export function colonna(x, z) {
  const c = piuVicina(x, z);
  const z0 = zona(x, z);
  if (z0 === "vuoto") return { pezzi: [], singoli: [], aria: null };
  if (z0 === "fuori") {
    const h = altezzaCumulo(x, z);
    const singoli = [];
    if (h >= 1 && caso(x, z, 4) < 0.02) {
      singoli.push({ y: FONDO + h + 1, blocco: CADAVERE, stati: { "coop:variante": caso(x, z, 5) < 0.5 ? 0 : 1, "coop:giro": Math.floor(caso(x, z, 6) * 4) } });
    }
    return { pezzi: [{ da: FONDO, a: FONDO + h, blocco: materiale(x, z) }], singoli, aria: null };
  }
  if (z0 === "muro") {
    const h = c.base + 7 + Math.floor(caso(x, z, 7) * 3);
    const singoli = [];
    const faccia = eAperta(x + 1, z) || eAperta(x - 1, z) || eAperta(x, z + 1) || eAperta(x, z - 1);
    if (faccia && modulo(x + z, 10) === 0) singoli.push({ y: FONDO + c.base + 2, blocco: LUCE });
    return { pezzi: [{ da: FONDO, a: FONDO + h, blocco: caso(x, z, 8) < 0.25 ? OSSA : CARNE }], singoli, aria: null };
  }
  // Zone aperte: pavimento di terra battuta all'altezza del sentiero (sotto, carne), aria sopra.
  const sentiero = c.nome === "sentiero" || c.nome === "ramo" ? c.p : null;
  const e = sentiero ? Math.round(sentiero.e) : c.nome === "segreto" ? 2 : 0;
  const aria = { da: FONDO + e + 1, a: FONDO + e + ARIA_LIBERA };
  const singoli = [];
  // Il ponte d'ossa sul vuoto: solo il piano di calpestio.
  if (sentiero?.ponte) return { pezzi: [{ da: FONDO + e, a: FONDO + e, blocco: OSSA }], singoli, aria };
  let terra = TERRA;
  if (z0 === "vicolo" && sentiero) {
    if (Math.round(sentiero.t) === Math.round(Math.sin(sentiero.s / 6) * 1.6) || caso(x, z, 9) < 0.08) terra = SANGUE;
  } else if (caso(x, z, 9) < 0.05) terra = SANGUE;
  const pezzi = [];
  if (e > 0) pezzi.push({ da: FONDO, a: FONDO + e - 1, blocco: caso(x, z, 8) < 0.25 ? OSSA : CARNE });
  pezzi.push({ da: FONDO + e, a: FONDO + e, blocco: terra });
  if (z0 === "radura") {
    // Il cumulo del risveglio, intorno a (0, -10): alto 2 al centro, 1 sul bordo.
    const d2 = x * x + (z + 10) * (z + 10);
    const h = d2 <= 1 ? 2 : d2 <= 5 ? 1 : 0;
    if (h > 0) pezzi.push({ da: FONDO + 1, a: FONDO + h, blocco: CARNE });
  }
  // Gola delle costole: ogni 8 blocchi di sentiero una costola d'ossa fa da arco, 8-9 blocchi sopra.
  if (z0 === "gola" && c.nome === "sentiero" && modulo(Math.round(sentiero.s), 8) === 0) {
    singoli.push({ y: FONDO + e + (Math.abs(sentiero.t) < 1.5 ? 9 : 8), blocco: OSSA });
  }
  // L'angolo del premio: un piedistallo d'oro e pietra nera in mezzo. L'angolo segreto: uguale, con la luce.
  if (Math.floor(PREMIO.x) === x && Math.floor(PREMIO.z) === z) pezzi.push({ da: FONDO + 1, a: FONDO + 1, blocco: PIEDISTALLO });
  if (Math.floor(SEGRETO.x) === x && Math.floor(SEGRETO.z) === z) pezzi.push({ da: FONDO + e + 1, a: FONDO + e + 1, blocco: PIEDISTALLO });
  if (c.nome === "segreto" && Math.abs(x - Math.floor(SEGRETO.x)) === 2 && Math.abs(z - Math.floor(SEGRETO.z)) === 2) pezzi.push({ da: FONDO + e + 1, a: FONDO + e + 1, blocco: LUCE });
  // Regola 24: l'Altare di carne.
  if (DOVE_ALTARI.has(`${x},${z}`)) pezzi.push({ da: FONDO + e + 1, a: FONDO + e + 1, blocco: ALTARE });
  if (DOVE_RICORDI.has(`${x},${z}`)) pezzi.push({ da: FONDO + e + 1, a: FONDO + e + 1, blocco: RICORDO });
  // Regola 26: i cunicoli hanno il tetto (3 blocchi d'aria), con una luce ogni 6 blocchi.
  if (z0 === "cunicoli" && c.nome === "sentiero") {
    const luce = modulo(Math.round(sentiero.s), 6) === 0 && Math.abs(sentiero.t) < 0.6;
    pezzi.push({ da: FONDO + e + 4, a: FONDO + e + 5, blocco: luce ? LUCE : CARNE, tetto: true });
  }
  // Il cimitero: lapidi d'ossa alte 2-3 sparse fuori dal sentiero, per nascondersi.
  if (z0 === "cimitero" && (c.nome !== "sentiero" || c.p.d > c.p.w + 0.5) && caso(x, z, 11) < 0.07) {
    pezzi.push({ da: FONDO + 1, a: FONDO + 2 + Math.floor(caso(x, z, 12) * 2), blocco: OSSA });
  }
  if (z0 === "macello") {
    const r = Math.hypot(x + 0.5 - ARENA.x - 0.5, z + 0.5 - ARENA.z - 0.5);
    // Il cerchio di pietra crepata.
    if (r >= 6 && r < 7) pezzi[pezzi.length - 1].blocco = PIETRA_CREPATA;
    // Otto pilastri di sbarre a 11 blocchi dal centro, lontani dall'ingresso e dal portale.
    for (let k = 0; k < 8; k++) {
      const a = ((22.5 + 45 * k) * Math.PI) / 180;
      if (c.nome !== "sentiero" && Math.round(ARENA.x + 11 * Math.cos(a)) === x && Math.round(ARENA.z + 11 * Math.sin(a)) === z) pezzi.push({ da: FONDO + 1, a: FONDO + 5, blocco: SBARRE });
    }
    // Il Portale della Discarica: cornice di ossidiana larga 5 e alta 6, varco 3x5, soglia di ossidiana piangente.
    cornice(PORTALE, x, z, pezzi, singoli);
  }
  if (z0 === "onde") {
    const r = Math.hypot(x - ONDE.x, z - ONDE.z);
    if (r >= 8 && r < 9) pezzi[pezzi.length - 1].blocco = PIETRA_CREPATA;
    // Sei spuntoni d'ossa a 12 blocchi dal centro, per ripararsi dagli Sputatori.
    for (let k = 0; k < 6; k++) {
      const a = ((60 * k) * Math.PI) / 180;
      if (Math.abs(x - Math.round(ONDE.x + 12 * Math.cos(a))) + Math.abs(z - Math.round(ONDE.z + 12 * Math.sin(a))) <= 1) pezzi.push({ da: FONDO + 1, a: FONDO + 3 + (k % 2), blocco: OSSA });
    }
    cornice(PORTA_ONDE, x, z, pezzi, singoli, true);
  }
  return { pezzi, singoli, aria };
}

// Un punto sul sentiero al progresso s (per i punti di ripresa): in mezzo al sentiero, un blocco sopra il pavimento.
export function puntoSicuro(s) {
  const p = puntoA(s);
  const x = Math.floor(p.x);
  const z = Math.floor(p.z);
  return { x: x + 0.5, y: cima(x, z), z: z + 0.5 };
}

// Regola 42: il Boia della scena arriva a piedi dal vicolo. Parte al progresso S_BOIA_SCENA, dietro la curva e oltre
// la nebbia (la telecamera non lo vede comparire), corre finché è nascosto (si aspetta meno), poi si trascina.
export const S_BOIA_SCENA = 34;
export const S_BOIA_VISIBILE = 4; // qui esce dalla nebbia: ruggito e telecamera su di lui
export const passoBoiaScena = (s) => (s > 8 ? 0.5 : 0.12); // blocchi per tick
export function stradaBoia(s) {
  const p = puntoA(s);
  const x = p.x + 0.5;
  const z = p.z + 0.5;
  return { x, y: cima(x, z), z };
}

// Dove si sta in piedi nella colonna (x, z): un blocco sopra il pezzo più alto.
export function cima(x, z) {
  const pezzi = colonna(Math.floor(x), Math.floor(z)).pezzi.filter((p) => !p.tetto);
  return pezzi.length ? Math.max(...pezzi.map((p) => p.a)) + 1 : FONDO + 1;
}

// Regola 10: i cadaveri degli Scarti (mezzi umani) sparsi nella radura, girati a caso, e quale ha le Braccia-spada.
// `rnd` dà numeri in [0, 1) (Math.random nel gioco). Mai sul cumulo del risveglio né sulla strada del Boia
// della scena (x vicino a 0, verso il vicolo), sempre ad almeno 2,5 blocchi l'uno dall'altro.
export function postiCadaveri(rnd = Math.random) {
  const posti = [];
  for (let prova = 0; posti.length < NUM_CADAVERI && prova < 5000; prova++) {
    const x = Math.floor(rnd() * 15) - 7;
    const z = Math.floor(rnd() * 20) - 15;
    if (x * x + (z + 10) * (z + 10) <= 9) continue; // cumulo del risveglio
    if (Math.abs(x) <= 1 && z > -8) continue; // strada del Boia
    if (posti.some((p) => (p.x - x - 0.5) ** 2 + (p.z - z - 0.5) ** 2 < 6.25)) continue;
    posti.push({ x: x + 0.5, y: FONDO + 1, z: z + 0.5, giro: Math.floor(rnd() * 360) });
  }
  return { posti, armato: Math.floor(rnd() * posti.length) };
}

// Il giocatore è dentro il varco del portale?
export function nelPortale({ x, y, z }, porta = PORTALE) {
  return Math.abs(x - porta.x - 0.5) <= 1.6 && y >= FONDO + 0.5 && y <= FONDO + 6 && z >= porta.z - 0.2 && z <= porta.z + 1.2;
}
// Vicino a un Ricordo? Restituisce il suo numero, o -1.
export const alRicordo = ({ x, y, z }) => RICORDI.findIndex((r) => Math.hypot(x - r.x - 0.5, z - r.z - 0.5) <= 1.7 && Math.abs(y - cima(r.x, r.z)) <= 2);
// Regola 40: dove compare il nemico k di `quanti` nell'arena: su un cerchio vicino al muro.
export function postoOnda(k, quanti, giro = 0) {
  const a = ((k + giro) / quanti) * Math.PI * 2;
  return { x: ONDE.x + 0.5 + (ONDE.r - 4) * Math.cos(a), y: FONDO + 1, z: ONDE.z + 0.5 + (ONDE.r - 4) * Math.sin(a) };
}

// Dove dorme il Mutato numero `k` del gruppo con il punto di ripresa al progresso `sGruppo`: 14 blocchi più
// avanti sul sentiero, a file di tre di traverso. Con `via`, sulla strada alternativa (senza i 14 blocchi).
export function postoMutato(sGruppo, k, via) {
  const p = via === undefined ? puntoA(sGruppo + 14 + Math.floor(k / 3) * 2) : puntoSu(via, sGruppo + Math.floor(k / 3) * 2);
  const lato = ((k % 3) - 1) * Math.min(1.5, p.w - 0.8);
  const x = p.x - p.dz * lato;
  const z = p.z + p.dx * lato;
  return { x, y: cima(x, z), z };
}

// Vicino al premio (l'angolo nascosto del bivio)?
export const alPremio = ({ x, y, z }) => Math.hypot(x - PREMIO.x, z - PREMIO.z) <= 2 && Math.abs(y - PREMIO.y) <= 2;
export const alSegreto = ({ x, y, z }) => Math.hypot(x - SEGRETO.x, z - SEGRETO.z) <= 2 && Math.abs(y - SEGRETO.y) <= 2;
