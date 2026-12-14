// Dino Genesis - attrezzi comuni
import { world, system, ItemStack, GameMode, EquipmentSlot } from '@minecraft/server';

export const NS = 'dino';
export const I = (n) => `${NS}:${n}`;
export function prova(f, d) { try { return f(); } catch { return d; } }
export const ora = () => Date.now();

export function suono(dim, id, loc, vol = 1, pitch = 1) { try { dim.playSound(id, loc, { volume: vol, pitch }); } catch {} }
export function fx(dim, id, loc) { try { dim.spawnParticle(id, loc); } catch {} }
export function msg(p, t) { try { p.sendMessage(t); } catch {} }
/** scritta sopra la barra; in coda i codici invisibili dei pulsanti (fucile.js, cavalca.js), cosi' un messaggio non li fa sparire */
export const tasti = new Map(), tastiSella = new Map(), scritta = new Map(), inSella = new Set();      // per id giocatore: codici; ultima scritta {t, testo}; chi ha la barra del T-Rex
/** ogni quanto riscrivere i pulsanti se non cambia niente (30 s, solo per sicurezza): ogni riscrittura li ricrea, e un tocco in corso si perde
 *  (provato sul telefono il 13/12/2026: con 2 s si perdevano tocchi). I pulsanti restano da soli sullo schermo finche' non arriva un'altra scritta */
export const RIPETI = 600;
/** da chiamare quando il gioco puo' aver ricreato lo schermo (nascita, cambio dimensione): al prossimo giro i pulsanti si riscrivono */
export const ridisegna = (p) => { const u = scritta.get(p?.id); if (u) u.t = -9999; };
export function barra(p, t) { scritta.set(p.id, { t: system.currentTick, testo: t }); try { p.onScreenDisplay.setActionBar(t + (tastiSella.get(p.id) ?? '') + (tasti.get(p.id) ?? '')); } catch {} }
// ---- caselle dei pulsanti delle armi
// Un pulsante sullo schermo puo' solo scegliere una casella della barra. Quindi, finche' l'arma e' in mano, 2 o 3 caselle sono riservate ai pulsanti:
// quello che c'e' dentro va nello zaino (non esce mai dall'inventario del giocatore) e torna al suo posto appena si mette via l'arma.
// Le caselle non cambiano finche' l'arma resta in mano: i pulsanti non spariscono e non si spostano, anche con la barra piena o raccogliendo oggetti.
const prese = new Map(), SPOSTATI = 'dino:spostati';              // id giocatore -> { chiave, slot, lista, mossi: [[da, a, tipo]] }
const ARMA = /^dino:(pistola|m16|fucile)/;
const item = (inv, i) => prova(() => inv.getItem(i));
const libero = (inv) => { for (let i = 35; i > 8; i--) if (!item(inv, i)) return i; return -1; };
const segna = (p, m) => prova(() => p.setDynamicProperty(SPOSTATI, m.length ? JSON.stringify(m) : undefined));
export function prendiCaselle(p, slot, quante) {
  const inv = inventario(p), da = inSella.has(p.id) ? 4 : 0, chiave = `${slot}|${quante}|${da}`; let c = prese.get(p.id);
  if (c?.chiave !== chiave) { ridaiCaselle(p); c = { chiave, slot, lista: [], mossi: [] }; prese.set(p.id, c); }
  for (const i of [...c.lista]) {                                  // oggetto raccolto o messo li': nello zaino
    if (!item(inv, i)) continue;
    const z = libero(inv);
    if (z < 0 || !prova(() => { inv.moveItem(i, z, inv); return true; })) c.lista.splice(c.lista.indexOf(i), 1);      // zaino pieno: la casella torna normale
  }
  if (c.lista.length < quante && (!c.dopo || system.currentTick >= c.dopo)) {
    c.dopo = system.currentTick + 10;
    const voto = (i) => { const t = item(inv, i)?.typeId; return (t ? (ARMA.test(t) ? 200 : 100) : 0) - i; };         // prima le vuote, poi gli oggetti, per ultime le altre armi; da destra
    for (const i of [7, 6, 5, 4, 3, 2, 1, 0].filter((k) => k !== slot && k >= da && !c.lista.includes(k)).sort((a, b) => voto(a) - voto(b))) {
      if (c.lista.length >= quante) break;
      const it = item(inv, i);
      if (it) { const z = libero(inv); if (z < 0 || !prova(() => { inv.moveItem(i, z, inv); return true; })) continue; c.mossi.push([i, z, it.typeId]); segna(p, c.mossi); }
      c.lista.push(i);
    }
  }
  return c.lista;
}
/** rimette gli oggetti al loro posto (slot = solo se le caselle erano di quell'arma). Vale anche rientrando nel mondo: l'elenco e' salvato sul giocatore */
export function ridaiCaselle(p, slot) {
  const c = prese.get(p.id); if (slot !== undefined && c?.slot !== slot) return;
  prese.delete(p.id);
  const inv = inventario(p), m = c?.mossi ?? prova(() => JSON.parse(p.getDynamicProperty(SPOSTATI)), []) ?? []; if (!m.length || !inv) return;
  for (const [da, a, tipo] of m) if (!item(inv, da) && item(inv, a)?.typeId === tipo) prova(() => inv.moveItem(a, da, inv));
  segna(p, []);
}
world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => { if (initialSpawn) { prese.delete(p.id); ridaiCaselle(p); } });
world.afterEvents.playerLeave.subscribe(({ playerId }) => prese.delete(playerId));
export const avvisoCaselle = (nomi) => `§eInventario pieno: libera ${nomi.length} ${nomi.length > 1 ? 'posti' : 'posto'} per ${nomi.join(' e ')}`;
export const centro = (b) => ({ x: b.location.x + 0.5, y: b.location.y, z: b.location.z + 0.5 });
export const chiaveBlocco = (b) => `${b.dimension.id}|${b.location.x}|${b.location.y}|${b.location.z}`;
export const creativa = (p) => prova(() => p.getGameMode() === GameMode.Creative, false);

