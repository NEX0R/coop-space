// Dino Genesis - ARMI: pistola, M16 e fucile da cecchino. Un sistema solo per tutte e tre.
// STATI: ogni arma in mano ha UN solo stato alla volta e si cambia solo con setState():
//   EQUIP (appena presa) -> IDLE o AIM (ferma, o ferma mirando) -> FIRE (un colpo, o fuoco continuo) -> IDLE/AIM
//   IDLE/AIM/FIRE -> RELOAD (cambio del caricatore) -> IDLE/AIM;   ultimo colpo o niente munizioni -> RECOVER -> RELOAD oppure IDLE/AIM
//   Gli stati a tempo hanno una scadenza ("fine"): finiscono sempre da soli. Cambiare oggetto, posarla, morire o uscire cancella tutto (posa).
//   La mira non e' uno stato che le altre azioni interrompono: e' l'oggetto stesso (versione "mirata"), quindi sparando e ricaricando resta accesa.
// COMANDI: solo i pulsanti sopra il salto (col touch) o i tasti del joystick (comandi.js). Toccare o tenere premuto lo schermo non fa niente.
// Le animazioni capiscono cosa succede dalla DURATA dell'attesa dell'oggetto (build/armi.py, build/fucile.py): sparo, carrello indietro, ricarica.
import { world, system } from '@minecraft/server';
import * as U from './util.js';
import { addormenta, inTorpore, nomeBersaglio } from './torpore.js';
import { LEGGERO, DARDO, PESANTE, NOMI as NOMI_TIPI, leggi, salva, riserva, scegli as scegliTra, riempi, matricola, copiaDati } from './caricatori.js';
import { senzaTocco, giuPremuto, registra, spiega } from './comandi.js';

const FACCE = { Up: [0, 1, 0, 'xz'], Down: [0, -1, 0, 'xz'], North: [0, 0, -1, 'xy'], South: [0, 0, 1, 'xy'], West: [-1, 0, 0, 'yz'], East: [1, 0, 0, 'yz'] };
/** ogni = tick fra un colpo e l'altro; segnali = tick di attesa che le animazioni riconoscono (tasto: col pulsante l'arma torna in mano fino a 0,164 s dopo il colpo, misurato sul telefono);
 *  inserito = tick in cui il caricatore pieno e' dentro; suoni = [tick, suono, volume, tono], a tempo con l'animazione; anticipo = quanto prima puo' arrivare il tocco successivo senza perdersi */
export const ARMI = {
  pistola: { nome: 'Pistola', mirata: 'pistola_mira', attesa: 'dino_pistola', tipi: [LEGGERO, DARDO], colpi: 12, danno: 8, portata: 48, ogni: 3, anticipo: 1, fov: 50, ricarica: 48, inserito: 26, tira: tiroLeggero,
    segnali: { colpo: 3, tasto: 5, vuota: 11, ultimo: 16 }, clic: [['random.click', 0.3, 1.6], ['random.click', 0.3, 1.3]],
    suoni: [[4, 'random.door_open', 0.4, 2], [9, 'random.click', 0.7, 1.2], [15, 'random.anvil_land', 0.08, 2], [26, 'random.click', 0.8, 0.8], [36, 'random.door_close', 0.6, 2]] },
  m16: { nome: 'M16', mirata: 'm16_mira', attesa: 'dino_m16', tipi: [LEGGERO, DARDO], colpi: 50, danno: 6, portata: 80, ogni: 2, anticipo: 0, fov: 45, raffica: true, ricarica: 60, inserito: 29, tira: tiroLeggero,
    segnali: { colpo: 3, tasto: 5, vuota: 11, ultimo: 16 }, clic: [['random.click', 0.3, 1.6], ['random.click', 0.3, 1.3]],
    suoni: [[9, 'random.click', 0.7, 1.1], [17, 'random.anvil_land', 0.1, 1.7], [29, 'random.click', 0.9, 0.7], [40, 'random.door_open', 0.5, 1.8], [45, 'random.door_close', 0.7, 1.8]] },
  // cecchino: 5 colpi, mezzo secondo fra uno e l'altro (otturatore), 2 secondi per il caricatore. La lente e' nel modello (build/fucile.py), qui c'e' solo lo zoom
  fucile_dardi: { nome: 'Fucile da cecchino', mirata: 'fucile_mira', attesa: 'dino_fucile', tipi: [DARDO, PESANTE], colpi: 5, danno: 20, portata: 96, ogni: 10, anticipo: 5, fov: 20, ricarica: 40, inserito: 22, tira: tiroCecchino,
    segnali: { colpo: 10, tasto: 10, ultimo: 10 }, clic: [['item.spyglass.use', 0.8, 1], ['item.spyglass.stop_using', 0.8, 1]],
    suoni: [[6, 'random.click', 0.7, 1], [11, 'random.anvil_land', 0.08, 1.8], [22, 'random.click', 0.9, 0.7], [27, 'random.door_open', 0.3, 2], [31, 'random.door_close', 0.5, 1.9]] },
};
const tipoArma = (id) => Object.keys(ARMI).find((k) => id === U.I(k) || id === U.I(ARMI[k].mirata));
const eMirata = (id) => Object.values(ARMI).some((a) => id === U.I(a.mirata));
const scegli = (p, s) => scegliTra(p, ARMI[s.arma].tipi, leggi(s.m).tipo);

