// Dino Genesis - CARICATORI di pistola, M16 e fucile da cecchino.
// I colpi stanno in una proprieta' del mondo, legata alla matricola scritta una volta sola sull'arma: cosi' l'oggetto non si riscrive a ogni sparo.
import { world } from '@minecraft/server';
import * as U from './util.js';

export const LEGGERO = U.I('proiettile_leggero');
export const DARDO = U.I('dardo_stordente');
export const PESANTE = U.I('proiettile_pesante');
const TUTTE = [LEGGERO, DARDO, PESANTE];                         // NON cambiare l'ordine: nel mondo si salva il numero
export const NOMI = { [LEGGERO]: 'proiettili', [DARDO]: 'dardi stordenti', [PESANTE]: 'proiettili pesanti' };
const cassa = new Map();                                         // matricola -> { n, tipo }
export function leggi(m) {
  if (!cassa.has(m)) {
    const [n, t] = String(U.prova(() => world.getDynamicProperty(`dino:arma_${m}`)) ?? '0|0').split('|').map(Number);
    cassa.set(m, { n: n || 0, tipo: TUTTE[t] ?? LEGGERO });
  }
  return cassa.get(m);
}
export const salva = (m) => { const c = cassa.get(m); U.prova(() => world.setDynamicProperty(`dino:arma_${m}`, `${c.n}|${TUTTE.indexOf(c.tipo)}`)); };
const sinistra = (p) => U.prova(() => p.getComponent('minecraft:equippable').getEquipment('Offhand'));
export const riserva = (p, tipo) => { const s = sinistra(p); return U.conta(p, tipo) + (s?.typeId === tipo ? s.amount : 0); };
/** munizione da caricare: quella nella mano sinistra; altrimenti la stessa di prima; altrimenti nell'ordine di "tipi" */
export function scegli(p, tipi, prima) {
  const s = sinistra(p)?.typeId;
  return tipi.includes(s) ? s : [prima, ...tipi].find((t) => tipi.includes(t) && riserva(p, t) > 0);
}
function prendi(p, tipo, quanti) {
  if (U.creativa(p)) return riserva(p, tipo) > 0 ? quanti : 0;       // in creativa non si consumano
  let presi = 0;
  const eq = U.prova(() => p.getComponent('minecraft:equippable')), s = sinistra(p);
  if (s?.typeId === tipo) {
    presi = Math.min(quanti, s.amount);
    if (presi < s.amount) { s.amount -= presi; U.prova(() => eq.setEquipment('Offhand', s)); } else U.prova(() => eq.setEquipment('Offhand', undefined));
  }
  const n = Math.min(quanti - presi, U.conta(p, tipo));
  if (n > 0 && U.togli(p, tipo, n)) presi += n;
  return presi;
}
/** il caricatore pieno entra: solo adesso le munizioni passano dall'inventario all'arma; quelle dell'altro tipo tornano indietro */
export function riempi(p, m, tipo, colpi) {
  const c = leggi(m);
  if (c.tipo !== tipo && c.n > 0) { const resto = U.oggetto(c.tipo, c.n); if (resto) U.dai(p, resto); c.n = 0; }
  c.tipo = tipo; c.n += prendi(p, tipo, colpi - c.n); salva(m);
}
/** numero dell'arma in quella casella: se non ce l'ha lo riceve adesso */
export function matricola(p, slot) {
  const inv = U.inventario(p), it = U.prova(() => inv.getItem(slot)); if (!it) return undefined;
  let m = U.prova(() => it.getDynamicProperty('dino:matricola'));
  if (typeof m !== 'number') {
    m = (Number(U.prova(() => world.getDynamicProperty('dino:matricole'))) || 0) + 1;
    U.prova(() => world.setDynamicProperty('dino:matricole', m));
    U.prova(() => it.setDynamicProperty('dino:matricola', m)); U.prova(() => inv.setItem(slot, it));
  }
  return m;
}
/** copia nome e matricola (arma normale <-> mirata) */
export function copiaDati(da, a) {
  if (da.nameTag) a.nameTag = da.nameTag;
  const m = U.prova(() => da.getDynamicProperty('dino:matricola')); if (m !== undefined) U.prova(() => a.setDynamicProperty('dino:matricola', m));
  return a;
}
