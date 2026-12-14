// Vita nel Deathmatch: ricarica da sola (Impostazioni → "Vita che si ricarica da sola") e Bende.
// - no: la vita non torna da sola (regola del mondo naturalRegeneration spenta);
// - lenta: quella di Minecraft (com'era all'inizio);
// - veloce: come in COD, la fa questo file (vitaDopo in stati.js), con la regola di Minecraft spenta.
// Le Bende (coop:dm_bende, disegno di Lepsy da Terra Bruciata) si tengono premute 1 secondo e ridanno 30 HP.
import { world, system, GameMode, EntityComponentTypes, ItemStack } from "@minecraft/server";
import { vitaDopo, curaBende } from "./stati.js";

const sicuro = (f, d) => {
  try {
    return f();
  } catch {
    return d;
  }
};
let modo = "lenta";
const ferito = new Map(); // id giocatore -> tick dell'ultima ferita

export function impostaRicarica(nuovo) {
  modo = nuovo;
  sicuro(() => (world.gameRules.naturalRegeneration = modo === "lenta"));
}

world.afterEvents.entityHurt.subscribe(({ hurtEntity: e }) => {
  if (e?.typeId === "minecraft:player") ferito.set(e.id, system.currentTick);
});

system.runInterval(() => {
  if (modo !== "veloce") return;
  const ora = system.currentTick;
  for (const p of world.getAllPlayers()) {
    const v = sicuro(() => p.getComponent(EntityComponentTypes.Health));
    if (!v) continue;
    const nuova = vitaDopo(modo, v.currentValue, v.effectiveMax, ora - (ferito.get(p.id) ?? -1e9), ora);
    if (nuova !== v.currentValue) sicuro(() => v.setCurrentValue(nuova));
  }
}, 1);

/** toglie una benda dalla mano, tenendo blocco e "resta alla morte" */
function consuma(p) {
  const inv = sicuro(() => p.getComponent(EntityComponentTypes.Inventory).container), slot = p.selectedSlotIndex;
  const it = sicuro(() => inv.getItem(slot));
  if (it?.typeId !== "coop:dm_bende") return;
  if (it.amount <= 1) return sicuro(() => inv.setItem(slot, undefined));
  const n = new ItemStack("coop:dm_bende", it.amount - 1);
  n.lockMode = it.lockMode;
  n.keepOnDeath = it.keepOnDeath;
  sicuro(() => inv.setItem(slot, n));
}

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("coop:dm_bende", {
    onCompleteUse({ source: p }) {
      if (p?.typeId !== "minecraft:player") return;
      system.run(() => {
        const v = sicuro(() => p.getComponent(EntityComponentTypes.Health));
        if (!v) return;
        const nuova = curaBende(v.currentValue, v.effectiveMax);
        if (nuova === v.currentValue) return sicuro(() => p.sendMessage("§eHai già tutta la vita: la benda non si consuma."));
        sicuro(() => v.setCurrentValue(nuova));
        if (sicuro(() => p.getGameMode()) !== GameMode.Creative) consuma(p);
        sicuro(() => p.dimension.playSound("armor.equip_leather", p.location));
      });
    },
  });
});

world.afterEvents.itemStartUse.subscribe(({ itemStack, source: p }) => {
  if (itemStack?.typeId === "coop:dm_bende") sicuro(() => p.dimension.playSound("item.book.page_turn", p.location, { pitch: 0.7 }));
});
world.afterEvents.playerLeave.subscribe(({ playerId }) => ferito.delete(playerId));
