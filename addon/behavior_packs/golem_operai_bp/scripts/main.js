// Golem Operai — logica principale (API @minecraft/server 2.0.0 stabile, nessun esperimento).
//
//   ACCOVACCIATO + attrezzo sul golem di rame  -> diventa operaio (ascia, piccone, pala, zappa, spada)
//   TOCCO sull'operaio                          -> stato (cosa fa, attrezzo, inventario)
//   ACCOVACCIATO + attrezzo sull'operaio        -> cambia attrezzo / mestiere
//   ACCOVACCIATO + mano vuota sull'operaio      -> riprende l'attrezzo e torna golem di rame normale
//   Libro "Guida dei Golem Operai"              -> si tocca per leggerlo
import { world, system, ItemStack, EquipmentSlot } from '@minecraft/server';
import * as U from './util.js';
import * as O from './operai.js';
import { apriGuida } from './guida.js';

const ID_GUIDA = 'operai:guida';
const OSSIDAZIONE = ['unoxidized', 'exposed', 'weathered', 'oxidized'];
const guard = (fn) => { try { fn(); } catch (e) { console.warn('[operai] ' + e + '\n' + (e?.stack || '')); } };
const DIMENSIONI = ['overworld', 'nether', 'the_end'];

// ---------------------------------------------------------------- golem di rame -> operaio
function bordiChunk(dim, c) {
  const x0 = Math.floor(c.x / 16) * 16, z0 = Math.floor(c.z / 16) * 16, y = c.y + 1.2;
  for (let i = 0; i <= 16; i += 1) {
    for (const [x, z] of [[x0 + i, z0], [x0 + i, z0 + 16], [x0, z0 + i], [x0 + 16, z0 + i]]) U.fx(dim, 'minecraft:villager_happy', U.v3(x, y, z));
  }
}
function daiAttrezzo(p, g) {
  if (!U.ok(g) || !U.ok(p)) return;
  const eq = U.equip(p), stack = U.mano(p), m = U.mestiereDi(stack);
  if (!m) return;
  const dim = g.dimension;
  let c;
  if (m !== 'spada') {
    c = O.trovaCassa(dim, g.location, 16);
    if (!c) { U.bar(p, '§cMi serve una §ecassa di rame§c libera entro 16 blocchi (una cassa per ogni operaio).'); return; }
  } else c = O.trovaCassa(dim, g.location, 8);                  // la guardia la usa solo se c'è
  // dati del golem vanilla da conservare
  const ox = Math.max(0, OSSIDAZIONE.indexOf(U.prop(g, 'minecraft:oxidation_level', 'unoxidized')));
  const cera = !!U.prop(g, 'minecraft:is_waxed', false), fiore = !!U.prop(g, 'minecraft:has_flower', false);
  const nome = g.nameTag, loc = g.location, rot = g.getRotation();
  // se il golem stava portando un oggetto, lo lascia a terra
  try { const tenuto = g.getComponent('minecraft:equippable')?.getEquipment(EquipmentSlot.Mainhand); if (tenuto) dim.spawnItem(tenuto, loc); } catch {}
  let e;
  try { e = dim.spawnEntity(O.ID_OPERAIO, loc); } catch (err) { console.warn('[operai] spawn: ' + err); return; }
  try { e.setRotation(rot); } catch {}
  try { g.remove(); } catch {}
  U.setProp(e, 'operai:ossidazione', ox); U.setProp(e, 'operai:cera', cera); U.setProp(e, 'operai:fiore', fiore);
  U.setProp(e, 'operai:mestiere', U.MESTIERI.indexOf(m));
  if (nome) e.nameTag = nome;
  try { eq.setEquipment(EquipmentSlot.Mainhand, undefined); } catch {}
  U.inv(e)?.setItem(U.POSTO_ATTREZZO, stack);
  O.inMano(e, stack);
  U.eSet(e, 'op:m', m); U.eSet(e, 'op:owner', p.id); U.eSet(e, 'op:imp', 0); U.eSetJ(e, 'op:torre', []);
  U.eSet(e, 'op:stato', m === 'spada' ? 'guardia' : 'scarica');   // prima passa dalla cassa a prendere scorte
  if (c) { O.prendiCasa(e, c); if (m !== 'spada') bordiChunk(dim, c); }
  U.suono(dim, 'armor.equip_iron', loc, 1, 1.1); U.suono(dim, 'random.levelup', loc, 0.6, 1.6);
  for (let i = 0; i < 12; i++) U.fx(dim, 'minecraft:villager_happy', U.add(loc, U.v3(Math.cos(i) * 0.6, 0.4 + i * 0.05, Math.sin(i) * 0.6)));
  U.tell(p, m === 'spada'
    ? '§6Il golem è diventato una §eGuardia§6: ti segue e ti protegge dai mostri.'
    : `§6Il golem è diventato §e${U.NOMI[m]}§6: lavora nel chunk della cassa di rame (bordi illuminati). Leggi la §eGuida dei Golem Operai§6 per i dettagli.`);
}

