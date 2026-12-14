// Dino Genesis - UOVA ed EMBRIONI.
//  - Uovo lasciato a terra: dondola, si crepa sempre di piu' e dopo 12 minuti si schiude.
//  - Uovo messo nell'INCUBATRICE A VASCA: l'embrione passa nel liquido amniotico e si vede crescere (4 minuti):
//    galleggia, ruota piano, ha il battito, scalcia; alla fine la vasca si svuota e il cucciolo esce davanti.
// In entrambi i casi il cucciolo fa l'imprinting sul giocatore vicino (di solito chi ha messo l'uovo).
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { nasci } from './dino.js';
import { alimentata, correnteStabile } from './energia.js';

export const UOVO = U.I('uovo');
export const EMBRIONE = U.I('embrione');
export const UOVO_OGG = U.I('uovo_trex');
export const DURATA_INCUBATRICE = 4 * 60 * 1000;     // 4 minuti nella vasca
export const DURATA_TERRA = 12 * 60 * 1000;          // 12 minuti lasciato a terra
export const DURATA_DEMO = 90 * 1000;                // l'embrione dimostrativo dell'isola: 90 s da quando arrivi
const ALTEZZA_VASCA = 16.75 / 16;                    // centro del liquido, sopra il fondo del blocco (verificato nel collaudo dell'embrione)
const DURATA_SCARICO = 44;                           // tick: la vasca si svuota e l'embrione scende sul fondo (animazione 2 s)

const stadioCrepe = (pr) => (pr < 0.5 ? 0 : pr < 0.75 ? 1 : pr < 0.92 ? 2 : 3);
const dp = (e, k, d) => U.prova(() => e.getDynamicProperty(k), d) ?? d;
const inVasca = (e) => e.typeId === EMBRIONE;

/** oggetto "Uovo di T-Rex" con genoma e avanzamento dell'incubazione */
export function uovoOggetto(genoma = 100, progresso = 0, dono = 'rana') {
  const it = U.oggetto(UOVO_OGG);
  progresso = Math.max(0, Math.min(0.99, progresso));
  U.prova(() => it.setDynamicProperty('dino:genoma', genoma));
  U.prova(() => it.setDynamicProperty('dino:dono', dono));                      // animale che ha riempito i buchi del genoma
  U.prova(() => it.setDynamicProperty('dino:progresso', progresso));
  U.prova(() => it.setLore([`§7Genoma: §e${genoma}% T-Rex${genoma < 100 ? ` §7+ §2${100 - genoma}% ${dono}` : ''}`,
                            `§7Sviluppo: §b${Math.round(progresso * 100)}%`, '§8Incubatrice a vasca: 4 min', '§8A terra: 12 min']));
  return it;
}
export const genomaDi = (it) => U.prova(() => it.getDynamicProperty('dino:genoma'), 100) ?? 100;
export const donoDi = (it) => U.prova(() => it.getDynamicProperty('dino:dono'), 'rana') ?? 'rana';
export const progressoDi = (it) => U.prova(() => it.getDynamicProperty('dino:progresso'), 0) ?? 0;

function impostaTempi(e, durata, progresso, demo) {
  U.prova(() => {
    e.setDynamicProperty('dino:durata', durata);
    e.setDynamicProperty('dino:inizio', demo ? 0 : U.ora() - progresso * durata);
  });
}

/** depone un uovo a terra (entita' uovo) */
export function deponi(dim, loc, { genoma = 100, progresso = 0, padrone = '', dono = 'rana' } = {}) {
  const e = U.prova(() => dim.spawnEntity(UOVO, loc));
  if (!e) return undefined;
  impostaTempi(e, DURATA_TERRA, progresso, false);
  U.prova(() => { e.setDynamicProperty('dino:genoma', genoma); e.setDynamicProperty('dino:dono', dono); e.setDynamicProperty('dino:padrone', padrone); });
  U.prova(() => e.setRotation({ x: 0, y: Math.random() * 360 }));
  U.prova(() => e.setProperty('dino:crepe', stadioCrepe(progresso)));
  return e;
}

