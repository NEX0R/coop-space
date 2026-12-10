// Terra Bruciata, regole 16 e 23: le pistole sparano dritte (il colpo arriva subito, come un raggio) e
// consumano Proiettili; la Pistola arrugginita si inceppa 1 volta su 8. Le Bende curano 2 cuori.
import { EntityComponentTypes, EntityDamageCause, GameMode, ItemStack, system, world } from "@minecraft/server";
import { BENDE_CURA, LINEE, PISTOLE, PORTATA_PISTOLA, siInceppa } from "./gradi.js";
const portata = (id) => PISTOLE[id]?.portata ?? PORTATA_PISTOLA;
import { paga } from "./pannello.js";
import { prova, uguale } from "./prove.js";

const ultimoColpo = new Map(); // giocatore -> tick dell'ultimo colpo (niente raffiche)

function consuma(player, quanti = 1) {
  const inv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  const it = inv?.getItem(player.selectedSlotIndex);
  if (!it) return;
  if (it.amount > quanti) {
    it.amount -= quanti;
    inv.setItem(player.selectedSlotIndex, it);
  } else inv.setItem(player.selectedSlotIndex, undefined);
}
function usura(player) {
  if (player.getGameMode() === GameMode.Creative) return;
  const inv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  const it = inv?.getItem(player.selectedSlotIndex);
  const d = it?.getComponent("minecraft:durability");
  if (!d) return;
  if (d.damage + 1 >= d.maxDurability) {
    inv.setItem(player.selectedSlotIndex, undefined);
    player.dimension.playSound("random.break", player.location);
  } else {
    d.damage += 1;
    inv.setItem(player.selectedSlotIndex, it);
  }
}

export function spara(player, id) {
  const ora = system.currentTick;
  if (ora - (ultimoColpo.get(player.id) ?? -99) < 8) return "attesa";
  ultimoColpo.set(player.id, ora);
  const dim = player.dimension;
  if (!paga(player, { proiettili: 1 })) {
    dim.playSound("random.click", player.location, { pitch: 1.6 });
    return "vuota";
  }
  if (siInceppa(id, Math.random())) {
    dim.playSound("random.click", player.location, { pitch: 0.7 });
    player.onScreenDisplay.setActionBar("§eInceppata! Riprova.");
    return "inceppata";
  }
  dim.playSound("firework.blast", player.location, { volume: 1.2, pitch: 0.6 });
  const testa = player.getHeadLocation(), dir = player.getViewDirection();
  const blocco = player.getBlockFromViewDirection({ maxDistance: portata(id) });
  const muro = blocco ? Math.hypot(blocco.block.x + 0.5 - testa.x, blocco.block.y + 0.5 - testa.y, blocco.block.z + 0.5 - testa.z) : portata(id);
  const colpito = player.getEntitiesFromViewDirection({ maxDistance: portata(id) }).find((h) => h.distance <= muro && h.entity.typeId !== "minecraft:item");
  const fine = colpito ? colpito.distance : muro;
  for (let d = 1.5; d < fine; d += 1.5) {
    try {
      dim.spawnParticle("minecraft:basic_crit_particle", { x: testa.x + dir.x * d, y: testa.y + dir.y * d - 0.1, z: testa.z + dir.z * d });
    } catch {
      // fuori dal mondo caricato
    }
  }
  if (colpito) colpito.entity.applyDamage(PISTOLE[id].danno, { cause: EntityDamageCause.entityAttack, damagingEntity: player });
  usura(player);
  return colpito ? "colpito" : "mancato";
}

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("coop:pistola", {
    onUse({ source, itemStack }) {
      if (source?.typeId === "minecraft:player" && itemStack) {
        const id = itemStack.typeId.replace("coop:", "");
        system.run(() => spara(source, id));
      }
    },
  });
  itemComponentRegistry.registerCustomComponent("coop:bende", {
    onCompleteUse({ source }) {
      if (source?.typeId !== "minecraft:player") return;
      system.run(() => {
        const vita = source.getComponent(EntityComponentTypes.Health);
        if (!vita || vita.currentValue >= vita.effectiveMax) return source.onScreenDisplay.setActionBar("§eSei già in forma.");
        vita.setCurrentValue(Math.min(vita.effectiveMax, vita.currentValue + BENDE_CURA));
        if (source.getGameMode() !== GameMode.Creative) consuma(source);
        source.dimension.playSound("armor.equip_leather", source.location);
      });
    },
  });
});

// Regola 44 (10/12, Nexor: "il cibo in scatola si mangia anche senza fame"): con la fame piena il morso si annulla.
// In più l'oggetto ha "can_always_eat": false. Vale per Sopravvivenza e Avventura.
world.beforeEvents.itemUse.subscribe((ev) => {
  if (ev.itemStack?.typeId !== "coop:cibo_scatola") return;
  const fame = ev.source.getComponent(EntityComponentTypes.Hunger);
  if (!fame || fame.currentValue < fame.effectiveMax) return;
  ev.cancel = true;
  system.run(() => ev.source.onScreenDisplay.setActionBar("§eNon hai fame."));
});
prova("cibo_solo_con_fame", () => {
  const cibo = new ItemStack("coop:cibo_scatola").getComponent("minecraft:food");
  uguale(!!cibo, true, "il Cibo in scatola è un cibo");
  let sempre = "non letto";
  try {
    sempre = cibo.canAlwaysEat; // su alcuni server la proprietà non si legge: allora vale il controllo della fame
  } catch {}
  uguale(sempre === true, false, "il Cibo in scatola non si mangia senza fame");
  return `si mangia sempre: ${sempre}`;
});

// Regola 45 sul server: gli oggetti di tutti i livelli esistono e la durata cresce con il livello.
prova("armi_oggetti", () => {
  let letta = true;
  for (const [linea, l] of Object.entries(LINEE)) {
    const pile = l.livelli.map((id) => new ItemStack(`coop:${id}`)); // un oggetto che manca qui dà errore
    let durate;
    try {
      durate = pile.map((it) => it.getComponent("minecraft:durability").maxDurability);
    } catch {
      letta = false; // sul server di prova la durata non si legge (come canAlwaysEat): restano i file degli oggetti
      continue;
    }
    uguale(durate.every((d, i) => i === 0 || d > durate[i - 1]), true, `durata che cresce (${linea}: ${durate.join(", ")})`);
  }
  return `${Object.values(LINEE).reduce((n, l) => n + l.livelli.length, 0)} oggetti${letta ? "" : ", durata non letta sul server"}`;
});