// ---------------------------------------------------------------- stati
const ESTRAE = 6, RECUPERO = 10;                                      // tick
const stati = new Map();          // id giocatore -> { arma, m (matricola), slot, stato, d (dati dello stato), giro, mira, spara, ric, continuo (caselle dei pulsanti), mostra, avvisato, codici }
const mirano = new Set(), ultimoTasto = new Map();
export const stato = (p) => stati.get(p.id);
export const colpiIn = (p) => { const s = stati.get(p.id); return s ? leggi(s.m).n : 0; };
export const mirata = (p) => mirano.has(p.id);
const attesa = (p, a, t) => U.prova(() => p.startItemCooldown(a.attesa, t));
const riposo = (p) => (mirano.has(p.id) ? 'AIM' : 'IDLE');
const libera = (s) => s.stato === 'IDLE' || s.stato === 'AIM';

/** l'unico posto dove cambia lo stato: i dati dello stato vecchio spariscono con lui */
function setState(p, s, nuovo, dati = {}) {
  if (s.stato === 'RELOAD' && system.currentTick < s.d.fine) attesa(p, ARMI[s.arma], 1);       // ricarica interrotta: anche l'animazione si chiude
  s.stato = nuovo; s.d = { dal: system.currentTick, ...dati };
}
/** fine di EQUIP, FIRE, RECOVER: si torna fermi e, se nel frattempo e' stato chiesto altro, lo si fa adesso */
function concludi(p, s) {
  const { poi, sola } = s.d; setState(p, s, riposo(p));
  if (poi === 'ricarica') ricarica(p, sola); else if (poi === 'spara') spara(p);
}
function avanza(p, s) {
  const t = system.currentTick, a = ARMI[s.arma], d = s.d;
  if (s.stato === 'FIRE' && d.tenuto && !giuPremuto(p)) d.auto = false;                        // joystick: il fuoco continuo dura finche' tieni premuto
  if (s.stato === 'EQUIP' && t === d.dal + 5 && a.segnali.vuota && !leggi(s.m).n) attesa(p, a, a.segnali.vuota);      // presa in mano scarica: il carrello resta indietro
  if (s.stato === 'RELOAD' && !d.dentro && t >= d.inserito) { d.dentro = true; riempi(p, s.m, d.tipo, a.colpi); }
  if (libera(s)) { if (s.stato !== riposo(p)) setState(p, s, riposo(p)); return; }
  if (t < d.fine) return;
  if (s.stato === 'RELOAD') { s.mostra = t; setState(p, s, riposo(p)); }
  else if (s.stato === 'FIRE' && d.auto && !d.poi) spara(p, false, { auto: true, tenuto: d.tenuto });
  else concludi(p, s);
}

function conteggio(p, s) {
  const a = ARMI[s.arma], c = leggi(s.m), tipo = a.tipi.includes(c.tipo) ? c.tipo : a.tipi[0], via = [['Mira', s.mira], ['Spara', s.spara], ['Ricarica', s.ric], ...(a.raffica && !U.inSella.has(p.id) ? [['Auto', s.continuo]] : [])].filter(([, k]) => k === undefined).map(([n]) => n);
  const mancano = via.length && !s.avvisato && !senzaTocco(p) ? `\n${U.avvisoCaselle(via)}` : ''; s.avvisato = true;                   // una volta sola, appena presa in mano
  U.barra(p, `§f${a.nome}  §e${c.n}§7/${a.colpi} §f${NOMI_TIPI[tipo]}§7  (scorta ${riserva(p, tipo)})${mancano}`);
}

