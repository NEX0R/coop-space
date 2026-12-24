// Eclissi Viola: i Ricordi degli Scarti (regola 38), 8 frammenti di storia lungo la Discarica, una volta per giocatore.
import { system, world } from "@minecraft/server";
import { NUM_RICORDI, PUNTI_RICORDI, SANGUE_RICORDO, trovaRicordo } from "./logica.js";
import { alRicordo, cima, RICORDI } from "./discarica_dati.js";
import { DISCARICA } from "./discarica.js";
import { leggiStato, salvaStato } from "./statistiche.js";
import { avvisa } from "./barra.js";

export function daiRicordo(player, n) {
  const r = trovaRicordo(leggiStato(player), n);
  if (!r) return false;
  salvaStato(player, r.stato);
  player.playSound("block.enchanting_table.use", { pitch: 0.6 });
  player.sendMessage({ rawtext: [{ text: "§d" }, { translate: "coop.ev.ricordo_titolo", with: [String(n + 1), String(NUM_RICORDI)] }, { text: "\n§7§o" }, { translate: `coop.ev.ricordo_${n + 1}` }] });
  avvisa(player, { rawtext: [{ text: "§d" }, { translate: "coop.ev.ricordo_preso", with: [String(r.stato.ricordi.length), String(NUM_RICORDI), String(SANGUE_RICORDO)] }] }, 80);
  if (r.tutti) {
    player.playSound("random.levelup", { pitch: 0.6 });
    player.sendMessage({ rawtext: [{ text: "§5" }, { translate: "coop.ev.ricordi_tutti", with: [String(PUNTI_RICORDI)] }] });
  }
  return true;
}
export function daiTuttiIRicordi(player) {
  for (let n = 0; n < NUM_RICORDI; n++) daiRicordo(player, n);
}

system.runInterval(() => {
  for (const player of world.getPlayers()) {
    if (player.dimension.id !== DISCARICA || player.getDynamicProperty("coop:ev_scena") === true) continue;
    const presi = leggiStato(player).ricordi;
    if (presi.length === NUM_RICORDI) continue;
    const vicino = alRicordo(player.location);
    if (vicino >= 0 && !presi.includes(vicino)) {
      daiRicordo(player, vicino);
      continue;
    }
    // Quelli non ancora trovati mandano qualche scintilla, solo per chi non li ha.
    RICORDI.forEach((r, n) => {
      if (presi.includes(n) || Math.hypot(player.location.x - r.x, player.location.z - r.z) > 18) return;
      try {
        player.spawnParticle("minecraft:endrod", { x: r.x + Math.random(), y: cima(r.x, r.z) + 0.2 + Math.random() * 0.8, z: r.z + Math.random() });
      } catch {
        // chunk non caricato
      }
    });
  }
}, 10);
