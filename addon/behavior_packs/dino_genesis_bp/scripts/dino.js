// Dino Genesis - il T-Rex: crescita continua, imprinting alla nascita, cibo, comandi, sella, ruggiti, passi pesanti.
import { world, system } from '@minecraft/server';
import { ActionFormData, ModalFormData } from '@minecraft/server-ui';
import * as U from './util.js';

export const TREX = U.I('trex');
export const TEMPO_CRESCITA = 3600;          // secondi di gioco (mondo caricato) da appena nato ad adulto completo
export const BONUS_CIBO = 0.025;                   // ogni pezzo di carne fa crescere del 2,5%
export const SOGLIE = [0.15, 0.3, 0.5, 0.7, 0.9];   // bande della mole (collisione, vita, danno, velocita')
export const CARNI = new Set(['beef', 'porkchop', 'mutton', 'chicken', 'cooked_beef', 'cooked_porkchop', 'cooked_mutton', 'cooked_chicken', 'rabbit', 'cod', 'salmon'].map((n) => `minecraft:${n}`));
export const ESPOSIZIONE = 'dino_esposizione';
const UOVO_ID = U.I('uovo'), EMB_ID = U.I('embrione');     // uova ed embrioni non si spostano

export const banda = (c) => SOGLIE.filter((s) => c >= s).length;
export function stadio(c) { return c < 0.35 ? 'Cucciolo' : c < 0.75 ? 'Giovane' : 'Adulto'; }
export const crescita = (e) => U.prova(() => e.getProperty('dino:crescita'), 1);
export function padroneId(e) { return U.prova(() => e.getComponent('minecraft:tameable')?.tamedToPlayerId); }
export const nomeDino = (e) => U.prova(() => e.nameTag, '') || 'T-Rex';

export function aggiornaBanda(e, forza = false) {
  const c = crescita(e), b = banda(c);
  if (!forza && U.prova(() => e.getDynamicProperty('dino:banda')) === b) return;
  U.prova(() => e.triggerEvent(`dino:banda_${b}`));
  U.prova(() => e.setDynamicProperty('dino:banda', b));
}

export function impostaCrescita(e, c) {
  c = Math.max(0, Math.min(1, c));
  const prima = crescita(e);
  U.prova(() => e.setProperty('dino:crescita', c));
  aggiornaBanda(e);
  const p = padrone(e);
  if (p && stadio(prima) !== stadio(c)) {
    U.msg(p, `§6${nomeDino(e)}§r e' diventato §e${stadio(c).toLowerCase()}§r!`);
    U.suono(e.dimension, 'random.levelup', e.location, 0.6, 1.4);
  }
  if (p && prima < 0.99 && c >= 0.99) U.msg(p, `§6${nomeDino(e)}§r e' completamente cresciuto: ora puoi mettergli la §eSella da T-Rex§r.`);
}

// ---------------------------------------------------------------- fame: sazieta' 0..100, scende a zero in 20 minuti
// Da 50 in su il T-Rex e' SAZIO: se e' selvatico non caccia e non sfonda i blocchi. Ogni morso alla mangiatoia vale 50.
const DIGIUNO = 1200;                        // secondi da 100 a 0
export const SAZIO = 50;
export const sazieta = (e) => { const v = U.prova(() => e.getDynamicProperty('dino:sazieta')); return typeof v === 'number' ? v : 40; };
export const sazio = (e) => sazieta(e) >= SAZIO;
export function impostaSazieta(e, v) {
  v = Math.max(0, Math.min(100, v));
  U.prova(() => e.setDynamicProperty('dino:sazieta', v));
  const si = v >= SAZIO;
  if (U.prova(() => e.getProperty('dino:sazio')) !== si) U.prova(() => e.setProperty('dino:sazio', si));
}

export function padrone(e) {
  const id = padroneId(e); if (!id) return undefined;
  return U.giocatori().find((p) => p.id === id);
}

