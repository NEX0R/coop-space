// Golem Operai — funzioni comuni (stesse basi collaudate di Forgia Eterna e Tridente di Nettuno).
import { system, world, ItemStack, EquipmentSlot } from '@minecraft/server';

export const ok = (e) => { try { return !!e && e.isValid; } catch { return false; } };
export const v3 = (x, y, z) => ({ x, y, z });
export const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const centro = (b) => v3(b.x + 0.5, b.y + 0.5, b.z + 0.5);
export const floorV = (a) => v3(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z));
export const tick = () => system.currentTick;
export const chiave = (dim, p) => `${dim.id}|${p.x}|${p.y}|${p.z}`;

export function eGet(e, k, def) { try { const v = e.getDynamicProperty(k); return v === undefined ? def : v; } catch { return def; } }
export function eSet(e, k, v) { try { e.setDynamicProperty(k, v); } catch {} }
export function eGetJ(e, k, def) { const s = eGet(e, k, ''); if (!s) return def; try { return JSON.parse(s); } catch { return def; } }
export function eSetJ(e, k, v) { eSet(e, k, v === undefined || v === null ? '' : JSON.stringify(v)); }
export function wGet(k, def) { try { const v = world.getDynamicProperty(k); return v === undefined ? def : v; } catch { return def; } }
export function wSet(k, v) { try { world.setDynamicProperty(k, v); } catch {} }
export function prop(e, k, def) { try { const v = e.getProperty(k); return v === undefined ? def : v; } catch { return def; } }
export function setProp(e, k, v) { try { if (e.getProperty(k) !== v) e.setProperty(k, v); } catch {} }

export function equip(p) { try { return p.getComponent('minecraft:equippable'); } catch { return undefined; } }
export function mano(p) { try { return equip(p)?.getEquipment(EquipmentSlot.Mainhand); } catch { return undefined; } }
export function inv(e) { try { return e.getComponent('minecraft:inventory')?.container; } catch { return undefined; } }
export function bar(p, txt) { try { p.onScreenDisplay.setActionBar(txt); } catch {} }
export function tell(p, txt) { try { p.sendMessage(txt); } catch {} }
export function suono(dim, id, loc, volume = 1, pitch = 1) { try { dim.playSound(id, loc, { volume, pitch }); } catch {} }
export function fx(dim, id, loc) { try { dim.spawnParticle(id, loc); } catch {} }
export function cmd(dim, c) { try { return dim.runCommand(c); } catch { return undefined; } }
export function blk(dim, loc) { try { return dim.getBlock(floorV(loc)); } catch { return undefined; } }

/** dà un oggetto al giocatore (inventario, altrimenti a terra vicino a lui) */
export function daiAlGiocatore(p, stack) {
  if (!stack) return;
  let resto = stack;
  try { resto = inv(p)?.addItem(stack); } catch {}
  if (resto) try { p.dimension.spawnItem(resto, p.location); } catch {}
}

// ---------- blocchi
const PASSABILI = /air|short_grass|tall_grass|^minecraft:fern|large_fern|flower|torch|sapling|snow_layer|carpet|button|lever|rail|vine|dead_bush|sign|banner|pressure_plate|tripwire|redstone_wire|seagrass|poppy|dandelion|tulip|orchid|allium|bluet|daisy|cornflower|lily_of|rose|kelp|cave_vines|glow_lichen|moss_carpet|petals|leaf_litter|bush|wildflowers|wheat$|carrots|potatoes|beetroot$|melon_stem|pumpkin_stem|sweet_berry|torchflower_crop|pitcher_crop|structure_void|light_block/;
export function liquido(b) { try { return !!b && (b.isLiquid || /water|lava/.test(b.typeId)); } catch { return false; } }
export function aria(b) { try { return !b || b.isAir; } catch { return true; } }
export function solido(b) { try { if (!b || b.isAir || liquido(b)) return false; if (/leaves|_log$|_wood$/.test(b.typeId)) return true; return !PASSABILI.test(b.typeId); } catch { return false; } }
export const passabile = (b) => !!b && !solido(b);

export const CASSA_RAME = /^minecraft:(waxed_)?(exposed_|weathered_|oxidized_)?copper_chest$/;
export const CONTENITORI = /^minecraft:((waxed_)?(exposed_|weathered_|oxidized_)?copper_chest|chest|trapped_chest|barrel)$/;
export function contenitore(b) { try { return b?.getComponent('minecraft:inventory')?.container; } catch { return undefined; } }

