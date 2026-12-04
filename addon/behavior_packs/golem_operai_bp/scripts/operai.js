// Golem Operai — i mestieri: boscaiolo (ascia), minatore (piccone), spalatore (pala), contadino (zappa), guardia (spada).
// Il golem si muove a piccoli passi comandati dallo script (come i golem della Forgia Eterna).
import { world, system, EntityDamageCause } from '@minecraft/server';
import * as U from './util.js';

export const ID_OPERAIO = 'operai:operaio';
export const ID_EMBLEMA = 'operai:emblema';
const P = 'op:';                                  // prefisso delle proprietà salvate

// ---------------------------------------------------------------- tipi di blocchi
export const TRONCO = /^minecraft:(stripped_)?(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|pale_oak|crimson|warped)_(log|wood|stem|hyphae)$/;
export const DA_PALA = /^minecraft:(dirt|coarse_dirt|dirt_with_roots|rooted_dirt|grass_block|grass|podzol|mycelium|dirt_path|grass_path|farmland|sand|red_sand|gravel|clay|mud|muddy_mangrove_roots|soul_sand|soul_soil|snow|snow_layer|powder_snow|suspicious_sand|suspicious_gravel|\w+_concrete_powder|concrete_powder)$/;
export const ROCCIA = /stone|deepslate|_ore$|granite|diorite|andesite|tuff|calcite|cobble|netherrack|basalt|blackstone|terracotta|obsidian|dripstone|bedrock/;
export const PROTETTO = /bedrock|chest|barrel|shulker|spawner|hopper|furnace|smoker|dispenser|dropper|crafter|portal|command_block|structure_block|jigsaw|barrier|reinforced_deepslate|vault|bed$|lectern|brewing_stand|beacon|conduit|decorated_pot|bee_nest|beehive|copper_golem_statue|light_block|structure_void/;
const MINERALI = /_ore$|amethyst_cluster|gilded_blackstone/;
const ZAPPABILE = /^minecraft:(grass_block|grass|dirt|coarse_dirt)$/;
const ERBA_SOPRA = /^minecraft:(short_grass|tall_grass|fern|large_fern|snow_layer|tallgrass)$/;
export const SEMI = {
  'minecraft:wheat_seeds': 'minecraft:wheat', 'minecraft:beetroot_seeds': 'minecraft:beetroot',
  'minecraft:carrot': 'minecraft:carrots', 'minecraft:potato': 'minecraft:potatoes',
  'minecraft:melon_seeds': 'minecraft:melon_stem', 'minecraft:pumpkin_seeds': 'minecraft:pumpkin_stem',
  'minecraft:torchflower_seeds': 'minecraft:torchflower_crop', 'minecraft:pitcher_pod': 'minecraft:pitcher_crop',
};
const SUONO = (id) => (TRONCO.test(id) ? 'dig.wood' : /sand/.test(id) ? 'dig.sand' : /gravel/.test(id) ? 'dig.gravel'
  : DA_PALA.test(id) ? 'dig.grass' : 'dig.stone');

// ---------------------------------------------------------------- stato in memoria (si ricrea dopo il riavvio)
const RT = new Map();
export function rt(e) {
  let r = RT.get(e.id);
  if (!r) {
    r = { attesa: 0, bloccato: 0, bers: null, lista: null, scan: null, saltati: new Set(), pendenti: [], azioneFine: 0, msg: {}, prossimoScan: 0, controllo: 0 };
    RT.set(e.id, r);
    // dopo un riavvio del mondo (o un cambio di mestiere) la gravità torna accesa e l'animazione si azzera
    try { e.triggerEvent('operai:scendi'); } catch {}
    U.setProp(e, 'operai:azione', 0);
  }
  return r;
}
export function dimentica(e) { RT.delete(e.id); }
const PRESENZA = new Map();   // chunk -> { pala: tick, piccone: tick }  (collaborazione)
const CASSE_CHUNK = new Map(); // chunk -> Map("x,z" -> y della cassa): colonne da non scavare

// ---------------------------------------------------------------- accesso ai dati del golem
export const mestiere = (e) => U.eGet(e, P + 'm', 'piccone');
export const stato = (e) => U.eGet(e, P + 'stato', 'lavoro');
export const setStato = (e, s) => U.eSet(e, P + 'stato', s);
export const casa = (e) => U.eGetJ(e, P + 'casa', null);
export const attrezzo = (e) => { const c = U.inv(e); try { return c?.getItem(U.POSTO_ATTREZZO); } catch { return undefined; } };
export const nomeGolem = (e) => U.NOMI[mestiere(e)] || 'Golem operaio';
const chunkDi = (c) => ({ x0: Math.floor(c.x / 16) * 16, z0: Math.floor(c.z / 16) * 16 });
const chiaveChunk = (dim, c) => { const k = chunkDi(c); return `${dim.id}|${k.x0}|${k.z0}`; };

/** messaggio al padrone (solo se è vicino), al massimo uno ogni 60 s per tipo */
export function avvisa(e, tipo, testo, ogni = 1200) {
  const r = rt(e), t = U.tick();
  if (r.msg[tipo] && t - r.msg[tipo] < ogni) return;
  r.msg[tipo] = t;
  const id = U.eGet(e, P + 'owner', '');
  for (const p of world.getPlayers()) {
    if (p.id !== id && id) continue;
    try { if (p.dimension.id !== e.dimension.id || U.dist(p.location, e.location) > 64) continue; } catch { continue; }
    U.tell(p, `§6[${nomeGolem(e)}]§r ${testo}`);
  }
}
export function azione(e, n, durata) {
  U.setProp(e, 'operai:azione', n);
  rt(e).azioneFine = U.tick() + durata;
}
/** mostra l'attrezzo in mano (prima prova a copiarlo con gli incantesimi, poi col comando) */
export function inMano(e, stack) {
  try { const eq = e.getComponent('minecraft:equippable'); if (eq) { eq.setEquipment('Mainhand', stack ? stack.clone() : undefined); return; } } catch {}
  try { e.runCommand(`replaceitem entity @s slot.weapon.mainhand 0 ${stack ? stack.typeId : 'air'}`); } catch {}
}

