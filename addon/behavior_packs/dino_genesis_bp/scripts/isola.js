// Dino Genesis - ISOLA GENESIS: costruita una volta sola, SEMPRE IN CIELO sopra il giocatore che entra nel mondo, con il piano preparato sul PC.
// (le isole fatte fino alla 1.0.11 stanno a terra a X 5008, Z 5008 e restano dove sono)
// La costruzione: area caricata (tickingarea) -> attende i chunk -> misura il terreno e mette le luci a terra -> comandi a gruppi (ritenta quelli falliti)
// -> cartelli, bauli, dinosauri -> toglie l'area caricata. Lo stato e' salvato: se esci a meta', riprende.
import { world, system, ItemStack } from '@minecraft/server';
import * as U from './util.js';
import { BLOCCHI, DATI, AGGIUNTE, SPECIALI } from './isola_dati.js';
import { aggiornaBanda, ESPOSIZIONE } from './dino.js';
import { mettiInVasca, uovoOggetto } from './uova.js';
import { registra, GENERATORE, registraBatteria, CAP_MODULO, BATTERIA } from './energia.js';
import { aggiornaRecinto } from './collegamenti.js';
import { registraMangiatoia, MANGIATOIA } from './mangiatoia.js';

// centro dell'isola: x, z e quota da sommare alle y del piano. Senza dato salvato = isola vecchia, a terra.
const VECCHIA = { x: 5008, y: 0, z: 5008 };
let CENTRO = VECCHIA;
function leggiCentro() {
  const c = U.prova(() => JSON.parse(world.getDynamicProperty('dino:isola_c')));
  CENTRO = c && Number.isFinite(c.x + c.z) ? { y: 0, ...c } : VECCHIA;
  return CENTRO;
}
const salvaCentro = (c) => { CENTRO = c; U.prova(() => world.setDynamicProperty('dino:isola_c', JSON.stringify(c))); };
/** true se il mondo ha ancora solo l'isola a terra delle versioni vecchie */
export const isolaVecchia = () => U.prova(() => world.getDynamicProperty('dino:isola')) === 'fatta' && !U.prova(() => world.getDynamicProperty('dino:isola_c'));
const AREA = 'dino_isola';
const PER_TICK = 90, BLOCCHI_TICK = 14000;      // quanti comandi e quanti blocchi al massimo per tick (il giocatore e' li' sotto: niente scatti)
let voci = null;
const lista = () => (voci ??= DATI.split(';'));
let lavoro = null;          // { i, ritenta: [], fase }

export function statoIsola() {
  const s = U.prova(() => world.getDynamicProperty('dino:isola'));
  if (s === 'fatta') { const c = leggiCentro(); return `§afatta§r (X ${c.x}, Y ${c.y + 65}, Z ${c.z})`; }
  if (s === 'in_corso') return `§ein costruzione§r (${Math.round(100 * (U.prova(() => world.getDynamicProperty('dino:isola_i'), 0) ?? 0) / lista().length)}%)`;
  return '§7non ancora costruita§r';
}

function comando(voce) {
  const p = voce.split(','), X = CENTRO.x, Y = CENTRO.y, Z = CENTRO.z;
  if (p[0] === 'f') return `fill ${X + +p[1]} ${Y + +p[2]} ${Z + +p[3]} ${X + +p[4]} ${Y + +p[5]} ${Z + +p[6]} ${BLOCCHI[+p[7]]}`;
  return `setblock ${X + +p[1]} ${Y + +p[2]} ${Z + +p[3]} ${BLOCCHI[+p[4]]}`;
}

const volume = (voce) => { const p = voce.split(','); return p[0] === 'f' ? (Math.abs(p[4] - p[1]) + 1) * (Math.abs(p[5] - p[2]) + 1) * (Math.abs(p[6] - p[3]) + 1) : 1; };

