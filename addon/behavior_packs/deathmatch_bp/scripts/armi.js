// Le armi da fuoco del Deathmatch: copie di quelle di Terra Bruciata (stessi numeri, armeria_dati.js).
// Il colpo arriva subito, come un raggio (copiato da colpo() di Terra Bruciata). Colpi infiniti, ma con il caricatore:
// quando è vuoto si ricarica da solo in 2 secondi.
import { EntityDamageCause, system } from "@minecraft/server";
import { ARMI, TICK_RAFFICA, conDispersione } from "./armeria_dati.js";
import { dopoSparo } from "./stati.js";

export const CARICATORI = Object.freeze({ carabina: 24, fucile_caccia: 6, fucile_aurora: 4, pistola_revisionata: 12, revolver: 6 });
export const TICK_RICARICA = 40;

const ultimoColpo = new Map(); // giocatore -> tick dell'ultimo colpo
const caricatori = new Map(); // giocatore -> { arma: colpi }
const ricariche = new Map(); // giocatore -> { arma, fine }

// Chi può ferire chi lo decide la partita (niente danno agli alleati né fuori dalla partita).
let regole = { puoSparare: () => true, puoFerire: () => true };
export function impostaRegole(nuove) {
  regole = { ...regole, ...nuove };
}
// Le stesse regole valgono per le armi realistiche (realistiche.js).
export const puoSparare = (p) => regole.puoSparare(p);
export const puoFerire = (p, e) => regole.puoFerire(p, e);

const colpiDi = (player, id) => caricatori.get(player.id)?.[id] ?? CARICATORI[id];

// Per la barra in basso: colpi nell'arma in mano, oppure undefined se in mano non c'è un'arma da fuoco.
export function statoArma(player, id) {
  if (!ARMI[id]) return undefined;
  const r = ricariche.get(player.id);
  if (r?.arma === id) return { colpi: 0, capienza: CARICATORI[id], ricarica: Math.max(0, r.fine - system.currentTick) };
  return { colpi: colpiDi(player, id), capienza: CARICATORI[id], ricarica: 0 };
}

// Caricatori pieni (a ogni rinascita e a inizio partita).
export function ricaricaTutto(player) {
  caricatori.delete(player.id);
  ricariche.delete(player.id);
}

// Un colpo (tutti i pallini) da `testa` verso `dir`: dà [{ entita, danno }] con il danno già sommato per entità.
export function colpo(dim, testa, dir, id, chi, caso = Math.random) {
  const a = ARMI[id], danni = new Map();
  for (let k = 0; k < a.pallini; k++) {
    const d = conDispersione(dir, a.dispersione, caso(), caso());
    let muro = a.portata;
    try {
      const b = dim.getBlockFromRay(testa, d, { maxDistance: a.portata, includeLiquidBlocks: false, includePassableBlocks: false });
      // faceLocation ha 0 sull'asse della faccia anche per Sopra, Est e Sud (dove la faccia sta a 1): si aggiunge 1 lì.
      if (b) muro = Math.hypot(b.block.x + b.faceLocation.x + (b.face === "East" ? 1 : 0) - testa.x, b.block.y + b.faceLocation.y + (b.face === "Up" ? 1 : 0) - testa.y, b.block.z + b.faceLocation.z + (b.face === "South" ? 1 : 0) - testa.z);
    } catch {
      // fuori dal mondo caricato
    }
    const presi = dim
      .getEntitiesFromRay(testa, d, { maxDistance: a.portata })
      .filter((h) => h.distance <= muro && h.entity.id !== chi?.id && h.entity.typeId !== "minecraft:item" && h.entity.typeId !== "minecraft:arrow" && !h.entity.typeId.endsWith("_lanciata"))
      .slice(0, a.attraversa);
    const fine = presi.length ? presi[presi.length - 1].distance : muro;
    if (k < 3)
      for (let t = 1.5; t < fine; t += a.pallini > 1 ? 2.5 : 1.5)
        try {
          dim.spawnParticle("minecraft:basic_crit_particle", { x: testa.x + d.x * t, y: testa.y + d.y * t - 0.1, z: testa.z + d.z * t });
        } catch {
          // fuori dal mondo caricato
        }
    for (const h of presi) {
      const v = danni.get(h.entity.id) ?? { entita: h.entity, danno: 0 };
      v.danno += a.danno;
      danni.set(h.entity.id, v);
    }
  }
  return [...danni.values()];
}

function ferisci(colpiti, player) {
  for (const { entita, danno } of colpiti)
    try {
      if (entita.isValid && regole.puoFerire(player, entita)) entita.applyDamage(danno, { cause: EntityDamageCause.entityAttack, damagingEntity: player });
    } catch {
      // già morto
    }
}

function iniziaRicarica(player, id) {
  const fine = system.currentTick + TICK_RICARICA;
  ricariche.set(player.id, { arma: id, fine });
  player.dimension.playSound("armor.equip_iron", player.location, { pitch: 0.8 });
  system.runTimeout(() => {
    if (ricariche.get(player.id)?.fine !== fine) return;
    ricariche.delete(player.id);
    const c = caricatori.get(player.id) ?? {};
    c[id] = CARICATORI[id];
    caricatori.set(player.id, c);
    if (player.isValid) player.dimension.playSound("random.click", player.location, { pitch: 1.2 });
  }, TICK_RICARICA);
}

export function spara(player, id) {
  const a = ARMI[id], ora = system.currentTick;
  if (!a || !regole.puoSparare(player)) return "no";
  if (ricariche.get(player.id)) return "ricarica";
  if (ora - (ultimoColpo.get(player.id) ?? -99) < a.cadenza) return "attesa";
  ultimoColpo.set(player.id, ora);
  const dim = player.dimension, totale = new Map();
  // La raffica (carabina): un colpo ogni TICK_RAFFICA; il danno di tutta la raffica arriva con l'ultimo colpo.
  const uno = (n) => {
    // Ogni colpo ricontrolla se può ancora sparare: se nel frattempo è stato eliminato (o la partita è
    // finita per obiettivo) la raffica si ferma e il danno accumulato non viene applicato dalla hub.
    if (!player.isValid || !regole.puoSparare(player)) return;
    const colpi = colpiDi(player, id);
    if (colpi > 0) {
      const dopo = dopoSparo(colpi, CARICATORI[id]);
      const c = caricatori.get(player.id) ?? {};
      c[id] = dopo.colpi;
      caricatori.set(player.id, c);
      dim.playSound(a.suono, player.location, { volume: 1.4, pitch: 0.95 + Math.random() * 0.1 });
      for (const k of colpo(dim, player.getHeadLocation(), player.getViewDirection(), id, player)) {
        const v = totale.get(k.entita.id) ?? { entita: k.entita, danno: 0 };
        v.danno += k.danno;
        totale.set(k.entita.id, v);
      }
      if (dopo.ricarica) {
        ferisci([...totale.values()], player);
        return iniziaRicarica(player, id);
      }
    }
    if (n + 1 < a.raffica) system.runTimeout(() => uno(n + 1), TICK_RAFFICA);
    else ferisci([...totale.values()], player);
  };
  uno(0);
  return "sparato";
}

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("coop:dm_arma", {
    onUse({ source, itemStack }) {
      if (source?.typeId === "minecraft:player" && itemStack) system.run(() => spara(source, itemStack.typeId.replace("coop:dm_", "")));
    },
  });
});
