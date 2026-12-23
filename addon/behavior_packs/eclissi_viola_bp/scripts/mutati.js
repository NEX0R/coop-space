// Eclissi Viola: i Mutati del vicolo e i punti di ripresa (regole 12 e 13, cambiate il 09/12).
// I Mutati sono già al loro posto: ogni gruppo compare una sola volta, quando la Discarica costruisce il suo
// pezzo di vicolo (oltre la nebbia), e dorme finché un giocatore non arriva vicino o lo colpisce. Sono gli
// stessi per tutti i giocatori: non spariscono da soli e non ricompaiono quando si muore.
import { ItemStack, system, world } from "@minecraft/server";
import { DISTANZA_SVEGLIA, GRUPPI, sRipresa } from "./logica.js";
import { alPremio, PARTENZA, postoMutato, progresso, puntoSicuro } from "./discarica_dati.js";
import { chunkCostruito, DISCARICA } from "./discarica.js";

const MUTATO = "coop:mutato";
const PIAZZATI = "coop:ev_piazzati"; // mondo: un bit per ogni gruppo già messo nel vicolo
const GIRO = "coop:ev_giro"; // mondo: quante volte il vicolo è stato rimesso da capo
const GRUPPO = "coop:ev_gruppo"; // sul Mutato: il numero del suo gruppo
const DEL_GIRO = "coop:ev_del_giro"; // sul Mutato: il giro in cui è stato messo (uno vecchio si toglie)
const SVEGLIO = "coop:ev_sveglio"; // sul Mutato: true quando si è svegliato
const RIPRESA = "coop:ev_ripresa_s"; // sul giocatore: il progresso dell'ultimo punto di ripresa raggiunto (regola 20)
const PREMIO_PRESO = "coop:ev_premio"; // sul giocatore: true quando ha preso le mele d'oro del bivio

const nelPrologo = (p) => p.isValid && p.dimension.id === DISCARICA && p.getDynamicProperty("coop:ev_prologo") === "discarica";
const giro = () => Number(world.getDynamicProperty(GIRO)) || 0;

// Dove riprende il giocatore: sul sentiero all'ultimo punto raggiunto, o sul cumulo della partenza.
export function puntoDiRipresa(player) {
  const s = player.getDynamicProperty(RIPRESA);
  return typeof s === "number" ? puntoSicuro(s) : PARTENZA;
}
export const azzeraRipresa = (player) => player.setDynamicProperty(RIPRESA, undefined);

// Il vicolo da capo (prologo ricominciato senza nessun altro dentro): via i Mutati, i gruppi si rimettono.
// Quelli in pezzi di Discarica non caricati si tolgono appena si caricano (hanno il giro vecchio).
export function rimettiMutati() {
  world.setDynamicProperty(GIRO, giro() + 1);
  world.setDynamicProperty(PIAZZATI, 0);
  try {
    for (const m of world.getDimension(DISCARICA).getEntities({ type: MUTATO })) m.remove();
  } catch {
    // Discarica non caricata
  }
}

// Mette i gruppi il cui pezzo di vicolo è appena stato costruito. Girati verso chi arriva, un po' a caso.
function piazzaGruppi(dim) {
  let fatti = Number(world.getDynamicProperty(PIAZZATI)) || 0;
  GRUPPI.forEach((g, i) => {
    if (fatti & (1 << i)) return;
    const primo = postoMutato(g.s, 0);
    const ultimo = postoMutato(g.s, g.mutati - 1);
    try {
      if (![primo, ultimo].every((p) => dim.isChunkLoaded(p) && chunkCostruito(dim, p.x, p.z))) return;
      for (let k = 0; k < g.mutati; k++) {
        const m = dim.spawnEntity(MUTATO, postoMutato(g.s, k), { spawnEvent: "coop:dorme", initialRotation: 180 + (Math.random() - 0.5) * 80 });
        m.setDynamicProperty(GRUPPO, i);
        m.setDynamicProperty(DEL_GIRO, giro());
      }
    } catch {
      return; // zona non ancora pronta: si riprova al prossimo giro
    }
    fatti |= 1 << i;
    world.setDynamicProperty(PIAZZATI, fatti);
  });
}

