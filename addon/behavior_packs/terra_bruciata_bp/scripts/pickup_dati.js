// Terra Bruciata, regola 25: il pick-up. Regole pure (senza @minecraft/server), provate da sole.
import { pezziRiparaPickup } from "./gradi.js";
export const PICKUP = {
  benzinaMax: 100, // litri
  benzinaIniziale: 60, // basta per circa 480 blocchi: il primo insediamento (350-450) sì, il ritorno no
  blocchiPerLitro: 8,
  saluteMax: 60,
  urtoForte: 0.28, // da questa velocità a quasi fermo in mezzo secondo = urto
  dannoUrto: 4,
};
// Benzina dopo aver fatto `blocchi` con qualcuno alla guida (mai sotto 0).
export const consumo = (benzina, blocchi) => Math.max(0, +(benzina - blocchi / PICKUP.blocchiPerLitro).toFixed(2));
// Il pieno dal serbatoio del bunker: quanti litri passano.
export const pieno = (benzina, litriSerbatoio, max = PICKUP.benzinaMax) => Math.max(0, Math.min(max - benzina, litriSerbatoio));
// Riparare il pick-up: Pezzi di ricambio (al grado 2 del garage costa la metà).
export const costoRiparaPickup = (gradoGarage) => pezziRiparaPickup(gradoGarage); // 4, 2, 2, 2, 1, 1
// Si muove? Si ferma senza benzina e quando è rotto (salute 1, non sparisce).
export const puoAndare = (benzina, salute) => benzina > 0 && salute > 1;
// Un urto forte: andava veloce e adesso è quasi fermo.
export const eUrto = (primaVel, oraVel) => primaVel >= PICKUP.urtoForte && oraVel < 0.05;

// --- Regole 33-35 (richieste della terza prova di Nexor, 10/12): guida dallo script, gradi del pick-up, investire.
// Velocità in blocchi al tick (20 tick = 1 secondo). Rotazione come in Minecraft: 0 = verso +z (sud),
// crescendo si gira a destra (90 = verso -x). Il vettore del joystick: y > 0 avanti, x > 0 SINISTRA.
export const MAX_GRADO_PICKUP = 6;
const g16 = (g) => Math.min(MAX_GRADO_PICKUP, Math.max(1, Math.floor(g || 1)));
export const velMaxSecondo = (g) => 9 + 3 * g16(g); // 12, 15, 18, 21, 24, 27 blocchi al secondo (Nexor 10/12: "più veloce", era 8-18)
export const velMax = (g) => velMaxSecondo(g) / 20;
export const saluteMax = (g) => 60 + 10 * (g16(g) - 1); // 60 … 110
export const benzinaMax = (g) => 100 + 20 * (g16(g) - 1); // 100 … 200 litri
export const GUIDA = {
  tickAccelera: 40, // da fermo al massimo in 2 secondi (10/12, Nexor: "l'accelerazione è troppo lenta"; erano 4)
  tickFrena: 20, // dal massimo a fermo in 1 secondo (erano 1,5)
  tickAttrito: 60, // senza tasti si ferma in circa 3 secondi
  retro: 1 / 3, // la retromarcia va al massimo a 1/3
  morto: 0.2, // sotto questo il joystick non conta
  sterzoLento: 4, // gradi al tick da piano…
  sterzoVeloce: 2, // …a tutta velocità
  acquaMax: 2 / 20, // in acqua al massimo 2 blocchi al secondo
  velInveste: 5 / 20, // sopra 5 blocchi al secondo ferisce i mob
  gravita: 0.08, // blocchi a tick, ogni tick (come il gioco)
  salitaTick: 0.25, // regola 74 (11/12): su un gradino sale al massimo così a tick (1 blocco in 4 tick), niente salto
};
// Regola 73 (11/12): il pick-up si fa male solo cadendo da CADUTA_MIN blocchi in su, 3 di salute per blocco oltre 8.
export const CADUTA_MIN = 9;
export const dannoCaduta = (blocchi) => (blocchi < CADUTA_MIN ? 0 : Math.round((blocchi - CADUTA_MIN + 1) * 3));
// Un tick di guida: velocità `v` (negativa = retromarcia), rotazione `yaw`, joystick `mv` {x, y}, grado del pick-up.
export function passoGuida(v, yaw, mv, g, inAcqua = false) {
  const max = inAcqua ? Math.min(velMax(g), GUIDA.acquaMax) : velMax(g);
  const a = velMax(g) / GUIDA.tickAccelera, b = velMax(g) / GUIDA.tickFrena, f = velMax(g) / GUIDA.tickAttrito;
  const y = Math.abs(mv?.y ?? 0) >= GUIDA.morto ? Math.max(-1, Math.min(1, mv.y)) : 0;
  const x = Math.abs(mv?.x ?? 0) >= GUIDA.morto ? Math.max(-1, Math.min(1, mv.x)) : 0;
  let n = v;
  if (y > 0) n = n < 0 ? Math.min(0, n + b * y) : Math.min(max, n + a * y);
  else if (y < 0) n = n > 0 ? Math.max(0, n + b * y) : Math.max(-max * GUIDA.retro, n + a * y);
  else n = n > 0 ? Math.max(0, n - f) : Math.min(0, n + f);
  if (n > max) n = Math.max(max, n - b); // in acqua rallenta
  if (Math.abs(n) < 0.001) n = 0; // niente resti di arrotondamento
  let giro = 0;
  if (x !== 0 && Math.abs(n) > 0.01) {
    const quanto = Math.min(1, Math.abs(n) / velMax(g));
    const rapido = GUIDA.sterzoLento + (GUIDA.sterzoVeloce - GUIDA.sterzoLento) * quanto;
    giro = -x * rapido * Math.sign(n) * Math.min(1, Math.abs(n) / 0.05); // fermo non sterza; in retromarcia come un'auto vera
  }
  return { v: +n.toFixed(5), yaw: (((yaw + giro + 180) % 360) + 360) % 360 - 180 };
}
// Direzione del muso per una rotazione.
export const avanti = (yaw) => ({ x: -Math.sin((yaw * Math.PI) / 180), z: Math.cos((yaw * Math.PI) / 180) });
// La sagoma del pick-up (scala 1,6): muso a 2,6 blocchi davanti al centro, retro a 2,4 dietro, mezza larghezza 1,7.
export const SAGOMA = { davanti: 2.6, dietro: 2.4, fianco: 1.7, alto: 2.25 };
// Un punto (relativo al centro del pick-up, d = {x, y, z}) è nella sagoma allargata di `margine` blocchi?
export function nellaSagoma(d, yaw, margine = 0.5) {
  const f = avanti(yaw);
  const lungo = d.x * f.x + d.z * f.z, largo = d.x * f.z - d.z * f.x;
  return lungo <= SAGOMA.davanti + margine && lungo >= -SAGOMA.dietro - margine && Math.abs(largo) <= SAGOMA.fianco + margine && d.y > -1 && d.y < SAGOMA.alto + margine;
}
// Danno a un mob investito: niente sotto 5 blocchi al secondo, poi la velocità in blocchi al secondo, arrotondata.
export const dannoInvestimento = (v) => (Math.abs(v) < GUIDA.velInveste ? 0 : Math.round(Math.abs(v) * 20));
// Chi si può investire: solo i mob vivi (mai giocatori, oggetti, supporti, altri pick-up).
const MAI = ["minecraft:player", "minecraft:item", "minecraft:xp_orb", "minecraft:armor_stand", "coop:pickup", "coop:golem_infermiere", "minecraft:arrow"];
export const siInveste = (typeId) => !MAI.includes(typeId);
