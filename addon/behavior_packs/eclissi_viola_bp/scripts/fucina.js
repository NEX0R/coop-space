// Eclissi Viola: la Fucina di carne (regola 37). Usandola si paga Sangue per portare le armi da +1 a +5.
import { Player, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { costoArma, LIVELLO_ARMA_MAX, potenzia, TECNICHE } from "./logica.js";
import { leggiStato, salvaStato } from "./statistiche.js";

const inventario = (player) => player.getComponent("minecraft:inventory")?.container;

// Scrive il livello sotto il nome delle armi che il giocatore ha in tasca.
export function scriviLivelli(player) {
  const inv = inventario(player);
  const { armi } = leggiStato(player);
  for (let i = 0; i < (inv?.size ?? 0); i++) {
    const oggetto = inv.getItem(i);
    if (!oggetto || !(oggetto.typeId in TECNICHE)) continue;
    const l = armi[oggetto.typeId] ?? 0;
    // Se la scritta c'è già (o non serve) non si tocca l'oggetto: rimetterlo farebbe ripartire l'animazione in mano.
    if (l === 0 && oggetto.getLore().length === 0) continue;
    oggetto.setLore(l > 0 ? [{ rawtext: [{ text: "§r§5" }, { translate: "coop.ev.arma_livello", with: [String(l)] }] }] : []);
    inv.setItem(i, oggetto);
  }
}

export function potenziaArma(player, id) {
  const nuovo = potenzia(leggiStato(player), id);
  if (nuovo.errore) {
    player.playSound("note.bass", { pitch: 0.5 });
    player.sendMessage({ rawtext: [{ text: "§c" }, { translate: `coop.ev.fucina.errore_${nuovo.errore}` }] });
    return false;
  }
  salvaStato(player, nuovo);
  scriviLivelli(player);
  player.playSound("random.anvil_use", { pitch: 0.7 });
  player.sendMessage({ rawtext: [{ text: "§5" }, { translate: "coop.ev.fucina.fatto", with: { rawtext: [{ translate: `item.${id}.name` }, { text: String(nuovo.armi[id]) }] } }] });
  return true;
}

function menu(player) {
  const inv = inventario(player);
  const tasca = new Set();
  for (let i = 0; i < (inv?.size ?? 0); i++) if (inv.getItem(i)) tasca.add(inv.getItem(i).typeId);
  const armi = Object.keys(TECNICHE).filter((id) => tasca.has(id));
  const stato = leggiStato(player);
  const form = new ActionFormData()
    .title({ translate: "coop.ev.fucina.titolo" })
    .body({ rawtext: [{ translate: "coop.ev.altare.sangue", with: [String(stato.sangue)] }, { text: "\n" }, { translate: armi.length ? "coop.ev.fucina.testo" : "coop.ev.fucina.niente" }] });
  for (const id of armi) {
    const l = stato.armi[id] ?? 0;
    const dopo = l >= LIVELLO_ARMA_MAX ? { translate: "coop.ev.fucina.massimo" } : { translate: "coop.ev.fucina.costo", with: [String(l + 1), String(costoArma(l))] };
    form.button({ rawtext: [{ translate: `item.${id}.name` }, { text: ` +${l}\n` }, dopo] });
  }
  form.button({ translate: "coop.ev.altare.chiudi" });
  form
    .show(player)
    .then((r) => {
      if (r.canceled || r.selection === undefined || r.selection >= armi.length) return;
      potenziaArma(player, armi[r.selection]);
      system.run(() => player.isValid && menu(player));
    })
    .catch(() => {});
}

export function registraFucina(evento) {
  evento.blockComponentRegistry.registerCustomComponent("coop:fucina", {
    onPlayerInteract: ({ player }) => {
      if (player instanceof Player) system.run(() => player.isValid && menu(player));
    },
  });
}
