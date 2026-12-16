// Granate del Deathmatch: Flashbang e Bomba a mano (Impostazioni → "Granate nel kit"; numeri in GRANATE, stati.js).
// Si lanciano: col tasto destro o sinistro tenendole in mano (telefono: tocco sullo schermo; controller: LT o RT), oppure
// subito con il tasto della loro casella (7 e 8; o Q ed E se in Impostazioni → Tastiera e mouse si assegnano lì): lo script
// lancia e rimette in mano l'arma. La rotella che passa sopra la casella non lancia (lancioRapido).
// La granata lanciata è un'entità (coop:dm_*_lanciata) che vola, cade e scoppia dopo la miccia.
import { world, system, ItemStack, EntityComponentTypes, EntityDamageCause, InputMode, EntitySwingSource } from "@minecraft/server";
import { puoFerire, puoSparare } from "./armi.js";
import { TIPO_BOT, accecaBot } from "./bot.js";
import { GRANATE, granataDi, dannoBomba, durataFlash, lancioRapido, spintaLancio } from "./stati.js";

const sicuro = (f, d) => {
  try {
    return f();
  } catch {
    return d;
  }
};
const inventario = (p) => sicuro(() => p.getComponent(EntityComponentTypes.Inventory).container);
const tocco = (p) => sicuro(() => p.inputInfo.lastInputModeUsed, InputMode.Touch) === InputMode.Touch;
const suono = (dim, id, dove, volume = 1, pitch = 1) => sicuro(() => dim.playSound(id, dove, { volume, pitch }));
const ENTITA = new Set(Object.values(GRANATE).map((g) => g.entita));

const LANCIATA = "coop_dm_lanciata"; // etichetta delle granate lanciate da un giocatore (quelle da pulire se restano)
const lanciate = new Map(); // id entità -> { e, tipo, chi, fine }
const prima = new Map(); // id giocatore -> casella scelta al tick prima
const arma = new Map(); // id giocatore -> ultima casella con in mano un'arma (dove si torna dopo il lancio)
const ultimoLancio = new Map();
const spiegato = new Set();

function togliUna(inv, casella) {
  const it = sicuro(() => inv.getItem(casella));
  if (!it) return;
  if (it.amount <= 1) return sicuro(() => inv.setItem(casella, undefined));
  const n = new ItemStack(it.typeId, it.amount - 1);
  n.lockMode = it.lockMode;
  n.keepOnDeath = it.keepOnDeath;
  sicuro(() => inv.setItem(casella, n));
}

/** lancia la granata che sta nella casella: vero se è partita */
function lancia(p, casella) {
  const ora = system.currentTick, inv = inventario(p), tipo = granataDi(sicuro(() => inv.getItem(casella))?.typeId);
  if (!tipo || ora - (ultimoLancio.get(p.id) ?? -99) < 10 || !puoSparare(p)) return false;
  const g = GRANATE[tipo], d = p.getViewDirection(), h = p.getHeadLocation();
  const e = sicuro(() => p.dimension.spawnEntity(g.entita, { x: h.x + d.x * 0.6, y: h.y + d.y * 0.6 - 0.2, z: h.z + d.z * 0.6 }));
  if (!e) return false;
  ultimoLancio.set(p.id, ora);
  sicuro(() => e.addTag(LANCIATA));
  togliUna(inv, casella);
  sicuro(() => e.applyImpulse(spintaLancio(d)));
  suono(p.dimension, "random.bow", h, 0.8, 0.6);
  lanciate.set(e.id, { e, tipo, chi: p, fine: ora + g.miccia });
  return true;
}
const tornaAllArma = (p) => arma.has(p.id) && sicuro(() => (p.selectedSlotIndex = arma.get(p.id)));

/** Bomba: danno che cala con la distanza; agli avversari (e a chi l'ha lanciata), mai ai compagni. chi può mancare (prove). */
export function scoppiaBomba(dim, dove, chi) {
  suono(dim, "random.explode", dove, 2, 1);
  sicuro(() => dim.spawnParticle("minecraft:huge_explosion_emitter", dove));
  const colpiti = [];
  for (const e of sicuro(() => dim.getEntities({ location: dove, maxDistance: GRANATE.bomba.raggio }), [])) {
    if (ENTITA.has(e.typeId) || e.typeId === "minecraft:item" || !e.getComponent(EntityComponentTypes.Health)) continue;
    const c = e.location, danno = dannoBomba(Math.hypot(c.x - dove.x, c.y + 0.5 - dove.y, c.z - dove.z));
    if (!(danno > 0)) continue;
    const stesso = chi && e.id === chi.id;
    if (chi && !stesso && !puoFerire(chi, e)) continue;
    // chi si ferisce da solo: senza "damagingEntity", altrimenti il Deathmatch lo scarta come fuoco amico
    const ok = sicuro(() => e.applyDamage(danno, chi && !stesso && chi.isValid ? { cause: EntityDamageCause.entityExplosion, damagingEntity: chi } : { cause: EntityDamageCause.blockExplosion }), false);
    if (ok) colpiti.push({ e, danno });
  }
  return colpiti;
}

