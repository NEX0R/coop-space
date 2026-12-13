// Dino Genesis - CORRENTE ELETTRICA: generatori a carbone, luci del laboratorio e MACCHINARI (senza corrente si fermano).
// Un generatore ACCESO e con CARBURANTE alimenta tutte le "Luci del laboratorio" entro RAGGIO blocchi.
// Se il carbone finisce (o lo spegni) le luci si spengono una dopo l'altra: blackout. Quando torna la corrente
// si riaccendono a cascata. Il carburante si consuma solo mentre il generatore e' in una zona caricata.
import { world, system, ItemStack } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import * as U from './util.js';
import { aggiornaCavo } from './collegamenti.js';

export const GENERATORE = U.I('generatore'), LUCE = U.I('luce_lab'), CAVO = U.I('cavo');
export const BATTERIA = U.I('batteria'), RECINTO_E = U.I('recinto_elettrico');
export const CAP_MODULO = 3600;           // un modulo di batteria tiene 1 ora di un generatore
export const BASE_MAX = 3, ALTEZZA_MAX = 4;
const CONSUMO = { luce: 0.01, recinto: 0.005, riposo: 0.01, lavoro: 0.25 };   // corrente al secondo (un generatore ne produce 1)
/** i macchinari che funzionano solo con la corrente */
export const ELETTRICHE = new Set(['estrattore', 'sega_roccia', 'sequenziatore', 'sintetizzatore', 'incubatrice', 'congelatore', 'terminale'].map(U.I));
export const RAGGIO = 48;                 // blocchi in orizzontale (in verticale 32)
const MAX = 7200;                         // secondi di carburante al massimo (2 ore)
export const CARBURANTE = { 'minecraft:coal': 120, 'minecraft:charcoal': 120, 'minecraft:coal_block': 1080 };
const ROT = { north: 180, south: 0, east: 90, west: -90 };

let GEN = null;
const gen = () => (GEN ??= U.leggi('dino:generatori', {}));
const salvaGen = () => U.salva('dino:generatori', GEN);
const chiave = (dimId, l) => `${dimId}|${l.x}|${l.y}|${l.z}`;
export const inFunzione = (g) => !!g && g.on && g.f > 0;
export const registro = () => gen();      // (per le prove)

/** registra (o ritrova) il generatore di quel blocco */
export function registra(block, carburante = 0, acceso = true) {
  const k = chiave(block.dimension.id, block.location);
  const G = gen();
  if (!G[k]) { G[k] = { d: block.dimension.id, x: block.location.x, y: block.location.y, z: block.location.z, f: carburante, on: acceso }; salvaGen(); }
  return G[k];
}

// ---------------------------------------------------------------- CAVI
// Un cavo si collega ai 6 blocchi accanto se sono cavi, generatori, luci o macchinari Dino Genesis.
// La corrente passa da un generatore acceso lungo cavi e luci attaccati fra loro, senza limite di distanza.
const LATI = { n: [0, 0, -1], s: [0, 0, 1], e: [1, 0, 0], w: [-1, 0, 0], u: [0, 1, 0], d: [0, -1, 0] };
const conduttore = (t) => t === CAVO || t === GENERATORE || t === LUCE || t === BATTERIA || t === RECINTO_E || ELETTRICHE.has(t);
const vicino = (dim, l, v) => U.prova(() => dim.getBlock({ x: l.x + v[0], y: l.y + v[1], z: l.z + v[2] }));

// ---------------------------------------------------------------- BATTERIE (carica per modulo, salvata nel mondo)
let BAT = null;
const bat = () => (BAT ??= U.leggi('dino:batterie', {}));
const salvaBat = () => U.salva('dino:batterie', BAT);
export const batterie = () => bat();      // (per le prove)
const daChiave = (k) => { const [d, x, y, z] = k.split('|'); return { d, x: +x, y: +y, z: +z }; };

/** moduli di batteria attaccati fra loro (la batteria grande) */
export function gruppoBatteria(dim, l, max = 64) {
  const out = [], visti = new Set([`${l.x}|${l.y}|${l.z}`]), coda = [l];
  while (coda.length && out.length < max) {
    const q = coda.shift(); out.push(q);
    for (const v of Object.values(LATI)) {
      const r = { x: q.x + v[0], y: q.y + v[1], z: q.z + v[2] }, k = `${r.x}|${r.y}|${r.z}`;
      if (visti.has(k)) continue; visti.add(k);
      if (vicino(dim, q, v)?.typeId === BATTERIA) coda.push(r);
    }
  }
  return out;
}
const misura = (g) => {
  const m = (f) => Math.max(...g.map(f)) - Math.min(...g.map(f)) + 1;
  return { x: m((q) => q.x), y: m((q) => q.y), z: m((q) => q.z) };
};

