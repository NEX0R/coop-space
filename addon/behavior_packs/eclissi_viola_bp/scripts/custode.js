// Eclissi Viola: la Custode del Rifugio (regola 36). Usandola o colpendola si apre il menu con quello che sa.
import { Player, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { NUM_RICORDI } from "./logica.js";
import { leggiStato } from "./statistiche.js";

const CUSTODE = "coop:custode";
const DOMANDE = ["chi_sei", "dove", "cosa_sono", "cosa_fare", "ricordi"];
// Quanti paragrafi ha ogni risposta: i file dei testi non hanno un a capo, quindi un testo per paragrafo.
const PARAGRAFI = { saluto: 2, chi_sei: 2, dove: 2, cosa_sono: 2, cosa_fare: 6 };
const aperti = new Set(); // chi ha già il menu aperto (un colpo e un uso insieme non ne aprono due)

function ricordi(player) {
  const presi = leggiStato(player).ricordi;
  const righe = [{ translate: "coop.ev.custode.ricordi_quanti", with: [String(presi.length), String(NUM_RICORDI)] }];
  for (const n of presi) righe.push({ text: `\n\n§d${n + 1}. §r§o` }, { translate: `coop.ev.ricordo_${n + 1}` });
  if (presi.length === NUM_RICORDI) righe.push({ text: "\n\n§r" }, { translate: "coop.ev.custode.ricordi_tutti" });
  return { rawtext: righe };
}

const discorso = (detto) => ({
  rawtext: Array.from({ length: PARAGRAFI[detto] }, (_, k) => [...(k ? [{ text: "\n\n" }] : []), { translate: `coop.ev.custode.${detto}.${k + 1}` }]).flat(),
});

export function parla(player, detto = "saluto") {
  if (detto === "saluto" && aperti.has(player.id)) return;
  aperti.add(player.id);
  const form = new ActionFormData().title({ translate: "entity.coop:custode.name" }).body(detto === "ricordi" ? ricordi(player) : discorso(detto));
  for (const d of DOMANDE) form.button({ translate: `coop.ev.custode.domanda_${d}` });
  form.button({ translate: "coop.ev.custode.addio" });
  form
    .show(player)
    .then((r) => {
      const d = r.canceled || r.selection === undefined ? undefined : DOMANDE[r.selection];
      if (d) system.run(() => player.isValid && parla(player, d));
      else aperti.delete(player.id);
    })
    .catch(() => aperti.delete(player.id));
}
world.afterEvents.playerLeave.subscribe(({ playerId }) => aperti.delete(playerId));

world.afterEvents.dataDrivenEntityTrigger.subscribe(
  ({ entity }) => {
    if (!entity.isValid) return;
    const [player] = entity.dimension.getPlayers({ location: entity.location, closest: 1, maxDistance: 6 });
    if (player) parla(player);
  },
  { entityTypes: [CUSTODE], eventTypes: ["coop:usato"] },
);
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
  if (hitEntity.typeId === CUSTODE && damagingEntity instanceof Player) parla(damagingEntity);
});
