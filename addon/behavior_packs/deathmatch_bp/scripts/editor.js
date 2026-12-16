// La Bacchetta della mappa: in Creativa trasforma una zona costruita da voi in una mappa del Deathmatch.
// Toccando un blocco (o usandola in aria, dove sei) segna quello che hai scelto nel menu: angoli dell'area di gioco,
// punti di rinascita Blu / Rossi / Tutti contro tutti, punto di attesa. Accovacciati e usala in aria per il menu.
// La mappa in lavorazione resta salvata sul giocatore anche se esci dal mondo.
import { world, system, GameMode, ItemStack, EntityComponentTypes } from "@minecraft/server";
import { ActionFormData, MessageFormData, ModalFormData, FormCancelationReason } from "@minecraft/server-ui";
import { areaDaAngoli, cambiaPunto, controllaMappa, mappaVuota, misure, normalizzaMappa, nuovoId, problemaArea, puntiSpigoli } from "./mappe.js";
import { eliminaMappa, idMappeVostre, leggiMappa, muri, salvaMappa } from "./arena.js";

export const BACCHETTA = "coop:dm_bacchetta_mappa";
const CHIAVE_BOZZA = "coop:dm_bozza";
const MODI = Object.freeze({
  area: { nome: "Area di gioco da X a Y", colore: "§a" },
  blu: { nome: "Rinascita Blu", colore: "§9" },
  rossi: { nome: "Rinascita Rossi", colore: "§c" },
  tutti: { nome: "Rinascita Tutti contro tutti", colore: "§f" },
  attesa: { nome: "Punto di attesa", colore: "§6" },
});
const PARTICELLE = { blu: "minecraft:blue_flame_particle", rossi: "minecraft:redstone_ore_dust_particle", tutti: "minecraft:endrod", attesa: "minecraft:basic_flame_particle", area: "minecraft:villager_happy" };

const stati = new Map(); // id giocatore -> { bozza, modo, angolo, ultimoTocco, evidenzia }
const avviso = (player, testo) => player.sendMessage(testo);
const inCreativa = (player) => player.getGameMode() === GameMode.Creative;
const piedi = (player) => ({ x: Math.floor(player.location.x), y: Math.floor(player.location.y + 0.01), z: Math.floor(player.location.z) });

export function stato(player) {
  let s = stati.get(player.id);
  if (!s) {
    let bozza;
    try {
      const raw = player.getDynamicProperty(CHIAVE_BOZZA);
      bozza = typeof raw === "string" ? normalizzaMappa(JSON.parse(raw)) : undefined;
    } catch {
      bozza = undefined;
    }
    s = { bozza: bozza ?? mappaVuota(), modo: undefined, angolo: undefined, ultimoTocco: -99, evidenzia: undefined };
    stati.set(player.id, s);
  }
  return s;
}
function ricorda(player, s) {
  try {
    player.setDynamicProperty(CHIAVE_BOZZA, JSON.stringify(s.bozza));
  } catch {
    // troppo grande o giocatore uscito: resta in memoria
  }
}

export function daiBacchetta(player) {
  const inv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!inv) return;
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === BACCHETTA) return;
  const it = new ItemStack(BACCHETTA, 1);
  if (inv.getItem(8)) inv.addItem(it);
  else inv.setItem(8, it);
}

export function togliBacchetta(player) {
  const inv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!inv) return;
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === BACCHETTA) inv.setItem(i, undefined);
}

// Un modulo che si apre dopo il tocco: se il giocatore ha ancora qualcosa aperto, si riprova un po' dopo.
async function mostra(player, modulo) {
  for (let i = 0; i < 10; i++) {
    const r = await modulo.show(player);
    if (r.cancelationReason !== FormCancelationReason.UserBusy) return r;
    await new Promise((ok) => system.runTimeout(ok, 10));
  }
  return { canceled: true };
}

// ---------- Segnare con la bacchetta ----------

