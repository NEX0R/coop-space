// Terra Bruciata: script principale. Un'idea di Lepsy, realizzata con Nexor.
// Solo API stabili di @minecraft/server 2.11.0 (e @minecraft/server-ui per i menu).
// Storia: progetti/terra-bruciata/documento-di-gioco.md. Regole numerate: progetti/terra-bruciata/piano-prologo.md.
import { system, world } from "@minecraft/server";
import { eMondoNuovo } from "./dati.js";
import "./prove_regole.js";

// Sostituito da npm run package con la versione del pacchetto.
const VERSIONE = "__VERSIONE_COOP__";
const NEBBIA = "coop:nebbia_terra";

// Regola 4: "nuovo" o "vecchio", deciso una volta sola la prima volta che la mod vede il mondo.
export function statoMondo() {
  let stato = world.getDynamicProperty("coop:tb_mondo");
  if (stato === undefined) {
    stato = eMondoNuovo(world.getAbsoluteTime()) ? "nuovo" : "vecchio";
    world.setDynamicProperty("coop:tb_mondo", stato);
  }
  return stato;
}
world.afterEvents.worldLoad.subscribe(() => statoMondo());

// Regola 5: la nebbia marrone (resource pack, fogs/nebbia_terra.json), accesa a ogni ingresso e rinascita.
// "remove" prima di "push": la nebbia non si accumula.
function accendiNebbia(player) {
  try {
    player.runCommand("fog @s remove tb");
    player.runCommand(`fog @s push ${NEBBIA} tb`);
  } catch (e) {
    console.warn(`Terra Bruciata: nebbia non accesa (${e})`);
  }
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  accendiNebbia(player);
  if (initialSpawn) player.sendMessage(`§6Terra Bruciata ${VERSIONE} attivo.`);
});
