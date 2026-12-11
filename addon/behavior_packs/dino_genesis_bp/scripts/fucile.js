// Dino Genesis - FUCILE A DARDI STORDENTI.
// Il dardo NON e' un'entita': e' un oggetto (come le frecce) che si consuma a ogni colpo. Lo sparo e' istantaneo:
// si cerca lungo lo sguardo il primo essere vivente prima di un blocco (fino a 96 blocchi) e lo si disegna con una scia.
// Il dardo non fa danno: il colpito cade in TORPORE per 2 minuti (fermo, senza forza; il T-Rex si sdraia e chiude gli occhi).
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { TREX } from './dino.js';

export const FUCILE = U.I('fucile_dardi'), DARDO = U.I('dardo_stordente'), PROIETTILE = U.I('proiettile_pesante');
export const DANNO_PROIETTILE = 20;
// MIRINO: accovacciato + tieni premuto = zoom con la croce; lasci = spari. Il segnale per la grafica del mirino (RP/ui/hud_screen.json)
// e' un titolo fatto solo di codici colore: sullo schermo non si legge niente, ma l'interfaccia lo riconosce e mostra la lente.
export const SEGNALE_MIRINO = '§d§i§n§o';
const ZOOM_FOV = 20;
const mira = new Map();          // id giocatore -> tick d'inizio
export const DURATA_TORPORE = 2400;        // tick = 2 minuti
const PORTATA = 96, RICARICA = 30;         // blocchi; tick tra un colpo e l'altro (1,5 s, come il cooldown dell'oggetto)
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
  mostraMirino(p);
  U.suono(p.dimension, 'item.spyglass.use', p.location, 0.8, 1);
}
export function chiudiMirino(p) {
  if (!mira.delete(p.id)) return;
  U.prova(() => p.runCommand('camera @s fov_clear 0.15 linear'));
  U.prova(() => p.onScreenDisplay.clearTitle());
  U.prova(() => p.onScreenDisplay.setTitle('§r', { fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0 }));   // toglie subito la lente
  U.suono(p.dimension, 'item.spyglass.stop_using', p.location, 0.8, 1);
}
function mostraMirino(p) {
  U.prova(() => p.onScreenDisplay.setTitle(SEGNALE_MIRINO, { fadeInDuration: 0, stayDuration: 10, fadeOutDuration: 0 }));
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
  const dim = p.dimension, o = p.getHeadLocation(), d = p.getViewDirection();
  // il primo bersaglio vivente lungo lo sguardo, ma solo se e' prima del primo blocco solido
  let distBlocco = PORTATA;
  const bh = U.prova(() => p.getBlockFromViewDirection({ maxDistance: PORTATA, includeLiquidBlocks: false, includePassableBlocks: false }));
  if (bh?.block) {
    const b = bh.block.location, f = bh.faceLocation ?? { x: 0.5, y: 0.5, z: 0.5 };
    distBlocco = Math.hypot(b.x + f.x - o.x, b.y + f.y - o.y, b.z + f.z - o.z);
  }
  const colpi = U.prova(() => p.getEntitiesFromViewDirection({ maxDistance: PORTATA }), []) ?? [];
  const hit = colpi.find((h) => h.entity?.isValid && h.entity.id !== p.id && !NON_BERSAGLI.has(h.entity.typeId) && h.distance <= distBlocco);
  const fine = hit ? hit.distance : distBlocco;
  const pesante = mun === PROIETTILE;
  // suono e contraccolpo (piu' forte col proiettile)
  if (pesante) {
    U.suono(dim, 'firework.blast', p.location, 1.5, 0.6);
    U.suono(dim, 'random.explode', p.location, 0.35, 1.9);
  } else {
    U.suono(dim, 'crossbow.shoot', p.location, 1.2, 1.5);
    U.suono(dim, 'random.bow', p.location, 0.6, 1.8);
  }
  U.prova(() => p.runCommand(`camerashake add @s ${pesante ? 0.5 : 0.25} 0.12 rotational`));
  system.runTimeout(() => U.suono(dim, 'random.door_close', p.location, 0.35, 1.9), 12);   // otturatore che ricarica
  // scia: il dardo vola a ~16 blocchi per tick
  for (let s = 1.2; s < fine; s += 1.1) {
    const q = { x: o.x + d.x * s, y: o.y + d.y * s - 0.08, z: o.z + d.z * s };
    system.runTimeout(() => U.fx(dim, 'dino:scia', q), Math.floor(s / 16));
  }
  if (hit) system.runTimeout(() => {
    if (!hit.entity.isValid) return;
    if (pesante) {
      U.prova(() => hit.entity.applyDamage(DANNO_PROIETTILE, { cause: 'entityAttack', damagingEntity: p }));
      U.fx(dim, 'minecraft:critical_hit_emitter', hit.entity.location);
      U.barra(p, `§cColpito: §f${nomeBersaglio(hit.entity)}§c (-${DANNO_PROIETTILE / 2} cuori)`);
    } else addormenta(hit.entity, p);
  }, Math.floor(fine / 16));
  else if (bh?.block) system.runTimeout(() => U.suono(dim, 'random.click', bh.block.location, 0.7, 2), Math.floor(fine / 16));
  return true;
}

// tocco normale = sparo; accovacciato e tenendo premuto = mirino; quando lasci, spari
world.afterEvents.itemUse.subscribe(({ source: p, itemStack }) => {
  if (p?.typeId !== 'minecraft:player' || itemStack?.typeId !== FUCILE) return;
  if (p.isSneaking) apriMirino(p); else spara(p);
});
world.afterEvents.itemStopUse.subscribe(({ source: p, itemStack }) => {
  if (p?.typeId !== 'minecraft:player' || !inMira(p)) return;
  const durata = system.currentTick - (mira.get(p.id) ?? 0);
  chiudiMirino(p);
  if (itemStack?.typeId === FUCILE && durata >= 4) spara(p);       // un tocco brevissimo non spara per sbaglio
});
// mirino aperto: rinfresca la lente; se cambi oggetto, si chiude
system.runInterval(() => {
  for (const id of [...mira.keys()]) {
    const p = U.giocatori().find((g) => g.id === id);
    if (!p) { mira.delete(id); continue; }
    const mano = U.prova(() => p.getComponent('minecraft:equippable').getEquipment('Mainhand'));
    if (mano?.typeId !== FUCILE) { chiudiMirino(p); continue; }
    mostraMirino(p);
  }
}, 5);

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

world.afterEvents.playerLeave.subscribe(({ playerId }) => { pronto.delete(playerId); mira.delete(playerId); });