// ---------------------------------------------------------------- cassa e disegno sul coperchio
export function cassaValida(dim, c) {
  const b = U.blk(dim, c);
  if (!b) return undefined;                       // chunk non caricato: non si sa
  try { return U.CASSA_RAME.test(b.typeId); } catch { return undefined; }
}
export function emblemiIn(dim, c) {
  try { return dim.getEntities({ type: ID_EMBLEMA, location: U.v3(c.x + 0.5, c.y + 0.05, c.z + 0.5), maxDistance: 0.7 }); } catch { return []; }
}
/** cassa di rame libera (senza disegno) più vicina entro r blocchi */
export function trovaCassa(dim, loc, r = 16) {
  const o = U.floorV(loc);
  let migliore, dmin = 1e9;
  for (let dy = -6; dy <= 6; dy++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    const d = dx * dx + dz * dz + dy * dy * 2;
    if (d >= dmin) continue;
    const b = U.blk(dim, U.v3(o.x + dx, o.y + dy, o.z + dz));
    let id; try { id = b?.typeId; } catch {}
    if (!id || !U.CASSA_RAME.test(id)) continue;
    const c = U.v3(o.x + dx, o.y + dy, o.z + dz);
    if (emblemiIn(dim, c).length) continue;       // già di un altro operaio
    migliore = c; dmin = d;
  }
  return migliore;
}
export function mettiEmblema(e, c) {
  const dim = e.dimension;
  for (const vecchio of emblemiIn(dim, c)) try { vecchio.remove(); } catch {}
  try {
    const em = dim.spawnEntity(ID_EMBLEMA, U.v3(c.x + 0.5, c.y + 0.05, c.z + 0.5));
    em.setProperty('operai:attrezzo', Math.max(0, U.MESTIERI.indexOf(mestiere(e))));
    U.eSet(em, P + 'operaio', e.id);
    U.eSet(e, P + 'emb', em.id);
  } catch {}
}
export function togliEmblema(e) {
  const id = U.eGet(e, P + 'emb', '');
  let em; try { em = id ? world.getEntity(id) : undefined; } catch {}
  if (U.ok(em)) { try { em.remove(); } catch {} }
  else if (id) {                                   // non caricato: lo tolgo appena torna caricato
    const lista = U.eGetJ(world, P + 'da_togliere', []); lista.push(id); U.eSetJ(world, P + 'da_togliere', lista.slice(-50));
  }
  const c = casa(e);
  if (c) for (const x of emblemiIn(e.dimension, c)) if (U.eGet(x, P + 'operaio', '') === e.id) try { x.remove(); } catch {}
  U.eSet(e, P + 'emb', '');
}
export function prendiCasa(e, c) {
  U.eSetJ(e, P + 'casa', c);
  if (c) mettiEmblema(e, c);
}
function postoCasa(c) { return U.v3(c.x + 0.5, c.y, c.z + 0.5); }

// ---------------------------------------------------------------- movimento a passi
/** mentre si arrampica la gravità è spenta (evento dell'entità), poi si riaccende */
function sali(e, r) {
  r.salitoOra = true;
  if (!r.sale) { try { e.triggerEvent('operai:sali'); } catch {} r.sale = true; }
}
function gravita(e, r) {
  if (r.sale && !r.salitoOra) { try { e.triggerEvent('operai:scendi'); } catch {} r.sale = false; }
  r.salitoOra = false;
}
/** fa un passo verso dest. Restituisce true se è arrivato. o: vel, arrivo, tolY, scala (si arrampica sulle pareti) */
export function vai(e, r, dest, o = {}) {
  const vel = o.vel ?? 0.18, arr = o.arrivo ?? 1.4;
  const pos = e.location, dim = e.dimension;
  const dx = dest.x - pos.x, dz = dest.z - pos.z, d = Math.hypot(dx, dz), dyD = dest.y - pos.y;
  if (d <= arr && (o.soloOrizz || Math.abs(dyD) <= (o.tolY ?? 1.6))) return true;
  const fy = Math.floor(pos.y + 0.01);
  const sopraMe = U.blk(dim, U.v3(pos.x, fy + 1, pos.z));
  if (d <= arr && o.scala && dyD > 1 && U.passabile(sopraMe)) {            // sale in verticale (parete del buco, colonna della cassa)
    sali(e, r);
    try { e.teleport(U.v3(pos.x, pos.y + 0.25, pos.z), { facingLocation: U.v3(dest.x, pos.y + 0.5, dest.z) }); } catch {}
    r.mosso = true; return false;
  }
  if (d > 0.05) {
    const base = Math.atan2(dz, dx);
    for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
      const a = base + off, step = Math.min(vel, d);
      const nx = pos.x + Math.cos(a) * step, nz = pos.z + Math.sin(a) * step;
      const at = (dy) => U.blk(dim, U.v3(nx, fy + dy, nz));
      let ny;
      if (U.passabile(at(0))) {
        ny = fy;
        if (!U.solido(at(-1))) {                     // scende: cerca il terreno fino a 4 blocchi sotto
          ny = pos.y - 0.6;
          for (let k = 2; k <= 4; k++) if (U.solido(at(-k))) { ny = fy - k + 1; break; }
        }
      } else if (U.solido(at(0)) && U.passabile(at(1)) && U.passabile(sopraMe)) ny = fy + 1;  // gradino
      if (ny === undefined) continue;
      try { e.teleport(U.v3(nx, ny, nz), { facingLocation: U.v3(dest.x, ny + 0.5, dest.z) }); } catch {}
      r.bloccato = 0; r.mosso = true;
      return false;
    }
  }
  if (o.scala && dyD > -1 && U.passabile(sopraMe)) {                         // muro davanti: si arrampica
    sali(e, r);
    try { e.teleport(U.v3(pos.x, pos.y + 0.25, pos.z), { facingLocation: U.v3(dest.x, pos.y + 0.5, dest.z) }); } catch {}
    r.mosso = true; return false;
  }
  if (++r.bloccato > 80) {                                                  // bloccato ~4 s: balzo fino alla meta
    U.fx(dim, 'minecraft:large_explosion', pos);
    const meta = o.salto ?? dest;
    try { e.teleport(meta); } catch {}
    U.suono(dim, 'mob.shulker.teleport', meta, 0.6, 1.4);
    r.bloccato = 0;
  }
  return false;
}

