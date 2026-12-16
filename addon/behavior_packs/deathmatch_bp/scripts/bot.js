// Il bot della "Prova con un bot" (partita.js): un nemico comandato dal gioco, per provare la partita da soli.
// Si muove da solo verso il nemico (entities/dm_bot.json: cammina e aggira i muri); quando lo vede da vicino si sposta e spara
// a raffiche. Qui si decide cosa fa e quando spara; numeri in BOT (stati.js). Aspetto: il predone di Terra Bruciata.
import { world, system, Difficulty, EntityDamageCause } from "@minecraft/server";
import { colpo, puoFerire } from "./armi.js";
import { ARMI } from "./armeria_dati.js";
import { BOT, REALISTICHE, dispersione, modoBot } from "./stati.js";

export const TIPO_BOT = "coop:dm_bot";
const BERSAGLIO = "coop_dm_bersaglio"; // etichetta di chi il bot insegue (la legge entities/dm_bot.json)
const ZONA = "coop_dm_bot"; // l'arena resta caricata anche dove il giocatore è lontano
const sicuro = (f, d) => {
  try {
    return f();
  } catch {
    return d;
  }
};
const bots = new Map(); // id entità -> { e, stile, bersagli, attivo, sblocca, modo, visto, prossimo, raffiche, cieco, fermo, dove }
const caso = (da, a) => da + Math.floor(Math.random() * (a - da + 1));
const dim = () => world.getDimension("overworld");

/** tiene caricata l'arena (e toglie "Pacifica", dove i mob non attaccano) finché dura la prova */
export async function preparaArena(area) {
  if (sicuro(() => world.getDifficulty()) === Difficulty.Peaceful) sicuro(() => world.setDifficulty(Difficulty.Normal));
  const tam = world.tickingAreaManager;
  const opzioni = { dimension: dim(), from: area.min, to: area.max };
  sicuro(() => tam.hasTickingArea(ZONA) && tam.removeTickingArea(ZONA));
  if (sicuro(() => tam.hasCapacity(opzioni), false)) await tam.createTickingArea(ZONA, opzioni).catch(() => undefined);
}

/** crea il bot in un punto. opzioni: { stile delle armi, bersagli() = entità nemiche, attivo() = può agire, sblocca() = punto dove spostarlo se si incastra } */
export function creaBot(punto, opzioni) {
  const e = sicuro(() => dim().spawnEntity(TIPO_BOT, { x: punto.x + 0.5, y: punto.y, z: punto.z + 0.5 }));
  if (!e) return undefined; // zona non ancora caricata: chi chiama riprova
  sicuro(() => e.triggerEvent(opzioni.stile === "realistiche" ? "coop:realistico" : "coop:classico"));
  const ora = system.currentTick;
  bots.set(e.id, { e, ...opzioni, modo: undefined, visto: undefined, perso: 0, prossimo: ora + 20, raffiche: 0, cieco: 0, fermo: 0, dove: e.location });
  return e;
}

/** fine della prova: via i bot, le etichette e la zona caricata */
export function togliBot() {
  for (const { e } of bots.values()) sicuro(() => e.isValid && e.remove());
  bots.clear();
  for (const p of world.getAllPlayers()) sicuro(() => p.removeTag(BERSAGLIO));
  sicuro(() => world.tickingAreaManager.hasTickingArea(ZONA) && world.tickingAreaManager.removeTickingArea(ZONA));
}

/** Flashbang: il bot non vede e non spara per un po' */
export function accecaBot(e, secondi) {
  const b = bots.get(e.id);
  if (b) b.cieco = Math.max(b.cieco, system.currentTick + secondi * 20);
}

const distanza = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function vede(e, chi) {
  const o = e.getHeadLocation(), t = chi.getHeadLocation(), d = distanza(o, t);
  if (d < 1) return true;
  const dir = { x: (t.x - o.x) / d, y: (t.y - o.y) / d, z: (t.z - o.z) / d };
  return !sicuro(() => e.dimension.getBlockFromRay(o, dir, { maxDistance: d - 0.3, includeLiquidBlocks: false, includePassableBlocks: false }), true);
}
function girato(e, chi) {
  const o = e.getHeadLocation(), t = chi.getHeadLocation(), d = distanza(o, t) || 1;
  sicuro(() => e.setRotation({ x: (-Math.asin((t.y - o.y) / d) * 180) / Math.PI, y: (Math.atan2(-(t.x - o.x), t.z - o.z) * 180) / Math.PI }));
}

