// Terra Bruciata, regola 25: il Pick-up malandato. Benzina (proprietà dell'entità), salute che non arriva mai a 0
// (resta un rottame da riparare), investire gli zombie, urti, pieno e riparazione nel garage, tanica in mano.
import { EntityComponentTypes, system, world } from "@minecraft/server";
import { POSTO_PICKUP } from "./bunker_dati.js";
import { aMondo, grado, stanzaDi } from "./bunker.js";
import { litri, paga } from "./pannello.js";
import { LITRI_TANICA } from "./gradi.js";
import { PICKUP, consumo, costoRiparaPickup, eUrto, pieno, puoAndare } from "./pickup_dati.js";

const TIPO = "coop:pickup";
const ZOMBIE = ["coop:zombie_lento", "coop:zombie_corridore", "minecraft:zombie", "minecraft:husk", "minecraft:zombie_villager_v2"];
export const benzina = (e) => e.getDynamicProperty("coop:benzina") ?? PICKUP.benzinaIniziale;
const salute = (e) => e.getComponent(EntityComponentTypes.Health);

export function aggiornaMoto(e) {
  const vai = puoAndare(benzina(e), salute(e)?.currentValue ?? 0);
  if (e.getDynamicProperty("coop:va") === vai) return;
  e.setDynamicProperty("coop:va", vai);
  e.triggerEvent(vai ? "coop:in_moto" : "coop:fermo");
}
export function ferisci(e, n) {
  const h = salute(e);
  if (!h) return;
  h.setCurrentValue(Math.max(1, h.currentValue - n)); // mai sotto 1: resta un rottame, non sparisce
  if (h.currentValue <= 1) e.dimension.playSound("random.explode", e.location, { volume: 0.5, pitch: 1.6 });
  aggiornaMoto(e);
}

// Fa comparire il pick-up nel garage (una volta, con la benzina iniziale).
export function pickupNelGarage(dim, o) {
  const e = dim.spawnEntity(TIPO, aMondo(o, POSTO_PICKUP));
  e.setDynamicProperty("coop:benzina", PICKUP.benzinaIniziale);
  e.setRotation({ x: 0, y: 0 }); // il muso verso il portone (sud)
  return e;
}

// Ogni mezzo secondo: benzina, investire, urti. Ogni secondo: la riga per chi guida.
const ultimo = new Map(); // id -> { pos, vel }
let giro = 0;
system.runInterval(() => {
  giro++;
  for (const e of world.getDimension("overworld").getEntities({ type: TIPO })) {
    const prima = ultimo.get(e.id);
    const pos = e.location;
    const fatto = prima ? Math.hypot(pos.x - prima.pos.x, pos.z - prima.pos.z) : 0;
    const vel = fatto / 10;
    ultimo.set(e.id, { pos, vel });
    const autista = e.getComponent(EntityComponentTypes.Rideable)?.getRiders()?.[0];
    if (autista && fatto > 0.05 && fatto < 30) e.setDynamicProperty("coop:benzina", consumo(benzina(e), fatto));
    if (prima && eUrto(prima.vel, vel)) ferisci(e, PICKUP.dannoUrto);
    if (vel >= PICKUP.velocitaInveste) {
      const dir = { x: (pos.x - prima.pos.x) / fatto, z: (pos.z - prima.pos.z) / fatto };
      const davanti = { x: pos.x + dir.x * 2.9, y: pos.y + 0.5, z: pos.z + dir.z * 2.9 };
      for (const z of e.dimension.getEntities({ location: davanti, maxDistance: 2.1 })) {
        if (!ZOMBIE.includes(z.typeId)) continue;
        z.applyDamage(PICKUP.dannoInveste, autista ? { damagingEntity: autista, cause: "entityAttack" } : { cause: "entityAttack" });
        try {
          z.applyKnockback({ x: dir.x * 1.2, z: dir.z * 1.2 }, 0.4);
        } catch {
          // alcuni mob non si spingono
        }
        ferisci(e, 1);
      }
    }
    aggiornaMoto(e);
    if (autista?.typeId === "minecraft:player" && giro % 2 === 0) {
      const b = Math.round(benzina(e)), h = Math.round(salute(e)?.currentValue ?? 0);
      autista.onScreenDisplay.setActionBar(`${b > 0 ? "§f" : "§c"}Benzina ${b} L §7· ${h > 1 ? "§f" : "§c"}Salute ${h}/${PICKUP.saluteMax}${h <= 1 ? " §c(rotto: Pezzi di ricambio)" : b <= 0 ? " §c(a secco: una Tanica)" : ""}`);
    }
  }
}, 10);

// Toccare il pick-up: con una Tanica in mano la versa; con i Pezzi di ricambio lo ripara; nel garage fa il pieno.
// In quei casi non si sale (l'evento si annulla); accovacciati si apre il cassone.
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  const { player, target, itemStack } = ev;
  if (target.typeId !== TIPO || player.isSneaking) return;
  const tanica = itemStack?.typeId === "coop:tanica_benzina";
  const pezzi = itemStack?.typeId === "coop:pezzi_ricambio";
  const h = salute(target);
  if (tanica && benzina(target) < PICKUP.benzinaMax) {
    ev.cancel = true;
    system.run(() => {
      if (!paga(player, { tanica_benzina: 1 })) return;
      target.setDynamicProperty("coop:benzina", Math.min(PICKUP.benzinaMax, benzina(target) + LITRI_TANICA));
      player.dimension.playSound("bucket.empty_lava", target.location);
      player.onScreenDisplay.setActionBar(`§aBenzina: ${Math.round(benzina(target))} L`);
      aggiornaMoto(target);
    });
    return;
  }
  if (pezzi && h && h.currentValue < h.effectiveMax) {
    ev.cancel = true;
    system.run(() => {
      const costo = costoRiparaPickup(grado("garage"));
      if (!paga(player, { pezzi_ricambio: costo })) return;
      h.resetToMaxValue();
      player.dimension.playSound("random.anvil_use", target.location);
      player.onScreenDisplay.setActionBar(`§aPick-up riparato (${costo} Pezzi di ricambio).`);
      aggiornaMoto(target);
    });
    return;
  }
  if ((h?.currentValue ?? 0) <= 1) {
    ev.cancel = true;
    system.run(() => player.onScreenDisplay.setActionBar(`§cIl pick-up è rotto: toccalo con ${costoRiparaPickup(grado("garage"))} Pezzi di ricambio in mano.`));
    return;
  }
  system.run(() => {
    if (stanzaDi(target.location)?.id !== "garage") return;
    const n = pieno(benzina(target), litri());
    if (n <= 0) return;
    target.setDynamicProperty("coop:benzina", benzina(target) + n);
    world.setDynamicProperty("coop:tb_litri", litri() - n);
    player.onScreenDisplay.setActionBar(`§aPieno dal serbatoio: +${Math.round(n)} L (benzina ${Math.round(benzina(target))} L)`);
    aggiornaMoto(target);
  });
});

// Regola 30 (prove): /scriptevent coop:tb_pickup fa comparire un pick-up davanti a chi lo scrive.
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
  if (id !== "coop:tb_pickup" || sourceEntity?.typeId !== "minecraft:player") return;
  const v = sourceEntity.getViewDirection();
  const e = sourceEntity.dimension.spawnEntity(TIPO, { x: sourceEntity.location.x + v.x * 4, y: sourceEntity.location.y, z: sourceEntity.location.z + v.z * 4 });
  e.setDynamicProperty("coop:benzina", PICKUP.benzinaIniziale);
});