// ---------------------------------------------------------------- rompere un blocco e raccogliere
function raccogli(dim, c, raggio = 1.3) {
  const presi = [];
  let items = [];
  try { items = dim.getEntities({ type: 'minecraft:item', location: c, maxDistance: raggio }); } catch {}
  for (const it of items) {
    try { const s = it.getComponent('minecraft:item')?.itemStack; if (s) presi.push(s); it.remove(); } catch {}
  }
  return presi;
}
/** rompe il blocco come lo romperebbe un giocatore con quell'attrezzo; mette i drop nell'inventario del golem */
export function rompi(e, r, pos, stack, opz = {}) {
  const dim = e.dimension, b = U.blk(dim, pos);
  if (!b) return false;
  const id = b.typeId, c = U.centro(pos);
  const cont = U.inv(e);
  let drop = [];
  const velluto = U.incanto(stack, 'silk_touch') > 0;
  if (velluto && !/leaves|grass$|short_grass|fern/.test(id)) {
    const s = U.nuovoOggetto(id.replace('lit_redstone_ore', 'redstone_ore').replace('lit_deepslate_redstone_ore', 'deepslate_redstone_ore'));
    if (s) drop = [s];
  }
  let distrutto = false;
  if (!drop.length) {
    const gia = raccogli(dim, c);                                      // oggetti già lì: li prende anche quelli
    const res = U.cmd(dim, `loot spawn ${c.x} ${c.y} ${c.z} mine ${pos.x} ${pos.y} ${pos.z} ${stack?.typeId || 'air'}`);
    if (res && res.successCount > 0) drop = raccogli(dim, c);
    else { U.cmd(dim, `setblock ${pos.x} ${pos.y} ${pos.z} air destroy`); distrutto = true; drop = raccogli(dim, c); }
    drop = gia.concat(drop);
    // Fortuna: moltiplica i minerali come nel gioco
    const f = U.incanto(stack, 'fortune');
    if (f > 0 && MINERALI.test(id)) {
      const bonus = Math.max(0, Math.floor(Math.random() * (f + 2)) - 1);
      for (const s of drop.slice(gia.length)) if (s.typeId !== id) s.amount = Math.min(s.maxAmount, s.amount * (bonus + 1));
    }
  }
  if (!distrutto) {                                                    // particelle e suono veri del blocco che si rompe
    U.cmd(dim, `setblock ${pos.x} ${pos.y} ${pos.z} air destroy`);
    raccogli(dim, c);                                                  // i drop doppi del comando si buttano
    try { if (!dim.getBlock(pos).isAir) dim.getBlock(pos).setType('minecraft:air'); } catch {}
  }
  U.suono(dim, SUONO(id), c, 0.8, 1);
  for (const s of drop) {
    const resto = cont ? U.aggiungi(cont, s) : s;
    if (resto) r.pendenti.push(resto);
  }
  azione(e, 5, 7);
  try { e.teleport(e.location, { facingLocation: c }); } catch {}
  if (!opz.senzaUsura) consuma(e);
  return true;
}
/** l'attrezzo perde durabilità; se si rompe, il golem va a prenderne un altro */
export function consuma(e) {
  const c = U.inv(e), s = attrezzo(e);
  if (!c || !s) return;
  const n = U.usura(s);
  if (n) { c.setItem(U.POSTO_ATTREZZO, n); return; }
  c.setItem(U.POSTO_ATTREZZO, undefined);
  inMano(e, undefined);
  U.suono(e.dimension, 'random.break', e.location, 1, 1);
  const m = mestiere(e);
  if (m !== 'spada') setStato(e, 'ricambio');
  avvisa(e, 'rotto', m === 'spada' ? 'La spada si è rotta!'
    : `${U.IL[m]} si è ${m === 'piccone' ? 'rotto' : 'rotta'}: vado a prendere ${U.ARTICOLO[m]} ${m === 'piccone' ? 'nuovo' : 'nuova'} nella cassa.`, 200);
}

