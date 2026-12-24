// Eclissi Viola: le mosse del Boia boss (regola 28). Oltre ai colpi normali (8 di danno):
// - CARICA: se il bersaglio è tra 5 e 16 blocchi, ruggisce per un attimo e poi si lancia in avanti per circa
//   8 blocchi; chi incontra prende 8 di danno e una spinta.
// - COLPO A TERRA: se il bersaglio è entro 4 blocchi, alza la mannaia e la sbatte a terra: 6 di danno a tutti
//   entro 4,5 blocchi, lanciati in alto.
// - FURIA: sotto metà vita ruggisce, diventa più veloce e fa le mosse più spesso.
// Le mosse si annunciano (suono e particelle) prima di colpire, così chi è bravo le schiva.
import { system, world } from "@minecraft/server";
import { arrabbiato, DANNO_BOIA } from "./logica.js";
import { ARENA } from "./discarica_dati.js";
import { BOSS, bossVivi } from "./portale.js";
import { avvisa } from "./barra.js";

const FURIA = "coop:ev_furia";
const prossima = new Map(); // id del boss → tick in cui può fare la prossima mossa
const vivo = (p) => p.isValid && (p.getComponent("minecraft:health")?.currentValue ?? 0) > 0;

// Il giocatore vivo più vicino al boss, entro 24 blocchi.
function bersaglio(boss) {
  const [p] = boss.dimension.getPlayers({ location: boss.location, closest: 1, maxDistance: 24 });
  return p && vivo(p) ? p : undefined;
}

function colpisci(boss, chi, danno, su, verso) {
  try {
    chi.applyDamage(danno, { cause: "entityAttack", damagingEntity: boss });
    chi.applyKnockback({ x: verso.x * 1.2, z: verso.z * 1.2 }, su);
  } catch {
    // giocatore sparito
  }
}

function carica(boss, p) {
  const dim = boss.dimension;
  const parti = { x: p.location.x - boss.location.x, z: p.location.z - boss.location.z };
  const l = Math.hypot(parti.x, parti.z) || 1;
  const dir = { x: parti.x / l, z: parti.z / l };
  dim.playSound("mob.ravager.roar", boss.location, { pitch: 0.7, volume: 2 });
  for (let k = 0; k < 6; k++) dim.spawnParticle("minecraft:large_explosion", { x: boss.location.x + dir.x * k, y: boss.location.y + 0.2, z: boss.location.z + dir.z * k });
  const colpiti = new Set();
  // Mezzo secondo di avviso, poi 8 passi da 1 blocco.
  for (let t = 0; t < 8; t++) {
    system.runTimeout(() => {
      if (!boss.isValid) return;
      const q = boss.location;
      const nuovo = { x: q.x + dir.x, y: q.y, z: q.z + dir.z };
      // Non esce dall'arena.
      if (Math.hypot(nuovo.x - ARENA.x - 0.5, nuovo.z - ARENA.z - 0.5) > ARENA.r - 1.5) return;
      try {
        boss.teleport(nuovo, { facingLocation: { x: nuovo.x + dir.x, y: nuovo.y + 1, z: nuovo.z + dir.z } });
      } catch {
        return;
      }
      for (const chi of dim.getPlayers({ location: nuovo, maxDistance: 1.8 })) {
        if (colpiti.has(chi.id) || !vivo(chi)) continue;
        colpiti.add(chi.id);
        colpisci(boss, chi, DANNO_BOIA, 0.4, dir);
      }
    }, 10 + t);
  }
}

function colpoATerra(boss) {
  const dim = boss.dimension;
  dim.playSound("mob.irongolem.throw", boss.location, { pitch: 0.5, volume: 2 });
  system.runTimeout(() => {
    if (!boss.isValid) return;
    const c = boss.location;
    dim.playSound("random.explode", c, { pitch: 0.6 });
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      dim.spawnParticle("minecraft:huge_explosion_emitter", { x: c.x + Math.cos(a) * 3, y: c.y, z: c.z + Math.sin(a) * 3 });
    }
    for (const chi of dim.getPlayers({ location: c, maxDistance: 4.5 })) {
      if (!vivo(chi)) continue;
      const l = Math.hypot(chi.location.x - c.x, chi.location.z - c.z) || 1;
      colpisci(boss, chi, 6, 0.9, { x: (chi.location.x - c.x) / l, z: (chi.location.z - c.z) / l });
    }
  }, 12);
}

system.runInterval(() => {
  for (const boss of bossVivi()) {
    if (!boss.isValid || boss.getDynamicProperty(BOSS) !== true) continue;
    const vita = boss.getComponent("minecraft:health");
    if (!vita) continue;
    const furia = boss.getDynamicProperty(FURIA) === true;
    if (!furia && arrabbiato(vita.currentValue, vita.effectiveMax)) {
      boss.setDynamicProperty(FURIA, true);
      boss.triggerEvent("coop:furia");
      boss.dimension.playSound("mob.enderdragon.growl", boss.location, { pitch: 0.6, volume: 3 });
      for (const p of boss.dimension.getPlayers({ location: boss.location, maxDistance: 40 })) avvisa(p, { rawtext: [{ text: "§4" }, { translate: "coop.ev.boia_furia" }] });
    }
    if (system.currentTick < (prossima.get(boss.id) ?? 0)) continue;
    const p = bersaglio(boss);
    if (!p) continue;
    const d = Math.hypot(p.location.x - boss.location.x, p.location.z - boss.location.z);
    const pausa = furia ? 50 : 80;
    if (d <= 4) {
      colpoATerra(boss);
      prossima.set(boss.id, system.currentTick + pausa);
    } else if (d >= 5 && d <= 16) {
      carica(boss, p);
      prossima.set(boss.id, system.currentTick + pausa + 20);
    }
  }
}, 10);

// Un boss nuovo comincia con un attimo di respiro.
world.afterEvents.entitySpawn.subscribe(({ entity }) => {
  if (entity.typeId === "coop:boia_scarti") prossima.set(entity.id, system.currentTick + 60);
});
