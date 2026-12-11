// Dino Genesis - ISOLA GENESIS: costruita una volta sola, lontano (X 5008, Z 5008), con il piano preparato sul PC.
// La costruzione: area caricata (tickingarea) -> attende i chunk -> comandi a gruppi (ritenta quelli falliti)
// -> cartelli, bauli, dinosauri -> toglie l'area caricata. Lo stato e' salvato: se esci a meta', riprende.
import { world, system, ItemStack } from '@minecraft/server';
import * as U from './util.js';
import { BLOCCHI, DATI, SPECIALI } from './isola_dati.js';
import { aggiornaBanda, ESPOSIZIONE } from './dino.js';
import { mettiInVasca, uovoOggetto } from './uova.js';
import { registra, GENERATORE, registraBatteria, CAP_MODULO, BATTERIA } from './energia.js';
import { aggiornaRecinto } from './recinti.js';

export const CENTRO = { x: 5008, z: 5008 };
const AREA = 'dino_isola';
const PER_TICK = 90;
let voci = null;
const lista = () => (voci ??= DATI.split(';'));
let lavoro = null;          // { i, ritenta: [], fase }

export function statoIsola() {
  const s = U.prova(() => world.getDynamicProperty('dino:isola'));
  if (s === 'fatta') return '§afatta§r (X 5008, Z 5008)';
  if (s === 'in_corso') return `§ein costruzione§r (${Math.round(100 * (U.prova(() => world.getDynamicProperty('dino:isola_i'), 0) ?? 0) / lista().length)}%)`;
  return '§7non ancora costruita§r';
}

function comando(i) {
  const p = lista()[i].split(','), X = CENTRO.x, Z = CENTRO.z;
  if (p[0] === 'f') return `fill ${X + +p[1]} ${+p[2]} ${Z + +p[3]} ${X + +p[4]} ${+p[5]} ${Z + +p[6]} ${BLOCCHI[+p[7]]}`;
  return `setblock ${X + +p[1]} ${+p[2]} ${Z + +p[3]} ${BLOCCHI[+p[4]]}`;
}

const mondo = () => world.getDimension('minecraft:overworld');
function caricata() {
  const d = mondo();
  for (const [dx, dz] of [[-64, -64], [64, -64], [-64, 64], [64, 64], [0, 0], [-40, 0], [40, 0], [0, 40], [0, -40]]) {
    const b = U.prova(() => d.getBlock({ x: CENTRO.x + dx, y: 64, z: CENTRO.z + dz }));
    if (!b) return false;
  }
  return true;
}

export function avviaCostruzione(chi) {
  if (U.prova(() => world.getDynamicProperty('dino:isola')) === 'fatta' || lavoro) return;
  U.prova(() => world.setDynamicProperty('dino:isola', 'in_corso'));
  const i = U.prova(() => world.getDynamicProperty('dino:isola_i'), 0) ?? 0;
  lavoro = { i, ritenta: [], tentativi: 0, fase: 'carica', attesa: 0 };
  U.prova(() => mondo().runCommand(`tickingarea remove ${AREA}`));
  U.prova(() => mondo().runCommand(`tickingarea add ${CENTRO.x - 64} 0 ${CENTRO.z - 64} ${CENTRO.x + 64} 0 ${CENTRO.z + 64} ${AREA} true`));
  if (chi) U.msg(chi, '§bIsola Genesis:§r costruzione avviata lontano da qui (X 5008, Z 5008). Ci vuole circa un minuto.');
}

system.runInterval(() => {
  if (!lavoro) return;
  const d = mondo();
  if (lavoro.fase === 'carica') {
    if (caricata()) lavoro.fase = 'blocchi';
    else if (++lavoro.attesa % 200 === 0) U.prova(() => d.runCommand(`tickingarea add ${CENTRO.x - 64} 0 ${CENTRO.z - 64} ${CENTRO.x + 64} 0 ${CENTRO.z + 64} ${AREA} true`));
    return;
  }
  if (lavoro.fase === 'blocchi') {
    const n = lista().length;
    let fatti = 0;
    // i comandi vanno eseguiti NELL'ORDINE del piano: se uno fallisce lo si ritenta subito (tick dopo tick),
    // mai in fondo alla lista, altrimenti un comando vecchio ricoprirebbe quelli venuti dopo (es. le vetrine)
    while (fatti < PER_TICK && lavoro.i < n) {
      const i = lavoro.i;
      fatti++;
      let ok = true;
      try { d.runCommand(comando(i)); } catch { ok = false; }
      if (!ok && (lavoro.prove = (lavoro.prove ?? 0) + 1) < 4) return;     // riprova lo stesso comando al prossimo tick
      if (!ok) lavoro.ritenta.push(i);                                        // fallito 4 volte: di solito "niente da cambiare"
      lavoro.prove = 0;
      lavoro.i++;
    }
    if (lavoro.i % 900 < PER_TICK) U.prova(() => world.setDynamicProperty('dino:isola_i', lavoro.i));
    if (lavoro.i >= n) {
      if (lavoro.ritenta.length) console.warn(`[dino isola] comandi senza effetto: ${lavoro.ritenta.length}`);
      lavoro.fase = 'speciali';
    }
    return;
  }
  if (lavoro.fase === 'speciali') {
    lavoro.fase = 'fine';
    speciali();
    system.runTimeout(() => {
      U.prova(() => d.runCommand(`tickingarea remove ${AREA}`));
      U.prova(() => world.setDynamicProperty('dino:isola', 'fatta'));
      lavoro = null;
      for (const p of U.giocatori()) U.msg(p, '§bIsola Genesis pronta!§r Aprila dal §6Manuale del genetista§r o dal §bTablet§r: "Vai all\'Isola Genesis".');
    }, 40);
  }
}, 1);