// ---------------------------------------------------------------- cassa: scaricare, prendere ricambi e scorte
function contenitoriVicini(dim, c, r = 8) {
  const out = [];
  const home = U.contenitore(U.blk(dim, c));
  if (home) out.push(home);
  for (let dy = -3; dy <= 3; dy++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
    if (!dx && !dy && !dz) continue;
    const b = U.blk(dim, U.v3(c.x + dx, c.y + dy, c.z + dz));
    let id; try { id = b?.typeId; } catch {}
    if (!id || !U.CONTENITORI.test(id)) continue;
    const k = U.contenitore(b); if (k) out.push(k);
  }
  return out;
}
/** svuota il bottino nella cassa; restituisce true se ora l'inventario è vuoto */
function scarica(e, r, cassa) {
  const c = U.inv(e), m = mestiere(e);
  for (let i = 0; i < U.POSTI; i++) {
    const s = c.getItem(i);
    if (!s) continue;
    if (m === 'zappa' && SEMI[s.typeId]) continue;                   // il contadino tiene i semi
    let resto; try { resto = cassa.addItem(s); } catch { resto = s; }
    c.setItem(i, resto);
  }
  const rimasti = [];
  for (const s of r.pendenti) { let resto; try { resto = cassa.addItem(s); } catch { resto = s; } if (resto) rimasti.push(resto); }
  r.pendenti = rimasti;
  if (rimasti.length) return false;
  for (let i = 0; i < U.POSTI; i++) { const s = c.getItem(i); if (s && !(m === 'zappa' && SEMI[s.typeId])) return false; }
  return true;
}
/** impalcature (boscaiolo) e semi (contadino): dalla sua cassa e dai bauli entro 8 blocchi
 *  (un golem di rame normale vicino potrebbe averli spostati nei bauli) */
function prendiScorte(e, pos) {
  const m = mestiere(e), c = U.inv(e);
  if (m !== 'ascia' && m !== 'zappa') return;
  for (const cassa of contenitoriVicini(e.dimension, pos)) {
    if (m === 'ascia') {                                              // impalcature (fino a 128)
      let imp = U.eGet(e, P + 'imp', 0);
      if (imp >= 128) return;
      imp += U.togli(cassa, 'minecraft:scaffolding', 128 - imp); U.eSet(e, P + 'imp', imp);
    } else {                                                          // semi: fino a 4 posti
      let semi = 0;
      for (let i = 0; i < U.POSTI; i++) if (SEMI[c.getItem(i)?.typeId]) semi++;
      for (let i = 0; i < cassa.size && semi < 4; i++) {
        const s = cassa.getItem(i);
        if (!s || !SEMI[s.typeId]) continue;
        const resto = U.aggiungi(c, s);
        cassa.setItem(i, resto); if (!resto) semi++;
      }
      if (semi >= 4) return;
    }
  }
}
function cercaRicambio(e, c) {
  const m = mestiere(e);
  let best, bestK, bestI, bestV = -1;
  for (const k of contenitoriVicini(e.dimension, c)) {
    for (let i = 0; i < k.size; i++) {
      const s = k.getItem(i);
      if (!s || U.mestiereDi(s) !== m) continue;
      const v = U.grado(s) + 0.1 * U.nIncanti(s);
      if (v > bestV) { best = s; bestK = k; bestI = i; bestV = v; }
    }
  }
  if (!best) return undefined;
  bestK.setItem(bestI, undefined);
  return best;
}

// ---------------------------------------------------------------- impalcature del boscaiolo
function torre(e) { return U.eGetJ(e, P + 'torre', []); }
function smontaUno(e) {
  const t = torre(e);
  if (!t.length) return false;
  const [x, y, z] = t.pop();
  const b = U.blk(e.dimension, U.v3(x, y, z));
  try { if (b?.typeId === 'minecraft:scaffolding') { b.setType('minecraft:air'); U.eSet(e, P + 'imp', U.eGet(e, P + 'imp', 0) + 1); } } catch {}
  U.eSetJ(e, P + 'torre', t);
  U.suono(e.dimension, 'block.scaffolding.break', U.v3(x + 0.5, y + 0.5, z + 0.5), 0.7, 1);
  return true;
}
export function smontaTutto(e) { let n = 0; while (smontaUno(e) && n++ < 400); }
function costruisciUno(e) {
  const dim = e.dimension, p = U.floorV(e.location);
  const b = U.blk(dim, p);
  if (!b || !(b.isAir || /short_grass|tall_grass|fern|snow_layer/.test(b.typeId))) return false;
  try { b.setType('minecraft:scaffolding'); } catch { return false; }
  try { e.teleport(U.v3(e.location.x, p.y + 1.0, e.location.z)); } catch {}
  const t = torre(e); t.push([p.x, p.y, p.z]); U.eSetJ(e, P + 'torre', t);
  U.eSet(e, P + 'imp', U.eGet(e, P + 'imp', 0) - 1);
  U.suono(dim, 'block.scaffolding.place', U.centro(p), 0.8, 1);
  azione(e, 5, 7);
  return true;
}

