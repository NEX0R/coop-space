// Eclissi Viola: assorbimento, Sangue, macchia di sangue, Altari di carne e statistiche (regole 22-24).
// - Un Mutato ucciso lascia il suo corpo (coop:corpo_mutato) per 60 secondi: usandolo o colpendolo lo si
//   assorbe e si prende il suo Sangue. Anche i cadaveri della radura (coop:cadavere_braccio) si assorbono,
//   una volta per giocatore (lo chiama prologo.js).
// - Morendo nel prologo il Sangue non speso resta a terra come macchia: toccandola si riprende.
// - L'Altare di carne (coop:altare_carne): vita piena, punto di ripresa, nemici lontani di nuovo al loro posto
//   e il menu per comprare i livelli. Le statistiche valgono ovunque.
import { Player, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { allaMorte, amplificatoreVigore, bottino, compra, COSTO_CURA, CURA, cura, RICARICA_CURA, costoLivello, DISTANZA_MACCHIA, fattoreVelocita, livelliPresi, NOMI_STATISTICHE, SANGUE_DA, sfama, STATISTICHE, VELOCITA_BASE } from "./logica.js";
import { progresso } from "./discarica_dati.js";
import { DISCARICA } from "./discarica.js";
import { leggiStato, salvaStato } from "./statistiche.js";
import { fissaRipresa, rimettiGruppiLontani } from "./mutati.js";
import { ASPETTO_CORPO, MUTATI, tipoDemone } from "./demoni.js";
import { inFrenesia } from "./frenesia.js";
import { avvisa } from "./barra.js";

const CORPO = "coop:corpo_mutato";
const ASSORBITI = "coop:ev_assorbiti"; // sul giocatore: gli id dei cadaveri della radura già assorbiti
const MACCHIA = "coop:ev_macchia"; // sul giocatore: { x, y, z, q } dove ha lasciato il Sangue morendo
const PROLOGO = "coop:ev_prologo";

const vivo = (e) => e.isValid && (e.getComponent("minecraft:health")?.currentValue ?? 0) > 0;
const testo = (chiave, ...con) => ({ rawtext: [{ translate: chiave, with: con.map(String) }] });

// ---------------------------------------------------------------- Sangue e assorbimento
// Regola 50: assorbendo un demone ci si sfama, secondo il suo grado. Risponde con i punti fame presi davvero.
function nutri(player, tipo) {
  const fame = player.getComponent("minecraft:player.hunger");
  const sazieta = player.getComponent("minecraft:player.saturation");
  if (!fame || !sazieta) return 0;
  const r = sfama(fame.currentValue, sazieta.currentValue, tipo, fame.effectiveMax);
  fame.setCurrentValue(r.fame);
  sazieta.setCurrentValue(r.sazieta);
  return r.presi;
}

// tipo: il demone da cui viene il Sangue, se lo si sta assorbendo (dà anche fame).
export function aggiungiSangue(player, quanto, da, tipo) {
  const stato = leggiStato(player);
  stato.sangue += quanto;
  salvaStato(player, stato);
  player.playSound("random.orb", { pitch: 0.5 });
  const fame = tipo ? nutri(player, tipo) : 0;
  if (fame > 0) player.playSound("random.eat", { pitch: 0.7 });
  avvisa(player, { rawtext: [{ text: "§5" }, { translate: "coop.ev.sangue_preso", with: [String(quanto), String(stato.sangue)] }, ...(fame > 0 ? [{ text: "  §6" }, { translate: "coop.ev.fame_presa", with: [String(fame)] }] : [])] });
  if (!da) return;
  // Una scia di particelle viola dal corpo verso il giocatore: si ferma prima, se no gli copre la vista.
  const a = da;
  const b = player.location;
  for (let k = 0; k <= 4; k++) {
    try {
      player.dimension.spawnParticle("minecraft:dragon_breath_trail", { x: a.x + ((b.x - a.x) * k) / 8, y: a.y + 0.6 + ((b.y + 1 - a.y) * k) / 8, z: a.z + ((b.z - a.z) * k) / 8 });
    } catch {
      // chunk non caricato
    }
  }
}

// Il Sangue di un corpo: l'Avidità lo aumenta, la Frenesia lo raddoppia (regole 32 e 33).
function prendiBottino(player, tipo, da) {
  const stato = leggiStato(player);
  const b = bottino(SANGUE_DA[tipo], stato.livelli.avidita, stato.resto, inFrenesia(player));
  stato.resto = b.resto;
  salvaStato(player, stato);
  aggiungiSangue(player, b.quanto, da, tipo);
}

// Un cadavere della radura: una volta per giocatore.
export function assorbiCadavere(player, cadavere) {
  let presi = [];
  try {
    presi = JSON.parse(String(player.getDynamicProperty(ASSORBITI) ?? "[]"));
  } catch {
    presi = [];
  }
  if (presi.includes(cadavere.id)) {
    avvisa(player, testo("coop.ev.gia_assorbito"));
    return;
  }
  presi.push(cadavere.id);
  player.setDynamicProperty(ASSORBITI, JSON.stringify(presi.slice(-40)));
  prendiBottino(player, "cadavere", cadavere.location);
}
// Ricominciando il prologo i cadaveri sono nuovi: si possono riassorbire.
export const azzeraAssorbiti = (player) => player.setDynamicProperty(ASSORBITI, undefined);

function assorbiCorpo(corpo, player) {
  if (!corpo.isValid || !vivo(player)) return;
  const tipo = ASPETTO_CORPO[corpo.getProperty("coop:tipo")] ?? "mutato";
  const dove = corpo.location;
  corpo.remove();
  prendiBottino(player, tipo, dove);
}

// Un Mutato muore: resta il suo corpo (60 secondi, poi sparisce da solo: minecraft:timer nel suo file).
world.afterEvents.entityDie.subscribe(
  ({ deadEntity }) => {
    try {
      if (deadEntity.dimension.id !== DISCARICA) return;
      const tipo = tipoDemone(deadEntity);
      const opzioni = { initialRotation: deadEntity.getRotation().y, ...(tipo === "bruto" ? { spawnEvent: "coop:grande" } : {}) };
      const corpo = deadEntity.dimension.spawnEntity(CORPO, deadEntity.location, opzioni);
      corpo.setProperty("coop:tipo", ASPETTO_CORPO.indexOf(tipo));
    } catch {
      // entità già sparita o zona non caricata
    }
  },
  { entityTypes: MUTATI },
);
// Usare il corpo (azione coop:usato, come il cadavere della radura: è il giocatore più vicino) o colpirlo.
world.afterEvents.dataDrivenEntityTrigger.subscribe(
  ({ entity }) => {
    if (!entity.isValid) return;
    const [player] = entity.dimension.getPlayers({ location: entity.location, closest: 1, maxDistance: 5 });
    if (player) assorbiCorpo(entity, player);
  },
  { entityTypes: [CORPO], eventTypes: ["coop:usato"] },
);
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
  if (hitEntity.typeId === CORPO && damagingEntity instanceof Player) assorbiCorpo(hitEntity, damagingEntity);
});
world.beforeEvents.entityHurt.subscribe((evento) => {
  if (evento.hurtEntity.typeId === CORPO) evento.cancel = true;
});

