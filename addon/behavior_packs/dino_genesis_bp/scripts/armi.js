// Dino Genesis - PISTOLA (12 colpi) e M16 (50 colpi, a raffica). Stessa meccanica a pulsanti del fucile a dardi, ma con il caricatore.
// Munizioni: Proiettili leggeri (danno) o Dardi stordenti (torpore). Un caricatore contiene un solo tipo di munizione.
// I colpi nel caricatore stanno in una proprieta' del mondo, legata alla matricola scritta una volta sola sull'arma: cosi' l'oggetto non si riscrive a ogni sparo.
// Le animazioni capiscono cosa succede dalla DURATA dell'attesa dell'oggetto (build/armi.py): SPARO, VUOTA, ULTIMO colpo, ricarica (oltre 1 secondo).
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { FACCE, NON_BERSAGLI, addormenta, inTorpore } from './fucile.js';

export const LEGGERO = U.I('proiettile_leggero');
const DARDO = U.I('dardo_stordente');
const TIPI = [LEGGERO, DARDO], NOMI_TIPI = { [LEGGERO]: 'proiettili', [DARDO]: 'dardi stordenti' };
const SPARO = 3, VUOTA = 11, ULTIMO = 16;                        // tick di attesa = codici per le animazioni
/** inserito = tick in cui il caricatore pieno e' dentro; suoni = [tick, suono, volume, tono], a tempo con l'animazione */
export const ARMI = {
  pistola: { nome: 'Pistola', attesa: 'dino_pistola', colpi: 12, danno: 8, portata: 48, ogni: 3, fov: 50, raffica: false, ricarica: 48, inserito: 26, scossa: 0.05,
    suoni: [[4, 'random.door_open', 0.4, 2], [9, 'random.click', 0.7, 1.2], [15, 'random.anvil_land', 0.08, 2], [26, 'random.click', 0.8, 0.8], [36, 'random.door_close', 0.6, 2]] },
  m16: { nome: 'M16', attesa: 'dino_m16', colpi: 50, danno: 6, portata: 80, ogni: 2, fov: 45, raffica: true, ricarica: 60, inserito: 29, scossa: 0,
    suoni: [[9, 'random.click', 0.7, 1.1], [17, 'random.anvil_land', 0.1, 1.7], [29, 'random.click', 0.9, 0.7], [40, 'random.door_open', 0.5, 1.8], [45, 'random.door_close', 0.7, 1.8]] },
};
const tipoArma = (id) => Object.keys(ARMI).find((k) => id === U.I(k) || id === U.I(`${k}_mira`));
const eMirata = (id) => !!id?.endsWith('_mira');

// ---------------------------------------------------------------- caricatore
const cassa = new Map();                                         // matricola -> { n, tipo }
function leggi(m) {
  if (!cassa.has(m)) {
    const [n, t] = String(U.prova(() => world.getDynamicProperty(`dino:arma_${m}`)) ?? '0|0').split('|').map(Number);
    cassa.set(m, { n: n || 0, tipo: TIPI[t] ?? LEGGERO });
  }
  return cassa.get(m);
}
const salva = (m) => { const c = cassa.get(m); U.prova(() => world.setDynamicProperty(`dino:arma_${m}`, `${c.n}|${TIPI.indexOf(c.tipo)}`)); };
const sinistra = (p) => U.prova(() => p.getComponent('minecraft:equippable').getEquipment('Offhand'));
const riserva = (p, tipo) => { const s = sinistra(p); return U.conta(p, tipo) + (s?.typeId === tipo ? s.amount : 0); };
/** munizione da caricare: quella nella mano sinistra; altrimenti la stessa di prima; altrimenti proiettili, poi dardi */
function scegli(p, prima) {
  const s = sinistra(p)?.typeId;
  return TIPI.includes(s) ? s : [prima, ...TIPI].find((t) => t && riserva(p, t) > 0);
}
function prendi(p, tipo, quanti) {
  if (U.creativa(p)) return riserva(p, tipo) > 0 ? quanti : 0;       // in creativa non si consumano
  let presi = 0;
  const eq = U.prova(() => p.getComponent('minecraft:equippable')), s = sinistra(p);
  if (s?.typeId === tipo) {
    presi = Math.min(quanti, s.amount);
    if (presi < s.amount) { s.amount -= presi; U.prova(() => eq.setEquipment('Offhand', s)); } else U.prova(() => eq.setEquipment('Offhand', undefined));
  }
  const n = Math.min(quanti - presi, U.conta(p, tipo));
  if (n > 0 && U.togli(p, tipo, n)) presi += n;
  return presi;
}

