// Terra Bruciata: script principale. Un'idea di Lepsy, realizzata con Nexor.
// Solo API stabili di @minecraft/server 2.11.0 (e @minecraft/server-ui per i menu).
// Storia: progetti/terra-bruciata/documento-di-gioco.md. Regole numerate: progetti/terra-bruciata/piano-prologo.md.
import { system, world } from "@minecraft/server";
import { eMondoNuovo } from "./dati.js";
import "./prove_regole.js";
import "./portone.js";
import "./bunker.js";
import "./pannello.js";
import "./armi.js";
import "./stanze.js";
import "./minimappa.js";
import "./pickup.js";
import "./barili.js";
import "./zombie.js";
import "./luoghi.js";
import "./missioni.js";
import "./guerra.js";
import "./campo.js";
import "./mob.js";

// Sostituito da npm run package con la versione del pacchetto.
const VERSIONE = "__VERSIONE_COOP__";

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

// Regola 5: la nebbia marrone, il cielo e i colori stanno tutti nel resource pack (biomi e colormap).
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) player.sendMessage(`§6Terra Bruciata ${VERSIONE} attivo.`);
});