// ---------------------------------------------------------------- ruggito (proprieta' dino:azione = 1 per 3,2 s)
const ultimoRuggito = new Map();
export const ruggitoPronto = (e) => U.ora() - (ultimoRuggito.get(e.id) ?? 0) >= 4000;
export function ruggisci(e) {
  if (!e?.isValid) return;
  const t = U.ora();
  if (t - (ultimoRuggito.get(e.id) ?? 0) < 4000) return;
  if (U.prova(() => e.getProperty('dino:seduto'))) return;
  ultimoRuggito.set(e.id, t);
  const c = crescita(e), dim = e.dimension, l = e.location;
  U.prova(() => e.setProperty('dino:azione', 1));
  // suoni originali della mod, a tempo con l'animazione (3,2 s):
  //   0,0 s ringhio "grrr" mentre la testa si alza;  1,0 s ruggito quando le fauci si spalancano (aperte 1,3-2,6 s)
  const tono = (a, b) => a + (b - a) * Math.min(1, Math.max(0, (c - 0.35) / 0.4));      // dentro la stessa eta' la voce scende crescendo
  if (c >= 0.35) U.suono(dim, 'dino.trex.ringhio', l, 1 + 2 * c, c >= 0.75 ? 1.12 - 0.15 * c : tono(1.5, 1.2));
  system.runTimeout(() => {
    if (!e.isValid) return;
    const loc = e.location;
    if (c >= 0.75) {
      U.suono(dim, 'dino.trex.ruggito', loc, 6, 1.05 - 0.05 * (c - 0.75) / 0.25);
      U.prova(() => dim.runCommand(`camerashake add @a[x=${loc.x},y=${loc.y},z=${loc.z},r=28] 0.2 1.6 positional`));
    } else if (c >= 0.35) U.suono(dim, 'dino.trex.ruggito_giovane', loc, 3, tono(1.12, 0.9));
    else U.suono(dim, 'dino.trex.ruggito_cucciolo', loc, 1.2, 1.15 - 0.4 * c);
  }, 20);
  system.runTimeout(() => { if (e.isValid && c >= 0.35) impattoRuggito(e, c); }, 26);    // fauci spalancate
  system.runTimeout(() => U.prova(() => e.setProperty('dino:azione', 0)), 66);
}

// ---------------------------------------------------------------- impatto del ruggito (come l'Impatto di Mjolnir)
// onda d'urto + polvere che si allarga a terra + fiato dalle fauci; sbalza via TUTTE le entita' vicine (giocatori, altri
// T-Rex, animali addomesticati compresi), tranne il T-Rex stesso e chi lo cavalca. Il giovane lo fa piu' piccolo, il cucciolo no.
const ESCLUSI = ['minecraft:item', 'minecraft:xp_orb', 'minecraft:arrow', 'minecraft:painting', 'minecraft:leash_knot', 'minecraft:lightning_bolt'];
export function impattoRuggito(e, c) {
  const dim = e.dimension, l = e.location;
  const forza = Math.min(1, (c - 0.35) / 0.65);                 // 0 giovane appena nato .. 1 adulto
  const raggio = 4 + 6 * forza;                                  // 4 .. 10 blocchi
  const v = U.prova(() => e.getViewDirection(), { x: 0, y: 0, z: 1 });
  const n = Math.hypot(v.x, v.z) || 1, fx = v.x / n, fz = v.z / n;
  const avanti = 1.2 + 4.3 * c;                                  // dove sono le fauci
  const bocca = { x: l.x + fx * avanti, y: l.y + 0.6 + 2.6 * c, z: l.z + fz * avanti };
  // effetti: onda + polvere al centro, poi anelli che si allargano, poi il fiato in avanti
  U.fx(dim, 'dino:onda', { x: l.x, y: l.y + 0.15, z: l.z });
  U.fx(dim, 'dino:polvere', { x: l.x + fx * avanti * 0.6, y: l.y + 0.2, z: l.z + fz * avanti * 0.6 });
  for (let k = 1; k <= 4; k++) {
    system.runTimeout(() => {
      const r = (raggio / 4) * k, m = 5 + k * 3;
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2 + k;
        U.fx(dim, 'dino:fumo', { x: l.x + Math.cos(a) * r, y: l.y + 0.3, z: l.z + Math.sin(a) * r });
      }
    }, k * 2);
  }
  for (let k = 0; k < 6; k++) {
    system.runTimeout(() => {
      const d = 0.8 * k;
      U.fx(dim, 'dino:fiato', { x: bocca.x + fx * d, y: bocca.y - 0.15 * k, z: bocca.z + fz * d });
    }, k * 3);
  }
  // spinta: piu' forte davanti alle fauci e vicino, nulla oltre il raggio
  const vicini = U.prova(() => dim.getEntities({ location: l, maxDistance: raggio, excludeTypes: ESCLUSI }), []);
  const inSella = new Set((U.prova(() => e.getComponent('minecraft:rideable').getRiders(), []) ?? []).map((r) => r.id));
  for (const m of vicini) {
    if (m.id === e.id || inSella.has(m.id) || m.typeId === UOVO_ID || m.typeId === EMB_ID) continue;
    const dx = m.location.x - l.x, dz = m.location.z - l.z, d = Math.hypot(dx, dz) || 0.01;
    const davanti = Math.max(0, (dx * fx + dz * fz) / d);           // 1 = proprio davanti alla bocca
    const k = (1 - 0.6 * Math.min(1, d / raggio)) * (0.6 + 0.4 * davanti) * (0.5 + 0.5 * forza);
    U.prova(() => m.applyKnockback({ x: (dx / d) * 3.2 * k, z: (dz / d) * 3.2 * k }, 0.35 + 0.55 * k));
  }
}