// ---------------------------------------------------------------- stato di chi ha l'arma in mano
const stati = new Map();          // id giocatore -> { arma, m (matricola), slot, mira, spara, ric (caselle dei pulsanti), raffica, prossimo, ricarica, mostra, auto }
const mirano = new Map(), ultimoTasto = new Map();
export const stato = (p) => stati.get(p.id);
export const colpiIn = (p) => { const s = stati.get(p.id); return s ? leggi(s.m).n : 0; };
export const mirata = (p) => mirano.has(p.id);
const attesa = (p, a, t) => U.prova(() => p.startItemCooldown(a.attesa, t));

function conteggio(p, s) {
  const a = ARMI[s.arma], c = leggi(s.m), via = [['Mira', s.mira], ['Spara', a.raffica ? s.spara : DISEGNO], ['Ricarica', s.ric]].filter(([, k]) => k === undefined).map(([n]) => n);
  const mancano = via.length && !s.avvisato ? `\n${U.avvisoCaselle(via)}` : ''; s.avvisato = true;                   // una volta sola, appena presa in mano
  U.barra(p, `§f${a.nome}  §e${c.n}§7/${a.colpi} §f${NOMI_TIPI[c.tipo]}§7  (scorta ${riserva(p, c.tipo)})${mancano}`);
}

export function ricarica(p, daSola = false) {
  const s = stati.get(p.id); if (!s || s.ricarica) return false;
  const a = ARMI[s.arma], c = leggi(s.m), tipo = scegli(p, c.tipo), ora = system.currentTick;
  s.raffica = false; s.auto = 0;
  if (!tipo) {
    if (!daSola || c.n === 0) U.barra(p, c.n ? `§eNessuna munizione di scorta: restano ${c.n} colpi.` : '§cNiente munizioni: servono §fProiettili leggeri§c o §fDardi stordenti§c.');
    return false;
  }
  if (c.n >= a.colpi && tipo === c.tipo) { U.barra(p, '§aIl caricatore e\' gia\' pieno.'); return false; }
  const r = { tipo, inserito: ora + a.inserito, fine: ora + a.ricarica };
  s.ricarica = r; s.mostra = 0;
  attesa(p, a, a.ricarica);
  for (const [k, id, vol, tono] of a.suoni) system.runTimeout(() => { if (stati.get(p.id)?.ricarica === r) U.prova(() => U.suono(p.dimension, id, p.location, vol, tono)); }, k);
  return true;
}
/** il caricatore pieno entra: solo adesso le munizioni passano dall'inventario all'arma */
function inserisci(p, s) {
  const a = ARMI[s.arma], c = leggi(s.m), r = s.ricarica; r.inserito = 0;
  if (c.tipo !== r.tipo && c.n > 0) { const resto = U.oggetto(c.tipo, c.n); if (resto) U.dai(p, resto); c.n = 0; }
  c.tipo = r.tipo; c.n += prendi(p, r.tipo, a.colpi - c.n); salva(s.m);
}

// ---------------------------------------------------------------- sparo
// Chi viene colpito resta invulnerabile mezzo secondo: i colpi della raffica si sommano e arrivano insieme appena puo' subirli, cosi' nessuno va perso.
const ferite = new Map();         // id bersaglio -> { e, p, danno, libero }
function ferisci(e, p, danno) {
  const f = ferite.get(e.id) ?? { e, danno: 0, libero: 0 };
  f.danno += danno; f.p = p; ferite.set(e.id, f);
  applica(e.id, f);
}
function applica(id, f) {
  const ora = system.currentTick;
  if (ora < f.libero) return;
  if (!f.danno || !U.prova(() => f.e.isValid, false)) { ferite.delete(id); return; }
  const d = f.danno; f.danno = 0; f.libero = ora + 11;
  U.prova(() => f.e.applyDamage(d, { cause: 'entityAttack', damagingEntity: f.p }));
}

