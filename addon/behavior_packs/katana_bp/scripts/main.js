// Katana — script (API stabili @minecraft/server 2.0.0)
// Abilita' 1: FENDENTE ORIZZONTALE. Si lancia solo TENENDO PREMUTO (almeno 0,4 s) con la katana in mano:
// la lama va da destra a sinistra e la mezzaluna viene SCAGLIATA in avanti, colpendo i mob lungo la strada.
// Corsa con la katana: Velocita' V; con la katana (in mano o nel fodero) Salto IV.
// FODERO: la katana nella mano secondaria sta nel fodero; nella barra compaiono le icone delle 3 tecniche dell'iaido
// (come le abilita' della Sangue Immortale). Selezionarne una sfodera la katana nella mano destra; tenendo premuto
// parte la tecnica. La combo dell'attacco normale (3 colpi) e' tutta lato client (Molang).
import { world, system, EntityDamageCause, EasingType, EquipmentSlot, ItemStack } from '@minecraft/server';

const KATANE = new Set(['katana:katana_ferro', 'katana:katana_sole', 'katana:katana_sole_desta',
  'katana:katana_sole_ali', 'katana:katana_sole_desta_ali']);
// versioni della katana del sole: _desta = Risveglio acceso, _ali = ali di fuoco aperte (anche insieme)
const SOLI = new Set(['katana:katana_sole', 'katana:katana_sole_desta', 'katana:katana_sole_ali', 'katana:katana_sole_desta_ali']);
const idSole = (desta, ali) => 'katana:katana_sole' + (desta ? '_desta' : '') + (ali ? '_ali' : '');
// la katana del sole RISVEGLIATA e' un oggetto a parte: cosi' anche il disegno (occhi luminosi) sa che e' accesa
const SOLE = 'katana:katana_sole', DESTA = 'katana:katana_sole_desta', GEMMA = 'katana:gemma_sole';
// ordine delle icone nella barra: Kiriage, Seichuto, Chiburi, Fendente (4a), Kamae = guardia (5a)
const TECNICHE = { 'katana:tecnica_kiriage': 'kiriage', 'katana:tecnica_seichuto': 'seichuto', 'katana:tecnica_chiburi': 'chiburi',
  'katana:tecnica_fendente': 'fendente', 'katana:tecnica_kamae': 'kamae', 'katana:tecnica_tatsumaki': 'tatsumaki',
  'katana:tecnica_shingan': 'shingan', 'katana:tecnica_kabutowari': 'kabutowari',
  'katana:tecnica_risveglio': 'risveglio', 'katana:tecnica_ali': 'ali' };   // il Risveglio c'e' solo con la katana del sole
const NOMI = { fendente: 'Fendente orizzontale', kiriage: 'Kiriage', seichuto: 'Seichuto', chiburi: 'Chiburi', kamae: 'Kamae (guardia)', tatsumaki: 'Tatsumaki', shingan: 'Shingan', kabutowari: 'Kabutowari', risveglio: 'Risveglio', ali: 'Ali di fuoco' };
// il fendente spacca il bambu' (che cade come oggetto) e il vetro (che si rompe e basta)
const BAMBU = new Set(['minecraft:bamboo', 'minecraft:bamboo_sapling']);
const VETRO = /glass/;
const NON_BERSAGLI = new Set(['minecraft:item', 'minecraft:xp_orb', 'minecraft:arrow', 'minecraft:thrown_trident',
  'minecraft:snowball', 'minecraft:egg', 'minecraft:ender_pearl', 'minecraft:fireworks_rocket', 'minecraft:painting',
  'minecraft:armor_stand', 'minecraft:leash_knot', 'minecraft:lightning_bolt', 'minecraft:area_effect_cloud',
  'katana:scia', 'minecraft:player', 'minecraft:npc', 'minecraft:tripod_camera',
  'minecraft:wind_charge_projectile', 'minecraft:breeze_wind_charge_projectile']);   // le tecniche non colpiscono i giocatori
// blocchi che la scia attraversa (erba alta, fiori, foglie...): si ferma solo contro i blocchi pieni
const ATTRAVERSABILI = /grass|fern|flower|sapling|bush|vine|torch|snow_layer|carpet|rail|button|lever|pressure_plate|sign|banner|dandelion|poppy|tulip|orchid|allium|bluet|daisy|cornflower|lily|rose|peony|lilac|sunflower|seagrass|kelp|leaves|web|wheat|carrots|potatoes|beetroot|sugar_cane|mushroom|light_block|structure_void|reeds|pitcher|torchflower|petals/;

// regole del fendente (vedi SPECIFICA.md)
const F = {
  danno: 10, ricaricaTick: 0,   // nessun tempo di ricarica (Giovanni, 30/11): solo il costo in Respiro
  tenutaTick: 8,        // quanto tenere premuto prima che parta (0,4 s): il tocco veloce non lo lancia
  tickLancio: 4,        // la scia parte quando la lama passa davanti (animazione: 0,21 s)
  velocita: 1.0,        // blocchi per tick
  durata: 16,           // tick di volo = 16 blocchi
  raggio: 1.9,          // mezza larghezza della mezzaluna (in orizzontale)
  altezza: 1.5,
};
const RESPIRO = { max: 1000, costoFendente: 25, ricaricaOgni: 4, ricarica: 5 };   // +5 ogni 4 tick = pieno in 40 s
const CORSA = { livello: 4, durata: 10, ogni: 5 };                    // amplifier 4 = Velocita' V
const SALTO = { livello: 3, durata: 30, ogni: 10 };                    // amplifier 3 = Salto IV
// tecniche: danni, ricarica (tick) e Respiro
const T = {
  kiriage: { danno: 8, raggio: 3.5, mezzoArco: 60, ricarica: 0, costo: 20 },
  seichuto: { danno: 9, ricarica: 0, costo: 30, slancio: 2.4,
    // GETTO D'ARIA: largo 1 blocco, dritto dove guardi, colpisce prima dello scatto e sbalza di ~5 blocchi
    getto: { velocita: 2.5, durata: 6, raggio: 0.9, altezza: 1.6, spinta: 0.7, alza: 0.35 } },
  chiburi: { ricarica: 0, costo: 80, forza: 9, durataForza: 2400 },   // Forza X (amplifier 9) per 2 minuti, 80 Respiro una volta
  kamae: { resistenza: 9 },
  // TATSUMAKI: giravolta (2 colpi d'aria intorno) e katana nel terreno con l'onda d'urto che allontana di ~20 blocchi
  tatsumaki: { ricarica: 0, costo: 60, durata: 200, ogni: 10, raggioVortice: 6, dannoVortice: 4, raggioOnda: 10,
               dannoOnda: 10, spintaOnda: 2.2, alzaOnda: 0.65 },   // tromba d'aria 10 s, 4 danni ogni 0,5 s                                             // Resistenza X: nessun danno, costo 0
};

const ricarica = new Map();   // id giocatore -> tick in cui puo' rilanciare
const respiro = new Map();    // id giocatore -> Respiro 0..100
const pressioni = new Map();  // id giocatore -> tick in cui ha cominciato a tenere premuto
const lanciati = new Set();   // giocatori che hanno gia' lanciato in questa pressione

const prova = (f) => { try { return f(); } catch { return undefined; } };
const inMano = (p) => prova(() => p.getComponent('minecraft:equippable').getEquipment(EquipmentSlot.Mainhand));
const inFodero = (p) => KATANE.has(prova(() => p.getComponent('minecraft:equippable').getEquipment(EquipmentSlot.Offhand))?.typeId);
const tecnica = (p) => TECNICHE[inMano(p)?.typeId];
/** c'e' una lama nella mano destra: la katana, oppure una tecnica con la katana nel fodero (sfoderata) */
const haKatana = (p) => KATANE.has(inMano(p)?.typeId) || (!!tecnica(p) && inFodero(p));
const resp = (p) => respiro.get(p.id) ?? RESPIRO.max;
/** la katana del SOLE e' in mano o nel fodero */
const manoTipo = (p, slot) => prova(() => p.getComponent('minecraft:equippable').getEquipment(slot)?.typeId);
const conSole = (p) => SOLI.has(manoTipo(p, EquipmentSlot.Mainhand)) || SOLI.has(manoTipo(p, EquipmentSlot.Offhand));
/** Risveglio acceso: la katana del sole risvegliata e' in mano o nel fodero */
const conVersione = (p, pezzo) => [EquipmentSlot.Mainhand, EquipmentSlot.Offhand].some((s) => SOLI.has(manoTipo(p, s)) && manoTipo(p, s).includes(pezzo));
const risvegliato = (p) => conVersione(p, '_desta');
const aliAperte = (p) => conVersione(p, '_ali');
const VENTO = (p) => (p && conSole(p) ? 'katana:vento_sole' : 'katana:vento');
/** suono della katana (sounds/katana, sintetizzati da build/suoni.py) */
const suono = (p, nome, dove, opz) => prova(() => p.dimension.playSound('katana.' + nome, dove ?? p.location, opz ?? { volume: 1.0 }));
/** respiro concentrato prima di una tecnica; col sole anche il ruggito del fuoco */
const respira = (p) => { suono(p, 'respiro'); if (conSole(p)) system.runTimeout(() => { if (p.isValid) suono(p, 'fuoco'); }, 6); };
/** particella col nome giusto: con la katana del sole la versione infuocata */
const PART = (p, nome) => 'katana:' + nome + (conSole(p) ? '_sole' : '');

// EFFETTI SENZA ROVINARE QUELLI DEL GIOCO: se il giocatore ha gia' un effetto vanilla (pozione, faro, mela d'oro...)
// - piu' forte o uguale e piu' lungo: si lascia stare il suo;
// - piu' debole: si salva, si mette il nostro e, quando il nostro finisce, il suo torna con il tempo che gli restava.
const salvati = new Map();   // id giocatore -> { tipo: { amp, fine } }
const nostri = new Map();    // id giocatore + tipo -> tick in cui finisce l'ultimo effetto messo dalla katana
function effetto(p, tipo, durata, amp) {
  const ora = system.currentTick, k = p.id + tipo;
  const e = prova(() => p.getEffect(tipo));
  const nostro = e && Math.abs((nostri.get(k) ?? -99) - (ora + e.duration)) <= 2;   // l'effetto attivo l'ha messo la katana
  if (e && nostro && e.amplifier > amp) return;                       // c'e' gia' un nostro piu' forte (es. la Kamae)
  if (e && !nostro) {
    if (e.amplifier > amp) return;                                   // il suo e' piu' forte: si lascia
    if (e.amplifier === amp && e.duration >= durata) return;          // uguale e piu' lungo: si lascia
    if (e.amplifier < amp && e.duration > durata + 2) {               // piu' debole ma lungo: si salva e poi torna
      const m = salvati.get(p.id) ?? {};
      if (!m[tipo]) m[tipo] = { amp: e.amplifier, fine: ora + e.duration };
      salvati.set(p.id, m);
    }
  }
  prova(() => p.addEffect(tipo, durata, { amplifier: amp, showParticles: false }));
  nostri.set(k, ora + durata);
}
function ripristina(p) {
  const m = salvati.get(p.id);
  if (!m) return;
  for (const tipo of Object.keys(m)) {
    if (prova(() => p.getEffect(tipo))) continue;                      // il nostro e' ancora attivo
    const resta = m[tipo].fine - system.currentTick;
    if (resta > 0) prova(() => p.addEffect(tipo, resta, { amplifier: m[tipo].amp }));
    delete m[tipo];
  }
  if (!Object.keys(m).length) salvati.delete(p.id);
}
// alla morte gli effetti spariscono anche nel gioco normale: niente da ripristinare
world.afterEvents.entityDie.subscribe((ev) => { if (ev.deadEntity?.typeId === 'minecraft:player') salvati.delete(ev.deadEntity.id); });

