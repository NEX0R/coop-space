// Eclissi Viola: il Rifugio nella Crepa (regola 35). Si costruisce la prima volta che qualcuno arriva (e si rifà se
// c'era la stanza provvisoria), poi tiene al loro posto la Custode e i manichini.
import { BlockPermutation, BlockVolume, EntityDamageCause, GameMode, Player, system, world } from "@minecraft/server";
import { ARRIVO, CARTELLO, colonnaRifugio, GUSCIO, PIANO, POSTI_MANICHINI, POSTO_CUSTODE, ALTARE } from "./rifugio_dati.js";
import { DISCARICA, spegniNebbia } from "./discarica.js";
import { PROLOGO } from "./prologo.js";
import { avvisa } from "./barra.js";
import { scriviLivelli } from "./fucina.js";

export const PRIGIONE = "coop:prigione";
export const IN_ONDE = "coop:ev_onde"; // sul giocatore: true nella Discarica senza fine
const COSTRUITO = "coop:ev_rifugio"; // sul mondo: la versione del Rifugio costruito
const VERSIONE = 3; // alzarla quando cambia rifugio_dati.js: il Rifugio si ricostruisce
const TORNA = "coop:ev_torna"; // sul giocatore morto nel Rifugio o nella Discarica senza fine: rinasce qui
const AVVENTURA = "coop:ev_avventura"; // sul giocatore: l'avventura l'abbiamo messa noi, uscendo torna la sopravvivenza
const CUSTODE = "coop:custode";
const MANICHINO = "coop:manichino";
// Un punto per ogni chunk toccato dal Rifugio (uno ogni 16 blocchi, più il bordo).
const LINEA = [...Array.from({ length: Math.ceil((2 * GUSCIO) / 16) }, (_, k) => -GUSCIO + k * 16), GUSCIO];
const ANGOLI = LINEA.flatMap((x) => LINEA.map((z) => ({ x, y: PIANO, z })));

function pronto(dim) {
  try {
    return world.getDynamicProperty(COSTRUITO) === VERSIONE && dim.getBlock({ x: ALTARE.x, y: PIANO + 1, z: ALTARE.z })?.typeId === "coop:altare_carne";
  } catch {
    return false;
  }
}

let lavoro = false;
let nonPrimaDi = 0; // dopo un errore si riprova ogni 5 secondi, non a ogni istante
function* costruisci(dim) {
  try {
    for (let x = -GUSCIO; x <= GUSCIO; x++) {
      for (let z = -GUSCIO; z <= GUSCIO; z++) {
        const c = colonnaRifugio(x, z);
        if (!c) continue;
        for (const p of c.pezzi) dim.fillBlocks(new BlockVolume({ x, y: p.da, z }, { x, y: p.a, z }), p.blocco);
        for (const s of c.singoli) dim.setBlockPermutation({ x, y: s.y, z }, BlockPermutation.resolve(s.blocco, s.stati));
        if (z % 8 === 0) yield;
      }
    }
    dim.setBlockPermutation(CARTELLO, BlockPermutation.resolve("minecraft:standing_sign", { ground_sign_direction: 8 }));
    const cartello = dim.getBlock(CARTELLO)?.getComponent("minecraft:sign");
    cartello?.setText({ translate: "coop.ev.rifugio_cartello" });
    cartello?.setWaxed(true);
    world.setDynamicProperty(COSTRUITO, VERSIONE);
  } catch (e) {
    console.warn(`Eclissi Viola: Rifugio non finito, si riprova (${e})`);
    nonPrimaDi = system.currentTick + 100;
  }
  lavoro = false;
}
function costruisciSePuoi(dim) {
  if (lavoro || system.currentTick < nonPrimaDi) return;
  try {
    if (!ANGOLI.every((a) => dim.isChunkLoaded(a))) return;
  } catch {
    return; // zona non ancora caricata
  }
  lavoro = true;
  system.runJob(costruisci(dim));
}

export function mettiAvventura(player) {
  if (player.getGameMode() !== GameMode.Survival) return;
  player.setGameMode(GameMode.Adventure);
  player.setDynamicProperty(AVVENTURA, true);
}

