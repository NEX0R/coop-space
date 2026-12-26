// Dino Genesis - SIRINGA: prende il DNA da ogni creatura di Minecraft, tranne i non morti (unica eccezione: il phantom).
// Lo sniffer (di riserva rana e tartaruga) da' il DNA che riempie i buchi del genoma; ogni altra specie ha la sua fialetta, per le fusioni future.
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { TREX, DONATORI } from './dino.js';
import { CREATURE } from './creature_dati.js';

export const CAMPIONE = U.I('dna_creatura');
const SIRINGA = U.I('siringa');
// non morti: la famiglia "undead" del gioco, piu' l'elenco per sicurezza
const NON_MORTI = new Set(['zombie', 'zombie_villager', 'zombie_villager_v2', 'husk', 'drowned', 'zombie_pigman', 'zoglin', 'zombie_horse', 'skeleton_horse',
  'skeleton', 'stray', 'bogged', 'parched', 'wither_skeleton', 'wither', 'zombie_nautilus', 'camel_husk'].map((n) => `minecraft:${n}`));
// cose che hanno "vita" ma non sono creature
const COSE = new Set(['minecraft:armor_stand', U.I('uovo'), U.I('embrione')]);
const famiglia = (e, f) => U.prova(() => e.getComponent('minecraft:type_family').hasTypeFamily(f), false) ?? false;

/** creature di altre mod: il nome si ricava dall'identificatore */
const ignoto = (t) => t.split(':').pop().replace(/_/g, ' ');

/** 'si' = ha DNA da dare, 'morto' = non morto, '' = non e' una creatura */
export function haDna(e) {
  const t = e?.typeId; if (!t || COSE.has(t) || t === TREX) return '';
  if (CREATURE[t]) return 'si';                    // compreso il phantom: eccezione voluta, servira' per i volatili preistorici
  if (NON_MORTI.has(t) || famiglia(e, 'undead')) return 'morto';
  if (famiglia(e, 'inanimate') || !U.prova(() => e.getComponent('minecraft:health'))) return '';
  return 'si';
}
/** la fialetta di quella creatura: ogni specie ha la sua (tabella in build/creature.py) */
export function campione(tipo) {
  const c = CREATURE[tipo];
  if (c) return U.oggetto(c.ogg);
  const it = U.oggetto(CAMPIONE);
  U.prova(() => { it.nameTag = `§rDNA di ${ignoto(tipo)}`; });
  U.prova(() => it.setLore([`§8${tipo}`]));
  return it;
}

const prelievi = new Map(), ultimo = new Map();
export function prelevaCreatura(p, e) {
  if (!e?.isValid || U.inMano(p)?.typeId !== SIRINGA) return;
  if (system.currentTick - (ultimo.get(p.id) ?? -99) < 8) return;                // lo stesso tocco puo' arrivare da due eventi
  const h = haDna(e); if (!h) return;
  ultimo.set(p.id, system.currentTick);
  if (h === 'morto') { U.barra(p, '§cE\' un non morto: il suo DNA e\' distrutto, non si puo\' prelevare.'); return; }
  const t = U.ora();
  if (t - (prelievi.get(e.id) ?? 0) < 60000) { U.barra(p, '§eQuesta creatura ha gia\' dato il suo DNA: riprova tra un minuto.'); return; }
  prelievi.set(e.id, t);
  const don = DONATORI[e.typeId];
  U.consumaInMano(p);
  U.dai(p, campione(e.typeId));
  U.suono(p.dimension, 'random.pop', e.location, 0.8, 1.6);
  U.fx(p.dimension, 'minecraft:villager_happy', { x: e.location.x, y: e.location.y + 0.6, z: e.location.z });
  U.barra(p, `§aHai preso la fialetta §2${CREATURE[e.typeId]?.dna ?? `DNA di ${ignoto(e.typeId)}`}§a${don ? ': serve a completare il DNA mancante.' : '.'}`);
}

// Tre strade, perche' sul telefono toccare un animale di solito vale come colpo:
// 1) tocco "interagisci"  2) colpo con la siringa in mano  3) uso della siringa guardando la creatura (entro 5 blocchi)
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  const { player: p, target: e, itemStack: it } = ev;
  if (it?.typeId !== SIRINGA || !haDna(e)) return;
  ev.cancel = true; system.run(() => prelevaCreatura(p, e));
});
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: p, hitEntity: e }) => { if (p?.typeId === 'minecraft:player') prelevaCreatura(p, e); });
world.afterEvents.itemUse.subscribe(({ source: p, itemStack: it }) => {
  if (it?.typeId !== SIRINGA) return;
  const e = U.prova(() => p.getEntitiesFromViewDirection({ maxDistance: 5 }), [])?.find((h) => h.entity?.id !== p.id)?.entity;
  if (e) prelevaCreatura(p, e);
});
