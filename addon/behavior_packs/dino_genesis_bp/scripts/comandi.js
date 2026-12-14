// Dino Genesis - COMANDI SENZA TOCCO (joystick, mouse): i pulsanti sullo schermo non si possono premere, quindi valgono i tasti veri.
//   grilletto sinistro (usa) = Mira, resta accesa finche' non lo ripremi | grilletto destro (attacca) = un colpo, la mira resta
//   accovacciati premuto due volte veloce = Ricarica | M16: accovacciati TENUTO premuto + grilletto destro = fuoco continuo, finche' lo tieni
// Col touch qui non succede niente: lo schermo non spara mai (chiesto il 14/12/2026). Col joystick le caselle dei pulsanti non servono e la barra resta libera.
import { world, system } from '@minecraft/server';
import * as U from './util.js';

const ARMA = /^dino:(pistola|m16|fucile_dardi|fucile)(_mira)?$/;
export const senzaTocco = (p) => { const m = U.prova(() => p.inputInfo.lastInputModeUsed); return !!m && m !== 'Touch'; };
export const giuPremuto = (p) => U.prova(() => p.inputInfo.getButtonState('Sneak')) === 'Pressed';
let fai;                                               // lo decide armi.js
export const registra = (f) => { fai = f; };
function esegui(p, cosa) { const id = U.prova(() => U.inMano(p)?.typeId) ?? ''; if (ARMA.test(id)) fai?.(p, cosa); }
const usato = new Map(), colpito = new Map(), giu = new Map();
// tenendo premuto il grilletto il gioco ripete il comando: conta solo la prima volta, finche' non lo lasci
const nuovo = (m, p, t) => { const prima = m.get(p.id) ?? -99; m.set(p.id, system.currentTick); return system.currentTick - prima > t; };

world.afterEvents.itemUse.subscribe(({ source: p, itemStack: it }) => { if (ARMA.test(it?.typeId ?? '') && senzaTocco(p) && nuovo(usato, p, 7)) esegui(p, 'mira'); });
world.afterEvents.playerSwingStart?.subscribe(({ player: p, swingSource: da, heldItemStack: it }) => {
  if ((da !== 'Attack' && da !== 'Mine') || !ARMA.test(it?.typeId ?? '') || !senzaTocco(p)) return;
  if (nuovo(colpito, p, da === 'Mine' ? 7 : 0)) esegui(p, 'spara');
});
world.afterEvents.playerButtonInput?.subscribe(({ player: p, button, newButtonState: s }) => {
  if (button !== 'Sneak' || s !== 'Pressed' || !senzaTocco(p)) return;
  const t = system.currentTick; if (t - (giu.get(p.id) ?? -99) <= 9) { giu.delete(p.id); esegui(p, 'ric'); } else giu.set(p.id, t);
});
world.afterEvents.playerLeave.subscribe(({ playerId: id }) => { usato.delete(id); colpito.delete(id); giu.delete(id); });

const visto = new Set();
/** la prima volta che si prende un'arma col joystick: come si usa */
export function spiega(p) {
  if (visto.has(p.id)) return; visto.add(p.id);
  U.msg(p, '§6Armi col joystick:§r grilletto sinistro §eMira§r, grilletto destro §eSpara§r, accovacciati due volte veloce §eRicarica§r. M16: tieni premuto accovacciati e spara = §eAUTO§r.');
}
world.afterEvents.playerLeave.subscribe(({ playerId: id }) => visto.delete(id));
