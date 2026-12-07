// Eclissi Viola: le ondate di Mutati lungo il vicolo e i punti di ripresa (regole 12 e 14).
// Ogni giocatore nel prologo ha le sue ondate; il tetto di 12 Mutati vivi vale per tutta la Discarica.
import { system, world } from "@minecraft/server";
import { ONDATE, mutatiDaFare, ondataDaFarPartire, zRipresa } from "./logica.js";
import { PARTENZA, postoMutato, puntoSicuro } from "./discarica_dati.js";
import { DISCARICA } from "./discarica.js";

const MUTATO = "coop:mutato";
const SUPERATE = "coop:ev_ondate"; // quante ondate ha superato: è il suo punto di ripresa
const IN_CORSO = "coop:ev_ondata"; // l'ondata in corso (assente = nessuna)
const RIMASTI = "coop:ev_rimasti"; // quanti Mutati dell'ondata devono ancora comparire
const DI_CHI = "coop:ev_di"; // sul Mutato: l'id del giocatore della sua ondata

export const ondateSuperate = (player) => Number(player.getDynamicProperty(SUPERATE)) || 0;

// Dove riprende il giocatore: sul vicolo all'ultima ondata superata, o sul cumulo della partenza.
export function puntoDiRipresa(player) {
  const z = zRipresa(player.getDynamicProperty(SUPERATE));
  return z === null ? PARTENZA : puntoSicuro(z);
}

// Ricominciando (o rientrando nel gioco) l'ondata a metà si annulla: i suoi Mutati spariscono e ripartirà
// quando il giocatore ci torna. Con `tutto` si azzerano anche le ondate superate.
export function annullaOndata(player, tutto) {
  try {
    for (const m of world.getDimension(DISCARICA).getEntities({ type: MUTATO })) if (m.getDynamicProperty(DI_CHI) === player.id) m.remove();
  } catch {
    // Discarica non caricata: i Mutati rimasti restano senza ondata
  }
  player.setDynamicProperty(IN_CORSO, undefined);
  player.setDynamicProperty(RIMASTI, undefined);
  if (tutto) player.setDynamicProperty(SUPERATE, undefined);
}

function faiComparire(player, ondata, quanti, giaFatti) {
  const dim = player.dimension;
  let fatti = 0;
  for (let k = 0; k < quanti; k++) {
    const posto = postoMutato(ONDATE[ondata].z, giaFatti + k);
    try {
      const mutato = dim.spawnEntity(MUTATO, posto);
      mutato.setDynamicProperty(DI_CHI, player.id);
      dim.spawnParticle("minecraft:large_explosion", posto);
      fatti++;
    } catch {
      break; // zona non ancora pronta: si riprova al prossimo giro
    }
  }
  return fatti;
}

system.runInterval(() => {
  for (const player of world.getPlayers()) {
    if (player.dimension.id !== DISCARICA || player.getDynamicProperty("coop:ev_prologo") !== "discarica") continue;
    const tutti = player.dimension.getEntities({ type: MUTATO });
    let ondata = player.getDynamicProperty(IN_CORSO);
    if (typeof ondata !== "number") {
      ondata = ondataDaFarPartire(player.location.z, player.getDynamicProperty(SUPERATE));
      if (ondata < 0) continue;
      player.setDynamicProperty(IN_CORSO, ondata);
      player.setDynamicProperty(RIMASTI, ONDATE[ondata].mutati);
      player.onScreenDisplay.setActionBar(`§cI Mutati ti hanno sentito! §7(ondata ${ondata + 1} di ${ONDATE.length})`);
      player.playSound("mob.zombie.say", { pitch: 0.5 });
    }
    const rimasti = Number(player.getDynamicProperty(RIMASTI)) || 0;
    if (rimasti > 0) {
      const fatti = faiComparire(player, ondata, mutatiDaFare(rimasti, tutti.length), ONDATE[ondata].mutati - rimasti);
      player.setDynamicProperty(RIMASTI, rimasti - fatti);
    } else if (!tutti.some((m) => m.getDynamicProperty(DI_CHI) === player.id)) {
      player.setDynamicProperty(SUPERATE, ondata + 1);
      player.setDynamicProperty(IN_CORSO, undefined);
      player.setDynamicProperty(RIMASTI, undefined);
      const ultime = ondata + 1 === ONDATE.length;
      player.onScreenDisplay.setActionBar(ultime ? "§aNiente più Mutati. In fondo al vicolo c'è il portale..." : "§aOndata superata: §7se cadi o esci, riprendi da qui.");
      player.playSound("random.levelup", { pitch: 0.7 });
    }
  }
}, 10);
