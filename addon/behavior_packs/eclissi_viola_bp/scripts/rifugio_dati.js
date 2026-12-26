// Eclissi Viola: com'è fatto il Rifugio nella Crepa (regola 35), colonna per colonna. Regole pure, come
// discarica_dati.js: le prove automatiche le controllano da sole.
// Una caverna rotonda: si arriva da sud (z negativa); in mezzo la piazza con la Custode e l'Altare; a ovest la Fucina;
// a est il varco per la Discarica senza fine; a nord il cancello della Prigione e i manichini; ai lati i giacigli.
export const PIANO = 64; // il pavimento
export const RAGGIO = 17; // la caverna; intorno 3 blocchi di roccia
export const GUSCIO = RAGGIO + 3;
const ALTO = PIANO + 15;
export const ARRIVO = { x: 0.5, y: PIANO + 1, z: -12.5 };
export const POSTO_CUSTODE = { x: 0.5, y: PIANO + 1, z: -2.5 };
export const POSTI_MANICHINI = [{ x: -7.5, y: PIANO + 1, z: 9.5 }, { x: -4.5, y: PIANO + 1, z: 11.5 }];
export const ALTARE = { x: 0, z: 4 };
export const FUCINA = { x: -11, z: 0 };
export const VARCO = { x: 13, z: 0 }; // la soglia del varco: x fissa, z da -1 a 1
export const CANCELLO = { z: 14 };
export const CARTELLO = { x: 3, y: PIANO + 1, z: 12 };

export const VELO = "coop:velo"; // il velo viola del varco: si attraversa
// Luce senza lampada, 3 blocchi sopra il pavimento: con le sole lanterne la Custode e il cancello non si vedevano (24/12).
const CHIARORE = "minecraft:light_block_14";
export const LUCI = [[0, -5], [0, 1], [0, 7], [0, 12], [-9, 0], [9, 0], [0, -11], [-6, 10], [-8, -8], [8, -8], [7, 9]];

const ROCCIA = "minecraft:deepslate";
// Quello che sta sul pavimento: { x, z, da, a (altezze sopra il pavimento), blocco }.
const riempi = (x0, x1, z0, z1, da, a, blocco) => {
  const l = [];
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) l.push({ x, z, da, a, blocco });
  return l;
};
const OGGETTI = [
  { ...ALTARE, da: 1, a: 1, blocco: "coop:altare_carne" },
  { ...FUCINA, da: 1, a: 1, blocco: "coop:fucina_carne" },
  // La Fucina: camino di pietra nera con la carne che brucia.
  ...riempi(-14, -13, -2, 2, 1, 3, "minecraft:polished_blackstone_bricks"),
  ...riempi(-13, -13, -1, 1, 1, 1, "minecraft:magma"),
  { x: -12, z: 3, da: 1, a: 1, blocco: "minecraft:anvil" },
  { x: -11, z: -3, da: 1, a: 2, blocco: "coop:mucchio_ossa" },
  // Il varco per la Discarica senza fine: cornice di ossidiana larga 5 e alta 6, dietro la roccia.
  ...riempi(VARCO.x, VARCO.x, -2, -2, 1, 6, "minecraft:obsidian"),
  ...riempi(VARCO.x, VARCO.x, 2, 2, 1, 6, "minecraft:obsidian"),
  ...riempi(VARCO.x, VARCO.x, -1, 1, 6, 6, "minecraft:obsidian"),
  ...riempi(VARCO.x + 1, RAGGIO, -4, 4, 1, 14, ROCCIA),
  // Il cancello della Prigione, chiuso.
  ...riempi(-2, 2, CANCELLO.z, CANCELLO.z, 1, 4, "minecraft:iron_bars"),
  ...riempi(-4, -3, CANCELLO.z, CANCELLO.z, 1, 5, "minecraft:polished_blackstone_bricks"),
  ...riempi(3, 4, CANCELLO.z, CANCELLO.z, 1, 5, "minecraft:polished_blackstone_bricks"),
  ...riempi(-2, 2, CANCELLO.z, CANCELLO.z, 5, 5, "minecraft:polished_blackstone_bricks"),
  // Giacigli dei superstiti: paglia, stracci e botti.
  ...riempi(-11, -9, -8, -8, 1, 1, "minecraft:hay_block"),
  ...riempi(-8, -6, -11, -11, 1, 1, "minecraft:brown_wool"),
  { x: -11, z: -6, da: 1, a: 1, blocco: "minecraft:barrel" },
  { x: -5, z: -13, da: 1, a: 2, blocco: "minecraft:barrel" },
  // L'angolo della memoria: scaffali e un Ricordo.
  ...riempi(7, 10, -10, -10, 1, 3, "minecraft:bookshelf"),
  { x: 8, z: -8, da: 1, a: 1, blocco: "coop:ricordo" },
];
const LAMPADE = [[-6, -5], [6, -5], [-6, 6], [6, 6], [11, 8], [-12, 7]];

