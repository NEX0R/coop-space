// Eclissi Viola: fine del prologo (regole 14 e 16). Il Boia degli Scarti, boss davanti al Portale della
// Discarica; il portale si accende quando il Boia è morto e porta al Rifugio nella Prigione (rifugio.js).
import { BlockVolume, ItemStack, MolangVariableMap, Player, system, world } from "@minecraft/server";
import { GRUPPI, giocatoriBoss, SANGUE_DA } from "./logica.js";
import { ARENA_BOIA, ARRIVO_ARENA, FONDO, PORTALE, nelPortale, PREPARA_BOIA, progresso, SENTIERO, VELO } from "./discarica_dati.js";
import { chunkCostruito, DISCARICA } from "./discarica.js";
import { vaiAlRifugio } from "./rifugio.js";
import { aggiungiSangue } from "./potenziamenti.js";
import { BOIA, PROLOGO } from "./prologo.js";
import { avvisa } from "./barra.js";

const BATTUTO = "coop:ev_battuto"; // true quando il Boia boss è morto con il giocatore nel vicolo
export const BOSS = "coop:ev_boss"; // sul Boia boss: true
export const DESTO = "coop:ev_desto"; // sul Boia boss: true da quando si è svegliato (prima aspetta fermo)
const INGRESSO = SENTIERO[SENTIERO.length - 2]; // da dove si entra nell'arena: il Boia guarda lì
const distanza = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const MANNAIA = "coop:mannaia_boia";

const nelPrologo = (p) => p.isValid && p.dimension.id === DISCARICA && p.getDynamicProperty(PROLOGO) === "discarica";
const vivo = (p) => (p.getComponent("minecraft:health")?.currentValue ?? 0) > 0;

export function bossVivi() {
  try {
    return world.getDimension(DISCARICA).getEntities({ type: BOIA }).filter((b) => b.getDynamicProperty(BOSS) === true);
  } catch {
    return [];
  }
}

// Via il Boia boss: chi torna nell'arena lo ritrova davanti al portale, a vita piena e calmo.
export function togliBoss() {
  for (const b of bossVivi()) b.remove();
}
// Ricominciando il prologo il portale torna spento.
export const azzeraFine = (player) => player.setDynamicProperty(BATTUTO, undefined);

// Davanti al portale, girato verso l'ingresso, fermo: la nebbia lo nasconde ancora (regola 48, niente nuvola di fumo).
function mettiBoss(dim) {
  if (!chunkCostruito(dim, ARENA_BOIA.x, ARENA_BOIA.z)) return undefined; // senza pavimento cadrebbe nel vuoto
  try {
    const boss = dim.spawnEntity(BOIA, ARENA_BOIA, { spawnEvent: "coop:in_scena" });
    boss.setDynamicProperty(BOSS, true);
    boss.teleport(ARENA_BOIA, { facingLocation: { x: INGRESSO.x + 0.5, y: ARENA_BOIA.y, z: INGRESSO.z + 0.5 } });
    return boss;
  } catch {
    return undefined; // zona non ancora pronta: si riprova al prossimo giro
  }
}
function svegliaBoss(boss) {
  // Regola 28: 120 di vita, 40 in più per ogni altro giocatore nel prologo (eventi coop:boss_1 ... coop:boss_4).
  boss.triggerEvent(`coop:boss_${giocatoriBoss(world.getPlayers().filter(nelPrologo).length)}`);
  boss.setDynamicProperty(DESTO, true);
  system.runTimeout(() => boss.isValid && boss.getComponent("minecraft:health")?.resetToMaxValue(), 2);
  for (const p of world.getPlayers()) {
    if (!nelPrologo(p)) continue;
    p.playSound("mob.ravager.roar", { pitch: 0.5 });
    avvisa(p, { rawtext: [{ text: "§c" }, { translate: "coop.ev.boss_arriva" }] });
  }
}

// Il velo viola nel varco: acceso solo quando il Boia è morto per qualcuno che è lì vicino.
function velo(dim, acceso) {
  try {
    const mezzo = dim.getBlock({ x: PORTALE.x, y: FONDO + 3, z: PORTALE.z });
    if (!mezzo || (mezzo.typeId === VELO) === acceso) return;
    dim.fillBlocks(new BlockVolume({ x: PORTALE.x - 1, y: FONDO + 1, z: PORTALE.z }, { x: PORTALE.x + 1, y: FONDO + 5, z: PORTALE.z }), acceso ? VELO : "minecraft:air");
  } catch {
    // zona non caricata
  }
}

system.runInterval(() => {
  // Rientrando nel mondo vicino all'arena, il Boia salvato può caricarsi dopo che se n'è messo uno nuovo: ne resta uno.
  const tutti = bossVivi().sort((a, b) => Number(b.getDynamicProperty(DESTO) === true) - Number(a.getDynamicProperty(DESTO) === true));
  let boss = tutti.shift();
  for (const b of tutti) b.remove();
  const vicini = world.getPlayers().filter((p) => nelPrologo(p) && distanza(p.location, PORTALE) < 48);
  if (vicini.length > 0) velo(vicini[0].dimension, vicini.some((p) => p.getDynamicProperty(BATTUTO) === true));
  for (const player of world.getPlayers()) {
    if (!nelPrologo(player) || !vivo(player)) continue;
    const battuto = player.getDynamicProperty(BATTUTO) === true;
    // Regola 16: nel Macello (regola 20) c'è il Boia (uno solo per tutti).
    if (!battuto) {
      const d = distanza(player.location, ARENA_BOIA);
      if (!boss && d <= PREPARA_BOIA) boss = mettiBoss(player.dimension);
      if (boss?.isValid && d <= ARRIVO_ARENA && boss.getDynamicProperty(DESTO) !== true) svegliaBoss(boss);
    }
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
    else avvisa(player, { rawtext: [{ text: "§7" }, { translate: "coop.ev.portale_spento" }] });
  }
}, 5);

// Il Boia torna davanti al portale a vita piena solo se sono morti tutti quelli del prologo: in due, chi
// resta vivo continua il combattimento.
world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
  if (deadEntity instanceof Player) {
    if (deadEntity.getDynamicProperty(PROLOGO) !== "discarica") return;
    const restaVivo = world.getPlayers().some((p) => p.id !== deadEntity.id && nelPrologo(p) && vivo(p));
    if (!restaVivo) togliBoss();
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
    aggiungiSangue(p, SANGUE_DA.boia, dove, "boia"); // regole 34 e 50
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