// Sveglia tutto il gruppo del Mutato `m` e avvisa chi è vicino.
function sveglia(m) {
  const gruppo = m.getDynamicProperty(GRUPPO);
  const dim = m.dimension;
  for (const altro of dim.getEntities({ type: MUTATO, location: m.location, maxDistance: 16 })) {
    if (altro.getDynamicProperty(GRUPPO) !== gruppo || altro.getDynamicProperty(SVEGLIO) === true) continue;
    altro.setDynamicProperty(SVEGLIO, true);
    altro.triggerEvent("coop:sveglia");
  }
  for (const p of dim.getPlayers({ location: m.location, maxDistance: 24 })) {
    p.onScreenDisplay.setActionBar("§cI Mutati ti hanno sentito!");
    p.playSound("mob.zombie.say", { pitch: 0.5 });
  }
}

system.runInterval(() => {
  const giocatori = world.getPlayers().filter(nelPrologo);
  if (giocatori.length === 0) return;
  const dim = world.getDimension(DISCARICA);
  piazzaGruppi(dim);
  const vivi = giocatori.filter((p) => (p.getComponent("minecraft:health")?.currentValue ?? 0) > 0 && p.getDynamicProperty("coop:ev_scena") !== true);
  for (const m of dim.getEntities({ type: MUTATO })) {
    if (m.getDynamicProperty(DEL_GIRO) !== undefined && m.getDynamicProperty(DEL_GIRO) !== giro()) {
      m.remove(); // di un vicolo vecchio, rimasto in un pezzo che non era caricato
      continue;
    }
    if (m.getDynamicProperty(GRUPPO) === undefined || m.getDynamicProperty(SVEGLIO) === true) continue;
    const { x, y, z } = m.location;
    if (vivi.some((p) => (p.location.x - x) ** 2 + (p.location.y - y) ** 2 + (p.location.z - z) ** 2 <= DISTANZA_SVEGLIA ** 2)) sveglia(m);
  }
  // Punti di ripresa: uno per gruppo, contati solo stando sul sentiero (non nel fondo della fossa).
  for (const p of vivi) {
    premio(p);
    const dove = progresso(p.location.x, p.location.z);
    if (dove.d > dove.w + 1) continue;
    const r = sRipresa(dove.s);
    const prima = p.getDynamicProperty(RIPRESA);
    if (r === null || (typeof prima === "number" && prima >= r)) continue;
    p.setDynamicProperty(RIPRESA, r);
    p.onScreenDisplay.setActionBar("§aPunto di ripresa: §7se muori o esci, riparti da qui.");
  }
}, 10);

// Regola 20: nell'angolo nascosto del bivio, 2 mele d'oro una volta per giocatore.
function premio(p) {
  if (p.getDynamicProperty(PREMIO_PRESO) === true || !alPremio(p.location)) return;
  p.setDynamicProperty(PREMIO_PRESO, true);
  p.getComponent("minecraft:inventory")?.container?.addItem(new ItemStack("minecraft:golden_apple", 2));
  p.playSound("random.orb", { pitch: 0.8 });
  p.onScreenDisplay.setActionBar({ rawtext: [{ text: "§6" }, { translate: "coop.ev.premio" }] });
}

// Colpito mentre dorme, si sveglia con tutto il suo gruppo.
world.afterEvents.entityHurt.subscribe(
  ({ hurtEntity }) => {
    if (!hurtEntity.isValid || hurtEntity.getDynamicProperty(SVEGLIO) === true || hurtEntity.getDynamicProperty(GRUPPO) === undefined) return;
    sveglia(hurtEntity);
  },
  { entityTypes: [MUTATO] },
);