const caso = (x, z) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const soffitto = (x, z) => PIANO + 7 + Math.round(5 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / (RAGGIO + 1) ** 2)));

// { pezzi: [{ da, a, blocco }], singoli: [{ y, blocco, stati? }] }, dal basso in alto; null = fuori dal Rifugio.
export function colonnaRifugio(x, z) {
  const r = Math.hypot(x, z);
  if (r > GUSCIO) return null;
  if (r > RAGGIO) return { pezzi: [{ da: PIANO - 3, a: ALTO, blocco: ROCCIA }], singoli: [] };
  let terra = caso(x, z) < 0.3 ? "minecraft:cobbled_deepslate" : "minecraft:deepslate_tiles";
  if (r < 6.5) terra = r >= 5.5 ? "minecraft:polished_blackstone_bricks" : "minecraft:stone_bricks";
  else if (Math.abs(x) <= 1 || Math.abs(z) <= 1) terra = "minecraft:stone_bricks"; // i vialetti
  if (x === VARCO.x && Math.abs(z) <= 1) terra = "minecraft:crying_obsidian";
  const tetto = soffitto(x, z);
  const crepa = Math.abs(z) <= 13 && Math.abs(x - Math.round(Math.sin(z / 3.5) * 2)) <= (Math.abs(z) < 7 ? 1 : 0);
  const pezzi = [
    { da: PIANO - 3, a: PIANO - 1, blocco: ROCCIA },
    { da: PIANO, a: PIANO, blocco: terra },
    { da: PIANO + 1, a: tetto - 1, blocco: "minecraft:air" },
    { da: tetto, a: ALTO, blocco: ROCCIA },
  ];
  // La Crepa: una ferita viola che fa luce nel soffitto.
  if (crepa) pezzi.push({ da: tetto, a: tetto, blocco: caso(z, x) < 0.35 ? "minecraft:amethyst_block" : "minecraft:crying_obsidian" });
  for (const o of OGGETTI) if (o.x === x && o.z === z) pezzi.push({ da: PIANO + o.da, a: Math.min(PIANO + o.a, ALTO), blocco: o.blocco });
  const singoli = [];
  if (LAMPADE.some(([lx, lz]) => lx === x && lz === z)) {
    pezzi.push({ da: PIANO + 1, a: PIANO + 2, blocco: "minecraft:polished_blackstone_bricks" });
    singoli.push({ y: PIANO + 3, blocco: "minecraft:soul_lantern" });
  }
  if (LUCI.some(([lx, lz]) => lx === x && lz === z)) singoli.push({ y: PIANO + 4, blocco: CHIARORE });
  if (x === VARCO.x && Math.abs(z) <= 1) for (let y = PIANO + 1; y <= PIANO + 5; y++) singoli.push({ y, blocco: VELO, stati: { "coop:asse": 1 } });
  return { pezzi, singoli };
}
// Si può stare in piedi nella colonna (x, z), sul pavimento?
export function libera(x, z) {
  const c = colonnaRifugio(x, z);
  if (!c || Math.hypot(x, z) > RAGGIO) return false;
  let sopra = "minecraft:air";
  for (const p of c.pezzi) if (p.da <= PIANO + 1 && p.a >= PIANO + 1) sopra = p.blocco;
  return sopra === "minecraft:air";
}
export const nelVarcoOnde = ({ x, y, z }) => x >= VARCO.x - 0.2 && x <= VARCO.x + 1.2 && Math.abs(z - 0.5) <= 1.6 && y >= PIANO + 0.5 && y <= PIANO + 6;
