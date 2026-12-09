// Eclissi Viola: com'è fatta la Discarica, colonna per colonna. Regole pure (senza @minecraft/server),
// così le prove automatiche le controllano da sole. Stesso punto = sempre la stessa colonna (seme fisso).
//
// Pianta (x verso est, z verso il portale):
//   radura di partenza  |x| <= 8,  -16 <= z <= 6     (si apre solo sul vicolo)
//   vicolo              |x| <= 2,    6 <  z <= 200   (muri ai lati, luci deboli, strisce di sangue)
//   piazzola del portale |x| <= 5, 200 <  z <= 212   (portale a z 208, varco |x| <= 1)
//   intorno a tutto: muri di cumuli alti 7-9; oltre, cumuli a perdita d'occhio.

export const SEME = 412; // l'anno dell'Eclissi
export const FONDO = 60; // il pavimento: sotto c'è il vuoto
export const RAGGIO_CHUNK = 3; // quanti chunk intorno al giocatore si costruiscono
export const FINE_VICOLO = 200;
export const PORTALE = { x: 0, y: FONDO + 1, z: 208 };
export const PARTENZA = { x: 0.5, y: FONDO + 3, z: -9.5 }; // in piedi sul cumulo del risveglio
export const CENTRO_RADURA = { x: 0.5, y: FONDO + 1, z: -5.5 };
export const ARRIVO_BOIA = { x: 0.5, y: FONDO + 1, z: 4.5 }; // dove compare il Boia della scena, all'imbocco del vicolo
export const ARENA_BOIA = { x: 0.5, y: FONDO + 1, z: 204.5 }; // il Boia boss, davanti al portale
export const CAMERA_SCENA = { x: 2.5, y: FONDO + 5.5, z: -14.5 }; // la telecamera della scena d'apertura: alle spalle del giocatore, verso il vicolo
export const NUM_CADAVERI = 12;
export const ALTEZZA_MAX = 14; // cumuli fuori dai muri
export const ARIA_LIBERA = 20; // sopra radura, vicolo e piazzola: sempre aria per tanti blocchi

export const CARNE = "coop:ammasso_carne";
export const OSSA = "coop:mucchio_ossa";
export const CADAVERE = "coop:cadavere_mutato";
export const TERRA = "minecraft:packed_mud";
export const SANGUE = "minecraft:nether_wart_block";
export const LUCE = "minecraft:crying_obsidian";
export const CORNICE = "minecraft:obsidian";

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

const modulo = (n, m) => ((n % m) + m) % m;

// "radura", "vicolo", "piazzola", "muro" o "fuori".
export function zona(x, z) {
  const ax = Math.abs(x);
  if (ax <= 8 && z >= -16 && z <= 6) return "radura";
  if (ax <= 2 && z > 6 && z <= FINE_VICOLO) return "vicolo";
  if (ax <= 5 && z > FINE_VICOLO && z <= 212) return "piazzola";
  if (ax <= 12 && z >= -20 && z <= 10) return "muro";
  if (ax <= 6 && z > 6 && z <= FINE_VICOLO) return "muro";
  if (ax <= 9 && z > FINE_VICOLO - 4 && z <= 216) return "muro";
  return "fuori";
}

const APERTE = new Set(["radura", "vicolo", "piazzola"]);
export const eAperta = (x, z) => APERTE.has(zona(x, z));

// Altezza dei cumuli fuori dai muri (0-14 blocchi sopra il pavimento).
export function altezzaCumulo(x, z) {
  const n = 0.65 * rumore(x, z, 11, 1) + 0.35 * rumore(x, z, 5, 2);
  return Math.min(ALTEZZA_MAX, Math.floor((Math.max(0, n - 0.15) / 0.85) * 15));
}

const materiale = (x, z) => (rumore(x, z, 7, 3) > 0.68 ? OSSA : CARNE);