// ---------------------------------------------------------------- Macchia di sangue (regola 23)
function leggiMacchia(player) {
  try {
    const m = JSON.parse(String(player.getDynamicProperty(MACCHIA) ?? "null"));
    return m && typeof m.x === "number" ? m : null;
  } catch {
    return null;
  }
}
world.afterEvents.entityDie.subscribe(
  ({ deadEntity }) => {
    if (!(deadEntity instanceof Player) || deadEntity.getDynamicProperty(PROLOGO) !== "discarica") return;
    const { stato, macchia } = allaMorte(leggiStato(deadEntity), deadEntity.location);
    const persa = leggiMacchia(deadEntity);
    salvaStato(deadEntity, stato);
    deadEntity.setDynamicProperty(MACCHIA, macchia ? JSON.stringify(macchia) : undefined);
    if (persa && !macchia) deadEntity.setDynamicProperty(MACCHIA, undefined);
    if (persa) deadEntity.sendMessage({ rawtext: [{ text: "§8" }, { translate: "coop.ev.macchia_persa", with: [String(persa.q)] }] });
    if (macchia) deadEntity.sendMessage({ rawtext: [{ text: "§5" }, { translate: "coop.ev.macchia_lasciata", with: [String(macchia.q)] }] });
    // Come ai falò: morendo, i gruppi lontani da tutti tornano al loro posto.
    rimettiGruppiLontani();
  },
  { entityTypes: ["minecraft:player"] },
);
system.runInterval(() => {
  for (const player of world.getPlayers()) {
    if (player.dimension.id !== DISCARICA || !vivo(player)) continue;
    const m = leggiMacchia(player);
    if (!m) continue;
    const d = Math.hypot(player.location.x - m.x, player.location.y - m.y, player.location.z - m.z);
    if (d <= DISTANZA_MACCHIA) {
      player.setDynamicProperty(MACCHIA, undefined);
      aggiungiSangue(player, m.q, m);
      continue;
    }
    if (d > 48) continue;
    try {
      for (let k = 0; k < 3; k++) player.spawnParticle("minecraft:redstone_wire_dust_particle", { x: m.x - 0.4 + Math.random() * 0.8, y: m.y + 0.1 + Math.random() * 1.2, z: m.z - 0.4 + Math.random() * 0.8 });
      player.spawnParticle("minecraft:dragon_breath_trail", { x: m.x, y: m.y + 0.3, z: m.z });
    } catch {
      // chunk non caricato
    }
  }
}, 8);
// Ricominciando il prologo la macchia vecchia sparisce.
export const azzeraMacchia = (player) => player.setDynamicProperty(MACCHIA, undefined);

