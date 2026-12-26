// Terra Bruciata, regole 39-40: i barili di petrolio. Toccando un barile lo si prende in mano (uno alla volta,
// bloccato nello slot, con Lentezza); toccando il pick-up lo si carica (massimo 6, si vedono nel cassone);
// accovacciati e toccando il terreno lo si posa. Con il pick-up nel garage, il serbatoio scarica i barili
// (100 litri l'uno). Si trovano nel deposito dell'insediamento e, dal grado 3, accanto all'estrattore.
import { BlockPermutation, EntityComponentTypes, GameMode, ItemLockMode, ItemStack, system, world } from "@minecraft/server";
import { CASSA_ESTRATTORE } from "./bunker_dati.js";
import { aMondo, grado, origineSalvata, stanzaDi } from "./bunker.js";
import { estrattoreRiparato, litri } from "./pannello.js";
import { capienza } from "./gradi.js";
import { MAX_BARILI, POSTI_BARILI_ESTRATTORE, TANICHE_PER_BARILE, bariliProdotti, caricaBarile, dovePosare, maxBarili, scaricaBarili } from "./barili_dati.js";
import { prova, uguale, zonaDiProva } from "./prove.js";

export const BLOCCO_BARILE = "coop:barile_petrolio";
const OGGETTO = "coop:barile_in_mano";
const avvisa = (player, testo) => player.onScreenDisplay.setActionBar(testo);
const inventario = (p) => p.getComponent(EntityComponentTypes.Inventory)?.container;
export const bariliSul = (e) => Number(e.getProperty("coop:barili") ?? 0);

// In quale slot ha il barile (-1 se non ce l'ha).
export function slotBarile(player) {
  const inv = inventario(player);
  for (let i = 0; i < (inv?.size ?? 0); i++) if (inv.getItem(i)?.typeId === OGGETTO) return i;
  return -1;
}
function togliBarile(player) {
  const i = slotBarile(player);
  if (i < 0) return false;
  inventario(player).setItem(i, undefined);
  player.removeEffect("slowness");
  return true;
}

// Toccare un barile: lo si prende in mano, nello slot scelto (quello che c'era va in un altro posto libero).
export function prendiBarile(player, block) {
  if (slotBarile(player) >= 0) return avvisa(player, "§ePorti già un barile: uno alla volta.");
  const inv = inventario(player);
  if (!inv) return;
  const s = player.selectedSlotIndex, prima = inv.getItem(s);
  if (prima) {
    let libero = -1;
    for (let i = 0; i < inv.size && libero < 0; i++) if (i !== s && !inv.getItem(i)) libero = i;
    if (libero < 0) return avvisa(player, "§cFai posto nell'inventario per prendere il barile.");
    inv.setItem(libero, prima);
  }
  const barile = new ItemStack(OGGETTO);
  barile.lockMode = ItemLockMode.slot; // non si mette in casse e non si butta
  barile.keepOnDeath = true;
  inv.setItem(s, barile);
  block.setPermutation(BlockPermutation.resolve("minecraft:air"));
  world.setDynamicProperty("coop:tb_barile_preso", true);
  player.dimension.playSound("armor.equip_iron", player.location);
  avvisa(player, "§6Barile in mano: toccane il pick-up per caricarlo, o accovacciati e tocca il terreno per posarlo.");
}

// Toccare il pick-up con il barile in mano: si carica nel cassone (massimo 6).
export function caricaSulPickup(player, pickup) {
  const conSuperstite = pickup.getProperty("coop:superstite") === true;
  const c = caricaBarile(bariliSul(pickup), conSuperstite);
  if (!c.ok) return avvisa(player, conSuperstite ? `§cCon il superstite nel cassone c'è posto per ${maxBarili(true)} barili.` : `§cIl cassone è pieno: ${MAX_BARILI} barili.`);
  if (!togliBarile(player)) return;
  pickup.setProperty("coop:barili", c.n);
  world.setDynamicProperty("coop:tb_barile_caricato", true);
  player.dimension.playSound("random.anvil_land", pickup.location, { volume: 0.4, pitch: 1.4 });
  avvisa(player, `§aBarile caricato: ${c.n}/${maxBarili(conSuperstite)} nel cassone.`);
}

// Il serbatoio, con il pick-up nel garage: scarica i barili del cassone. true se ne ha scaricato almeno uno.
export function scaricaNelSerbatoio(player) {
  const dim = player.dimension;
  for (const e of dim.getEntities({ type: "coop:pickup", location: player.location, maxDistance: 32 })) {
    const n = bariliSul(e);
    if (!n || stanzaDi(e.location)?.id !== "garage") continue;
    const cap = capienza(grado("garage"));
    const r = scaricaBarili(n, litri(), cap);
    if (!r.scaricati) {
      avvisa(player, `§eIl serbatoio è pieno (${litri()} / ${cap} litri): i barili restano nel cassone.`);
      return true;
    }
    e.setProperty("coop:barili", r.restano);
    world.setDynamicProperty("coop:tb_litri", r.litri);
    // Missione 1: un barile conta come 5 taniche versate.
    world.setDynamicProperty("coop:tb_taniche_versate", (world.getDynamicProperty("coop:tb_taniche_versate") ?? 0) + r.scaricati * TANICHE_PER_BARILE);
    dim.playSound("bucket.empty_lava", player.location);
    avvisa(player, `§aScaricati ${r.scaricati} barili: ${r.litri} / ${cap} litri${r.restano ? ` (${r.restano} restano nel cassone)` : ""}.`);
    return true;
  }
  return false;
}