// ---------------------------------------------------------------- nascita (chiamata dall'uovo)
export const IMPRINTING = 10;                 // blocchi: distanza massima per l'imprinting alla nascita
export function nasci(dim, loc, idPadrone, testimone) {
  // prima il T-Rex semplice, poi l'evento di nascita (la forma 'tipo<evento>' puo' far fallire tutto lo spawn)
  let e = U.prova(() => dim.spawnEntity(TREX, loc));
  if (!e) e = U.prova(() => dim.spawnEntity(TREX, { x: Math.floor(loc.x) + 0.5, y: Math.floor(loc.y) + 1, z: Math.floor(loc.z) + 0.5 }));
  if (!e) { console.warn(`[dino] nascita fallita a ${JSON.stringify(loc)}`); return undefined; }
  U.prova(() => e.triggerEvent('dino:nato'));
  U.prova(() => e.setProperty('dino:crescita', 0));
  U.prova(() => e.setProperty('dino:nascita', true));
  U.prova(() => e.setDynamicProperty('dino:banda', 0));
  // IMPRINTING: solo se alla nascita c'e' qualcuno entro 10 blocchi (o c'era nell'ultimo minuto: 'testimone').
  // Chi ha messo l'uovo ha la precedenza. Se nessuno era vicino il cucciolo cresce SELVATICO: per lui sei una preda.
  const vicini = U.giocatori().filter((g) => g.dimension.id === dim.id && U.dist(g.location, loc) <= IMPRINTING)
    .sort((a, b) => U.dist(a.location, loc) - U.dist(b.location, loc));
  let p = vicini.find((g) => g.id === idPadrone) ?? vicini[0];
  if (!p && testimone) p = U.giocatori().find((g) => g.id === testimone);
  if (p) {
    U.prova(() => e.getComponent('minecraft:tameable').tame(p));
    U.prova(() => e.setDynamicProperty('dino:padrone_nome', p.name));
    U.msg(p, `§a${'Il cucciolo di T-Rex ti ha visto per primo: ora sei la sua famiglia (imprinting).'}§r Dagli carne per farlo crescere.`);
  } else {
    U.prova(() => e.setDynamicProperty('dino:selvaggio', true));
    for (const g of U.giocatori()) if (g.dimension.id === dim.id && U.dist(g.location, loc) < 96)
      U.msg(g, '§c§lUn T-Rex e\' nato senza nessuno vicino:§r§c e\' SELVATICO e ti vede come una preda. Per l\'imprinting resta entro 10 blocchi quando nasce.');
  }
  system.runTimeout(() => U.prova(() => e.setProperty('dino:nascita', false)), 62);
  system.runTimeout(() => ruggisci(e), 70);
  return e;
}

