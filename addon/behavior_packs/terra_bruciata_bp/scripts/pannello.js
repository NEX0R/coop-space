// Terra Bruciata, regole 12, 14-21: il Pannello del bunker (menu della stanza, Migliora, fabbriche, officina)
// e i blocchi delle stanze: rastrelliera, serbatoio, estrattore. Le regole e i numeri sono in gradi.js.
import { EntityComponentTypes, GameMode, ItemStack, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { CASSA_ESTRATTORE, ESTRATTORE, SPIEGAZIONI, oggettoIn, stanza } from "./bunker_dati.js";
import { aLocale, aMondo, grado, origineSalvata, stanzaDi } from "./bunker.js";
import { scaricaNelSerbatoio } from "./barili.js";
import { azioniOfficina, imparaProgetti } from "./guerra.js";
import {
  GRADI, KIT, LITRI_TANICA, MAX_GRADO, NOMI, PEZZI_PER_ESTRATTORE, POTENZIA, RICETTE,
  capienza, costoGrado, esitoMigliora, esitoPotenzia, maxGrado, mancanti, produzione, officinaRiparaGratis, proiettiliAlGiorno, rastrelliera, ricettaAlGrado, riparaFabbrica, riparaQui, rottamiPerPezzo, tanicheVersabili, testoCosto,
} from "./gradi.js";

const COOP = (id) => `coop:${id}`;
const senzaCoop = (typeId) => typeId?.replace(/^coop:/, "");
const stelle = (n, max = MAX_GRADO) => "★".repeat(n) + "☆".repeat(Math.max(0, max - n));
const avvisa = (player, testo) => player.onScreenDisplay.setActionBar(testo);
const creativa = (player) => player.getGameMode() === GameMode.Creative;

// --- Inventario: conta, paga, dai.
const inventario = (player) => player.getComponent(EntityComponentTypes.Inventory)?.container;
export function contaTutto(player) {
  const inv = inventario(player), conta = {};
  if (!inv) return conta;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it?.typeId.startsWith("coop:")) conta[senzaCoop(it.typeId)] = (conta[senzaCoop(it.typeId)] ?? 0) + it.amount;
  }
  return conta;
}
// Toglie il costo se c'è tutto. Restituisce true se ha pagato (in creativa è gratis).
export function paga(player, costo) {
  if (creativa(player)) return true;
  const manca = mancanti(contaTutto(player), costo);
  if (Object.keys(manca).length) {
    avvisa(player, `§cTi mancano: ${testoCosto(manca)}`);
    return false;
  }
  const inv = inventario(player);
  for (const [id, n] of Object.entries(costo)) {
    let resto = n;
    for (let i = 0; i < inv.size && resto > 0; i++) {
      const it = inv.getItem(i);
      if (it?.typeId !== COOP(id)) continue;
      const via = Math.min(resto, it.amount);
      resto -= via;
      if (via === it.amount) inv.setItem(i, undefined);
      else {
        it.amount -= via;
        inv.setItem(i, it);
      }
    }
  }
  return true;
}
export function dai(player, id, quanti = 1) {
  const max = new ItemStack(COOP(id)).maxAmount;
  for (let resto = quanti; resto > 0; resto -= max) {
    const pila = new ItemStack(COOP(id), Math.min(resto, max));
    const avanzo = inventario(player)?.addItem(pila);
    if (avanzo) player.dimension.spawnItem(avanzo, player.location);
  }
}
const inMano = (player) => {
  const inv = inventario(player);
  return { inv, i: player.selectedSlotIndex, oggetto: inv?.getItem(player.selectedSlotIndex) };
};

