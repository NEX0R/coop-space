// Eclissi Viola: il prologo nella Discarica. Risveglio (schermo nero, titolo, inventario vuoto),
// arrivo del Boia degli Scarti, il cadavere del Mutato che brilla e dà il Braccio-spada, la vita minima.
import { EntityComponentTypes, EquipmentSlot, ItemStack, Player, system, world } from "@minecraft/server";
import { ARRIVO_BOIA, CADAVERE_BRACCIO } from "./discarica_dati.js";
import { DISCARICA } from "./discarica.js";
import { dannoConsentito } from "./logica.js";

export const PROLOGO = "coop:ev_prologo"; // proprietà del giocatore: assente, "discarica", "fatto"
const HA_BRACCIO = "coop:ev_braccio"; // true quando ha preso il Braccio-spada dal cadavere
const BOIA_ARRIVATO = "coop:ev_boia"; // true quando il Boia è arrivato: da lì il cadavere brilla
const BRACCIO = "coop:braccio_spada";
const BOIA = "coop:boia_scarti";
const CADAVERE = "coop:cadavere_braccio"; // il Mutato morto con le due Braccia-spada
const BRACCIA = "coop:braccia"; // quante Braccia-spada ha ancora il cadavere (si vedono)

const nelPrologo = (p) => p.isValid && p.dimension.id === DISCARICA && p.getDynamicProperty(PROLOGO) === "discarica";

// Appena entra: schermo nero e inventario vuoto (anche armatura e mano sinistra).
export function inizioRisveglio(player) {
  try {
    player.camera.fade({ fadeTime: { fadeInTime: 0, holdTime: 3, fadeOutTime: 2 }, fadeColor: { red: 0, green: 0, blue: 0 } });
  } catch {
    // la dissolvenza è solo scena
  }
  player.getComponent(EntityComponentTypes.Inventory)?.container?.clearAll();
  const equip = player.getComponent(EntityComponentTypes.Equippable);
  for (const slot of [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet, EquipmentSlot.Offhand]) equip?.setEquipment(slot);
  player.setDynamicProperty(HA_BRACCIO, undefined);
  player.setDynamicProperty(BOIA_ARRIVATO, undefined);
}

// Quando è posato sul cumulo: il titolo, e dopo circa 5 secondi il Boia.
export function fineRisveglio(player) {
  preparaCadavere(player, true);
  player.onScreenDisplay.setTitle("§5Anno 412 dell'Eclissi", { fadeInDuration: 30, stayDuration: 70, fadeOutDuration: 30 });
  arrivaBoia(player, 100);
}

// Il cadavere del Mutato sta in mezzo alla radura. Ce n'è sempre uno solo; ricominciando il prologo
// (`rimetti`) ritrova le due Braccia-spada.
function preparaCadavere(player, rimetti, tentativi = 30) {
  system.runTimeout(() => {
    if (!nelPrologo(player)) return;
    const dim = player.dimension;
    try {
      const cadaveri = dim.getEntities({ type: CADAVERE, location: CADAVERE_BRACCIO, maxDistance: 8 });
      for (const altro of cadaveri.slice(1)) altro.remove();
      const cadavere = cadaveri[0] ?? dim.spawnEntity(CADAVERE, CADAVERE_BRACCIO, { initialRotation: 90 });
      if (rimetti) cadavere.setProperty(BRACCIA, 2);
    } catch {
      if (tentativi > 0) preparaCadavere(player, rimetti, tentativi - 1); // zona non ancora pronta
    }
  }, 20);
}

function boiaVicino(dim) {
  return dim.getEntities({ type: BOIA, location: ARRIVO_BOIA, maxDistance: 96 }).length > 0;
}

// Dopo `ritardo` tick, se il giocatore è ancora nel prologo e non c'è già un Boia, lo fa comparire.
export function arrivaBoia(player, ritardo) {
  system.runTimeout(() => {
    if (!nelPrologo(player)) return;
    const dim = player.dimension;
    player.setDynamicProperty(BOIA_ARRIVATO, true);
    if (boiaVicino(dim)) return;
    try {
      dim.spawnEntity(BOIA, ARRIVO_BOIA);
      dim.spawnParticle("minecraft:huge_explosion_emitter", ARRIVO_BOIA);
      player.playSound("mob.ravager.roar", { pitch: 0.6 });
      player.onScreenDisplay.setActionBar("§7Qualcosa si trascina fuori dal vicolo...");
    } catch {
      arrivaBoia(player, 20); // zona non ancora pronta: si riprova tra un secondo
    }
  }, ritardo);
}