const mondo = () => world.getDimension('minecraft:overworld');
const areaCaricata = () => mondo().runCommand(`tickingarea add ${CENTRO.x - 64} 0 ${CENTRO.z - 64} ${CENTRO.x + 64} 0 ${CENTRO.z + 64} ${AREA} true`);
function caricata() {
  const d = mondo();
  for (const [dx, dz] of [[-64, -64], [64, -64], [-64, 64], [64, 64], [0, 0], [-40, 0], [40, 0], [0, 40], [0, -40]]) {
    const b = U.prova(() => d.getBlock({ x: CENTRO.x + dx, y: 64, z: CENTRO.z + dz }));
    if (!b) return false;
  }
  return true;
}

export function avviaCostruzione(chi) {
  if (chi && !chi.isValid) return;                                            // uscito dal mondo mentre si aspettava: ci pensa il prossimo che entra
  if (U.prova(() => world.getDynamicProperty('dino:isola')) === 'fatta' || lavoro) return;
  if (!U.prova(() => world.getDynamicProperty('dino:isola_c'))) {          // posto nuovo: sopra chi e' appena entrato
    const dim = chi && U.prova(() => chi.dimension?.id);
    if (!dim || dim !== mondo().id) return;                      // nel Nether o nell'End si aspetta che torni
    const l = U.prova(() => chi.location);
    if (!l) return;
    salvaCentro({ x: Math.round(l.x / 16) * 16, z: Math.round(l.z / 16) * 16, terra: { x: l.x, y: l.y, z: l.z } });   // quota: dopo aver misurato il terreno
    U.prova(() => world.setDynamicProperty('dino:isola_i', 0));
  } else leggiCentro();
  U.prova(() => world.setDynamicProperty('dino:isola', 'in_corso'));
  const i = U.prova(() => world.getDynamicProperty('dino:isola_i'), 0) ?? 0;
  lavoro = { i, ritenta: [], tentativi: 0, fase: 'carica', attesa: 0 };
  U.prova(() => mondo().runCommand(`tickingarea remove ${AREA}`));
  U.prova(areaCaricata);
  if (chi) U.msg(chi, '§bIsola Genesis:§r costruzione avviata §lin cielo, sopra di te§r. Ci vuole circa un minuto: guarda in alto!');
}

system.runInterval(() => {
  if (!lavoro) return;
  const d = mondo();
  if (lavoro.fase === 'carica') {
    if (caricata()) lavoro.fase = !Number.isFinite(CENTRO.quota) ? 'suolo' : 'blocchi';
    else if (++lavoro.attesa % 200 === 0) U.prova(areaCaricata);
    return;
  }
  if (lavoro.fase === 'suolo') { suolo(d); return; }
  if (lavoro.fase === 'blocchi') {
    const n = lista().length;
    let fatti = 0, blocchi = 0;
    // i comandi vanno eseguiti NELL'ORDINE del piano: se uno fallisce lo si ritenta subito (tick dopo tick),
    // mai in fondo alla lista, altrimenti un comando vecchio ricoprirebbe quelli venuti dopo (es. le vetrine)
    while (fatti < PER_TICK && blocchi < BLOCCHI_TICK && lavoro.i < n) {
      const i = lavoro.i;
      fatti++; blocchi += volume(lista()[i]);
      let ok = true;
      try { d.runCommand(comando(lista()[i])); } catch { ok = false; }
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
      U.prova(() => world.setDynamicProperty('dino:isola_v', VERSIONE_ISOLA));
      lavoro = null;
      for (const p of U.giocatori()) U.msg(p, '§bIsola Genesis pronta!§r E\' in cielo, sopra il punto dove sei entrato. Raggiungila dal §6Manuale del genetista§r o dal §bTablet§r: "Vai all\'Isola Genesis".');
    }, 40);
  }
}, 1);