// ---------------------------------------------------------------- crescita, ruggiti spontanei, controllo di chi cavalca (ogni 2 s)
const PERIODO = 40;
let giro = 0;
system.runInterval(() => {
  giro++;
  const registro = [];
  for (const dim of U.dimensioni()) {
    let tutti = [];
    try { tutti = dim.getEntities({ type: TREX }); } catch { continue; }
    for (const e of tutti) {
      if (!e.isValid) continue;
      const c = crescita(e);
      if (!e.hasTag(ESPOSIZIONE) && c < 1) impostaCrescita(e, c + PERIODO / 20 / TEMPO_CRESCITA);
      else aggiornaBanda(e);
      impostaSazieta(e, sazieta(e) - (PERIODO / 20) * (100 / DIGIUNO));
      const seduto = U.prova(() => e.getProperty('dino:seduto'), false);
      // ruggiti e versi spontanei
      if (!seduto && Math.random() < (c >= 0.35 ? 1 / 45 : 1 / 30)) {
        if (c >= 0.35 || Math.random() < 0.3) ruggisci(e); else U.suono(dim, 'dino.trex.pigolio', e.location, 0.7, 1.15 - c);
      }
      // solo il padrone puo' cavalcarlo
      const rid = U.prova(() => e.getComponent('minecraft:rideable'));
      if (rid) for (const r of U.prova(() => rid.getRiders(), [])) {
        if (r.typeId === 'minecraft:player' && r.id !== padroneId(e)) { U.prova(() => rid.ejectRider(r)); U.barra(r, '§cQuesto T-Rex non e\' tuo: si lascia cavalcare solo dal suo padrone.'); }
      }
      const pid = padroneId(e);
      if (pid) registro.push({ id: e.id, p: pid, n: nomeDino(e), c: Math.round(c * 100), d: dim.id, x: Math.round(e.location.x), y: Math.round(e.location.y), z: Math.round(e.location.z), s: seduto ? 1 : 0 });
    }
  }
  if (giro % 5 === 0) U.salva('dino:registro', registro);
}, PERIODO);

// ---------------------------------------------------------------- passi pesanti (suono + terreno che trema per gli adulti)
const passi = new Map();
system.runInterval(() => {
  for (const dim of U.dimensioni()) {
    let tutti = [];
    try { tutti = dim.getEntities({ type: TREX }); } catch { continue; }
    for (const e of tutti) {
      const c = crescita(e);
      const v = U.prova(() => e.getVelocity()); if (!v) continue;
      const vel = Math.hypot(v.x, v.z) * 20;                 // blocchi al secondo
      if (vel < 0.4) { passi.set(e.id, 0); continue; }
      const s = 0.16 + 0.84 * c;
      const corsa = Math.min(1, Math.max(0, (vel / Math.sqrt(s) - 4.5) / 2.5));
      const meta = ((18 + 13 * corsa) / (0.62 - 0.14 * corsa)) * (1 + 0.16 * Math.sin(Math.PI * c)) / 16 * s;   // mezzo passo (come trex_anim.py)
      const fatto = (passi.get(e.id) ?? 0) + vel * 0.25;
      if (fatto >= meta) {
        passi.set(e.id, fatto - meta);
        const l = e.location;
        if (c >= 0.35) U.suono(dim, 'dino.trex.passo', l, 0.6 + 2.4 * c, 1.3 - 0.35 * c + (Math.random() - 0.5) * 0.06);
        else U.suono(dim, 'dino.trex.passetto', l, 0.25 + c, 1.25 - c + (Math.random() - 0.5) * 0.1);
        if (c >= 0.75) {
          U.prova(() => dim.runCommand(`camerashake add @a[x=${l.x},y=${l.y},z=${l.z},r=${Math.round(6 + 8 * c)}] ${(0.05 * c).toFixed(3)} 0.15 positional`));
        }
      } else passi.set(e.id, fatto);
    }
  }
}, 5);

