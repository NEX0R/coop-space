// Le armi realistiche di Jowa (dalla sua mod Dino Genesis): Fucile di precisione, Pistola semiautomatica, Fucile d'assalto.
// Grafica, animazioni e pulsanti sono i suoi (copiati con scripts/armi-jowa-deathmatch.mjs); questa è la logica, presa dal suo
// armi.js e fucile.js e adattata al Deathmatch: colpi infiniti con il caricatore, danni solo agli avversari, niente dardi.
// Comandi (Impostazioni, MODI_MIRA): di base su PC si mira tenendo premuto Shift (Accovacciati), il destro spara e il sinistro
// colpisce col calcio dell'arma; oppure un clic destro accende e spegne la mira e il sinistro spara. Controller: LT è il destro;
// ricarica con il tasto "Lascia oggetto" (vedi in fondo: Q o R su PC, B o X sul controller);
// telefono pulsanti Mira, Spara, Ricarica (e toccare lo schermo spara). Il pulsante Mira scambia l'arma con la sua versione
// "_mira"; il tasto tenuto premuto invece no (lo scambio interromperebbe l'uso): lo vedono le animazioni (variable.dm_uso).
// Le animazioni capiscono cosa succede dalla DURATA dell'attesa (cooldown) dell'oggetto: vedi attesaDopoColpo in stati.js.
import { world, system, ItemStack, InputMode, EntitySwingSource, EntityDamageCause } from "@minecraft/server";
import { puoSparare, puoFerire } from "./armi.js";
import { REALISTICHE, COLPI_A_CLIC, prossimaRaffica, ATTESA, attesaDopoColpo, dispersione, segnaleDestro, destroLasciato, MODI_MIRA, miraAttiva, MENU_VARIANTI, menuDi, CALCIO, calcioParte } from "./stati.js";
import { barra } from "./hud.js";

const sicuro = (f, d) => {
  try {
    return f();
  } catch {
    return d;
  }
};
const suono = (dim, id, dove, volume = 1, pitch = 1) => sicuro(() => dim.playSound(id, dove, { volume, pitch }));
const fx = (dim, id, dove) => sicuro(() => dim.spawnParticle(id, dove));
const inventario = (p) => sicuro(() => p.getComponent("minecraft:inventory").container);

export const tipoRealistica = (id) => Object.keys(REALISTICHE).find((k) => id === `coop:dm_${k}` || id === `coop:dm_${k}_mira`);
const eMirata = (id) => !!id?.endsWith("_mira");
const FACCE = { Up: [0, 1, 0, "xz"], Down: [0, -1, 0, "xz"], North: [0, 0, -1, "xy"], South: [0, 0, 1, "xy"], West: [-1, 0, 0, "yz"], East: [1, 0, 0, "yz"] };
const NON_BERSAGLI = new Set(["minecraft:item", "minecraft:xp_orb", "minecraft:arrow", "minecraft:armor_stand", "coop:dm_riga", "coop:dm_tabellone", "coop:dm_flashbang_lanciata", "coop:dm_bomba_lanciata"]);

// ---------- caricatori: colpi infiniti, ma da ricaricare ----------
const caricatori = new Map(); // "giocatore|arma" -> colpi
const colpi = (p, k) => caricatori.get(`${p.id}|${k}`) ?? REALISTICHE[k].colpi;
/** caricatori pieni (a ogni rinascita) */
export function ricaricaRealistiche(p) {
  for (const k of Object.keys(REALISTICHE)) caricatori.delete(`${p.id}|${k}`);
  const s = stati.get(p.id);
  if (s) s.ricarica = undefined;
}

// ---------- stato di chi ha l'arma in mano ----------
const stati = new Map(); // id -> { arma, slot, mira, spara, ric, raffica, prossimo, ricarica, mostra, auto, codici }
const mirano = new Map(), ultimoTasto = new Map();
/** vero se il giocatore ha in mano un'arma realistica: allora la barra in basso la scrive questo file */
export const tieneRealistica = (p) => stati.has(p.id);
const attesa = (p, a, t) => sicuro(() => p.startItemCooldown(a.attesa, t));