/** i colpi della katana NON toccano: giocatori, animali addomesticati (i tuoi lupi, gatti, cavalli...), quello che cavalchi,
 *  barche, carrelli e oggetti (famiglia "inanimate"), PNG */
function bersaglio(mob, p) {
  if (!mob?.isValid || mob.id === p.id || NON_BERSAGLI.has(mob.typeId)) return false;
  if (prova(() => mob.getComponent('minecraft:is_tamed'))) return false;
  if (prova(() => mob.getComponent('minecraft:type_family').hasTypeFamily('inanimate'))) return false;
  if (prova(() => p.getComponent('minecraft:riding')?.entityRidingOn?.id) === mob.id) return false;
  return true;
}
/** in avventura e spettatore il fendente non rompe blocchi (come il gioco normale) */
const puoRompere = (p) => !/adventure|spectator/i.test(String(prova(() => p.getGameMode()) ?? ''));

/** gradi di imbardata e beccheggio come li usa il modello (stesse formule del tridente in volo della Nettuno) */
function yawPitch(v) {
  const h = Math.hypot(v.x, v.z);
  return { yaw: Math.atan2(-v.x, v.z) * 180 / Math.PI, pitch: Math.max(-90, Math.min(90, -Math.atan2(v.y, h) * 180 / Math.PI)) };
}

/** true se in quel punto c'e' un blocco pieno che ferma la scia */
function bloccoPieno(dim, pos) {
  const b = prova(() => dim.getBlock({ x: Math.floor(pos.x), y: Math.floor(pos.y), z: Math.floor(pos.z) }));
  if (!b) return true;                       // fuori dal mondo caricato: la scia si ferma
  if (prova(() => b.isAir) || prova(() => b.isLiquid)) return false;
  return !ATTRAVERSABILI.test(b.typeId);
}

/** telecamera cinematica: SPENTA di default (faceva sembrare che il personaggio girasse su se stesso).
 *  Si accende con /scriptevent katana:camera on */
function cinematica(p) {
  if (prova(() => p.getDynamicProperty('katana:camera')) !== true) return;
  const v = prova(() => p.getViewDirection()) ?? { x: 0, y: 0, z: 1 };
  const l = Math.hypot(v.x, v.z) || 1;
  const d = { x: v.x / l, z: v.z / l }, r = { x: -d.z, z: d.x };
  const pos = p.location, petto = { x: pos.x, y: pos.y + 1.2, z: pos.z };
  const punto = (dx, dy, df) => ({ x: pos.x + r.x * dx + d.x * df, y: pos.y + dy, z: pos.z + r.z * dx + d.z * df });
  const cam = (loc, t, tipo) => prova(() => p.camera.setCamera('minecraft:free',
    { location: loc, facingLocation: petto, easeOptions: { easeTime: t, easeType: tipo } }));
  cam(punto(2.4, 1.7, 2.2), 0.25, EasingType.OutSine);
  system.runTimeout(() => { if (p.isValid) cam(punto(-2.6, 1.4, 2.0), 0.4, EasingType.InOutSine); }, 5);
  system.runTimeout(() => { if (p.isValid) prova(() => p.camera.clear()); }, 21);
}

/** lungo tutta la larghezza della mezzaluna: il bambu' viene tagliato e cade come oggetto, il vetro si rompe e basta */
function tagliaBlocchi(dim, pos, v) {
  const l = Math.hypot(v.x, v.z) || 1, r = { x: -v.z / l, z: v.x / l };
  const visti = new Set();
  for (const lat of [-1.6, -0.8, 0, 0.8, 1.6]) for (const dy of [0, -0.9]) {
    const q = { x: Math.floor(pos.x + r.x * lat), y: Math.floor(pos.y + dy), z: Math.floor(pos.z + r.z * lat) };
    const k = q.x + ',' + q.y + ',' + q.z;
    if (visti.has(k)) continue;
    visti.add(k);
    const b = prova(() => dim.getBlock(q));
    const t = b && prova(() => b.typeId);
    if (!t) continue;
    const centro = { x: q.x + 0.5, y: q.y + 0.5, z: q.z + 0.5 };
    if (BAMBU.has(t)) {
      prova(() => b.setType('minecraft:air'));               // il bambu' sopra cade da solo (come quando lo rompi)
      prova(() => dim.spawnItem(new ItemStack('minecraft:bamboo', 1), centro));
      prova(() => dim.playSound('block.bamboo.break', centro, { volume: 0.8 }));
    } else if (VETRO.test(t)) {
      prova(() => b.setType('minecraft:air'));               // il vetro non lascia niente
      prova(() => dim.playSound('random.glass', centro, { volume: 0.9 }));
    }
  }
}

// se il mondo si chiude mentre una scia vola, al rientro sarebbe rimasta li' per sempre: si tolgono le scie orfane
const scieAttive = new Set();
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    for (const s of prova(() => p.dimension.getEntities({ type: 'katana:scia', location: p.location, maxDistance: 128 })) ?? []) {
      if (!scieAttive.has(s.id)) prova(() => s.remove());
    }
  }
}, 100);

/** la mezzaluna SCAGLIATA: parte davanti al petto e vola dritta dove guarda il giocatore, colpendo i mob che incontra */
function scia(p) {
  const dim = p.dimension;
  const v = prova(() => p.getViewDirection()) ?? { x: 0, y: 0, z: 1 };
  const { yaw, pitch } = yawPitch(v);
  const testa = prova(() => p.getHeadLocation()) ?? { x: p.location.x, y: p.location.y + 1.62, z: p.location.z };
  let pos = { x: testa.x + v.x, y: testa.y - 0.45 + v.y, z: testa.z + v.z };
  if (bloccoPieno(dim, pos)) return;
  const e = prova(() => dim.spawnEntity('katana:scia', pos));
  if (!e) return;
  scieAttive.add(e.id);
  prova(() => e.setProperty('katana:imbardata', yaw));
  prova(() => e.setProperty('katana:beccheggio', pitch));
  if (conSole(p)) prova(() => e.setProperty('katana:sole', true));     // mezzaluna dorata
  prova(() => e.teleport(pos, { rotation: { x: 0, y: 0 } }));

  const colpiti = new Set();
  let tick = 0;
  const fine = () => { scieAttive.delete(e.id); prova(() => e.remove()); system.clearRun(giro); };
  const giro = system.runInterval(() => {
    if (!e.isValid || !p.isValid || tick >= F.durata) { fine(); return; }
    tick++;
    pos = { x: pos.x + v.x * F.velocita, y: pos.y + v.y * F.velocita, z: pos.z + v.z * F.velocita };
    if (puoRompere(p)) tagliaBlocchi(dim, pos, v);
    if (bloccoPieno(dim, pos)) {                             // contro un muro: sbuffo di vento e sparisce
      for (let i = 0; i < 3; i++) prova(() => dim.spawnParticle(VENTO(p), pos));
      fine();
      return;
    }
    prova(() => e.teleport(pos, { rotation: { x: 0, y: 0 } }));
    const vicini = prova(() => dim.getEntities({ location: pos, maxDistance: F.raggio + 1 })) ?? [];
    for (const mob of vicini) {
      if (colpiti.has(mob.id) || !bersaglio(mob, p)) continue;
      const dx = mob.location.x - pos.x, dz = mob.location.z - pos.z;
      const dy = mob.location.y + 0.8 - pos.y;              // circa il centro del mob
      if (Math.hypot(dx, dz) > F.raggio || Math.abs(dy) > F.altezza) continue;
      const ok = prova(() => mob.applyDamage(F.danno, { cause: EntityDamageCause.entityAttack, damagingEntity: p }));
      if (!ok) continue;
      colpiti.add(mob.id);                                   // ogni mob al massimo una volta per fendente
      prova(() => mob.applyKnockback({ x: v.x * 0.6, z: v.z * 0.6 }, 0.25));
      prova(() => dim.spawnParticle('minecraft:critical_hit_emitter', { x: mob.location.x, y: mob.location.y + 1, z: mob.location.z }));
    }
  }, 1);
}

function fendente(p) {
  const ora = system.currentTick;
  if ((ricarica.get(p.id) ?? 0) > ora) return;
  if (resp(p) < RESPIRO.costoFendente) {
    prova(() => p.onScreenDisplay.setActionBar('§7Fiato corto: aspetta che il §bRespiro§7 si ricarichi'));
    return;
  }
  ricarica.set(p.id, ora + F.ricaricaTick);
  respiro.set(p.id, resp(p) - RESPIRO.costoFendente);

  prova(() => p.playAnimation('animation.katana.fendente', { blendOutTime: 0.15 }));
  cinematica(p);
  respira(p);
  system.runTimeout(() => { if (p.isValid) suono(p, 'fendente'); }, 2);
  system.runTimeout(() => { if (p.isValid) scia(p); }, F.tickLancio);
  // spostamento d'aria davanti, mentre la lama passa
  system.runTimeout(() => {
    if (!p.isValid) return;
    const v = prova(() => p.getViewDirection()), t = prova(() => p.getHeadLocation());
    if (!v || !t) return;
    for (let n = 0; n < 3; n++) {
      const k = 1 + n * 0.6;
      prova(() => p.dimension.spawnParticle(VENTO(p), { x: t.x + v.x * k, y: t.y - 0.4 + v.y * k, z: t.z + v.z * k }));
    }
    suono(p, 'taglio', p.location, { volume: 0.7, pitch: 1.1 });
  }, F.tickLancio);
}