/** cambia il caricatore: vero se e' partito. Se l'arma si sta ancora muovendo parte appena ha finito */
export function ricarica(p, daSola = false) {
  const s = stati.get(p.id); if (!s || s.stato === 'RELOAD') return false;
  if (!libera(s)) { s.d.auto = false; s.d.poi = 'ricarica'; s.d.sola ??= daSola; return false; }
  const a = ARMI[s.arma], c = leggi(s.m), tipo = scegli(p, s), t = system.currentTick;
  if (!tipo) {
    if (!daSola || c.n === 0) U.barra(p, c.n ? `§eNessuna munizione di scorta: restano ${c.n} colpi.` : `§cNiente munizioni: servono ${a.tipi.map((x) => `§f${NOMI_TIPI[x]}`).join('§c o ')}§c.`);
    return false;
  }
  if (c.n >= a.colpi && tipo === c.tipo) { if (!daSola) U.barra(p, '§aIl caricatore e\' gia\' pieno.'); return false; }
  setState(p, s, 'RELOAD', { tipo, inserito: t + a.inserito, fine: t + a.ricarica }); s.mostra = 0;
  attesa(p, a, a.ricarica);
  const d = s.d;
  for (const [k, id, vol, tono] of a.suoni) system.runTimeout(() => { if (stati.get(p.id)?.d === d) U.prova(() => U.suono(p.dimension, id, p.location, vol, tono)); }, k);
  return true;
}

/** un colpo: vero se e' partito. tasto = colpo singolo (pulsante o grilletto); modo = fuoco continuo */
export function spara(p, tasto = true, modo = {}) {
  const s = stati.get(p.id), t = system.currentTick; if (!s || !(libera(s) || (s.stato === 'FIRE' && t >= s.d.fine))) return false;
  const a = ARMI[s.arma], c = leggi(s.m);
  if (c.n <= 0) {
    U.suono(p.dimension, 'random.click', p.location, 0.8, 1.6);
    setState(p, s, riposo(p)); if (!ricarica(p)) setState(p, s, 'RECOVER', { fine: t + RECUPERO });
    return false;
  }
  c.n -= 1; salva(s.m);
  attesa(p, a, !c.n ? a.segnali.ultimo : tasto ? a.segnali.tasto : a.segnali.colpo);
  if (c.n) setState(p, s, 'FIRE', { fine: t + a.ogni, ...modo }); else setState(p, s, 'RECOVER', { fine: t + RECUPERO, poi: 'ricarica', sola: true });      // finito il caricatore: si ricarica da sola
  s.mostra = t + 20;
  if (tasto) { s.giro = (s.giro % 3) + 1; caselle(p, s); }              // lo stesso colpo detto in un altro modo alle animazioni
  a.tira(p, a, c.tipo);
  return true;
}
/** tocco di Spara: se arriva un attimo prima che l'arma sia pronta il colpo parte appena puo' (non si perde) */
function tocco(p, s) {
  if (s.stato === 'FIRE' && s.d.auto) s.d.auto = false;                // durante il fuoco continuo: lo ferma
  else if (s.stato === 'EQUIP' || (s.stato === 'FIRE' && s.d.fine > system.currentTick)) { if (!s.d.poi && (s.stato === 'EQUIP' || s.d.fine - system.currentTick <= ARMI[s.arma].anticipo)) s.d.poi = 'spara'; }
  else spara(p);
}
/** AUTO: accende e spegne il fuoco continuo */
function continuo(p, s, tenuto = false) { if (s.stato === 'FIRE' && s.d.auto) s.d.auto = false; else spara(p, false, { auto: true, tenuto }); }

// ---------------------------------------------------------------- tiro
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