export function segna(player, pos, daBlocco) {
  const s = stato(player);
  const b = s.bozza;
  if (s.modo === "area") {
    if (!s.angolo) {
      s.angolo = pos;
      return avviso(player, `§aPrimo angolo segnato (${pos.x} ${pos.y} ${pos.z}). Ora tocca l'angolo opposto, anche in alto: lì andrà il soffitto.`);
    }
    const area = areaDaAngoli(s.angolo, pos);
    s.angolo = undefined;
    const problema = problemaArea(area);
    if (problema) return avviso(player, `§cArea non segnata: ${problema}. Tocca di nuovo il primo angolo.`);
    b.area = area;
    ricorda(player, s);
    const m = misure(area);
    avviso(player, `§aArea di gioco segnata: ${m.x}×${m.z}, alta ${m.y}. I muri invisibili arrivano quando salvi.`);
    return scegliModo(player, "blu"); // l'area è fatta: si passa da soli ai punti di rinascita Blu
  }
  if (s.modo === "attesa") {
    const stesso = b.attesa && b.attesa.x === pos.x && b.attesa.y === pos.y && b.attesa.z === pos.z;
    b.attesa = stesso ? null : pos;
    ricorda(player, s);
    return avviso(player, stesso ? "§6Punto di attesa tolto: si aspetterà nella hub." : `§6Punto di attesa segnato (${pos.x} ${pos.y} ${pos.z}).`);
  }
  if (s.modo in b.rinascita) {
    const { lista, aggiunto } = cambiaPunto(b.rinascita[s.modo], pos);
    b.rinascita[s.modo] = lista;
    ricorda(player, s);
    const m = MODI[s.modo];
    return avviso(player, `${m.colore}${m.nome}: punto ${aggiunto ? "aggiunto" : "tolto"} (${lista.length} in tutto).${daBlocco ? "" : " Segnato dove sei."}`);
  }
  menu(player);
}

world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  if (ev.itemStack?.typeId !== BACCHETTA) return;
  ev.cancel = true;
  if (!ev.isFirstEvent) return;
  const { player, block } = ev;
  system.run(() => {
    if (!inCreativa(player)) return avviso(player, "§eLa Bacchetta della mappa funziona solo in Creativa: nel menu del Deathmatch scegli \"Costruisci mappe\".");
    const s = stato(player);
    s.ultimoTocco = system.currentTick;
    if (player.isSneaking || !s.modo) return menu(player);
    // L'angolo dell'area è il blocco toccato; un punto di rinascita è la casella sopra.
    const pos = s.modo === "area" ? { x: block.x, y: block.y, z: block.z } : { x: block.x, y: block.y + 1, z: block.z };
    segna(player, pos, true);
  });
});

world.afterEvents.itemUse.subscribe(({ source: player, itemStack }) => {
  if (itemStack?.typeId !== BACCHETTA || player?.typeId !== "minecraft:player") return;
  const s = stato(player);
  if (system.currentTick - s.ultimoTocco < 3) return; // era un tocco su un blocco, già contato
  if (!inCreativa(player)) return avviso(player, "§eLa Bacchetta della mappa funziona solo in Creativa: nel menu del Deathmatch scegli \"Costruisci mappe\".");
  if (player.isSneaking || !s.modo) return menu(player);
  // In aria: il punto è dove sei (per l'area anche in volo, per segnare il soffitto).
  segna(player, piedi(player), false);
});

// ---------- Il menu ----------

function descrizione(b) {
  const m = b.area ? misure(b.area) : undefined;
  return [
    `§lMappa:§r ${b.nome || "§7senza nome"}${b.id ? "" : " §7(non salvata)"}`,
    `Area: ${m ? `${m.x}×${m.z}, alta ${m.y}` : "§7non ancora"}§r`,
    `Rinascita: §9Blu ${b.rinascita.blu.length}§r, §cRossi ${b.rinascita.rossi.length}§r, Tutti ${b.rinascita.tutti.length}`,
    `Punto di attesa: ${b.attesa ? "sì" : "§7no (si aspetta nella hub)"}§r`,
    `Muri invisibili: ${b.muri ? "messi" : "§7no"}§r`,
    "",
    "§7Scegli cosa segnare, poi tocca i blocchi con la bacchetta. Accovacciati e usala in aria per tornare qui.",
  ].join("\n");
}

export async function menu(player) {
  const s = stato(player);
  const b = s.bozza;
  const voci = [
    ...Object.entries(MODI).map(([id, m]) => ({ testo: `${s.modo === id ? "§l> " : ""}${m.colore}${m.nome}`, fai: () => scegliModo(player, id) })),
    { testo: "Nome della mappa", fai: () => nome(player) },
    { testo: "Controlla", fai: () => controlla(player, true) },
    { testo: "§2Salva (con muri invisibili)", fai: () => salva(player) },
    { testo: "Apri una mappa salvata", fai: () => apri(player) },
    { testo: "Nuova mappa", fai: () => nuova(player) },
    ...(b.id && b.muri ? [{ testo: "Togli muri invisibili", fai: () => togliMuri(player) }] : []),
    ...(b.id ? [{ testo: "§cElimina mappa", fai: () => elimina(player) }] : []),
  ];
  const f = new ActionFormData().title("Bacchetta della mappa").body(descrizione(b));
  for (const v of voci) f.button(v.testo);
  const r = await mostra(player, f);
  if (r.canceled || r.selection === undefined) return;
  await voci[r.selection].fai();
}

