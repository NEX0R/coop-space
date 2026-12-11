// Dino Genesis - RECINZIONI
//  - i pali delle recinzioni (titanio ed elettrica) si collegano da soli fra loro e ai blocchi di titanio
//  - la recinzione elettrica ACCESA (stato dino:attiva, lo imposta la rete di energia.js) da' la scossa a chi la tocca
//    e respinge il T-Rex; SPENTA, il T-Rex la sfonda come un blocco qualsiasi
//  - il T-Rex adulto SELVATICO, quando c'e' qualcuno vicino, sfonda tutti i blocchi davanti a se' TRANNE il titanio
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { TREX, crescita, padroneId } from './dino.js';

export const RECINTO_T = U.I('recinto_titanio'), RECINTO_E = U.I('recinto_elettrico'), BLOCCO_T = U.I('blocco_titanio');
const RECINTI = [RECINTO_T, RECINTO_E];
const LATI = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
// blocchi che il T-Rex NON puo' sfondare
export const INDISTRUTTIBILI = new Set([BLOCCO_T, RECINTO_T, 'minecraft:bedrock', 'minecraft:barrier', 'minecraft:command_block',
  'minecraft:chain_command_block', 'minecraft:repeating_command_block', 'minecraft:structure_block', 'minecraft:jigsaw',
  'minecraft:end_portal_frame', 'minecraft:end_portal', 'minecraft:end_gateway', 'minecraft:portal', 'minecraft:reinforced_deepslate',
  'minecraft:light_block', 'minecraft:allow', 'minecraft:deny', 'minecraft:border_block']);
const VUOTI = (t) => !t || t === 'minecraft:air' || t.includes('water') || t.includes('lava') || t === 'minecraft:light_block';
export const SOGLIA_SFONDA = 0.7;              // da questa crescita in su il T-Rex sfonda i blocchi
const MAX_BLOCCHI = 8;                         // al massimo per T-Rex ogni mezzo secondo

const blocco = (dim, l) => U.prova(() => dim.getBlock(l));
const collega = (t) => RECINTI.includes(t) || t === BLOCCO_T;

/** imposta i lati del palo verso i vicini collegabili */
export function aggiornaRecinto(b) {
  if (!RECINTI.includes(b?.typeId)) return;
  let perm = b.permutation, cambia = false;
  for (const [k, [dx, dz]] of Object.entries(LATI)) {
    const si = collega(blocco(b.dimension, { x: b.location.x + dx, y: b.location.y, z: b.location.z + dz })?.typeId);
    if (U.prova(() => perm.getState(`dino:c_${k}`)) !== si) { perm = perm.withState(`dino:c_${k}`, si); cambia = true; }
  }
  if (cambia) U.prova(() => b.setPermutation(perm));
}
function aggiornaAttorno(dim, l) {
  for (const [dx, dz] of Object.values(LATI)) aggiornaRecinto(blocco(dim, { x: l.x + dx, y: l.y, z: l.z + dz }));
}

world.afterEvents.playerPlaceBlock.subscribe(({ block }) => {
  if (collega(block?.typeId)) { aggiornaRecinto(block); aggiornaAttorno(block.dimension, block.location); }
});
world.afterEvents.playerBreakBlock.subscribe(({ block, brokenBlockPermutation: p }) => {
  if (collega(p?.type?.id)) aggiornaAttorno(block.dimension, block.location);
});

const acceso = (b) => b?.typeId === RECINTO_E && !!U.prova(() => b.permutation.getState('dino:attiva'));

/** celle occupate (piu' un margine) dal corpo di un'entita' */
function celle(e, larg, alt, margine) {
  const l = e.location, r = larg / 2 + margine, out = [];
  for (let x = Math.floor(l.x - r); x <= Math.floor(l.x + r); x++)
    for (let z = Math.floor(l.z - r); z <= Math.floor(l.z + r); z++)
      for (let y = Math.floor(l.y); y <= Math.floor(l.y + alt - 0.01); y++) out.push({ x, y, z });
  return out;
}
const misure = (e) => {
  if (e.typeId === TREX) { const c = crescita(e); return { larg: 0.5 + 2.7 * c, alt: 0.6 + 3.3 * c, c }; }
  return { larg: 0.6, alt: 1.8, c: 0 };
};

