// Dino Genesis - FUCILE A DARDI STORDENTI.
// Il dardo NON e' un'entita': e' un oggetto (come le frecce) che si consuma a ogni colpo. Lo sparo e' istantaneo:
// si cerca lungo lo sguardo il primo essere vivente prima di un blocco (fino a 96 blocchi) e lo si disegna con una scia.
// Il dardo non fa danno: il colpito cade in TORPORE per 2 minuti (fermo, senza forza; il T-Rex si sdraia e chiude gli occhi).
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { TREX } from './dino.js';

export const FUCILE = U.I('fucile_dardi'), DARDO = U.I('dardo_stordente'), PROIETTILE = U.I('proiettile_pesante');
export const FUCILE_MIRA = U.I('fucile_mira');                 // lo stesso fucile con la mira bloccata (le animazioni e la lente guardano il nome dell'oggetto)
const eFucile = (id) => id === FUCILE || id === FUCILE_MIRA;
export const DANNO_PROIETTILE = 20;
// PULSANTI sullo schermo, sopra quello del salto (RP/ui/hud_screen.json, fatto da build/tasti.py): MIRA = lo premi una volta e resta mirato, anche in
//   piedi; lo ripremi e si chiude. SPARA = un colpo. Restano li' finche' hai il fucile in mano. Anche toccare lo schermo spara. Accovacciarsi NON mira piu'.
// La lente (croce, anello, buio intorno) e' nel modello del fucile: RP/attachables/fucile_dardi.json. Qui c'e' solo lo zoom.
const ZOOM_FOV = 20;
const mira = new Map();          // id giocatore -> tick d'inizio
export const DURATA_TORPORE = 2400;        // tick = 2 minuti
const PORTATA = 96, RICARICA = 40;         // blocchi; tick tra un colpo e l'altro (2 s: il tempo di muovere l'otturatore)
export const ATTESA = 'dino_fucile';      // categoria di minecraft:cooldown dell'oggetto: la leggono le animazioni (ricarica)
const FACCE = { Up: [0, 1, 0, 'xz'], Down: [0, -1, 0, 'xz'], North: [0, 0, -1, 'xy'], South: [0, 0, 1, 'xy'], West: [-1, 0, 0, 'yz'], East: [1, 0, 0, 'yz'] };
const TAG = 'dino_torpore';
const NON_BERSAGLI = new Set(['minecraft:item', 'minecraft:xp_orb', 'minecraft:arrow', 'minecraft:armor_stand', 'minecraft:painting',
  'minecraft:leash_knot', 'minecraft:lightning_bolt', 'minecraft:player', U.I('uovo'), U.I('embrione')]);
const pronto = new Map();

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

function nomeBersaglio(e) {
  if (e.nameTag) return e.nameTag;
  if (e.typeId === TREX) return 'T-Rex';
  return e.typeId.replace(/^.*:/, '').replace(/_/g, ' ');
}

/** quale munizione carica: quella nella mano sinistra; altrimenti i dardi; altrimenti i proiettili */
export function munizione(p) {
  const sx = U.prova(() => p.getComponent('minecraft:equippable').getEquipment('Offhand'));
  if (sx?.typeId === DARDO || sx?.typeId === PROIETTILE) return sx.typeId;
  if (U.conta(p, DARDO) > 0) return DARDO;
  if (U.conta(p, PROIETTILE) > 0) return PROIETTILE;
  return undefined;
}

function togliMunizione(p, id) {
  const eq = U.prova(() => p.getComponent('minecraft:equippable'));
  const sx = U.prova(() => eq.getEquipment('Offhand'));
  if (sx?.typeId === id) {
    if (sx.amount > 1) { sx.amount -= 1; U.prova(() => eq.setEquipment('Offhand', sx)); } else U.prova(() => eq.setEquipment('Offhand', undefined));
    return true;
  }
  return U.togli(p, id, 1);
}

