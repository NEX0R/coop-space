// Dino Genesis 1.0.0 (11/12/2026) - dinosauri dal DNA nell'ambra.
// Moduli: dino (T-Rex), uova, macchine, guida (libro + sistema del parco), isola (Isola Genesis).
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import './dino.js';
import './uova.js';
import './macchine.js';
import './fucile.js';
import './armi.js';
import './pugnali.js';
import './collegamenti.js';
import './recinti.js';
import './mangiatoia.js';
import './cavalca.js';
import './dna.js';
import { apriGuida } from './guida.js';
import { avviaCostruzione, vaiIsola } from './isola.js';
import { crescita, impostaCrescita, ruggisci, nasci, TREX } from './dino.js';
import { schiudi, UOVO, EMBRIONE } from './uova.js';

// il Manuale arriva da solo la prima volta
world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => {
  if (!initialSpawn || p.hasTag('dino_guida')) return;
  system.runTimeout(() => {
    U.dai(p, U.oggetto(U.I('guida')));
    U.prova(() => p.addTag('dino_guida'));
    U.msg(p, '§6Dino Genesis:§r hai ricevuto il §6Manuale del genetista§r. Usalo per imparare tutto e per visitare l\'§bIsola Genesis§r.');
  }, 60);
});

// comandi di prova: /scriptevent dino:<comando>
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity: p }) => {
  if (!p || p.typeId !== 'minecraft:player') return;
  const vicini = (tipo, r = 16) => U.prova(() => p.dimension.getEntities({ type: tipo, location: p.location, maxDistance: r }), []);
  switch (id) {
    case 'dino:guida': apriGuida(p); break;
    case 'dino:isola': vaiIsola(p); break;
    case 'dino:ricostruisci_isola': U.prova(() => world.setDynamicProperty('dino:isola', undefined)); U.prova(() => world.setDynamicProperty('dino:isola_i', 0)); avviaCostruzione(p); break;
    case 'dino:cresci': for (const e of vicini(TREX)) impostaCrescita(e, crescita(e) + 0.25); break;
    case 'dino:ruggisci': for (const e of vicini(TREX)) ruggisci(e); break;
    case 'dino:schiudi': for (const e of [...vicini(UOVO), ...vicini(EMBRIONE)]) { U.prova(() => e.setDynamicProperty('dino:inizio', 1)); schiudi(e); } break;
    case 'dino:cucciolo': nasci(p.dimension, { x: p.location.x + 1.5, y: p.location.y, z: p.location.z }, p.id); break;   // prova: cucciolo con imprinting su di te
    case 'dino:adulto': { const e = nasci(p.dimension, { x: p.location.x + 3, y: p.location.y, z: p.location.z }, p.id); if (e) system.runTimeout(() => impostaCrescita(e, 1), 80); break; }
    case 'dino:stato': U.msg(p, `T-Rex vicini: ${vicini(TREX, 64).map((e) => Math.round(crescita(e) * 100) + '%').join(', ') || 'nessuno'}; uova: ${vicini(UOVO, 64).length}, embrioni: ${vicini(EMBRIONE, 64).length}`); break;
  }
});
