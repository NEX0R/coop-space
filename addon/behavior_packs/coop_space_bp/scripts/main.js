// Script principale del behavior pack.
// Usa solo l'API stabile di @minecraft/server: non servono esperimenti nel mondo.
import { world } from "@minecraft/server";
// Pulsante di prova (/scriptevent coop:autotest): vedi prove.js.
import "./prove.js";
// Il potere delle bacchette da costruzione (menu, modi, misure).
import "./bacchette.js";
// Scavo multiplo per picconi, asce e pale.
import "./scavo.js";
// Tubi per oggetti tra le casse, e la chiave inglese che li gira.
import "./tubi.js";
// Compattatore di mob: macchina a blocchi, aspiratore, combustibile, libretto del progetto.
import "./compattatore.js";
// Il quartiere Coop Space del mondo tutorial (e /scriptevent coop:tutorial).
import "./tutorial.js";

// npm run package sostituisce questo segnaposto con la versione del pacchetto (es. "0.320.1024").
const VERSIONE = "__VERSIONE_COOP__";

// Appena un giocatore entra nel mondo scriviamo in chat quale versione è attiva.
// Se il messaggio non compare, la logica di Sem1 Utilities non è attiva nel mondo.
world.afterEvents.playerSpawn.subscribe((event) => {
  if (event.initialSpawn) {
    event.player.sendMessage(`§aSem1 Utilities ${VERSIONE} attivo.`);
  }
});

// Quando un giocatore piazza il blocco di prova, gli mandiamo un messaggio in chat.
// Serve a confermare che gli script dell'add-on sono attivi.
world.afterEvents.playerPlaceBlock.subscribe((event) => {
  if (event.block.typeId === "coop:blocco_prova") {
    event.player.sendMessage("§aSem1 Utilities funziona! Gli script sono attivi.");
  }
});
