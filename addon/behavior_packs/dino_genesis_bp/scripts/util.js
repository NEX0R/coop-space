// Dino Genesis - attrezzi comuni
import { world, system, ItemStack, GameMode, EquipmentSlot } from '@minecraft/server';

export const NS = 'dino';
export const I = (n) => `${NS}:${n}`;
export function prova(f, d) { try { return f(); } catch { return d; } }
export const ora = () => Date.now();

export function suono(dim, id, loc, vol = 1, pitch = 1) { try { dim.playSound(id, loc, { volume: vol, pitch }); } catch {} }
export function fx(dim, id, loc) { try { dim.spawnParticle(id, loc); } catch {} }
export function msg(p, t) { try { p.sendMessage(t); } catch {} }
/** scritta sopra la barra; in coda i codici invisibili dei pulsanti (armi.js, cavalca.js), cosi' un messaggio non li fa sparire */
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
const ARMA = /^dino:(pistola|m16|fucile)/, LAMA = /^dino:(coltello|pugnale)/;
// In ogni casella riservata c'e' una copia senza icona della stessa arma ("_tasto"): con la casella vuota il gioco abbassava l'arma a ogni tocco (video del 14/12/2026)
const COPIA = /^dino:\w+_tasto\d?$/, eCopia = (t) => COPIA.test(t ?? '');
export const copiaDi = (id) => I(String(id).replace('dino:', '').replace('_dardi', '').replace(/^(pistola|m16)_mira$/, '$1') + '_tasto');
const item = (inv, i) => { const x = prova(() => inv.getItem(i)); return eCopia(x?.typeId) ? undefined : x; };      // per l'inventario le copie non esistono
const togliCopie = (p, tranne = []) => { const inv = inventario(p); if (inv) for (let i = 0; i < 36; i++) if (!tranne.includes(i) && eCopia(prova(() => inv.getItem(i))?.typeId)) prova(() => inv.setItem(i, undefined)); };
const libero = (inv) => { for (let i = 35; i > 8; i--) if (!item(inv, i)) return i; return -1; };
const segna = (p, m) => prova(() => p.setDynamicProperty(SPOSTATI, m.length ? JSON.stringify(m) : undefined));
/** giro = numero della copia nella seconda casella (Spara) della pistola */
export function prendiCaselle(p, slot, quante, arma, giro) {
  const inv = inventario(p), da = inSella.has(p.id) ? 4 : 0, chiave = `${slot}|${quante}|${da}`; let c = prese.get(p.id);
  if (c?.chiave !== chiave) { ridaiCaselle(p); c = { chiave, slot, lista: [], mossi: [] }; prese.set(p.id, c); }
  for (const i of [...c.lista]) {                                  // oggetto raccolto o messo li': nello zaino
    if (!item(inv, i)) continue;
    const z = libero(inv);
    if (z < 0 || !prova(() => { inv.moveItem(i, z, inv); return true; })) c.lista.splice(c.lista.indexOf(i), 1);      // zaino pieno: la casella torna normale
  }
  if (c.lista.length < quante && (!c.dopo || system.currentTick >= c.dopo)) {
    c.dopo = system.currentTick + 10;
    // prima le vuote, poi gli oggetti, per ultime le altre armi; da destra. La nona casella (8) solo per il quarto pulsante (AUTO dell'M16), prima di togliere un'arma o un pugnale
    const voto = (i) => { const t = item(inv, i)?.typeId, arma = ARMA.test(t ?? '') || (quante > 3 && LAMA.test(t ?? '')); return i === 8 ? (arma ? 300 : t ? 150 : 50) : (t ? (arma ? 200 : 100) : 0) - i; };
    const provate = new Set();
    while (c.lista.length < quante) {
      const i = [8, 7, 6, 5, 4, 3, 2, 1, 0].filter((k) => k !== slot && k >= da && (k < 8 || c.lista.length >= 3) && !c.lista.includes(k) && !provate.has(k)).sort((a, b) => voto(a) - voto(b))[0];
      if (i === undefined) break;
      provate.add(i);
      const it = item(inv, i);
      if (it) { const z = libero(inv); if (z < 0 || !prova(() => { inv.moveItem(i, z, inv); return true; })) continue; c.mossi.push([i, z, it.typeId]); segna(p, c.mossi); }
      c.lista.push(i);
    }
  }
  const copia = copiaDi(arma);
  c.lista.forEach((i, k) => { const t = k === 1 && giro !== undefined && (quante < 4 || c.lista.length > 3) ? copia + giro : copia; if (prova(() => inv.getItem(i))?.typeId !== t) prova(() => inv.setItem(i, new ItemStack(t, 1))); });
  return c.lista;
}
/** rimette gli oggetti al loro posto (slot = solo se le caselle erano di quell'arma). Vale anche rientrando nel mondo: l'elenco e' salvato sul giocatore */
export function ridaiCaselle(p, slot) {
  const c = prese.get(p.id); if (slot !== undefined && c?.slot !== slot) return;
  prese.delete(p.id); togliCopie(p);
  const inv = inventario(p), m = c?.mossi ?? prova(() => JSON.parse(p.getDynamicProperty(SPOSTATI)), []) ?? []; if (!m.length || !inv) return;
  for (const [da, a, tipo] of m) if (!item(inv, da) && item(inv, a)?.typeId === tipo) prova(() => inv.moveItem(a, da, inv));
  segna(p, []);
}
world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => { if (initialSpawn) { prese.delete(p.id); ridaiCaselle(p); } });
world.afterEvents.playerLeave.subscribe(({ playerId }) => prese.delete(playerId));
// copie finite altrove (spostate a mano, buttate, cadute morendo): spariscono
const aperto = new Map();                                         // id giocatore -> ultimo blocco toccato (una cassa: le copie infilate dentro spariscono)
world.afterEvents.playerInteractWithBlock.subscribe(({ player: p, block: b }) => { if (p && b) aperto.set(p.id, b); });
world.afterEvents.playerLeave.subscribe(({ playerId }) => aperto.delete(playerId));
function pulisciCassa(p) {
  const b = aperto.get(p.id), l = prova(() => b.location); if (!l) return;
  if (b.dimension.id !== p.dimension.id || Math.hypot(l.x - p.location.x, l.y - p.location.y, l.z - p.location.z) > 10) { aperto.delete(p.id); return; }
  const c = prova(() => b.getComponent('minecraft:inventory')?.container); if (!c) { aperto.delete(p.id); return; }
  for (let i = 0; i < c.size; i++) if (eCopia(prova(() => c.getItem(i))?.typeId)) prova(() => c.setItem(i, undefined));
}
system.runInterval(() => { for (const p of world.getAllPlayers()) { togliCopie(p, prese.get(p.id)?.lista); if (aperto.has(p.id)) prova(() => pulisciCassa(p)); } }, 10);
world.afterEvents.entitySpawn.subscribe(({ entity: e }) => { if (prova(() => e.typeId) === 'minecraft:item' && eCopia(prova(() => e.getComponent('minecraft:item').itemStack.typeId))) prova(() => e.remove()); });
/** le armi non li colpiscono */
export const NON_BERSAGLI = new Set(['minecraft:item', 'minecraft:xp_orb', 'minecraft:arrow', 'minecraft:armor_stand', 'minecraft:painting',
  'minecraft:leash_knot', 'minecraft:lightning_bolt', 'minecraft:player', I('uovo'), I('embrione')]);
// con un'arma da fuoco in mano (o la copia di un pulsante) non si rompono blocchi
world.beforeEvents.playerBreakBlock.subscribe((ev) => { if (ARMA.test(ev.itemStack?.typeId ?? prova(() => inMano(ev.player)?.typeId) ?? '')) ev.cancel = true; });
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