// Accovacciati, toccando un blocco con il barile in mano: lo si posa lì.
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  const { player, block, blockFace } = ev;
  if (ev.itemStack?.typeId !== OGGETTO || !ev.isFirstEvent || !player.isSneaking) return; // senza accovacciarsi: pannelli e serbatoio
  ev.cancel = true;
  system.run(() => {
    const dove = player.dimension.getBlock(dovePosare(block.location, blockFace));
    if (!dove?.isAir) return avvisa(player, "§cQui non c'è posto per il barile.");
    if (!togliBarile(player)) return;
    dove.setPermutation(BlockPermutation.resolve(BLOCCO_BARILE));
    player.dimension.playSound("random.anvil_land", dove.location, { volume: 0.4, pitch: 1.2 });
  });
});

// Lentezza finché si tiene un barile.
system.runInterval(() => {
  for (const p of world.getPlayers()) {
    if (p.getGameMode() === GameMode.Creative || slotBarile(p) < 0) continue;
    p.addEffect("slowness", 30, { amplifier: 1, showParticles: false });
  }
}, 10);

// L'estrattore dal grado 3: 1 barile al giorno accanto alla sua cassa (al massimo 4 ad aspettare).
export function barileEstrattore() {
  const o = origineSalvata();
  if (!o || !estrattoreRiparato()) return 0;
  const dim = world.getDimension("overworld");
  if (!dim.isChunkLoaded(aMondo(o, CASSA_ESTRATTORE))) return 0;
  const p = bariliProdotti(world.getDynamicProperty("coop:tb_barili_giorno"), world.getDay(), grado("estrattore"));
  world.setDynamicProperty("coop:tb_barili_giorno", p.ultimoGiorno);
  let messi = 0;
  for (const posto of POSTI_BARILI_ESTRATTORE) {
    if (messi >= p.barili) break;
    const b = dim.getBlock(aMondo(o, posto));
    if (!b?.isAir) continue;
    b.setPermutation(BlockPermutation.resolve(BLOCCO_BARILE));
    messi++;
  }
  return messi;
}
system.runInterval(() => {
  try {
    barileEstrattore();
  } catch {
    // zona non caricata
  }
}, 100);

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent("coop:barile", {
    onPlayerInteract({ block, player }) {
      if (player) system.run(() => prendiBarile(player, block));
    },
  });
});

// Prova sul server: un pick-up nel garage di un bunker finto non serve; si provano carico e scarico con
// le funzioni vere su un pick-up di prova (il serbatoio vuole il garage: lo scarico si prova con le regole).
prova("barili", async () => {
  const dim = world.getDimension("overworld");
  await zonaDiProva("tb_prova_barili", { x: 420, y: 96, z: 0 }, { x: 430, y: 104, z: 10 });
  dim.runCommand("fill 420 99 0 430 103 10 air");
  dim.runCommand("fill 420 98 0 430 98 10 stone");
  const e = dim.spawnEntity("coop:pickup", { x: 425.5, y: 99, z: 5.5 });
  e.addTag("coop:tb_prova");
  try {
    uguale(bariliSul(e), 0, "pick-up nuovo senza barili");
    // La proprietà dell'entità cambia solo al tick dopo (scoperto sul server il 10/12): si aspetta un tick a barile.
    for (let i = 0; i < 7; i++) {
      e.setProperty("coop:barili", caricaBarile(bariliSul(e)).n);
      await new Promise((r) => system.runTimeout(r, 1));
    }
    uguale(bariliSul(e), MAX_BARILI, "massimo 6 barili nel cassone");
    // Il blocco: si posa, e rompendolo non cade niente (loot vuoto).
    const b = dim.getBlock({ x: 421, y: 99, z: 1 });
    b.setPermutation(BlockPermutation.resolve(BLOCCO_BARILE));
    uguale(b.typeId, BLOCCO_BARILE, "il blocco del barile esiste");
    dim.runCommand("setblock 421 99 1 air destroy");
    const caduti = dim.getEntities({ type: "minecraft:item", location: { x: 421.5, y: 99.5, z: 1.5 }, maxDistance: 3 });
    uguale(caduti.length, 0, "rompendo il barile non cade niente");
    // L'oggetto in mano si blocca nello slot e resta alla morte.
    const it = new ItemStack(OGGETTO);
    it.lockMode = ItemLockMode.slot;
    it.keepOnDeath = true;
    uguale([it.lockMode, it.keepOnDeath, it.maxAmount], [ItemLockMode.slot, true, 1], "barile in mano: bloccato, resta alla morte, uno solo");
    return `cassone ${bariliSul(e)}/${MAX_BARILI}, blocco senza bottino`;
  } finally {
    if (e.isValid) e.remove();
    dim.runCommand("fill 420 98 0 430 103 10 air");
    world.tickingAreaManager.removeTickingArea("tb_prova_barili");
  }
});