const ultimaScossa = new Map();
/** scossa: danno e spinta lontano dal recinto */
export function scossa(e, b) {
  const t = system.currentTick;
  if ((ultimaScossa.get(e.id) ?? -99) > t - 20) return false;          // al massimo una al secondo
  ultimaScossa.set(e.id, t);
  const dim = e.dimension, c = U.centro(b), l = e.location;
  const dx = l.x - c.x, dz = l.z - c.z, d = Math.hypot(dx, dz) || 1;
  const trex = e.typeId === TREX;
  U.prova(() => e.applyDamage(trex ? 4 + 6 * crescita(e) : 3, { cause: 'lightning' }));
  U.prova(() => e.applyKnockback({ x: (dx / d) * (trex ? 2.2 : 1.1), z: (dz / d) * (trex ? 2.2 : 1.1) }, trex ? 0.35 : 0.3));
  U.suono(dim, 'mob.guardian.attack_loop', c, 0.5, 2);
  U.suono(dim, 'random.fizz', c, 1, 1.4);
  for (let i = 0; i < 4; i++) U.fx(dim, 'minecraft:blue_flame_particle', { x: c.x + (Math.random() - 0.5), y: c.y + 0.3 + Math.random() * 0.8, z: c.z + (Math.random() - 0.5) });
  if (trex) U.suono(dim, 'dino.trex.ruggito', l, 2, 1.25);
  else U.barra(e, '§b§lZAP!§r §bRecinzione elettrica: stai lontano!');
  return true;
}

/** il T-Rex adulto selvatico ha una preda vicina? */
function inCaccia(e) {
  if (padroneId(e)) return false;
  if (e.hasTag('dino_torpore') || U.prova(() => e.getProperty('dino:seduto'), false)) return false;
  return U.giocatori().some((p) => p.dimension.id === e.dimension.id && U.dist(p.location, e.location) < 24 &&
    !['creative', 'spectator', 'Creative', 'Spectator'].includes(String(U.prova(() => p.getGameMode(), ''))));
}

/** sfonda i blocchi davanti al T-Rex (non il titanio); la recinzione elettrica accesa invece lo respinge */
export function sfonda(e) {
  const { larg, alt } = misure(e), dim = e.dimension, l = e.location;
  const v = U.prova(() => e.getViewDirection(), { x: 0, z: 1 });
  const h = Math.hypot(v.x, v.z) || 1, fx = v.x / h, fz = v.z / h;
  const avanti = larg / 2 + 0.8;
  const fatti = new Set(); let n = 0;
  const passi = Math.max(1, Math.ceil(larg / 0.5));
  for (let i = 0; i <= passi; i++) {                                  // da un fianco all'altro, bordi compresi
    const s = -larg / 2 + (i * larg) / passi;
    const px = l.x + fx * avanti - fz * s, pz = l.z + fz * avanti + fx * s;
    for (let y = Math.floor(l.y); y <= Math.floor(l.y + alt - 0.5); y++) {
      const q = { x: Math.floor(px), y, z: Math.floor(pz) }, k = `${q.x}|${q.y}|${q.z}`;
      if (fatti.has(k)) continue; fatti.add(k);
      const b = blocco(dim, q); const t = b?.typeId;
      if (VUOTI(t) || INDISTRUTTIBILI.has(t)) continue;
      if (acceso(b)) { scossa(e, b); return n; }
      if (n >= MAX_BLOCCHI) return n;
      U.prova(() => dim.runCommand(`setblock ${q.x} ${q.y} ${q.z} air destroy`));
      n++;
    }
  }
  if (n) U.suono(dim, 'random.explode', l, 0.5, 1.6);
  return n;
}

// ogni mezzo secondo: scosse e T-Rex che sfondano
system.runInterval(() => {
  const griefing = U.prova(() => world.gameRules.mobGriefing, true) !== false;
  for (const dim of U.dimensioni()) {
    const chi = [...U.prova(() => dim.getEntities({ type: TREX }), []), ...U.giocatori().filter((p) => p.dimension.id === dim.id)];
    for (const e of chi) {
      if (!e?.isValid) continue;
      const { larg, alt, c } = misure(e);
      // tocca una recinzione elettrica accesa?
      for (const q of celle(e, larg, alt, 0.35)) {
        const b = blocco(dim, q);
        if (acceso(b)) { scossa(e, b); break; }
      }
      if (e.typeId === TREX && griefing && c >= SOGLIA_SFONDA && inCaccia(e)) sfonda(e);
    }
  }
}, 10);