/** mob davanti al giocatore entro raggio e arco (gradi) */
function davanti(p, raggio, mezzoArco) {
  const v = prova(() => p.getViewDirection()) ?? { x: 0, y: 0, z: 1 };
  const l = Math.hypot(v.x, v.z) || 1, d = { x: v.x / l, z: v.z / l };
  const cosMax = Math.cos(mezzoArco * Math.PI / 180);
  const out = [];
  for (const e of prova(() => p.dimension.getEntities({ location: p.location, maxDistance: raggio + 1 })) ?? []) {
    if (!bersaglio(e, p)) continue;
    const dx = e.location.x - p.location.x, dz = e.location.z - p.location.z, dy = e.location.y - p.location.y;
    const dist = Math.hypot(dx, dz);
    if (dist > raggio || Math.abs(dy) > 2.5) continue;
    if (dist > 0.4 && (dx * d.x + dz * d.z) / dist < cosMax) continue;
    out.push({ e, dx, dz, dist });
  }
  return { d, lista: out };
}

/** prepara una tecnica: ricarica, Respiro e animazione. false se non si puo' */
function avvia(p, nome) {
  const ora = system.currentTick, chiave = p.id + nome;
  if ((ricarica.get(chiave) ?? 0) > ora) return false;
  if (resp(p) < T[nome].costo) {
    prova(() => p.onScreenDisplay.setActionBar('§7Fiato corto: aspetta che il §bRespiro§7 si ricarichi'));
    return false;
  }
  ricarica.set(chiave, ora + T[nome].ricarica);
  respiro.set(p.id, resp(p) - T[nome].costo);
  prova(() => p.playAnimation('animation.katana.' + nome, { blendOutTime: 0.15 }));
  respira(p);
  return true;
}

/** KIRIAGE, il fulmine: taglio dal basso a sinistra all'alto a destra; i mob davanti volano in alto */
function kiriage(p) {
  if (!avvia(p, 'kiriage')) return;
  system.runTimeout(() => { if (p.isValid) suono(p, 'kiriage'); }, 3);
  system.runTimeout(() => {
    if (!p.isValid) return;
    for (const { e, dx, dz, dist } of davanti(p, T.kiriage.raggio, T.kiriage.mezzoArco).lista) {
      if (!prova(() => e.applyDamage(T.kiriage.danno, { cause: EntityDamageCause.entityAttack, damagingEntity: p }))) continue;
      const n = dist || 1;
      prova(() => e.applyKnockback({ x: dx / n * 0.3, z: dz / n * 0.3 }, 0.95));     // lanciato in alto
      prova(() => p.dimension.spawnParticle('minecraft:critical_hit_emitter', { x: e.location.x, y: e.location.y + 1, z: e.location.z }));
    }

    const t = prova(() => p.getHeadLocation()), v = prova(() => p.getViewDirection());
    if (t && v) for (let k = 1; k <= 3; k++) prova(() => p.dimension.spawnParticle(VENTO(p), { x: t.x + v.x * k, y: t.y - 0.8 + k * 0.4, z: t.z + v.z * k }));
  }, 5);
}

/** getto d'aria dell'affondo: parte dalla punta e vola dritto (2,5 blocchi/tick, 15 blocchi), largo 1 blocco.
 *  Ogni mob che incontra (una volta sola) prende il danno ed e' sbalzato di ~5 blocchi nella direzione del getto */
function gettoAria(p, colpiti) {
  const G = T.seichuto.getto, dim = p.dimension;
  const v = prova(() => p.getViewDirection()) ?? { x: 0, y: 0, z: 1 };
  const l = Math.hypot(v.x, v.z) || 1, dir = { x: v.x / l, z: v.z / l };
  const t = prova(() => p.getHeadLocation()) ?? { x: p.location.x, y: p.location.y + 1.62, z: p.location.z };
  let pos = { x: t.x + v.x * 0.8, y: t.y - 0.5 + v.y * 0.8, z: t.z + v.z * 0.8 };
  prova(() => dim.playSound('mob.breeze.shoot', p.location, { pitch: 1.2, volume: 0.9 }));
  let tick = 0;
  const giro = system.runInterval(() => {
    if (!p.isValid || tick++ >= G.durata) { system.clearRun(giro); return; }
    pos = { x: pos.x + v.x * G.velocita, y: pos.y + v.y * G.velocita, z: pos.z + v.z * G.velocita };
    if (bloccoPieno(dim, pos)) {                                     // contro un muro: sbuffo e finisce
      prova(() => dim.spawnParticle('minecraft:wind_explosion_emitter', pos));
      for (let i = 0; i < 3; i++) prova(() => dim.spawnParticle(VENTO(p), pos));
      system.clearRun(giro);
      return;
    }
    // il getto: un tubo di vento (centro + anello) lungo la strada
    prova(() => dim.spawnParticle(VENTO(p), pos));
    for (let a = 0; a < 4; a++) {
      const ang = a * Math.PI / 2 + tick * 0.6;
      prova(() => dim.spawnParticle(VENTO(p), { x: pos.x - dir.z * Math.cos(ang) * 0.4, y: pos.y + Math.sin(ang) * 0.4, z: pos.z + dir.x * Math.cos(ang) * 0.4 }));
    }
    for (const mob of prova(() => dim.getEntities({ location: pos, maxDistance: G.raggio + 1.5 })) ?? []) {
      if (colpiti.has(mob.id) || !bersaglio(mob, p)) continue;
      const dx = mob.location.x - pos.x, dz = mob.location.z - pos.z, dy = mob.location.y + 0.8 - pos.y;
      if (Math.hypot(dx, dz) > G.raggio + 0.4 || Math.abs(dy) > G.altezza) continue;
      colpiti.add(mob.id);
      prova(() => mob.applyDamage(T.seichuto.danno, { cause: EntityDamageCause.entityAttack, damagingEntity: p }));
      prova(() => mob.applyKnockback({ x: dir.x * G.spinta, z: dir.z * G.spinta }, G.alza));   // sbalzato di ~5 blocchi
      prova(() => dim.spawnParticle('minecraft:wind_explosion_emitter', { x: mob.location.x, y: mob.location.y + 1, z: mob.location.z }));
      prova(() => dim.playSound('mob.breeze.wind_burst', mob.location, { volume: 0.8 }));
    }
  }, 1);
}

/** SEICHUTO, l'affondo: prima parte il GETTO D'ARIA dalla punta (colpisce e sbalza di 5 blocchi), poi lo scatto
 *  in avanti con la punta tesa colpisce chi e' rimasto davanti */
function seichuto(p) {
  if (!avvia(p, 'seichuto')) return;
  system.runTimeout(() => { if (p.isValid) suono(p, 'affondo'); }, 3);
  const colpiti = new Set();
  // getto e scatto escono INSIEME, quando la lama va avanti (affondo a 0,15 s); il getto e' piu' veloce dello
  // scatto (2,5 contro 2,4 blocchi/tick) e parte davanti alla punta, quindi colpisce sempre per primo
  system.runTimeout(() => {
    if (!p.isValid) return;
    gettoAria(p, colpiti);
    const v = prova(() => p.getViewDirection()) ?? { x: 0, y: 0, z: 1 };
    const l = Math.hypot(v.x, v.z) || 1;
    prova(() => p.applyKnockback({ x: v.x / l * T.seichuto.slancio, z: v.z / l * T.seichuto.slancio }, 0.15));
  }, 3);
  for (let k = 4; k <= 10; k++) system.runTimeout(() => {
    if (!p.isValid) return;
    for (const { e, dx, dz, dist } of davanti(p, 2.2, 40).lista) {
      if (colpiti.has(e.id)) continue;
      if (!prova(() => e.applyDamage(T.seichuto.danno, { cause: EntityDamageCause.entityAttack, damagingEntity: p }))) continue;
      colpiti.add(e.id);
      const n = dist || 1;
      const G = T.seichuto.getto;
      prova(() => e.applyKnockback({ x: dx / n * G.spinta, z: dz / n * G.spinta }, G.alza));   // anche qui ~5 blocchi
      prova(() => p.dimension.spawnParticle('minecraft:critical_hit_emitter', { x: e.location.x, y: e.location.y + 1, z: e.location.z }));
    }
  }, k);
}

/** TATSUMAKI, il vortice: posizione da samurai, poi 10 s di giravolta che diventa una TROMBA D'ARIA (risucchia,
 *  solleva e ferisce i mob vicini; il giocatore puo' muoversi e la tromba lo segue), infine la katana conficcata nel
 *  terreno: l'onda d'urto allontana i mob di circa 20 blocchi (spinta 2,2 / 0,65, vedi la stima in SPECIFICA.md) */
const trombe = new Map();   // id giocatore -> id del giro (una tromba alla volta)
function tatsumaki(p) {
  if (trombe.has(p.id)) return;
  if (!avvia(p, 'tatsumaki')) return;
  const C = T.tatsumaki, dim = p.dimension;
  system.runTimeout(() => { if (p.isValid) suono(p, 'fendente', p.location, { pitch: 0.8 }); }, 8);
  const verso = (dx, dz) => { const n = Math.hypot(dx, dz) || 1; return { x: dx / n, z: dz / n }; };
  let t = 0;
  const fineTromba = (stacca) => {
    system.clearRun(trombe.get(p.id)); trombe.delete(p.id);
    if (stacca) { prova(() => p.playAnimation('animation.katana.kamae_fine', { controller: 'katana_tatsumaki', blendOutTime: 0.2 })); return; }
    prova(() => p.playAnimation('animation.katana.tatsumaki_fine', { controller: 'katana_tatsumaki', blendOutTime: 0.15 }));
    system.runTimeout(() => { if (p.isValid) ondaUrto(p); }, 5);      // la lama entra nel terreno a 0,25 s
  };
  trombe.set(p.id, system.runInterval(() => {
    if (!p.isValid) { system.clearRun(trombe.get(p.id)); trombe.delete(p.id); return; }
    t++;
    if (t === 8) prova(() => p.playAnimation('animation.katana.tatsumaki_vortice', { controller: 'katana_tatsumaki', blendOutTime: 0.1 }));
    if (t < 8) return;
    if (!haKatana(p)) { fineTromba(true); return; }                      // tolta la katana: la tromba si spegne
    if (t >= 8 + C.durata) { fineTromba(false); return; }
    const l = p.location;
    // la tromba d'aria: spirale che sale allargandosi (particella katana:tromba, alta ~6 blocchi) + polvere alla base
    if (t % 2 === 0) prova(() => dim.spawnParticle(PART(p, 'tromba'), { x: l.x, y: l.y + 0.1, z: l.z }));
    if (t % 6 === 0) prova(() => dim.spawnParticle(VENTO(p), { x: l.x, y: l.y + 0.2, z: l.z }));
    if ((t - 8) % 38 === 0) { suono(p, 'vortice', l); if (conSole(p)) suono(p, 'fuoco', l, { volume: 0.7 }); }   // ululato (2 s)
    if (t % C.ogni !== 0) return;
    // ogni mezzo secondo: i mob vicini vengono risucchiati, fatti girare, sollevati e feriti dall'aria
    for (const e of prova(() => dim.getEntities({ location: l, maxDistance: C.raggioVortice + 1 })) ?? []) {
      if (!bersaglio(e, p)) continue;
      const dx = e.location.x - l.x, dz = e.location.z - l.z;
      if (Math.hypot(dx, dz) > C.raggioVortice || Math.abs(e.location.y - l.y) > 5) continue;
      prova(() => e.applyDamage(C.dannoVortice, { cause: EntityDamageCause.entityAttack, damagingEntity: p }));
      const d = verso(dx, dz), giro = { x: -d.z, z: d.x };             // verso il centro + di lato (gira)
      prova(() => e.applyKnockback({ x: -d.x * 0.25 + giro.x * 0.45, z: -d.z * 0.25 + giro.z * 0.45 }, 0.32));
    }
  }, 1));
}