// Barra in basso: la scrive hud.js (solo quando cambia). In coda i codici invisibili che fanno comparire i pulsanti sul telefono.
const COD = "§h§u";
function testoArma(p, s) {
  const a = REALISTICHE[s.arma];
  if (s.ricarica) return `§f${a.nome}  §eRicarica…`;
  if (a.otturatore) return `§f${a.nome}`;
  return `§f${a.nome}  §e${colpi(p, s.arma)}§7/${a.colpi}`;
}

export function ricarica(p) {
  const s = stati.get(p.id);
  if (!s || s.ricarica) return false;
  const a = REALISTICHE[s.arma];
  if (a.otturatore || colpi(p, s.arma) >= a.colpi) return false;
  const r = { inserito: system.currentTick + a.inserito, fine: system.currentTick + a.ricarica };
  s.ricarica = r;
  s.raffica = 0;
  s.auto = 0;
  attesa(p, a, a.ricarica);
  for (const [k, id, vol, tono] of a.suoni) system.runTimeout(() => stati.get(p.id)?.ricarica === r && suono(p.dimension, id, p.location, vol, tono), k);
  return true;
}

// Chi viene colpito resta invulnerabile mezzo secondo: i colpi della raffica si sommano e arrivano insieme appena può subirli.
const ferite = new Map(); // id bersaglio -> { e, p, danno, libero }
function ferisci(e, p, danno) {
  const f = ferite.get(e.id) ?? { e, danno: 0, libero: 0 };
  f.danno += danno;
  f.p = p;
  ferite.set(e.id, f);
  applica(e.id, f);
}
function applica(id, f) {
  if (system.currentTick < f.libero) return;
  if (!f.danno || !sicuro(() => f.e.isValid, false) || !sicuro(() => f.p.isValid, false)) return ferite.delete(id);
  const d = f.danno;
  f.danno = 0;
  f.libero = system.currentTick + 11;
  if (puoFerire(f.p, f.e)) sicuro(() => f.e.applyDamage(d, { cause: EntityDamageCause.entityAttack, damagingEntity: f.p }));
}

/** punto colpito sulla faccia del blocco. Minecraft (faceLocation) dà 0 sull'asse della faccia anche per Sopra, Est e Sud,
 *  dove la faccia sta a 1: per questo i fori finivano dentro il blocco su 3 facce su 6 (prova "fori_sei_facce"). */
function puntoColpito(bh) {
  const b = bh.block.location, f = bh.faceLocation ?? { x: 0.5, y: 0.5, z: 0.5 }, n = FACCE[bh.face] ?? [0, 0, 0];
  const asse = (i, k) => (n[i] ? (n[i] > 0 ? 1 : 0) : f[k]);
  return { x: b.x + asse(0, "x"), y: b.y + asse(1, "y"), z: b.z + asse(2, "z") };
}
/** dove va il foro: sul punto colpito, 4 cm fuori dalla faccia (il foro guarda chi lo vede) */
export function puntoForo(bh) {
  const n = FACCE[bh.face];
  if (!n) return undefined;
  const c = puntoColpito(bh);
  return { x: c.x + n[0] * 0.04, y: c.y + n[1] * 0.04, z: c.z + n[2] * 0.04 };
}

function colpo(p, a) {
  // Senza mirare il colpo va nella direzione dello sguardo ma non preciso; mirando quasi (o del tutto) dritto.
  const dim = p.dimension, o = p.getHeadLocation(), d = dispersione(p.getViewDirection(), a.sparsa[mirano.has(p.id) ? 1 : 0], Math.random(), Math.random());
  let fine = a.portata, foro;
  const bh = sicuro(() => dim.getBlockFromRay(o, d, { maxDistance: a.portata, includeLiquidBlocks: false, includePassableBlocks: false }));
  if (bh?.block) {
    const c = puntoColpito(bh);
    fine = Math.hypot(c.x - o.x, c.y - o.y, c.z - o.z);
    foro = puntoForo(bh);
  }
  const preso = (sicuro(() => dim.getEntitiesFromRay(o, d, { maxDistance: a.portata }), []) ?? [])
    .filter((h) => h.entity?.isValid && h.entity.id !== p.id && !NON_BERSAGLI.has(h.entity.typeId) && h.distance <= fine)
    .sort((x, y) => x.distance - y.distance)[0];
  if (preso) fine = preso.distance;
  for (const [id, vol, tono] of a.sparo) suono(dim, id, p.location, vol, tono);
  sicuro(() => p.runCommand(`camerashake add @s ${a.scossa} 0.08 rotational`));
  for (let t = 2; t < Math.min(fine, 30); t += a.raffica ? 5 : 2.5) fx(dim, "coop:dm_scia", { x: o.x + d.x * t, y: o.y + d.y * t - 0.08, z: o.z + d.z * t });
  if (preso) {
    fx(dim, "minecraft:critical_hit_emitter", preso.entity.location);
    ferisci(preso.entity, p, a.danno);
  } else if (foro) {
    suono(dim, "random.click", foro, 0.5, 2);
    fx(dim, "coop:dm_foro", foro);
  }
}