// --- Il menu del pannello.
export async function apriPannello(player, s) {
  if (s.id === "officina") imparaProgetti(player); // regola 41: i progetti in tasca si imparano qui
  const g = grado(s.id), info = GRADI[s.id];
  const righe = [SPIEGAZIONI[s.id] ?? "", "", `Grado: ${stelle(g)}`];
  if (info) righe.push(`Adesso: ${info.effetti[g - 1]}`);
  if (info && g < MAX_GRADO) righe.push(`Grado ${g + 1}: ${info.effetti[g]}`, `Per migliorare: ${testoCosto(costoGrado(s.id, g + 1))}`);
  if (s.id === "garage") {
    const gp = grado("pickup");
    righe.push("", `Serbatoio: ${litri()} / ${capienza(grado("garage"))} litri`, "", `Pick-up: ${stelle(gp, maxGrado("pickup"))}`, `Adesso: ${GRADI.pickup.effetti[gp - 1]}`);
    if (gp < maxGrado("pickup")) righe.push(`Grado ${gp + 1}: ${GRADI.pickup.effetti[gp]}`, `Per migliorarlo: ${testoCosto(costoGrado("pickup", gp + 1))}`);
  }
  const azioni = [];
  if (s.id === "armeria") azioni.push(["Prendi il kit (o i proiettili del giorno)", () => prendiKit(player)]); // regola 90
  if (RICETTE[s.id]) azioni.push(["Crea", () => menuCrea(player, s.id)], ["Ripara l'oggetto in mano", () => ripara(player, s.id)], ["Potenzia l'oggetto in mano", () => potenzia(player, s.id)]);
  if (s.id === "officina") azioni.push([`Rottami in Pezzi di ricambio (${rottamiPerPezzo(grado("officina"))} = 1)`, () => trasforma(player)], [`Ripara l'attrezzo in mano (${officinaRiparaGratis(grado("officina")) ? "gratis" : "1 Rottame"})`, () => riparaAttrezzo(player)]);
  if (s.id === "officina") azioni.push(...azioniOfficina(player));
  if (info && g < MAX_GRADO) azioni.push(["§2Migliora", () => migliora(player, s.id)]);
  if (s.id === "garage" && grado("pickup") < maxGrado("pickup")) azioni.push(["§2Migliora il pick-up", () => migliora(player, "pickup")]);
  const form = new ActionFormData().title(`Pannello: ${s.nome}`).body(righe.join("\n"));
  for (const [testo] of azioni) form.button(testo);
  form.button("Chiudi");
  const r = await form.show(player).catch(() => undefined);
  if (r && !r.canceled && r.selection < azioni.length) azioni[r.selection][1]();
}

export function migliora(player, id) {
  const g = grado(id), costo = costoGrado(id, g + 1);
  const esito = esitoMigliora(g, creativa(player) ? costo : contaTutto(player), costo, maxGrado(id));
  if (!esito.ok) return avvisa(player, esito.perche === "massimo" ? "§eGià al grado massimo." : `§cTi mancano: ${testoCosto(esito.manca)}`);
  if (!paga(player, costo)) return;
  world.setDynamicProperty(`coop:tb_grado_${id}`, g + 1);
  world.sendMessage(`§a${player.name} ha migliorato: ${id === "estrattore" ? "Estrattore petrolifero" : NOMI_STANZE[id] ?? id} → grado ${g + 1}. ${GRADI[id].effetti[g]}`);
  player.dimension.playSound("random.levelup", player.location);
}
const NOMI_STANZE = { pickup: "Pick-up", accesso: "Camera", garage: "Garage", officina: "Officina", armeria: "Armeria", fabbrica_armi: "Fabbrica di armi", fabbrica_armature: "Fabbrica di armature", infermeria: "Infermeria", serra: "Serra", animali: "Animali" };

async function menuCrea(player, fabbrica) {
  const ricette = RICETTE[fabbrica].map((r) => ricettaAlGrado(r, grado(fabbrica)));
  const form = new ActionFormData().title("Crea").body("Scegli cosa creare. I materiali si tolgono dall'inventario.");
  for (const r of ricette) form.button(`${r.quanti > 1 ? `${r.quanti} ` : ""}${NOMI[r.id]}\n§8${testoCosto(r.costo)}`);
  const s = await form.show(player).catch(() => undefined);
  if (!s || s.canceled) return;
  const r = ricette[s.selection];
  if (!paga(player, r.costo)) return;
  dai(player, r.id, r.quanti);
  avvisa(player, `§aCreato: ${NOMI[r.id]}`);
  player.dimension.playSound("random.anvil_use", player.location);
}