// ---------------------------------------------------------------- RETE: generatori + batterie + cavi + luci + recinzioni elettriche
let RETE = new Set(), RECINTI_ACCESI = new Set(), INFO = new Map();
export const reteAlimentata = () => RETE;     // (per le prove)
export const infoBatteria = (dimId, l) => INFO.get(chiave(dimId, l));
export function calcolaRete(dt = 2) {
  const acc = new Set(), recAcc = new Set(), info = new Map(), visti = new Set();
  const semi = [...Object.values(gen()).map((g) => ({ d: g.d, x: g.x, y: g.y, z: g.z })), ...Object.keys(bat()).map(daChiave)];
  for (const s0 of semi) {
    const k0 = chiave(s0.d, s0); if (visti.has(k0)) continue;
    const dim = U.prova(() => world.getDimension(s0.d)); if (!dim) continue;
    const b0 = U.prova(() => dim.getBlock(s0)); if (!b0) continue;            // zona non caricata
    if (b0.typeId !== GENERATORE && b0.typeId !== BATTERIA) { if (b0.typeId !== BATTERIA) delete bat()[k0]; continue; }
    const C = { gen: [], bat: [], luci: [], rec: [], mac: [], lavoro: 0 };
    const metti = (b, k) => {
      const t = b.typeId;
      if (t === GENERATORE) { const g = gen()[k]; if (g) C.gen.push(g); }
      else if (t === BATTERIA) { if (bat()[k] === undefined) bat()[k] = 0; C.bat.push({ k, b }); }
      else if (t === LUCE) C.luci.push(k);
      else if (t === RECINTO_E) C.rec.push({ k, b });
      else if (t === CAVO) aggiornaCavo(b);
      else if (ELETTRICHE.has(t)) { C.mac.push(k); if (U.prova(() => b.permutation.getState('dino:attiva'))) C.lavoro++; }
    };
    visti.add(k0); metti(b0, k0);
    const coda = [s0]; let passi = 0;
    while (coda.length && passi++ < 8192) {
      const l = coda.shift();
      for (const v of Object.values(LATI)) {
        const q = { x: l.x + v[0], y: l.y + v[1], z: l.z + v[2] }, k = chiave(s0.d, q);
        if (visti.has(k)) continue;
        const b = U.prova(() => dim.getBlock(q)); if (!b || !conduttore(b.typeId)) continue;
        visti.add(k); metti(b, k); coda.push({ d: s0.d, ...q });
      }
    }
    // bilancio della corrente
    const prod = C.gen.filter(inFunzione).length;
    const cons = C.luci.length * CONSUMO.luce + C.rec.length * CONSUMO.recinto
      + C.lavoro * CONSUMO.lavoro + (C.mac.length - C.lavoro) * CONSUMO.riposo;
    const cap = C.bat.length * CAP_MODULO;
    let carica = C.bat.reduce((t, x) => t + (bat()[x.k] || 0), 0);
    let acceso;
    if (prod > 0) { acceso = true; carica = Math.min(cap, Math.max(0, carica + (prod - cons) * dt)); }
    else { acceso = carica > 0; carica = Math.max(0, carica - cons * dt); }
    const livello = cap ? (carica <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((carica / cap) * 4)))) : 0;
    for (const x of C.bat) {
      bat()[x.k] = C.bat.length ? carica / C.bat.length : 0;
      if (U.prova(() => x.b.permutation.getState('dino:livello')) !== livello) U.prova(() => x.b.setPermutation(x.b.permutation.withState('dino:livello', livello)));
      info.set(x.k, { moduli: C.bat.length, carica, cap, prod, cons, acceso, generatori: C.gen.length, luci: C.luci.length, recinti: C.rec.length, macchine: C.mac.length, lavoro: C.lavoro });
    }
    if (acceso) { for (const k of C.luci) acc.add(k); for (const k of C.mac) acc.add(k); for (const r of C.rec) recAcc.add(r.k); }
    for (const r of C.rec) if (U.prova(() => r.b.permutation.getState('dino:attiva')) !== acceso) U.prova(() => r.b.setPermutation(r.b.permutation.withState('dino:attiva', acceso)));
  }
  // recinzioni rimaste staccate dalla rete: si spengono
  for (const k of RECINTI_ACCESI) if (!recAcc.has(k)) {
    const q = daChiave(k); const b = U.prova(() => world.getDimension(q.d).getBlock(q));
    if (b?.typeId === RECINTO_E && U.prova(() => b.permutation.getState('dino:attiva'))) U.prova(() => b.setPermutation(b.permutation.withState('dino:attiva', false)));
  }
  RETE = acc; RECINTI_ACCESI = recAcc; INFO = info;
}