/** un colpo: vero se è partito */
export function spara(p) {
  const s = stati.get(p.id), ora = system.currentTick;
  if (!s || s.ricarica || ora < s.prossimo || !puoSparare(p)) return false;
  const a = REALISTICHE[s.arma];
  if (a.otturatore) {
    // Fucile di precisione (otturatore): un colpo ogni 2 secondi, l'animazione muove l'otturatore.
    s.prossimo = ora + a.ogni;
    attesa(p, a, a.ogni);
    for (const [k, id, vol, tono] of a.suoni) system.runTimeout(() => sicuro(() => suono(p.dimension, id, p.location, vol, tono)), k);
    colpo(p, a);
    return true;
  }
  const n = colpi(p, s.arma);
  if (n <= 0) {
    s.raffica = 0;
    s.prossimo = ora + 10;
    suono(p.dimension, "random.click", p.location, 0.8, 1.6);
    ricarica(p);
    return false;
  }
  caricatori.set(`${p.id}|${s.arma}`, n - 1);
  s.prossimo = ora + a.ogni;
  attesa(p, a, attesaDopoColpo(n - 1));
  colpo(p, a);
  if (n - 1 === 0) {
    s.raffica = 0;
    s.auto = ora + 10; // caricatore finito: si ricarica da solo
  }
  return true;
}

// ---------- mira ----------
/** scambia l'arma della casella con la versione mirata o normale, tenendo blocco e "resta alla morte" del kit */
function blocca(p, slot, si) {
  const inv = inventario(p), it = sicuro(() => inv.getItem(slot)), k = tipoRealistica(it?.typeId);
  if (!k || eMirata(it.typeId) === si) return;
  const n = new ItemStack(`coop:dm_${k}${si ? "_mira" : ""}`, 1);
  n.lockMode = it.lockMode;
  n.keepOnDeath = it.keepOnDeath;
  sicuro(() => inv.setItem(slot, n));
}
function mira(p, a, si) {
  if (si === mirano.has(p.id)) return;
  if (si) mirano.set(p.id, true);
  else mirano.delete(p.id);
  sicuro(() => p.runCommand(si ? `camera @s fov_set ${a.fov} 0.15 linear` : "camera @s fov_clear 0.15 linear"));
  suono(p.dimension, "random.click", p.location, 0.3, si ? 1.6 : 1.3);
}
function posa(p, s) {
  stati.delete(p.id);
  premuto.delete(p.id);
  if (miraPc.has(p.id)) puntaPc(p, false);
  mira(p, undefined, false);
  blocca(p, s.slot, false);
  togliCopie(inventario(p));
  if (s.ricarica) attesa(p, REALISTICHE[s.arma], 1); // ricarica interrotta
  barra(p, "", ""); // toglie i pulsanti
}

