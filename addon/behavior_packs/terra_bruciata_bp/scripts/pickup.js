// Terra Bruciata, regole 25 e 31-36: il Pick-up malandato. Benzina (proprietà dell'entità), salute che non arriva mai a 0
// (resta un rottame da riparare), investire gli zombie, urti, pieno e riparazione nel garage, tanica in mano.
import { EntityComponentTypes, system, world } from "@minecraft/server";
import { POSTO_PICKUP } from "./bunker_dati.js";
import { aMondo, grado, stanzaDi } from "./bunker.js";
import { litri, paga } from "./pannello.js";
import { LITRI_TANICA, garageRiparaDaSolo } from "./gradi.js";
import { prova, uguale, zonaDiProva } from "./prove.js";
import { caricaSulPickup } from "./barili.js";
import { dannoConParaurti, dannoUrto, perditaInvestendo } from "./guerra_dati.js";
import { GUIDA, PICKUP, avanti, benzinaMax, consumo, costoRiparaPickup, dannoInvestimento, dannoCaduta, CADUTA_MIN, eUrto, nellaSagoma, passoGuida, pieno, puoAndare, saluteMax, siInveste } from "./pickup_dati.js";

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
const stati = new Map(); // id -> { v, yaw, pos, vy, alto }
const cadute = new Map(); // id -> { blocchi, tick }: l'ultima caduta (per i passeggeri)
export const ultimaCaduta = (e) => cadute.get(e.id);
export function guidaUnTick(e, mv, autista) {
  const vai = puoAndare(benzina(e), salute(e)?.currentValue ?? 0);
  const pos = e.location;
  let st = stati.get(e.id) ?? { v: 0, yaw: e.getRotation().y, pos };
  // Prima si investe (con la velocità che aveva), poi si guarda se un ostacolo l'ha fermato.
  const colpi = investi(e, st, autista);
  // Contro un muro: la velocità diventa quella vera (non si "accumula" contro l'ostacolo).
  const fatto = Math.hypot(pos.x - st.pos.x, pos.z - st.pos.z);
  if (Math.abs(st.v) > 0.1 && fatto < Math.abs(st.v) * 0.3) st.v = Math.sign(st.v) * fatto;
  // La caduta la calcola lo script, come la gravità del gioco (−0,08 a tick, attrito dell'aria 0,98): con
  // clearVelocity a ogni tick quella del gioco non si accumulava e il pick-up restava sospeso sui burroni (10/12).
  // Mai velocità verso l'alto presa dal gioco ("uscendo dal bunker si è messa a volare"): sale solo con salita().
  let vy = e.isOnGround ? -GUIDA.gravita : Math.max(-3.92, ((st.vy ?? 0) - GUIDA.gravita) * 0.98);
  // Regola 73: la caduta si misura dal punto più alto in aria; toccando terra, danno solo da CADUTA_MIN blocchi.
  let alto = e.isOnGround || e.isInWater ? undefined : Math.max(st.alto ?? pos.y, pos.y);
  if (alto === undefined && st.alto !== undefined) {
    const blocchi = st.alto - pos.y;
    cadute.set(e.id, { blocchi, tick: system.currentTick });
    if (dannoCaduta(blocchi) > 0 && !e.isInWater) ferisci(e, dannoCaduta(blocchi));
  }
  st = { ...passoGuida(st.v, st.yaw, vai ? mv : { x: 0, y: 0 }, grado("pickup"), e.isInWater), pos, alto };
  const f = avanti(st.yaw);
  const sale = salita(e, f, st.v);
  // Regola 74: sul gradino sale piano (al massimo salitaTick a tick), come su una rampa: niente "salto".
  if (sale > 0) vy = Math.max(vy, Math.min(sale, GUIDA.salitaTick));
  if (e.isInWater) vy = Math.max(vy, -0.1); // in acqua scende piano
  st.vy = vy;
  e.setRotation({ x: 0, y: st.yaw });
  e.clearVelocity();
  e.applyImpulse({ x: f.x * st.v, y: vy, z: f.z * st.v });
  stati.set(e.id, st);
  return { ...st, colpi };
}
// Quanto deve salire per stare sul suolo subito davanti (o dietro, in retromarcia): raggi verso il basso davanti al
// muso; si sale solo fino a 1 blocco e 1/16 (lastre, gradini, terra), un muro più alto lo ferma.
function salita(e, f, v) {
  if (v === 0) return 0; // basta spingere: contro il gradino la velocità torna quasi a zero
  const l = e.location, verso = Math.sign(v), lato = { x: f.z, z: -f.x };
  let su = 0;
  // Guarda più avanti quando va svelto: la salita piano comincia prima del gradino (regola 74).
  for (const avantiDi of [1.6, 1.6 + Math.abs(v) * 2, 1.6 + Math.abs(v) * 4])
    for (const fianco of [-1.2, 0, 1.2]) {
      const da = { x: l.x + f.x * verso * avantiDi + lato.x * fianco, y: l.y + 1.1, z: l.z + f.z * verso * avantiDi + lato.z * fianco };
      let colpo;
      try {
        colpo = e.dimension.getBlockFromRay(da, { x: 0, y: -1, z: 0 }, { maxDistance: 1.15, includePassableBlocks: false, includeLiquidBlocks: false });
      } catch {
        continue; // fuori dai chunk caricati
      }
      if (!colpo) continue;
      // L'altezza del gradino si calcola dal blocco: sul server faceLocation.y della faccia di sopra vale 0 (10/12).
      const cima = colpo.block.location.y + altezzaBlocco(colpo.block) - l.y;
      if (cima > 0.001 && cima <= 1.0625) su = Math.max(su, cima);
    }
  return su > 0 ? su + 0.02 : 0;
}
// Lastre di sotto: mezzo blocco; tutto il resto (blocchi pieni, lastre di sopra o doppie): un blocco.
function altezzaBlocco(b) {
  if (!b.typeId.includes("slab")) return 1;
  try {
    return b.permutation.getState("minecraft:vertical_half") === "bottom" ? 0.5 : 1;
  } catch {
    return 1;
  }
}
export const velocita = (e) => stati.get(e.id)?.v ?? 0;
const colpiti = new Map(); // id del mob -> tick dell'ultimo colpo
function investi(e, st, autista) {
  const paraurti = e.getProperty("coop:paraurti") === true;
  const danno = dannoConParaurti(dannoInvestimento(st.v), paraurti); // regola 42: doppio con il paraurti
  if (!danno) return 0;
  let n = 0;
  const c = e.location, f = avanti(st.yaw), verso = Math.sign(st.v);
  const sopra = new Set((e.getComponent(EntityComponentTypes.Rideable)?.getRiders() ?? []).map((r) => r.id));
  for (const m of e.dimension.getEntities({ location: c, maxDistance: 4.5 })) {
    // Il bersaglio della prova (un supporto per armature con l'etichetta) conta come un mob: sul server di prova
    // gli animali senza giocatori vicini spariscono subito.
    if (m.id === e.id || sopra.has(m.id) || !(siInveste(m.typeId) || m.hasTag("coop:tb_bersaglio")) || !m.getComponent(EntityComponentTypes.Health)) continue;
    if (!nellaSagoma({ x: m.location.x - c.x, y: m.location.y - c.y, z: m.location.z - c.z }, st.yaw)) continue;
    if (system.currentTick - (colpiti.get(m.id) ?? -99) < 10) continue;
    colpiti.set(m.id, system.currentTick);
    m.applyDamage(danno, autista ? { damagingEntity: autista, cause: "entityAttack" } : { cause: "entityAttack" });
    try {
      m.applyKnockback({ x: f.x * verso * 1.4, z: f.z * verso * 1.4 }, 0.45);
    } catch {
      // alcuni mob non si spingono
    }
    if (perditaInvestendo(paraurti)) ferisci(e, perditaInvestendo(paraurti));
    // Missione 5: gli zombie investiti con il paraurti montato.
    if (paraurti && m.typeId.startsWith("coop:zombie")) world.setDynamicProperty("coop:tb_zombie_investiti", (world.getDynamicProperty("coop:tb_zombie_investiti") ?? 0) + 1);
    n++;
  }
  return n;
}
system.runInterval(() => {
  for (const e of world.getDimension("overworld").getEntities({ type: TIPO })) {
    const autista = e.getComponent(EntityComponentTypes.Rideable)?.getRiders()?.[0];
    if (autista?.typeId !== "minecraft:player") {
      if (!e.hasTag("coop:tb_prova")) stati.delete(e.id); // il pick-up della prova lo guida la prova
      continue;
    }
    let mv = { x: 0, y: 0 };
    try {
      mv = autista.inputInfo.getMovementVector();
    } catch {
      // giocatore che sta uscendo
    }
    guidaUnTick(e, mv, autista);
  }
}, 1);