function colpo(p, a, tipo) {
  const dim = p.dimension, o = p.getHeadLocation(), d = p.getViewDirection(), dardo = tipo === DARDO, M16 = a.raffica;
  let fine = a.portata, foro;
  const bh = U.prova(() => p.getBlockFromViewDirection({ maxDistance: a.portata, includeLiquidBlocks: false, includePassableBlocks: false }));
  if (bh?.block) {
    const b = bh.block.location, f = bh.faceLocation ?? { x: 0.5, y: 0.5, z: 0.5 }, n = FACCE[bh.face];
    fine = Math.hypot(b.x + f.x - o.x, b.y + f.y - o.y, b.z + f.z - o.z);
    if (n) foro = { id: `dino:foro_${n[3]}`, dove: { x: b.x + f.x + n[0] * 0.015, y: b.y + f.y + n[1] * 0.015, z: b.z + f.z + n[2] * 0.015 } };
  }
  const preso = (U.prova(() => p.getEntitiesFromViewDirection({ maxDistance: a.portata }), []) ?? [])
    .filter((h) => h.entity?.isValid && h.entity.id !== p.id && !NON_BERSAGLI.has(h.entity.typeId) && h.distance <= fine).sort((x, y) => x.distance - y.distance)[0];
  if (preso) fine = preso.distance;
  if (dardo) U.suono(dim, 'crossbow.shoot', p.location, M16 ? 0.7 : 1, 1.8);
  else { U.suono(dim, 'firework.blast', p.location, M16 ? 1 : 1.2, M16 ? 1 : 1.3); U.suono(dim, 'random.explode', p.location, 0.2, 2); }
  if (a.scossa) U.prova(() => p.runCommand(`camerashake add @s ${a.scossa} 0.08 rotational`));
  for (let s = 2; s < Math.min(fine, 30); s += M16 ? 5 : 2.5) U.fx(dim, 'dino:scia', { x: o.x + d.x * s, y: o.y + d.y * s - 0.08, z: o.z + d.z * s });   // poche particelle: a raffica sarebbero troppe
  if (preso) {
    const e = preso.entity;
    if (dardo) addormenta(e, inTorpore(e) ? undefined : p);
    else { U.fx(dim, 'minecraft:critical_hit_emitter', e.location); ferisci(e, p, a.danno); }
  } else if (foro) { U.suono(dim, 'random.click', foro.dove, 0.5, 2); U.fx(dim, foro.id, foro.dove); }
}

/** un colpo: vero se e' partito */
export function spara(p) {
  const s = stati.get(p.id), ora = system.currentTick;
  if (!s || s.ricarica || ora < s.prossimo) return false;
  const a = ARMI[s.arma], c = leggi(s.m);
  if (c.n <= 0) {
    s.raffica = false; s.prossimo = ora + 10;
    U.suono(p.dimension, 'random.click', p.location, 0.8, 1.6);
    ricarica(p);
    return false;
  }
  c.n -= 1; salva(s.m);
  s.prossimo = ora + a.ogni; s.mostra = ora + 20;
  attesa(p, a, c.n ? SPARO : ULTIMO);
  colpo(p, a, c.tipo);
  if (!c.n) { s.raffica = false; s.auto = ora + 10; }                        // finito il caricatore: si ricarica da sola
  return true;
}

/** tocco dello schermo: se arriva un attimo prima che l'arma sia pronta il colpo parte appena puo' (non si perde); il doppio segnale dello stesso tocco no */
function tocco(p) {
  const s = stati.get(p.id), manca = s ? s.prossimo - system.currentTick : 0;
  if (!s || manca <= 0) spara(p); else if (manca <= ARMI[s.arma].ogni - 2) s.coda = true;
}