// ---------------------------------------------------------------- terreno sotto l'isola
// Misura il punto piu' alto sotto l'isola (una colonna ogni 7 blocchi) e sceglie la quota: il fondo sta 40 blocchi sopra, il tetto sotto 318.
// L'isola fa ombra: a terra si mettono luci invisibili, cosi' sotto resta chiaro e non escono mostri (livello minimo 8 in piano).
const PASSO_LUCI = 7;
function suolo(d) {
  const s = (lavoro.suolo ??= { k: 0, alto: -64, luci: [] }), n = 2 * Math.floor(60 / PASSO_LUCI) + 1;
  for (let j = 0; j < 12 && s.k < n * n; j++, s.k++) {
    const x = (s.k % n - (n - 1) / 2) * PASSO_LUCI, z = (Math.floor(s.k / n) - (n - 1) / 2) * PASSO_LUCI;
    if (Math.hypot(x, z) > 62) continue;
    const b = U.prova(() => d.getTopmostBlock({ x: CENTRO.x + x, z: CENTRO.z + z }));
    if (!b) continue;
    s.alto = Math.max(s.alto, b.location.y);
    s.luci.push([b.location.x, b.location.y + 1, b.location.z]);
  }
  if (s.k < n * n) return;
  if (!s.luci.length && (lavoro.giri = (lavoro.giri ?? 0) + 1) < 100) { s.k = 0; return; }
  for (const [x, y, z] of s.luci) if (U.prova(() => d.getBlock({ x, y, z })?.typeId) === 'minecraft:air') U.prova(() => d.runCommand(`setblock ${x} ${y} ${z} light_block_15`));
  const y = Math.min(318 - SPECIALI.alto, Math.max(60, Math.max(s.alto, CENTRO.terra?.y ?? 64) + 40 - SPECIALI.basso));
  salvaCentro({ ...CENTRO, y: Math.round(y), quota: 1 });
  lavoro.fase = 'blocchi';
}

function collegaRecinti(zone) {
  const d = mondo();
  for (const [x0, y0, z0, x1, y1, z1] of zone)
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++)
      aggiornaRecinto(U.prova(() => d.getBlock({ x: CENTRO.x + x, y: CENTRO.y + y, z: CENTRO.z + z })));
}
function registraMangiatoie() {
  for (const [x, y, z] of SPECIALI.mangiatoie ?? []) {
    const b = U.prova(() => mondo().getBlock({ x: CENTRO.x + x, y: CENTRO.y + y, z: CENTRO.z + z }));
    if (b?.typeId === MANGIATOIA) registraMangiatoia(b);
  }
}

