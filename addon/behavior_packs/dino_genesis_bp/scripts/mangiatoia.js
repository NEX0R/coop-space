// Dino Genesis - MANGIATOIA DEL T-REX: vasca bassa da riempire con qualsiasi carne (64 pezzi: 8 livelli visibili da 8).
// La montagnetta cresce un livello alla volta; con piu' di 32 pezzi sopra c'e' la capra, che sale dal fondo.
// Il T-Rex con fame (sazieta' fino al 50%) ci va da solo: ogni morso toglie un pezzo e lo sazia del 50%.
// Finche' c'e' la capra il morso vale di piu': lo cura del tutto e lo fa crescere il doppio.
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { TREX, CARNI, ESPOSIZIONE, banda, crescita, impostaCrescita, sazieta, impostaSazieta, nomeDino, padrone, BONUS_CIBO, inZona } from './dino.js';

export const MANGIATOIA = U.I('mangiatoia');
export const PORZIONI = 64, CAPRA = 33, STRATO = 8;   // 8 pezzi per livello del mucchio; dal quinto livello si vede la capra
const RAGGIO = 24;                                    // da quanto lontano la sente
export const MANGIME = new Set([...CARNI, ...['cooked_rabbit', 'cooked_cod', 'cooked_salmon', 'tropical_fish', 'pufferfish', 'rotten_flesh'].map((n) => `minecraft:${n}`)]);

let LISTA = null;                                     // mangiatoie conosciute, salvate nel mondo
const lista = () => (LISTA ??= U.leggi('dino:mangiatoie', []));
const stessa = (m, d, l) => m.d === d && m.x === l.x && m.y === l.y && m.z === l.z;
export function registraMangiatoia(b) {
  const l = b.location, d = b.dimension.id;
  if (lista().some((m) => stessa(m, d, l))) return;
  lista().push({ d, x: l.x, y: l.y, z: l.z }); U.salva('dino:mangiatoie', LISTA);
}
// pezzi = livelli visibili (dino:carne) x 8 - quelli gia' mangiati dell'ultimo livello (dino:mancano). Le mangiatoie delle versioni vecchie restano piene com'erano
export const carne = (b) => Math.max(0, (U.prova(() => b.permutation.getState('dino:carne'), 0) ?? 0) * STRATO - (U.prova(() => b.permutation.getState('dino:mancano'), 0) ?? 0));
export const metti = (b, n) => U.prova(() => { const c = Math.ceil(n / STRATO); b.setPermutation(b.permutation.withState('dino:carne', c).withState('dino:mancano', c * STRATO - n)); });
const stato = (b, k, v) => U.prova(() => { if (b.permutation.getState(k) !== v) b.setPermutation(b.permutation.withState(k, v)); });
const chiave = (b) => U.chiaveBlocco(b);
const inMoto = new Map();                             // mangiatoie che si stanno riempiendo: pezzi finali

/** riempie un livello alla volta; la capra sale dal fondo quando il mucchio e' pronto */
export function riempi(b, quante) {
  const k = chiave(b), dim = b.dimension, l = { ...b.location };
  const fine = Math.min(PORZIONI, (inMoto.get(k) ?? carne(b)) + quante);
  const gia = inMoto.has(k); inMoto.set(k, fine);
  if (gia) return;                                    // l'animazione in corso arriva da sola al nuovo totale
  const capraPrima = carne(b) >= CAPRA;
  const prendi = () => { const q = U.prova(() => dim.getBlock(l)); return q?.typeId === MANGIATOIA ? q : undefined; };
  const passo = () => {
    const q = prendi(); if (!q) { inMoto.delete(k); return; }
    const n = carne(q), meta = inMoto.get(k);
    if (n < meta) {
      const poi = Math.min(meta, (Math.floor(n / STRATO) + 1) * STRATO), liv = n / STRATO;
      if (!capraPrima && poi >= CAPRA) stato(q, 'dino:alza', 2);      // la capra e' ancora sotto terra
      metti(q, poi);
      U.fx(dim, 'dino:briciole', { x: l.x + 0.5, y: l.y + 0.35 + liv * 0.06, z: l.z + 0.5 });
      U.suono(dim, 'mob.slime.small', U.centro(q), 0.6, 0.7 + liv * 0.04);
      system.runTimeout(passo, 4); return;
    }
    const a = U.prova(() => q.permutation.getState('dino:alza'), 0) ?? 0;
    if (a > 0) {
      stato(q, 'dino:alza', a - 1);
      U.suono(dim, a === 1 ? 'mob.goat.ambient' : 'tile.piston.out', U.centro(q), a === 1 ? 1 : 0.5, a === 1 ? 1 : 0.6);
      system.runTimeout(passo, 5); return;
    }
    inMoto.delete(k);
  };
  passo();
}