// ---------------------------------------------------------------- pulsanti Mira, Spara, Ricarica (gli stessi codici del fucile: build/tasti.py)
const COD = '§h§u', SOLO = COD + '§p', DISEGNO = 9;            // 9 = Spara della pistola: solo un disegno, il tocco arriva come tocco sullo schermo e la casella non cambia
function codici(p, s) {
  const ferma = s.ricarica || (!leggi(s.m).n && !scegli(p));
  const t = (k, n) => (n === undefined ? '' : `${COD}§${k}§${n}`);
  return `${t('m', s.mira)}${t('s', ARMI[s.arma].raffica ? s.spara : DISEGNO)}${t('q', s.ric)}${mirano.has(p.id) ? COD + '§a' : ''}${ferma ? COD + '§c' : ''}${s.raffica ? COD + '§v' : ''}§r`;
}
/** scambia l'arma della casella con la versione mirata o normale, tenendo nome e matricola */
function blocca(p, slot, si) {
  const inv = U.inventario(p), it = U.prova(() => inv.getItem(slot)), k = tipoArma(it?.typeId);
  if (!k || eMirata(it.typeId) === si) return;
  const n = U.oggetto(U.I(si ? `${k}_mira` : k)); if (!n) return;
  if (it.nameTag) n.nameTag = it.nameTag;
  const m = U.prova(() => it.getDynamicProperty('dino:matricola')); if (m !== undefined) U.prova(() => n.setDynamicProperty('dino:matricola', m));
  U.prova(() => inv.setItem(slot, n));
}
function matricola(p, slot) {
  const inv = U.inventario(p), it = U.prova(() => inv.getItem(slot)); if (!it) return undefined;
  let m = U.prova(() => it.getDynamicProperty('dino:matricola'));
  if (typeof m !== 'number') {
    m = (Number(U.prova(() => world.getDynamicProperty('dino:matricole'))) || 0) + 1;
    U.prova(() => world.setDynamicProperty('dino:matricole', m));
    U.prova(() => it.setDynamicProperty('dino:matricola', m)); U.prova(() => inv.setItem(slot, it));
  }
  return m;
}
function mira(p, a, si) {
  if (si === mirano.has(p.id)) return;
  if (si) mirano.set(p.id, true); else mirano.delete(p.id);
  U.prova(() => p.runCommand(si ? `camera @s fov_set ${a.fov} 0.15 linear` : 'camera @s fov_clear 0.15 linear'));
  U.suono(p.dimension, 'random.click', p.location, 0.3, si ? 1.6 : 1.3);
}
function posa(p, s) {                                              // arma messa via
  stati.delete(p.id); mira(p, undefined, false); blocca(p, s.slot, false);
  if (s.ricarica) attesa(p, ARMI[s.arma], 1);                       // ricarica interrotta: se il caricatore non era ancora entrato, le munizioni sono rimaste nell'inventario
  if (U.tasti.get(p.id) === s.codici) { U.tasti.delete(p.id); if (!U.inSella.has(p.id)) U.barra(p, SOLO); }      // se c'e' gia' il fucile i suoi pulsanti restano
}

world.afterEvents.itemUse.subscribe(({ source: p, itemStack }) => {
  if (p?.typeId !== 'minecraft:player' || !tipoArma(itemStack?.typeId)) return;
  const s = stati.get(p.id);
  if (s?.raffica) s.raffica = false; else tocco(p);                  // toccare lo schermo ferma la raffica
});
// Pistola: il tocco su Spara e' un tocco sul mondo. Se sotto il dito c'e' un blocco o un mob vicino il gioco lo chiama in un altro modo: vale lo stesso come sparo.
const inManoPistola = (p) => p?.typeId === 'minecraft:player' && tipoArma(U.inMano(p)?.typeId) === 'pistola';
const SI_APRE = /chest|barrel|shulker|door|gate|button|lever|table|furnace|smoker|anvil|bed$|hopper|dispenser|dropper|crafter|loom|stonecutter|grindstone|lectern|sign|beacon|campfire|^dino:/;
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  const p = ev.player; if (ev.isFirstEvent === false || SI_APRE.test(ev.block?.typeId ?? '') || !inManoPistola(p)) return;
  system.run(() => tocco(p));
});
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: p }) => { if (inManoPistola(p)) tocco(p); });
world.beforeEvents.playerBreakBlock.subscribe((ev) => { if (inManoPistola(ev.player)) ev.cancel = true; });       // tenendo premuto Spara non si scava

