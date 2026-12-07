// Eclissi Viola: script principale. Solo API stabili di @minecraft/server 2.11.0.
// Storia e regole: progetti/eclissi-viola/documento-di-gioco.md e piano-prologo.md.
import { GameMode, Player, system, world } from "@minecraft/server";
import { eMondoNuovo } from "./logica.js";
import { FONDO, PARTENZA } from "./discarica_dati.js";
import { accendiNebbia, chunkCostruito, controllaDiscarica, DISCARICA, spegniNebbia } from "./discarica.js";
import { fineRisveglio, inizioRisveglio, PROLOGO, ridaiBraccio, riprendiPrologo } from "./prologo.js";
import { annullaOndata, puntoDiRipresa } from "./ondate.js";

// Sostituito da npm run package con la versione del pacchetto.
const VERSIONE = "__VERSIONE_COOP__";
const PRIGIONE = "coop:prigione";
const RIFUGIO = { x: 0, y: 64, z: 0 }; // Rifugio provvisorio: per ora una piattaforma nella Prigione
const SOPRA_RIFUGIO = { x: 0.5, y: RIFUGIO.y + 1, z: 0.5 };

// Le dimensioni si registrano solo qui, all'avvio del mondo. Nascono vuote: tutto lo mette il codice.
system.beforeEvents.startup.subscribe((evento) => {
  for (const id of [DISCARICA, PRIGIONE]) {
    try {
      evento.dimensionRegistry.registerCustomDimension(id);
    } catch (e) {
      console.warn(`Eclissi Viola: dimensione ${id} non registrata (${e})`);
    }
  }
});

// "nuovo" o "vecchio", deciso una volta sola la prima volta che la mod vede il mondo.
function statoMondo() {
  let stato = world.getDynamicProperty("coop:ev_mondo");
  if (stato === undefined) {
    stato = eMondoNuovo(world.getAbsoluteTime()) ? "nuovo" : "vecchio";
    world.setDynamicProperty("coop:ev_mondo", stato);
  }
  return stato;
}
// L'eclissi è eterna: tempo fermo a mezzogiorno, con il sole sostituito da un anello viola e il cielo viola
// (resource pack: textures/environment/sun.png e biomes/ocean.client_biome.json, il bioma delle dimensioni vuote).
function fermaEclissi() {
  try {
    world.gameRules.doDayLightCycle = false;
    world.setTimeOfDay(6000);
  } catch (e) {
    console.warn(`Eclissi Viola: tempo non fermato (${e})`);
  }
}
world.afterEvents.worldLoad.subscribe(() => {
  statoMondo();
  fermaEclissi();
});

// Tiene il giocatore fermo in aria sopra `punto` finché il chunk lì sotto non è costruito, poi ce lo posa
// e chiama `poi`.
// Una sola attesa per giocatore: una nuova (per esempio ricominciando il prologo) sostituisce quella di prima.
const attese = new Map();
function aspettaChunk(player, punto, poi) {
  const dim = world.getDimension(DISCARICA);
  if (attese.has(player.id)) system.clearRun(attese.get(player.id));
  let giri = 0;
  const id = system.runInterval(() => {
    giri++;
    if (!player.isValid) return system.clearRun(id);
    if (chunkCostruito(dim, punto.x, punto.z)) {
      system.clearRun(id);
      player.teleport(punto, { dimension: dim });
      poi?.();
      return;
    }
    if (giri > 600) {
      system.clearRun(id);
      player.sendMessage("§cEclissi Viola: la Discarica non si è caricata.");
      return;
    }
    player.teleport({ ...punto, y: punto.y + 1 }, { dimension: dim });
    if (giri === 2) controllaDiscarica(); // subito, senza aspettare il controllo di ogni secondo
  }, 1);
  attese.set(player.id, id);
}

function entraNellaDiscarica(player) {
  player.setDynamicProperty(PROLOGO, "discarica");
  if (player.getGameMode() === GameMode.Survival) player.setGameMode(GameMode.Adventure);
  accendiNebbia(player);
  annullaOndata(player, true);
  inizioRisveglio(player);
  aspettaChunk(player, PARTENZA, () => fineRisveglio(player));
}

// Rifugio provvisorio (per ora solo una piattaforma nella Prigione): fine del prologo.
function vaiAlRifugio(player) {
  const dim = world.getDimension(PRIGIONE);
  player.setDynamicProperty(PROLOGO, "fatto");
  if (player.getGameMode() === GameMode.Adventure) player.setGameMode(GameMode.Survival);
  spegniNebbia(player);
  player.teleport(SOPRA_RIFUGIO, { dimension: dim });
  let giri = 0;
  const id = system.runInterval(() => {
    giri++;
    if (!player.isValid || giri > 200) return system.clearRun(id);
    try {
      if (!dim.getBlock(RIFUGIO)) return player.teleport(SOPRA_RIFUGIO, { dimension: dim });
    } catch {
      return player.teleport(SOPRA_RIFUGIO, { dimension: dim });
    }
    system.clearRun(id);
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) dim.setBlockType({ x: dx, y: RIFUGIO.y, z: dz }, "minecraft:stone_bricks");
    player.teleport(SOPRA_RIFUGIO, { dimension: dim });
    player.sendMessage("§7Il Rifugio: in costruzione.");
  }, 1);
}

// Regola 13: chi muore nel prologo riparte dall'ultimo punto di ripresa, con il Braccio-spada e l'ondata
// in corso che ricomincia. La scena d'apertura non si ripete.
function riparti(player) {
  annullaOndata(player, false);
  ridaiBraccio(player);
  accendiNebbia(player);
  aspettaChunk(player, puntoDiRipresa(player), () => accendiNebbia(player));
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn) {
    if (player.getDynamicProperty(PROLOGO) === "discarica") riparti(player);
    return;
  }
  player.sendMessage(`§5Eclissi Viola ${VERSIONE} attivo.`);
  if (player.getDynamicProperty(PROLOGO) === undefined && statoMondo() === "nuovo") entraNellaDiscarica(player);
  else if (player.dimension.id === DISCARICA) {
    accendiNebbia(player);
    // Regola 14: chi era uscito a metà riprende dall'ultimo punto di ripresa (l'ondata a metà si rifà).
    if (player.getDynamicProperty(PROLOGO) === "discarica") {
      annullaOndata(player, false);
      aspettaChunk(player, puntoDiRipresa(player));
    }
    riprendiPrologo(player);
  }
});

// Nella Discarica: avventura (non si rompono blocchi) e chi cade nel vuoto torna all'ultimo punto di ripresa.
system.runInterval(() => {
  for (const player of world.getPlayers()) {
    if (player.dimension.id !== DISCARICA) continue;
    if (player.getGameMode() === GameMode.Survival) player.setGameMode(GameMode.Adventure);
    if (player.location.y < FONDO - 30) player.teleport(puntoDiRipresa(player));
  }
}, 10);

// Comandi di prova (servono i trucchi): /scriptevent coop:ev_prologo e /scriptevent coop:ev_rifugio.
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
  if (!(sourceEntity instanceof Player)) return;
  if (id === "coop:ev_prologo") entraNellaDiscarica(sourceEntity);
  else if (id === "coop:ev_rifugio") vaiAlRifugio(sourceEntity);
});