// Una colonna: `pezzi` da riempire ({ da, a, blocco }, y compresi), `singoli` da mettere dopo
// ({ y, blocco, stati? }) e `aria` ({ da, a } o null) da svuotare prima.
export function colonna(x, z) {
  const z0 = zona(x, z);
  if (z0 === "fuori") {
    const h = altezzaCumulo(x, z);
    const singoli = [];
    if (h >= 1 && caso(x, z, 4) < 0.02) {
      singoli.push({ y: FONDO + h + 1, blocco: CADAVERE, stati: { "coop:variante": caso(x, z, 5) < 0.5 ? 0 : 1, "coop:giro": Math.floor(caso(x, z, 6) * 4) } });
    }
    return { pezzi: [{ da: FONDO, a: FONDO + h, blocco: materiale(x, z) }], singoli, aria: null };
  }
  if (z0 === "muro") {
    const h = 7 + Math.floor(caso(x, z, 7) * 3);
    const singoli = [];
    const faccia = eAperta(x + 1, z) || eAperta(x - 1, z) || eAperta(x, z + 1) || eAperta(x, z - 1);
    if (faccia && modulo(x + z, 10) === 0) singoli.push({ y: FONDO + 2, blocco: LUCE });
    return { pezzi: [{ da: FONDO, a: FONDO + h, blocco: caso(x, z, 8) < 0.25 ? OSSA : CARNE }], singoli, aria: null };
  }
  // Zone aperte: pavimento di terra battuta, aria sopra.
  const aria = { da: FONDO + 1, a: FONDO + ARIA_LIBERA };
  let terra = TERRA;
  if (z0 === "vicolo") {
    if (x === Math.round(Math.sin(z / 6) * 1.6) || caso(x, z, 9) < 0.08) terra = SANGUE;
  } else if (caso(x, z, 9) < 0.05) terra = SANGUE;
  const pezzi = [{ da: FONDO, a: FONDO, blocco: terra }];
  if (z0 === "radura") {
    // Il cumulo del risveglio, intorno a (0, -10): alto 2 al centro, 1 sul bordo.
    const d2 = x * x + (z + 10) * (z + 10);
    const h = d2 <= 1 ? 2 : d2 <= 5 ? 1 : 0;
    if (h > 0) pezzi.push({ da: FONDO + 1, a: FONDO + h, blocco: CARNE });
  }
  const singoli = [];
  // Il Portale della Discarica: cornice di ossidiana larga 5 e alta 6, varco 3x5, soglia di ossidiana piangente.
  if (z0 === "piazzola" && z === PORTALE.z && Math.abs(x) <= 2) {
    pezzi[0].blocco = LUCE;
    if (Math.abs(x) === 2) pezzi.push({ da: FONDO + 1, a: FONDO + 6, blocco: CORNICE });
    else singoli.push({ y: FONDO + 6, blocco: CORNICE });
  }
  return { pezzi, singoli, aria };
}

// Un punto sul sentiero alla distanza z (per i punti di ripresa e per far comparire i Mutati).
export function puntoSicuro(z) {
  const zz = Math.max(-15, Math.min(211, Math.floor(z)));
  const cima = Math.max(...colonna(0, zz).pezzi.map((p) => p.a));
  return { x: 0.5, y: cima + 1, z: zz + 0.5 };
}

// Dove si sta in piedi nella colonna (x, z): un blocco sopra il pezzo più alto.
export function cima(x, z) {
  return Math.max(...colonna(Math.floor(x), Math.floor(z)).pezzi.map((p) => p.a)) + 1;
}

// Regola 10: i cadaveri dei Mutati sparsi nella radura, girati a caso, e quale ha le Braccia-spada.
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
export function nelPortale({ x, y, z }) {
  return Math.abs(x - 0.5) <= 1.6 && y >= FONDO + 0.5 && y <= FONDO + 6 && z >= PORTALE.z - 0.2 && z <= PORTALE.z + 1.2;
}

// Dove compare il Mutato numero `k` di un'ondata che parte a `zOndata`: avanti nel vicolo, a file di tre.
export function postoMutato(zOndata, k) {
  const z = zOndata + 14 + Math.floor(k / 3) * 2;
  const { y } = puntoSicuro(z);
  return { x: 0.5 + ((k % 3) - 1) * 1.5, y, z: z + 0.5 };
}