// ---------- pulsanti sul telefono (gli stessi codici di Jowa: ui/hud_screen.json) ----------
// Un tocco su un pulsante seleziona per un attimo una casella della barra: lo script se ne accorge e rimette l'arma in mano.
function caselle(inv, slot) {
  const tutte = [7, 6, 5, 4, 3, 2, 1, 0].filter((i) => i !== slot);
  const vuote = tutte.filter((i) => libera(inv, i));
  return [...vuote, ...tutte.filter((i) => !vuote.includes(i))].slice(0, 3);
}
// Con la casella del pulsante vuota, a ogni tocco l'arma spariva dalla mano per un attimo: il mirino si chiudeva e si riapriva
// a ogni sparo. Quindi nelle caselle vuote dei pulsanti c'è una copia senza icona dell'arma in mano ("_tasto", normale o
// mirata: idea di Jowa), che si vede e si muove come l'arma vera. Solo sul telefono; si toglie appena l'arma si mette via.
const eCopia = (id) => !!id?.endsWith("_tasto");
const libera = (inv, i) => {
  const it = sicuro(() => inv.getItem(i), null); // null = casella non letta: non è libera
  return it === undefined || eCopia(it?.typeId);
};
/** sceglie le caselle dei tre pulsanti [mira, spara, ricarica] e in quelle libere mette la copia dell'arma `id` */
export function copiePulsanti(inv, slot, id) {
  const lista = caselle(inv, slot), copia = `${id}_tasto`;
  for (const i of lista) if (libera(inv, i) && sicuro(() => inv.getItem(i))?.typeId !== copia) sicuro(() => inv.setItem(i, new ItemStack(copia, 1)));
  return lista;
}
/** toglie le copie (tranne nelle caselle dette) */
export function togliCopie(inv, tranne = []) {
  if (inv) for (let i = 0; i < inv.size; i++) if (!tranne.includes(i) && eCopia(sicuro(() => inv.getItem(i))?.typeId)) sicuro(() => inv.setItem(i, undefined));
}
function codici(p, s) {
  if (!tocco(p)) return ""; // su PC e console i pulsanti non servono
  const a = REALISTICHE[s.arma], ferma = s.ricarica || (a.otturatore && system.currentTick < s.prossimo);
  const ric = a.otturatore ? "" : `${COD}§q§${s.ric}`; // il fucile a otturatore non ha il pulsante Ricarica
  return `${COD}§m§${s.mira}${COD}§s§${s.spara}${ric}${mirano.has(p.id) ? COD + "§a" : ""}${ferma ? COD + "§c" : ""}${s.raffica === Infinity ? COD + "§v" : ""}§r`;
}

const tocco = (p) => sicuro(() => p.inputInfo.lastInputModeUsed, InputMode.Touch) === InputMode.Touch;

// Tasto destro (LT sul controller). Sul telefono toccare lo schermo spara. Su PC e controller il destro è la MIRA: le armi non
// si "usano" (niente use_modifiers), perché mentre si usa un oggetto Minecraft ignora il tasto sinistro e mirando non si
// sparava. Lo script riceve il destro (itemUse) e scambia l'arma con la sua versione "_mira", come il pulsante del telefono.
// Se tenendo premuto il destro Minecraft ripete il segnale, la mira dura finché il tasto resta premuto; altrimenti un clic
// la accende e uno la spegne. Lo script se ne accorge da solo (Set "ripete"), così funziona in tutti e due i casi.
let modoMira = "shift";
/** dalle Impostazioni della partita (partita.js) */
export function impostaMira(modo) {
  modoMira = modo in MODI_MIRA ? modo : "shift";
  if (modoMira === "shift") miraPc.clear();
}
const premuto = new Map(); // id -> { ultimo, volte }
const ripete = new Set(); // giocatori per cui il destro tenuto premuto ripete il segnale
const miraPc = new Set(); // chi mira col destro (PC e controller)
/** segnale per le animazioni (variable.dm_segnale = mira, dm_ccolpo = colpo col calcio): il Menù della barra diventa una sua copia uguale da
 *  vedere (menuDi). L'arma in mano non si cambia: cambiarla interrompe il destro tenuto premuto. */