/** dove arriva il colpo: prima i blocchi (dagli occhi, quindi anche un muro a contatto lo ferma), poi gli esseri viventi che stanno davanti al blocco */
function traiettoria(p, portata) {
  const o = p.getHeadLocation(); let fine = portata, foro, blocco;
  const bh = U.prova(() => p.getBlockFromViewDirection({ maxDistance: portata, includeLiquidBlocks: false, includePassableBlocks: false }));
  if (bh?.block) {
    const b = blocco = { ...bh.block.location }, f = bh.faceLocation ?? { x: 0.5, y: 0.5, z: 0.5 }, n = FACCE[bh.face];
    fine = Math.hypot(b.x + f.x - o.x, b.y + f.y - o.y, b.z + f.z - o.z);
    if (n) foro = { id: `dino:foro_${n[3]}`, dove: { x: b.x + f.x + n[0] * 0.015, y: b.y + f.y + n[1] * 0.015, z: b.z + f.z + n[2] * 0.015 } };      // 1 cm fuori dalla faccia: il segno non si confonde col blocco
  }
  const bersagli = (U.prova(() => p.getEntitiesFromViewDirection({ maxDistance: portata }), []) ?? [])
    .filter((h) => h.entity?.isValid && h.entity.id !== p.id && !U.NON_BERSAGLI.has(h.entity.typeId) && h.distance <= fine).sort((x, y) => x.distance - y.distance);
  return { o, d: p.getViewDirection(), fine, foro, blocco, bersagli };
}
/** pistola e M16 */
function tiroLeggero(p, a, tipo) {
  const dim = p.dimension, dardo = tipo === DARDO, M16 = a.raffica, { o, d, fine: muro, foro, bersagli: [preso] } = traiettoria(p, a.portata), fine = preso ? preso.distance : muro;
  if (dardo) U.suono(dim, 'crossbow.shoot', p.location, M16 ? 0.7 : 1, 1.8);
  else { U.suono(dim, 'firework.blast', p.location, M16 ? 1 : 1.2, M16 ? 1 : 1.3); U.suono(dim, 'random.explode', p.location, 0.2, 2); }
  for (let s = 2; s < Math.min(fine, 30); s += M16 ? 5 : 2.5) U.fx(dim, 'dino:scia', { x: o.x + d.x * s, y: o.y + d.y * s - 0.08, z: o.z + d.z * s });   // poche particelle: a raffica sarebbero troppe
  if (preso) {
    const e = preso.entity;
    if (dardo) addormenta(e, inTorpore(e) ? undefined : p);
    else { U.fx(dim, 'minecraft:critical_hit_emitter', e.location); ferisci(e, p, a.danno); }
  } else if (foro) { U.suono(dim, 'random.click', foro.dove, 0.5, 2); U.fx(dim, foro.id, foro.dove); }
}
/** cecchino: il proiettile pesante attraversa tutti i mob in fila fino al primo blocco; il dardo si ferma sul primo. Volano a circa 16 blocchi per tick */
function tiroCecchino(p, a, tipo) {
  const dim = p.dimension, pesante = tipo === PESANTE, { o, d, fine: muro, foro, blocco, bersagli } = traiettoria(p, a.portata);
  const presi = pesante ? bersagli : bersagli.slice(0, 1), fine = presi.length && !pesante ? presi[0].distance : muro, cuori = a.danno / 2;
  for (const [id, vol, tono] of pesante ? [['firework.blast', 1.5, 0.6], ['random.explode', 0.35, 1.9]] : [['crossbow.shoot', 1.2, 1.5], ['random.bow', 0.6, 1.8]]) U.suono(dim, id, p.location, vol, tono);
  for (const [k, id, vol, tono] of [[3, 'random.door_open', 0.3, 2], [7, 'random.door_close', 0.4, 1.9]]) system.runTimeout(() => U.prova(() => U.suono(dim, id, p.location, vol, tono)), k);      // otturatore, a tempo con l'animazione
  for (let s = 1.2; s < fine; s += 1.1) {
    const q = { x: o.x + d.x * s, y: o.y + d.y * s - 0.08, z: o.z + d.z * s };
    system.runTimeout(() => U.fx(dim, 'dino:scia', q), Math.floor(s / 16));
  }
  for (const h of presi) system.runTimeout(() => {
    if (!h.entity.isValid) return;
    if (!pesante) { addormenta(h.entity, p); return; }
    const nome = nomeBersaglio(h.entity), dove = h.entity.location;
    ferisci(h.entity, p, a.danno);
    U.fx(dim, 'minecraft:critical_hit_emitter', dove);
    if (h === presi.at(-1)) U.barra(p, presi.length > 1 ? `§cColpiti §f${presi.length}§c in fila (-${cuori} cuori ciascuno)` : `§cColpito: §f${nome}§c (-${cuori} cuori)`);
  }, Math.floor(h.distance / 16));
  if ((pesante || !presi.length) && blocco) system.runTimeout(() => { U.suono(dim, 'random.click', blocco, 0.7, 2); if (foro) U.fx(dim, foro.id, foro.dove); }, Math.floor(fine / 16));      // segno nero: 5 secondi, poi sparisce da solo
}