// Porta il giocatore nel Rifugio: il prologo è fatto. Finché non è costruito, il giocatore aspetta fermo in aria.
export function vaiAlRifugio(player) {
  const dim = world.getDimension(PRIGIONE);
  player.setDynamicProperty(PROLOGO, "fatto");
  player.setDynamicProperty(IN_ONDE, undefined);
  player.setDynamicProperty(TORNA, undefined);
  player.setDynamicProperty(AVVENTURA, true); // anche chi arriva dalla Discarica, dove era già in avventura
  spegniNebbia(player);
  const metti = (su) => player.teleport({ ...ARRIVO, y: ARRIVO.y + su }, { dimension: dim, facingLocation: { ...POSTO_CUSTODE, y: POSTO_CUSTODE.y + 1.6 } });
  metti(1);
  let giri = 0;
  const id = system.runInterval(() => {
    if (!player.isValid || ++giri > 1200) return system.clearRun(id);
    if (!pronto(dim)) {
      metti(1);
      costruisciSePuoi(dim);
      return;
    }
    system.clearRun(id);
    metti(0);
    mettiAvventura(player);
    scriviLivelli(player);
    player.onScreenDisplay.setTitle({ rawtext: [{ text: "§5" }, { translate: "coop.ev.rifugio" }] }, { subtitle: { rawtext: [{ text: "§7" }, { translate: "coop.ev.rifugio_sotto" }] }, fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
  }, 1);
}

// La Custode e i manichini: sempre quelli, uno per posto.
function tieni(dim, tipo, posti) {
  const ci = dim.getEntities({ type: tipo });
  posti.forEach((posto) => {
    const qui = ci.filter((e) => Math.hypot(e.location.x - posto.x, e.location.z - posto.z) < 1.2);
    for (const doppio of qui.slice(1)) doppio.remove();
    if (qui.length === 0) dim.spawnEntity(tipo, posto, { initialRotation: 180 });
  });
}
system.runInterval(() => {
  const qui = world.getPlayers().filter((p) => p.dimension.id === PRIGIONE);
  for (const p of qui) if (p.location.y < PIANO - 20) p.teleport(ARRIVO);
  for (const p of world.getPlayers()) {
    if (p.dimension.id === PRIGIONE) mettiAvventura(p);
    else if (p.dimension.id !== DISCARICA && p.getDynamicProperty(AVVENTURA) === true) {
      p.setDynamicProperty(AVVENTURA, undefined);
      if (p.getGameMode() === GameMode.Adventure) p.setGameMode(GameMode.Survival);
    }
  }
  const dim = world.getDimension(PRIGIONE);
  if (!qui.some((p) => Math.hypot(p.location.x, p.location.z) < 24)) return;
  if (!pronto(dim)) return costruisciSePuoi(dim); // chi era uscito a metà costruzione, o un Rifugio di una versione vecchia
  try {
    tieni(dim, CUSTODE, [POSTO_CUSTODE]);
    tieni(dim, MANICHINO, POSTI_MANICHINI);
  } catch {
    // zona non ancora caricata
  }
}, 40);

// Chi muore nel Rifugio o nella Discarica senza fine rinasce nel Rifugio.
world.afterEvents.entityDie.subscribe(
  ({ deadEntity }) => {
    if (deadEntity.dimension.id === PRIGIONE || deadEntity.getDynamicProperty(IN_ONDE) === true) deadEntity.setDynamicProperty(TORNA, true);
  },
  { entityTypes: ["minecraft:player"] },
);
export const deveTornare = (player) => player.getDynamicProperty(TORNA) === true || player.getDynamicProperty(IN_ONDE) === true;

// Regola 41: il manichino dice il danno di ogni colpo e torna come nuovo.
world.afterEvents.entityHurt.subscribe(
  ({ hurtEntity, damage, damageSource }) => {
    const chi = damageSource.damagingEntity;
    if (chi instanceof Player && damageSource.cause === EntityDamageCause.entityAttack) avvisa(chi, { rawtext: [{ text: "§e" }, { translate: "coop.ev.manichino", with: [String(Math.round(damage * 10) / 10)] }] });
    if (hurtEntity.isValid) hurtEntity.getComponent("minecraft:health")?.resetToMaxValue();
  },
  { entityTypes: [MANICHINO] },
);
world.beforeEvents.entityHurt.subscribe((evento) => {
  if (evento.hurtEntity.typeId === CUSTODE) evento.cancel = true;
});