// ---------------------------------------------------------------- mirino
export function inMira(p) { return mira.has(p.id); }
export function apriMirino(p) {
  if (mira.has(p.id)) return;
  mira.set(p.id, system.currentTick);
  U.prova(() => p.runCommand(`camera @s fov_set ${ZOOM_FOV} 0.15 linear`));
  U.suono(p.dimension, 'item.spyglass.use', p.location, 0.8, 1);
}
export function chiudiMirino(p) {
  if (!mira.delete(p.id)) return;
  U.prova(() => p.runCommand('camera @s fov_clear 0.15 linear'));
  U.suono(p.dimension, 'item.spyglass.stop_using', p.location, 0.8, 1);
}
// ---------------------------------------------------------------- pulsanti MIRA e SPARA
// Un tocco su un pulsante seleziona per un attimo una casella VUOTA della barra (Bedrock non offre altro modo di avvisare lo script).
const COD = '§h§u', SOLO = COD + '§p', pugno = new Map();                    // pugno: id giocatore -> { casella del fucile, caselle legate ai pulsanti }
/** due caselle vuote e possibilmente distanti (cosi' un tocco che arriva alla casella accanto si riconosce lo stesso); senza vuote, le ultime */
function caselle(p, slot) {
  const inv = U.inventario(p), da = U.inSella.has(p.id) ? 4 : 0, tutte = [8, 7, 6, 5, 4, 3, 2, 1, 0].filter((i) => i !== slot && i >= da);
  const vuote = tutte.filter((i) => !U.prova(() => inv.getItem(i), true)), m = vuote[0] ?? tutte[0];
  const s = [3, 2, 1].map((d) => vuote.find((i) => Math.abs(i - m) >= d)).find((i) => i !== undefined) ?? tutte.find((i) => i !== m);
  return [m, s];
}
/** quale pulsante corrisponde alla casella selezionata: quella giusta, o la vicina se e' vuota (sul touch il gioco puo' contare anche la casella "...") */
function premuto(p, f, i) {
  if (i === f.slot) return undefined;
  if (i === f.mira || i === f.spara) return i === f.mira ? 'mira' : 'spara';
  if (U.prova(() => U.inventario(p).getItem(i), true)) return undefined;
  const a = Math.abs(i - f.mira), b = Math.abs(i - f.spara);
  return Math.min(a, b) > 1 ? undefined : a < b ? 'mira' : 'spara';
}
/** codici per l'interfaccia: pulsanti, caselle, mira attiva, ricarica */
function codici(p, f) {
  const carica = (pronto.get(p.id) ?? 0) > system.currentTick || !munizione(p);
  return `${COD}§m§${f.mira}${COD}§s§${f.spara}${inMira(p) ? COD + '§a' : ''}${carica ? COD + '§c' : ''}§r`;
}
/** scambia il fucile della casella con la versione mirata o normale, tenendo il nome */
function blocca(p, slot, si) {
  const inv = U.inventario(p), it = U.prova(() => inv.getItem(slot));
  if (!eFucile(it?.typeId) || it.typeId === (si ? FUCILE_MIRA : FUCILE)) return;
  const n = U.oggetto(si ? FUCILE_MIRA : FUCILE); if (!n) return;
  if (it.nameTag) n.nameTag = it.nameTag;
  U.prova(() => inv.setItem(slot, n));
}
/** sparo: vero se il colpo e' partito */
export function spara(p) {
  const t = system.currentTick;
  if ((pronto.get(p.id) ?? 0) > t) return false;
  const mun = munizione(p);
  if (!mun || !togliMunizione(p, mun)) {
    U.barra(p, '§cNiente munizioni: servono §fDardi stordenti§c o §fProiettili pesanti§c.');
    U.suono(p.dimension, 'random.click', p.location, 0.8, 1.6);
    pronto.set(p.id, t + 10);
    return false;
  }
  pronto.set(p.id, t + RICARICA);
  U.prova(() => p.startItemCooldown(ATTESA, RICARICA));
  const dim = p.dimension, o = p.getHeadLocation(), d = p.getViewDirection();
  // il primo bersaglio vivente lungo lo sguardo, ma solo se e' prima del primo blocco solido
  let distBlocco = PORTATA, foro;
  const bh = U.prova(() => p.getBlockFromViewDirection({ maxDistance: PORTATA, includeLiquidBlocks: false, includePassableBlocks: false }));
  if (bh?.block) {
    const b = bh.block.location, f = bh.faceLocation ?? { x: 0.5, y: 0.5, z: 0.5 };
    distBlocco = Math.hypot(b.x + f.x - o.x, b.y + f.y - o.y, b.z + f.z - o.z);
    // punto colpito, 1 cm fuori dalla faccia (cosi' il segno non si confonde col blocco)
    const n = FACCE[bh.face];
    if (n) foro = { id: `dino:foro_${n[3]}`, dove: { x: b.x + f.x + n[0] * 0.015, y: b.y + f.y + n[1] * 0.015, z: b.z + f.z + n[2] * 0.015 } };
  }
  const colpi = (U.prova(() => p.getEntitiesFromViewDirection({ maxDistance: PORTATA }), []) ?? []).filter((h) => h.entity?.isValid && h.entity.id !== p.id && !NON_BERSAGLI.has(h.entity.typeId) && h.distance <= distBlocco).sort((a, b) => a.distance - b.distance);
  const pesante = mun === PROIETTILE;
  // il proiettile pesante attraversa tutti i mob in fila fino al primo blocco; il dardo si ferma sul primo
  const presi = pesante ? colpi : colpi.slice(0, 1);
  const fine = presi.length && !pesante ? presi[0].distance : distBlocco;
  // suono e contraccolpo (piu' forte col proiettile)
  if (pesante) {
    U.suono(dim, 'firework.blast', p.location, 1.5, 0.6);
    U.suono(dim, 'random.explode', p.location, 0.35, 1.9);
  } else {
    U.suono(dim, 'crossbow.shoot', p.location, 1.2, 1.5);
    U.suono(dim, 'random.bow', p.location, 0.6, 1.8);
  }
  U.prova(() => p.runCommand(`camerashake add @s ${pesante ? 0.5 : 0.25} 0.12 rotational`));
  // ricarica, a tempo con l'animazione: leva su, indietro, avanti, leva giu'
  for (const [k, s, vol, tono] of [[9, 'random.click', 0.5, 0.9], [13, 'random.door_open', 0.3, 2], [24, 'random.door_close', 0.4, 1.9], [30, 'random.click', 0.6, 0.7]])
    system.runTimeout(() => U.prova(() => U.suono(dim, s, p.location, vol, tono)), k);
  // scia: il dardo vola a ~16 blocchi per tick
  for (let s = 1.2; s < fine; s += 1.1) {
    const q = { x: o.x + d.x * s, y: o.y + d.y * s - 0.08, z: o.z + d.z * s };
    system.runTimeout(() => U.fx(dim, 'dino:scia', q), Math.floor(s / 16));
  }
  for (const h of presi) system.runTimeout(() => {
    if (!h.entity.isValid) return;
    if (!pesante) { addormenta(h.entity, p); return; }
    const nome = nomeBersaglio(h.entity), dove = h.entity.location;
    U.prova(() => h.entity.applyDamage(DANNO_PROIETTILE, { cause: 'entityAttack', damagingEntity: p }));
    U.fx(dim, 'minecraft:critical_hit_emitter', dove);
    if (h === presi.at(-1)) U.barra(p, presi.length > 1 ? `§cColpiti §f${presi.length}§c in fila (-${DANNO_PROIETTILE / 2} cuori ciascuno)` : `§cColpito: §f${nome}§c (-${DANNO_PROIETTILE / 2} cuori)`);
  }, Math.floor(h.distance / 16));
  if ((pesante || !presi.length) && bh?.block) {
    const posto = { ...bh.block.location };
    system.runTimeout(() => {
      U.suono(dim, 'random.click', posto, 0.7, 2);
      if (foro) U.fx(dim, foro.id, foro.dove);                       // segno nero: 5 secondi, poi sparisce da solo
    }, Math.floor(fine / 16));
  }
  return true;
}