// Una raffica: ogni colpo è un raggio vero con la sua dispersione; il danno si somma e arriva con l'ultimo colpo (dopo una ferita
// Minecraft rende invulnerabili per mezzo secondo).
function raffica(b, chi) {
  const feriti = new Map();
  for (let n = 0; n < BOT.raffica; n++)
    system.runTimeout(() => {
      if (!sicuro(() => b.e.isValid && chi.isValid, false) || !b.attivo()) return;
      girato(b.e, chi);
      const o = b.e.getHeadLocation(), t = chi.getHeadLocation(), d = distanza(o, t) || 1;
      const mira = { x: (t.x - o.x) / d, y: (t.y - 0.4 - o.y) / d, z: (t.z - o.z) / d }; // al petto
      const suoni = b.stile === "realistiche" ? REALISTICHE.assalto.sparo : [[ARMI.carabina.suono, 1.4, 1]];
      for (const [id, volume, pitch] of suoni) sicuro(() => b.e.dimension.playSound(id, b.e.location, { volume, pitch }));
      for (const { entita } of colpo(b.e.dimension, o, dispersione(mira, BOT.sparsa, Math.random(), Math.random()), "carabina", b.e)) {
        const f = feriti.get(entita.id) ?? { entita, danno: 0 };
        f.danno += BOT.danno;
        feriti.set(entita.id, f);
      }
      if (n < BOT.raffica - 1) return;
      for (const { entita, danno } of feriti.values())
        if (puoFerire(b.e, entita)) sicuro(() => entita.applyDamage(danno, { cause: EntityDamageCause.entityAttack, damagingEntity: b.e }));
    }, n * BOT.ogni);
}

function agisci(b, ora) {
  const nemici = b.bersagli().filter((n) => sicuro(() => n.isValid && n.dimension.id === b.e.dimension.id, false));
  if (ora % 10 === 0) {
    const ids = new Set(nemici.map((n) => n.id));
    for (const p of world.getAllPlayers()) if (p.hasTag(BERSAGLIO) !== ids.has(p.id)) ids.has(p.id) ? p.addTag(BERSAGLIO) : p.removeTag(BERSAGLIO);
    for (const n of nemici) if (!n.hasTag(BERSAGLIO)) n.addTag(BERSAGLIO);
  }
  const qui = b.e.location;
  const chi = nemici.sort((x, y) => distanza(x.location, qui) - distanza(y.location, qui))[0];
  const d = chi ? distanza(chi.location, qui) : Infinity;
  if (ora % 5 === 0) {
    const si = Boolean(chi) && ora >= b.cieco && d <= BOT.portata && vede(b.e, chi);
    if (si) {
      b.visto ??= ora;
      b.perso = ora;
    } else if (ora - b.perso > 20) b.visto = undefined; // perso di vista per un secondo: la prossima volta deve di nuovo reagire
    b.vede = si;
    const modo = modoBot(si, d);
    if (modo !== b.modo) {
      b.modo = modo;
      sicuro(() => b.e.triggerEvent(`coop:${modo}`));
    }
  }
  // Incastrato mentre insegue (8 secondi senza muoversi): riparte da un altro punto della mappa.
  if (ora % 20 === 0) {
    b.fermo = b.modo === "insegui" && chi && ora >= b.cieco && distanza(qui, b.dove) < 0.5 ? b.fermo + 1 : 0;
    b.dove = qui;
    const punto = b.fermo >= 8 ? b.sblocca?.() : undefined;
    if (punto) {
      b.fermo = 0;
      sicuro(() => b.e.teleport({ x: punto.x + 0.5, y: punto.y, z: punto.z + 0.5 }));
    }
  }
  if (!b.vede || !chi || ora < b.prossimo || ora < b.cieco || ora - b.visto < BOT.reazione) return;
  b.raffiche++;
  b.prossimo = ora + BOT.raffica * BOT.ogni + caso(...BOT.pausa);
  if (b.raffiche % BOT.caricatore === 0) {
    b.prossimo = ora + BOT.ricarica;
    system.runTimeout(() => sicuro(() => b.e.dimension.playSound("armor.equip_iron", b.e.location, { pitch: 0.8 })), 15);
  }
  raffica(b, chi);
}

system.runInterval(() => {
  const ora = system.currentTick;
  for (const [id, b] of bots) {
    if (!sicuro(() => b.e.isValid, false)) bots.delete(id);
    else if (sicuro(() => b.e.getComponent("minecraft:health").currentValue > 0, false) && b.attivo()) agisci(b, ora);
  }
  // Bot rimasti da una prova interrotta chiudendo il mondo: via.
  if (ora % 40 === 0) for (const e of sicuro(() => dim().getEntities({ type: TIPO_BOT }), [])) if (!bots.has(e.id) && e.getComponent("minecraft:health")?.currentValue > 0) sicuro(() => e.remove());
}, 1);
world.afterEvents.worldLoad.subscribe(togliBot);
