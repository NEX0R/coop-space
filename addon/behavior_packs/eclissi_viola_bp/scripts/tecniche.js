// Eclissi Viola: le tecniche delle armi (regola 19 di piano-prologo.md). Tasto Usa = la prima tecnica,
// accovacciato (Shift) = la seconda. Le regole (danni, ricariche, chi è un bersaglio) stanno in logica.js.
// Solo API stabili di @minecraft/server 2.11.0.
import { EntityDamageCause, system } from "@minecraft/server";
import { DANNO, categoriaRicarica, dannoEsecuzione, eBersaglio, ricaricaCon, tecnicaPer } from "./logica.js";
import { livello } from "./statistiche.js";

// Chi è stato colpito da una tecnica e quando (tick): l'esecuzione silenziosa (regola 27) vale solo per i
// colpi normali, non per le tecniche.
export const colpiDaTecnica = new Map();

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
  colpiDaTecnica.set(e.id, system.currentTick);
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

// Affondo: scatto in avanti di circa 5 blocchi (0,8 a tick per 6 tick, con piccoli teletrasporti: la spinta
// applyKnockback non sposta tutti i giocatori allo stesso modo). Si ferma contro un muro e sale i gradini di un
// blocco. Chi si trova vicino al giocatore durante lo scatto prende 7 di danno (una volta sola a testa).
const passabile = (dim, p) => {
  try {
    const b = dim.getBlock({ x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) });
    return !!b && (b.isAir || b.isLiquid);
  } catch {
    return false;
  }
};
function passoAvanti(player, dir, lungo) {
  const dim = player.dimension;
  const l = player.location;
  const dove = { x: l.x + dir.x * lungo, y: l.y, z: l.z + dir.z * lungo };
  const libero = (y) => passabile(dim, { x: dove.x, y, z: dove.z }) && passabile(dim, { x: dove.x, y: y + 1, z: dove.z });
  if (!libero(dove.y)) {
    if (!libero(dove.y + 1)) return false; // muro
    dove.y = Math.floor(dove.y) + 1; // gradino
  }
  player.teleport(dove, { keepVelocity: false });
  return true;
}
function affondo(player) {
  const dir = orizzontale(player.getViewDirection());
  suono(player, "item.trident.throw");
  const colpiti = new Set();
  let tick = 0;
  let fermo = false;
  const giro = system.runInterval(() => {
    if (!player.isValid || ++tick > 6) return system.clearRun(giro);
    if (!fermo) {
      try {
        fermo = !passoAvanti(player, dir, 0.8);
      } catch {
        fermo = true;
      }
    }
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
const pronto = new Map(); // "giocatore|categoria" -> tick in cui l'arma è di nuovo pronta

// Componente "coop:tecnica" negli oggetti delle armi: si registra in system.beforeEvents.startup (main.js).
export function registraTecniche(evento) {
  evento.itemComponentRegistry.registerCustomComponent("coop:tecnica", {
    onUse: ({ source: player, itemStack }) => {
      if (!player || !itemStack) return;
      const tecnica = tecnicaPer(itemStack.typeId, player.isSneaking);
      if (!tecnica) return;
      // La ricarica la conta il codice: "minecraft:cooldown" la fa partire da solo prima di onUse, quindi
      // getItemCooldown qui sarebbe sempre già in corso. La barra sull'oggetto si allinea con startItemCooldown.
      const categoria = categoriaRicarica(itemStack.typeId);
      const chiave = `${player.id}|${categoria}`;
      if (system.currentTick < (pronto.get(chiave) ?? 0)) return;
      // Regola 24: Concentrazione accorcia la ricarica (−6% a livello).
      const ricarica = ricaricaCon(tecnica.ricarica, livello(player, "concentrazione"));
      pronto.set(chiave, system.currentTick + ricarica);
      player.startItemCooldown(categoria, ricarica);
      AZIONI[tecnica.nome](player);
    },
  });
}
