// Terra Bruciata, regole 16, 23 e 66: le armi da fuoco sparano dritte (il colpo arriva subito, come un raggio) e
// consumano Proiettili; ognuna spara a modo suo (cadenza, danno, pallini, raffica, dispersione, portata, quanti nemici
// attraversa, suono: tabella PISTOLE in gradi.js). La Pistola arrugginita si inceppa 1 volta su 8. Le Bende curano 1 cuore (regola 76).
import { BlockPermutation, EntityComponentTypes, EntityDamageCause, GameMode, ItemStack, system, world } from "@minecraft/server";
import { BENDE_CURA, LINEE, PISTOLE, TICK_RAFFICA, conDispersione, siInceppa } from "./gradi.js";
import { paga } from "./pannello.js";
import { prova, uguale, zonaDiProva } from "./prove.js";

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

// Un colpo (tutti i pallini) da `testa` verso `dir`: dà [{ entita, danno }] con il danno già sommato per entità
// (i colpi nello stesso istante non si sommerebbero: il gioco ignora il danno durante la pausa dopo una ferita).
export function colpo(dim, testa, dir, id, chi, caso = Math.random) {
  const a = PISTOLE[id], danni = new Map();
  for (let k = 0; k < a.pallini; k++) {
    const d = conDispersione(dir, a.dispersione, caso(), caso());
    let muro = a.portata;
    try {
      const b = dim.getBlockFromRay(testa, d, { maxDistance: a.portata, includeLiquidBlocks: false, includePassableBlocks: false });
      if (b) muro = Math.hypot(b.block.x + b.faceLocation.x - testa.x, b.block.y + b.faceLocation.y - testa.y, b.block.z + b.faceLocation.z - testa.z);
    } catch {
      // fuori dal mondo caricato
    }
    const presi = dim
      .getEntitiesFromRay(testa, d, { maxDistance: a.portata })
      .filter((h) => h.distance <= muro && h.entity.id !== chi?.id && h.entity.typeId !== "minecraft:item" && h.entity.typeId !== "minecraft:arrow")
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
const ferisci = (colpiti, player) => {
  for (const { entita, danno } of colpiti)
    try {
      if (entita.isValid) entita.applyDamage(danno, { cause: EntityDamageCause.entityAttack, damagingEntity: player });
    } catch {
      // già morto
    }
};

export function spara(player, id) {
  const a = PISTOLE[id], ora = system.currentTick;
  if (ora - (ultimoColpo.get(player.id) ?? -99) < a.cadenza) return "attesa";
  ultimoColpo.set(player.id, ora);
  const dim = player.dimension;
  if (siInceppa(id, Math.random())) {
    dim.playSound("random.click", player.location, { pitch: 0.7 });
    player.onScreenDisplay.setActionBar("§eInceppata! Riprova.");
    return "inceppata";
  }
  // La raffica (carabina): un colpo ogni TICK_RAFFICA, un proiettile a colpo; il danno di tutta la raffica si dà
  // insieme all'ultimo colpo.
  const totale = new Map();
  const uno = (n) => {
    if (!player.isValid) return;
    if (!paga(player, { proiettili: 1 })) {
      dim.playSound("random.click", player.location, { pitch: 1.6 });
      if (n === 0) player.onScreenDisplay.setActionBar("§eNiente Proiettili.");
    } else {
      dim.playSound(a.suono, player.location, { volume: 1.4, pitch: 0.95 + Math.random() * 0.1 });
      for (const c of colpo(dim, player.getHeadLocation(), player.getViewDirection(), id, player)) {
        const v = totale.get(c.entita.id) ?? { entita: c.entita, danno: 0 };
        v.danno += c.danno;
        totale.set(c.entita.id, v);
      }
      if (n === 0) usura(player);
    }
    if (n + 1 < a.raffica) system.runTimeout(() => uno(n + 1), TICK_RAFFICA);
    else ferisci([...totale.values()], player);
  };
  uno(0);
  return "sparato";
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

// Regola 76 (11/12): le bende si tengono premute 1 secondo (animazione "spazzola", non quella del mangiare), con il
// fruscio all'inizio; si usano anche con la fame piena.
world.afterEvents.itemStartUse.subscribe(({ itemStack, source }) => {
  if (itemStack?.typeId === "coop:bende") source.dimension.playSound("item.book.page_turn", source.location, { pitch: 0.7 });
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

// Regola 66 sul server: tre supporti per armature in fila davanti al tiratore. La pistola ne prende uno, il Fucile
// Aurora li attraversa tutti e tre, il fucile da caccia mette più pallini nel primo; un muro ferma il colpo.
prova("armi_colpi", async () => {
  const dim = await zonaDiProva("tb_prova_armi", { x: 460, y: 96, z: 0 }, { x: 475, y: 104, z: 15 }, 400);
  dim.runCommand("fill 460 99 0 475 103 15 air");
  dim.runCommand("fill 460 98 0 475 98 15 stone");
  const bersagli = [4, 6, 8].map((dz) => dim.spawnEntity("minecraft:armor_stand", { x: 467.5, y: 99, z: 2.5 + dz }));
  try {
    await new Promise((r) => system.runTimeout(r, 2));
    const testa = { x: 467.5, y: 100.2, z: 2.5 }, avanti = { x: 0, y: 0, z: 1 };
    let k = 0;
    const caso = () => ((k = (k * 7 + 3) % 10) + 0.5) / 10; // sempre gli stessi numeri
    const presi = (id) => colpo(dim, testa, avanti, id, undefined, caso);
    const pistola = presi("pistola_revisionata"), aurora = presi("fucile_aurora"), fucile = presi("fucile_caccia");
    uguale([pistola.length, pistola[0]?.entita.id === bersagli[0].id, pistola[0]?.danno], [1, true, 6], "la pistola prende il primo bersaglio");
    uguale(aurora.length, 3, "il Fucile Aurora attraversa tre bersagli");
    uguale(fucile.length >= 1 && fucile[0].danno >= 3 * 4, true, `il fucile da caccia mette almeno 4 pallini nel primo (danno ${fucile[0]?.danno})`);
    dim.getBlock({ x: 467, y: 100, z: 5 }).setPermutation(BlockPermutation.resolve("minecraft:stone"));
    dim.getBlock({ x: 467, y: 99, z: 5 }).setPermutation(BlockPermutation.resolve("minecraft:stone"));
    uguale(presi("revolver").length, 0, "un muro ferma il colpo");
    return `pistola 1, Aurora ${aurora.length}, fucile ${fucile[0]?.danno} di danno nel primo`;
  } finally {
    for (const b of bersagli) if (b.isValid) b.remove();
    dim.runCommand("fill 460 98 0 475 103 15 air");
    world.tickingAreaManager.removeTickingArea("tb_prova_armi");
  }
});