// ---------------------------------------------------------------- isole gia' costruite: si aggiungono solo le novita'
// (recinzione attorno alla gabbia del giovane, mangiatoia dell'adulto) quando un giocatore e' sull'isola e la zona e' caricata
const VERSIONE_ISOLA = 3;       // 2 = recinto del giovane e mangiatoia (1.0.11), 3 = stazione 3 con lo sniffer (1.0.12)
system.runInterval(() => {
  if (lavoro || U.prova(() => world.getDynamicProperty('dino:isola')) !== 'fatta') return;
  const fatta = U.prova(() => world.getDynamicProperty('dino:isola_v'), 1) ?? 1;
  if (fatta >= VERSIONE_ISOLA) return;
  leggiCentro();
  const d = mondo();
  if (!U.giocatori().some((p) => p.dimension.id === d.id && Math.hypot(p.location.x - CENTRO.x, p.location.z - CENTRO.z) < 90)) return;
  for (const [x, z] of [[0, 16], [20, 4], [46, 4], [20, 28], [46, 28], [34, 16], [3, -33], [3, -30]]) if (!U.prova(() => d.getBlock({ x: CENTRO.x + x, y: 64, z: CENTRO.z + z }))) return;
  if (fatta < 2) {
    for (const voce of AGGIUNTE.split(';')) U.prova(() => d.runCommand(comando(voce)));
    collegaRecinti(SPECIALI.recinti_nuovi ?? []);
    registraMangiatoie();
  }
  // via la striscia bianca che girava dentro il laboratorio all'altezza della testa (anche davanti alla porta)
  for (let x = -16; x <= 16; x++) for (let z = -33; z <= -11; z++) {
    if (Math.abs(x) !== 16 && z !== -33 && z !== -11) continue;
    const b = U.prova(() => d.getBlock({ x: CENTRO.x + x, y: CENTRO.y + 66, z: CENTRO.z + z }));
    if (b?.typeId === 'minecraft:white_concrete' || /pannello|unknown|info_update/.test(b?.typeId ?? '')) U.prova(() => d.runCommand(`setblock ${b.location.x} ${b.location.y} ${b.location.z} air`));
  }
  // stazione 3: testo del cartello (se c'e' ancora) e 6 DNA di sniffer nel baule, senza toccare quello che c'e' dentro
  const c3 = SPECIALI.cartelli.find((c) => c.testo.startsWith('STAZIONE 3')), b3 = SPECIALI.bauli.find((b) => b.oggetti.some(([t]) => t === U.I('dna_sniffer')));
  const s3 = c3 && U.prova(() => d.getBlock({ x: CENTRO.x + c3.x, y: CENTRO.y + c3.y, z: CENTRO.z + c3.z })?.getComponent('minecraft:sign'));
  if (s3) for (const lato of ['Front', 'Back']) U.prova(() => s3.setText(c3.testo, lato));
  const i3 = b3 && U.prova(() => d.getBlock({ x: CENTRO.x + b3.x, y: CENTRO.y + b3.y, z: CENTRO.z + b3.z })?.getComponent('minecraft:inventory')?.container);
  if (i3) U.prova(() => i3.addItem(new ItemStack(U.I('dna_sniffer'), 6)));
  U.prova(() => world.setDynamicProperty('dino:isola_v', VERSIONE_ISOLA));
  for (const p of U.giocatori()) U.msg(p, '§bIsola Genesis aggiornata:§r ' + (fatta < 2 ? 'recinzione di titanio attorno al T-Rex giovane, mangiatoia nel recinto dell\'adulto e ' : '') + 'DNA di sniffer nel baule della stazione 3.');
}, 40);

