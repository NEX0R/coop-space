// Eclissi Viola: i Mutati del vicolo e i punti di ripresa (regole 12 e 13, cambiate il 09/12; 26 e 27 del 23/12).
// I Mutati sono già al loro posto: ogni gruppo compare quando la Discarica costruisce il suo pezzo di sentiero
// (oltre la nebbia) e dorme finché un giocatore non arriva vicino o lo colpisce. Sono gli stessi per tutti.
// Come ai falò dei Souls, usando un Altare di carne o morendo i gruppi lontani da tutti tornano al loro posto.
// Le Sentinelle camminano intorno al loro posto e vedono a 8 blocchi; i Bruti sono grossi e lenti.
// Stealth: accovacciati si sveglia solo chi è entro 4 blocchi; un colpo da accovacciati a uno che dorme fa
// danno triplo e il gruppo non si sveglia.
import { EntityDamageCause, ItemStack, Player, system, world } from "@minecraft/server";
import { distanzaSveglia, GRUPPI, MOLTIPLICATORE_SILENZIOSO, sRipresa, tipoNelGruppo } from "./logica.js";
import { alPremio, alSegreto, PARTENZA, postoMutato, progresso, puntoSicuro } from "./discarica_dati.js";
import { chunkCostruito, DISCARICA } from "./discarica.js";
import { colpiDaTecnica } from "./tecniche.js";
import { leggiStato, salvaStato } from "./statistiche.js";

const MUTATO = "coop:mutato";
const PIAZZATI = "coop:ev_piazzati"; // mondo: un bit per ogni gruppo già messo
const GIRI = "coop:ev_giri"; // mondo: per ogni gruppo, quante volte è stato rimesso da capo (JSON)
const GRUPPO = "coop:ev_gruppo"; // sul Mutato: il numero del suo gruppo
const DEL_GIRO = "coop:ev_del_giro"; // sul Mutato: il giro del suo gruppo quando è stato messo (uno vecchio si toglie)
const SVEGLIO = "coop:ev_sveglio"; // sul Mutato: true quando si è svegliato
const TIPO = "coop:ev_tipo"; // sul Mutato: "mutato", "bruto" o "sentinella"
const RIPRESA = "coop:ev_ripresa_s"; // sul giocatore: il progresso dell'ultimo punto di ripresa raggiunto (regola 20)
const PREMIO_PRESO = "coop:ev_premio"; // sul giocatore: true quando ha preso le mele d'oro del bivio
const SEGRETO_PRESO = "coop:ev_segreto"; // sul giocatore: true quando ha preso il punto dell'angolo segreto

const nelPrologo = (p) => p.isValid && p.dimension.id === DISCARICA && p.getDynamicProperty("coop:ev_prologo") === "discarica";
const vivo = (p) => p.isValid && (p.getComponent("minecraft:health")?.currentValue ?? 0) > 0;

function giri() {
  try {
    const g = JSON.parse(String(world.getDynamicProperty(GIRI) ?? "[]"));
    return GRUPPI.map((_, i) => Number(g[i]) || 0);
  } catch {
    return GRUPPI.map(() => 0);
  }
}

// Dove riprende il giocatore: sul sentiero all'ultimo punto raggiunto, o sul cumulo della partenza.
export function puntoDiRipresa(player) {
  const s = player.getDynamicProperty(RIPRESA);
  return typeof s === "number" ? puntoSicuro(s) : PARTENZA;
}
export const azzeraRipresa = (player) => player.setDynamicProperty(RIPRESA, undefined);
// L'Altare di carne al progresso s diventa il punto di ripresa (anche se è più indietro dell'ultimo raggiunto).
export function fissaRipresa(player, s) {
  const r = sRipresa(s + 2);
  if (r !== null) player.setDynamicProperty(RIPRESA, r);
}

// Rimette da capo i gruppi in `quali` (indici): via i loro Mutati, si rimettono al loro posto. Quelli in pezzi
// di Discarica non caricati si tolgono appena si caricano (hanno il giro vecchio).
function rimetti(quali) {
  if (quali.length === 0) return;
  const g = giri();
  let fatti = Number(world.getDynamicProperty(PIAZZATI)) || 0;
  for (const i of quali) {
    g[i]++;
    fatti &= ~(1 << i);
  }
  world.setDynamicProperty(GIRI, JSON.stringify(g));
  world.setDynamicProperty(PIAZZATI, fatti);
  try {
    for (const m of world.getDimension(DISCARICA).getEntities({ type: MUTATO })) if (quali.includes(m.getDynamicProperty(GRUPPO))) m.remove();
  } catch {
    // Discarica non caricata
  }
}
// Il vicolo da capo (prologo ricominciato senza nessun altro dentro).
export const rimettiMutati = () => rimetti(GRUPPI.map((_, i) => i));

// Come ai falò: i gruppi senza nessun giocatore vivo entro 32 blocchi dal loro posto tornano al loro posto.
export function rimettiGruppiLontani() {
  const vivi = world.getPlayers().filter((p) => nelPrologo(p) && vivo(p));
  const quali = [];
  GRUPPI.forEach((g, i) => {
    const posto = postoMutato(g.s, 0, g.via);
    if (vivi.some((p) => Math.hypot(p.location.x - posto.x, p.location.z - posto.z) < 32)) return;
    quali.push(i);
  });
  rimetti(quali);
}

