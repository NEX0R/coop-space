// Eclissi Viola: le tecniche delle armi (regola 19 di piano-prologo.md). Tasto Usa = la prima tecnica,
// accovacciato (Shift) = la seconda. Le regole (danni, ricariche, chi è un bersaglio) stanno in logica.js.
// Solo API stabili di @minecraft/server 2.11.0.
import { EntityDamageCause, system } from "@minecraft/server";
import { DANNO, categoriaRicarica, dannoEsecuzione, eBersaglio, tecnicaPer } from "./logica.js";

const orizzontale = (v) => {
  const l = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / l, z: v.z / l };
};
const vivo = (e) => e.isValid && (e.getComponent("minecraft:health")?.currentValue ?? 0) > 0;
function bersagliVicino(player, centro, raggio) {
  try {
    return player.dimension.getEntities({ location: centro, maxDistance: raggio }).filter((e) => e.id !== player.id && eBersaglio(e.typeId) && vivo(e));
  } catch {
    return [];
  }
}
function ferisci(player, e, danno) {
  try {
    e.applyDamage(danno, { cause: EntityDamageCause.entityAttack, damagingEntity: player });
  } catch {
    // il bersaglio è appena sparito
  }
}
function spingi(e, dir, forza, alto) {
  try {
    e.applyKnockback({ x: dir.x * forza, z: dir.z * forza }, alto);
  } catch {
    // alcuni mob non si spostano
  }
}
function effetto(player, particella, dove) {
  try {
    player.dimension.spawnParticle(particella, dove);
  } catch {
    // particella fuori dalla zona caricata
  }
}
function suono(player, id, dove = player.location) {
  try {
    player.dimension.playSound(id, dove, { volume: 0.8 });
  } catch {
    // suono non trovato
  }
}

// Affondo: scatto in avanti di circa 5 blocchi; per 6 tick chi si trova vicino al giocatore prende 7 di danno
// (una volta sola a testa).
function affondo(player) {
  const dir = orizzontale(player.getViewDirection());
  player.applyKnockback({ x: dir.x * 2.2, z: dir.z * 2.2 }, 0.12);
  suono(player, "item.trident.throw");
  const colpiti = new Set();
  let tick = 0;
  const giro = system.runInterval(() => {
    if (!player.isValid || ++tick > 6) return system.clearRun(giro);
    effetto(player, "minecraft:critical_hit_emitter", { ...player.location, y: player.location.y + 1 });
    for (const e of bersagliVicino(player, player.location, 1.8)) {
      if (colpiti.has(e.id)) continue;
      colpiti.add(e.id);
      ferisci(player, e, DANNO.affondo);
      spingi(e, dir, 0.6, 0.2);
    }
  }, 1);
}

// Turbine: 5 di danno e una spinta verso l'esterno a tutti nel raggio di 3,5 blocchi.
function turbine(player) {
  const c = player.location;
  suono(player, "item.trident.riptide_1");
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    effetto(player, "minecraft:critical_hit_emitter", { x: c.x + Math.cos(a) * 2.5, y: c.y + 1, z: c.z + Math.sin(a) * 2.5 });
  }
  for (const e of bersagliVicino(player, c, 3.5)) {
    ferisci(player, e, DANNO.turbine);
    spingi(e, orizzontale({ x: e.location.x - c.x, z: e.location.z - c.z }), 1.0, 0.3);
  }
}

// Schianto: un'onda corre a terra per 7 blocchi davanti (un blocco a tick); chi tocca prende 6 di danno e vola
// in alto e indietro.
function schianto(player) {
  const dir = orizzontale(player.getViewDirection());
  const da = player.location;
  suono(player, "random.explode");
  const colpiti = new Set();
  for (let passo = 1; passo <= 7; passo++) {
    system.runTimeout(() => {
      if (!player.isValid) return;
      const p = { x: da.x + dir.x * passo, y: da.y, z: da.z + dir.z * passo };
      effetto(player, "minecraft:large_explosion", { ...p, y: p.y + 0.3 });
      for (const e of bersagliVicino(player, p, 1.6)) {
        if (colpiti.has(e.id)) continue;
        colpiti.add(e.id);
        ferisci(player, e, DANNO.schianto);
        spingi(e, dir, 0.9, 0.7);
      }
    }, passo);
  }
}

// Esecuzione: mezzo secondo di carica (il giocatore rallenta), poi un colpo al primo nemico davanti entro 4 blocchi:
// 12 di danno, il triplo se ha meno di un terzo della vita.
function esecuzione(player) {
  try {
    player.addEffect("slowness", 10, { amplifier: 3, showParticles: false });
  } catch {
    // effetto non applicabile
  }
  suono(player, "random.anvil_land");
  system.runTimeout(() => {
    if (!player.isValid) return;
    const testa = player.getHeadLocation();
    let colpi = [];
    try {
      colpi = player.dimension.getEntitiesFromRay(testa, player.getViewDirection(), { maxDistance: 4 });
    } catch {
      // niente davanti
    }
    const e = colpi.map((h) => h.entity).find((x) => x.id !== player.id && eBersaglio(x.typeId) && vivo(x));
    if (!e) return;
    const vita = e.getComponent("minecraft:health");
    ferisci(player, e, dannoEsecuzione(vita?.currentValue ?? 0, vita?.effectiveMax ?? 0));
    effetto(player, "minecraft:large_explosion", { ...e.location, y: e.location.y + 1 });
  }, 10);
}

const AZIONI = { affondo, turbine, schianto, esecuzione };

// Componente "coop:tecnica" negli oggetti delle armi: si registra in system.beforeEvents.startup (main.js).
export function registraTecniche(evento) {
  evento.itemComponentRegistry.registerCustomComponent("coop:tecnica", {
    onUse: ({ source: player, itemStack }) => {
      if (!player || !itemStack) return;
      const tecnica = tecnicaPer(itemStack.typeId, player.isSneaking);
      if (!tecnica) return;
      const categoria = categoriaRicarica(itemStack.typeId);
      if (player.getItemCooldown(categoria) > 0) return;
      player.startItemCooldown(categoria, tecnica.ricarica);
      AZIONI[tecnica.nome](player);
    },
  });
}
