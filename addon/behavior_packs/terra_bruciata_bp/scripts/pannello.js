// Terra Bruciata, regola 12: il Pannello del bunker. Toccandolo si apre il menu della stanza in cui si trova.
import { system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { SPIEGAZIONI } from "./bunker_dati.js";
import { grado, stanzaDi } from "./bunker.js";

export function apriPannello(player, s) {
  const form = new ActionFormData().title(`Pannello: ${s.nome}`).body(`${SPIEGAZIONI[s.id] ?? ""}\n\nGrado: ${"★".repeat(grado(s.id))}`).button("Chiudi");
  form.show(player).catch(() => {});
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent("coop:pannello", {
    onPlayerInteract({ block, player }) {
      if (!player) return;
      const s = stanzaDi(block.location);
      if (!s) return player.onScreenDisplay.setActionBar("§7Questo pannello non è in una stanza del bunker.");
      apriPannello(player, s);
    },
  });
});