// Mette i gruppi il cui pezzo di sentiero è appena stato costruito. Girati verso chi arriva, un po' a caso.
function piazzaGruppi(dim) {
  let fatti = Number(world.getDynamicProperty(PIAZZATI)) || 0;
  const g0 = giri();
  GRUPPI.forEach((g, i) => {
    if (fatti & (1 << i)) return;
    const posti = Array.from({ length: g.mutati }, (_, k) => postoMutato(g.s, k, g.via));
    try {
      if (!posti.every((p) => dim.isChunkLoaded(p) && chunkCostruito(dim, Math.floor(p.x), Math.floor(p.z)))) return;
      posti.forEach((posto, k) => {
        const tipo = tipoNelGruppo(g, k);
        const m = dim.spawnEntity(MUTATO, posto, { spawnEvent: tipo === "sentinella" ? "coop:pattuglia" : "coop:dorme", initialRotation: 180 + (Math.random() - 0.5) * 80 });
        if (tipo === "bruto") m.triggerEvent("coop:bruto");
        m.setDynamicProperty(GRUPPO, i);
        m.setDynamicProperty(DEL_GIRO, g0[i]);
        m.setDynamicProperty(TIPO, tipo);
      });
    } catch {
      return; // zona non ancora pronta: si riprova al prossimo giro
    }
    fatti |= 1 << i;
    world.setDynamicProperty(PIAZZATI, fatti);
  });
}

function svegliaUno(m) {
  if (m.getDynamicProperty(SVEGLIO) === true) return;
  m.setDynamicProperty(SVEGLIO, true);
  m.triggerEvent("coop:sveglia");
}
// Sveglia tutto il gruppo del Mutato `m` e avvisa chi è vicino.
function sveglia(m) {
  const gruppo = m.getDynamicProperty(GRUPPO);
  const dim = m.dimension;
  for (const altro of dim.getEntities({ type: MUTATO, location: m.location, maxDistance: 20 })) {
    if (altro.getDynamicProperty(GRUPPO) === gruppo) svegliaUno(altro);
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
  const g0 = giri();
  const vivi = giocatori.filter((p) => vivo(p) && p.getDynamicProperty("coop:ev_scena") !== true);
  for (const m of dim.getEntities({ type: MUTATO })) {
    const gruppo = m.getDynamicProperty(GRUPPO);
    if (typeof gruppo === "number" && m.getDynamicProperty(DEL_GIRO) !== g0[gruppo]) {
      m.remove(); // di un giro vecchio, rimasto in un pezzo che non era caricato
      continue;
    }
    if (gruppo === undefined || m.getDynamicProperty(SVEGLIO) === true) continue;
    const sentinella = m.getDynamicProperty(TIPO) === "sentinella";
    const { x, y, z } = m.location;
    if (vivi.some((p) => (p.location.x - x) ** 2 + (p.location.y - y) ** 2 + (p.location.z - z) ** 2 <= distanzaSveglia(p.isSneaking, sentinella) ** 2)) sveglia(m);
  }
  // Punti di ripresa: uno per gruppo sul sentiero, contati solo stando sul sentiero (non nel fondo della fossa).
  for (const p of vivi) {
    premio(p);
    segreto(p);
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
// Regola 26: nell'angolo segreto del vicolo laterale, 1 punto mutazione una volta per giocatore.
function segreto(p) {
  if (p.getDynamicProperty(SEGRETO_PRESO) === true || !alSegreto(p.location)) return;
  p.setDynamicProperty(SEGRETO_PRESO, true);
  const stato = leggiStato(p);
  stato.punti++;
  salvaStato(p, stato);
  p.playSound("random.levelup", { pitch: 1.4 });
  p.onScreenDisplay.setActionBar({ rawtext: [{ text: "§d" }, { translate: "coop.ev.segreto" }] });
}

// Colpito mentre dorme, si sveglia con tutto il suo gruppo. Regola 27: un colpo normale da accovacciati fa
// danno triplo (esecuzione silenziosa) e sveglia solo lui, se resta vivo.
const extra = new Set(); // i Mutati che stanno prendendo il danno in più dell'esecuzione silenziosa
world.afterEvents.entityHurt.subscribe(
  ({ hurtEntity, damage, damageSource }) => {
    if (!hurtEntity.isValid || hurtEntity.getDynamicProperty(GRUPPO) === undefined) return;
    if (extra.has(hurtEntity.id)) return extra.delete(hurtEntity.id);
    if (hurtEntity.getDynamicProperty(SVEGLIO) === true) return;
    const chi = damageSource.damagingEntity;
    // Il danno in più della Forza (magia, senza chi colpisce) non sveglia nessuno: l'ha già fatto il colpo.
    if (!chi && damageSource.cause === EntityDamageCause.magic) return;
    const tecnica = (colpiDaTecnica.get(hurtEntity.id) ?? -10) >= system.currentTick - 1;
    if (chi instanceof Player && chi.isSneaking && damageSource.cause === EntityDamageCause.entityAttack && !tecnica) {
      extra.add(hurtEntity.id);
      chi.playSound("mob.player.hurt_on_fire", { pitch: 0.5, volume: 0.3 });
      try {
        hurtEntity.applyDamage(damage * (MOLTIPLICATORE_SILENZIOSO - 1), { cause: EntityDamageCause.magic });
      } catch {
        extra.delete(hurtEntity.id);
      }
      if (hurtEntity.isValid && vivo(hurtEntity)) svegliaUno(hurtEntity);
      return;
    }
    sveglia(hurtEntity);
  },
  { entityTypes: [MUTATO] },
);