// ---------------------------------------------------------------- ricerca dei lavori (a pezzi, per non rallentare il gioco)
function scansiona(e, r, c, quale) {
  const dim = e.dimension, { x0, z0 } = chunkDi(c);
  const hr = dim.heightRange;
  if (!r.scan) r.scan = { i: 0, out: [] };
  for (let n = 0; n < 16 && r.scan.i < 256; n++, r.scan.i++) {
    const x = x0 + (r.scan.i % 16), z = z0 + Math.floor(r.scan.i / 16);
    if (quale === 'tronchi') {
      for (let y = Math.max(hr.min, c.y - 8); y <= Math.min(hr.max - 1, c.y + 40); y++) {
        const b = U.blk(dim, U.v3(x, y, z)); let id; try { id = b?.typeId; } catch {}
        if (id && TRONCO.test(id)) r.scan.out.push(U.v3(x, y, z));
      }
    } else {                                                           // superficie da zappare / piantare
      for (let y = Math.min(hr.max - 2, c.y + 10); y >= Math.max(hr.min, c.y - 10); y--) {
        const b = U.blk(dim, U.v3(x, y, z)); let id; try { id = b?.typeId; } catch {}
        if (!id || b.isAir || ERBA_SOPRA.test(id)) continue;
        const sopra = U.blk(dim, U.v3(x, y + 1, z)); let sid; try { sid = sopra?.typeId; } catch {}
        if (sopra && (sopra.isAir || ERBA_SOPRA.test(sid)) && (ZAPPABILE.test(id) || (id === 'minecraft:farmland' && sopra.isAir)))
          r.scan.out.push(U.v3(x, y, z));
        break;
      }
    }
  }
  if (r.scan.i < 256) return false;
  r.lista = r.scan.out; r.scan = null;
  return true;
}
function piuVicino(e, lista, salta) {
  let best, bd = 1e9;
  for (const q of lista) {
    if (salta?.has(`${q.x},${q.y},${q.z}`)) continue;
    const d = U.hdist(e.location, U.centro(q)) + Math.abs(q.y - e.location.y) * 0.3;
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}
function finito(e, r, c, testo, rescan) {
  if (torre(e).length) { smontaUno(e); r.attesa = 3; return; }
  if (!vai(e, r, postoCasa(c), { arrivo: 2.0, tolY: 2.5, scala: mestiere(e) === 'piccone' || mestiere(e) === 'pala', salto: U.v3(c.x + 0.5, c.y + 1, c.z + 0.5) })) return;
  if (testo) avvisa(e, 'finito', testo, 6000);
  r.attesa = rescan; r.lista = null;
}

// ---------------------------------------------------------------- BOSCAIOLO
function boscaiolo(e, r, c, stack) {
  if (!r.lista) {
    if (U.tick() < r.prossimoScan) return finito(e, r, c, null, 100);
    if (!scansiona(e, r, c, 'tronchi')) return;
  }
  const dim = e.dimension;
  if (r.bers) { const b = U.blk(dim, r.bers); let id; try { id = b?.typeId; } catch {} if (!id || !TRONCO.test(id)) r.bers = null; }
  if (!r.bers) {
    r.lista = r.lista.filter((q) => { const b = U.blk(dim, q); try { return b && TRONCO.test(b.typeId); } catch { return false; } });
    r.bers = piuVicino(e, r.lista, r.saltati);
    if (!r.bers) {
      r.prossimoScan = U.tick() + 600; r.saltati.clear();
      return finito(e, r, c, 'Ho abbattuto tutti gli alberi del chunk. Ricontrollo ogni tanto.', 100);
    }
  }
  const T = r.bers, piedi = Math.floor(e.location.y + 0.01), dy = T.y - piedi, hd = U.hdist(e.location, U.centro(T));
  const t = torre(e);
  if (t.length) {                                                      // la torre serve solo vicino al suo albero
    const [tx, , tz] = t[0];
    if (Math.hypot(tx - T.x, tz - T.z) > 2.0 || dy < -1) { smontaUno(e); r.attesa = 3; return; }
  }
  if (hd <= 2.6 && dy >= -1 && dy <= 4) { rompi(e, r, T, stack); r.bers = null; r.attesa = U.tempoColpo(stack); return; }
  if (dy > 4 && hd > 1.6 && !t.length) {                              // prima si mette accanto al tronco
    vai(e, r, U.v3(T.x + 0.5, piedi, T.z + 0.5), { arrivo: 1.2, soloOrizz: true });
    if (r.bloccato > 60) { r.saltati.add(`${T.x},${T.y},${T.z}`); r.bers = null; r.bloccato = 0; }
    return;
  }
  if (hd <= 2.6 && dy > 4) {
    if (U.eGet(e, P + 'imp', 0) > 0 && costruisciUno(e)) { r.attesa = 6; return; }
    if (U.eGet(e, P + 'imp', 0) <= 0) avvisa(e, 'impalcature', 'Questo albero è troppo alto: mettimi delle §eimpalcature§r nella cassa e salgo.');
    r.saltati.add(`${T.x},${T.y},${T.z}`); r.bers = null; return;
  }
  vai(e, r, U.v3(T.x + 0.5, piedi, T.z + 0.5), { arrivo: 1.6, soloOrizz: true });
}

// ---------------------------------------------------------------- MINATORE e SPALATORE (stesso strato, insieme)
function cursore(dim, c) {
  const k = P + 'cava:' + chiaveChunk(dim, c);
  let y = U.wGet(k, undefined);
  if (y === undefined) { y = Math.min(dim.heightRange.max - 1, c.y + 32); U.wSet(k, y); }
  return { k, y };
}
function sigilla(dim, pos, x0, z0) {                    // tappa i liquidi fuori dalla zona, sui bordi
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = pos.x + dx, z = pos.z + dz;
    if (x >= x0 && x < x0 + 16 && z >= z0 && z < z0 + 16) continue;
    const b = U.blk(dim, U.v3(x, pos.y, z));
    if (U.liquido(b)) try { b.setType('minecraft:cobblestone'); } catch {}
  }
}
function cava(e, r, c, stack, m) {
  const dim = e.dimension, { x0, z0 } = chunkDi(c), kc = chiaveChunk(dim, c);
  const pres = PRESENZA.get(kc) || {};
  const altro = m === 'pala' ? 'piccone' : 'pala';
  const altroAttivo = pres[altro] !== undefined && U.tick() - pres[altro] < 200;
  const cur = cursore(dim, c);
  if (cur.y < dim.heightRange.min) return finito(e, r, c, 'Ho scavato tutto il chunk fino alla bedrock!', 600);
  if (U.eGet(e, P + 'finito', false)) {
    if (altroAttivo && m === 'pala') U.eSet(e, P + 'finito', false);
    else return finito(e, r, c, 'Ho tolto la terra fino alla roccia. Dammi un piccone (o metti un minatore qui) per scavare ancora.', 600);
  }
  if (r.bers) {
    const b = U.blk(dim, r.bers);
    if (!b || U.aria(b) || U.liquido(b) || r.bers.y !== cur.y) r.bers = null;
  }
  if (r.sigillato !== cur.y) {                                         // liquidi fuori dai bordi: tappati a ogni strato nuovo
    r.sigillato = cur.y;
    for (let i = 0; i < 16; i++) for (const q of [U.v3(x0 + i, cur.y, z0), U.v3(x0 + i, cur.y, z0 + 15), U.v3(x0, cur.y, z0 + i), U.v3(x0 + 15, cur.y, z0 + i)]) sigilla(dim, q, x0, z0);
  }
  if (!r.bers) {
    const casse = CASSE_CHUNK.get(kc) || new Map([[`${c.x},${c.z}`, c.y]]);
    const daPala = [], altri = [];
    let roccia = 0;
    for (let i = 0; i < 256; i++) {
      const x = x0 + (i % 16), z = z0 + Math.floor(i / 16), q = U.v3(x, cur.y, z);
      const yc = casse.get(`${x},${z}`);
      if (yc !== undefined && cur.y <= yc) continue;                   // le casse degli operai e le loro colonne
      const b = U.blk(dim, q);
      if (!b) return;                                                  // chunk non caricato
      let id; try { id = b.typeId; } catch { continue; }
      if (b.isAir || PROTETTO.test(id)) continue;
      if (U.liquido(b)) { try { b.setType('minecraft:air'); } catch {} continue; }
      if (DA_PALA.test(id)) daPala.push(q);
      else { altri.push(q); if (ROCCIA.test(id)) roccia++; }
    }
    let miei = m === 'pala' ? daPala : (altroAttivo ? altri : altri.concat(daPala));
    if (m === 'pala' && !altroAttivo && !daPala.length && roccia >= 64) {
      U.eSet(e, P + 'finito', true);
      return;
    }
    if (m === 'pala' && !altroAttivo) miei = daPala;
    if (!miei.length) {
      const restano = m === 'pala' ? (altroAttivo ? altri.length : 0) : daPala.length;
      if (!restano) { U.wSet(cur.k, cur.y - 1); r.attesa = 1; return; }   // strato pulito: si scende
      if (m === 'piccone') avvisa(e, 'aspetto', 'Qui sotto c\'è terra: aspetto che lo §espalatore§r la tolga.', 2400);
      r.attesa = 20;
      return vai(e, r, U.v3(c.x + 0.5, cur.y + 1, c.z + 0.5), { arrivo: 3, tolY: 3, scala: true });
    }
    r.bers = piuVicino(e, miei);
  }
  const T = r.bers, piedi = e.location.y, dy = T.y - Math.floor(piedi + 0.01), hd = U.hdist(e.location, U.centro(T));
  if (hd <= 2.6 && dy >= -2 && dy <= 2) {
    sigilla(dim, T, x0, z0);
    rompi(e, r, T, stack);
    r.bers = null; r.attesa = U.tempoColpo(stack);
    return;
  }
  vai(e, r, U.v3(T.x + 0.5, T.y + 1, T.z + 0.5), { arrivo: 1.8, tolY: 2, scala: true, salto: U.v3(T.x + 0.5, T.y + 1, T.z + 0.5) });
}