// tocco = sparo, in piedi o dal mirino
world.afterEvents.itemUse.subscribe(({ source: p, itemStack }) => {
  if (p?.typeId !== 'minecraft:player' || !eFucile(itemStack?.typeId)) return;
  spara(p);
});
// mira accesa col pulsante = mirino aperto; ripremendo, o se cambi oggetto, si chiude
system.runInterval(() => {
  const g = U.giocatori();
  for (const id of [...mira.keys()]) if (!g.some((p) => p.id === id)) mira.delete(id);
  for (const p of g) {
    const t = system.currentTick, scelto = p.selectedSlotIndex, f = pugno.get(p.id);
    if (f && U.inSella.has(p.id) && scelto < 4 && f.slot > 3) continue;             // e' un'abilita' del T-Rex: la selezione torna subito
    // pulsante premuto: la selezione e' passata alla sua casella -> torna al fucile ed esegue
    const tasto = f && premuto(p, f, scelto);
    if (tasto) {
      const id = U.prova(() => U.inventario(p).getItem(f.slot))?.typeId;
      if (eFucile(id)) {
        if (tasto === 'mira') blocca(p, f.slot, id === FUCILE);
        U.prova(() => { p.selectedSlotIndex = f.slot; });
        if (tasto === 'spara') spara(p);
        continue;                                             // al prossimo giro il fucile e' di nuovo in mano: la lente non si chiude
      }
    }
    const inMano = U.prova(() => p.getComponent('minecraft:equippable').getEquipment('Mainhand'))?.typeId;
    if (t % 10 === 0) for (let i = 0; i < 36; i++) if (i !== scelto) blocca(p, i, false);         // un fucile mirato spostato altrove torna normale
    const pronta = inMano === FUCILE_MIRA;
    if (!pronta) chiudiMirino(p); else if (!inMira(p)) apriMirino(p);
    if (eFucile(inMano)) {
      const [m, s] = caselle(p, scelto), n = { slot: scelto, mira: m, spara: s }, c = codici(p, n), u = U.scritta.get(p.id);
      pugno.set(p.id, n);
      const nuovo = U.tasti.get(p.id) !== c; U.tasti.set(p.id, c);
      // si riscrive solo se cambia qualcosa, o ogni 2,5 s (riscrivere di continuo farebbe perdere dei tocchi); i messaggi recenti restano leggibili
      if (!U.inSella.has(p.id) && (nuovo || t - (u?.t ?? -99) >= 50)) {
        const messaggio = u && u.testo !== SOLO && t - (u.da ?? u.t) < 40;
        U.barra(p, messaggio ? u.testo : SOLO);
        if (messaggio) U.scritta.get(p.id).da = u.da ?? u.t;
      }
    } else if (f) { pugno.delete(p.id); blocca(p, f.slot, false); U.tasti.delete(p.id); if (!U.inSella.has(p.id)) U.barra(p, SOLO); }
  }
}, 1);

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

world.afterEvents.playerLeave.subscribe(({ playerId }) => { pronto.delete(playerId); mira.delete(playerId); U.tasti.delete(playerId); U.scritta.delete(playerId); U.inSella.delete(playerId); pugno.delete(playerId); });