/** mette l'embrione nella vasca dell'incubatrice */
export function mettiInVasca(block, { genoma = 100, progresso = 0, padrone = '', demo = false, dono = 'rana' } = {}) {
  const c = U.centro(block);
  const e = U.prova(() => block.dimension.spawnEntity(EMBRIONE, { x: c.x, y: block.location.y + ALTEZZA_VASCA, z: c.z }));
  if (!e) return undefined;
  impostaTempi(e, demo ? DURATA_DEMO : DURATA_INCUBATRICE, progresso, demo);
  U.prova(() => {
    e.setDynamicProperty('dino:genoma', genoma); e.setDynamicProperty('dino:dono', dono); e.setDynamicProperty('dino:padrone', padrone);
    e.setDynamicProperty('dino:vasca', `${block.location.x},${block.location.y},${block.location.z}`);
  });
  if (demo) U.prova(() => e.addTag('uovo_demo'));
  U.prova(() => e.setRotation({ x: 0, y: Math.random() * 360 }));
  U.prova(() => e.setProperty('dino:sviluppo', progresso));
  accendi(block, true);
  return e;
}

export function progressoUovo(e) {
  const fermo = dp(e, 'dino:fermo');                                          // incubatrice senza corrente: sviluppo in pausa
  if (typeof fermo === 'number') return fermo;
  const inizio = dp(e, 'dino:inizio', 0), durata = dp(e, 'dino:durata', DURATA_TERRA);
  if (!inizio) return 0;
  return Math.max(0, Math.min(1, (U.ora() - inizio) / durata));
}

function bloccoVasca(e) {
  const s = dp(e, 'dino:vasca', ''); if (!s) return undefined;
  const [x, y, z] = s.split(',').map(Number);
  return U.prova(() => e.dimension.getBlock({ x, y, z }));
}

/** l'embrione nella vasca di questa incubatrice (se c'e') */
export function embrioneIn(block) {
  const c = U.centro(block);
  return U.prova(() => block.dimension.getEntities({ type: EMBRIONE, location: { x: c.x, y: block.location.y + ALTEZZA_VASCA, z: c.z }, maxDistance: 0.6 }), [])[0];
}
export function accendi(block, si) {
  U.prova(() => { if (block.permutation.getState('dino:attiva') !== si) block.setPermutation(block.permutation.withState('dino:attiva', si)); });
}

/** riprende uovo o embrione come oggetto "Uovo di T-Rex" (conserva genoma e avanzamento) */
export function raccogli(p, e) {
  if (!e?.isValid || U.prova(() => e.getProperty(inVasca(e) ? 'dino:scarico' : 'dino:schiusa'))) return;
  const it = uovoOggetto(dp(e, 'dino:genoma', 100), progressoUovo(e), dp(e, 'dino:dono', 'rana'));
  const vasca = inVasca(e) ? bloccoVasca(e) : undefined;
  U.prova(() => e.remove());
  if (vasca?.typeId === U.I('incubatrice')) accendi(vasca, false);
  U.dai(p, it);
  U.suono(p.dimension, 'random.pop', p.location, 0.8, 1.2);
}