/** katana conficcata nel terreno: ONDA D'URTO che scaglia i mob a ~20 blocchi */
function ondaUrto(p) {
  const C = T.tatsumaki, dim = p.dimension, l = p.location;
  suono(p, 'onda', l);
  prova(() => dim.playSound('mob.breeze.wind_burst', l, { pitch: 0.6, volume: 1.0 }));
  if (conSole(p)) suono(p, 'fuoco', l);
  prova(() => p.runCommand('camerashake add @s 0.5 0.4 positional'));
  prova(() => dim.spawnParticle('minecraft:wind_explosion_emitter', { x: l.x, y: l.y + 0.3, z: l.z }));
  // anello che si allarga a terra fino a ~10 blocchi (katana:onda), e un secondo piu' debole subito dopo
  const onda = PART(p, 'onda');
  prova(() => dim.spawnParticle(onda, { x: l.x, y: l.y + 0.15, z: l.z }));
  system.runTimeout(() => prova(() => dim.spawnParticle(onda, { x: l.x, y: l.y + 0.5, z: l.z })), 3);
  for (let k = 0; k < 4; k++) prova(() => dim.spawnParticle(VENTO(p), { x: l.x, y: l.y + 0.3, z: l.z }));
  for (const e of prova(() => dim.getEntities({ location: l, maxDistance: C.raggioOnda + 1 })) ?? []) {
    if (!bersaglio(e, p)) continue;
    const dx = e.location.x - l.x, dz = e.location.z - l.z;
    if (Math.hypot(dx, dz) > C.raggioOnda || Math.abs(e.location.y - l.y) > 6) continue;
    prova(() => e.applyDamage(C.dannoOnda, { cause: EntityDamageCause.entityExplosion, damagingEntity: p }));
    const n = Math.hypot(dx, dz) || 1;
    prova(() => e.applyKnockback({ x: dx / n * C.spintaOnda, z: dz / n * C.spintaOnda }, C.alzaOnda));   // ~20 blocchi
  }
}

/** CHIBURI, pulire la lama: scatto secco verso il basso e mano al fodero; costa 80 Respiro e dà Forza X per 2 minuti */
function chiburi(p) {
  if (!avvia(p, 'chiburi')) return;
  system.runTimeout(() => {
    if (!p.isValid) return;
    suono(p, 'chiburi');
    const t = prova(() => p.getHeadLocation());
    if (t) for (let k = 0; k < 4; k++) prova(() => p.dimension.spawnParticle(VENTO(p), { x: t.x, y: t.y - 0.9, z: t.z }));
  }, 6);
  system.runTimeout(() => {
    if (!p.isValid) return;
    effetto(p, 'strength', T.chiburi.durataForza, T.chiburi.forza);
    prova(() => p.onScreenDisplay.setActionBar('§cChiburi§7: lama pulita, §6Forza X§7 per 2 minuti'));
  }, 13);
}

/** lancia la tecnica legata a cosa c'e' in mano (la katana da sola = Fendente orizzontale) */
function tecnicaInMano(p) {
  const t = tecnica(p);
  if (!t || t === 'fendente') { fendente(p); return; }
  if (['kamae', 'shingan', 'kabutowari', 'risveglio', 'ali'].includes(t)) return;   // partono appena si preme
  if (!inFodero(p)) {
    prova(() => p.onScreenDisplay.setActionBar('§7Metti la §fkatana§7 nella mano secondaria (nel fodero) per usare le tecniche'));
    return;
  }
  ({ kiriage, seichuto, chiburi, tatsumaki })[t](p);
}

// KAMAE, la guardia (chudan): finche' si tiene premuto il giocatore sta fermo con la lama dritta e la punta verso
// l'avversario, ha Resistenza X (nessun danno) e non puo' essere spostato. Non costa Respiro.
const guardie = new Map();   // id giocatore -> punto in cui e' fermo
function iniziaKamae(p) {
  if (guardie.has(p.id)) return;
  guardie.set(p.id, { x: p.location.x, y: p.location.y, z: p.location.z });
  prova(() => p.playAnimation('animation.katana.kamae', { controller: 'katana_kamae', blendOutTime: 0.2 }));
  suono(p, 'guardia');
  tieniKamae(p);
}
function tieniKamae(p) {
  effetto(p, 'resistance', 10, T.kamae.resistenza);
  effetto(p, 'slowness', 10, 255);
  const a = guardie.get(p.id);
  const l = p.location;
  if (prova(() => p.getComponent('minecraft:riding'))) return;          // a cavallo/in barca non lo si teletrasporta
  if (a && Math.hypot(l.x - a.x, l.z - a.z) + Math.abs(l.y - a.y) > 0.25) prova(() => p.teleport(a));   // immobile
}
function fineKamae(p) {
  if (!guardie.delete(p.id)) return;
  prova(() => p.playAnimation('animation.katana.kamae_fine', { controller: 'katana_kamae', blendOutTime: 0.2 }));
  // la lentezza della guardia finisce da sola in mezzo secondo (removeEffect toglierebbe anche una lentezza vanilla)
}

// SHINGAN, l'occhio del cuore: finche' si tiene premuto la visuale fa lo zoom (come il cannocchiale) e ogni mostro
// entro 48 blocchi ha un SEGNO rosso acceso: riquadro della sua misura + etichetta col nome e la distanza, che in
// Bedrock si vede anche attraverso i blocchi. Non costa Respiro. (Bedrock non ha l'effetto Bagliore: vedi build.py)
const SG = { raggio: 48, fov: 30, segno: 'katana:segno' };
// misure dei mostri (larghezza, altezza in blocchi); gli altri 0,6 x 1,95
const MISURE = { creeper: [0.6, 1.7], spider: [1.4, 0.9], cave_spider: [0.7, 0.5], enderman: [0.6, 2.9], slime: [1.0, 1.0],
  magma_cube: [1.0, 1.0], ghast: [4.0, 4.0], phantom: [0.9, 0.5], guardian: [0.85, 0.85], elder_guardian: [2.0, 2.0],
  silverfish: [0.4, 0.3], endermite: [0.4, 0.3], ravager: [1.95, 2.2], hoglin: [1.4, 1.4], zoglin: [1.4, 1.4],
  warden: [0.9, 2.9], vex: [0.4, 0.8], wither: [1.0, 3.0], wither_skeleton: [0.7, 2.4], shulker: [1.0, 1.0],
  blaze: [0.6, 1.8], breeze: [0.6, 1.8], ender_dragon: [8.0, 4.0], piglin_brute: [0.6, 1.95], creaking: [0.9, 2.7] };
const sguardi = new Map();   // id giocatore -> Map(id mostro -> segno)
const segniAttivi = new Set();
const misura = (e) => MISURE[e.typeId.replace('minecraft:', '')] ?? [0.6, 1.95];
function zoom(p, fov) {
  if (fov) {
    prova(() => p.camera.setFov({ fov, easeOptions: { easeTime: 0.25, easeType: EasingType.OutSine } }));
    prova(() => p.runCommand('camera @s fov_set ' + fov + ' 0.25 out_sine'));
  } else {
    prova(() => p.camera.setFov());
    prova(() => p.runCommand('camera @s fov_clear 0.2 in_out_sine'));
  }
}
function iniziaShingan(p) {
  if (sguardi.has(p.id)) return;
  sguardi.set(p.id, new Map());
  zoom(p, SG.fov);
  prova(() => p.dimension.playSound('item.spyglass.use', p.location, { volume: 1.0 }));
  tieniShingan(p, 0);
}
function tieniShingan(p, ora) {
  const segni = sguardi.get(p.id);
  if (!segni) return;
  if (ora % 5 === 0) {                                            // ogni 1/4 di secondo: nuovi mostri e mostri persi
    const visti = new Set();
    for (const e of prova(() => p.dimension.getEntities({ location: p.location, maxDistance: SG.raggio, families: ['monster'] })) ?? []) {
      if (!e.isValid || e.typeId === SG.segno) continue;
      visti.add(e.id);
      if (segni.has(e.id)) continue;
      const [w, h] = misura(e);
      const s = prova(() => p.dimension.spawnEntity(SG.segno, { x: e.location.x, y: e.location.y + h, z: e.location.z }));
      if (!s) continue;
      prova(() => s.setProperty('katana:larghezza', w));
      prova(() => s.setProperty('katana:altezza', h));
      segni.set(e.id, { s, e, h });
      segniAttivi.add(s.id);
    }
    for (const [id, g] of segni) if (!visti.has(id)) { segniAttivi.delete(g.s.id); prova(() => g.s.remove()); segni.delete(id); }
  }
  // ogni tick: il segno segue il suo mostro; l'etichetta dice nome e distanza
  for (const [id, g] of segni) {
    if (!g.e.isValid || !g.s.isValid) { segniAttivi.delete(g.s.id); prova(() => g.s.remove()); segni.delete(id); continue; }
    const l = g.e.location;
    prova(() => g.s.teleport({ x: l.x, y: l.y + g.h, z: l.z }));
    if (ora % 5 === 0) {
      const d = Math.round(Math.hypot(l.x - p.location.x, l.y - p.location.y, l.z - p.location.z));
      prova(() => { g.s.nameTag = '§c§l▼ ' + NOMI_MOB(g.e.typeId) + ' §r§c' + d + ' m'; });
    }
  }
  if (ora % 5 === 0) prova(() => p.onScreenDisplay.setActionBar('§cShingan§7: §c' + segni.size + (segni.size === 1 ? ' nemico' : ' nemici') + '§7 entro ' + SG.raggio + ' blocchi'));
}
function fineShingan(p) {
  const segni = sguardi.get(p.id);
  if (!segni) return;
  for (const g of segni.values()) { segniAttivi.delete(g.s.id); prova(() => g.s.remove()); }
  sguardi.delete(p.id);
  zoom(p, 0);
}
// segni rimasti nel mondo (mondo chiuso mentre si guardava): si tolgono
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    for (const s of prova(() => p.dimension.getEntities({ type: SG.segno, location: p.location, maxDistance: 128 })) ?? []) {
      if (!segniAttivi.has(s.id)) prova(() => s.remove());
    }
  }
}, 100);