// ---------------------------------------------------------------- morso: suono quando colpisce
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: a, hitEntity: b }) => {
  if (a?.typeId !== TREX) return;
  const c = crescita(a);
  U.suono(a.dimension, 'dino.trex.morso', a.location, 0.8 + 2 * c, 1.5 - 0.6 * c);
  if (c >= 0.75 && b?.typeId === 'minecraft:player') U.prova(() => b.runCommand('camerashake add @s 0.3 0.3 positional'));
});
world.afterEvents.entityHurt.subscribe(({ hurtEntity: e, damageSource: d }) => {
  if (e?.typeId !== TREX || !d?.damagingEntity) return;
  if (U.prova(() => e.getProperty('dino:seduto')) && !U.prova(() => e.hasTag('dino_torpore'))) comanda(e, 'segui', true);    // se lo attaccano mentre riposa, si alza
  if (Math.random() < 0.35) ruggisci(e);
});

// ---------------------------------------------------------------- "Resta qui": finche' e' sdraiato non fa nemmeno un passo, qualunque cosa voglia fare
function immobile(e) { U.prova(() => e.addEffect('slowness', 50, { amplifier: 255, showParticles: false })); }
system.runInterval(() => {
  for (const dim of U.dimensioni()) for (const e of U.prova(() => dim.getEntities({ type: TREX }), []))
    if (e?.isValid && U.prova(() => e.getProperty('dino:seduto'), false) && !e.hasTag('dino_torpore')) immobile(e);
}, 20);

// ---------------------------------------------------------------- comandi del padrone
export function comanda(e, cosa, silenzioso) {
  if (cosa === 'segui') { U.prova(() => e.setProperty('dino:seduto', false)); U.prova(() => e.triggerEvent('dino:segui')); }
  if (cosa === 'fermo') { U.prova(() => e.setProperty('dino:seduto', true)); U.prova(() => e.triggerEvent('dino:fermo')); }
  if (cosa === 'libero') { U.prova(() => e.setProperty('dino:seduto', false)); U.prova(() => e.triggerEvent('dino:libero')); }
  U.prova(() => e.setDynamicProperty('dino:comando', cosa));
  if (cosa === 'libero') puntoCasa(e); else casa.delete(e.id);
  if (cosa === 'fermo') { U.prova(() => e.clearVelocity()); immobile(e); }
  else if (!e.hasTag('dino_torpore')) U.prova(() => e.removeEffect('slowness'));
  if (!silenzioso) U.suono(e.dimension, crescita(e) < 0.35 ? 'dino.trex.pigolio' : 'dino.trex.ringhio', e.location, 0.6, crescita(e) < 0.35 ? 1 : 1.5 - crescita(e) * 0.4);
}

export function menuComandi(p, e) {
  if (!e?.isValid) return;
  const pid = padroneId(e);
  if (pid !== p.id) {
    U.barra(p, pid ? '§cQuesto T-Rex ha gia\' un padrone.' : '§cQuesto T-Rex e\' selvatico: solo un cucciolo nato da un uovo ti riconosce.');
    return;
  }
  const c = crescita(e);
  const vita = U.prova(() => e.getComponent('minecraft:health'));
  const cmd = U.prova(() => e.getDynamicProperty('dino:comando'), 'segui') ?? 'segui';
  const sellato = U.prova(() => e.hasComponent('minecraft:is_saddled'), false);
  const f = new ActionFormData().title(U.olo(nomeDino(e)))
    .body(`§lEta':§r ${stadio(c)}  (crescita §e${Math.round(c * 100)}%§r)\n§lSalute:§r ${Math.ceil(vita?.currentValue ?? 0)} / ${vita?.effectiveMax ?? '?'}\n` +
          `§lFame:§r sazio al ${Math.round(sazieta(e))}%\n§lOrdine:§r ${{ segui: 'ti segue', fermo: 'resta sdraiato qui', libero: `passeggia entro ${PASSEGGIATA} blocchi da dove glielo hai detto` }[cmd] ?? cmd}\n` +
          (c < 1 ? `\nCresce da solo col tempo; ogni pezzo di §ecarne§r lo fa crescere del 2,5%.` : '') +
          (c >= 0.99 ? (sellato ? `\nHa la sella: avvicinati a mano vuota e premi §eCavalca§r.` : `\nE' adulto: dagli la §eSella da T-Rex§r per cavalcarlo.`) : ''));
  const azioni = [];
  f.button('Seguimi'); azioni.push(() => comanda(e, 'segui'));
  f.button('Resta qui (si sdraia)'); azioni.push(() => comanda(e, 'fermo'));
  f.button(`Passeggiata (entro ${PASSEGGIATA} blocchi)`); azioni.push(() => comanda(e, 'libero'));
  f.button('Ruggisci!'); azioni.push(() => ruggisci(e));
  f.button('Dagli un nome'); azioni.push(() => rinomina(p, e));
  if (sellato) { f.button('Togli la sella'); azioni.push(() => { U.prova(() => e.triggerEvent('dino:togli_sella')); U.dai(p, U.oggetto(U.I('sella_trex'))); }); }
  f.button('Chiudi'); azioni.push(() => {});
  f.show(p).then((r) => { if (!r.canceled && r.selection !== undefined) azioni[r.selection]?.(); }).catch(() => {});
}