// ---------------------------------------------------------------- operaio -> golem di rame (riprendi l'attrezzo)
function svuotaE(e, k) {
  const c = U.inv(e), dim = e.dimension, r = O.rt(e);
  const butta = (s) => { if (!s) return; let resto = s; if (k) { try { resto = k.addItem(s); } catch {} } if (resto) try { dim.spawnItem(resto, e.location); } catch {} };
  for (let i = 0; i < U.POSTI; i++) { butta(c?.getItem(i)); try { c?.setItem(i, undefined); } catch {} }
  for (const s of r.pendenti) butta(s);
  r.pendenti = [];
  let imp = U.eGet(e, 'op:imp', 0);
  while (imp > 0) { const n = Math.min(64, imp); butta(new ItemStack('minecraft:scaffolding', n)); imp -= n; }
  U.eSet(e, 'op:imp', 0);
}
function tornaGolem(p, e) {
  const dim = e.dimension, c = O.casa(e);
  O.smontaTutto(e);
  const k = c ? U.contenitore(U.blk(dim, c)) : undefined;
  svuotaE(e, k);
  const t = O.attrezzo(e);
  if (t) U.daiAlGiocatore(p, t);
  O.togliEmblema(e);
  const loc = e.location, nome = e.nameTag;
  const ox = U.prop(e, 'operai:ossidazione', 0), cera = U.prop(e, 'operai:cera', false), fiore = U.prop(e, 'operai:fiore', false);
  let g;
  try { g = dim.spawnEntity('minecraft:copper_golem', loc); } catch (err) { console.warn('[operai] golem: ' + err); return; }
  try { g.setProperty('minecraft:oxidation_level', OSSIDAZIONE[ox] || 'unoxidized'); } catch {}
  try { g.setProperty('minecraft:is_waxed', !!cera); } catch {}
  try { g.setProperty('minecraft:has_flower', !!fiore); } catch {}
  if (nome) try { g.nameTag = nome; } catch {}
  O.dimentica(e);
  try { e.remove(); } catch {}
  U.suono(dim, 'armor.equip_generic', loc, 1, 1);
  U.bar(p, '§6Il golem è tornato un golem di rame normale.');
}
function cambiaAttrezzo(p, e) {
  const eq = U.equip(p), nuovo = U.mano(p), m = U.mestiereDi(nuovo);
  if (!m) return;
  const vecchio = O.attrezzo(e), prima = O.mestiere(e), dim = e.dimension;
  if (m !== prima) {
    O.smontaTutto(e);
    const c = O.casa(e);
    if (prima !== 'spada' && m === 'spada') { /* la guardia può tenere la cassa */ }
    if (m !== 'spada' && !c) {
      const n = O.trovaCassa(dim, e.location, 16);
      if (!n) { U.bar(p, '§cMi serve una §ecassa di rame§c libera entro 16 blocchi.'); return; }
      U.eSet(e, 'op:m', m); O.prendiCasa(e, n);
    }
    U.eSet(e, 'op:m', m);
    U.eSet(e, 'op:finito', false);
    U.setProp(e, 'operai:mestiere', U.MESTIERI.indexOf(m));
    const c2 = O.casa(e);
    if (c2) { O.togliEmblema(e); O.prendiCasa(e, c2); if (m !== 'spada') bordiChunk(dim, c2); }
    if (prima === 'zappa' || prima === 'ascia') svuotaE(e, c2 ? U.contenitore(U.blk(dim, c2)) : undefined);
    O.dimentica(e);
  }
  try { eq.setEquipment(EquipmentSlot.Mainhand, undefined); } catch {}
  U.inv(e)?.setItem(U.POSTO_ATTREZZO, nuovo);
  O.inMano(e, nuovo);
  if (vecchio) U.daiAlGiocatore(p, vecchio);
  U.eSet(e, 'op:owner', p.id);
  O.setStato(e, m === 'spada' ? 'guardia' : (m !== prima ? 'scarica' : 'lavoro'));
  U.suono(dim, 'armor.equip_iron', e.location, 1, 1.1);
  U.bar(p, `§6Ora è §e${U.NOMI[m]}§6.`);
}