export function inventario(p) { return prova(() => p.getComponent('minecraft:inventory').container); }

/** quanti oggetti di quel tipo ha il giocatore */
export function conta(p, tipo, filtro) {
  const c = inventario(p); if (!c) return 0;
  let n = 0;
  for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (it?.typeId === tipo && (!filtro || filtro(it))) n += it.amount; }
  return n;
}

/** gli slot (con l'oggetto) che rispettano il filtro */
export function trova(p, tipo, filtro) {
  const c = inventario(p); const out = [];
  if (!c) return out;
  for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (it?.typeId === tipo && (!filtro || filtro(it))) out.push({ slot: i, item: it }); }
  return out;
}

/** toglie n oggetti di quel tipo (in creativa non toglie nulla); vero se c'erano */
export function togli(p, tipo, n = 1, filtro) {
  if (conta(p, tipo, filtro) < n) return false;
  if (creativa(p)) return true;
  const c = inventario(p);
  for (let i = 0; i < c.size && n > 0; i++) {
    const it = c.getItem(i);
    if (it?.typeId !== tipo || (filtro && !filtro(it))) continue;
    const k = Math.min(n, it.amount); n -= k;
    if (it.amount > k) { it.amount -= k; c.setItem(i, it); } else c.setItem(i, undefined);
  }
  return true;
}

/** toglie esattamente lo slot indicato (oggetti unici come fiale e uova) */
export function togliSlot(p, slot) {
  if (creativa(p)) return;
  const c = inventario(p); const it = c?.getItem(slot);
  if (!it) return;
  if (it.amount > 1) { it.amount -= 1; c.setItem(slot, it); } else c.setItem(slot, undefined);
}

/** da' un oggetto al giocatore; se l'inventario e' pieno lo lascia ai suoi piedi */
export function dai(p, item) {
  const c = inventario(p);
  const resto = prova(() => c.addItem(item), item);
  if (resto) prova(() => p.dimension.spawnItem(resto, p.location));
}

export function oggetto(tipo, n = 1) { return new ItemStack(tipo, n); }

export function inMano(p) {
  return prova(() => p.getComponent('minecraft:equippable').getEquipment(EquipmentSlot.Mainhand));
}
export function consumaInMano(p) {
  if (creativa(p)) return;
  const eq = prova(() => p.getComponent('minecraft:equippable')); if (!eq) return;
  const it = prova(() => eq.getEquipment(EquipmentSlot.Mainhand)); if (!it) return;
  if (it.amount > 1) { it.amount -= 1; eq.setEquipment(EquipmentSlot.Mainhand, it); } else eq.setEquipment(EquipmentSlot.Mainhand, undefined);
}

/** stato JSON salvato nel mondo */
export function leggi(chiave, base) { const s = prova(() => world.getDynamicProperty(chiave)); if (typeof s !== 'string') return base; return prova(() => JSON.parse(s), base); }
export function salva(chiave, v) { prova(() => world.setDynamicProperty(chiave, JSON.stringify(v))); }

export function giocatori() { return world.getAllPlayers(); }
export function dimensioni() { return ['minecraft:overworld', 'minecraft:nether', 'minecraft:the_end'].map((d) => world.getDimension(d)); }
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const sistema = system;
/** ultimo tocco di un giocatore su un dinosauro o un uovo (per non aprire due pannelli) */
export const toccoRecente = new Map();

/** titolo di una finestra olografica: la marca "DG|" fa usare la grafica a ologramma (ui/server_form.json);
 *  i colori del titolo si tolgono, il titolo e' sempre azzurro luminoso */
export function olo(titolo) { return 'DG|' + String(titolo).replace(/§[0-9a-gr]/g, ''); }