export function scegliModo(player, id) {
  const s = stato(player);
  s.modo = id;
  s.angolo = undefined;
  const testi = {
    area: "Tocca un angolo dell'area (in basso), poi l'angolo opposto (in alto: lì va il soffitto). In aria segna dove sei. Poi si passa da soli alla Rinascita Blu.",
    blu: "Tocca il pavimento dove vuoi far rinascere i Blu. Tocca di nuovo un punto per toglierlo.",
    rossi: "Tocca il pavimento dove vuoi far rinascere i Rossi. Tocca di nuovo un punto per toglierlo.",
    tutti: "Tocca il pavimento dei punti di rinascita del Tutti contro tutti (meglio sparsi, almeno 4).",
    attesa: "Tocca il pavimento dove si aspetta prima che la partita parta (facoltativo).",
  };
  avviso(player, `${MODI[id].colore}Modo: ${MODI[id].nome}. §r${testi[id]}`);
}

async function nome(player) {
  const s = stato(player);
  const r = await mostra(player, new ModalFormData().title("Nome della mappa").textField("Come si chiama la mappa?", "es. Porto abbandonato", { defaultValue: s.bozza.nome }));
  if (r.canceled) return;
  s.bozza.nome = String(r.formValues?.[0] ?? "").trim().slice(0, 30);
  ricorda(player, s);
  avviso(player, `§aNome: ${s.bozza.nome || "nessuno"}`);
}

function tipoBlocco(dim) {
  return (x, y, z) => {
    try {
      return dim.getBlock({ x, y, z })?.typeId;
    } catch {
      return undefined;
    }
  };
}

// Dà true se la mappa si può salvare. Gli errori vanno in chat; il primo punto sbagliato si illumina per 10 secondi.
function controlla(player, ancheOk) {
  const s = stato(player);
  const { errori, avvisi } = controllaMappa(s.bozza, tipoBlocco(player.dimension));
  for (const a of avvisi) avviso(player, `§e${a}`);
  if (!errori.length) {
    if (ancheOk) avviso(player, "§aControllo superato: la mappa si può salvare.");
    return true;
  }
  avviso(player, `§cDa sistemare (${errori.length}):`);
  for (const e of errori.slice(0, 8)) avviso(player, `§c- ${e.testo}`);
  const conPunto = errori.find((e) => e.punto);
  if (conPunto) s.evidenzia = { punto: conPunto.punto, fino: system.currentTick + 200 };
  return false;
}

async function salva(player) {
  const s = stato(player);
  if (!controlla(player, false)) return;
  const b = s.bozza;
  const vecchia = b.id ? leggiMappa(b.id) : undefined;
  if (!b.id) b.id = nuovoId(idMappeVostre());
  avviso(player, "§7Salvo la mappa e metto i muri invisibili…");
  try {
    const stessaArea = vecchia?.area && JSON.stringify(vecchia.area) === JSON.stringify(b.area);
    if (vecchia?.muri && !stessaArea) await muri(vecchia.area, true);
    b.muri = false;
    salvaMappa(b); // salvata subito: se i muri non riescono, la mappa c'è lo stesso
    await muri(b.area);
    b.muri = true;
    salvaMappa(b);
    ricorda(player, s);
    avviso(player, `§aMappa «${b.nome}» salvata, con i muri invisibili. Nel menu del Deathmatch, Impostazioni, la trovi tra le mappe.`);
  } catch (e) {
    ricorda(player, s);
    avviso(player, `§cMappa salvata, ma i muri invisibili non sono stati messi: ${e?.message ?? e}. Riprova con Salva stando vicino all'area.`);
  }
}