// ---------------------------------------------------------------- interazioni
const ultimoTocco = new Map();
function pronto(p, n = 6, tipo = 'tocco') { const k = p.id + tipo, t = U.tick(), u = ultimoTocco.get(k) ?? -99; if (t - u < n) return false; ultimoTocco.set(k, t); return true; }

world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  const t = ev.target, p = ev.player;
  let tipo; try { tipo = t?.typeId; } catch { return; }
  if (tipo === 'minecraft:copper_golem') {
    let accovacciato = false; try { accovacciato = p.isSneaking; } catch {}
    if (!accovacciato || !U.mestiereDi(ev.itemStack)) return;           // tutto il resto: golem vanilla normale
    ev.cancel = true;
    system.run(() => guard(() => { if (pronto(p)) daiAttrezzo(p, t); }));
  } else if (tipo === O.ID_OPERAIO) {
    ev.cancel = true;
    let accovacciato = false; try { accovacciato = p.isSneaking; } catch {}
    const conAttrezzo = !!U.mestiereDi(ev.itemStack), vuota = !ev.itemStack;
    system.run(() => guard(() => {
      if (!pronto(p) || !U.ok(t)) return;
      if (accovacciato && conAttrezzo) cambiaAttrezzo(p, t);
      else if (accovacciato && vuota) tornaGolem(p, t);
      else U.bar(p, O.descrizione(t));
    }));
  }
});

// libro guida
function usa(p, item) { if (item?.typeId === ID_GUIDA && pronto(p, 10, 'libro')) system.run(() => guard(() => apriGuida(p))); }
world.afterEvents.itemStartUse.subscribe((ev) => guard(() => usa(ev.source, ev.itemStack)));
world.afterEvents.itemUse.subscribe((ev) => guard(() => usa(ev.source, ev.itemStack)));
// la prima volta che entri nel mondo ricevi il libro
world.afterEvents.playerSpawn.subscribe((ev) => guard(() => {
  const p = ev.player;
  if (U.eGet(p, 'op:libro', false)) return;
  U.eSet(p, 'op:libro', true);
  system.runTimeout(() => guard(() => { U.daiAlGiocatore(p, new ItemStack(ID_GUIDA, 1)); U.tell(p, '§6Hai ricevuto la §eGuida dei Golem Operai§6: toccala per leggerla.'); }), 60);
}));

// ---------------------------------------------------------------- ciclo di lavoro
let operai = [];
system.runInterval(() => guard(() => {
  const t = U.tick();
  if (t % 10 === 0) {
    operai = [];
    for (const d of DIMENSIONI) {
      let dim; try { dim = world.getDimension(d); } catch { continue; }
      try { operai.push(...dim.getEntities({ type: O.ID_OPERAIO })); } catch {}
      if (t % 200 === 0) guard(() => O.pulisciEmblemi(dim));
    }
  }
  for (const e of operai) if (U.ok(e)) guard(() => O.passo(e));
}), 1);

// prove rapide in gioco:  /scriptevent operai:info   (stato di tutti gli operai vicini)
system.afterEvents.scriptEventReceive.subscribe((ev) => guard(() => {
  if (ev.id !== 'operai:info') return;
  const p = ev.sourceEntity;
  for (const e of operai) if (U.ok(e)) U.tell(p, O.descrizione(e));
}));
