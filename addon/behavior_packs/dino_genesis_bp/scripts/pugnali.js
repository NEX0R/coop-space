// Dino Genesis - PUGNALI MILITARI. I movimenti (guardia e 3 colpi) li fa il telefono (build/pugnali.py); qui c'e' solo la forza del terzo colpo.
// Appena il secondo colpo va a segno il giocatore riceve Forza II per il tempo della combo: l'affondo fa cosi' circa il doppio, senza danni aggiunti a parte
// (durante il mezzo secondo di invulnerabilita' del bersaglio andrebbero persi).
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { NON_BERSAGLI } from './fucile.js';

const LAME = [U.I('coltello'), U.I('pugnale')];
export const CATENA = 24;                                          // tick entro cui va dato il colpo dopo (1,2 s, come nell'animazione)
const combo = new Map();                                           // id giocatore -> { n, quando, carico }
export const passoCombo = (p) => combo.get(p.id)?.n ?? 0;
function scarica(p, c) { if (c?.carico) { c.carico = false; U.prova(() => p.removeEffect('strength')); } }

world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: p, hitEntity: e }) => {
  if (p?.typeId !== 'minecraft:player') return;
  const ora = system.currentTick, c = combo.get(p.id) ?? { n: 0, quando: -99, carico: false };
  if (!LAME.includes(U.inMano(p)?.typeId) || NON_BERSAGLI.has(e?.typeId)) { scarica(p, c); combo.delete(p.id); return; }
  if (ora === c.quando) return;                                    // lo stesso colpo su piu' bersagli conta una volta sola
  const n = ora - c.quando > CATENA || c.n >= 3 ? 1 : c.n + 1;
  scarica(p, c); c.n = n; c.quando = ora; combo.set(p.id, c);
  if (n === 2 && !U.prova(() => p.getEffect('strength'))) {         // chi ha gia' una pozione di forza tiene la sua
    c.carico = U.prova(() => { p.addEffect('strength', CATENA, { amplifier: 1, showParticles: false }); return true; }, false);
  }
  if (n === 3) U.prova(() => { const o = p.getHeadLocation(), d = p.getViewDirection(); U.fx(p.dimension, 'minecraft:critical_hit_emitter', { x: e.location.x - d.x * 0.3, y: Math.min(o.y, e.location.y + 1.2), z: e.location.z - d.z * 0.3 }); });
});
world.afterEvents.playerLeave.subscribe(({ playerId: id }) => combo.delete(id));