/** tocco: con la carne in mano la carica (accovacciato: tutta quella che ci sta), altrimenti dice quanta ce n'e' */
export function tocca(p, b) {
  registraMangiatoia(b);
  const inv = U.inventario(p), slot = p.selectedSlotIndex, it = U.prova(() => inv.getItem(slot));
  const ora = inMoto.get(chiave(b)) ?? carne(b);
  if (!it || !MANGIME.has(it.typeId)) { U.barra(p, `§6Mangiatoia:§r ${ora} pezzi di carne su ${PORZIONI}. Toccala con §equalsiasi carne§r per riempirla (accovacciato: tutta insieme).`); return; }
  if (ora >= PORZIONI) { U.barra(p, '§eLa mangiatoia e\' gia\' piena.'); return; }
  const n = p.isSneaking ? Math.min(it.amount, PORZIONI - ora) : 1;
  if (!U.creativa(p)) { if (it.amount > n) { it.amount -= n; inv.setItem(slot, it); } else inv.setItem(slot, undefined); }
  riempi(b, n);
  U.barra(p, `§6Mangiatoia:§r ${ora + n} pezzi di carne su ${PORZIONI}.`);
}
system.beforeEvents.startup.subscribe((ev) => {
  ev.blockComponentRegistry.registerCustomComponent('dino:mangiatoia', {
    onPlayerInteract: ({ player, block }) => {
      if (player && block) system.run(() => { try { tocca(player, block); } catch (x) { console.warn(`[dino mangiatoia] ${x}`); } });
    },
  });
});
world.afterEvents.playerPlaceBlock.subscribe(({ block }) => { if (block?.typeId === MANGIATOIA) registraMangiatoia(block); });

// ---------------------------------------------------------------- il T-Rex affamato
/** quanto davanti al corpo arriva la bocca quando si china (misurato sul modello) */
export const portata = (c) => 0.9 + 3.5 * c;
const morsi = new Map();
/** la mangiatoia piena piu' vicina */
function vicina(e) {
  let meglio, dm = RAGGIO;
  for (const m of [...lista()]) {
    if (m.d !== e.dimension.id || !inZona(e, m.x + 0.5, m.z + 0.5)) continue;
    const d = Math.hypot(m.x + 0.5 - e.location.x, m.z + 0.5 - e.location.z);
    if (d > dm || Math.abs(m.y - e.location.y) > 6) continue;
    const b = U.prova(() => e.dimension.getBlock(m)); if (!b) continue;
    if (b.typeId !== MANGIATOIA) { lista().splice(lista().indexOf(m), 1); U.salva('dino:mangiatoie', LISTA); continue; }
    if (carne(b) > 0 && !inMoto.has(chiave(b))) { meglio = b; dm = d; }
  }
  return meglio && { b: meglio, d: dm };
}

function morde(e, b) {
  morsi.set(e.id, system.currentTick);
  const c = U.centro(b), l = e.location;
  // si gira verso la mangiatoia e si china (dino:azione 2 = animazione "mangia", 1,6 s); la bocca arriva dopo 0,6 s
  U.prova(() => e.setRotation({ x: 0, y: Math.atan2(-(c.x - l.x), c.z - l.z) * 180 / Math.PI }));
  U.prova(() => e.setProperty('dino:azione', 2));
  U.prova(() => e.addEffect('slowness', 34, { amplifier: 6, showParticles: false }));
  system.runTimeout(() => {
    if (!e.isValid || b.typeId !== MANGIATOIA) return;
    const n = carne(b); if (n < 1) return;
    const capra = n >= CAPRA, g = crescita(e);
    stato(b, 'dino:alza', 0); metti(b, n - 1);
    impostaSazieta(e, sazieta(e) + 50);
    const vita = U.prova(() => e.getComponent('minecraft:health'));
    if (vita) U.prova(() => vita.setCurrentValue(capra ? vita.effectiveMax : Math.min(vita.effectiveMax, vita.currentValue + 6 + 10 * g)));
    if (g < 1 && !e.hasTag(ESPOSIZIONE)) impostaCrescita(e, g + BONUS_CIBO * (capra ? 2 : 1));
    for (let i = 0; i < 3; i++) U.fx(e.dimension, 'dino:briciole', { x: c.x + (Math.random() - 0.5) * 0.5, y: c.y + 0.5, z: c.z + (Math.random() - 0.5) * 0.5 });
    U.suono(e.dimension, 'dino.trex.morso', c, 0.6 + 2 * g, 1.5 - 0.6 * g);
    U.suono(e.dimension, 'random.eat', c, 1, 1.2 - 0.5 * g);
    const p = padrone(e); if (p) U.barra(p, `§6${nomeDino(e)}§r mangia alla mangiatoia: sazio al §e${Math.round(sazieta(e))}%§r`);
  }, 12);
  system.runTimeout(() => U.prova(() => { if (e.getProperty('dino:azione') === 2) e.setProperty('dino:azione', 0); }), 33);
}

