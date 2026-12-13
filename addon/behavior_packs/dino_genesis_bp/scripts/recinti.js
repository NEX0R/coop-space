// Dino Genesis - RECINZIONI
//  - i pali delle recinzioni si collegano da soli fra loro e ai blocchi pieni (vedi collegamenti.js)
//  - la recinzione elettrica ACCESA (stato dino:attiva, lo imposta la rete di energia.js) da' la scossa a chi la tocca
//    e respinge il T-Rex; SPENTA, il T-Rex la sfonda come un blocco qualsiasi
//  - il T-Rex SELVATICO, giovane o adulto, quando ha fame e c'e' qualcuno vicino sfonda tutti i blocchi davanti a se' TRANNE il titanio
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { TREX, crescita, padroneId, sazio } from './dino.js';
import { cupola } from './isola.js';
import { RECINTO_T, RECINTO_E, BLOCCO_T, aggiornaIntorno } from './collegamenti.js';


// blocchi che il T-Rex NON puo' sfondare
export const INDISTRUTTIBILI = new Set([BLOCCO_T, U.I('vetro_smaltato'), RECINTO_T, U.I('mangiatoia'), 'minecraft:bedrock', 'minecraft:barrier', 'minecraft:command_block',
  'minecraft:chain_command_block', 'minecraft:repeating_command_block', 'minecraft:structure_block', 'minecraft:jigsaw',
  'minecraft:end_portal_frame', 'minecraft:end_portal', 'minecraft:end_gateway', 'minecraft:portal', 'minecraft:reinforced_deepslate',
  'minecraft:light_block', 'minecraft:allow', 'minecraft:deny', 'minecraft:border_block']);
const VUOTI = (t) => !t || t === 'minecraft:air' || t.includes('water') || t.includes('lava') || t.startsWith('minecraft:light_block');
export const SOGLIA_SFONDA = 0.35;             // da questa crescita in su (giovane e adulto) il T-Rex sfonda i blocchi
const MAX_BLOCCHI = 8;                         // al massimo per T-Rex ogni mezzo secondo

const blocco = (dim, l) => U.prova(() => dim.getBlock(l));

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

/** il T-Rex selvatico e affamato ha qualcuno vicino? (anche in creativa: si arrabbia lo stesso; mai in spettatore) */
function inCaccia(e) {
  if (padroneId(e) || sazio(e)) return false;
  if (U.prova(() => e.getDynamicProperty('dino:cerca')) || U.prova(() => e.getProperty('dino:azione')) === 2) return false;   // sta andando a mangiare: non rompe niente
  if (e.hasTag('dino_torpore') || U.prova(() => e.getProperty('dino:seduto'), false)) return false;
  return U.giocatori().some((p) => p.dimension.id === e.dimension.id && U.dist(p.location, e.location) < 24 &&
    !['spectator', 'Spectator'].includes(String(U.prova(() => p.getGameMode(), ''))));
}

/** i blocchi che cedono alla terza botta (pietra, metalli...); gli altri (legno, terra, vetro, foglie...) alla seconda */
const DURI = /stone|deepslate|brick|concrete(?!_powder)|iron|gold|diamond|netherite|copper|obsidian|ore|quartz|basalt|granite|diorite|andesite|tuff|prismarine|terracotta|batteria|generatore|roccia/;

const mezzo = (q) => ({ x: q.x + 0.5, y: q.y + 0.5, z: q.z + 0.5 });
/** botta di sfondamento comandata da chi lo cavalca: 'colpi' ricorda le botte prese da ogni blocco. Ritorna true se ha colpito qualcosa */
export function botta(e, colpi) {
  const t = system.currentTick, presi = [];
  const n = sfonda(e, (q, tipo) => {
    const k = `${q.x}|${q.y}|${q.z}|${tipo}`, v = (colpi.get(k) ?? 0) + 1;
    presi.push(q); colpi.set(k, v);
    return v >= (DURI.test(tipo) ? 3 : 2);
  }, 30);
  if (!presi.length) return n > 0;
  U.prova(() => { if (e.getProperty('dino:azione') === 0) { e.setProperty('dino:azione', 4); system.runTimeout(() => U.prova(() => { if (e.getProperty('dino:azione') === 4) e.setProperty('dino:azione', 0); }), 8); } });
  const m = mezzo(presi[Math.floor(presi.length / 2)]);
  U.suono(e.dimension, 'dig.stone', m, 2, 0.5);
  for (const q of presi.filter((_, i) => i % 3 === t % 3).slice(0, 8)) U.fx(e.dimension, 'dino:fumo', mezzo(q));
  U.prova(() => e.dimension.runCommand(`camerashake add @a[x=${m.x},y=${m.y},z=${m.z},r=12] 0.12 0.2 positional`));
  return true;
}

/** sfonda i blocchi davanti al T-Rex (non il titanio); la recinzione elettrica accesa invece lo respinge.
 *  cede(q, tipo): se c'e', decide se il blocco si rompe adesso (sfondamento a botte) */
export function sfonda(e, cede, massimo = MAX_BLOCCHI) {
  const { larg, alt } = misure(e), dim = e.dimension, l = e.location;
  const v = U.prova(() => e.getViewDirection(), { x: 0, z: 1 });
  const h = Math.hypot(v.x, v.z) || 1, fx = v.x / h, fz = v.z / h;
  const avanti = larg / 2 + 0.8;
  const fatti = new Set(), rotti = []; let n = 0;
  const fine = () => { for (const q of rotti) aggiornaIntorno(dim, q); return n; };      // cavi e recinti rimasti si richiudono
  const passi = Math.max(1, Math.ceil(larg / 0.5));
  for (let i = 0; i <= passi; i++) {                                  // da un fianco all'altro, bordi compresi
    const s = -larg / 2 + (i * larg) / passi;
    const px = l.x + fx * avanti - fz * s, pz = l.z + fz * avanti + fx * s;
    for (let y = Math.floor(l.y); y <= Math.floor(l.y + alt - 0.5); y++) {
      const q = { x: Math.floor(px), y, z: Math.floor(pz) }, k = `${q.x}|${q.y}|${q.z}`;
      if (fatti.has(k)) continue; fatti.add(k);
      const b = blocco(dim, q); const t = b?.typeId;
      if (VUOTI(t) || INDISTRUTTIBILI.has(t)) continue;
      if (acceso(b)) { scossa(e, b); return fine(); }
      if (n >= massimo) return fine();
      if (cupola(dim, q, t)) continue;
      if (cede && !cede(q, t)) continue;
      U.prova(() => dim.runCommand(`setblock ${q.x} ${q.y} ${q.z} air destroy`));
      rotti.push(q);
      n++;
    }
  }
  if (n) U.suono(dim, 'random.explode', l, 0.5, 1.6);
  return fine();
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