// Il cadavere che brilla: particelle finché qualcuno nel prologo non ha preso il Braccio-spada.
system.runInterval(() => {
  for (const player of world.getPlayers()) {
    if (!nelPrologo(player) || player.getDynamicProperty(HA_BRACCIO) || !player.getDynamicProperty(BOIA_ARRIVATO)) continue;
    const { x, y, z } = CADAVERE_BRACCIO;
    try {
      player.dimension.spawnParticle("minecraft:endrod", { x: x - 1.2 + Math.random() * 2.4, y: y + 0.3 + Math.random() * 1.2, z: z - 0.8 + Math.random() * 1.6 });
    } catch {
      // chunk non caricato
    }
  }
}, 4);

function haBraccio(player) {
  const inv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!inv) return false;
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === BRACCIO) return true;
  return false;
}

export function prendiBraccio(player) {
  if (!haBraccio(player)) player.getComponent(EntityComponentTypes.Inventory)?.container?.addItem(new ItemStack(BRACCIO));
  if (player.getDynamicProperty(HA_BRACCIO)) return;
  player.setDynamicProperty(HA_BRACCIO, true);
  player.playSound("armor.equip_netherite", { pitch: 0.7 });
  player.onScreenDisplay.setTitle("§5OBIETTIVO", { subtitle: "§fuccidi tutti i demoni e scappa", fadeInDuration: 10, stayDuration: 80, fadeOutDuration: 20 });
  player.sendMessage("§5OBIETTIVO: §fuccidi tutti i demoni e scappa.");
}

// Usare il cadavere del Mutato ("Strappa il Braccio-spada") dà il Braccio-spada; la prima volta per ogni
// giocatore dal cadavere sparisce una delle due lame.
// L'evento del gioco "giocatore usa un'entità" qui non scatta (provato sul server 1.26.66): scatta invece
// l'azione coop:usato del cadavere (minecraft:interact), che però non dice chi l'ha usato: è il giocatore
// più vicino, che deve stare a meno di 5 blocchi per arrivarci.
world.afterEvents.dataDrivenEntityTrigger.subscribe(
  ({ entity }) => {
    if (!entity.isValid || entity.dimension.id !== DISCARICA) return;
    const [player] = entity.dimension.getPlayers({ location: entity.location, closest: 1, maxDistance: 5 });
    if (!player) return;
    if (!player.getDynamicProperty(HA_BRACCIO)) {
      const braccia = Number(entity.getProperty(BRACCIA) ?? 0);
      if (braccia > 0) entity.setProperty(BRACCIA, braccia - 1);
    }
    prendiBraccio(player);
  },
  { entityTypes: [CADAVERE], eventTypes: ["coop:usato"] },
);

// Rientrando nel gioco a metà prologo: se non ha ancora il Braccio-spada, il Boia torna (se non c'è già).
export function riprendiPrologo(player) {
  if (nelPrologo(player)) preparaCadavere(player, false);
  if (nelPrologo(player) && !player.getDynamicProperty(HA_BRACCIO)) arrivaBoia(player, 100);
}

// Regola 13: nella Discarica non si muore, un colpo lascia al massimo a 1 di vita.
world.beforeEvents.entityHurt.subscribe((evento) => {
  const ferito = evento.hurtEntity;
  if (!(ferito instanceof Player) || ferito.dimension.id !== DISCARICA) return;
  // In questo evento la vita del giocatore è già scalata del colpo (visto sul server 1.26.66): quella di prima
  // è vita + danno.
  const vita = (ferito.getComponent(EntityComponentTypes.Health)?.currentValue ?? 0) + evento.damage;
  const danno = dannoConsentito(vita, evento.damage);
  if (danno <= 0) evento.cancel = true;
  else evento.damage = danno;
});

world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
  if (deadEntity.typeId !== BOIA) return;
  for (const player of world.getPlayers()) if (nelPrologo(player)) player.onScreenDisplay.setActionBar("§7Il Boia è caduto. Segui il vicolo.");
});