// Minecraft puo' non "vedere" i blocchi bassi come la mangiatoia: se dopo 3 secondi il T-Rex non si e' avvicinato
// di almeno un blocco, lo fa camminare lo script (passo normale, saltando i gradini) finche' non arriva a portata.
const ricerca = new Map();                            // id -> { d: distanza di partenza, t: tick, spingi, x, z, y }
function guida(e, m) {
  const arrivo = portata(crescita(e));
  if (!m || m.d <= arrivo) { ricerca.delete(e.id); return; }
  const r = ricerca.get(e.id), c = U.centro(m.b);
  if (!r) { ricerca.set(e.id, { e, d: m.d, t: system.currentTick, spingi: false, ...c, arrivo }); return; }
  if (system.currentTick - r.t < 60) return;
  r.spingi = r.spingi || m.d > r.d - 1; r.d = m.d; r.t = system.currentTick;
}
system.runInterval(() => {
  for (const [id, r] of ricerca) {
    const e = r.e;
    if (!e?.isValid) { ricerca.delete(id); continue; }
    if (!r.spingi || U.prova(() => e.getProperty('dino:azione')) !== 0) continue;
    const l = e.location, dx = r.x - l.x, dz = r.z - l.z, d = Math.hypot(dx, dz);
    if (d <= r.arrivo) { ricerca.delete(id); continue; }
    const v = U.prova(() => e.getVelocity(), { x: 0, y: 0, z: 0 }), passo = 0.07 + 0.06 * crescita(e);
    U.prova(() => e.setRotation({ x: 0, y: Math.atan2(-dx, dz) * 180 / Math.PI }));
    const fermo = Math.hypot(v.x, v.z) < 0.015 && Math.abs(v.y) < 0.09;
    r.urto = fermo ? (r.urto ?? 0) + 1 : 0;
    U.prova(() => e.applyImpulse({ x: (dx / d) * passo - v.x, y: r.urto > 6 ? 0.45 : 0, z: (dz / d) * passo - v.z }));
    if (r.urto > 6) r.urto = 0;
  }
}, 2);

// ogni mezzo secondo: chi ha fame cammina verso la mangiatoia (gruppo "affamato" dell'entita') e morde quando ci arriva
system.runInterval(() => {
  if (!lista().length) return;
  for (const dim of U.dimensioni()) for (const e of U.prova(() => dim.getEntities({ type: TREX }), [])) {
    if (!e?.isValid) continue;
    const fermo = U.prova(() => e.getProperty('dino:seduto'), false) || e.hasTag('dino_torpore') || U.prova(() => e.getProperty('dino:nascita'), false);
    const fame = !fermo && sazieta(e) <= 50, m = fame ? vicina(e) : undefined;
    const cerca = !!U.prova(() => e.getDynamicProperty('dino:cerca'));
    if (!!m !== cerca) {
      U.prova(() => e.triggerEvent(m ? `dino:affamato_${banda(crescita(e))}` : 'dino:sfamato'));
      U.prova(() => e.setDynamicProperty('dino:cerca', !!m));
    }
    guida(e, m);
    if (m && m.d <= portata(crescita(e)) + 1.2 && system.currentTick - (morsi.get(e.id) ?? -99) >= 40 && U.prova(() => e.getProperty('dino:azione'), 0) === 0) morde(e, m.b);
  }
}, 10);