function ripara(player, fabbrica) {
  const { inv, i, oggetto } = inMano(player);
  const id = senzaCoop(oggetto?.typeId);
  if (!oggetto || !riparaQui(fabbrica, id)) return avvisa(player, "§eTieni in mano un oggetto da riparare qui.");
  const d = oggetto.getComponent("minecraft:durability");
  if (!d || d.damage === 0) return avvisa(player, "§eÈ già come nuovo.");
  if (!paga(player, riparaFabbrica(grado(fabbrica)))) return;
  d.damage = 0;
  inv.setItem(i, oggetto);
  avvisa(player, `§aRiparato: ${NOMI[id]}`);
  player.dimension.playSound("random.anvil_use", player.location);
}

// Regola 45: dal livello n-1 al livello n, con la fabbrica almeno al grado n.
function potenzia(player, fabbrica) {
  const { inv, i, oggetto } = inMano(player);
  const id = senzaCoop(oggetto?.typeId), e = esitoPotenzia(id, fabbrica, grado(fabbrica));
  if (e.perche === "oggetto") return avvisa(player, "§eTieni in mano un'arma o un'armatura da potenziare qui.");
  if (e.perche === "massimo") return avvisa(player, `§e${NOMI[id]} è già al livello più alto (6).`);
  if (e.perche === "grado") return avvisa(player, `§ePer il livello ${e.p.livello} (${NOMI[e.p.in]}) serve la fabbrica al grado ${e.p.livello} (Migliora).`);
  if (!paga(player, e.p.costo)) return;
  inv.setItem(i, new ItemStack(COOP(e.p.in)));
  avvisa(player, `§aPotenziato: ${NOMI[e.p.in]} (livello ${e.p.livello})`);
  player.dimension.playSound("random.levelup", player.location);
}

function trasforma(player) {
  const n = rottamiPerPezzo(grado("officina"));
  const quanti = creativa(player) ? 1 : Math.floor((contaTutto(player).rottami ?? 0) / n);
  if (quanti < 1) return avvisa(player, `§cServono ${n} Rottami per un Pezzo di ricambio.`);
  if (!paga(player, { rottami: quanti * n })) return;
  dai(player, "pezzi_ricambio", quanti);
  avvisa(player, `§a${quanti} Pezzi di ricambio`);
}

function riparaAttrezzo(player) {
  const { inv, i, oggetto } = inMano(player);
  const d = oggetto?.getComponent("minecraft:durability");
  if (!d) return avvisa(player, "§eTieni in mano un attrezzo da riparare.");
  if (d.damage === 0) return avvisa(player, "§eÈ già come nuovo.");
  if (!paga(player, { rottami: 1 })) return;
  d.damage = 0;
  inv.setItem(i, oggetto);
  avvisa(player, "§aAttrezzo riparato.");
}

// --- Regola 15: la rastrelliera dell'Armeria. Il kit una volta a testa; al grado 2 proiettili ogni giorno.
export function prendiKit(player) {
  const esito = rastrelliera(player.getDynamicProperty("coop:tb_kit") === true, grado("armeria"), player.getDynamicProperty("coop:tb_proiettili_giorno"), world.getDay());
  if (esito === "kit") {
    for (const k of KIT) dai(player, k.id, k.quanti);
    player.setDynamicProperty("coop:tb_kit", true);
    player.setDynamicProperty("coop:tb_proiettili_giorno", world.getDay());
    avvisa(player, "§aHai preso il tuo kit: tubo, pistola, 12 proiettili e l'armatura di fortuna.");
  } else if (esito === "proiettili") {
    player.setDynamicProperty("coop:tb_proiettili_giorno", world.getDay());
    const n = proiettiliAlGiorno(grado("armeria"));
    dai(player, "proiettili", n);
    avvisa(player, `§a${n} Proiettili per oggi.`);
  } else avvisa(player, grado("armeria") >= 2 ? "§eI proiettili di oggi li hai già presi." : "§eIl tuo kit l'hai già preso.");
  return esito;
}