// ---------- contenitori: i posti 0..19 sono il bottino del golem, il 20 è l'attrezzo
export const POSTI = 20;
export const POSTO_ATTREZZO = 20;
export function vuoti(c, fino = POSTI) {
  let n = 0;
  for (let i = 0; i < fino; i++) { try { if (!c.getItem(i)) n++; } catch {} }
  return n;
}
export function occupati(c, fino = POSTI) { return fino - vuoti(c, fino); }
/** aggiunge solo nei posti 0..fino-1 (mai nel posto dell'attrezzo); restituisce quello che non ci sta */
export function aggiungi(c, stack, fino = POSTI) {
  if (!stack) return undefined;
  let resto = stack.clone();
  for (let i = 0; i < fino && resto.amount > 0; i++) {
    const s = c.getItem(i);
    if (s && s.isStackableWith(resto) && s.amount < s.maxAmount) {
      const n = Math.min(s.maxAmount - s.amount, resto.amount);
      s.amount += n; c.setItem(i, s);
      if (resto.amount - n <= 0) return undefined;
      resto.amount -= n;
    }
  }
  for (let i = 0; i < fino; i++) {
    if (!c.getItem(i)) { c.setItem(i, resto); return undefined; }
  }
  return resto;
}
/** toglie fino a n oggetti con quel typeId; restituisce quanti ne ha tolti */
export function togli(c, typeId, n, fino) {
  let tolti = 0;
  const lim = fino ?? c.size;
  for (let i = 0; i < lim && tolti < n; i++) {
    const s = c.getItem(i);
    if (!s || s.typeId !== typeId) continue;
    const k = Math.min(n - tolti, s.amount);
    tolti += k;
    if (s.amount - k <= 0) c.setItem(i, undefined); else { s.amount -= k; c.setItem(i, s); }
  }
  return tolti;
}

// ---------- attrezzi
export const MESTIERI = ['ascia', 'piccone', 'pala', 'zappa', 'spada'];
export const NOMI = { ascia: 'Boscaiolo', piccone: 'Minatore', pala: 'Spalatore', zappa: 'Contadino', spada: 'Guardia' };
export const IL = { ascia: "L'ascia", piccone: 'Il piccone', pala: 'La pala', zappa: 'La zappa', spada: 'La spada' };
export const ARTICOLO = { ascia: "un'ascia", piccone: 'un piccone', pala: 'una pala', zappa: 'una zappa', spada: 'una spada' };
const TAG = { ascia: 'minecraft:is_axe', piccone: 'minecraft:is_pickaxe', pala: 'minecraft:is_shovel', zappa: 'minecraft:is_hoe', spada: 'minecraft:is_sword' };
const FORMA = { ascia: /_axe$/, piccone: /_pickaxe$/, pala: /_shovel$/, zappa: /_hoe$/, spada: /_sword$/ };
export function mestiereDi(stack) {
  if (!stack) return undefined;
  for (const m of MESTIERI) {
    try { if (stack.hasTag(TAG[m])) return m; } catch {}
    if (FORMA[m].test(stack.typeId)) return m;
  }
  return undefined;
}
const GRADI = [['netherite_', 6], ['diamond_', 5], ['iron_', 4], ['copper_', 3], ['stone_', 2], ['golden_', 1], ['wooden_', 0]];
export function grado(stack) {
  const id = stack?.typeId || '';
  for (const [k, v] of GRADI) if (id.includes(k)) return v;
  return 2;
}
export function incanto(stack, id) {
  try { return stack.getComponent('minecraft:enchantable')?.getEnchantment(id)?.level ?? 0; } catch { return 0; }
}
export function nIncanti(stack) { try { return stack.getComponent('minecraft:enchantable')?.getEnchantments()?.length ?? 0; } catch { return 0; } }
/** tick fra un colpo e l'altro: dipende dal materiale e da Efficienza */
const TEMPI = [20, 6, 14, 12, 10, 8, 6];   // legno, oro, pietra, rame, ferro, diamante, netherite (indice = grado)
export function tempoColpo(stack) {
  const t = TEMPI[grado(stack)] ?? 12;
  return Math.max(3, Math.round(t - 1.5 * incanto(stack, 'efficiency')));
}
/** consuma 1 di durabilità (Indistruttibilità vale). Restituisce l'attrezzo aggiornato, oppure null se si è rotto */
export function usura(stack) {
  let d; try { d = stack.getComponent('minecraft:durability'); } catch {}
  if (!d) return stack;
  const u = incanto(stack, 'unbreaking');
  if (u > 0 && Math.random() >= 1 / (u + 1)) return stack;
  if (d.damage + 1 >= d.maxDurability) return null;
  d.damage += 1;
  return stack;
}
export function durabilita(stack) {
  try { const d = stack.getComponent('minecraft:durability'); return d ? Math.round(100 * (1 - d.damage / d.maxDurability)) : 100; } catch { return 100; }
}
export function nuovoOggetto(id, n = 1) { try { return new ItemStack(id, n); } catch { return undefined; } }