function rinomina(p, e) {
  new ModalFormData().title('Nome del T-Rex').textField('Nome', 'es. Rexy', { defaultValue: U.prova(() => e.nameTag, '') ?? '' })
    .show(p).then((r) => {
      if (r.canceled || !r.formValues) return;
      const n = String(r.formValues[0] ?? '').trim().slice(0, 24);
      if (n) U.prova(() => { e.nameTag = n; });
    }).catch(() => {});
}

// animali che danno il DNA per riempire i buchi del genoma: il primo (sniffer, creatura preistorica) e' il principale, gli altri di riserva
export const DONATORI = {
  'minecraft:sniffer': { dna: U.I('dna_sniffer'), nome: 'sniffer' },
  'minecraft:frog': { dna: U.I('dna_rana'), nome: 'rana' },
  'minecraft:turtle': { dna: U.I('dna_tartaruga'), nome: 'tartaruga' },
};
// ---------------------------------------------------------------- interazioni con il T-Rex (le altre creature: dna.js)
const prelievi = new Map();
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  const { player: p, target: e, itemStack: it } = ev;
  if (!e || !p) return;
  if (e.typeId === TREX) {
    U.toccoRecente.set(p.id, U.ora());
    const tipo = it?.typeId;
    if (tipo && CARNI.has(tipo)) { ev.cancel = true; system.run(() => nutri(p, e)); return; }
    if (tipo === U.I('tablet') || (!tipo && p.isSneaking)) { ev.cancel = true; system.run(() => menuComandi(p, e)); return; }
    if (tipo === U.I('siringa')) { ev.cancel = true; system.run(() => preleva(p, e)); return; }
    if (tipo === U.I('sella_trex')) { ev.cancel = true; system.run(() => sella(p, e)); return; }
    if (p.isSneaking) { ev.cancel = true; system.run(() => menuComandi(p, e)); }
    return;
  }
});

function nutri(p, e) {
  if (!e.isValid) return;
  const c = crescita(e);
  const vita = U.prova(() => e.getComponent('minecraft:health'));
  const ferito = vita && vita.currentValue < vita.effectiveMax;
  if (c >= 1 && !ferito && sazieta(e) >= 99) { U.barra(p, `§e${nomeDino(e)} e' sazio.`); return; }
  U.consumaInMano(p);
  if (ferito) U.prova(() => vita.setCurrentValue(Math.min(vita.effectiveMax, vita.currentValue + 6 + 10 * c)));
  if (c < 1 && !e.hasTag(ESPOSIZIONE)) impostaCrescita(e, c + BONUS_CIBO);
  impostaSazieta(e, sazieta(e) + 25);
  const l = e.location, h = 0.6 + 4 * c;
  U.suono(e.dimension, 'random.eat', l, 1, 1.3 - 0.6 * c);
  U.suono(e.dimension, 'dino.trex.morso', l, 0.5 + c, 1.6 - 0.6 * c);
  for (let i = 0; i < 3; i++) U.fx(e.dimension, 'minecraft:heart_particle', { x: l.x + (Math.random() - 0.5), y: l.y + h, z: l.z + (Math.random() - 0.5) });
  U.barra(p, `§6${nomeDino(e)}§r: crescita §e${Math.round(crescita(e) * 100)}%§r, sazio al §e${Math.round(sazieta(e))}%§r`);
}