function speciali() {
  const d = mondo(), X = CENTRO.x, Z = CENTRO.z;
  for (const c of SPECIALI.cartelli) {
    const muro = typeof c.verso === 'number';
    const blocco = muro ? `birch_wall_sign ["facing_direction"=${c.verso}]` : `birch_standing_sign ["ground_sign_direction"=${+String(c.verso).replace('terra', '')}]`;
    U.prova(() => d.runCommand(`setblock ${X + c.x} ${c.y} ${Z + c.z} ${blocco}`));
    const s = U.prova(() => d.getBlock({ x: X + c.x, y: c.y, z: Z + c.z })?.getComponent('minecraft:sign'));
    if (s) { U.prova(() => s.setText(c.testo, 'Front')); U.prova(() => s.setText(c.testo, 'Back')); U.prova(() => s.setWaxed(true)); }
  }
  // centrale elettrica: i generatori partono accesi con un'ora di carbone (le luci del laboratorio si accendono)
  for (const g of SPECIALI.generatori ?? []) {
    const b = U.prova(() => d.getBlock({ x: X + g.x, y: g.y, z: Z + g.z }));
    if (b?.typeId === GENERATORE) { const r = registra(b, g.carburante, true); r.f = Math.max(r.f, g.carburante); r.on = true; }
  }
  // batteria del recinto: piena; pali delle recinzioni collegati fra loro
  for (const [x0, y0, z0, x1, y1, z1] of SPECIALI.batterie ?? [])
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const b = U.prova(() => d.getBlock({ x: X + x, y, z: Z + z }));
      if (b?.typeId === BATTERIA) registraBatteria(b, CAP_MODULO, true);
    }
  for (const [x0, y0, z0, x1, y1, z1] of SPECIALI.recinti ?? [])
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++)
      aggiornaRecinto(U.prova(() => d.getBlock({ x: X + x, y, z: Z + z })));
  for (const b of SPECIALI.bauli) {
    const inv = U.prova(() => d.getBlock({ x: X + b.x, y: b.y, z: Z + b.z })?.getComponent('minecraft:inventory')?.container);
    if (!inv) continue;
    b.oggetti.forEach(([tipo, n, extra], k) => {
      const it = tipo === U.I('uovo_trex') ? uovoOggetto(100, 0) : U.prova(() => new ItemStack(tipo, n));
      if (it) U.prova(() => inv.setItem(k, it));
    });
  }
  for (const e of SPECIALI.entita) {
    const loc = { x: X + e.x + 0.5, y: e.y, z: Z + e.z + 0.5 };
    if (e.tipo === 'uovo_demo') {                         // embrione dimostrativo nella vasca dell'incubatrice
      const b = U.prova(() => d.getBlock({ x: X + e.x, y: e.y, z: Z + e.z }));
      if (b?.typeId === U.I('incubatrice')) mettiInVasca(b, { demo: true });
      continue;
    }
    const giovane = e.tipo !== 'adulto';
    const t = U.prova(() => d.spawnEntity('dino:trex', loc));
    if (t && giovane) U.prova(() => t.triggerEvent('dino:nato'));
    if (!t) continue;
    U.prova(() => t.addTag(ESPOSIZIONE));
    U.prova(() => t.setProperty('dino:crescita', e.dati.crescita));
    aggiornaBanda(t, true);
    U.prova(() => { t.nameTag = { cucciolo: 'Cucciolo di T-Rex', giovane: 'T-Rex giovane', adulto: 'T-Rex adulto' }[e.tipo]; });
  }
}

// ---------------------------------------------------------------- viaggio
export function vaiIsola(p) {
  if (U.prova(() => world.getDynamicProperty('dino:isola')) !== 'fatta') {
    avviaCostruzione(p);
    U.msg(p, `§eL'Isola Genesis e' ${statoIsola()}§e: riprova tra poco.`);
    return;
  }
  const l = p.location;
  U.prova(() => p.setDynamicProperty('dino:ritorno', JSON.stringify({ d: p.dimension.id, x: l.x, y: l.y, z: l.z })));
  const [ax, ay, az] = SPECIALI.arrivo;
  U.prova(() => p.teleport({ x: CENTRO.x + ax + 0.5, y: ay, z: CENTRO.z + az + 0.5 },
                           { dimension: mondo(), facingLocation: { x: CENTRO.x + 0.5, y: ay + 1.5, z: CENTRO.z - 20 } }));
  U.prova(() => p.runCommand('playsound random.levelup @s ~ ~ ~ 0.6 1.2'));
  system.runTimeout(() => U.prova(() => p.onScreenDisplay.setTitle('§bIsola Genesis', { subtitle: '§fLaboratorio di genetica - Dino Genesis', fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 })), 10);
}

export function tornaIndietro(p) {
  const r = U.prova(() => JSON.parse(p.getDynamicProperty('dino:ritorno')));
  if (!r) return;
  U.prova(() => p.teleport({ x: r.x, y: r.y, z: r.z }, { dimension: world.getDimension(r.d) }));
  U.prova(() => p.setDynamicProperty('dino:ritorno', undefined));
}

// costruzione automatica la prima volta che entra un giocatore (riprende se era stata interrotta)
world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => {
  if (!initialSpawn) return;
  system.runTimeout(() => { if (U.prova(() => world.getDynamicProperty('dino:isola')) !== 'fatta') avviaCostruzione(p); }, 200);
});