// Regola 73: chi è sul pick-up non si fa male per le cadute piccole (il gioco gli dà il danno da caduta lo stesso).
world.afterEvents.entityHurt.subscribe(({ hurtEntity: p, damage, damageSource }) => {
  if (p.typeId !== "minecraft:player" || damageSource.cause !== "fall") return;
  const pk = p.getComponent(EntityComponentTypes.Riding)?.entityRidingOn;
  if (pk?.typeId !== TIPO) return;
  const c = cadute.get(pk.id);
  if (c && system.currentTick - c.tick < 20 && c.blocchi >= CADUTA_MIN) return;
  const h = p.getComponent(EntityComponentTypes.Health);
  if (h && h.currentValue > 0) h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + damage));
});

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
    // Garage dal grado 4: il pick-up nella sala si ripara da solo, +5 ogni 10 secondi (regola 38).
    if (giro % 20 === 0 && garageRiparaDaSolo(grado("garage")) && stanzaDi(pos)?.id === "garage") {
      const h = salute(e);
      if (h && h.currentValue < saluteMax(g)) h.setCurrentValue(Math.min(saluteMax(g), h.currentValue + 5));
    }
    const autista = e.getComponent(EntityComponentTypes.Rideable)?.getRiders()?.[0];
    if (autista && fatto > 0.05 && fatto < 30) e.setDynamicProperty("coop:benzina", consumo(benzina(e), fatto));
    if (prima && eUrto(prima.vel, vel)) ferisci(e, dannoUrto(PICKUP.dannoUrto, e.getProperty("coop:paraurti") === true));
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
  if (target.typeId !== TIPO) return;
  // Regola 39: con il barile in mano lo si carica nel cassone (anche accovacciati).
  if (itemStack?.typeId === "coop:barile_in_mano") {
    ev.cancel = true;
    system.run(() => caricaSulPickup(player, target));
    return;
  }
  if (player.isSneaking) return;
  const tanica = itemStack?.typeId === "coop:tanica_benzina";
  const pezzi = itemStack?.typeId === "coop:pezzi_ricambio";
  const h = salute(target);
  if (tanica && benzina(target) < benzinaMax(grado("pickup"))) {
    ev.cancel = true;
    system.run(() => {
      if (!paga(player, { tanica_benzina: 1 })) return;
      target.setDynamicProperty("coop:benzina", Math.min(benzinaMax(grado("pickup")), benzina(target) + LITRI_TANICA));
      // Missione 1 (regola 47): anche le taniche versate nel pick-up contano.
      world.setDynamicProperty("coop:tb_taniche_versate", (world.getDynamicProperty("coop:tb_taniche_versate") ?? 0) + 1);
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

// Prova sul server (senza giocatori, il joystick è finto): accelera dritto, sterza a sinistra, perde gli effetti,
// investe un bersaglio davanti (e perde 1 di salute a colpo).
prova("pickup_guidato", async () => {
  const dim = world.getDimension("overworld");
  const tick = (n = 1) => new Promise((r) => system.runTimeout(r, n));
  await zonaDiProva("tb_prova_pickup", { x: 288, y: 96, z: 0 }, { x: 319, y: 110, z: 47 });
  dim.runCommand("fill 288 99 0 319 108 47 air");
  dim.runCommand("fill 288 98 0 319 98 47 stone");
  const e = dim.spawnEntity(TIPO, { x: 300.5, y: 99, z: 0.5 });
  e.addTag("coop:tb_prova");
  e.setDynamicProperty("coop:benzina", 100);
  e.setRotation({ x: 0, y: 0 });
  try {
    await tick(10);
    const via = e.location;
    let st;
    for (let i = 0; i < 60; i++) {
      st = guidaUnTick(e, { x: 0, y: 1 });
      await tick();
    }
    const dritto = e.location;
    if (dritto.z - via.z < 6 || Math.abs(dritto.x - via.x) > 1) throw new Error(`dritto: fatto ${(dritto.z - via.z).toFixed(1)} blocchi in z e ${(dritto.x - via.x).toFixed(1)} in x`);
    uguale(st.v > 0.25, true, "dopo 3 secondi va svelto");
    for (let i = 0; i < 20; i++) {
      st = guidaUnTick(e, { x: 1, y: 1 });
      await tick();
    }
    uguale([st.yaw < -20, e.location.x > dritto.x + 1], [true, true], "joystick a sinistra: gira a sinistra (verso +x)");
    e.addEffect("speed", 200, { amplifier: 1 });
    await tick(12);
    uguale(e.getEffects().length, 0, "nessun effetto sul pick-up");
    // Di nuovo dalla partenza, dritto per 3 secondi, poi un bersaglio 6 blocchi davanti.
    stati.delete(e.id);
    e.teleport({ x: 300.5, y: 99, z: 0.5 }, { rotation: { x: 0, y: 0 } });
    await tick(5);
    for (let i = 0; i < 60; i++) {
      st = guidaUnTick(e, { x: 0, y: 1 });
      await tick();
    }
    const l = e.location;
    const bersaglio = dim.spawnEntity("minecraft:armor_stand", { x: l.x, y: l.y, z: l.z + 6 });
    bersaglio.addTag("coop:tb_bersaglio");
    const prima = salute(e).currentValue;
    let colpi = 0;
    for (let i = 0; i < 20; i++) {
      st = guidaUnTick(e, { x: 0, y: 1 });
      colpi += st.colpi;
      await tick();
    }
    if (bersaglio.isValid) bersaglio.remove();
    uguale([colpi >= 1, salute(e).currentValue === prima - colpi], [true, true], `il bersaglio davanti viene investito, il pick-up perde 1 a colpo perde salute (colpi ${colpi}, salute ${prima} → ${salute(e).currentValue}, v ${st.v}, pick-up a z ${e.location.z.toFixed(1)}, bersaglio a z ${l.z.toFixed(1)} + 6)`);
    // Guidato nel vuoto, 6 blocchi sopra il suolo: deve cadere (10/12, "salgo un blocco e sopra il burrone ci fluttuo").
    stati.delete(e.id);
    e.teleport({ x: 300.5, y: 105, z: 0.5 }, { rotation: { x: 0, y: 0 } });
    let caduto = -1;
    for (let i = 0; i < 40; i++) {
      guidaUnTick(e, { x: 0, y: 1 });
      await tick();
      if (caduto < 0 && e.location.y < 99.5) caduto = i + 1;
    }
    uguale(caduto > 0 && caduto <= 30, true, `guidato nel vuoto cade (a terra dopo ${caduto} tick, y ${e.location.y.toFixed(2)})`);
    const dopoCaduta = salute(e).currentValue;
    // Regola 73: 6 blocchi non fanno male; 12 sì.
    uguale(Math.round(ultimaCaduta(e)?.blocchi ?? 0) >= 5 && dopoCaduta === salute(e).currentValue, true, `caduta di 6 senza danni (${ultimaCaduta(e)?.blocchi?.toFixed(1)} blocchi)`);
    stati.delete(e.id);
    e.teleport({ x: 300.5, y: 111, z: 0.5 }, { rotation: { x: 0, y: 0 } });
    for (let i = 0; i < 50; i++) {
      guidaUnTick(e, { x: 0, y: 0 });
      await tick();
    }
    const male = dopoCaduta - salute(e).currentValue;
    uguale(male > 0, true, `caduta di 12: il pick-up si fa male (${ultimaCaduta(e)?.blocchi?.toFixed(1)} blocchi, -${male})`);
    // Regola 74: un gradino di 1 blocco a z 16: ci sale sopra piano, senza salto, e va avanti.
    stati.delete(e.id);
    salute(e).setCurrentValue(60);
    dim.runCommand("fill 288 99 16 319 99 47 stone");
    e.teleport({ x: 300.5, y: 99, z: 0.5 }, { rotation: { x: 0, y: 0 } });
    await tick(5);
    let maxSu = 0, yPrima = e.location.y;
    for (let i = 0; i < 70; i++) {
      guidaUnTick(e, { x: 0, y: 1 });
      await tick();
      maxSu = Math.max(maxSu, e.location.y - yPrima);
      yPrima = e.location.y;
    }
    uguale([e.location.y > 99.9, e.location.z > 20, maxSu <= GUIDA.salitaTick + 0.1], [true, true, true], `sul gradino: y ${e.location.y.toFixed(2)}, z ${e.location.z.toFixed(1)}, salita massima a tick ${maxSu.toFixed(2)}`);
    return `dritto ${(dritto.z - via.z).toFixed(1)} blocchi in 3 s, sterza, niente effetti, investe (colpi: ${colpi}), nel vuoto cade in ${caduto} tick, caduta da 12: -${male}, gradino salito (max ${maxSu.toFixed(2)} a tick)`;
  } finally {
    if (e.isValid) e.remove();
    dim.runCommand("fill 288 98 0 319 108 47 air");
    world.tickingAreaManager.removeTickingArea("tb_prova_pickup");
  }
});