system.runInterval(() => {
  const ora = system.currentTick;
  for (const [id, f] of ferite) applica(id, f);
  for (const p of U.giocatori()) {
    const scelto = p.selectedSlotIndex; let s = stati.get(p.id);
    if (s && U.inSella.has(p.id) && scelto < 4 && s.slot > 3) continue;               // abilita' del T-Rex: la selezione torna subito
    const tasto = !s || scelto === s.slot ? undefined : ['mira', 'spara', 'ric'].find((k) => s[k] === scelto);
    if (tasto && U.casellaVuota(U.inventario(p), scelto)) {
      const it = U.prova(() => U.inventario(p).getItem(s.slot));
      if (tipoArma(it?.typeId) === s.arma) {
        U.prova(() => { p.selectedSlotIndex = s.slot; });
        const chiave = `${p.id}|${tasto}`, passati = ora - (ultimoTasto.get(chiave) ?? -99); ultimoTasto.set(chiave, ora);      // un tocco puo' arrivare due volte
        if (tasto === 'mira') { if (passati > 12) blocca(p, s.slot, !eMirata(it.typeId)); }
        else if (tasto === 'ric') { if (passati > 12) ricarica(p); }
        else if (passati > 4) { if (s.raffica) s.raffica = false; else if (spara(p) && ARMI[s.arma].raffica && leggi(s.m).n) s.raffica = true; }
        continue;
      }
    }
    const id = U.prova(() => p.getComponent('minecraft:equippable').getEquipment('Mainhand'))?.typeId, arma = tipoArma(id);
    if (ora % 10 === 0) for (let i = 0; i < 36; i++) if (i !== scelto) blocca(p, i, false);       // un'arma mirata spostata altrove torna normale
    if (s && (s.arma !== arma || s.slot !== scelto)) { posa(p, s); s = undefined; }
    if (!arma) continue;
    const m = s?.m !== undefined && ora % 10 ? s.m : matricola(p, scelto);
    if (m === undefined) continue;
    if (s && s.m !== m) { posa(p, s); s = undefined; }
    const a = ARMI[arma];
    if (!s) {
      s = { arma, m, slot: scelto, raffica: false, prossimo: ora + 6, mostra: ora + 8, vuota: ora + 5 };
      stati.set(p.id, s);
    }
    if (s.vuota && ora >= s.vuota) { s.vuota = 0; if (!leggi(m).n && !s.ricarica) attesa(p, a, VUOTA); }     // presa in mano scarica: il carrello resta indietro
    mira(p, a, eMirata(id));
    if (s.ricarica) {
      if (s.ricarica.inserito && ora >= s.ricarica.inserito) inserisci(p, s);
      if (ora >= s.ricarica.fine) { s.ricarica = undefined; s.mostra = ora; }
    } else if (s.auto && ora >= s.auto) { s.auto = 0; if (scegli(p, leggi(m).tipo)) ricarica(p, true); }
    else if (s.raffica) spara(p);
    else if (s.coda && ora >= s.prossimo) { s.coda = false; spara(p); }
    // pulsanti: si riscrivono solo se cambia qualcosa, o ogni 30 s (riscrivere di continuo farebbe perdere dei tocchi)
    if (a.raffica) [s.mira, s.spara, s.ric] = U.caselleVuote(p, scelto, 3); else [s.mira, s.ric] = U.caselleVuote(p, scelto, 2);
    const c = codici(p, s), u = U.scritta.get(p.id), nuovo = U.tasti.get(p.id) !== c; U.tasti.set(p.id, c); s.codici = c;
    if (s.mostra && ora >= s.mostra && !U.inSella.has(p.id)) { s.mostra = 0; conteggio(p, s); }
    else if (!U.inSella.has(p.id) && (nuovo || ora - (u?.t ?? -9999) >= U.RIPETI)) {
      const messaggio = u && u.testo !== SOLO && ora - (u.da ?? u.t) < 40, da = u?.da ?? u?.t;
      U.barra(p, messaggio ? u.testo : SOLO);
      if (messaggio) U.scritta.get(p.id).da = da;
    }
  }
}, 1);

world.afterEvents.playerLeave.subscribe(({ playerId: id }) => { stati.delete(id); mirano.delete(id); for (const k of ['mira', 'spara', 'ric']) ultimoTasto.delete(`${id}|${k}`); });
