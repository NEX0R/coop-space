// Pack del mondo vuoto di prova-mc ("Coop Space - mondo vuoto"): vive solo dentro quel mondo, mai in addon/.
// Il mondo è piatto con un solo strato d'aria (vuoto). Questo pack:
//   1. la prima volta posa la base 20x20 di bedrock (x e z da -10 a 9, y 64) e mette lì il punto di partenza;
//   2. al primo ingresso dà al giocatore la bacchetta di netherite, gli attrezzi di netherite e qualche blocco;
//   3. se un giocatore cade nel vuoto, lo riporta sulla base.
// Solo API stabili: @minecraft/server 2.11.0.
import { world, system, ItemStack } from "@minecraft/server";

const Y = 64;
const FATTA = "vuoto:base_fatta";
const DATI = "vuoto:attrezzi_dati";
const SOPRA = { x: 0.5, y: Y + 1, z: 0.5 };

function provaBase() {
  if (world.getDynamicProperty(FATTA)) return true;
  const dim = world.getDimension("overworld");
  try {
    if (!dim.getBlock({ x: -10, y: Y, z: -10 }) || !dim.getBlock({ x: 9, y: Y, z: 9 })) return false; // zona non ancora caricata
    dim.runCommand(`fill -10 ${Y} -10 9 ${Y} 9 bedrock`);
    dim.runCommand(`setworldspawn 0 ${Y + 1} 0`);
    for (const c of ["gamerule dodaylightcycle false", "time set noon", "gamerule doweathercycle false", "weather clear", "gamerule domobspawning false"]) {
      try {
        dim.runCommand(c);
      } catch {}
    }
    world.setDynamicProperty(FATTA, true);
    return true;
  } catch {
    return false;
  }
}

function daiAttrezzi(player) {
  if (player.getDynamicProperty(DATI)) return;
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  const barra = [
    "coop:bacchetta_netherite",
    "minecraft:netherite_pickaxe",
    "minecraft:netherite_axe",
    "minecraft:netherite_shovel",
    ["minecraft:dirt", 64],
    ["minecraft:stone_bricks", 64],
    ["minecraft:oak_planks", 64],
    ["minecraft:glass", 64],
  ];
  const altre = ["legno", "pietra", "rame", "ferro", "oro", "diamante"].map((m) => `coop:bacchetta_${m}`);
  const metti = (slot, voce) => {
    const [id, n] = Array.isArray(voce) ? voce : [voce, 1];
    try {
      inv.setItem(slot, new ItemStack(id, n));
    } catch {}
  };
  barra.forEach((v, i) => metti(i, v));
  altre.forEach((v, i) => metti(9 + i, v));
  player.selectedSlotIndex = 0;
  player.setDynamicProperty(DATI, true);
  player.sendMessage("§a[Mondo vuoto]§r Base di bedrock 20x20 pronta. In mano: §abacchetta di netherite§r e attrezzi di netherite. Tocca il vuoto con l'oggetto in mano per il menu: §e\"Copia la forma\"§r, §e\"Copia da X a Y\"§r e §e\"Incolla la copia\"§r per la bacchetta, §c\"Tutto da X a Y\"§r e §c\"Annulla l'ultima distruzione\"§r per piccone, ascia e pala.");
}

system.runInterval(() => {
  if (!provaBase()) return;
  for (const player of world.getAllPlayers()) {
    try {
      const sotto = player.location.y < Y - 20;
      const nuovo = !player.getDynamicProperty(DATI);
      if (sotto || nuovo) player.teleport(SOPRA, { dimension: world.getDimension("overworld") });
      if (nuovo) daiAttrezzi(player);
    } catch {}
  }
}, 10);