// --- Regola 21: il serbatoio del garage.
export const litri = () => world.getDynamicProperty("coop:tb_litri") ?? 0;
export function versa(player) {
  const { inv, i, oggetto } = inMano(player);
  if (oggetto?.typeId !== COOP("tanica_benzina") && scaricaNelSerbatoio(player)) return; // regola 40: i barili del pick-up
  if (oggetto?.typeId !== COOP("tanica_benzina")) return avvisa(player, `§7Serbatoio: ${litri()} / ${capienza(grado("garage"))} litri. Tocca con una Tanica di benzina in mano per versarla, o con il pick-up nel garage per scaricare i barili.`);
  const n = tanicheVersabili(litri(), oggetto.amount, grado("garage"));
  if (n < 1) return avvisa(player, "§eIl serbatoio è pieno.");
  if (n === oggetto.amount) inv.setItem(i, undefined);
  else {
    oggetto.amount -= n;
    inv.setItem(i, oggetto);
  }
  world.setDynamicProperty("coop:tb_litri", litri() + n * LITRI_TANICA);
  world.setDynamicProperty("coop:tb_taniche_versate", (world.getDynamicProperty("coop:tb_taniche_versate") ?? 0) + n);
  player.dimension.playSound("bucket.empty_lava", player.location);
  avvisa(player, `§aVersate ${n} taniche: ${litri()} / ${capienza(grado("garage"))} litri.`);
}

// --- Regola 19: l'estrattore petrolifero.
export const estrattoreRiparato = () => world.getDynamicProperty("coop:tb_estrattore") === true;
export function toccaEstrattore(player, block) {
  if (!estrattoreRiparato()) {
    if (!paga(player, { pezzi_ricambio: PEZZI_PER_ESTRATTORE })) return avvisa(player, `§cL'estrattore è rotto: servono ${PEZZI_PER_ESTRATTORE} Pezzi di ricambio (li fa l'Officina con i Rottami).`);
    world.setDynamicProperty("coop:tb_estrattore", true);
    world.setDynamicProperty("coop:tb_estrattore_giorno", world.getDay());
    block.setPermutation(block.permutation.withState("coop:riparato", true));
    player.dimension.playSound("random.anvil_use", block.location);
    world.sendMessage(`§a${player.name} ha riparato l'Estrattore petrolifero! Fa benzina nella cassa accanto.`);
    return;
  }
  const g = grado("estrattore");
  const form = new ActionFormData()
    .title("Estrattore petrolifero")
    .body(`Funziona. Grado: ${stelle(g)}\nAdesso: ${GRADI.estrattore.effetti[g - 1]}\nLe taniche vanno nella cassa accanto.${g < MAX_GRADO ? `\n\nGrado ${g + 1}: ${GRADI.estrattore.effetti[g]}\nPer migliorare: ${testoCosto(costoGrado("estrattore", g + 1))}` : ""}`);
  if (g < MAX_GRADO) form.button("§2Migliora");
  form.button("Chiudi");
  form.show(player).then((r) => {
    if (g < MAX_GRADO && r && !r.canceled && r.selection === 0) migliora(player, "estrattore");
  }).catch(() => {});
}
// Ogni 5 secondi: fumo se è rotto, taniche nella cassa se è riparato (anche giorni dopo, quando torni).
function lavoraEstrattore() {
  const o = origineSalvata();
  if (!o) return;
  const dim = world.getDimension("overworld");
  const pos = aMondo(o, ESTRATTORE);
  try {
    if (!dim.isChunkLoaded(pos)) return;
    if (!estrattoreRiparato()) return dim.spawnParticle("minecraft:large_smoke_particle", { x: pos.x + 0.5, y: pos.y + 6.5, z: pos.z + 0.5 }); // in cima alla torre
    const p = produzione(world.getDynamicProperty("coop:tb_estrattore_giorno") ?? world.getDay(), world.getDay(), grado("estrattore"));
    if (p.taniche < 1) return;
    const cassa = dim.getBlock(aMondo(o, CASSA_ESTRATTORE))?.getComponent("minecraft:inventory")?.container;
    if (!cassa) return;
    cassa.addItem(new ItemStack(COOP("tanica_benzina"), p.taniche));
    world.setDynamicProperty("coop:tb_estrattore_giorno", p.ultimoGiorno);
  } catch {
    // zona non caricata
  }
}
system.runInterval(lavoraEstrattore, 100);

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent("coop:pannello", {
    onPlayerInteract({ block, player }) {
      if (!player) return;
      const s = stanzaDi(block.location);
      if (!s || s.futura) return avvisa(player, "§7Questo pannello non è in una stanza del bunker.");
      system.run(() => apriPannello(player, s));
    },
  });
  blockComponentRegistry.registerCustomComponent("coop:rastrelliera", {
    onPlayerInteract({ player }) {
      if (player) system.run(() => prendiKit(player));
    },
  });
  // Regola 90: gli armadietti dell'Armeria aprono il menu della stanza (kit e Migliora).
  blockComponentRegistry.registerCustomComponent("coop:armadietto", {
    onPlayerInteract({ player }) {
      if (player) system.run(() => apriPannello(player, stanza("armeria")));
    },
  });
  blockComponentRegistry.registerCustomComponent("coop:serbatoio", {
    onPlayerInteract({ player }) {
      if (player) system.run(() => versa(player));
    },
  });
  blockComponentRegistry.registerCustomComponent("coop:estrattore", {
    onPlayerInteract({ block, player }) {
      if (player) system.run(() => toccaEstrattore(player, block));
    },
  });
});