// KABUTOWARI, lo spacca-elmi. Si tiene premuto: si apre lo sguardo dello Shingan (mostri in rosso). Il mostro che si
// FISSA per 5 s diventa AZZURRO ed e' il bersaglio: da li' il personaggio fa tutto da solo. Corre verso di lui, a 5
// blocchi fa un balzo, si capovolge (come "Dinnerbone") e scende girando come col tridente con Risacca, con la punta
// in giu', INSEGUENDO il bersaglio, e lo colpisce in testa; quando la lama tocca terra parte l'onda d'urto (Tatsumaki).
const KB = { fissa: 100, perdono: 6, costo: 50, distBalzo: 5, corsa: 0.55, balzoSu: 1.0, balzoAvanti: 0.45,
  velocita: 1.1, danno: 40, maxCorsa: 160, maxVolo: 80 };
const assalti = new Map();   // id giocatore -> { fase, e, s, h, t }
const lame = new Map();      // id giocatore -> aveva una lama in mano al tick prima (suoni del fodero)
const mire = new Map();      // id giocatore -> { id, inizio, ultimo }
const animKabuto = (p, nome) => prova(() => p.playAnimation('animation.katana.' + nome, { controller: 'katana_kabuto', blendOutTime: 0.1 }));

function iniziaKabuto(p) {
  if (assalti.has(p.id)) return;
  mire.delete(p.id);
  iniziaShingan(p);
}
/** finche' si fissa un mostro segnato: 5 s e diventa il bersaglio (azzurro) */
function mira(p, ora) {
  const segni = sguardi.get(p.id);
  if (!segni) return;
  let guardato;
  for (const h of prova(() => p.getEntitiesFromViewDirection({ maxDistance: SG.raggio })) ?? []) {
    if (h.entity?.typeId === SG.segno) continue;
    if (segni.has(h.entity?.id)) { guardato = h.entity; break; }
  }
  const m = mire.get(p.id);
  if (guardato) {
    if (!m || m.id !== guardato.id) mire.set(p.id, { id: guardato.id, inizio: ora, ultimo: ora });
    else m.ultimo = ora;
  } else if (m && ora - m.ultimo > KB.perdono) mire.delete(p.id);
  const mm = mire.get(p.id);
  if (!mm) return;
  const passati = ora - mm.inizio;
  if (ora % 5 === 0) {
    const pieni = Math.min(10, Math.floor(passati / KB.fissa * 10));
    prova(() => p.onScreenDisplay.setActionBar('§bKabutowari§7: fissa il bersaglio §b' + '▮'.repeat(pieni) + '§8' + '▮'.repeat(10 - pieni) +
      ' §f' + Math.max(0, (KB.fissa - passati) / 20).toFixed(1) + ' s'));
  }
  if (passati < KB.fissa) return;
  // BERSAGLIO SCELTO
  if (resp(p) < KB.costo) { prova(() => p.onScreenDisplay.setActionBar('§7Fiato corto: aspetta che il §bRespiro§7 si ricarichi')); mire.delete(p.id); return; }
  respiro.set(p.id, resp(p) - KB.costo);
  const g = segni.get(mm.id);
  segni.delete(mm.id);                                   // il suo segno non viene tolto con gli altri
  mire.delete(p.id);
  fineShingan(p);
  prova(() => g.s.setProperty('katana:scelto', true));
  prova(() => { g.s.nameTag = '§b§l◆ ' + NOMI_MOB(g.e.typeId) + ' ◆'; });
  suono(p, 'mira');
  system.runTimeout(() => { if (p.isValid) respira(p); }, 8);
  prova(() => p.onScreenDisplay.setActionBar('§bBersaglio scelto: §f' + NOMI_MOB(g.e.typeId)));
  assalti.set(p.id, { fase: 'corsa', e: g.e, s: g.s, h: g.h, t: 0 });
  animKabuto(p, 'kabuto_corsa');
}
function fineAssalto(p, anim) {
  const a = assalti.get(p.id);
  if (!a) return;
  assalti.delete(p.id);
  segniAttivi.delete(a.s.id);
  prova(() => a.s.remove());
  animKabuto(p, anim ?? 'kamae_fine');
}
/** ogni tick: corsa -> balzo -> volo a trapano che insegue -> colpo in testa -> atterraggio con onda d'urto */
function passoAssalto(p) {
  const a = assalti.get(p.id);
  a.t++;
  effetto(p, 'resistance', 10, 4);                       // niente danni (anche da caduta) durante l'assalto
  const e = a.e;
  if (a.fase !== 'atterra' && (!e.isValid || !haKatana(p))) { fineAssalto(p); return; }
  if (e.isValid && a.s.isValid) prova(() => a.s.teleport({ x: e.location.x, y: e.location.y + a.h, z: e.location.z }));
  const l = p.location;
  const testa = e.isValid ? { x: e.location.x, y: e.location.y + a.h + 0.1, z: e.location.z } : l;
  const dx = testa.x - l.x, dz = testa.z - l.z, dist = Math.hypot(dx, dz) || 0.001;
  const vy = prova(() => p.getVelocity().y) ?? 0;
  if (a.fase === 'corsa') {
    if (a.t > KB.maxCorsa) { fineAssalto(p); return; }
    if (dist > KB.distBalzo) {
      // corre da solo verso il bersaglio; davanti a un gradino salta
      const d = { x: dx / dist, z: dz / dist };
      const davantiB = prova(() => p.dimension.getBlock({ x: Math.floor(l.x + d.x * 0.8), y: Math.floor(l.y + 0.2), z: Math.floor(l.z + d.z * 0.8) }));
      const gradino = davantiB && !prova(() => davantiB.isAir) && !prova(() => davantiB.isLiquid) && prova(() => p.isOnGround);
      prova(() => p.applyKnockback({ x: d.x * KB.corsa, z: d.z * KB.corsa }, gradino ? 0.45 : vy));
      if (a.t % 4 === 0) prova(() => p.dimension.spawnParticle(VENTO(p), { x: l.x, y: l.y + 0.2, z: l.z }));
      return;
    }
    // BALZO
    a.fase = 'volo'; a.t = 0;
    animKabuto(p, 'kabuto_balzo');
    suono(p, 'balzo', l);
    prova(() => p.applyKnockback({ x: dx / dist * KB.balzoAvanti, z: dz / dist * KB.balzoAvanti }, KB.balzoSu));
    return;
  }
  if (a.fase === 'volo') {
    if (a.t === 7) animKabuto(p, 'kabuto_trapano');
    if (a.t >= 7 && (a.t - 7) % 20 === 0) suono(p, 'trapano', l);
    // scia a spirale del trapano (come la Risacca)
    for (let k = 0; k < 3; k++) {
      const ang = a.t * 1.6 + k * 2.094;
      prova(() => p.dimension.spawnParticle(VENTO(p), { x: l.x + Math.cos(ang) * 0.7, y: l.y + 0.9, z: l.z + Math.sin(ang) * 0.7 }));
    }
    const dy = testa.y - l.y, d3 = Math.hypot(dx, dy, dz);
    if (d3 < 1.3 || a.t > KB.maxVolo) {
      // COLPO IN TESTA
      if (e.isValid && d3 < 2.5) {
        prova(() => e.applyDamage(KB.danno, { cause: EntityDamageCause.entityAttack, damagingEntity: p }));
        prova(() => p.dimension.spawnParticle('minecraft:critical_hit_emitter', testa));
        suono(p, 'taglio', testa, { volume: 1.0, pitch: 0.8 });
      }
      a.fase = 'atterra'; a.t = 0;
      prova(() => p.applyKnockback({ x: 0, z: 0 }, -1.2));           // giu' fino al terreno
      return;
    }
    if (vy > 0.05 && a.t < 12) {                                   // in salita: segue solo di lato
      prova(() => p.applyKnockback({ x: dx / dist * Math.min(0.6, dist / 6), z: dz / dist * Math.min(0.6, dist / 6) }, vy));
      return;
    }
    // in discesa: punta dritta sulla testa del bersaglio, anche se si sposta
    const k = Math.min(KB.velocita, d3) / d3;
    prova(() => p.applyKnockback({ x: dx * k, z: dz * k }, dy * k));
    return;
  }
  // atterra: appena tocca terra la lama entra nel terreno -> onda d'urto
  if (prova(() => p.isOnGround) || a.t > 30) {
    fineAssalto(p, 'kabuto_atterra');
    ondaUrto(p);
  }
}

// KATANA DEL SOLE all'INCUDINE: con la Gemma elementale del Sole in una mano e la katana di ferro nell'altra si tocca
// un'incudine (l'incudine non si apre): la gemma viene consumata e la katana diventa la Katana del Sole (incantesimi e
// nome restano).
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  if (!/anvil/.test(ev.block?.typeId ?? '')) return;
  if (ev.isFirstEvent === false) return;
  const p = ev.player;
  const eq = prova(() => p.getComponent('minecraft:equippable'));
  const m = prova(() => eq.getEquipment(EquipmentSlot.Mainhand)), o = prova(() => eq.getEquipment(EquipmentSlot.Offhand));
  const coppia = (m?.typeId === GEMMA && o?.typeId === 'katana:katana_ferro') || (o?.typeId === GEMMA && m?.typeId === 'katana:katana_ferro');
  if (!coppia) return;
  ev.cancel = true;
  const b = ev.block.location;
  system.run(() => forgiaSole(p, { x: b.x + 0.5, y: b.y + 1, z: b.z + 0.5 }));
});
function forgiaSole(p, sopra) {
  const eq = prova(() => p.getComponent('minecraft:equippable'));
  if (!eq) return;
  let slotK = EquipmentSlot.Offhand, slotG = EquipmentSlot.Mainhand;
  if (prova(() => eq.getEquipment(EquipmentSlot.Mainhand)?.typeId) === 'katana:katana_ferro') { slotK = EquipmentSlot.Mainhand; slotG = EquipmentSlot.Offhand; }
  const k = prova(() => eq.getEquipment(slotK)), g = prova(() => eq.getEquipment(slotG));
  if (k?.typeId !== 'katana:katana_ferro' || g?.typeId !== GEMMA) return;
  const nuova = new ItemStack(SOLE, 1);
  prova(() => { if (k.nameTag) nuova.nameTag = k.nameTag; });
  prova(() => nuova.getComponent('minecraft:enchantable').addEnchantments(k.getComponent('minecraft:enchantable').getEnchantments()));
  prova(() => eq.setEquipment(slotK, nuova));
  if (g.amount > 1) { g.amount -= 1; prova(() => eq.setEquipment(slotG, g)); } else prova(() => eq.setEquipment(slotG, undefined));
  const dim = p.dimension;
  prova(() => dim.playSound('random.anvil_use', sopra, { volume: 1.0, pitch: 0.8 }));
  suono(p, 'forgia', sopra);
  for (let t = 0; t < 30; t += 3) system.runTimeout(() => {
    for (let n = 0; n < 4; n++) prova(() => dim.spawnParticle('katana:vento_sole', { x: sopra.x + (Math.random() - 0.5), y: sopra.y + Math.random(), z: sopra.z + (Math.random() - 0.5) }));
    prova(() => dim.spawnParticle('minecraft:lava_particle', sopra));
  }, t);
  prova(() => p.sendMessage('§6La Gemma elementale del Sole si fonde con la lama: §lKatana del Sole§r§6!'));
}

