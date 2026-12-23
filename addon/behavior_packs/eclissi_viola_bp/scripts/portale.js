// Eclissi Viola: fine del prologo (regole 14 e 16). Il Boia degli Scarti, boss davanti al Portale della
// Discarica; il portale si accende quando il Boia è morto e porta al Rifugio provvisorio nella Prigione.
import { BlockPermutation, BlockVolume, GameMode, ItemStack, MolangVariableMap, Player, system, world } from "@minecraft/server";
import { GRUPPI, giocatoriBoss } from "./logica.js";
import { ARENA, ARENA_BOIA, FONDO, PORTALE, nelPortale, progresso, SENTIERO } from "./discarica_dati.js";
import { DISCARICA, spegniNebbia } from "./discarica.js";
import { BOIA, PROLOGO } from "./prologo.js";

export const PRIGIONE = "coop:prigione";
const BATTUTO = "coop:ev_battuto"; // true quando il Boia boss è morto con il giocatore nel vicolo
export const BOSS = "coop:ev_boss"; // sul Boia boss: true
const ARRIVO_ARENA = ARENA.r + 10; // a questa distanza dal centro dell'arena il Boia si fa vedere
const INGRESSO = SENTIERO[SENTIERO.length - 2]; // da dove si entra nell'arena: il Boia guarda lì
const distanza = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const MANNAIA = "coop:mannaia_boia";
const RIFUGIO = { x: 0, y: 64, z: 0 }; // centro del pavimento del Rifugio provvisorio
const NEL_RIFUGIO = { x: 0.5, y: RIFUGIO.y + 1, z: -1.5 };
const CARTELLO = { x: 0, y: RIFUGIO.y + 1, z: 2 };

const nelPrologo = (p) => p.isValid && p.dimension.id === DISCARICA && p.getDynamicProperty(PROLOGO) === "discarica";
const vivo = (p) => (p.getComponent("minecraft:health")?.currentValue ?? 0) > 0;

export function bossVivi() {
  try {
    return world.getDimension(DISCARICA).getEntities({ type: BOIA }).filter((b) => b.getDynamicProperty(BOSS) === true);
  } catch {
    return [];
  }
}

// Il boss torna davanti al portale a vita piena (chi muore lo ritrova così).
function rimettiBoss(boss) {
  boss.getComponent("minecraft:health")?.resetToMaxValue();
  boss.teleport(ARENA_BOIA, { facingLocation: { x: INGRESSO.x + 0.5, y: ARENA_BOIA.y, z: INGRESSO.z + 0.5 } });
}

// Via il Boia boss (il vicolo ricomincia da capo).
export function togliBoss() {
  for (const b of bossVivi()) b.remove();
}
// Ricominciando il prologo il portale torna spento.
export const azzeraFine = (player) => player.setDynamicProperty(BATTUTO, undefined);

function chiamaBoss(player) {
  const dim = player.dimension;
  // Regola 28: 120 di vita, 40 in più per ogni altro giocatore nel prologo (eventi coop:boss_1 ... coop:boss_4).
  const quanti = giocatoriBoss(world.getPlayers().filter(nelPrologo).length);
  try {
    const boss = dim.spawnEntity(BOIA, ARENA_BOIA, { spawnEvent: `coop:boss_${quanti}` });
    boss.setDynamicProperty(BOSS, true);
    dim.spawnParticle("minecraft:huge_explosion_emitter", ARENA_BOIA);
  } catch {
    return; // zona non ancora pronta: si riprova al prossimo giro
  }
  for (const p of world.getPlayers()) {
    if (!nelPrologo(p)) continue;
    p.playSound("mob.ravager.roar", { pitch: 0.5 });
    p.onScreenDisplay.setActionBar({ rawtext: [{ text: "§c" }, { translate: "coop.ev.boss_arriva" }] });
  }
}

system.runInterval(() => {
  const boss = bossVivi();
  for (const player of world.getPlayers()) {
    if (!nelPrologo(player) || !vivo(player)) continue;
    const battuto = player.getDynamicProperty(BATTUTO) === true;
    // Regola 16: nel Macello (regola 20) arriva il Boia (uno solo per tutti).
    if (!battuto && boss.length === 0 && distanza(player.location, ARENA_BOIA) <= ARRIVO_ARENA) chiamaBoss(player);
    // Il portale acceso: particelle nel varco.
    if (battuto && distanza(player.location, PORTALE) < 48) {
      for (let k = 0; k < 4; k++) {
        try {
          // La particella vanilla legge variable.direction: senza, ogni particella scrive errori Molang
          // a ogni fotogramma (milioni di righe nel ContentLog e gioco che rallenta).
          const dati = new MolangVariableMap();
          dati.setVector3("variable.direction", { x: Math.random() - 0.5, y: Math.random() - 0.5, z: Math.random() - 0.5 });
          player.dimension.spawnParticle("minecraft:portal_reverse_particle", { x: PORTALE.x - 1 + Math.random() * 3, y: FONDO + 1 + Math.random() * 5, z: PORTALE.z + 0.5 }, dati);
        } catch {
          // chunk non caricato
        }
      }
    }
    if (!nelPortale(player.location)) continue;
    if (battuto) vaiAlRifugio(player);
    else player.onScreenDisplay.setActionBar({ rawtext: [{ text: "§7" }, { translate: "coop.ev.portale_spento" }] });
  }
}, 5);

