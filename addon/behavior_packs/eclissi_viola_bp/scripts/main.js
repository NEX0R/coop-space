// Eclissi Viola: script principale. Solo API stabili di @minecraft/server 2.11.0.
// Storia e regole: progetti/eclissi-viola/documento-di-gioco.md e piano-prologo.md.
import { GameMode, Player, system, world } from "@minecraft/server";
import { eMondoNuovo } from "./logica.js";
import { FONDO, PARTENZA } from "./discarica_dati.js";
import { accendiNebbia, chunkCostruito, controllaDiscarica, DISCARICA, spegniNebbia } from "./discarica.js";
import { fineRisveglio, inizioRisveglio, inScena, PROLOGO, ridaiBraccio, riprendiPrologo } from "./prologo.js";
import { azzeraRipresa, puntoDiRipresa, rimettiMutati } from "./mutati.js";
import { azzeraFine, PRIGIONE, togliBoss, vaiAlRifugio } from "./portale.js";
import { registraTecniche } from "./tecniche.js";
import { aggiungiSangue, azzeraAssorbiti, azzeraMacchia, compraLivello, registraAltare } from "./potenziamenti.js";
import "./boia.js";

// Sostituito da npm run package con la versione del pacchetto.
const VERSIONE = "__VERSIONE_COOP__";

// Le dimensioni si registrano solo qui, all'avvio del mondo. Nascono vuote: tutto lo mette il codice.
system.beforeEvents.startup.subscribe((evento) => {
  registraTecniche(evento);
  registraAltare(evento);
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

// Gli altri giocatori che stanno facendo il prologo nella Discarica.
const compagni = (player) => world.getPlayers().filter((p) => p.id !== player.id && p.dimension.id === DISCARICA && p.getDynamicProperty(PROLOGO) === "discarica");

function entraNellaDiscarica(player) {
  // Senza nessun altro nel prologo, il vicolo ricomincia da capo: Mutati al loro posto, Boia via.
  if (compagni(player).length === 0) {
    rimettiMutati();
    togliBoss();
  }
  player.setDynamicProperty(PROLOGO, "discarica");
  if (player.getGameMode() === GameMode.Survival) player.setGameMode(GameMode.Adventure);
  accendiNebbia(player);
  azzeraRipresa(player);
  azzeraFine(player);
  azzeraAssorbiti(player);
  azzeraMacchia(player);
  inizioRisveglio(player);
  aspettaChunk(player, PARTENZA, () => fineRisveglio(player));
}

// Regola 13 (cambiata il 09/12): chi muore nel prologo riparte con il Braccio-spada accanto a un compagno vivo
// nel vicolo, se c'è, se no dall'ultimo punto di ripresa. I Mutati restano quelli. La scena non si ripete.
function riparti(player) {
  ridaiBraccio(player);
  accendiNebbia(player);
  const compagno = compagni(player).find((p) => (p.getComponent("minecraft:health")?.currentValue ?? 0) > 0 && !inScena(p) && p.location.y >= FONDO);
  if (compagno) {
    player.teleport(compagno.location, { dimension: compagno.dimension });
    player.onScreenDisplay.setActionBar(`§7Riparti accanto a §f${compagno.name}`);
    return;
  }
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
    // Regola 14: chi era uscito a metà riprende dall'ultimo punto di ripresa.
    if (player.getDynamicProperty(PROLOGO) === "discarica") aspettaChunk(player, puntoDiRipresa(player));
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
// Per le prove (servono i trucchi): /scriptevent coop:ev_sangue <quanto> e /scriptevent coop:ev_compra <statistica>.
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity, message }) => {
  if (!(sourceEntity instanceof Player)) return;
  if (id === "coop:ev_prologo") entraNellaDiscarica(sourceEntity);
  else if (id === "coop:ev_rifugio") vaiAlRifugio(sourceEntity);
  else if (id === "coop:ev_sangue") aggiungiSangue(sourceEntity, Math.max(0, Math.min(1000, Math.floor(Number(message) || 0))));
  else if (id === "coop:ev_compra") compraLivello(sourceEntity, message.trim());
});