// EFFETTI DEL SOLE, infiniti finche' la katana del sole e' in mano o nel fodero: Salute extra X (+20 cuori),
// Resistenza al fuoco, Visione notturna, Forza V, Rigenerazione II. Quando la si toglie spariscono (e le pozioni che
// c'erano prima tornano: vedi effetto/ripristina).
const EFFETTI_SOLE = [['health_boost', 9], ['fire_resistance', 0], ['night_vision', 0], ['strength', 4], ['regeneration', 1]];
const INFINITO = 20000000;
function effettiSole(p) {
  if (risvegliato(p)) {
    for (const [tipo, amp] of EFFETTI_SOLE) {
      const e = prova(() => p.getEffect(tipo));
      if (e && e.duration > INFINITO / 2 && e.amplifier >= amp) continue;        // c'e' gia' il nostro
      if (e && e.amplifier > amp) continue;                                     // uno piu' forte (es. Chiburi)
      if (e && e.duration <= INFINITO / 2) {                                    // pozione piu' debole: si salva
        const m = salvati.get(p.id) ?? {};
        if (!m[tipo]) m[tipo] = { amp: e.amplifier, fine: system.currentTick + e.duration };
        salvati.set(p.id, m);
      }
      prova(() => p.addEffect(tipo, INFINITO, { amplifier: amp, showParticles: false }));
    }
  } else {
    for (const [tipo] of EFFETTI_SOLE) {
      const e = prova(() => p.getEffect(tipo));
      if (e && e.duration > INFINITO / 2) prova(() => p.removeEffect(tipo));   // solo i nostri (le pozioni non durano tanto)
    }
  }
}
// RISVEGLIO DEL SOLE (9a icona, solo con la katana del sole nel fodero): un tocco lo accende, un altro lo spegne.
// Acceso: la katana diventa "risvegliata" (oggetto katana_sole_desta: il disegno accende gli occhi), gli EFFETTI DEL
// SOLE restano finche' non lo si spegne (senza bollicine delle pozioni) e un'AURA arancio-dorata avvolge il corpo.
const risvegli = new Map();   // id giocatore -> id del giro della trasformazione in corso
const fasciAttivi = new Set();
/** nebbia dorata (cielo dorato) per i giocatori entro 48 blocchi */
function cieloDorato(dim, l, livello) {
  for (const q of world.getAllPlayers()) {
    if (q.dimension.id !== dim.id || Math.hypot(q.location.x - l.x, q.location.z - l.z) > 48) continue;
    if (livello) prova(() => q.runCommand('fog @s push katana:' + livello + ' katana_risveglio'));
    else prova(() => q.runCommand('fog @s remove katana_risveglio'));
  }
}
// fasci rimasti nel mondo (mondo chiuso durante il Risveglio): si tolgono
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    for (const s of prova(() => p.dimension.getEntities({ type: 'katana:fascio', location: p.location, maxDistance: 128 })) ?? []) {
      if (!fasciAttivi.has(s.id)) prova(() => s.remove());
    }
  }
}, 100);
const CLIMAX = 270;           // 13,5 s: l'esplosione del tema (build/musica.py, CLIMAX = 13.5)
const FASCIO_PRIMA = 120;     // il fascio arriva 6 s prima dell'esplosione e resta 6 s dopo
const DOPO = 200;             // la scena continua 10 s dopo l'esplosione (finale del tema)
const HUD = ['hotbar', 'health', 'hunger', 'armor', 'air_bubbles', 'status_effects', 'crosshair', 'paperdoll', 'item_text', 'tooltips', 'progress_bar'];
/** visuale cinematografica: punto a 'dist' blocchi in direzione 'ang' (gradi, dallo sguardo iniziale) e alto 'h' */
function inquadra(p, base, avanti, ang, dist, h, mira, tempo) {
  const a = Math.atan2(avanti.z, avanti.x) + ang * Math.PI / 180;
  const loc = { x: base.x + Math.cos(a) * dist, y: base.y + h, z: base.z + Math.sin(a) * dist };
  prova(() => p.camera.setCamera('minecraft:free', { location: loc, facingLocation: mira,
    easeOptions: { easeTime: tempo, easeType: EasingType.InOutSine } }));
}
function scena(p, attiva) {
  for (const h of HUD) prova(() => p.runCommand('hud @s ' + (attiva ? 'hide ' : 'reset ') + h));
  if (!attiva) prova(() => p.camera.clear());
}
/** cambia la katana del sole nel fodero tra normale e risvegliata (nome e incantesimi restano) */
function scambiaSole(p, accesa, ali) {
  const eq = prova(() => p.getComponent('minecraft:equippable'));
  const k = prova(() => eq.getEquipment(EquipmentSlot.Offhand));
  if (!SOLI.has(k?.typeId)) return false;
  if (accesa === undefined) accesa = k.typeId.includes('_desta');
  if (ali === undefined) ali = k.typeId.endsWith('_ali');
  const nuova = new ItemStack(idSole(accesa, ali), 1);
  prova(() => { if (k.nameTag) nuova.nameTag = k.nameTag; });
  prova(() => nuova.getComponent('minecraft:enchantable').addEnchantments(k.getComponent('minecraft:enchantable').getEnchantments()));
  prova(() => eq.setEquipment(EquipmentSlot.Offhand, nuova));
  return true;
}
function cambiaRisveglio(p) {
  const k = manoTipo(p, EquipmentSlot.Offhand);
  if (!SOLI.has(k)) {
    prova(() => p.onScreenDisplay.setActionBar('§7Il §6Risveglio§7 si usa con la §6Katana del Sole§7 nel fodero'));
    return;
  }
  if (risvegli.has(p.id)) return;                          // trasformazione gia' in corso
  if (k.includes('_desta')) {                              // SPEGNERE: subito
    scambiaSole(p, false);
    prova(() => p.dimension.playSound('beacon.deactivate', p.location, { pitch: 1.2, volume: 1.0 }));
    prova(() => p.onScreenDisplay.setActionBar('§7Risveglio spento'));
    system.run(() => effettiSole(p));
    return;
  }
  // ACCENDERE: la trasformazione dura quanto la salita del tema; all'esplosione scatta il Risveglio.
  // La visuale si stacca dal giocatore e si allontana per far vedere tutta la scena (fascio, cielo, onda).
  suono(p, 'risveglio_tema', p.location, { volume: 1.0 });
  const base = { ...p.location };
  const v0 = prova(() => p.getViewDirection()) ?? { x: 0, y: 0, z: 1 };
  const l0 = Math.hypot(v0.x, v0.z) || 1, avanti = { x: v0.x / l0, z: v0.z / l0 };
  const testa = { x: base.x, y: base.y + 1.6, z: base.z };
  scena(p, true);
  inquadra(p, base, avanti, 180, 4.5, 2.2, testa, 0.01);                    // alle spalle
  inquadra(p, base, avanti, 130, 5.5, 2.4, testa, 4.0);                     // gira piano intorno
  let t = 0;
  risvegli.set(p.id, system.runInterval(() => {
    t++;
    const kk = manoTipo(p, EquipmentSlot.Offhand);
    if (!p.isValid || (t < CLIMAX && !(SOLI.has(kk) && !kk.includes('_desta')))) {      // tolta la katana: annullata
      system.clearRun(risvegli.get(p.id)); risvegli.delete(p.id);
      if (p.isValid) { cieloDorato(p.dimension, p.location, null); scena(p, false); }
      return;
    }
    effetto(p, 'slowness', 10, 255);                                      // fermo durante la scena
    if (t === 80) inquadra(p, base, avanti, 60, 7.5, 3.2, testa, 3.5);       // dall'altro lato, piu' lontano
    if (t === CLIMAX - FASCIO_PRIMA - 10) inquadra(p, base, avanti, 25, 21, 7, { x: base.x, y: base.y + 13, z: base.z }, 4.0);   // via, lontano: tutto il fascio e il cielo
    if (t === CLIMAX + 90) inquadra(p, base, avanti, -20, 6.5, 0.6, { x: base.x, y: base.y + 2.4, z: base.z }, 2.0);  // dal basso verso di lui
    if (t === CLIMAX + 160) inquadra(p, base, avanti, -70, 9, 4, testa, 2.0);
    if (t >= CLIMAX + DOPO) {                                                 // fine della scena
      system.clearRun(risvegli.get(p.id)); risvegli.delete(p.id);
      scena(p, false);
      return;
    }
    if (t > CLIMAX) {                                                         // dopo l'esplosione: aura forte
      if (t % 2 === 0) prova(() => p.dimension.spawnParticle('katana:aura_sole', { x: p.location.x, y: p.location.y + 0.9, z: p.location.z }));
      return;
    }
    const l = p.location, dim = p.dimension, f = t / CLIMAX;              // f: quanto manca all'esplosione (0 -> 1)
    if (t < CLIMAX) {
      if (t % Math.max(1, Math.round(4 - 3 * f)) === 0) prova(() => dim.spawnParticle('katana:aura_sole', { x: l.x, y: l.y + 0.9, z: l.z }));
      if (t % 12 === 0) {                                  // anelli di fuoco che salgono dai piedi
        const r = 1.6 - f * 0.6, n = 10;
        for (let a = 0; a < n; a++) {
          const ang = a * 2 * Math.PI / n + t * 0.2;
          prova(() => dim.spawnParticle('katana:vento_sole', { x: l.x + Math.cos(ang) * r, y: l.y + 0.1 + (t % 36) / 18, z: l.z + Math.sin(ang) * r }));
        }
      }
      if (t > 60 && t % 20 === 0) prova(() => p.runCommand('camerashake add @s ' + (0.05 + 0.25 * f).toFixed(2) + ' 1.0 positional'));
      if (t === 20) prova(() => p.onScreenDisplay.setActionBar('§6Il sole dentro la lama si sta risvegliando...'));
      if (t === 60) cieloDorato(dim, l, 'cielo_dorato_1');                 // l'aria comincia a farsi d'oro
      if (t === CLIMAX - FASCIO_PRIMA) {                                    // il fascio scende dal cielo, sottile, e cresce
        const fa = prova(() => dim.spawnEntity('katana:fascio', { x: l.x, y: l.y - 0.5, z: l.z }));
        if (fa) {
          fasciAttivi.add(fa.id);
          system.runTimeout(() => { fasciAttivi.delete(fa.id); prova(() => fa.remove()); }, 2 * FASCIO_PRIMA + 14);
        }
        suono(p, 'fuoco', l);
      }
      if (t === 150) prova(() => p.onScreenDisplay.setActionBar('§6§lLa luce cresce...'));
      return;
    }
    // ESPLOSIONE: Risveglio acceso (la scena continua fino a CLIMAX + DOPO)
    scambiaSole(p, true);
    suono(p, 'risveglio', l);
    cieloDorato(dim, l, 'cielo_dorato');                                    // cielo d'oro pieno
    system.runTimeout(() => cieloDorato(dim, l, null), DOPO);               // a fine scena torna normale
    prova(() => p.camera.fade({ fadeTime: { fadeInTime: 0.05, holdTime: 0.1, fadeOutTime: 0.7 },
      fadeColor: { red: 1.0, green: 0.82, blue: 0.4 } }));                  // lampo dorato
    prova(() => p.onScreenDisplay.setTitle('§6§lRISVEGLIO DEL SOLE', { subtitle: '§eLa luce del sole ti scorre dentro',
      fadeInDuration: 4, stayDuration: 60, fadeOutDuration: 25 }));
    prova(() => p.runCommand('camerashake add @s 0.7 0.9 positional'));
    prova(() => dim.spawnParticle('katana:onda_sole', { x: l.x, y: l.y + 0.15, z: l.z }));
    for (let n = 0; n < 20; n++) prova(() => dim.spawnParticle('katana:aura_sole', { x: l.x, y: l.y + 0.9, z: l.z }));
    for (let h = 0; h < 14; h++) system.runTimeout(() => {               // colonna di fuoco verso il cielo
      for (let n = 0; n < 3; n++) prova(() => dim.spawnParticle('katana:vento_sole', { x: l.x, y: l.y + h * 1.4, z: l.z }));
    }, Math.floor(h / 2));
    for (const e of prova(() => dim.getEntities({ location: l, maxDistance: 8, families: ['monster'] })) ?? []) {
      const dx = e.location.x - l.x, dz = e.location.z - l.z, n = Math.hypot(dx, dz) || 1;
      prova(() => e.applyKnockback({ x: dx / n * 1.0, z: dz / n * 1.0 }, 0.45));   // l'esplosione respinge i mostri
    }
    system.run(() => effettiSole(p));
  }, 1));
}
// ALI DI FUOCO (10a icona, solo con la katana del sole nel fodero): un tocco le apre, un altro le chiude.
// Con le ali aperte si VOLA come con le elitre: si salta e, appena si e' in aria, si plana nella direzione dello
// sguardo a velocita' normale; TENENDO PREMUTO IL SALTO si va 3 volte piu' veloci. Atterrando non ci si fa male.
const ALI = { velocita: 0.8, turbo: 3, morbidezza: 0.3, decollo: 4 };
const voli = new Map();      // id giocatore -> tick passati in aria
function cambiaAli(p) {
  const k = manoTipo(p, EquipmentSlot.Offhand);
  if (!SOLI.has(k)) {
    prova(() => p.onScreenDisplay.setActionBar('§7Le §cAli di fuoco§7 si usano con la §6Katana del Sole§7 nel fodero'));
    return;
  }
  const apri = !k.endsWith('_ali');
  scambiaSole(p, undefined, apri);
  const l = p.location;
  if (apri) {
    suono(p, 'fuoco', l, { volume: 1.0, pitch: 0.8 });
    suono(p, 'balzo', l, { volume: 0.8, pitch: 0.7 });
    for (let n = 0; n < 12; n++) prova(() => p.dimension.spawnParticle('katana:ali_fuoco', { x: l.x, y: l.y + 1.4, z: l.z }));
    prova(() => p.onScreenDisplay.setActionBar('§c§lALI DI FUOCO§r§7: salta per volare, tieni premuto il salto per andare piu veloce'));
  } else {
    prova(() => p.dimension.playSound('beacon.deactivate', l, { pitch: 1.6, volume: 0.8 }));
    prova(() => p.onScreenDisplay.setActionBar('§7Ali di fuoco chiuse'));
    voli.delete(p.id);
  }
}
function voloAli(p, ora) {
  if (!aliAperte(p)) { voli.delete(p.id); return; }
  const l = p.location;
  if (ora % 3 === 0) {                                                      // fiamme dalle ali (dietro la schiena)
    const v = prova(() => p.getViewDirection()) ?? { x: 0, y: 0, z: 1 };
    const n = Math.hypot(v.x, v.z) || 1, ax = { x: v.x / n, z: v.z / n }, dx = { x: -ax.z, z: ax.x };
    for (const lato of [-1, 1]) prova(() => p.dimension.spawnParticle('katana:ali_fuoco',
      { x: l.x - ax.x * 0.4 + dx.x * lato * 1.1, y: l.y + 1.5, z: l.z - ax.z * 0.4 + dx.z * lato * 1.1 }));
  }
  if (prova(() => p.isOnGround) || prova(() => p.isInWater) || prova(() => p.isGliding)) { voli.delete(p.id); return; }
  const t = (voli.get(p.id) ?? 0) + 1;
  voli.set(p.id, t);
  effetto(p, 'resistance', 10, 4);                                           // niente danni (anche atterrando)
  if (t < ALI.decollo) return;
  if (t === ALI.decollo) suono(p, 'balzo', l, { volume: 0.7, pitch: 0.9 });
  const d = prova(() => p.getViewDirection()) ?? { x: 0, y: 0, z: 1 };
  const turbo = prova(() => p.isJumping);
  const vel = ALI.velocita * (turbo ? ALI.turbo : 1);
  const ora_v = prova(() => p.getVelocity()) ?? { x: 0, y: 0, z: 0 };
  const m = ALI.morbidezza;                                                  // si avvicina piano alla direzione voluta
  const nx = ora_v.x * (1 - m) + d.x * vel * m, nz = ora_v.z * (1 - m) + d.z * vel * m;
  const ny = ora_v.y * (1 - m) + (d.y * vel + 0.02) * m;
  prova(() => p.applyKnockback({ x: nx, z: nz }, ny));
  if (t % (turbo ? 6 : 12) === 0) suono(p, 'fendente', l, { volume: 0.5, pitch: turbo ? 0.9 : 0.6 });   // battito d'ali
  if (turbo && t % 2 === 0) prova(() => p.dimension.spawnParticle('katana:ali_fuoco', { x: l.x, y: l.y + 1.0, z: l.z }));
}