// ---------------------------------------------------------------- avanzamento (ogni secondo)
system.runInterval(() => {
  for (const dim of U.dimensioni()) {
    let tutti = [];
    try { tutti = [...dim.getEntities({ type: UOVO }), ...dim.getEntities({ type: EMBRIONE })]; } catch { continue; }
    for (const e of tutti) {
      if (!e.isValid) continue;
      const vasca = inVasca(e);
      if (U.prova(() => e.getProperty(vasca ? 'dino:scarico' : 'dino:schiusa'), false)) continue;
      const l = e.location;
      // embrione dimostrativo: parte quando arriva qualcuno
      if (!dp(e, 'dino:inizio', 0)) {
        const vicino = U.giocatori().find((g) => g.dimension.id === dim.id && U.dist(g.location, l) < 12);
        if (vicino && (!vasca || alimentata(dim.id, bloccoVasca(e)?.location ?? l))) {
          U.prova(() => { e.setDynamicProperty('dino:inizio', U.ora()); e.setDynamicProperty('dino:padrone', vicino.id); });
          U.msg(vicino, '§6Laboratorio:§r guarda l\'embrione nella vasca dell\'incubatrice: tra 90 secondi nasce! Resta vicino: il cucciolo fara\' l\'imprinting su di te.');
        }
        continue;
      }
      // chi resta entro 10 blocchi viene "visto": vale per l'imprinting se e' stato vicino nell'ultimo minuto
      const vede = U.giocatori().find((g) => g.dimension.id === dim.id && U.dist(g.location, l) <= 10);
      if (vede) U.prova(() => { e.setDynamicProperty('dino:visto', U.ora()); e.setDynamicProperty('dino:visto_da', vede.id); });
      if (vasca) {
        const b = bloccoVasca(e);
        if (b === undefined) continue;                                         // zona non caricata
        if (b.typeId !== U.I('incubatrice')) {                                 // vasca rotta: l'embrione torna un uovo, senza perdere nulla
          U.prova(() => dim.spawnItem(uovoOggetto(dp(e, 'dino:genoma', 100), progressoUovo(e), dp(e, 'dino:dono', 'rana')), { x: l.x, y: l.y, z: l.z }));
          U.prova(() => e.remove());
          continue;
        }
        if (!conCorrente(e, b)) continue;
        accendi(b, true);
        const pr = progressoUovo(e);
        U.prova(() => e.setProperty('dino:sviluppo', Math.round(pr * 1000) / 1000));
        if (Math.random() < 0.25) U.suono(dim, 'bubble.pop', l, 0.25, 0.7 + Math.random() * 0.4);
        if (pr >= 1) nasciDallaVasca(e, b);
        continue;
      }
      // uovo a terra: se manca il terreno, scende
      const sotto = U.prova(() => dim.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z) }));
      if (sotto === undefined) continue;
      const giu = U.prova(() => dim.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y) - 1, z: Math.floor(l.z) }));
      if (giu?.isAir && sotto.isAir) U.prova(() => e.teleport({ x: l.x, y: Math.floor(l.y) - 1, z: l.z }));
      const pr = progressoUovo(e), cr = stadioCrepe(pr);
      if (cr !== U.prova(() => e.getProperty('dino:crepe'), 0)) {
        U.prova(() => e.setProperty('dino:crepe', cr));
        U.suono(dim, 'block.sniffer_egg.crack', l, 1, 1.1);
        U.fx(dim, 'minecraft:egg_destroy_emitter', { x: l.x, y: l.y + 0.5, z: l.z });
      }
      if (pr >= 1) schiudi(e);
    }
  }
}, 20);

/** vasca senza corrente: l'embrione non muore, lo sviluppo resta fermo dov'e' e riprende quando torna la corrente */
function conCorrente(e, b) {
  const c = U.centro(b), si = correnteStabile(b.dimension.id, b.location), fermo = dp(e, 'dino:fermo');
  const avvisa = (t) => { for (const p of U.giocatori()) if (p.dimension.id === b.dimension.id && U.dist(p.location, c) < 24) U.barra(p, t); };
  if (!si) {
    if (typeof fermo !== 'number') {
      U.prova(() => e.setDynamicProperty('dino:fermo', progressoUovo(e)));
      U.suono(b.dimension, 'beacon.deactivate', c, 0.8, 1.3);
      avvisa('§cIncubatrice senza corrente: lo sviluppo dell\'embrione e\' in pausa.');
    }
    accendi(b, false);
    return false;
  }
  if (typeof fermo === 'number') {
    U.prova(() => { e.setDynamicProperty('dino:inizio', U.ora() - fermo * dp(e, 'dino:durata', DURATA_INCUBATRICE)); e.setDynamicProperty('dino:fermo', undefined); });
    U.suono(b.dimension, 'beacon.activate', c, 0.8, 1.3);
    avvisa('§aCorrente tornata: l\'embrione riprende a crescere.');
  }
  return true;
}

/** uovo a terra: salta la calotta, poi esce il cucciolo dove era l'uovo */
/** chi e' stato entro 10 blocchi dall'uovo nell'ultimo minuto (oppure nessuno) */
function testimone(e) { return U.ora() - dp(e, 'dino:visto', 0) <= 60000 ? dp(e, 'dino:visto_da', '') || undefined : undefined; }