// Il Boia torna davanti al portale a vita piena solo se sono morti tutti quelli del prologo: in due, chi
// resta vivo continua il combattimento.
world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
  if (deadEntity instanceof Player) {
    if (deadEntity.getDynamicProperty(PROLOGO) !== "discarica") return;
    const restaVivo = world.getPlayers().some((p) => p.id !== deadEntity.id && nelPrologo(p) && vivo(p));
    if (!restaVivo) for (const b of bossVivi()) rimettiBoss(b);
    return;
  }
  let boss = false;
  try {
    boss = deadEntity.typeId === BOIA && deadEntity.dimension.id === DISCARICA && deadEntity.getDynamicProperty(BOSS) === true;
  } catch {
    // entità già sparita
  }
  if (!boss) return;
  let dove = ARENA_BOIA;
  try {
    dove = { ...deadEntity.location, y: deadEntity.location.y + 0.5 };
  } catch {
    // entità già sparita: la Mannaia cade davanti al portale
  }
  // Il boss è morto: il portale si accende per tutti quelli nel vicolo, e cade una Mannaia per ognuno.
  for (const p of world.getPlayers()) {
    if (!nelPrologo(p) || progresso(p.location.x, p.location.z).s < GRUPPI[0].s) continue;
    p.setDynamicProperty(BATTUTO, true);
    try {
      const mannaia = new ItemStack(MANNAIA);
      mannaia.keepOnDeath = true;
      world.getDimension(DISCARICA).spawnItem(mannaia, dove);
    } catch {
      // zona non caricata: nessuna Mannaia
    }
    p.playSound("random.levelup", { pitch: 0.6 });
    p.onScreenDisplay.setTitle({ rawtext: [{ text: "§5" }, { translate: "coop.ev.boia_caduto" }] }, { subtitle: { rawtext: [{ text: "§7" }, { translate: "coop.ev.portale_acceso" }] }, fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
    p.sendMessage({ rawtext: [{ text: "§5" }, { translate: "coop.ev.mannaia_caduta" }] });
  }
});

// Il Rifugio provvisorio: una stanza scavata nella roccia, con la luce e il cartello "Il Rifugio: in costruzione".
function costruisciRifugio(dim) {
  const { x, y, z } = RIFUGIO;
  dim.fillBlocks(new BlockVolume({ x: x - 5, y: y - 1, z: z - 5 }, { x: x + 5, y: y + 7, z: z + 5 }), "minecraft:stone");
  dim.fillBlocks(new BlockVolume({ x: x - 3, y, z: z - 3 }, { x: x + 3, y, z: z + 3 }), "minecraft:stone_bricks");
  dim.fillBlocks(new BlockVolume({ x: x - 3, y: y + 1, z: z - 3 }, { x: x + 3, y: y + 5, z: z + 3 }), "minecraft:air");
  dim.setBlockType({ x, y: y + 6, z }, "minecraft:shroomlight");
  dim.setBlockPermutation(CARTELLO, BlockPermutation.resolve("minecraft:standing_sign", { ground_sign_direction: 8 }));
  const cartello = dim.getBlock(CARTELLO)?.getComponent("minecraft:sign");
  cartello?.setText({ translate: "coop.ev.rifugio_cartello" });
  cartello?.setWaxed(true);
}

// Regola 14: il portale porta nel Rifugio provvisorio, in sopravvivenza; il prologo è fatto.
export function vaiAlRifugio(player) {
  const dim = world.getDimension(PRIGIONE);
  player.setDynamicProperty(PROLOGO, "fatto");
  if (player.getGameMode() === GameMode.Adventure) player.setGameMode(GameMode.Survival);
  spegniNebbia(player);
  const dentro = () => player.teleport(NEL_RIFUGIO, { dimension: dim, facingLocation: { x: CARTELLO.x + 0.5, y: CARTELLO.y + 0.5, z: CARTELLO.z + 0.5 } });
  dentro();
  let giri = 0;
  const id = system.runInterval(() => {
    giri++;
    if (!player.isValid || giri > 200) return system.clearRun(id);
    try {
      if (!dim.getBlock(RIFUGIO)) return dentro(); // chunk non ancora caricato
      costruisciRifugio(dim);
    } catch {
      return dentro();
    }
    system.clearRun(id);
    dentro();
    player.onScreenDisplay.setTitle({ rawtext: [{ text: "§5" }, { translate: "coop.ev.rifugio" }] }, { subtitle: { rawtext: [{ text: "§7" }, { translate: "coop.ev.rifugio_cartello" }] }, fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
  }, 1);
}