// Aura di braci dorate quando si indossa il set completo del Drago Incandescente.
const PEZZI_DRAGO = new Set(['katana:armatura_drago_elmo','katana:armatura_drago_corazza','katana:armatura_drago_gambali','katana:armatura_drago_stivali']);
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    const eq = prova(() => p.getComponent('minecraft:equippable'));
    if (!eq) continue;
    const completo = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet]
      .every((slot) => PEZZI_DRAGO.has(prova(() => eq.getEquipment(slot)?.typeId)));
    if (!completo) continue;
    const l = p.location;
    prova(() => p.dimension.spawnParticle('katana:aura_sole', { x: l.x, y: l.y + 0.85, z: l.z }));
  }
}, 12);

// aura arancio-dorata intorno al corpo col Risveglio acceso
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    if (!risvegliato(p)) continue;
    const l = p.location;
    prova(() => p.dimension.spawnParticle('katana:aura_sole', { x: l.x, y: l.y + 0.9, z: l.z }));
  }
}, 3);
// con la katana del sole i colpi (normali e tecniche) INCENDIANO i mostri
world.afterEvents.entityHurt.subscribe((ev) => {
  const p = ev.damageSource?.damagingEntity;
  if (p?.typeId !== 'minecraft:player') return;
  // taglio che va a segno (colpo normale con la katana in mano)
  if (ev.damageSource.cause === 'entityAttack' && haKatana(p) && ev.hurtEntity?.isValid) {
    suono(p, 'taglio', ev.hurtEntity.location, { volume: 0.8, pitch: 0.9 + Math.random() * 0.25 });
  }
  if (!conSole(p)) return;
  const e = ev.hurtEntity;
  if (!e?.isValid || !bersaglio(e, p)) return;
  prova(() => e.setOnFire(5, true));
});

// ICONE DELLE TECNICHE nella barra, come le abilita' della Sangue Immortale: ci sono solo con la katana nel fodero
const ID_TECNICHE = Object.keys(TECNICHE);
function sistemaIcone(p) {
  const c = prova(() => p.getComponent('minecraft:inventory').container);
  if (!c) return;
  const fodero = inFodero(p);
  const soleFodero = SOLI.has(manoTipo(p, EquipmentSlot.Offhand));
  const presenti = new Set();
  for (let k = 0; k < c.size; k++) {
    const t = c.getItem(k)?.typeId;
    if (!TECNICHE[t]) continue;
    const via = !fodero || presenti.has(t) || (['risveglio', 'ali'].includes(TECNICHE[t]) && !soleFodero);
    if (via) c.setItem(k, undefined);   // senza katana nel fodero le icone spariscono (il Risveglio senza quella del sole)
    else presenti.add(t);
  }
  if (!fodero) return;
  for (const id of ID_TECNICHE) {
    if (presenti.has(id) || (['risveglio', 'ali'].includes(TECNICHE[id]) && !soleFodero)) continue;
    let j = -1;
    for (let k = 0; k < 9 && j < 0; k++) if (!c.getItem(k)) j = k;          // prima la barra in basso
    for (let k = 9; k < c.size && j < 0; k++) if (!c.getItem(k)) j = k;     // poi l'inventario
    if (j < 0) return;
    // niente lockMode/keepOnDeath: mostravano il riquadro "Gli oggetti bloccati non possono essere eliminati...".
    // Le icone si proteggono cosi': a terra spariscono, nei contenitori aperti vengono tolte, e si ricreano da sole.
    c.setItem(j, new ItemStack(id, 1));
  }
}
// le icone non si mettono nei forzieri: si ricorda l'ultimo contenitore aperto e se ci finisce un'icona la si toglie
const contenitori = new Map();   // id giocatore -> { dim, pos }
world.afterEvents.playerInteractWithBlock.subscribe((ev) => {
  if (prova(() => ev.block.getComponent('minecraft:inventory'))) contenitori.set(ev.player.id, { dim: ev.block.dimension, pos: ev.block.location });
});
function pulisciContenitore(p) {
  const c = contenitori.get(p.id);
  if (!c) return;
  const inv = prova(() => c.dim.getBlock(c.pos).getComponent('minecraft:inventory').container);
  if (!inv) { contenitori.delete(p.id); return; }
  for (let k = 0; k < inv.size; k++) { const t = prova(() => inv.getItem(k)?.typeId); if (TECNICHE[t]) prova(() => inv.setItem(k, undefined)); }
}
// le icone non si buttano: se una finisce a terra sparisce (la si riavra' dal fodero)
world.afterEvents.entitySpawn.subscribe((ev) => {
  const e = ev.entity;
  if (e?.typeId !== 'minecraft:item') return;
  const t = prova(() => e.getComponent('minecraft:item').itemStack.typeId);
  if (TECNICHE[t]) prova(() => e.remove());
});