function preleva(p, e) {
  const t = U.ora();
  if (t - (prelievi.get(e.id) ?? 0) < 300000) { U.barra(p, '§eHai gia\' prelevato il DNA da questo T-Rex: aspetta 5 minuti.'); return; }
  prelievi.set(e.id, t);
  U.consumaInMano(p);
  const f = fialaDna(100);
  U.dai(p, f);
  U.suono(p.dimension, 'random.pop', e.location, 1, 0.8);
  U.barra(p, '§aDNA di T-Rex completo al §e100%§a: puoi clonarlo nel Sintetizzatore senza altri DNA.');
}

function sella(p, e) {
  if (padroneId(e) !== p.id) { U.barra(p, '§cPuoi sellare solo un T-Rex che ti ha fatto l\'imprinting.'); return; }
  if (crescita(e) < 0.99) { U.barra(p, `§eE' ancora troppo piccolo: la sella va solo a un T-Rex completamente cresciuto (ora ${Math.round(crescita(e) * 100)}%).`); return; }
  if (U.prova(() => e.hasComponent('minecraft:is_saddled'), false)) return;
  U.consumaInMano(p);
  U.prova(() => e.triggerEvent('dino:sella'));
  U.suono(e.dimension, 'armor.equip_leather', e.location, 1, 0.7);
  U.barra(p, '§aSella messa! Avvicinati a mano vuota e premi §eCavalca§a. In sella le caselle 1-4 in basso sono le sue abilita\'. Accovacciati per scendere.');
}

/** fiala di DNA di T-Rex con la sua integrita' (percentuale) */
export function fialaDna(perc) {
  const f = U.oggetto(U.I('fiala_dna'));
  perc = Math.max(1, Math.min(100, Math.round(perc)));
  U.prova(() => f.setDynamicProperty('dino:integrita', perc));
  U.prova(() => f.setLore([`§7Integrita' del genoma: ${perc >= 100 ? '§a' : perc >= 50 ? '§e' : '§c'}${perc}%`, perc >= 100 ? '§aCompleto' : perc >= 50 ? '§7Si completa con DNA di sniffer' : '§7Unisci altre fiale (sequenziatore)']));
  return f;
}
export const integrita = (it) => U.prova(() => it.getDynamicProperty('dino:integrita'), 0) ?? 0;

