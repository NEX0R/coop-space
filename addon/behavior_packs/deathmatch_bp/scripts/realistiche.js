// Le armi realistiche di Jowa (dalla sua mod Dino Genesis): Fucile di precisione, Pistola semiautomatica, Fucile d'assalto.
// Grafica, animazioni e pulsanti sono i suoi (copiati con scripts/armi-jowa-deathmatch.mjs); questa è la logica, presa dal suo
// armi.js e fucile.js e adattata al Deathmatch: colpi infiniti con il caricatore, danni solo agli avversari, niente dardi.
// Comandi: PC tasto destro = mira, sinistro = spara; controller LT = mira, RT = spara; telefono pulsanti Mira, Spara, Ricarica
// (e toccare lo schermo spara). La mira scambia l'arma con la sua versione "_mira": le animazioni e la lente guardano il nome.
// Le animazioni capiscono cosa succede dalla DURATA dell'attesa (cooldown) dell'oggetto: vedi attesaDopoColpo in stati.js.
import { world, system, ItemStack, InputMode, EntitySwingSource, EntityDamageCause, MolangVariableMap } from "@minecraft/server";
import { puoSparare, puoFerire } from "./armi.js";
import { REALISTICHE, ATTESA, attesaDopoColpo } from "./stati.js";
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
const NON_BERSAGLI = new Set(["minecraft:item", "minecraft:xp_orb", "minecraft:arrow", "minecraft:armor_stand", "coop:dm_riga", "coop:dm_tabellone"]);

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

function colpo(p, a) {
  const dim = p.dimension, o = p.getHeadLocation(), d = p.getViewDirection();
  let fine = a.portata, foro;
  const bh = sicuro(() => p.getBlockFromViewDirection({ maxDistance: a.portata, includeLiquidBlocks: false, includePassableBlocks: false }));
  if (bh?.block) {
    const b = bh.block.location, f = bh.faceLocation ?? { x: 0.5, y: 0.5, z: 0.5 }, n = FACCE[bh.face];
    fine = Math.hypot(b.x + f.x - o.x, b.y + f.y - o.y, b.z + f.z - o.z);
    if (n) foro = { n, dove: { x: b.x + f.x + n[0] * 0.015, y: b.y + f.y + n[1] * 0.015, z: b.z + f.z + n[2] * 0.015 } };
  }
  const preso = (sicuro(() => p.getEntitiesFromViewDirection({ maxDistance: a.portata }), []) ?? [])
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
    suono(dim, "random.click", foro.dove, 0.5, 2);
    // Due fori, orientati con la normale della faccia e al contrario: il quadratino si vede da un lato solo, così uno si vede sempre.
    for (const segno of [1, -1]) {
      const v = new MolangVariableMap();
      v.setFloat("variable.nx", foro.n[0] * segno);
      v.setFloat("variable.ny", foro.n[1] * segno);
      v.setFloat("variable.nz", foro.n[2] * segno);
      sicuro(() => dim.spawnParticle("coop:dm_foro", foro.dove, v));
    }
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
  mira(p, undefined, false);
  blocca(p, s.slot, false);
  if (s.ricarica) attesa(p, REALISTICHE[s.arma], 1); // ricarica interrotta
  barra(p, "", ""); // toglie i pulsanti
}

// ---------- pulsanti sul telefono (gli stessi codici di Jowa: ui/hud_screen.json) ----------
// Un tocco su un pulsante seleziona per un attimo una casella della barra: lo script se ne accorge e rimette l'arma in mano.
function caselle(p, slot) {
  const inv = inventario(p), tutte = [7, 6, 5, 4, 3, 2, 1, 0].filter((i) => i !== slot);
  const vuote = tutte.filter((i) => !sicuro(() => inv.getItem(i), true));
  return [...vuote, ...tutte.filter((i) => !vuote.includes(i))].slice(0, 3);
}
function codici(p, s) {
  if (!tocco(p)) return ""; // su PC e console i pulsanti non servono
  const a = REALISTICHE[s.arma], ferma = s.ricarica || (a.otturatore && system.currentTick < s.prossimo);
  const ric = a.otturatore ? "" : `${COD}§q§${s.ric}`; // il fucile a otturatore non ha il pulsante Ricarica
  return `${COD}§m§${s.mira}${COD}§s§${s.spara}${ric}${mirano.has(p.id) ? COD + "§a" : ""}${ferma ? COD + "§c" : ""}${s.raffica === Infinity ? COD + "§v" : ""}§r`;
}

