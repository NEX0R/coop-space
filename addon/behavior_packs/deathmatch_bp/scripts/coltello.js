// Il Coltello da combattimento di Jowa (Dino Genesis 1.0.20, scripts/pugnali.js): i movimenti (guardia e 3 colpi) li fanno
// le animazioni; qui c'è solo la forza del terzo colpo. Quando il secondo colpo va a segno si riceve Forza II per il tempo
// della combo: l'affondo fa così circa il doppio (un danno in più a parte andrebbe perso nel mezzo secondo d'invulnerabilità).
import { world, system } from "@minecraft/server";

const COLTELLO = "coop:dm_coltello";
const CATENA = 24; // tick entro cui va dato il colpo dopo (1,2 s, come nell'animazione)
const NON_BERSAGLI = new Set(["minecraft:item", "minecraft:xp_orb", "minecraft:arrow", "minecraft:armor_stand", "coop:dm_riga", "coop:dm_tabellone", "coop:dm_flashbang_lanciata", "coop:dm_bomba_lanciata"]);
const combo = new Map(); // id giocatore -> { n, quando, carico }
const sicuro = (f, d) => {
  try {
    return f();
  } catch {
    return d;
  }
};
function scarica(p, c) {
  if (!c?.carico) return;
  c.carico = false;
  sicuro(() => p.removeEffect("strength"));
}

world.afterEvents.entityHitEntity.subscribe(({ damagingEntity: p, hitEntity: e }) => {
  if (p?.typeId !== "minecraft:player") return;
  const ora = system.currentTick, c = combo.get(p.id) ?? { n: 0, quando: -99, carico: false };
  const inMano = sicuro(() => p.getComponent("minecraft:inventory").container.getItem(p.selectedSlotIndex))?.typeId;
  if (inMano !== COLTELLO || NON_BERSAGLI.has(e?.typeId)) {
    scarica(p, c);
    combo.delete(p.id);
    return;
  }
  if (ora === c.quando) return; // lo stesso colpo su più bersagli conta una volta sola
  const n = ora - c.quando > CATENA || c.n >= 3 ? 1 : c.n + 1;
  scarica(p, c);
  Object.assign(c, { n, quando: ora });
  combo.set(p.id, c);
  if (n === 2 && !sicuro(() => p.getEffect("strength"))) c.carico = sicuro(() => (p.addEffect("strength", CATENA, { amplifier: 1, showParticles: false }), true), false);
  if (n === 3)
    sicuro(() => {
      const o = p.getHeadLocation(), d = p.getViewDirection();
      p.dimension.spawnParticle("minecraft:critical_hit_emitter", { x: e.location.x - d.x * 0.3, y: Math.min(o.y, e.location.y + 1.2), z: e.location.z - d.z * 0.3 });
    });
});
world.afterEvents.playerLeave.subscribe(({ playerId }) => combo.delete(playerId));