// ---------------------------------------------------------------- Statistiche applicate (regola 24)
function applicaStatistiche(player) {
  const { livelli } = leggiStato(player);
  // Rapidità: si tocca la velocità solo da livello 1 in su (a 0 resta quella del gioco).
  if (livelli.rapidita > 0) {
    const mov = player.getComponent("minecraft:movement");
    const voluta = VELOCITA_BASE * fattoreVelocita(livelli.rapidita);
    if (mov && Math.abs(mov.currentValue - voluta) > 0.0005) mov.setCurrentValue(voluta);
  }
  const amp = amplificatoreVigore(livelli.vigore);
  if (amp >= 0) {
    const ora = player.getEffect("health_boost");
    if (!ora || ora.amplifier !== amp) player.addEffect("health_boost", 20000000, { amplifier: amp, showParticles: false });
  }
}
system.runInterval(() => {
  for (const player of world.getPlayers()) if (vivo(player)) applicaStatistiche(player);
}, 20);
world.afterEvents.playerSpawn.subscribe(({ player }) => system.runTimeout(() => player.isValid && applicaStatistiche(player), 5));

// ---------------------------------------------------------------- Altare di carne (regola 24)
// Compra un livello (dal menu dell'altare, o con /scriptevent coop:ev_compra per le prove). true se è andata.
export function compraLivello(player, nome) {
  const nuovo = compra(leggiStato(player), nome);
  if (nuovo.errore) {
    player.playSound("note.bass", { pitch: 0.5 });
    player.sendMessage({ rawtext: [{ text: "§c" }, { translate: `coop.ev.altare.errore_${nuovo.errore}` }] });
    return false;
  }
  salvaStato(player, nuovo);
  applicaStatistiche(player);
  player.playSound("random.levelup", { pitch: 0.7 });
  player.sendMessage({ rawtext: [{ text: "§5" }, { translate: "coop.ev.altare.preso", with: { rawtext: [{ translate: `coop.ev.stat.${nome}` }, { text: String(nuovo.livelli[nome]) }] } }] });
  return true;
}