const tocco = (p) => sicuro(() => p.inputInfo.lastInputModeUsed, InputMode.Touch) === InputMode.Touch;

// Uso dell'oggetto (tasto destro, LT, tocco sullo schermo): sul telefono spara, altrimenti accende o spegne la mira.
// Tenendo premuto il tasto destro il gioco ripete l'uso (anche perché l'arma viene scambiata con la versione mirata):
// la mira cambia solo se il tasto era stato lasciato, cioè se da almeno 6 tick non arrivavano usi.
const ultimoUso = new Map();
world.afterEvents.itemUse.subscribe(({ source: p, itemStack }) => {
  if (p?.typeId !== "minecraft:player" || !tipoRealistica(itemStack?.typeId)) return;
  const s = stati.get(p.id), ora = system.currentTick, prima = ultimoUso.get(p.id) ?? -99;
  ultimoUso.set(p.id, ora);
  if (!s) return;
  if (tocco(p)) {
    if (s.raffica) s.raffica = 0; // toccare lo schermo ferma la raffica
    else spara(p);
  } else if (ora - prima > 6) blocca(p, s.slot, !eMirata(itemStack.typeId));
});
// Attacco (tasto sinistro, RT): spara. Minecraft non dice agli add-on quando il tasto viene lasciato, quindi il Fucile
// d'assalto fa come il pulsante Spara di Jowa: un clic fa partire la raffica, il clic dopo la ferma.
world.afterEvents.playerSwingStart.subscribe(({ player: p, swingSource }) => {
  if (swingSource !== EntitySwingSource.Attack && swingSource !== EntitySwingSource.Mine) return;
  const s = stati.get(p.id);
  if (!s || tocco(p)) return;
  if (!REALISTICHE[s.arma].raffica) return spara(p);
  if (s.raffica) s.raffica = 0;
  else if (spara(p) && colpi(p, s.arma)) s.raffica = Infinity;
});

system.runInterval(() => {
  const ora = system.currentTick;
  for (const [id, f] of ferite) applica(id, f);
  for (const p of world.getAllPlayers()) {
    const scelto = p.selectedSlotIndex;
    let s = stati.get(p.id);
    // pulsante premuto: la selezione è passata alla sua casella -> torna all'arma ed esegue
    const tasto = !s || scelto === s.slot ? undefined : ["mira", "spara", "ric"].find((k) => s[k] === scelto);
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
    if (!arma) continue;
    const a = REALISTICHE[arma];
    if (!s) {
      s = { arma, slot: scelto, raffica: 0, prossimo: ora + 6, vuota: ora + 5, mostra: 0, auto: 0 };
      stati.set(p.id, s);
    }
    if (s.vuota && ora >= s.vuota) {
      s.vuota = 0;
      if (!a.otturatore && !colpi(p, arma) && !s.ricarica) attesa(p, a, ATTESA.VUOTA); // presa in mano scarica: carrello indietro
    }
    mira(p, a, eMirata(id));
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
    [s.mira, s.spara, s.ric] = caselle(p, scelto);
    // Mentre spara a raffica il numero dei colpi non si aggiorna (riscrivere ogni colpo farebbe perdere i tocchi): si vede appena si ferma.
    if (!s.raffica) s.testo = testoArma(p, s);
    barra(p, s.testo ?? testoArma(p, s), codici(p, s));
  }
}, 1);

world.afterEvents.playerLeave.subscribe(({ playerId: id }) => {
  stati.delete(id);
  mirano.delete(id);
  ultimoUso.delete(id);
  for (const k of ["mira", "spara", "ric"]) ultimoTasto.delete(`${id}|${k}`);
  for (const k of Object.keys(REALISTICHE)) caricatori.delete(`${id}|${k}`);
});