// ---------------------------------------------------------------- CONTADINO
function semeIn(c) {
  for (let i = 0; i < U.POSTI; i++) { const s = c.getItem(i); if (s && SEMI[s.typeId]) return s; }
  return undefined;
}
function contadino(e, r, c, stack) {
  if (!r.lista) {
    if (U.tick() < r.prossimoScan) return finito(e, r, c, null, 100);
    if (!scansiona(e, r, c, 'campo')) return;
  }
  const dim = e.dimension, cont = U.inv(e);
  const ancora = (q) => {
    const b = U.blk(dim, q), s = U.blk(dim, U.v3(q.x, q.y + 1, q.z));
    try {
      if (!b || !s) return false;
      if (ZAPPABILE.test(b.typeId)) return s.isAir || ERBA_SOPRA.test(s.typeId);
      return b.typeId === 'minecraft:farmland' && s.isAir && !!semeIn(cont);
    } catch { return false; }
  };
  if (r.bers && !ancora(r.bers)) r.bers = null;
  if (!r.bers) {
    r.lista = r.lista.filter(ancora);
    r.bers = piuVicino(e, r.lista);
    if (!r.bers) {
      // campo pronto ma senza semi? vado a vedere se nella cassa ce ne sono
      if (!semeIn(cont) && U.tick() - (r.semiVisti || 0) > 1200) { r.semiVisti = U.tick(); setStato(e, 'scarica'); return; }
      r.prossimoScan = U.tick() + 400;
      return finito(e, r, c, semeIn(cont) ? 'Ho zappato e seminato tutto il chunk.' : 'Ho zappato tutto il chunk. Metti dei §esemi§r nella cassa e li pianto.', 100);
    }
  }
  const T = r.bers, dy = T.y - Math.floor(e.location.y + 0.01), hd = U.hdist(e.location, U.centro(T));
  if (hd <= 2.2 && dy >= -2 && dy <= 1) {
    const b = U.blk(dim, T), s = U.blk(dim, U.v3(T.x, T.y + 1, T.z));
    try {
      if (s && ERBA_SOPRA.test(s.typeId)) s.setType('minecraft:air');
      if (b.typeId === 'minecraft:coarse_dirt') b.setType('minecraft:dirt');
      else if (b.typeId !== 'minecraft:farmland') { b.setType('minecraft:farmland'); consuma(e); }
      U.suono(dim, 'use.gravel', U.centro(T), 0.8, 1.2);
      const seme = semeIn(cont);
      if (seme && b.typeId === 'minecraft:farmland' && s?.isAir) {
        s.setType(SEMI[seme.typeId]);
        U.togli(cont, seme.typeId, 1, U.POSTI);
        U.suono(dim, 'dig.grass', U.centro(s), 0.6, 1.3);
      }
    } catch {}
    azione(e, 5, 7);
    try { e.teleport(e.location, { facingLocation: U.centro(T) }); } catch {}
    r.bers = null; r.attesa = 10;
    return;
  }
  vai(e, r, U.v3(T.x + 0.5, T.y + 1, T.z + 0.5), { arrivo: 1.5, tolY: 2 });
}