function segnale(p, a) {
  const inv = inventario(p);
  if (!inv) return;
  for (let i = 0; i < 9; i++) {
    const it = sicuro(() => inv.getItem(i));
    if (it?.typeId === a || !MENU_VARIANTI.includes(it?.typeId)) continue;
    const n = new ItemStack(a, 1);
    n.lockMode = it.lockMode;
    n.keepOnDeath = it.keepOnDeath;
    sicuro(() => inv.setItem(i, n));
  }
}
const segnalato = new Map(); // id -> Menù della barra messo l'ultima volta
function puntaPc(p, si) {
  if (si) miraPc.add(p.id);
  else miraPc.delete(p.id);
}
function destro(p, s) {
  if (modoMira === "shift") return;
  const r = segnaleDestro(premuto.get(p.id), system.currentTick, miraPc.has(p.id));
  if (r.u) premuto.set(p.id, r.u);
  else premuto.delete(p.id);
  if (r.ripete) ripete.add(p.id);
  if (r.azione === "ripeti") return;
  puntaPc(p, r.azione === "accendi");
}
/** a ogni tick: se il destro tenuto premuto ripete il segnale e il segnale non arriva più, il tasto è stato lasciato */
function lasciato(p, s, ora) {
  if (!destroLasciato(premuto.get(p.id), ripete.has(p.id), ora)) return;
  premuto.delete(p.id);
  puntaPc(p, false);
}
const usando = new Map(); // id -> tick d'inizio dell'uso
world.afterEvents.itemUse.subscribe(({ source: p, itemStack }) => {
  if (p?.typeId !== "minecraft:player" || !tipoRealistica(itemStack?.typeId)) return;
  const s = stati.get(p.id);
  if (!s) return;
  if (!tocco(p)) return modoMira === "shift" ? grilletto(p, s) : destro(p, s);
  if (s.raffica) s.raffica = 0; // toccare lo schermo ferma la raffica
  else spara(p);
});
world.afterEvents.itemStartUse.subscribe(({ source: p, itemStack }) => {
  if (p?.typeId === "minecraft:player" && tipoRealistica(itemStack?.typeId)) usando.set(p.id, system.currentTick);
});
for (const fine of [world.afterEvents.itemStopUse, world.afterEvents.itemReleaseUse]) fine.subscribe(({ source: p }) => usando.delete(p?.id));
// Attacco (tasto sinistro, RT): spara. Minecraft non dice agli add-on quando il tasto sinistro viene lasciato (si sa solo
// quando si preme), quindi "tieni premuto per sparare" non si può fare: il Fucile d'assalto spara 3 colpi a ogni clic,
// poi mezzo secondo di pausa (stati.js: COLPI_A_CLIC, PAUSA_RAFFICA).
// Con la mira a Shift spara il destro (itemUse) e il sinistro colpisce soltanto, col calcio dell'arma.
world.afterEvents.playerSwingStart.subscribe(({ player: p, swingSource }) => {
  if (swingSource !== EntitySwingSource.Attack && swingSource !== EntitySwingSource.Mine) return;
  const s = stati.get(p.id);
  if (!s) return;
  if (modoMira === "shift") return calcio(p, swingSource);
  if (!tocco(p)) grilletto(p, s);
});
// Colpo col calcio: il danno lo fa Minecraft, qui parte l'animazione. Per un attimo il Menù della barra diventa "_calcio" e le
// animazioni lo vedono (dm_ccolpo). Se subito dopo l'arma viene lasciata (Q, la ricarica) non era un colpo: si annulla.
const ultimoCalcio = new Map(), ultimaLasciata = new Map(); // id -> tick
const staColpendo = (p) => system.currentTick - (ultimoCalcio.get(p.id) ?? -99) < CALCIO.segnale;
function aggiornaMenu(p, s, sempre = false) {
  const menu = menuDi(Boolean(s) && staColpendo(p), Boolean(s?.pc));
  if (menu === segnalato.get(p.id) && !sempre) return;
  segnalato.set(p.id, menu);
  segnale(p, menu);
}
function calcio(p, sorgente) {
  const ora = system.currentTick;
  if (!calcioParte(sorgente, ora, ultimoCalcio.get(p.id), ultimaLasciata.get(p.id))) return;
  ultimoCalcio.set(p.id, ora);
  aggiornaMenu(p, stati.get(p.id)); // subito, senza aspettare il tick dopo
}
function lasciata(p) {
  ultimaLasciata.set(p.id, system.currentTick);
  if (!ultimoCalcio.delete(p.id)) return;
  aggiornaMenu(p, stati.get(p.id), true);
}
function grilletto(p, s) {
  if (!REALISTICHE[s.arma].raffica) return spara(p);
  const ora = system.currentTick;
  if (s.raffica || ora < (s.pausa ?? 0) || !spara(p)) return;
  s.raffica = COLPI_A_CLIC - 1;
  s.pausa = prossimaRaffica(ora, REALISTICHE[s.arma].ogni);
}