async function apri(player) {
  const mappe = idMappeVostre().map(leggiMappa).filter(Boolean);
  if (!mappe.length) return avviso(player, "§eNon c'è ancora nessuna mappa salvata.");
  const f = new ActionFormData().title("Apri una mappa").body("La mappa che apri diventa quella in lavorazione.");
  for (const m of mappe) f.button(m.nome || m.id);
  const r = await mostra(player, f);
  if (r.canceled || r.selection === undefined) return;
  const s = stato(player);
  s.bozza = mappe[r.selection];
  s.modo = undefined;
  s.angolo = undefined;
  ricorda(player, s);
  avviso(player, `§aAperta: «${s.bozza.nome}».`);
}

async function nuova(player) {
  const s = stato(player);
  if (!s.bozza.id && (s.bozza.area || s.bozza.rinascita.blu.length)) {
    const r = await mostra(player, new MessageFormData().title("Nuova mappa").body("La mappa in lavorazione non è salvata: la perdi. Continuare?").button1("Sì, nuova mappa").button2("No"));
    if (r.selection !== 0) return;
  }
  s.bozza = mappaVuota();
  s.modo = undefined;
  s.angolo = undefined;
  ricorda(player, s);
  avviso(player, "§aNuova mappa: comincia da \"Area di gioco da X a Y\".");
}

async function togliMuri(player) {
  const s = stato(player);
  try {
    await muri(s.bozza.area, true);
    s.bozza.muri = false;
    salvaMappa(s.bozza);
    ricorda(player, s);
    avviso(player, "§aMuri invisibili tolti. Con Salva tornano.");
  } catch (e) {
    avviso(player, `§cMuri non tolti: ${e?.message ?? e}`);
  }
}

async function elimina(player) {
  const s = stato(player);
  const r = await mostra(player, new MessageFormData().title("Elimina mappa").body(`Elimino «${s.bozza.nome}»? Le costruzioni restano, spariscono i punti e i muri invisibili.`).button1("Sì, elimina").button2("No"));
  if (r.selection !== 0) return;
  try {
    if (s.bozza.muri && s.bozza.area) await muri(s.bozza.area, true);
  } catch {
    // i muri restano: si tolgono a mano
  }
  eliminaMappa(s.bozza.id);
  avviso(player, `§aMappa «${s.bozza.nome}» eliminata.`);
  s.bozza = mappaVuota();
  ricorda(player, s);
}

// ---------- Particelle: si vedono solo con la bacchetta in mano, solo da chi la tiene ----------

function particella(player, nome, p) {
  try {
    player.spawnParticle(nome, p);
  } catch {
    // fuori dalla zona caricata
  }
}
const vicino = (player, p, r = 48) => Math.abs(p.x - player.location.x) < r && Math.abs(p.z - player.location.z) < r;

system.runInterval(() => {
  for (const player of world.getPlayers()) {
    const inMano = player.getComponent(EntityComponentTypes.Inventory)?.container?.getItem(player.selectedSlotIndex);
    if (inMano?.typeId !== BACCHETTA || !inCreativa(player)) continue;
    const s = stato(player);
    const b = s.bozza;
    // Colonnine di particelle sui punti.
    for (const team of ["blu", "rossi", "tutti"])
      for (const p of b.rinascita[team]) if (vicino(player, p)) for (const dy of [0.2, 0.9, 1.6]) particella(player, PARTICELLE[team], { x: p.x + 0.5, y: p.y + dy, z: p.z + 0.5 });
    if (b.attesa && vicino(player, b.attesa)) for (const dy of [0.2, 0.9, 1.6]) particella(player, PARTICELLE.attesa, { x: b.attesa.x + 0.5, y: b.attesa.y + dy, z: b.attesa.z + 0.5 });
    // L'area: gli spigoli della scatola. Mentre scegli il secondo angolo si vede la scatola che verrebbe.
    let area = b.area;
    if (s.modo === "area" && s.angolo) {
      const guardato = player.getBlockFromViewDirection({ maxDistance: 10 })?.block;
      area = areaDaAngoli(s.angolo, guardato ? { x: guardato.x, y: guardato.y, z: guardato.z } : piedi(player));
    }
    if (area) for (const p of puntiSpigoli(area)) if (vicino(player, p, 64)) particella(player, PARTICELLE.area, p);
    if (s.evidenzia && system.currentTick < s.evidenzia.fino) {
      const p = s.evidenzia.punto;
      for (let dy = 0; dy < 4; dy += 0.5) particella(player, "minecraft:villager_angry", { x: p.x + 0.5, y: p.y + dy, z: p.z + 0.5 });
    }
  }
}, 10);