// ---------------------------------------------------------------- GUARDIA
const DANNO = [4, 4, 5, 5, 6, 7, 8];   // legno, oro, pietra, rame, ferro, diamante, netherite (indice = grado)
function padrone(e) {
  const id = U.eGet(e, P + 'owner', '');
  return world.getPlayers().find((p) => p.id === id);
}
function guardia(e, r) {
  const p = padrone(e), stack = attrezzo(e);
  if (!p) return;
  let lontano = true;
  try { lontano = p.dimension.id !== e.dimension.id || U.dist(p.location, e.location) > 24; } catch {}
  if (lontano) {
    const d = p.getViewDirection?.() || U.v3(0, 0, 1);
    try { e.teleport(U.v3(p.location.x - d.x * 1.5, p.location.y, p.location.z - d.z * 1.5), { dimension: p.dimension }); } catch {}
    U.fx(p.dimension, 'minecraft:villager_happy', p.location);
    return;
  }
  if (!stack) avvisa(e, 'spada', 'Non ho più la spada: §eaccovacciati e toccami con una spada§r per darmene una nuova.', 1200);
  // bersaglio: mostri entro 8 blocchi da te (16x16)
  if (stack && (!U.ok(r.nemico) || !dentroZona(p, r.nemico))) {
    r.nemico = undefined;
    let lista = [];
    try { lista = p.dimension.getEntities({ location: p.location, maxDistance: 14, families: ['monster'] }); } catch {}
    let bd = 1e9;
    for (const m of lista) { if (!dentroZona(p, m)) continue; const d = U.dist(m.location, e.location); if (d < bd) { bd = d; r.nemico = m; } }
  }
  r.cd = Math.max(0, (r.cd || 0) - 1);
  if (stack && U.ok(r.nemico)) {
    const d = U.dist(r.nemico.location, e.location);
    if (d > 1.8) vai(e, r, r.nemico.location, { vel: 0.3, arrivo: 1.4, tolY: 2.5, salto: r.nemico.location });
    else if (r.cd === 0) { colpisci(e, r.nemico, stack); r.cd = 12; }
    return;
  }
  if (U.dist(p.location, e.location) > 3.5) vai(e, r, p.location, { vel: 0.3, arrivo: 2.5, tolY: 3, salto: p.location });
}
function dentroZona(p, m) {
  try { return m.dimension.id === p.dimension.id && Math.abs(m.location.x - p.location.x) <= 8 && Math.abs(m.location.z - p.location.z) <= 8 && Math.abs(m.location.y - p.location.y) <= 6; } catch { return false; }
}
function colpisci(e, m, stack) {
  let dmg = DANNO[U.grado(stack)] ?? 5;
  dmg += 1.25 * U.incanto(stack, 'sharpness');
  let fam; try { fam = m.getComponent('minecraft:type_family'); } catch {}
  try { if (fam?.hasTypeFamily('undead')) dmg += 2.5 * U.incanto(stack, 'smite'); } catch {}
  try { if (fam?.hasTypeFamily('arthropod')) dmg += 2.5 * U.incanto(stack, 'bane_of_arthropods'); } catch {}
  try { e.teleport(e.location, { facingLocation: m.location }); } catch {}
  try { m.applyDamage(dmg, { cause: EntityDamageCause.entityAttack, damagingEntity: e }); } catch { try { m.applyDamage(dmg); } catch {} }
  const fuoco = U.incanto(stack, 'fire_aspect');
  if (fuoco > 0) try { m.setOnFire(4 * fuoco, true); } catch {}
  const kb = 0.4 + 0.5 * U.incanto(stack, 'knockback');
  const dx = m.location.x - e.location.x, dz = m.location.z - e.location.z, l = Math.hypot(dx, dz) || 1;
  try { m.applyKnockback({ x: dx / l * kb, z: dz / l * kb }, 0.3); } catch { try { m.applyKnockback(dx / l, dz / l, kb, 0.3); } catch {} }
  U.suono(e.dimension, 'game.player.attack.strong', e.location, 1, 1.1);
  azione(e, 5, 7);
  consuma(e);
}

// ---------------------------------------------------------------- un passo di un operaio (ogni tick)
export function passo(e) {
  const r = rt(e), t = U.tick();
  r.mosso = false;
  if (r.azioneFine && t >= r.azioneFine) { U.setProp(e, 'operai:azione', 0); r.azioneFine = 0; }
  const m = mestiere(e);
  if (m === 'spada') guardia(e, r);
  else lavoratore(e, r, m);
  U.setProp(e, 'operai:cammina', !!r.mosso);
  gravita(e, r);
}

