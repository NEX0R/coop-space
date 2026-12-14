// Dino Genesis - TORPORE: chi viene colpito da un dardo stordente dorme 2 minuti (fermo, senza forza, nessun danno; il T-Rex si sdraia e chiude gli occhi).
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { TREX } from './dino.js';

export const DURATA_TORPORE = 2400;        // tick = 2 minuti
const TAG = 'dino_torpore';
const tempo = () => U.prova(() => world.getAbsoluteTime(), system.currentTick);   // resta valido anche dopo aver riaperto il mondo

export function inTorpore(e) { return U.prova(() => e.hasTag(TAG), false); }

/** il bersaglio dorme per 2 minuti: nessun danno */
export function addormenta(e, chi) {
  const fine = tempo() + DURATA_TORPORE;
  const gia = inTorpore(e);
  U.prova(() => e.setDynamicProperty('dino:torpore_fine', fine));
  U.prova(() => e.addTag(TAG));
  U.prova(() => e.addEffect('slowness', DURATA_TORPORE + 40, { amplifier: 255, showParticles: false }));
  U.prova(() => e.addEffect('weakness', DURATA_TORPORE + 40, { amplifier: 255, showParticles: false }));
  if (e.typeId === TREX) {
    if (!gia) U.prova(() => e.setDynamicProperty('dino:seduto_prima', !!U.prova(() => e.getProperty('dino:seduto'), false)));
    U.prova(() => e.setProperty('dino:azione', 0));
    U.prova(() => e.setProperty('dino:seduto', true));            // si sdraia, occhi chiusi
    // chi lo cavalca scende
    const rid = U.prova(() => e.getComponent('minecraft:rideable'));
    for (const r of U.prova(() => rid.getRiders(), []) ?? []) U.prova(() => rid.ejectRider(r));
  }
  const l = e.location;
  U.suono(e.dimension, 'random.pop', l, 0.6, 0.6);
  U.fx(e.dimension, 'dino:fiato', { x: l.x, y: l.y + 0.8, z: l.z });
  if (chi) U.barra(chi, `§aColpito: §f${nomeBersaglio(e)}§a dorme per 2 minuti.`);
}

export function sveglia(e) {
  U.prova(() => e.removeTag(TAG));
  U.prova(() => e.removeEffect('slowness'));
  U.prova(() => e.removeEffect('weakness'));
  U.prova(() => e.setDynamicProperty('dino:torpore_fine', undefined));
  if (e.typeId === TREX) {
    const prima = U.prova(() => e.getDynamicProperty('dino:seduto_prima'), false);
    U.prova(() => e.setProperty('dino:seduto', !!prima));
    U.prova(() => e.setDynamicProperty('dino:seduto_prima', undefined));
    U.suono(e.dimension, 'dino.trex.ringhio', e.location, 1, 1.3);
  }
}

export function nomeBersaglio(e) {
  if (e.nameTag) return e.nameTag;
  if (e.typeId === TREX) return 'T-Rex';
  return e.typeId.replace(/^.*:/, '').replace(/_/g, ' ');
}

// chi dorme: Zzz, resta sdraiato; alla scadenza si sveglia (anche dopo aver riaperto il mondo)
system.runInterval(() => {
  const ora = tempo();
  for (const dim of U.dimensioni()) {
    for (const e of U.prova(() => dim.getEntities({ tags: [TAG] }), []) ?? []) {
      const fine = U.prova(() => e.getDynamicProperty('dino:torpore_fine'));
      if (typeof fine !== 'number' || ora >= fine) { sveglia(e); continue; }
      if (e.typeId === TREX && !U.prova(() => e.getProperty('dino:seduto'), true)) U.prova(() => e.setProperty('dino:seduto', true));
      U.prova(() => { if (!e.getEffect('slowness')) e.addEffect('slowness', fine - ora + 40, { amplifier: 255, showParticles: false }); });
      const h = U.prova(() => e.getHeadLocation(), e.location);
      U.fx(dim, 'dino:zzz', { x: h.x + (Math.random() - 0.5) * 0.4, y: h.y + 0.5, z: h.z + (Math.random() - 0.5) * 0.4 });
    }
  }
}, 40);