/** registra un modulo di batteria (l'isola li mette gia' carichi) */
export function registraBatteria(block, carica = 0, forza = false) {
  const k = chiave(block.dimension.id, block.location);
  if (forza || bat()[k] === undefined) { bat()[k] = Math.min(CAP_MODULO, carica); salvaBat(); }
}

/** pannello olografico della batteria */
export function pannelloBatteria(p, b) {
  calcolaRete(0);
  const i = infoBatteria(b.dimension.id, b.location);
  const m = misura(gruppoBatteria(b.dimension, b.location));
  const ore = (u) => `${Math.floor(u / 3600)} h ${String(Math.floor((u % 3600) / 60)).padStart(2, '0')} min`;
  let corpo;
  if (!i) corpo = 'Batteria non collegata.';
  else {
    const pc = i.cap ? Math.round((i.carica / i.cap) * 100) : 0;
    const barra = '§a' + '|'.repeat(Math.round(pc / 5)) + '§8' + '|'.repeat(20 - Math.round(pc / 5));
    const bil = i.prod - i.cons;
    corpo = `Moduli: §e${i.moduli}§r  (${m.x} x ${m.z} di base, alta ${m.y})\n` +
      `Carica: ${barra}§r §e${pc}%§r\n` +
      `Contiene §b${ore(i.carica)}§r di corrente su §b${ore(i.cap)}§r (capienza massima)\n\n` +
      `Generatori accesi: §e${i.prod}§r  |  Luci: §e${i.luci}§r  |  Recinzioni elettriche: §e${i.recinti}§r\nMacchinari: §e${i.macchine}§r (al lavoro: §e${i.lavoro}§r)\n` +
      (bil >= 0 ? `§aSi sta caricando§r (+${bil.toFixed(2)} al secondo)` : `§cSi sta scaricando§r (${bil.toFixed(2)} al secondo)` +
        (bil < 0 && i.carica > 0 ? `: resta corrente per §e${ore(i.carica / -bil)}` : ''));
  }
  new ActionFormData().title(U.olo('BATTERIA DI ACCUMULO')).body(corpo + `\n\nOgni modulo tiene §e1 ora§r di un generatore. Attacca i moduli fra loro: fino a §e${BASE_MAX}x${BASE_MAX}§r di base e §e${ALTEZZA_MAX}§r di altezza (36 moduli).`)
    .button('Chiudi').show(p).catch(() => {});
}

/** vero se in quel punto c'e' corrente (vicino a un generatore, o collegato con i cavi) */
export function alimentata(dimId, l) {
  if (RETE.has(chiave(dimId, l))) return true;
  for (const g of Object.values(gen())) {
    if (g.d !== dimId || !inFunzione(g)) continue;
    if (Math.max(Math.abs(g.x - l.x), Math.abs(g.z - l.z)) <= RAGGIO && Math.abs(g.y - l.y) <= 32) return true;
  }
  return false;
}