export function schiudi(e) {
  if (!e?.isValid) return;
  if (inVasca(e)) { const b = bloccoVasca(e); if (b) nasciDallaVasca(e, b); return; }
  if (U.prova(() => e.getProperty('dino:schiusa'), false)) return;
  U.prova(() => e.setProperty('dino:schiusa', true));
  const dim = e.dimension, l = { ...e.location }, padrone = dp(e, 'dino:padrone', ''), test = testimone(e);
  U.suono(dim, 'block.sniffer_egg.hatch', l, 1.2, 1.0);
  system.runTimeout(() => {
    U.fx(dim, 'minecraft:egg_destroy_emitter', { x: l.x, y: l.y + 0.6, z: l.z });
    U.prova(() => e.remove());
    nasci(dim, { x: l.x, y: Math.floor(l.y), z: l.z }, padrone, test);
  }, 22);
}

/** vasca: il liquido scende, l'embrione si posa sul fondo, il vetro torna limpido e il cucciolo esce davanti */
function nasciDallaVasca(e, b) {
  if (!e?.isValid || U.prova(() => e.getProperty('dino:scarico'), false)) return;
  U.prova(() => e.setProperty('dino:scarico', true));
  const dim = e.dimension, c = U.centro(b), padrone = dp(e, 'dino:padrone', ''), test = testimone(e);
  U.suono(dim, 'dino.vasca.scarico', c, 1, 1);
  U.suono(dim, 'random.fizz', c, 0.4, 0.6);
  system.runTimeout(() => {
    U.prova(() => e.remove());
    accendi(b, false);
    const dir = U.prova(() => b.permutation.getState('minecraft:cardinal_direction'), 'north');
    const d = { north: [0, 1], south: [0, -1], east: [-1, 0], west: [1, 0] }[dir] ?? [0, 1];   // il davanti guarda verso chi l'ha piazzata
    let dove = { x: c.x + d[0], y: b.location.y, z: c.z + d[1] };
    // se davanti non c'e' spazio, prova gli altri lati; altrimenti sopra
    const libero = (q) => U.prova(() => dim.getBlock(q)?.isAir && dim.getBlock({ ...q, y: q.y + 1 })?.isAir, false);
    if (!libero(dove)) dove = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([x, z]) => ({ x: c.x + x, y: b.location.y, z: c.z + z })).find(libero) ?? { x: c.x, y: b.location.y + 2, z: c.z };
    U.fx(dim, 'minecraft:water_evaporation_bucket_emitter', { x: c.x, y: b.location.y + 1, z: c.z });
    U.suono(dim, 'block.sniffer_egg.hatch', dove, 0.8, 1.3);
    nasci(dim, dove, padrone, test);
  }, DURATA_SCARICO);
}

// ---------------------------------------------------------------- toccare un uovo (o l'embrione) = prenderlo
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  const t = ev.target?.typeId;
  if (t !== UOVO && t !== EMBRIONE) return;
  ev.cancel = true;
  const p = ev.player, e = ev.target;
  U.toccoRecente.set(p.id, U.ora());
  system.run(() => {
    if (e.hasTag('uovo_demo')) { U.barra(p, '§eL\'embrione dimostrativo resta nella vasca: aspetta che nasca!'); return; }
    raccogli(p, e);
  });
});

// ---------------------------------------------------------------- mettere l'uovo a terra (non sulle macchine: hanno il loro pannello)
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  const { player: p, block, itemStack: it, blockFace, isFirstEvent } = ev;
  if (!isFirstEvent || it?.typeId !== UOVO_OGG || blockFace !== 'Up') return;
  if (block.typeId.startsWith('dino:') && !['piastrelle_lab', 'luce_lab'].includes(block.typeId.slice(5))) return;
  ev.cancel = true;
  system.run(() => {
    const sopra = U.prova(() => block.above());
    if (!sopra?.isAir) { U.barra(p, '§cServe spazio libero sopra il blocco.'); return; }
    const mano = U.inMano(p);
    if (mano?.typeId !== UOVO_OGG) return;
    deponi(block.dimension, { x: block.location.x + 0.5, y: block.location.y + 1, z: block.location.z + 0.5 },
           { genoma: genomaDi(mano), dono: donoDi(mano), progresso: progressoDi(mano), padrone: p.id });
    U.consumaInMano(p);
    U.suono(block.dimension, 'block.sniffer_egg.plop', sopra.location, 1, 1);
    U.barra(p, '§eUovo deposto a terra: si schiude in circa 12 minuti. Nell\'§6Incubatrice a vasca§e ne bastano 4, e vedi l\'embrione crescere.');
  });
});