// ---------------------------------------------------------------- pulsanti e mira
// I pulsanti stanno sopra quello del salto (RP/ui/hud_screen.json, build/tasti.py). Un tocco seleziona per un attimo la casella legata al pulsante: Bedrock non offre altro modo di avvisare lo script.
const COD = '§h§u', SOLO = COD + '§p', TASTI = ['mira', 'spara', 'ric', 'continuo'];
/** caselle dei pulsanti; la quarta (AUTO) solo per l'M16 e non in sella, dove in quel punto ci sono le abilita' del T-Rex. Col joystick nessuna */
function caselle(p, s) { [s.mira, s.spara, s.ric, s.continuo] = U.prendiCaselle(p, s.slot, senzaTocco(p) ? 0 : ARMI[s.arma].raffica && !U.inSella.has(p.id) ? 4 : 3, U.I(mirano.has(p.id) ? ARMI[s.arma].mirata : s.arma), s.giro); }
/** codici per l'interfaccia: pulsanti, caselle, mira accesa, ricarica, fuoco continuo. Scuri solo mentre cambia il caricatore o senza munizioni: riscriverli a ogni colpo farebbe perdere dei tocchi */
function codici(p, s) {
  const ferma = s.stato === 'RELOAD' || (!leggi(s.m).n && !scegli(p, s)), t = (k, n) => (n === undefined ? '' : `${COD}§${k}§${n}`);
  return `${t('m', s.mira)}${t('s', s.spara)}${t('q', s.ric)}${t('j', s.continuo)}${mirano.has(p.id) ? COD + '§a' : ''}${ferma ? COD + '§c' : ''}${s.stato === 'FIRE' && s.d.auto ? COD + '§v' : ''}§r`;
}
/** scambia l'arma della casella con la versione mirata o normale, tenendo nome e matricola */
function blocca(p, slot, si) {
  const inv = U.inventario(p), it = U.prova(() => inv.getItem(slot)), k = tipoArma(it?.typeId);
  if (!k || eMirata(it.typeId) === si) return;
  const n = U.oggetto(U.I(si ? ARMI[k].mirata : k)); if (!n) return;
  copiaDati(it, n);
  U.prova(() => inv.setItem(slot, n));
}
const cambiaMira = (p, s) => blocca(p, s.slot, !eMirata(U.prova(() => U.inventario(p).getItem(s.slot))?.typeId));
/** zoom e suono, quando in mano compare o sparisce la versione mirata */
function mira(p, a, si) {
  if (si === mirano.has(p.id)) return;
  if (si) mirano.add(p.id); else mirano.delete(p.id);
  U.prova(() => p.runCommand(si ? `camera @s fov_set ${a.fov} 0.15 linear` : 'camera @s fov_clear 0.15 linear'));
  const [id, vol, tono] = a.clic[si ? 0 : 1]; U.suono(p.dimension, id, p.location, vol, tono);
}
/** arma messa via: non resta niente di quello che stava facendo. Se il caricatore non era ancora entrato, le munizioni sono rimaste nell'inventario */
function posa(p, s) {
  setState(p, s, 'IDLE'); stati.delete(p.id); mira(p, ARMI[s.arma], false); blocca(p, s.slot, false);
  U.ridaiCaselle(p, s.slot); U.tasti.delete(p.id); if (!U.inSella.has(p.id)) U.barra(p, SOLO);
}
/** scritta sopra la barra: si riscrive solo se cambia qualcosa, o ogni 30 s (riscrivere di continuo farebbe perdere dei tocchi); i messaggi recenti restano leggibili */
function disegna(p, s) {
  const ora = system.currentTick, c = codici(p, s), u = U.scritta.get(p.id), nuovo = U.tasti.get(p.id) !== c; U.tasti.set(p.id, c);
  if (U.inSella.has(p.id)) return;
  if (s.mostra && ora >= s.mostra) { s.mostra = 0; conteggio(p, s); return; }
  if (!nuovo && ora - (u?.t ?? -9999) < U.RIPETI) return;
  const da = u?.da ?? u?.t, messaggio = u && u.testo !== SOLO && ora - da < 40;
  U.barra(p, messaggio ? u.testo : SOLO);
  if (messaggio) U.scritta.get(p.id).da = da;
}
/** pulsante premuto: la selezione torna all'arma e si esegue. Un tocco puo' arrivare due volte (dito giu' e dito su): vale una volta sola */
function premuto(p, s, tasto) {
  const ora = system.currentTick, chiave = `${p.id}|${tasto}`, passati = ora - (ultimoTasto.get(chiave) ?? -99); ultimoTasto.set(chiave, ora);
  U.prova(() => { p.selectedSlotIndex = s.slot; });
  if (tasto === 'mira') { if (passati > 12) cambiaMira(p, s); }
  else if (tasto === 'ric') { if (passati > 12) ricarica(p); }
  else if (tasto === 'continuo' || (ARMI[s.arma].raffica && s.continuo === undefined)) { if (passati > 4) continuo(p, s); }      // AUTO; M16 senza AUTO (in sella, inventario pieno): lo fa Spara
  else if (passati > 1) tocco(p, s);
}
// joystick e mouse (comandi.js): stessi comandi dei pulsanti, con l'arma che resta sempre in mano
registra((p, cosa) => {
  const s = stati.get(p.id); if (!s || p.selectedSlotIndex !== s.slot) return;
  if (cosa === 'mira') cambiaMira(p, s); else if (cosa === 'ric') ricarica(p);
  else if (ARMI[s.arma].raffica && giuPremuto(p)) continuo(p, s, true); else tocco(p, s);
});