function menu(player) {
  const stato = leggiStato(player);
  const costo = costoLivello(livelliPresi(stato.livelli));
  const form = new ActionFormData()
    .title({ translate: "coop.ev.altare.titolo" })
    .body({
      rawtext: [
        { translate: "coop.ev.altare.sangue", with: [String(stato.sangue)] },
        { text: "\n" },
        { translate: "coop.ev.altare.punti", with: [String(stato.punti)] },
        { text: "\n" },
        { translate: "coop.ev.altare.costo", with: [String(costo)] },
      ],
    });
  for (const n of NOMI_STATISTICHE) form.button({ rawtext: [{ translate: `coop.ev.stat.${n}` }, { text: ` ${stato.livelli[n]}/${STATISTICHE[n]}` }] });
  form.button({ translate: "coop.ev.altare.chiudi" });
  form
    .show(player)
    .then((r) => {
      if (r.canceled || r.selection === undefined || r.selection >= NOMI_STATISTICHE.length) return;
      compraLivello(player, NOMI_STATISTICHE[r.selection]);
      system.run(() => player.isValid && menu(player));
    })
    .catch(() => {});
}

export function usaAltare(player, dove) {
  if (!vivo(player)) return;
  player.getComponent("minecraft:health")?.resetToMaxValue();
  if (player.dimension.id === DISCARICA) {
    fissaRipresa(player, progresso(dove.x, dove.z).s);
    rimettiGruppiLontani();
  }
  avvisa(player, { rawtext: [{ text: "§d" }, { translate: "coop.ev.altare.riposo" }] });
  player.playSound("mob.wither.ambient", { pitch: 1.6, volume: 0.4 });
  for (let k = 0; k < 10; k++) {
    try {
      player.dimension.spawnParticle("minecraft:dragon_breath_trail", { x: dove.x + Math.random(), y: dove.y + 1 + Math.random(), z: dove.z + Math.random() });
    } catch {
      // chunk non caricato
    }
  }
  menu(player);
}

// Regola 29: il Grumo di sangue. Tasto Usa: 3 Sangue = 3 cuori.
const prontoCura = new Map();
function usaGrumo(player) {
  if (system.currentTick < (prontoCura.get(player.id) ?? 0)) return;
  const salute = player.getComponent("minecraft:health");
  if (!salute) return;
  const r = cura(leggiStato(player), salute.currentValue, salute.effectiveMax);
  if (r.errore) {
    avvisa(player, { rawtext: [{ text: "§7" }, { translate: `coop.ev.grumo_${r.errore}`, with: [String(COSTO_CURA)] }] });
    return;
  }
  prontoCura.set(player.id, system.currentTick + RICARICA_CURA);
  salvaStato(player, r.stato);
  salute.setCurrentValue(r.vita);
  player.playSound("random.drink", { pitch: 0.6 });
  avvisa(player, { rawtext: [{ text: "§c" }, { translate: "coop.ev.grumo_cura", with: [String(COSTO_CURA), String(CURA / 2)] }] });
  try {
    for (let k = 0; k < 6; k++) player.dimension.spawnParticle("minecraft:heart_particle", { x: player.location.x - 0.5 + Math.random(), y: player.location.y + 1 + Math.random(), z: player.location.z - 0.5 + Math.random() });
  } catch {
    // chunk non caricato
  }
}

export function registraAltare(evento) {
  evento.itemComponentRegistry.registerCustomComponent("coop:grumo", {
    onUse: ({ source }) => {
      if (source instanceof Player) usaGrumo(source);
    },
  });
  evento.blockComponentRegistry.registerCustomComponent("coop:altare", {
    onPlayerInteract: ({ player, block }) => {
      if (player) system.run(() => usaAltare(player, block.location));
    },
  });
}