function lavoratore(e, r, m) {
  const dim = e.dimension;
  let c = casa(e);
  // controllo della cassa ogni 2 s
  if (U.tick() >= r.controllo) {
    r.controllo = U.tick() + 40;
    if (c && cassaValida(dim, c) === false) {
      togliEmblema(e); U.eSetJ(e, P + 'casa', null); c = null;
      avvisa(e, 'cassa', 'La mia cassa di rame non c\'è più!', 200);
    }
    if (!c) {
      const n = trovaCassa(dim, e.location, 16);
      if (n) { prendiCasa(e, n); c = n; avvisa(e, 'cassa', 'Ho trovato una nuova cassa di rame.', 200); }
      else { avvisa(e, 'senzacassa', 'Mi serve una §ecassa di rame§r libera entro 16 blocchi.', 1200); r.controllo = U.tick() + 200; return; }
    } else if (cassaValida(dim, c) && !emblemiIn(dim, c).length) mettiEmblema(e, c);    // disegno sparito: lo rimetto
  }
  if (!c) return;
  if (r.attesa > 0) { r.attesa--; return; }
  const cont = U.inv(e);
  if (!cont) return;
  const stack = attrezzo(e);
  let s = stato(e);
  const kc = chiaveChunk(dim, c);
  const casse = CASSE_CHUNK.get(kc) || new Map(); casse.set(`${c.x},${c.z}`, c.y); CASSE_CHUNK.set(kc, casse);
  // collaborazione: "sono qui" (anche mentre va a prendere un attrezzo nuovo, ma non se nella cassa non ce n'è)
  if ((m === 'piccone' || m === 'pala') && (stack || !r.senzaRicambio) && !U.eGet(e, P + 'finito', false)) {
    const pres = PRESENZA.get(kc) || {}; pres[m] = U.tick(); PRESENZA.set(kc, pres);
  }
  if (!stack && s !== 'ricambio') { setStato(e, 'ricambio'); s = 'ricambio'; }
  if (stack && s === 'ricambio') { setStato(e, 'lavoro'); s = 'lavoro'; }
  if (s === 'lavoro' && U.vuoti(cont) === 0) { setStato(e, 'scarica'); s = 'scarica'; }

  if (s === 'scarica' || s === 'ricambio') {
    if (torre(e).length) { smontaUno(e); r.attesa = 3; return; }
    const scala = m === 'piccone' || m === 'pala';
    if (!vai(e, r, postoCasa(c), { arrivo: 1.7, tolY: 1.5, scala, salto: U.v3(c.x + 0.5, c.y + 1, c.z + 0.5) })) return;
    const k = U.contenitore(U.blk(dim, c));
    if (!k) { r.attesa = 40; return; }
    try { e.teleport(e.location, { facingLocation: U.centro(c) }); } catch {}
    const vuoto = scarica(e, r, k);
    if (s === 'ricambio') {
      const nuovo = cercaRicambio(e, c);
      r.senzaRicambio = !nuovo;
      if (!nuovo) {
        azione(e, 4, 60);
        avvisa(e, 'ricambio', `Mi serve ${U.ARTICOLO[m]} ${m === 'piccone' ? 'nuovo' : 'nuova'}: ${m === 'piccone' ? 'mettilo' : 'mettila'} nella mia cassa di rame (o in un baule vicino).`);
        r.attesa = 200; return;
      }
      cont.setItem(U.POSTO_ATTREZZO, nuovo); inMano(e, nuovo);
      U.suono(dim, 'armor.equip_iron', e.location, 1, 1);
    }
    prendiScorte(e, c);
    if (!vuoto) { azione(e, 3, 60); avvisa(e, 'piena', 'La mia cassa è piena: svuotala (o metti vicino un golem di rame normale che la smisti).'); r.attesa = 200; return; }
    azione(e, s === 'ricambio' ? 2 : 1, 50);
    setStato(e, 'lavoro'); r.attesa = 50; r.lista = null; r.scan = null;
    return;
  }
  if (m === 'ascia') boscaiolo(e, r, c, stack);
  else if (m === 'piccone' || m === 'pala') cava(e, r, c, stack, m);
  else if (m === 'zappa') contadino(e, r, c, stack);
}

// ---------------------------------------------------------------- stato leggibile (tocco senza accovacciarsi)
export function descrizione(e) {
  const m = mestiere(e), s = stato(e), st = attrezzo(e), c = U.inv(e);
  const stati = { lavoro: 'al lavoro', scarica: 'torna alla cassa', ricambio: 'cerca un attrezzo nuovo' };
  let testo = `§6${nomeGolem(e)}§r · ${m === 'spada' ? 'ti protegge' : (stati[s] || s)}`;
  testo += st ? ` · attrezzo ${U.durabilita(st)}%` : ' · §csenza attrezzo§r';
  if (m !== 'spada' && c) testo += ` · inventario ${U.occupati(c)}/20`;
  if (m === 'ascia') testo += ` · impalcature ${U.eGet(e, P + 'imp', 0)}`;
  if ((m === 'piccone' || m === 'pala') && casa(e)) testo += ` · strato y=${cursore(e.dimension, casa(e)).y}`;
  if (!casa(e) && m !== 'spada') testo += ' · §csenza cassa§r';
  return testo;
}

// ---------------------------------------------------------------- pulizia dei disegni rimasti senza cassa
export function pulisciEmblemi(dim) {
  let lista = [];
  try { lista = dim.getEntities({ type: ID_EMBLEMA }); } catch {}
  const daTogliere = new Set(U.eGetJ(world, P + 'da_togliere', []));
  for (const em of lista) {
    const c = U.floorV(em.location);
    if (daTogliere.has(em.id) || cassaValida(dim, c) === false) {
      daTogliere.delete(em.id);
      try { em.remove(); } catch {}
    }
  }
  U.eSetJ(world, P + 'da_togliere', [...daTogliere]);
}
