// Terra Bruciata, regole 39-40: i barili di petrolio. Regole pure (senza @minecraft/server), provate da sole.
import { LITRI_TANICA, bariliAlGiorno } from "./gradi.js";

export const MAX_BARILI = 6; // nel cassone del pick-up
export const LITRI_BARILE = 100; // nel serbatoio del bunker
export const TANICHE_PER_BARILE = LITRI_BARILE / LITRI_TANICA; // per la missione 1: 1 barile = 5 taniche

// Caricare un barile sul pick-up: quanti ce ne sono dopo (mai più di 6, o di 2 con il superstite nel cassone:
// regola 57), e se è entrato.
export const maxBarili = (conSuperstite) => (conSuperstite ? 2 : MAX_BARILI);
export const caricaBarile = (n, conSuperstite = false) => (n < maxBarili(conSuperstite) ? { n: n + 1, ok: true } : { n, ok: false });
// Scaricare i barili nel serbatoio: entrano solo quelli che ci stanno interi (100 litri l'uno).
export function scaricaBarili(n, litri, capienza) {
  const k = Math.max(0, Math.min(n, Math.floor((capienza - litri) / LITRI_BARILE)));
  return { scaricati: k, restano: n - k, litri: litri + k * LITRI_BARILE };
}
// Dove si posa un barile toccando una faccia di un blocco.
export const FACCE = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], East: [1, 0, 0], West: [-1, 0, 0] };
export const dovePosare = (b, faccia) => {
  const d = FACCE[faccia] ?? [0, 1, 0];
  return { x: b.x + d[0], y: b.y + d[1], z: b.z + d[2] };
};

// L'estrattore dal grado 3 fa 1 barile al giorno (regola 38): compaiono accanto alla sua cassa, al massimo 4.
export const POSTI_BARILI_ESTRATTORE = [
  { x: -7, y: 1, z: 26 },
  { x: -3, y: 1, z: 26 },
  { x: -7, y: 1, z: 28 },
  { x: -3, y: 1, z: 28 },
];
// Quanti barili nuovi dall'ultimo giorno contato, e da che giorno ricominciare.
export function bariliProdotti(ultimoGiorno, oggi, g) {
  if (ultimoGiorno === undefined) return { barili: 0, ultimoGiorno: oggi }; // si comincia a contare da oggi
  return { barili: Math.max(0, oggi - ultimoGiorno) * bariliAlGiorno(g), ultimoGiorno: Math.max(ultimoGiorno, oggi) };
}