system.runInterval(() => {
  const ora = system.currentTick;
  for (const [id, f] of ferite) applica(id, f);
  for (const p of world.getAllPlayers()) {
    const scelto = p.selectedSlotIndex;
    let s = stati.get(p.id);
    // pulsante premuto: la selezione è passata alla sua casella -> torna all'arma ed esegue
    // Solo sul telefono: su PC i tasti numerici scelgono le caselle davvero (granate.js), non sono pulsanti.
    const tasto = !s || scelto === s.slot || !tocco(p) ? undefined : ["mira", "spara", "ric"].find((k) => s[k] === scelto);
    if (tasto) {
      const it = sicuro(() => inventario(p).getItem(s.slot));
      if (tipoRealistica(it?.typeId) === s.arma) {
        sicuro(() => (p.selectedSlotIndex = s.slot));
        const chiave = `${p.id}|${tasto}`, passati = ora - (ultimoTasto.get(chiave) ?? -99); // un tocco può arrivare due volte
        ultimoTasto.set(chiave, ora);
        if (tasto === "mira") {
          if (passati > 12) blocca(p, s.slot, !eMirata(it.typeId));
        } else if (tasto === "ric") {
          if (passati > 12) ricarica(p);
        } else if (passati > 4) {
          if (s.raffica) s.raffica = 0;
          else if (spara(p) && REALISTICHE[s.arma].raffica && colpi(p, s.arma)) s.raffica = Infinity;
        }
        continue;
      }
    }
    const id = sicuro(() => inventario(p).getItem(scelto))?.typeId, arma = tipoRealistica(id);
    if (ora % 10 === 0) for (let i = 0; i < 9; i++) if (i !== scelto) blocca(p, i, false); // un'arma mirata spostata altrove torna normale
    if (s && (s.arma !== arma || s.slot !== scelto)) {
      posa(p, s);
      s = undefined;
    }
    if (ora % 10 === 0) togliCopie(inventario(p), s && tocco(p) ? [s.mira, s.spara, s.ric] : []); // spostate a mano, o passati al PC
    // Shift tenuto premuto (non sul telefono, dove Accovacciati è un interruttore e c'è il pulsante Mira)
    const shift = !!arma && !tocco(p) && sicuro(() => p.isSneaking, false);
    const pc = !!arma && miraAttiva(modoMira, miraPc.has(p.id), shift);
    if (s) s.pc = pc;
    aggiornaMenu(p, arma ? s ?? { pc } : undefined, ora % 10 === 0); // anche ogni 10 tick: un Menù rimasto per sbaglio si sistema
    if (!arma) continue;
    const a = REALISTICHE[arma];
    if (!s) {
      s = { arma, slot: scelto, raffica: 0, prossimo: ora + 6, vuota: ora + 5, mostra: 0, auto: 0 };
      stati.set(p.id, s);
      if (!a.otturatore && !avvisati.has(p.id) && !tocco(p)) {
        avvisati.add(p.id);
        sicuro(() => p.sendMessage(SPIEGA_RICARICA()));
      }
    }
    if (s.vuota && ora >= s.vuota) {
      s.vuota = 0;
      if (!a.otturatore && !colpi(p, arma) && !s.ricarica) attesa(p, a, ATTESA.VUOTA); // presa in mano scarica: carrello indietro
    }
    if (daRicaricare.get(p.id) === arma) {
      daRicaricare.delete(p.id);
      ricarica(p);
    }
    lasciato(p, s, ora);
    const inizio = usando.get(p.id);
    mira(p, a, eMirata(id) || pc || (inizio !== undefined && ora - inizio >= 3));
    if (s.ricarica) {
      if (s.ricarica.inserito && ora >= s.ricarica.inserito) {
        s.ricarica.inserito = 0;
        caricatori.set(`${p.id}|${arma}`, a.colpi);
      }
      if (ora >= s.ricarica.fine) s.ricarica = undefined;
    } else if (s.auto && ora >= s.auto) {
      s.auto = 0;
      ricarica(p);
    } else if (s.raffica > 0 && ora >= s.prossimo) {
      if (!spara(p)) s.raffica = 0;
      else if (s.raffica !== Infinity) s.raffica--;
    }
    if (tocco(p)) [s.mira, s.spara, s.ric] = copiePulsanti(inventario(p), scelto, id);
    // Mentre spara a raffica il numero dei colpi non si aggiorna (riscrivere ogni colpo farebbe perdere i tocchi): si vede appena si ferma.
    if (!s.raffica) s.testo = testoArma(p, s);
    barra(p, s.testo ?? testoArma(p, s), codici(p, s));
  }
}, 1);