// ---------------------------------------------------------------- MACCHINARI: corrente presente o blackout
const senza = new Map();                  // macchina -> tick in cui e' mancata la corrente
const ATTESA = 60;                        // 3 s: entrando nel mondo la rete dei cavi si calcola dopo un attimo, non e' un blackout
/** per i lavori gia' avviati: falso solo se la corrente manca da almeno 3 secondi */
export function correnteStabile(dimId, l) {
  const k = chiave(dimId, l);
  if (alimentata(dimId, l)) { senza.delete(k); return true; }
  if (!senza.has(k)) senza.set(k, system.currentTick);
  return system.currentTick - senza.get(k) < ATTESA;
}
/** per il pannello: controlla subito, anche se il cavo e' stato messo un attimo fa */
export function haCorrente(b) {
  if (alimentata(b.dimension.id, b.location)) return true;
  calcolaRete(0);
  return alimentata(b.dimension.id, b.location);
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function aggiornaBlocco(b, g) {
  const si = inFunzione(g);
  if (U.prova(() => b.permutation.getState('dino:attiva')) !== si) U.prova(() => b.setPermutation(b.permutation.withState('dino:attiva', si)));
}

/** carburante dalla mano: 1 pezzo (accovacciato: tutta la pila) */
export function carica(p, b, g) {
  const inv = U.inventario(p); const slot = p.selectedSlotIndex;
  const it = U.prova(() => inv.getItem(slot));
  const sec = it && CARBURANTE[it.typeId];
  if (!sec) return false;
  if (g.f >= MAX - 1) { U.barra(p, '§eIl serbatoio e\' pieno.'); return true; }
  const n = Math.max(1, Math.min(p.isSneaking ? it.amount : 1, Math.ceil((MAX - g.f) / sec)));
  if (!U.creativa(p)) { if (it.amount > n) { it.amount -= n; inv.setItem(slot, it); } else inv.setItem(slot, undefined); }
  const prima = inFunzione(g);
  g.f = Math.min(MAX, g.f + n * sec); salvaGen();
  aggiornaBlocco(b, g);
  U.suono(b.dimension, 'block.furnace.lit', U.centro(b), 1, 0.9);
  if (!prima && inFunzione(g)) U.suono(b.dimension, 'beacon.activate', U.centro(b), 1, 0.8);
  U.barra(p, `§6Carburante: §f${mmss(g.f)}§6 (${n} x ${it.typeId.includes('block') ? 'blocco di carbone' : 'carbone'})`);
  return true;
}

/** pannello olografico del generatore */
export function pannelloGeneratore(p, b) {
  const g = registra(b);
  if (carica(p, b, g)) return;
  const stato = inFunzione(g) ? '§aIN FUNZIONE' : g.on ? '§cFERMO: manca il carbone' : '§7SPENTO';
  const f = new ActionFormData().title(U.olo('GENERATORE A CARBONE'))
    .body(`Stato: ${stato}§r\nCarburante: §e${mmss(g.f)}§r  (max ${mmss(MAX)})\n\nAlimenta §bmacchinari§r e §bLuci del laboratorio§r entro §e${RAGGIO} blocchi§r, e piu' lontano con i §bcavi elettrici§r.\n` +
          `Toccalo con §fcarbone§r (2 min) o un §fblocco di carbone§r (18 min); accovacciati per metterne una pila intera.`);
  const voci = [];
  voci.push([g.on ? 'Spegni il generatore' : 'Accendi il generatore', () => {
    g.on = !g.on; salvaGen(); aggiornaBlocco(b, g);
    U.suono(b.dimension, g.on ? 'beacon.activate' : 'beacon.deactivate', U.centro(b), 1, 0.8);
  }]);
  const tot = Object.keys(CARBURANTE).reduce((s, t) => s + U.conta(p, t) * CARBURANTE[t], 0);
  if (tot > 0) voci.push([`Metti tutto il carbone che hai (+${mmss(Math.min(tot, MAX - g.f))})`, () => {
    for (const t of Object.keys(CARBURANTE)) {
      while (g.f + CARBURANTE[t] <= MAX && U.conta(p, t) > 0) { U.togli(p, t, 1); g.f += CARBURANTE[t]; }
    }
    salvaGen(); aggiornaBlocco(b, g); U.suono(b.dimension, 'block.furnace.lit', U.centro(b), 1, 0.9);
  }]);
  for (const [t] of voci) f.button(t);
  f.button('Chiudi');
  f.show(p).then((r) => { if (!r.canceled && r.selection !== undefined) voci[r.selection]?.[1]?.(); }).catch(() => {});
}

function scarico(b, g) {
  const dir = U.prova(() => b.permutation.getState('minecraft:cardinal_direction'), 'south');
  const a = (ROT[dir] ?? 0) * Math.PI / 180, lx = -4.5 / 16, lz = 2 / 16;
  return { x: g.x + 0.5 + lx * Math.cos(a) + lz * Math.sin(a), y: g.y + 23.5 / 16, z: g.z + 0.5 - lx * Math.sin(a) + lz * Math.cos(a) };
}

// ogni secondo: consumo, fumo, ronzio; fine del carburante = blackout
let giro = 0;
system.runInterval(() => {
  giro++;
  const G = gen(); let cambiato = false;
  for (const [k, g] of Object.entries(G)) {
    const dim = U.prova(() => world.getDimension(g.d));
    const b = U.prova(() => dim.getBlock({ x: g.x, y: g.y, z: g.z }));
    if (!b) continue;                                                       // zona non caricata: non consuma
    if (b.typeId !== GENERATORE) { delete G[k]; cambiato = true; continue; }
    if (inFunzione(g)) {
      g.f = Math.max(0, g.f - 1); cambiato = true;
      const s = scarico(b, g);
      U.fx(dim, 'minecraft:basic_smoke_particle', s);
      if (giro % 2 === 0) U.fx(dim, 'minecraft:campfire_smoke_particle', s);
      if (giro % 4 === 0) U.suono(dim, 'beacon.ambient', U.centro(b), 0.45, 0.6);
      if (g.f === 0) {
        U.suono(dim, 'beacon.deactivate', U.centro(b), 1.2, 0.7);
        for (const p of U.giocatori()) if (p.dimension.id === g.d && U.dist(p.location, U.centro(b)) < 64) U.barra(p, '§c§lGeneratore senza carbone: BLACKOUT!');
      }
    }
    aggiornaBlocco(b, g);
  }
  if (cambiato && giro % 10 === 0) salvaGen();
  if (giro % 2 === 0) calcolaRete(2);
  if (giro % 10 === 0 && BAT) salvaBat();
}, 20);

// generatore piazzato da un giocatore: parte acceso, col serbatoio vuoto
world.afterEvents.playerPlaceBlock.subscribe(({ player, block }) => {
  if (block?.typeId === GENERATORE) registra(block, 0, true);
  if (block?.typeId === BATTERIA) {
    // la batteria grande puo' essere al massimo 3 x 3 di base e 4 di altezza
    const m = misura(gruppoBatteria(block.dimension, block.location));
    if (m.x > BASE_MAX || m.z > BASE_MAX || m.y > ALTEZZA_MAX) {
      U.prova(() => block.setType('minecraft:air'));
      if (!U.creativa(player)) U.prova(() => block.dimension.spawnItem(new ItemStack(BATTERIA, 1), U.centro(block)));
      U.barra(player, `§cLa batteria puo' essere al massimo ${BASE_MAX} x ${BASE_MAX} di base e ${ALTEZZA_MAX} blocchi di altezza.`);
      return;
    }
    registraBatteria(block, 0);
  }
});
// (tocco a mano vuota: l'evento del mondo "playerInteractWithBlock" non scatta, serve il componente del blocco,
//  come per l'altare del Bifrost)
// batteria tolta: si dimentica la sua carica (i bracci dei cavi li aggiorna collegamenti.js)
world.afterEvents.playerBreakBlock.subscribe(({ block, brokenBlockPermutation: p }) => {
  if (p?.type?.id === BATTERIA) { delete bat()[chiave(block.dimension.id, block.location)]; salvaBat(); }
});

// la luce controlla da sola, ogni 2 s, se ha corrente; i cambi sono un po' sfasati: a cascata, come nei film
system.beforeEvents.startup.subscribe((ev) => {
  ev.blockComponentRegistry.registerCustomComponent('dino:batteria', {
    onPlayerInteract: ({ player, block }) => {
      if (!player || !block) return;
      system.run(() => { try { pannelloBatteria(player, block); } catch (x) { console.warn(`[dino batteria] ${x}`); } });
    },
  });
  ev.blockComponentRegistry.registerCustomComponent('dino:luce', {
    onTick: (e) => {
      const b = e.block; if (!b) return;
      const spenta = !!U.prova(() => b.permutation.getState('dino:spenta'));
      const serve = !alimentata(e.dimension.id, b.location);
      if (spenta === serve) return;
      if (Math.random() < (serve ? 0.5 : 0.35)) return;                    // ritardo casuale: si accendono una dopo l'altra
      U.prova(() => b.setPermutation(b.permutation.withState('dino:spenta', serve)));
      if (Math.random() < 0.3) U.suono(e.dimension, serve ? 'random.click' : 'block.lantern.place', U.centro(b), 0.5, serve ? 0.6 : 1.6);
    },
  });
});