// Regole 88-89: toccando un pezzo di Minecraft di un oggetto grande del bunker (banco 6x2 dell'Officina, banchi delle
// fabbriche, cisterna, torre dell'estrattore) si usa l'oggetto invece del blocco (niente menu dell'incudine o del
// telaio). I blocchi "coop:" hanno il loro componente. Con un barile in mano e accovacciati vale il barile (barili.js).
export function usaOggetto(player, ogg, o) {
  if (ogg.azione === "pannello") return apriPannello(player, stanza(ogg.stanza));
  if (ogg.azione === "serbatoio") return versa(player);
  if (ogg.azione === "estrattore") {
    const b = player.dimension.getBlock(aMondo(o, ESTRATTORE));
    if (b) toccaEstrattore(player, b);
  }
}
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  const { player, block } = ev;
  if (block.typeId.startsWith("coop:") || (player.isSneaking && ev.itemStack?.typeId === "coop:barile_in_mano")) return;
  const o = origineSalvata();
  if (!o || block.dimension.id !== "minecraft:overworld") return;
  const l = aLocale(o, block.location), ogg = oggettoIn(l.x, l.y, l.z);
  if (!ogg) return;
  ev.cancel = true;
  if (ev.isFirstEvent) system.run(() => usaOggetto(player, ogg, o));
});

// Regola 88: l'Infermeria si migliora dall'infermiere golem: toccandolo (o colpendolo, sul telefono) si apre il menu.
const GOLEM = "coop:golem_infermiere";
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  if (ev.target.typeId !== GOLEM) return;
  ev.cancel = true;
  const { player } = ev;
  system.run(() => apriPannello(player, stanza("infermeria")));
});
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
  if (hitEntity?.typeId === GOLEM && damagingEntity?.typeId === "minecraft:player") apriPannello(damagingEntity, stanza("infermeria"));
});