// TENERE PREMUTO: l'uso della katana non finisce mai (use_duration 3600), si misura quanto dura la pressione
world.afterEvents.itemStartUse.subscribe((ev) => {
  if (!KATANE.has(ev.itemStack?.typeId) && !TECNICHE[ev.itemStack?.typeId]) return;
  pressioni.set(ev.source.id, system.currentTick);
  lanciati.delete(ev.source.id);
  if (TECNICHE[ev.itemStack?.typeId] === 'kamae' && inFodero(ev.source)) iniziaKamae(ev.source);   // la guardia: subito
  if (TECNICHE[ev.itemStack?.typeId] === 'shingan' && inFodero(ev.source)) iniziaShingan(ev.source);   // lo Shingan: subito
  if (TECNICHE[ev.itemStack?.typeId] === 'kabutowari' && inFodero(ev.source)) iniziaKabuto(ev.source);   // la mira: subito
  if (TECNICHE[ev.itemStack?.typeId] === 'risveglio' && inFodero(ev.source)) cambiaRisveglio(ev.source);   // acceso/spento
  if (TECNICHE[ev.itemStack?.typeId] === 'ali' && inFodero(ev.source)) cambiaAli(ev.source);                // aperte/chiuse
});
const lascia = (ev) => { pressioni.delete(ev.source.id); lanciati.delete(ev.source.id); fineKamae(ev.source); fineShingan(ev.source); };
world.afterEvents.itemStopUse.subscribe(lascia);
world.afterEvents.itemReleaseUse.subscribe(lascia);

system.runInterval(() => {
  const ora = system.currentTick;
  for (const p of world.getAllPlayers()) {
    const katana = haKatana(p);
    // fendente: parte una volta sola per pressione, dopo 0,4 s; per rilanciare bisogna lasciare e ripremere
    const inizio = pressioni.get(p.id);
    if (inizio !== undefined) {
      if (!katana) lascia({ source: p });
      else if (!lanciati.has(p.id) && ora - inizio >= F.tenutaTick) { lanciati.add(p.id); tecnicaInMano(p); }
    }
    if (guardie.has(p.id)) { if (tecnica(p) === 'kamae' && inFodero(p)) tieniKamae(p); else lascia({ source: p }); }
    if (sguardi.has(p.id)) {
      const tt = tecnica(p);
      if ((tt === 'shingan' || tt === 'kabutowari') && inFodero(p)) { tieniShingan(p, ora); if (tt === 'kabutowari') mira(p, ora); }
      else lascia({ source: p });
    }
    if (assalti.has(p.id)) passoAssalto(p);
    if (ora % 20 === 0) effettiSole(p);
    voloAli(p, ora);
    // lama che esce dal fodero (katana o tecnica in mano) e che ci torna (con un clic)
    const lama = haKatana(p), primaLama = lame.get(p.id);
    if (primaLama !== undefined && lama !== primaLama) {
      if (lama) suono(p, 'sfodera', undefined, { volume: 0.9 });
      else if (inFodero(p)) suono(p, 'fodera', undefined, { volume: 0.9 });
    }
    lame.set(p.id, lama);
    const conKatana = katana || inFodero(p);
    // corsa con la katana: Velocita' V, rinnovata finche' corre (poi finisce da sola in mezzo secondo)
    if (conKatana && ora % CORSA.ogni === 0 && prova(() => p.isSprinting)) {
      effetto(p, 'speed', CORSA.durata, CORSA.livello);
    }
    // con la katana in mano o nel fodero: Salto IV e Resistenza IV
    if (conKatana && ora % SALTO.ogni === 0) {
      effetto(p, 'jump_boost', SALTO.durata, SALTO.livello);
      effetto(p, 'resistance', SALTO.durata, 3);
    }
    if (ora % 10 === 0) { sistemaIcone(p); pulisciContenitore(p); }
    if (ora % 5 === 0) ripristina(p);
    // Respiro: si ricarica e, con la katana in mano, si vede sopra la barra veloce
    const r = resp(p);
    if (ora % RESPIRO.ricaricaOgni === 0 && r < RESPIRO.max) respiro.set(p.id, Math.min(RESPIRO.max, r + RESPIRO.ricarica));
    if (ora % 5 !== 0 || !katana || sguardi.has(p.id)) continue;   // con lo Shingan la barra la scrive lui
    const pieni = Math.round(resp(p) / RESPIRO.max * 10);
    const barra = '§b' + '▮'.repeat(pieni) + '§8' + '▮'.repeat(10 - pieni);
    prova(() => p.onScreenDisplay.setActionBar('§f' + NOMI[tecnica(p) ?? 'fendente'] + ' §7| §3Respiro ' + barra + ' §f' + resp(p)));
  }
}, 1);

// ====================================================================== CORVO
// Un pappagallo addomesticato coi SEMI DI ANGURIA diventa un corvo dello stesso padrone (invulnerabile, vedi corvo.json).
const CORVO = { id: 'katana:corvo', raggio: 20, ogni: 40, ripeti: 300 };
const avvisi = new Map();   // id giocatore -> { n: nemici all'ultimo avviso, tick }

function diventaCorvo(pap, p) {
  if (!pap.isValid || !prova(() => pap.getComponent('minecraft:is_tamed'))) return;   // addomesticamento non riuscito
  const loc = pap.location, dim = pap.dimension, nome = pap.nameTag;
  const c = prova(() => dim.spawnEntity(CORVO.id, loc));
  if (!c) return;
  prova(() => c.getComponent('minecraft:tameable').tame(p));
  // dopo l'addomesticamento il gioco TOGLIE il componente tameable (gruppo parrot_wild): il padrone si salva qui
  prova(() => c.setDynamicProperty('katana:padrone', p.id));
  if (nome) prova(() => { c.nameTag = nome; });
  prova(() => pap.remove());
  prova(() => dim.spawnParticle('minecraft:large_explosion', { x: loc.x, y: loc.y + 0.5, z: loc.z }));
  prova(() => dim.playSound('katana.corvo', loc, { volume: 1 }));
  prova(() => p.sendMessage('§8Il pappagallo ha mangiato i semi di anguria ed è diventato un §0§lcorvo§r§8: ti avviserà dei nemici.'));
}
world.afterEvents.playerInteractWithEntity?.subscribe((ev) => {
  if (ev.target?.typeId !== 'minecraft:parrot') return;
  if ((ev.beforeItemStack ?? ev.itemStack)?.typeId !== 'minecraft:melon_seeds') return;
  const pap = ev.target, p = ev.player;
  system.runTimeout(() => diventaCorvo(pap, p), 2);
});

const PUNTI = ['sud', 'sud-ovest', 'ovest', 'nord-ovest', 'nord', 'nord-est', 'est', 'sud-est'];
const versoDi = (dx, dz) => PUNTI[Math.round(((Math.atan2(-dx, dz) * 180 / Math.PI) + 360) % 360 / 45) % 8];
const NOMI_MOB = (t) => t.replace('minecraft:', '').replace(/_/g, ' ');

/** ogni 2 s: il corvo cerca mostri vicino al padrone; avvisa quando ne arrivano di nuovi (o ogni 15 s se restano) */
function vedetta() {
  for (const p of world.getAllPlayers()) {
    const corvi = (prova(() => p.dimension.getEntities({ type: CORVO.id, location: p.location, maxDistance: 64 })) ?? [])
      .filter((c) => {
        let id = prova(() => c.getDynamicProperty('katana:padrone'));
        if (id === undefined) {                   // corvi della 0.4.x: padrone non salvato -> va al giocatore vicino
          id = p.id;
          prova(() => c.setDynamicProperty('katana:padrone', id));
        }
        return id === p.id;
      });
    if (!corvi.length) continue;
    const nemici = prova(() => p.dimension.getEntities({ location: p.location, maxDistance: CORVO.raggio, families: ['monster'] })) ?? [];
    const prima = avvisi.get(p.id) ?? { n: 0, tick: -9999 };
    const ora = system.currentTick;
    if (!nemici.length) { avvisi.set(p.id, { n: 0, tick: prima.tick }); continue; }
    for (const e of nemici) prova(() => p.dimension.spawnParticle('minecraft:villager_angry', { x: e.location.x, y: e.location.y + 2.2, z: e.location.z }));
    if (nemici.length <= prima.n && ora - prima.tick < CORVO.ripeti) continue;
    let vicino = nemici[0], dMin = Infinity;
    for (const e of nemici) {
      const d = Math.hypot(e.location.x - p.location.x, e.location.z - p.location.z);
      if (d < dMin) { dMin = d; vicino = e; }
    }
    const dx = vicino.location.x - p.location.x, dz = vicino.location.z - p.location.z;
    for (const c of corvi) prova(() => c.dimension.playSound('katana.corvo', c.location, { volume: 1.2 }));
    prova(() => p.sendMessage('§8[§0Corvo§8] §7Cra! §c' + nemici.length + (nemici.length === 1 ? ' nemico' : ' nemici') +
      '§7 vicino a te: il più vicino è uno §f' + NOMI_MOB(vicino.typeId) + '§7 a §f' + Math.round(dMin) + '§7 blocchi a §f' + versoDi(dx, dz)));
    avvisi.set(p.id, { n: nemici.length, tick: ora });
  }
}
system.runInterval(vedetta, CORVO.ogni);

// per le prove: /scriptevent katana:fendente  e  /scriptevent katana:camera on|off
system.afterEvents.scriptEventReceive.subscribe((ev) => {
  const p = ev.sourceEntity;
  if (p?.typeId !== 'minecraft:player') return;
  if (ev.id === 'katana:fendente') fendente(p);
  if (ev.id === 'katana:camera') {
    const on = ev.message.trim() === 'on';
    p.setDynamicProperty('katana:camera', on);
    prova(() => p.sendMessage('§7Telecamera cinematica: ' + (on ? '§aaccesa' : '§cspenta')));
  }
});