// ---------------------------------------------------------------- passeggiata del T-Rex ADDESTRATO: resta entro 30 blocchi (avanti, indietro e ai lati)
// dal punto in cui gli hai dato l'ordine. I selvatici (anche quelli messi in creativa) non hanno limiti.
export const PASSEGGIATA = 30;
const RITORNO = 27, DENTRO = 22;                       // da 27 torna indietro, finche' non e' di nuovo entro 22
const casa = new Map();                                // id -> { e, x, z, torna, urto }
const fuori = (r, l) => Math.max(Math.abs(l.x - r.x), Math.abs(l.z - r.z));
function puntoCasa(e) {
  const l = e.location;
  U.prova(() => e.setDynamicProperty('dino:casa', JSON.stringify({ d: e.dimension.id, x: l.x, z: l.z })));
  casa.set(e.id, { e, x: l.x, z: l.z, torna: false, urto: 0 });
}
/** per la mangiatoia: quel punto e' dentro la zona della passeggiata? */
export const inZona = (e, x, z) => { const r = casa.get(e.id); return !r || fuori(r, { x, z }) <= PASSEGGIATA - 2; };
system.runInterval(() => {
  for (const dim of U.dimensioni()) for (const e of U.prova(() => dim.getEntities({ type: TREX }), [])) {
    if (!e?.isValid) continue;
    if (!padroneId(e) || U.prova(() => e.getDynamicProperty('dino:comando')) !== 'libero') { casa.delete(e.id); continue; }
    const c = U.prova(() => JSON.parse(e.getDynamicProperty('dino:casa')));
    const cavalcato = (U.prova(() => e.getComponent('minecraft:rideable')?.getRiders(), []) ?? []).length > 0;
    if (!c || c.d !== dim.id || cavalcato) { puntoCasa(e); continue; }      // se lo cavalchi, il punto nuovo e' dove scendi
    const r = casa.get(e.id); if (r) r.e = e; else casa.set(e.id, { e, x: c.x, z: c.z, torna: false, urto: 0 });
  }
}, 10);
system.runInterval(() => {
  for (const [id, r] of casa) {
    const e = r.e; if (!e?.isValid) { casa.delete(id); continue; }
    const l = e.location, f = fuori(r, l);
    if (f >= RITORNO) r.torna = true; else if (f <= DENTRO) r.torna = false;
    if (!r.torna || U.prova(() => e.getProperty('dino:seduto'), false) || U.prova(() => e.getProperty('dino:azione')) === 2) continue;
    const dx = r.x - l.x, dz = r.z - l.z, d = Math.hypot(dx, dz) || 1, v = U.prova(() => e.getVelocity(), { x: 0, y: 0, z: 0 }), passo = 0.07 + 0.06 * crescita(e);
    // terreno davanti: mai spingerlo in un burrone, nell'acqua o nella lava; in quel caso gli si toglie solo la spinta verso l'esterno
    const a = { x: Math.floor(l.x + dx / d * 2.5), z: Math.floor(l.z + dz / d * 2.5) }; let sicuro = false;
    for (let y = 2; y >= -4; y--) { const b = U.prova(() => e.dimension.getBlock({ ...a, y: Math.floor(l.y) + y })); if (!b) break; if (b.isLiquid) break; if (!b.isAir) { sicuro = true; break; } }
    if (!sicuro) { const via = (v.x * dx + v.z * dz) / d; if (via < 0) U.prova(() => e.applyImpulse({ x: -via * dx / d, y: 0, z: -via * dz / d })); continue; }
    r.urto = Math.hypot(v.x, v.z) < 0.015 && Math.abs(v.y) < 0.09 ? r.urto + 1 : 0;
    U.prova(() => e.setRotation({ x: 0, y: Math.atan2(-dx, dz) * 180 / Math.PI }));
    U.prova(() => e.applyImpulse({ x: dx / d * passo - v.x, y: r.urto > 6 ? 0.45 : 0, z: dz / d * passo - v.z }));
    if (r.urto > 6) r.urto = 0;
  }
}, 2);

// ---------------------------------------------------------------- caccia: chi uccide mangia la preda (si china, +25 di sazieta'; +60 se era un altro T-Rex)
world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
  const e = damageSource?.damagingEntity;
  if (!e?.isValid || e.typeId !== TREX || deadEntity?.id === e.id) return;
  const tipo = U.prova(() => deadEntity.typeId), l = U.prova(() => ({ ...deadEntity.location }), e.location);
  if (!tipo || tipo === 'minecraft:player') return;
  impostaSazieta(e, sazieta(e) + (tipo === TREX ? 60 : 25));
  if ((U.prova(() => e.getComponent('minecraft:rideable')?.getRiders(), []) ?? []).length) return;   // cavalcato: si sazia senza chinarsi, i pulsanti restano pronti
  system.runTimeout(() => {
    if (!e.isValid || U.prova(() => e.getProperty('dino:azione')) !== 0) return;
    U.prova(() => e.setProperty('dino:azione', 2));
    system.runTimeout(() => U.suono(e.dimension, 'random.eat', l, 1, 0.8), 12);
    system.runTimeout(() => U.prova(() => { if (e.getProperty('dino:azione') === 2) e.setProperty('dino:azione', 0); }), 33);
  }, 10);
});
