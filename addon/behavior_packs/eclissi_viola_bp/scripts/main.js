// Eclissi Viola: script principale. Solo API stabili di @minecraft/server 2.11.0.
// Storia e regole: progetti/eclissi-viola/documento-di-gioco.md e piano-prologo.md.
import { world } from "@minecraft/server";

// Sostituito da npm run package con la versione del pacchetto.
const VERSIONE = "__VERSIONE_COOP__";

world.afterEvents.playerSpawn.subscribe((event) => {
  if (event.initialSpawn) event.player.sendMessage(`§5Eclissi Viola ${VERSIONE} attivo.`);
});