function speciali() {
  const d = mondo(), X = CENTRO.x, Y = CENTRO.y, Z = CENTRO.z;
  for (const c of SPECIALI.cartelli) {
    const muro = typeof c.verso === 'number';
    const blocco = muro ? `birch_wall_sign ["facing_direction"=${c.verso}]` : `birch_standing_sign ["ground_sign_direction"=${+String(c.verso).replace('terra', '')}]`;
    U.prova(() => d.runCommand(`setblock ${X + c.x} ${Y + c.y} ${Z + c.z} ${blocco}`));
    const s = U.prova(() => d.getBlock({ x: X + c.x, y: Y + c.y, z: Z + c.z })?.getComponent('minecraft:sign'));
    if (s) { U.prova(() => s.setText(c.testo, 'Front')); U.prova(() => s.setText(c.testo, 'Back')); U.prova(() => s.setWaxed(true)); }
  }
  // centrale elettrica: i generatori partono accesi con un'ora di carbone (le luci del laboratorio si accendono)
  for (const g of SPECIALI.generatori ?? []) {
    const b = U.prova(() => d.getBlock({ x: X + g.x, y: Y + g.y, z: Z + g.z }));
    if (b?.typeId === GENERATORE) { const r = registra(b, g.carburante, true); r.f = Math.max(r.f, g.carburante); r.on = true; }
  }
  // batteria del recinto: piena; pali delle recinzioni collegati fra loro
  for (const [x0, y0, z0, x1, y1, z1] of SPECIALI.batterie ?? [])
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const b = U.prova(() => d.getBlock({ x: X + x, y: Y + y, z: Z + z }));
      if (b?.typeId === BATTERIA) registraBatteria(b, CAP_MODULO, true);
    }
  collegaRecinti(SPECIALI.recinti ?? []);
  registraMangiatoie();
  for (const b of SPECIALI.bauli) {
    const inv = U.prova(() => d.getBlock({ x: X + b.x, y: Y + b.y, z: Z + b.z })?.getComponent('minecraft:inventory')?.container);
    if (!inv) continue;
    b.oggetti.forEach(([tipo, n, extra], k) => {
      const it = tipo === U.I('uovo_trex') ? uovoOggetto(100, 0) : U.prova(() => new ItemStack(tipo, n));
      if (it) U.prova(() => inv.setItem(k, it));
    });
  }
  for (const e of SPECIALI.entita) {
    const loc = { x: X + e.x + 0.5, y: Y + e.y, z: Z + e.z + 0.5 };
    if (e.tipo === 'uovo_demo') {                         // embrione dimostrativo nella vasca dell'incubatrice
      const b = U.prova(() => d.getBlock({ x: X + e.x, y: Y + e.y, z: Z + e.z }));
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
  leggiCentro();
  const [ax, , az] = SPECIALI.arrivo, ay = CENTRO.y + SPECIALI.arrivo[1];
  U.prova(() => p.teleport({ x: CENTRO.x + ax + 0.5, y: ay, z: CENTRO.z + az + 0.5 },
                           { dimension: mondo(), facingLocation: { x: CENTRO.x + 0.5, y: ay + 1.5, z: CENTRO.z - 20 } }));
  U.prova(() => p.runCommand('playsound random.levelup @s ~ ~ ~ 0.6 1.2'));
  system.runTimeout(() => U.prova(() => p.onScreenDisplay.setTitle('§bIsola Genesis', { subtitle: '§fLaboratorio di genetica - Dino Genesis', fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 })), 10);
}

/** il blocco fa parte del guscio di vetro dell'isola in cielo? (il T-Rex non lo rompe: uscirebbe tutta l'acqua) */
export function cupola(dim, q, tipo) {
  if (tipo !== 'minecraft:glass' || !CENTRO.y || dim.id !== mondo().id) return false;
  const dx = q.x - CENTRO.x, dz = q.z - CENTRO.z, dy = q.y - CENTRO.y - 62;
  return (dx * dx + dz * dz) / (61 * 61) + (dy > 0 ? (dy / 38.5) ** 2 : (dy / 16.5) ** 2) > 1 && Math.hypot(dx, dz) < 66;
}
system.runTimeout(leggiCentro, 1);

/** il giocatore e' sull'isola in cielo? (la cupola e' chiusa: deve sempre poter scendere) */
export function sullIsola(p) {
  const c = leggiCentro(), l = p.location;
  return !!c.y && p.dimension.id === mondo().id && Math.hypot(l.x - c.x, l.z - c.z) < 66 && l.y > c.y + SPECIALI.basso && l.y < c.y + SPECIALI.alto + 4;
}

export function tornaIndietro(p) {
  let r = U.prova(() => JSON.parse(p.getDynamicProperty('dino:ritorno')));
  if (!r && sullIsola(p) && CENTRO.terra) r = { d: mondo().id, ...CENTRO.terra };       // nessun ritorno salvato: a terra, sotto l'isola
  if (!r) return;
  U.prova(() => p.teleport({ x: r.x, y: r.y, z: r.z }, { dimension: world.getDimension(r.d) }));
  U.prova(() => p.setDynamicProperty('dino:ritorno', undefined));
}

/** pulsante del manuale per i mondi con l'isola vecchia a terra: ne costruisce una in cielo sopra di te (la vecchia resta) */
export function isolaInCielo(p) {
  if (!isolaVecchia()) return;
  if (p.dimension.id !== mondo().id) { U.barra(p, '§eVai nel mondo normale (non Nether o End) e riprova.'); return; }
  U.prova(() => world.setDynamicProperty('dino:isola', undefined));
  avviaCostruzione(p);
}

// costruzione automatica la prima volta che entra un giocatore (riprende se era stata interrotta)
world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => {
  if (!initialSpawn) return;
  system.runTimeout(() => { if (U.prova(() => world.getDynamicProperty('dino:isola')) !== 'fatta') avviaCostruzione(p); }, 200);
});
