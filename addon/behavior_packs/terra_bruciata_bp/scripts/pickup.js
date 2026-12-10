// Terra Bruciata, regole 25 e 31-36: il Pick-up malandato. Benzina (proprietà dell'entità), salute che non arriva mai a 0
// (resta un rottame da riparare), investire gli zombie, urti, pieno e riparazione nel garage, tanica in mano.
import { EntityComponentTypes, system, world } from "@minecraft/server";
import { POSTO_PICKUP } from "./bunker_dati.js";
import { aMondo, grado, stanzaDi } from "./bunker.js";
import { litri, paga } from "./pannello.js";
import { LITRI_TANICA } from "./gradi.js";
import { PICKUP, avanti, benzinaMax, consumo, costoRiparaPickup, dannoInvestimento, eUrto, nellaSagoma, passoGuida, pieno, puoAndare, saluteMax, siInveste } from "./pickup_dati.js";

const TIPO = "coop:pickup";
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

// Regole 33-35 (10/12): la guida la fa lo script, non la visuale. Ogni tick si legge il joystick (o i tasti) di
// chi guida: avanti accelera, indietro frena e va in retromarcia, destra/sinistra sterza. Il pick-up si muove
// con clearVelocity + applyImpulse (gravità e gradini restano quelli del gioco) e si gira con setRotation.
const stati = new Map(); // id -> { v, yaw, pos }
export function guidaUnTick(e, mv) {
  const vai = puoAndare(benzina(e), salute(e)?.currentValue ?? 0);
  const pos = e.location;
  let st = stati.get(e.id) ?? { v: 0, yaw: e.getRotation().y, pos };
  // Contro un muro: la velocità diventa quella vera (non si "accumula" contro l'ostacolo).
  const fatto = Math.hypot(pos.x - st.pos.x, pos.z - st.pos.z);
  if (Math.abs(st.v) > 0.1 && fatto < Math.abs(st.v) * 0.3) st.v = Math.sign(st.v) * fatto;
  st = { ...passoGuida(st.v, st.yaw, vai ? mv : { x: 0, y: 0 }, grado("pickup"), e.isInWater), pos };
  const vy = e.getVelocity().y;
  const f = avanti(st.yaw);
  e.setRotation({ x: 0, y: st.yaw });
  e.clearVelocity();
  e.applyImpulse({ x: f.x * st.v, y: vy, z: f.z * st.v });
  stati.set(e.id, st);
  return st;
}
export const velocita = (e) => stati.get(e.id)?.v ?? 0;
const colpiti = new Map(); // id del mob -> tick dell'ultimo colpo
function investi(e, st, autista) {
  const danno = dannoInvestimento(st.v);
  if (!danno) return;
  const c = e.location, f = avanti(st.yaw), verso = Math.sign(st.v);
  const sopra = new Set((e.getComponent(EntityComponentTypes.Rideable)?.getRiders() ?? []).map((r) => r.id));
  for (const m of e.dimension.getEntities({ location: c, maxDistance: 4.5 })) {
    if (m.id === e.id || sopra.has(m.id) || !siInveste(m.typeId) || !m.getComponent(EntityComponentTypes.Health)) continue;
    if (!nellaSagoma({ x: m.location.x - c.x, y: m.location.y - c.y, z: m.location.z - c.z }, st.yaw)) continue;
    if (system.currentTick - (colpiti.get(m.id) ?? -99) < 10) continue;
    colpiti.set(m.id, system.currentTick);
    m.applyDamage(danno, autista ? { damagingEntity: autista, cause: "entityAttack" } : { cause: "entityAttack" });
    try {
      m.applyKnockback({ x: f.x * verso * 1.4, z: f.z * verso * 1.4 }, 0.45);
    } catch {
      // alcuni mob non si spingono
    }
    ferisci(e, 1);
  }
}
system.runInterval(() => {
  for (const e of world.getDimension("overworld").getEntities({ type: TIPO })) {
    const autista = e.getComponent(EntityComponentTypes.Rideable)?.getRiders()?.[0];
    if (autista?.typeId !== "minecraft:player") {
      stati.delete(e.id);
      continue;
    }
    let mv = { x: 0, y: 0 };
    try {
      mv = autista.inputInfo.getMovementVector();
    } catch {
      // giocatore che sta uscendo
    }
    const st = guidaUnTick(e, mv);
    if (system.currentTick % 2 === 0) investi(e, st, autista);
  }
}, 1);

// Ogni mezzo secondo: benzina, urti, niente effetti, salute del grado. Ogni secondo: la riga per chi guida.
const ultimo = new Map(); // id -> { pos, vel }
let giro = 0;
system.runInterval(() => {
  giro++;
  const g = grado("pickup");
  for (const e of world.getDimension("overworld").getEntities({ type: TIPO })) {
    const prima = ultimo.get(e.id);
    const pos = e.location;
    const fatto = prima ? Math.hypot(pos.x - prima.pos.x, pos.z - prima.pos.z) : 0;
    const vel = fatto / 10;
    ultimo.set(e.id, { pos, vel });
    const autista = e.getComponent(EntityComponentTypes.Rideable)?.getRiders()?.[0];
    if (autista && fatto > 0.05 && fatto < 30) e.setDynamicProperty("coop:benzina", consumo(benzina(e), fatto));
    if (prima && eUrto(prima.vel, vel)) ferisci(e, PICKUP.dannoUrto);
    // Regola 31: il pick-up non ha mai effetti (niente particelle colorate) e non brucia.
    for (const ef of e.getEffects()) e.removeEffect(ef.typeId);
    e.extinguishFire(false);
    const h = salute(e);
    if (h && h.currentValue > saluteMax(g)) h.setCurrentValue(saluteMax(g));
    aggiornaMoto(e);
    if (autista?.typeId === "minecraft:player" && giro % 2 === 0) {
      const b = Math.round(benzina(e)), s = Math.round(h?.currentValue ?? 0), v = Math.round(Math.abs(velocita(e)) * 20);
      autista.onScreenDisplay.setActionBar(`§f${v} blocchi/s §7· ${b > 0 ? "§f" : "§c"}Benzina ${b}/${benzinaMax(g)} L §7· ${s > 1 ? "§f" : "§c"}Salute ${s}/${saluteMax(g)}${s <= 1 ? " §c(rotto: Pezzi di ricambio)" : b <= 0 ? " §c(a secco: una Tanica)" : ""}`);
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
  if (tanica && benzina(target) < benzinaMax(grado("pickup"))) {
    ev.cancel = true;
    system.run(() => {
      if (!paga(player, { tanica_benzina: 1 })) return;
      target.setDynamicProperty("coop:benzina", Math.min(benzinaMax(grado("pickup")), benzina(target) + LITRI_TANICA));
      player.dimension.playSound("bucket.empty_lava", target.location);
      player.onScreenDisplay.setActionBar(`§aBenzina: ${Math.round(benzina(target))} L`);
      aggiornaMoto(target);
    });
    return;
  }
  if (pezzi && h && h.currentValue < saluteMax(grado("pickup"))) {
    ev.cancel = true;
    system.run(() => {
      const costo = costoRiparaPickup(grado("garage"));
      if (!paga(player, { pezzi_ricambio: costo })) return;
      h.setCurrentValue(saluteMax(grado("pickup")));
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
    const n = pieno(benzina(target), litri(), benzinaMax(grado("pickup")));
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