system.runInterval(() => {
  const ora = system.currentTick;
  for (const [id, f] of ferite) applica(id, f);
  for (const p of U.giocatori()) {
    const scelto = p.selectedSlotIndex; let s = stati.get(p.id);
    if (s && U.inSella.has(p.id) && scelto < 4 && s.slot > 3) continue;               // abilita' del T-Rex: la selezione torna subito
    const tasto = !s || scelto === s.slot ? undefined : TASTI.find((k) => s[k] === scelto);
    if (tasto && tipoArma(U.prova(() => U.inventario(p).getItem(s.slot))?.typeId) === s.arma) { premuto(p, s, tasto); continue; }      // al prossimo giro l'arma e' di nuovo in mano: la mira non si chiude
    const id = U.prova(() => U.inMano(p))?.typeId, arma = tipoArma(id);
    if (ora % 10 === 0) for (let i = 0; i < 36; i++) if (i !== scelto) blocca(p, i, false);       // un'arma mirata spostata altrove torna normale
    const m = !arma ? undefined : s?.slot === scelto && s.arma === arma && ora % 10 ? s.m : matricola(p, scelto);
    if (s && (s.arma !== arma || s.slot !== scelto || s.m !== m)) { posa(p, s); s = undefined; }
    if (m === undefined) continue;
    if (!s) { s = { arma, m, slot: scelto, giro: 0, mostra: ora + 8 }; stati.set(p.id, s); setState(p, s, 'EQUIP', { fine: ora + Math.max(ESTRAE, ARMI[arma].ogni) }); }
    if (senzaTocco(p)) spiega(p);
    mira(p, ARMI[arma], eMirata(id));
    avanza(p, s);
    caselle(p, s);
    disegna(p, s);
  }
}, 1);

const azzera = (p) => { const s = p && stati.get(p.id); if (s) posa(p, s); };
world.afterEvents.entityDie.subscribe(({ deadEntity: p }) => { if (p?.typeId === 'minecraft:player') U.prova(() => azzera(p)); });
world.afterEvents.playerSpawn.subscribe(({ player: p }) => { azzera(p); U.ridisegna(p); });
world.afterEvents.playerDimensionChange.subscribe(({ player }) => U.ridisegna(player));
world.afterEvents.playerLeave.subscribe(({ playerId: id }) => { stati.delete(id); mirano.delete(id); for (const m of [U.tasti, U.scritta, U.inSella]) m.delete(id); for (const k of TASTI) ultimoTasto.delete(`${id}|${k}`); });
