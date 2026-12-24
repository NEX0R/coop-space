// Eclissi Viola: la Frenesia (regola 32) e la riga con Sangue e barra. Le regole pure stanno in logica.js.
import { Player, system, world } from "@minecraft/server";
import { attiva, colTempo, dopoUccisione, DURATA_FRENESIA } from "./logica.js";
import { leggiStato } from "./statistiche.js";
import { barraLibera } from "./barra.js";
import { DEMONI, tipoDemone } from "./demoni.js";

const DIMENSIONI = ["coop:discarica", "coop:prigione"];
const stati = new Map(); // id del giocatore → { q, ultima, finoA }
export const inFrenesia = (player) => attiva(stati.get(player.id), system.currentTick);

function parte(player) {
  try {
    player.addEffect("speed", DURATA_FRENESIA, { amplifier: 0, showParticles: false });
    player.addEffect("strength", DURATA_FRENESIA, { amplifier: 0, showParticles: false });
    player.camera.fade({ fadeTime: { fadeInTime: 0.05, holdTime: 0.1, fadeOutTime: 0.5 }, fadeColor: { red: 0.5, green: 0, blue: 0.05 } });
  } catch {
    // giocatore appena uscito
  }
  player.playSound("mob.enderdragon.growl", { pitch: 1.5, volume: 0.6 });
  player.onScreenDisplay.setTitle("§r", { subtitle: { rawtext: [{ text: "§4§l" }, { translate: "coop.ev.frenesia" }] }, fadeInDuration: 0, stayDuration: 25, fadeOutDuration: 10 });
}

world.afterEvents.entityDie.subscribe(
  ({ deadEntity, damageSource }) => {
    const chi = damageSource.damagingEntity;
    if (!(chi instanceof Player) || !DIMENSIONI.includes(chi.dimension.id)) return;
    let tipo = "mutato";
    try {
      tipo = tipoDemone(deadEntity);
    } catch {
      // entità già sparita
    }
    const prima = inFrenesia(chi);
    stati.set(chi.id, dopoUccisione(stati.get(chi.id), tipo, system.currentTick));
    if (!prima && inFrenesia(chi)) parte(chi);
  },
  { entityTypes: DEMONI },
);
// Chi muore ricomincia con la barra vuota.
world.afterEvents.entityDie.subscribe(({ deadEntity }) => stati.delete(deadEntity.id), { entityTypes: ["minecraft:player"] });

const TACCHE = 20;
system.runInterval(() => {
  const ora = system.currentTick;
  for (const player of world.getPlayers()) {
    if (!DIMENSIONI.includes(player.dimension.id)) continue;
    let f = stati.get(player.id);
    if (f) stati.set(player.id, (f = colTempo(f, ora)));
    if (!barraLibera(player) || player.getDynamicProperty("coop:ev_scena") === true) continue;
    const piena = attiva(f, ora);
    const tacche = piena ? Math.ceil(((f.finoA - ora) / DURATA_FRENESIA) * TACCHE) : Math.round(((f?.q ?? 0) / 100) * TACCHE);
    player.onScreenDisplay.setActionBar({
      rawtext: [{ text: "§5" }, { translate: "coop.ev.barra_sangue", with: [String(leggiStato(player).sangue)] }, { text: `   ${piena ? "§4§l" : "§c"}${"|".repeat(tacche)}§8${"|".repeat(TACCHE - tacche)}` }],
    });
  }
}, 10);
