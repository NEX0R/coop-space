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
/** caselle da legare ai pulsanti delle armi: SOLO vuote, da destra (mai l'ultima: il comando touch non ci arriva). Mai una casella con un oggetto:
 *  sceglierla sembrerebbe un tocco sul pulsante e la selezione tornerebbe all'arma. Se non bastano, gli ultimi pulsanti non compaiono. */
export function caselleVuote(p, slot, quante) {
  const inv = inventario(p), da = inSella.has(p.id) ? 4 : 0;
  return [7, 6, 5, 4, 3, 2, 1, 0].filter((i) => i !== slot && i >= da && casellaVuota(inv, i)).slice(0, quante);
}
export const casellaVuota = (inv, i) => !prova(() => inv.getItem(i), true);
export const avvisoCaselle = (nomi) => `§eBarra piena: svuota ${nomi.length} ${nomi.length > 1 ? 'caselle' : 'casella'} per ${nomi.join(' e ')}`;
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
