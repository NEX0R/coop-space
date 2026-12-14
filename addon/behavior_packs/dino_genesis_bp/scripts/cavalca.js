// Dino Genesis - IN SELLA AL T-REX: quattro pulsanti sullo schermo, a sinistra di quelli del fucile (RP/ui/hud_screen.json, fatto da build/tasti.py).
// Ogni pulsante seleziona per un attimo una delle prime 4 caselle della barra degli oggetti: lo script se ne accorge, rimette la selezione dov'era
// e fa partire l'abilita'. Gli oggetti non si muovono e non si usano. Toccare direttamente le caselle 1-4 fa la stessa cosa.
//   1 Morso   2 Ruggito   3 Corsa (accesa quando sali, si spegne e si riaccende)   4 Sfondamento (10 secondi)
import { system, world } from '@minecraft/server';
import * as U from './util.js';
import { TREX, crescita, padroneId, ruggisci, ruggitoPronto, comanda } from './dino.js';
import { botta } from './recinti.js';

export const DURATA_SFONDA = 200, RICARICA_SFONDA = 200, RICARICA_MORSO = 24;      // tick
const COD = '§h§u', SOLO = COD + '§p';                                             // come in tasti.py: pulsante i nello stato s = §h§u§t§i§s
const sella = new Map();                 // id giocatore -> { e, slot, corsa, morso, sfonda }

const monta = (p) => { const e = U.prova(() => p.getComponent('minecraft:riding')?.entityRidingOn); return e?.isValid && e.typeId === TREX && padroneId(e) === p.id ? e : undefined; };
const alleato = (p, m) => m.typeId === TREX ? padroneId(m) === p.id : U.prova(() => m.getComponent('minecraft:tameable')?.tamedToPlayerId) === p.id;
const NO = ['minecraft:item', 'minecraft:xp_orb', 'minecraft:arrow', 'minecraft:painting', 'minecraft:leash_knot', 'minecraft:lightning_bolt', U.I('embrione'), U.I('uovo')];

/** morso comandato: stessa animazione dell'attacco (0,75 s), il colpo arriva quando le fauci si chiudono */
function mordi(p, e) {
  U.prova(() => e.setProperty('dino:azione', 3));
  system.runTimeout(() => {
    if (!e.isValid) return;
    const c = crescita(e), l = e.location, v = U.prova(() => e.getViewDirection(), { x: 0, z: 1 }), n = Math.hypot(v.x, v.z) || 1, a = 1.2 + 3.2 * c;
    const bocca = { x: l.x + (v.x / n) * a, y: l.y + 1.2 * c, z: l.z + (v.z / n) * a };
    U.suono(e.dimension, 'dino.trex.morso', bocca, 0.8 + 2 * c, 1.5 - 0.6 * c);
    for (const m of U.prova(() => e.dimension.getEntities({ location: bocca, maxDistance: 1.4 + 1.6 * c, excludeTypes: NO }), [])) {
      if (m.id === e.id || m.id === p.id || alleato(p, m)) continue;
      U.prova(() => m.applyDamage(Math.round(18 * c), { cause: 'entityAttack', damagingEntity: e }));
    }
  }, 8);
  system.runTimeout(() => U.prova(() => { if (e.getProperty('dino:azione') === 3) e.setProperty('dino:azione', 0); }), 14);
}

function usa(p, s, i) {
  const t = system.currentTick, e = s.e;
  if (i === 2) { s.corsa = !s.corsa; U.suono(e.dimension, 'random.click', p.location, 0.6, s.corsa ? 1.4 : 0.9); if (!s.corsa) U.prova(() => e.removeEffect('speed')); return; }
  if (i === 3) {
    if (t < s.sfonda + DURATA_SFONDA + RICARICA_SFONDA) return;
    s.sfonda = t; s.colpi.clear(); U.suono(e.dimension, 'dino.trex.ringhio', e.location, 3, 0.9); return;
  }
  if (U.prova(() => e.getProperty('dino:azione'), 0) !== 0) return;              // sta gia' ruggendo, mordendo o mangiando
  if (i === 0 && t - s.morso >= RICARICA_MORSO) { s.morso = t; mordi(p, e); }
  if (i === 1) ruggisci(e);
}