// ---------- ricarica da PC e controller: il tasto "Lascia oggetto" ----------
// Minecraft non dice agli add-on quando si preme R o X/Quadrato (gli script leggono solo Salto e Accovacciati). Le armi da
// fuoco realistiche quindi non sono bloccate nell'inventario: quando un giocatore la lascia cadere (Q su PC, B/Cerchio sul
// controller, o il tasto che ha scelto in Impostazioni: R, X/Quadrato) l'arma torna subito in mano e parte la ricarica.
const daRicaricare = new Map(); // id giocatore -> arma
/** l'arma realistica come la si dà nel kit: non bloccata (serve a ricaricarla lasciandola cadere), resta alla morte */
export function armaRealistica(k) {
  const it = new ItemStack(`coop:dm_${k}`, 1);
  it.keepOnDeath = true;
  return it;
}
world.afterEvents.entitySpawn.subscribe(({ entity: e }) => {
  if (e?.typeId !== "minecraft:item") return;
  const it = sicuro(() => e.getComponent("minecraft:item")?.itemStack), k = tipoRealistica(it?.typeId);
  if (eCopia(it?.typeId)) return sicuro(() => e.remove()); // copia di un pulsante lasciata cadere: sparisce
  if (!k) return;
  const [p] = sicuro(() => e.dimension.getPlayers({ location: e.location, maxDistance: 4, closest: 1 }), []);
  if (!p) return;
  const inv = inventario(p);
  if (!inv) return;
  lasciata(p);
  sicuro(() => e.remove());
  const scelto = p.selectedSlotIndex;
  if (!sicuro(() => inv.getItem(scelto), true)) inv.setItem(scelto, armaRealistica(k));
  else {
    sicuro(() => inv.addItem(armaRealistica(k)));
    for (let i = 0; i < 9; i++) if (tipoRealistica(sicuro(() => inv.getItem(i))?.typeId) === k) sicuro(() => (p.selectedSlotIndex = i));
  }
  daRicaricare.set(p.id, k);
});
const avvisati = new Set(); // a chi gioca da PC o controller il tasto della ricarica si spiega una volta
const SPIEGA_RICARICA = () =>
  ({ entrambe: "§7Mira: clic §fdestro§7 (accende e spegne) o tieni premuto §fShift§7. ", destro: "§7Mira: clic §fdestro§7 (accende e spegne). ", shift: "§7Mira: tieni premuto §fShift§7. Spara col §fdestro§7, colpisci col §fsinistro§7. " })[modoMira] +
  "§7Ricarica: tasto §fLascia oggetto§7 (Q sul PC). Per ricaricare con §fR§7, o con §fX/Quadrato§7 sul controller, assegna quel tasto a §fLascia oggetto§7 in Impostazioni → Tastiera e mouse / Controller.";

world.afterEvents.playerLeave.subscribe(({ playerId: id }) => {
  stati.delete(id);
  daRicaricare.delete(id);
  avvisati.delete(id);
  mirano.delete(id);
  usando.delete(id);
  premuto.delete(id);
  ripete.delete(id);
  miraPc.delete(id);
  segnalato.delete(id);
  ultimoCalcio.delete(id);
  ultimaLasciata.delete(id);
  for (const k of ["mira", "spara", "ric"]) ultimoTasto.delete(`${id}|${k}`);
  for (const k of Object.keys(REALISTICHE)) caricatori.delete(`${id}|${k}`);
});