/** Flashbang: schermo bianco a chi la vede (niente muri in mezzo), più a lungo se ci guarda e se è vicino */
function scoppiaFlash(dim, dove) {
  suono(dim, "firework.blast", dove, 3, 1.8);
  suono(dim, "random.explode", dove, 1, 2);
  sicuro(() => dim.spawnParticle("minecraft:large_explosion", dove));
  const area = { location: dove, maxDistance: GRANATE.flashbang.raggio };
  for (const p of [...sicuro(() => dim.getPlayers(area), []), ...sicuro(() => dim.getEntities({ ...area, type: TIPO_BOT }), [])]) {
    const o = p.getHeadLocation(), v = { x: dove.x - o.x, y: dove.y - o.y, z: dove.z - o.z }, d = Math.hypot(v.x, v.y, v.z) || 0.01;
    const dir = { x: v.x / d, y: v.y / d, z: v.z / d }, guardo = p.getViewDirection();
    const muro = d > 0.6 && sicuro(() => dim.getBlockFromRay(o, dir, { maxDistance: d - 0.3, includeLiquidBlocks: false, includePassableBlocks: false }));
    const secondi = durataFlash(d, guardo.x * dir.x + guardo.y * dir.y + guardo.z * dir.z, !muro);
    if (secondi > 0 && p.typeId === TIPO_BOT) accecaBot(p, secondi);
    else if (secondi > 0) sicuro(() => p.runCommand(`camera @s fade time 0.05 ${secondi} 1.2 color 255 255 255`));
  }
}

system.runInterval(() => {
  const ora = system.currentTick;
  for (const [id, l] of lanciate) {
    if (!sicuro(() => l.e.isValid, false)) {
      lanciate.delete(id);
      continue;
    }
    if (ora < l.fine) continue;
    const dim = l.e.dimension, dove = { ...l.e.location, y: l.e.location.y + 0.2 };
    sicuro(() => l.e.remove());
    lanciate.delete(id);
    if (l.tipo === "bomba") scoppiaBomba(dim, dove, sicuro(() => (l.chi.isValid ? l.chi : undefined)));
    else scoppiaFlash(dim, dove);
  }
  for (const p of world.getAllPlayers()) {
    const scelto = p.selectedSlotIndex, inv = inventario(p), id = sicuro(() => inv.getItem(scelto))?.typeId;
    const g = granataDi(id);
    if (!g && id?.startsWith("coop:dm_") && !id.startsWith("coop:dm_menu") && !id.endsWith("_tasto")) arma.set(p.id, scelto);
    // Tasto della casella (non la rotella): lancia subito e torna all'arma. Sul telefono no: lì le caselle le usano i pulsanti.
    if (g && !tocco(p) && lancioRapido(prima.get(p.id), scelto) && lancia(p, scelto)) {
      sicuro(() => (p.selectedSlotIndex = prima.get(p.id)));
      continue;
    }
    prima.set(p.id, scelto);
    if (!spiegato.has(p.id) && !tocco(p) && ora % 20 === 0 && Object.values(GRANATE).some((x) => sicuro(() => inv.getItem(x.casella))?.typeId === x.oggetto)) {
      spiegato.add(p.id);
      sicuro(() => p.sendMessage("§7Granate: §fFlashbang§7 tasto 7, §fBomba§7 tasto 8 (per usare §fQ§7 ed §fE§7 assegnali alle caselle 7 e 8 della barra in Impostazioni → Tastiera e mouse). Col controller: scegli la casella e premi RT."));
    }
  }
  // Granate rimaste da prima (script ricaricato): via.
  if (ora % 40 === 0)
    for (const tipo of ENTITA) for (const e of sicuro(() => world.getDimension("overworld").getEntities({ type: tipo, tags: [LANCIATA] }), [])) if (!lanciate.has(e.id)) sicuro(() => e.remove());
}, 1);

// In mano: destro (telefono: tocco; controller: LT) o sinistro (controller: RT) la lanciano.
world.afterEvents.itemUse.subscribe(({ source: p, itemStack }) => {
  if (p?.typeId !== "minecraft:player" || !granataDi(itemStack?.typeId)) return;
  if (lancia(p, p.selectedSlotIndex)) tornaAllArma(p);
});
world.afterEvents.playerSwingStart.subscribe(({ player: p, swingSource }) => {
  if (swingSource !== EntitySwingSource.Attack && swingSource !== EntitySwingSource.Mine) return;
  if (!granataDi(sicuro(() => inventario(p).getItem(p.selectedSlotIndex))?.typeId)) return;
  if (lancia(p, p.selectedSlotIndex)) tornaAllArma(p);
});
world.afterEvents.playerLeave.subscribe(({ playerId: id }) => {
  for (const m of [prima, arma, ultimoLancio]) m.delete(id);
  spiegato.delete(id);
});