/** codici dei 4 pulsanti con il loro stato: 0 pronto, 1 in ricarica (grigio), 2 attivo (oro). Niente scritte, solo i messaggi degli altri script */
function disegna(p, s) {
  const t = system.currentTick, resta = s.sfonda + DURATA_SFONDA - t, ric = resta + RICARICA_SFONDA;
  const stato = [t - s.morso < RICARICA_MORSO ? 1 : 0, ruggitoPronto(s.e) ? 0 : 1, s.corsa ? 2 : 0, resta > 0 ? 2 : ric > 0 ? 1 : 0];
  U.tastiSella.set(p.id, stato.map((v, i) => `${COD}§t§${i}§${v}`).join('') + '§r');
  const firma = U.tastiSella.get(p.id) + (U.tasti.get(p.id) ?? ''), u = U.scritta.get(p.id);
  if (firma === s.firma && t - (u?.t ?? -9999) < U.RIPETI) return;     // riscrive solo se cambia (o ogni 30 s), altrimenti si perdono tocchi
  const messaggio = u && u.testo !== SOLO && u.testo.trim() && t - (u.da ?? u.t) < 40;
  s.firma = firma; U.barra(p, messaggio ? u.testo : SOLO);
  if (messaggio) U.scritta.get(p.id).da = u.da ?? u.t;
}

system.runInterval(() => {
  const t = system.currentTick;
  for (const p of U.giocatori()) {
    const e = monta(p); let s = sella.get(p.id);
    if (!e) { if (s) { sella.delete(p.id); U.inSella.delete(p.id); U.tastiSella.delete(p.id); U.prova(() => s.e.removeEffect('speed')); if (s.fermo && s.e.isValid) comanda(s.e, 'fermo', true); U.barra(p, SOLO); } continue; }
    if (!s || s.e.id !== e.id) {
      // era sdraiato ("Resta qui"): con te in sella si alza, e quando scendi si sdraia di nuovo li'
      const fermo = !!U.prova(() => e.getProperty('dino:seduto'), false); if (fermo) comanda(e, 'segui', true);
      const c = p.selectedSlotIndex;
      s = { fermo, e, slot: c > 3 ? c : 4, corsa: true, morso: -999, sfonda: -9999, colpi: new Map(), disegno: -99 };
      sella.set(p.id, s); U.inSella.add(p.id); U.prova(() => { p.selectedSlotIndex = s.slot; });
    } else {
      const c = p.selectedSlotIndex;
      if (c > 3) s.slot = c;
      else { U.prova(() => { p.selectedSlotIndex = s.slot; }); 
        // dito giu' e dito su possono dare due segnali: vale il primo
        const doppio = s.tasto === c && t - s.toccato <= 12; s.tasto = c; s.toccato = t;
        if (!doppio) { usa(p, s, c); s.disegno = -99; } }
    }
    if (s.corsa && t % 20 < 2) U.prova(() => e.addEffect('speed', 40, { amplifier: 0, showParticles: false }));      // +20%
    if (t - s.disegno >= 4) { s.disegno = t; disegna(p, s); }
    // sfondamento: una botta ogni mezzo secondo mentre si va avanti; i blocchi cedono alla seconda o alla terza
    if (t < s.sfonda + DURATA_SFONDA && t - (s.ultima ?? -99) >= 10) {
      const m = U.prova(() => p.inputInfo.getMovementVector(), { x: 0, y: 1 });
      if (Math.hypot(m.x, m.y) > 0.1 && U.prova(() => world.gameRules.mobGriefing, true) !== false && botta(e, s.colpi)) s.ultima = t;
    }
  }
}, 1);                                                 // ogni tick (0,05 s): il pulsante risponde subito
world.afterEvents.playerLeave.subscribe(({ playerId }) => { sella.delete(playerId); U.tastiSella.delete(playerId); });
