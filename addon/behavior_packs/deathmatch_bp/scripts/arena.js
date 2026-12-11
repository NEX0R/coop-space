import { world } from "@minecraft/server";

export const POS = Object.freeze({
  hub: { x: 0.5, y: 96, z: 0.5 },
  A: { x: 73.5, y: 96, z: 0.5 },
  B: { x: 86.5, y: 96, z: 0.5 },
  tabellone: [
    { x: -4, y: 96, z: -7 },
    { x: -2, y: 96, z: -7 },
    { x: 0, y: 96, z: -7 },
    { x: 2, y: 96, z: -7 },
    { x: 4, y: 96, z: -7 },
  ],
});

const CHIAVE_COSTRUZIONE = "coop:dm_arena_v1";
const dim = () => world.getDimension("overworld");
const comando = (testo) => {
  try {
    dim().runCommand(testo);
    return true;
  } catch (errore) {
    console.warn(`[Deathmatch] Comando arena non riuscito: ${testo} (${errore})`);
    return false;
  }
};

function cartello(pos, testo) {
  comando(`setblock ${pos.x} ${pos.y} ${pos.z} standing_sign`);
  try {
    const segno = dim().getBlock(pos)?.getComponent("minecraft:sign");
    segno?.setText(testo, "Front");
    segno?.setText(testo, "Back");
    segno?.setWaxed?.(true);
  } catch (errore) {
    console.warn(`[Deathmatch] Cartello non aggiornato (${errore})`);
  }
}

export function costruisciArena() {
  try {
    if (world.getDynamicProperty(CHIAVE_COSTRUZIONE) === true) return;
  } catch {
    // Le proprieta dinamiche restano disponibili anche sui mondi creati prima del pack.
  }

  const comandi = [
    "fill -10 95 -10 10 95 10 smooth_quartz",
    "fill -10 96 -10 -10 100 10 glass",
    "fill 10 96 -10 10 100 10 glass",
    "fill -9 96 -10 9 100 -10 glass",
    "fill -9 96 10 9 100 10 glass",
    "fill -10 101 -10 10 101 10 glass",
    "fill -8 96 -8 8 96 8 sea_lantern",
    "fill 67 95 -13 93 95 13 polished_andesite",
    "fill 67 96 -13 67 103 13 glass",
    "fill 93 96 -13 93 103 13 glass",
    "fill 68 96 -13 92 103 -13 glass",
    "fill 68 96 13 92 103 13 glass",
    "fill 67 104 -13 93 104 13 glass",
    "fill 67 96 -13 67 104 -13 blue_concrete",
    "fill 93 96 -13 93 104 -13 red_concrete",
    "fill 68 96 -1 79 96 1 blue_concrete",
    "fill 81 96 -1 92 96 1 red_concrete",
    "fill 78 96 -5 79 98 -3 smooth_stone",
    "fill 81 96 3 82 98 5 smooth_stone",
    "fill 78 96 3 79 97 5 smooth_stone",
    "fill 81 96 -5 82 97 -3 smooth_stone",
    "setblock 73 96 -7 sea_lantern",
    "setblock 87 96 7 sea_lantern",
    "setblock 73 96 7 sea_lantern",
    "setblock 87 96 -7 sea_lantern",
  ];
  for (const c of comandi) comando(c);

  cartello(POS.tabellone[0], "§lULTIMA PARTITA\nCaricamento…");
  for (let i = 1; i < POS.tabellone.length; i++) cartello(POS.tabellone[i], "§lCLASSIFICA\nCaricamento…");
  try {
    world.setDynamicProperty(CHIAVE_COSTRUZIONE, true);
  } catch (errore) {
    console.warn(`[Deathmatch] Stato di costruzione non salvato (${errore})`);
  }
}

export function vaiAllaHub(player) {
  player.teleport(POS.hub, { dimension: dim(), keepVelocity: false });
}

export function vaiAllArena(player, team) {
  player.teleport(POS[team], { dimension: dim(), keepVelocity: false });
}

export function aggiornaCartello(indice, testo) {
  cartello(POS.tabellone[indice], testo);
}
