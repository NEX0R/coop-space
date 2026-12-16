// La partita del Deathmatch, stile sparatutto: a squadre (Blu contro Rossi) o tutti contro tutti, su una mappa scelta
// nella hub (la città in rovina o una costruita da voi). Kit uguale per tutti: arma principale e secondaria scelte
// nell'Equipaggiamento, Machete, armatura militare. La logica pura sta in stati.js e mappe.js.
import { world, system, ItemStack, GameMode, InputPermissionCategory, EntityComponentTypes, EquipmentSlot, ItemLockMode } from "@minecraft/server";
import { ActionFormData, ModalFormData, MessageFormData, FormCancelationReason } from "@minecraft/server-ui";
import { STATO, MODALITA, SQUADRE, puoAvviare, assegnaSquadre, sonoAlleati, punteggi, inTesta, vincitoreCongelato, dopoUscita, dopoRientro, sceltaRinascita, tempo, colpoNellaHub, armiDelKit, armaBianca, STILI_ARMI, STILI_VITA, RICARICA_VITA, MODI_MIRA, MENU_VARIANTI, BOT, BENDE, GRANATE, PRIMARIE_REALISTICHE, SECONDARIE_REALISTICHE } from "./stati.js";
import { barra, impostaVita } from "./hud.js";
import { impostaRicarica } from "./vita.js";
import { dentro, puntiRinascita } from "./mappe.js";
import { leggiMappe, leggiMappa, vaiAllaHub, posizioneHub, cittaPronta, costruisciCitta, statoCitta, aggiornaCartello } from "./arena.js";
import { impostaRegole, ricaricaTutto, statoArma } from "./armi.js";
import { ricaricaRealistiche, tieneRealistica, tipoRealistica, armaRealistica, impostaMira } from "./realistiche.js";
import { TIPO_BOT, creaBot, preparaArena, togliBot } from "./bot.js";
import { daiBacchetta, togliBacchetta } from "./editor.js";
import { colonne, inizializzaStatistiche, mostraBarra, aggiornaBarra, chiudiBarra, registraPartita, salvaUltimaPartita, testoStatistiche, aggiornaTabellone } from "./statistiche.js";

const MENU = "coop:dm_menu";
const CHIAVE_CONFIG = "coop:dm_config";
const CHIAVE_EQUIP = "coop:dm_equip";
const PREPARAZIONE = 8; // secondi
const PROTEZIONE = 40; // tick senza danni dopo la rinascita
export const PRIMARIE = Object.freeze({ carabina: "Carabina", fucile_caccia: "Fucile da caccia", fucile_aurora: "Fucile Aurora" });
export const SECONDARIE = Object.freeze({ pistola_revisionata: "Pistola revisionata", revolver: "Revolver" });
const DURATE = [0, 180, 300, 600, 900]; // 0 = senza tempo
const OBIETTIVI = [5, 10, 15, 20, 30, 50];
// armi: "classiche" (quelle di Terra Bruciata) o "realistiche" (quelle di Jowa): mai mischiate nella stessa partita.
// vita: "cuori" (quelli di Minecraft) o "barra" (barra da 0 a 100 HP, hud.js).
// granate: Flashbang e Bomba a mano nel kit (granate.js).
// ricarica: vita che torna da sola, "no" / "lenta" / "veloce" (vita.js); bende: Bende nel kit sì o no. Si combinano liberamente.
const CONFIG_BASE = Object.freeze({ modalita: "squadre", durata: 300, obiettivo: 20, respawn: 3, mappa: "citta", armi: "classiche", vita: "cuori", ricarica: "lenta", bende: true, granate: true, mira: "shift" });

let config = { ...CONFIG_BASE };
// "Prova con un bot" (prova: true): in giocatori c'è anche il bot, { id: "bot", bot: true, entita (id dell'entità viva), rinasceAl }.
let partita; // { stato, mappa, modalita, obiettivo, durata, respawn, giocatori: [{ id, nome, team, kills }], fine, timer, prova }
const coda = new Set();
const costruttori = new Set(); // chi sta costruendo mappe (in Creativa)
const protettiFino = new Map(); // id -> tick fino a cui non prende danni
const inAttesa = new Set(); // eliminati che aspettano di rinascere
const ultimoDentro = new Map();
const rinatoAl = new Map(); // id -> tick dell'ultimo kit ricevuto (cambio armi subito nei primi secondi)
const SECONDI_CAMBIO_SUBITO = 6;

const giocatore = (id) => (membro(id)?.bot ? undefined : world.getEntity(id)); // il bot non ha schermo, messaggi né inventario
const membro = (id) => partita?.giocatori.find((g) => g.id === id);
const membroDi = (e) => (e?.typeId === TIPO_BOT ? partita?.giocatori.find((g) => g.bot && g.entita === e.id) : e?.typeId === "minecraft:player" ? membro(e.id) : undefined);
const corpo = (g) => (g.bot ? g.entita && sicuro(() => world.getEntity(g.entita)) : giocatore(g.id));
const nemiciDi = (g, ctx = partita) => ctx.giocatori.filter((n) => n.id !== g.id && n.presente !== false && !sonoAlleati(n.team, g.team));
const inGioco = (id) => partita?.stato === STATO.ACTIVE_MATCH && membro(id)?.presente !== false && Boolean(membro(id));

// Toglie ogni segno per-giocatore: chi esce o finisce una partita non deve portarsi dietro attese e protezioni.
function pulisciGiocatore(id) {
  inAttesa.delete(id);
  protettiFino.delete(id);
  ultimoDentro.delete(id);
  rinatoAl.delete(id);
  nelMenu.delete(id);
  inVetrina.delete(id);
}
const sicuro = (f) => {
  try {
    return f();
  } catch {
    return undefined;
  }
};
const inventario = (p) => p.getComponent(EntityComponentTypes.Inventory)?.container;
const nomeTeam = (team) => (SQUADRE[team] ? `${SQUADRE[team].colore}${SQUADRE[team].nome}§r` : (partita?.giocatori.find((g) => g.team === team)?.nome ?? team));
const centro = (p) => ({ x: p.x + 0.5, y: p.y, z: p.z + 0.5 });

// Chi ha un menu aperto (nella hub) è immortale: vedi colpoNellaHub.
const nelMenu = new Set();
async function mostra(player, modulo) {
  const id = player.id;
  nelMenu.add(id);
  try {
    for (let i = 0; i < 10; i++) {
      const r = await modulo.show(player);
      if (r.cancelationReason !== FormCancelationReason.UserBusy) return r;
      await new Promise((ok) => system.runTimeout(ok, 10));
    }
    return { canceled: true };
  } finally {
    nelMenu.delete(id);
  }
}

// ---------- Impostazioni e Equipaggiamento ----------

function caricaConfig() {
  try {
    const l = JSON.parse(String(world.getDynamicProperty(CHIAVE_CONFIG) ?? "{}"));
    config = {
      modalita: l.modalita in MODALITA ? l.modalita : CONFIG_BASE.modalita,
      durata: DURATE.includes(l.durata) ? l.durata : CONFIG_BASE.durata,
      obiettivo: OBIETTIVI.includes(l.obiettivo) ? l.obiettivo : CONFIG_BASE.obiettivo,
      respawn: Number.isInteger(l.respawn) && l.respawn >= 0 && l.respawn <= 10 ? l.respawn : CONFIG_BASE.respawn,
      mappa: typeof l.mappa === "string" ? l.mappa : CONFIG_BASE.mappa,
      armi: l.armi in STILI_ARMI ? l.armi : CONFIG_BASE.armi,
      vita: l.vita in STILI_VITA ? l.vita : CONFIG_BASE.vita,
      ricarica: l.ricarica in RICARICA_VITA ? l.ricarica : CONFIG_BASE.ricarica,
      bende: typeof l.bende === "boolean" ? l.bende : CONFIG_BASE.bende,
      granate: typeof l.granate === "boolean" ? l.granate : CONFIG_BASE.granate,
      mira: l.mira in MODI_MIRA ? l.mira : CONFIG_BASE.mira,
    };
  } catch {
    config = { ...CONFIG_BASE };
  }
  impostaVita(config.vita);
  impostaRicarica(config.ricarica);
  impostaMira(config.mira);
}
const salvaConfig = () => sicuro(() => world.setDynamicProperty(CHIAVE_CONFIG, JSON.stringify(config)));

function equipaggiamento(player) {
  try {
    const e = JSON.parse(String(player.getDynamicProperty(CHIAVE_EQUIP) ?? "{}"));
    return {
      primaria: e.primaria in PRIMARIE ? e.primaria : "carabina",
      secondaria: e.secondaria in SECONDARIE ? e.secondaria : "pistola_revisionata",
      primariaR: e.primariaR in PRIMARIE_REALISTICHE ? e.primariaR : "assalto",
    };
  } catch {
    return { primaria: "carabina", secondaria: "pistola_revisionata", primariaR: "assalto" };
  }
}
const realistiche = () => config.armi === "realistiche";
const nomeArma = (id) => ({ ...PRIMARIE, ...SECONDARIE, ...PRIMARIE_REALISTICHE, ...SECONDARIE_REALISTICHE })[id] ?? id;

// ---------- Inventario ----------

const pezzo = (id) => {
  const k = tipoRealistica(id);
  if (k) return armaRealistica(k); // non bloccata: si ricarica lasciandola cadere
  const it = new ItemStack(id, 1);
  it.lockMode = ItemLockMode.inventory;
  it.keepOnDeath = true;
  return it;
};

function svuota(player) {
  sicuro(() => inventario(player)?.clearAll());
  const eq = player.getComponent(EntityComponentTypes.Equippable);
  for (const s of [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet, EquipmentSlot.Offhand]) sicuro(() => eq?.setEquipment(s, undefined));
}

export function daiKit(player) {
  svuota(player);
  const [prima, seconda] = armiDelKit(config.armi, equipaggiamento(player), PRIMARIE, SECONDARIE), inv = inventario(player);
  inv?.setItem(0, pezzo(`coop:dm_${prima}`));
  inv?.setItem(1, pezzo(`coop:dm_${seconda}`));
  inv?.setItem(2, pezzo(`coop:dm_${armaBianca(config.armi)}`));
  if (config.bende) {
    const bende = pezzo("coop:dm_bende");
    bende.amount = BENDE.quante;
    inv?.setItem(3, bende);
  }
  if (config.granate) for (const g of Object.values(GRANATE)) inv?.setItem(g.casella, pezzo(g.oggetto)); // una per vita
  const eq = player.getComponent(EntityComponentTypes.Equippable);
  for (const [slot, id] of [[EquipmentSlot.Head, "elmo"], [EquipmentSlot.Chest, "corpetto"], [EquipmentSlot.Legs, "gambali"], [EquipmentSlot.Feet, "stivali"]]) sicuro(() => eq?.setEquipment(slot, pezzo(`coop:dm_militare_${id}`)));
  sicuro(() => (player.selectedSlotIndex = 0));
  ricaricaTutto(player);
  ricaricaRealistiche(player);
  sicuro(() => player.getComponent(EntityComponentTypes.Health)?.resetToMaxValue()); // in partita si entra con la vita piena (nella hub ci si può ferire)
  daiMenu(player); // anche in partita: serve a cambiare le armi
  rinatoAl.set(player.id, system.currentTick);
}

function daiMenu(player) {
  const inv = inventario(player);
  if (!inv) return;
  for (let i = 0; i < inv.size; i++) if (MENU_VARIANTI.includes(inv.getItem(i)?.typeId)) return; // copie del Menù per le animazioni (realistiche.js)
  const it = new ItemStack(MENU, 1);
  it.keepOnDeath = true;
  it.lockMode = ItemLockMode.inventory;
  inv.setItem(8, it);
}

function inHub(player) {
  svuota(player);
  inventario(player)?.setItem(0, pezzo(`coop:dm_${armaBianca(config.armi)}`)); // nella hub ci si sfida corpo a corpo (Machete o Coltello)
  sicuro(() => player.setGameMode(GameMode.Adventure));
  sicuro(() => player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true));
  sicuro(() => (player.nameTag = player.name));
  daiMenu(player);
}

// ---------- Menu della hub ----------

const giocatoriHub = () => world.getPlayers().filter((p) => !membro(p.id) && !costruttori.has(p.id));

async function menuHub(player) {
  if (membro(player.id)) return;
  const costruisce = costruttori.has(player.id);
  const voci = [];
  if (costruisce) voci.push({ testo: "§6Esci dalla costruzione", fai: () => esciCostruzione(player) });
  else voci.push({ testo: coda.has(player.id) ? "§cEsci dalla coda" : "§aEntra in coda", fai: () => cambiaCoda(player) });
  if (!partita && !costruisce) voci.push({ testo: "§bProva con un bot\n§8parte subito, anche da solo", fai: () => provaConBot(player) });
  if (coda.size >= 2 && !partita) voci.push({ testo: `§2Avvia ora (${coda.size} in coda)`, fai: () => provaAvvio(true) });
  if (!partita) {
    const altra = config.modalita === "squadre" ? "tutti" : "squadre";
    voci.push({ testo: `Modalità: §l${MODALITA[config.modalita].breve}§r\n§8tocca per: ${MODALITA[altra].breve}`, fai: () => cambiaModalita(player, altra) });
  }
  voci.push(
    { testo: "Equipaggiamento (armi)", fai: () => menuEquip(player) },
    { testo: "Impostazioni", fai: () => menuImpostazioni(player) },
    { testo: "Classifica", fai: () => mostra(player, new ActionFormData().title("Classifica").body(testoStatistiche()).button("Chiudi")) },
  );
  if (!costruisce) voci.push({ testo: "Costruisci mappe", fai: () => entraCostruzione(player) });
  if (!costruisce) voci.push({ testo: "Vetrina armi\n§8le armi da fuoco in mano, a giro", fai: () => vetrina(player) });
  if (!cittaPronta() && !statoCitta()) voci.push({ testo: "Costruisci la città in rovina qui", fai: () => cittaQui(player) });
  const corpo = [
    `Modalità: §e${MODALITA[config.modalita].nome}§r`,
    `Mappa: §e${nomeMappa(config.mappa)}§r · Armi: §e${STILI_ARMI[config.armi]}§r`,
    `Durata: §e${config.durata ? tempo(config.durata) : "senza tempo"}§r · Obiettivo: §e${config.obiettivo} eliminazioni§r`,
    `Vita che si ricarica: §e${RICARICA_VITA[config.ricarica]}§r · Bende: §e${config.bende ? "sì" : "no"}§r · Granate: §e${config.granate ? "sì" : "no"}§r`,
    `Mira (armi realistiche, PC e controller): §e${MODI_MIRA[config.mira]}§r`,
    `In coda: §e${coda.size}§r${partita ? " · §6partita in corso§r" : ""}`,
    "",
    config.modalita === "squadre"
      ? "§7A squadre: chi è in coda viene diviso in Blu e Rossi (2 contro 2, 4 contro 4…)."
      : "§7Tutti contro tutti: ognuno gioca per sé, vince chi fa più eliminazioni.",
    "§7La partita parte da sola quando tutti quelli nella hub sono in coda (almeno 2).",
  ].join("\n");
  const f = new ActionFormData().title("Deathmatch").body(corpo);
  for (const v of voci) f.button(v.testo);
  const r = await mostra(player, f);
  if (!r.canceled && r.selection !== undefined) await voci[r.selection].fai();
}

// Vetrina armi: le armi da fuoco dello stile scelto passano in mano una alla volta (5 secondi ciascuna), per guardarle in prima persona.
const inVetrina = new Set();
function vetrina(player) {
  if (membro(player.id) || inVetrina.has(player.id)) return;
  inVetrina.add(player.id);
  const passi = Object.entries(realistiche() ? { ...PRIMARIE_REALISTICHE, ...SECONDARIE_REALISTICHE, coltello: "Coltello da combattimento" } : { ...PRIMARIE, ...SECONDARIE });
  let passo = 0;
  player.sendMessage("§bVetrina armi: guarda dritto davanti a te, le armi cambiano ogni 5 secondi.");
  const giro = system.runInterval(() => {
    if (!player.isValid || membro(player.id) || passo >= passi.length) {
      system.clearRun(giro);
      inVetrina.delete(player.id);
      if (player.isValid && !membro(player.id)) inHub(player);
      return;
    }
    const [id, nome] = passi[passo];
    inventario(player)?.setItem(0, pezzo(`coop:dm_${id}`));
    sicuro(() => (player.selectedSlotIndex = 0));
    if (!realistiche()) barra(player, `§eVetrina: ${nome}`); // le realistiche scrivono da sé il loro nome
    passo++;
  }, 100);
}

function cambiaModalita(player, modalita) {
  if (partita) return;
  config.modalita = modalita;
  salvaConfig();
  for (const p of giocatoriHub()) p.sendMessage(`§b${player.name} ha scelto: ${MODALITA[modalita].nome}.`);
}

function nomeMappa(id) {
  if (id === "caso") return "A caso";
  return leggiMappa(id)?.nome ?? leggiMappe()[0]?.nome ?? "§7nessuna pronta";
}

function cambiaCoda(player) {
  if (coda.has(player.id)) {
    coda.delete(player.id);
    player.sendMessage("§eSei uscito dalla coda.");
  } else {
    coda.add(player.id);
    for (const p of giocatoriHub()) p.sendMessage(`§a${player.name} è in coda (${coda.size}).`);
    provaAvvio(false);
  }
}

async function menuEquip(player) {
  const e = equipaggiamento(player);
  let nuovo;
  if (realistiche()) {
    // Armi realistiche di Jowa: si sceglie solo la principale, la secondaria è sempre la Pistola semiautomatica.
    const prim = Object.keys(PRIMARIE_REALISTICHE);
    const f = new ModalFormData()
      .title("Equipaggiamento")
      .dropdown("Arma principale (realistiche)", Object.values(PRIMARIE_REALISTICHE), { defaultValueIndex: prim.indexOf(e.primariaR) })
      .label("§7Arma secondaria: Pistola semiautomatica. Corpo a corpo: Coltello da combattimento (3 colpi di fila: il terzo è più forte).\nMira: tasto destro, LT o pulsante Mira. Spara: tasto sinistro, RT o pulsante Spara.");
    const r = await mostra(player, f);
    if (r.canceled) return;
    nuovo = { ...e, primariaR: prim[r.formValues[0]] };
  } else {
    const prim = Object.keys(PRIMARIE), sec = Object.keys(SECONDARIE);
    const f = new ModalFormData()
      .title("Equipaggiamento")
      .dropdown("Arma principale", Object.values(PRIMARIE), { defaultValueIndex: prim.indexOf(e.primaria) })
      .dropdown("Arma secondaria", Object.values(SECONDARIE), { defaultValueIndex: sec.indexOf(e.secondaria) });
    const r = await mostra(player, f);
    if (r.canceled) return;
    nuovo = { ...e, primaria: prim[r.formValues[0]], secondaria: sec[r.formValues[1]] };
  }
  player.setDynamicProperty(CHIAVE_EQUIP, JSON.stringify(nuovo));
  const armi = `${armiDelKit(config.armi, nuovo, PRIMARIE, SECONDARIE).map(nomeArma).join(", ")}, ${realistiche() ? "Coltello da combattimento" : "Machete"} e armatura militare`;
  if (!membro(player.id)) return player.sendMessage(`§aEquipaggiamento: ${armi}.`);
  // In preparazione il cambio vale sempre subito (la partita non è ancora cominciata);
  // in partita, come negli sparatutto: subito se sei appena rinato, altrimenti alla prossima rinascita.
  const appena = system.currentTick - (rinatoAl.get(player.id) ?? -9999) <= SECONDI_CAMBIO_SUBITO * 20;
  if ((partita.stato === STATO.PREPARATION || appena) && !inAttesa.has(player.id)) {
    daiKit(player);
    player.sendMessage(`§aArmi cambiate: ${armi}.`);
  } else player.sendMessage(`§eNuove armi alla prossima rinascita: ${armi}.`);
}

async function menuImpostazioni(player) {
  if (partita) return player.sendMessage("§eC'è una partita in corso: le impostazioni si cambiano dopo.");
  const mappe = leggiMappe();
  const idMappe = [...mappe.map((m) => m.id), "caso"];
  const modi = Object.keys(MODALITA);
  const f = new ModalFormData()
    .title("Impostazioni")
    .dropdown("Mappa", [...mappe.map((m) => m.nome), "A caso"], { defaultValueIndex: Math.max(0, idMappe.indexOf(config.mappa)) })
    .dropdown("Modalità", modi.map((m) => MODALITA[m].nome), { defaultValueIndex: modi.indexOf(config.modalita) })
    .dropdown("Durata", DURATE.map((d) => (d ? `${d / 60} minuti` : "Senza tempo")), { defaultValueIndex: DURATE.indexOf(config.durata) })
    .dropdown("Eliminazioni per vincere", OBIETTIVI.map(String), { defaultValueIndex: OBIETTIVI.indexOf(config.obiettivo) })
    .slider("Secondi prima di rinascere", 0, 10, { valueStep: 1, defaultValue: config.respawn })
    .dropdown("Armi", Object.values(STILI_ARMI), { defaultValueIndex: Object.keys(STILI_ARMI).indexOf(config.armi) })
    .dropdown("Vita", Object.values(STILI_VITA), { defaultValueIndex: Object.keys(STILI_VITA).indexOf(config.vita) })
    .dropdown("Vita che si ricarica da sola", Object.values(RICARICA_VITA), { defaultValueIndex: Object.keys(RICARICA_VITA).indexOf(config.ricarica) })
    .toggle(`Bende nel kit (${BENDE.quante}, +${BENDE.cura * 5} HP l'una)`, { defaultValue: config.bende })
    .toggle("Granate nel kit (1 Flashbang e 1 Bomba a mano per vita)", { defaultValue: config.granate })
    .dropdown("Mira con le armi realistiche (PC e controller)", Object.values(MODI_MIRA), { defaultValueIndex: Object.keys(MODI_MIRA).indexOf(config.mira) });
  const r = await mostra(player, f);
  if (r.canceled) return;
  const [m, mod, dur, ob, resp, stile, vita, ricarica, bende, granate, mira] = r.formValues;
  config = {
    mappa: idMappe[m] ?? "caso", modalita: modi[mod], durata: DURATE[dur], obiettivo: OBIETTIVI[ob], respawn: Number(resp),
    armi: Object.keys(STILI_ARMI)[stile] ?? "classiche", vita: Object.keys(STILI_VITA)[vita] ?? "cuori",
    ricarica: Object.keys(RICARICA_VITA)[ricarica] ?? "lenta", bende: Boolean(bende), granate: Boolean(granate),
    mira: Object.keys(MODI_MIRA)[mira] ?? "shift",
  };
  impostaVita(config.vita);
  impostaRicarica(config.ricarica);
  impostaMira(config.mira);
  for (const p of giocatoriHub()) if (!inVetrina.has(p.id)) inHub(p); // arma corpo a corpo dello stile scelto, subito
  salvaConfig();
  for (const p of giocatoriHub()) p.sendMessage(`§b${player.name} ha scelto: ${MODALITA[config.modalita].nome}, mappa ${nomeMappa(config.mappa)}, ${config.obiettivo} eliminazioni, armi ${STILI_ARMI[config.armi].toLowerCase()}.`);
}

function entraCostruzione(player) {
  // A partita in corso niente Creativa: chi costruisce potrebbe toccare l'arena mentre gli altri giocano.
  if (partita || membro(player.id)) return player.sendMessage("§eAspetta la fine della partita per costruire le mappe.");
  coda.delete(player.id);
  costruttori.add(player.id);
  sicuro(() => player.setGameMode(GameMode.Creative));
  daiBacchetta(player);
  player.sendMessage("§6Sei in Creativa. Costruisci la tua zona, poi usa la Bacchetta della mappa: accovacciati e usala in aria per il menu.");
  provaAvvio(false);
}

function esciCostruzione(player) {
  costruttori.delete(player.id);
  togliBacchetta(player);
  inHub(player);
  vaiAllaHub(player);
  player.sendMessage("§aSei tornato nella hub.");
}

async function cittaQui(player) {
  const r = await mostra(player, new MessageFormData().title("Città in rovina").body("La città (64×64, con la hub a sud) si costruisce qui intorno, con te al centro. Cancella quello che c'è in quella zona. Continuare?").button1("Sì, costruisci").button2("No"));
  if (r.selection !== 0) return;
  const l = player.location;
  const origine = { x: Math.floor(l.x) - 32, y: Math.floor(l.y) - 1, z: Math.floor(l.z) - 32 };
  player.sendMessage("§7Costruisco la città in rovina…");
  try {
    await costruisciCitta(origine);
    player.sendMessage("§aCittà in rovina pronta!");
    vaiAllaHub(player);
    aggiornaTabellone();
  } catch (e) {
    player.sendMessage(`§cCittà non costruita: ${e?.message ?? e}`);
  }
}

// ---------- Avvio ----------

function provaAvvio(subito) {
  if (partita) return;
  const presenti = new Set(world.getPlayers().map((p) => p.id));
  for (const id of coda) if (!presenti.has(id)) coda.delete(id);
  if (!puoAvviare([...coda], giocatoriHub().map((p) => p.id), Boolean(partita), subito)) return;
  avvia([...coda].map(giocatore).filter(Boolean));
}

function scegliMappa() {
  const mappe = leggiMappe();
  if (!mappe.length) return undefined;
  if (config.mappa === "caso") return mappe[Math.floor(Math.random() * mappe.length)];
  return mappe.find((m) => m.id === config.mappa) ?? mappe[0];
}

// Prova con un bot: una partita vera (mappa, armi e regole delle Impostazioni) contro un nemico comandato dal gioco.
// Non conta per la classifica né per "Ultima partita".
function provaConBot(player) {
  if (partita) return player.sendMessage("§eC'è già una partita in corso.");
  if (membro(player.id) || costruttori.has(player.id)) return;
  avvia([player], true);
}

async function menuProva(player) {
  const f = new ActionFormData().title("Prova con un bot").body("§7La prova non conta per la classifica.").button("Cambia armi").button("§cTermina la prova");
  const r = await mostra(player, f);
  if (r.canceled || !membro(player.id)) return;
  if (r.selection === 0) return menuEquip(player);
  if (partita?.prova) fermaProva(partita);
}
function fermaProva(ctx) {
  if (ctx.stato === STATO.ACTIVE_MATCH) return concludi(ctx, "Prova terminata.");
  if (ctx.stato === STATO.PREPARATION) annulla(ctx, "§eProva terminata.");
}

// Il bot nasce (e rinasce) nel punto più lontano dal giocatore; se la zona non è ancora caricata si riprova al giro dopo.
function curaBot(ctx) {
  for (const g of ctx.giocatori) {
    if (!g.bot || system.currentTick < g.rinasceAl || corpo(g)) continue;
    const punto = () => sceltaRinascita(puntiRinascita(ctx.mappa, ctx.modalita, g.team), nemiciDi(g, ctx).map((n) => corpo(n)?.location).filter(Boolean));
    const e = creaBot(punto(), {
      stile: config.armi,
      attivo: () => partita === ctx && ctx.stato === STATO.ACTIVE_MATCH && !ctx.fineCongelata,
      bersagli: () => nemiciDi(g, ctx).filter((n) => !inAttesa.has(n.id)).map(corpo).filter(Boolean),
      sblocca: punto,
    });
    if (!e) continue;
    g.entita = e.id;
    protettiFino.set(g.id, system.currentTick + PROTEZIONE);
  }
}

function avvia(players, prova = false) {
  const mappa = scegliMappa();
  if (!mappa) {
    for (const p of players) p.sendMessage("§cNessuna mappa pronta: la città si sta ancora costruendo, oppure costruitene una con \"Costruisci mappe\".");
    return;
  }
  const mescolati = [...players].sort(() => Math.random() - 0.5);
  const elenco = mescolati.map((p) => ({ id: p.id, nome: p.name, kills: 0 }));
  if (prova) elenco.push({ id: "bot", nome: BOT.nome, kills: 0, bot: true, entita: undefined, rinasceAl: 0 });
  const giocatori = assegnaSquadre(elenco, config.modalita);
  partita = { stato: STATO.PREPARATION, mappa, modalita: config.modalita, obiettivo: config.obiettivo, durata: config.durata, respawn: config.respawn, giocatori, fine: 0, timer: undefined, prova };
  if (prova) preparaArena(mappa.area);
  coda.clear();
  const presi = [];
  for (const g of giocatori) {
    const p = giocatore(g.id);
    if (!p) continue;
    pulisciGiocatore(g.id); // niente attese o protezioni rimaste da una partita precedente
    sicuro(() => p.setGameMode(GameMode.Adventure));
    daiKit(p);
    sicuro(() => (p.nameTag = "")); // in partita i nomi sopra la testa non si vedono (nella hub sì)
    // Si aspetta nel punto di attesa, se la mappa ce l'ha; altrimenti fermi nel proprio punto di partenza.
    const punto = mappa.attesa ?? sceltaRinascita(puntiRinascita(mappa, partita.modalita, g.team), presi);
    presi.push(punto);
    p.teleport(centro(punto), { dimension: world.getDimension("overworld") });
    sicuro(() => p.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false));
    const squadra = SQUADRE[g.team] ? `Sei nei ${nomeTeam(g.team)}` : "Tutti contro tutti";
    p.sendMessage(`§b${MODALITA[partita.modalita].nome} su «${mappa.nome}». ${squadra}§b. Obiettivo: ${partita.obiettivo} eliminazioni.`);
  }
  const righe = partita.modalita === "squadre" ? Object.values(SQUADRE).map((s) => [`${s.colore}${s.nome}`, 0]) : giocatori.map((g) => [g.nome, 0]);
  mostraBarra(`${MODALITA[partita.modalita].breve} · ${partita.obiettivo}`, righe);
  // Conto vero da 8 secondi: l'8 si vede subito, poi 7, 6… e a 8 secondi dal via si parte.
  let s = prova ? BOT.preparazione : PREPARAZIONE;
  const ctx = partita;
  const mostraConto = () => {
    for (const g of ctx.giocatori) giocatore(g.id)?.onScreenDisplay.setTitle(s > 0 ? `§e${s}` : "§aVia!", { subtitle: s > 0 ? "Preparati" : "", fadeInDuration: 0, stayDuration: 25, fadeOutDuration: 5 });
  };
  mostraConto();
  ctx.timer = system.runInterval(() => {
    if (partita !== ctx) return system.clearRun(ctx.timer);
    s--;
    mostraConto();
    if (s <= 0) {
      system.clearRun(ctx.timer);
      inizia(ctx);
    }
  }, 20);
}

function inizia(ctx) {
  ctx.stato = STATO.ACTIVE_MATCH;
  ctx.fine = ctx.durata ? system.currentTick + ctx.durata * 20 : 0;
  const presi = [];
  for (const g of ctx.giocatori) {
    const p = giocatore(g.id);
    if (!p) continue;
    if (ctx.mappa.attesa) {
      const punto = sceltaRinascita(puntiRinascita(ctx.mappa, ctx.modalita, g.team), presi);
      presi.push(punto);
      p.teleport(centro(punto));
    }
    sicuro(() => p.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true));
    protettiFino.set(g.id, system.currentTick + PROTEZIONE);
    rinatoAl.set(g.id, system.currentTick);
    p.sendMessage("§7Per cambiare armi usa il Menù Deathmatch (ultimo posto della barra): subito nei primi secondi dopo la rinascita, altrimenti alla prossima.");
  }
  if (ctx.prova) for (const g of ctx.giocatori) if (!g.bot) giocatore(g.id)?.sendMessage("§bProva con un bot: §7per finire apri il Menù Deathmatch → Termina la prova.");
  ctx.timer = system.runInterval(() => giro(ctx), 5);
}

// Ogni quarto di secondo: tempo, barra in basso, muri (chi esce torna dentro).
function giro(ctx) {
  if (partita !== ctx || ctx.stato !== STATO.ACTIVE_MATCH) return system.clearRun(ctx.timer);
  if (ctx.fine && system.currentTick >= ctx.fine) return concludi(ctx, "Tempo scaduto.");
  const rimasti = ctx.fine ? Math.ceil((ctx.fine - system.currentTick) / 20) : undefined;
  const p = punteggi(ctx.giocatori, ctx.modalita);
  curaBot(ctx);
  if (realistiche() && rimasti !== undefined) aggiornaBarra("§7Secondi rimasti", rimasti); // la barra in basso è delle armi
  for (const g of ctx.giocatori) {
    const pl = giocatore(g.id);
    if (!pl) continue;
    const altra = g.team === "blu" ? "rossi" : "blu";
    const io = ctx.modalita === "squadre" ? `${nomeTeam(g.team)} ${p.get(g.team)} - ${p.get(altra)} ${nomeTeam(altra)}` : `Tu: ${g.kills}/${ctx.obiettivo}`;
    const inMano = inventario(pl)?.getItem(pl.selectedSlotIndex)?.typeId?.replace("coop:dm_", "");
    const a = statoArma(pl, inMano);
    const arma = a ? (a.ricarica ? "§eRicarica…" : `§f${a.colpi}/${a.capienza}`) : "";
    // Con un'arma realistica in mano la barra la scrive realistiche.js (solo quando cambia, per non perdere i tocchi sui pulsanti):
    // tempo e punteggio restano nella barra a destra.
    if (!tieneRealistica(pl)) barra(pl, [rimasti !== undefined ? `§7${tempo(rimasti)}` : "", io, arma].filter(Boolean).join("§r  ·  "), "", true);
    if (inAttesa.has(g.id)) continue;
    // Fuori dall'area (non dovrebbe succedere, ci sono i muri invisibili): si torna all'ultimo punto dentro.
    const pos = { x: Math.floor(pl.location.x), y: Math.floor(pl.location.y), z: Math.floor(pl.location.z) };
    const area = ctx.mappa.area;
    // Anche sotto l'area è fuori: le buche nel pavimento non sono trappole, si torna dentro. Margine di 2 blocchi:
    // l'area della città parte da dove si cammina e il cratere della piazza è un blocco più in basso.
    const fuori = pos.x < area.min.x || pos.x > area.max.x || pos.z < area.min.z || pos.z > area.max.z || pos.y > area.max.y || pos.y < area.min.y - 2;
    if (!fuori && dentro(area, pos)) ultimoDentro.set(g.id, pl.location);
    else if (fuori) pl.teleport(ultimoDentro.get(g.id) ?? centro(puntiRinascita(ctx.mappa, ctx.modalita, g.team)[0]));
  }
}

// ---------- Eliminazioni e rinascita ----------

world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
  const morto = membroDi(deadEntity);
  if (!morto || !inGioco(morto.id)) return;
  const ctx = partita;
  if (ctx.fineCongelata) return; // obiettivo già raggiunto: le eliminazioni dopo non contano più
  if (morto.bot) {
    morto.entita = undefined;
    morto.rinasceAl = system.currentTick + Math.max(1, ctx.respawn * 20);
  } else inAttesa.add(morto.id);
  const killer = membroDi(damageSource?.damagingEntity);
  if (killer && killer.id !== morto.id && !sonoAlleati(killer.team, morto.team)) {
    killer.kills++;
    if (ctx.modalita === "squadre") aggiornaBarra(`${SQUADRE[killer.team].colore}${SQUADRE[killer.team].nome}`, punteggi(ctx.giocatori, "squadre").get(killer.team));
    else aggiornaBarra(killer.nome, killer.kills);
    giocatore(killer.id)?.onScreenDisplay.setTitle(" ", { subtitle: `§aHai eliminato ${morto.nome}`, fadeInDuration: 0, stayDuration: 20, fadeOutDuration: 5 });
    const vincitore = vincitoreCongelato(ctx.giocatori, ctx.modalita, ctx.obiettivo, ctx.vincitoreFinale);
    if (vincitore && !ctx.fineCongelata) {
      // Congela subito: da ora niente più eliminazioni, danni o spari, e il vincitore è quello deciso adesso.
      ctx.fineCongelata = true;
      ctx.vincitoreFinale = vincitore;
      system.run(() => concludi(ctx, `${nomeTeam(vincitore)} ha raggiunto ${ctx.obiettivo} eliminazioni.`, vincitore));
    }
  }
});

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) return benvenuto(player);
  if (!inGioco(player.id)) {
    // Morto nella hub (colpito col machete): si rinasce nella hub, con machete e menu.
    if (membro(player.id) || costruttori.has(player.id) || inVetrina.has(player.id)) return;
    inHub(player);
    vaiAllaHub(player);
    return;
  }
  const ctx = partita;
  const g = membro(player.id);
  sicuro(() => player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false));
  player.onScreenDisplay.setTitle("§cEliminato", { subtitle: ctx.respawn ? `Rientri tra ${ctx.respawn} secondi` : "", fadeInDuration: 0, stayDuration: Math.max(20, ctx.respawn * 20), fadeOutDuration: 5 });
  system.runTimeout(() => {
    if (partita !== ctx || ctx.stato !== STATO.ACTIVE_MATCH || !player.isValid || !inAttesa.has(g.id) || membro(g.id)?.presente === false) return;
    // Si rinasce nel punto più lontano dal nemico più vicino.
    const nemici = nemiciDi(g, ctx).map((n) => corpo(n)?.location).filter(Boolean);
    const punto = sceltaRinascita(puntiRinascita(ctx.mappa, ctx.modalita, g.team), nemici);
    player.teleport(centro(punto), { dimension: world.getDimension("overworld") });
    daiKit(player);
    sicuro(() => player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true));
    inAttesa.delete(g.id);
    protettiFino.set(g.id, system.currentTick + PROTEZIONE);
    ultimoDentro.delete(g.id);
  }, Math.max(1, ctx.respawn * 20));
});

// ---------- Fine partita ----------

// vincitoreImposto: per obiettivo raggiunto o abbandono il vincitore è già deciso e non si ricalcola dal punteggio.
function concludi(ctx, motivo, vincitoreImposto) {
  if (partita !== ctx || ctx.stato === STATO.MATCH_END) return;
  ctx.stato = STATO.MATCH_END;
  system.clearRun(ctx.timer);
  if (ctx.prova) togliBot();
  const testa = vincitoreImposto ?? ctx.vincitoreFinale ?? inTesta(ctx.giocatori, ctx.modalita);
  const risultato = testa === "pareggio" ? "Pareggio" : `Vince ${nomeTeam(testa).replace(/§./g, "")}`;
  const p = punteggi(ctx.giocatori, ctx.modalita);
  const tabella =
    ctx.modalita === "squadre"
      ? `${nomeTeam("blu")} ${p.get("blu")} - ${p.get("rossi")} ${nomeTeam("rossi")}`
      : [...ctx.giocatori].sort((a, b) => b.kills - a.kills).map((g, i) => `${i + 1}. ${g.nome}: ${g.kills}`).join("\n");
  for (const g of ctx.giocatori) {
    const pl = giocatore(g.id);
    if (!pl) continue;
    const vinto = testa === "pareggio" ? "§ePareggio" : g.team === testa ? "§aVittoria!" : "§cSconfitta";
    pl.onScreenDisplay.setTitle(vinto, { subtitle: motivo, fadeInDuration: 0, stayDuration: 80, fadeOutDuration: 10 });
    pl.sendMessage(`§l${risultato}§r · ${motivo}\n${tabella}`);
    sicuro(() => pl.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false));
  }
  if (!ctx.prova) registraPartita(ctx.giocatori.map((g) => ({ player: giocatore(g.id), kills: g.kills, esito: testa === "pareggio" ? "pareggio" : g.team === testa ? "vittoria" : "sconfitta" })));
  if (!ctx.prova) salvaUltimaPartita({ modalita: MODALITA[ctx.modalita].breve, mappa: ctx.mappa.nome, righe: ctx.giocatori.map((g) => ({ nome: g.nome, team: g.team, kills: g.kills })), risultato });
  system.runTimeout(() => {
    for (const g of ctx.giocatori) {
      pulisciGiocatore(g.id);
      const pl = giocatore(g.id);
      if (!pl) continue;
      inHub(pl);
      vaiAllaHub(pl);
    }
    chiudiBarra();
    partita = undefined;
    aggiornaTabellone();
    provaAvvio(false);
  }, 100);
}

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  coda.delete(playerId);
  costruttori.delete(playerId);
  pulisciGiocatore(playerId);
  const ctx = partita;
  if (!ctx || !membro(playerId) || ctx.stato === STATO.MATCH_END) return provaAvvio(false);
  // Chi esce resta in elenco con presente: false: il suo punteggio resta in tabella e nelle statistiche,
  // e se rientra con lo stesso id torna nella sua squadra (vedi benvenuto).
  const esito = dopoUscita(ctx.giocatori, playerId, ctx.modalita);
  ctx.giocatori = esito.giocatori;
  if (esito.continua) {
    // La barra laterale resta allineata al punteggio vero, uscite comprese.
    if (ctx.modalita === "squadre") for (const team of Object.keys(SQUADRE)) aggiornaBarra(`${SQUADRE[team].colore}${SQUADRE[team].nome}`, punteggi(ctx.giocatori, "squadre").get(team));
    return;
  }
  if (ctx.stato === STATO.ACTIVE_MATCH) return concludi(ctx, "Gli avversari sono usciti.", esito.vincitore);
  annulla(ctx, "§eQualcuno è uscito: partita annullata.");
});

// Partita fermata prima del via: tutti nella hub, niente risultato.
function annulla(ctx, messaggio) {
  system.clearRun(ctx.timer);
  if (ctx.prova) togliBot();
  for (const g of ctx.giocatori) {
    pulisciGiocatore(g.id);
    const pl = giocatore(g.id);
    if (!pl) continue;
    inHub(pl);
    vaiAllaHub(pl);
    pl.sendMessage(messaggio);
  }
  chiudiBarra();
  partita = undefined;
  provaAvvio(false);
}

// ---------- Regole: danni, blocchi, oggetti ----------

export function puoFerire(attaccante, vittima) {
  if (vittima?.typeId !== "minecraft:player" && vittima?.typeId !== TIPO_BOT) return true;
  const a = membroDi(attaccante), v = membroDi(vittima);
  if (!a || !v || partita.stato !== STATO.ACTIVE_MATCH || partita.fineCongelata) return false;
  if (sonoAlleati(a.team, v.team)) return false;
  return !((protettiFino.get(v.id) ?? 0) > system.currentTick);
}
// In partita si spara solo da vivi in campo: niente colpi mentre si aspetta di rinascere, né a obiettivo raggiunto.
impostaRegole({
  puoFerire,
  puoSparare: (p) => !membro(p.id) || (partita.stato === STATO.ACTIVE_MATCH && !partita.fineCongelata && !inAttesa.has(p.id)),
});

world.beforeEvents.entityHurt.subscribe((ev) => {
  const v = ev.hurtEntity;
  if (v?.typeId === TIPO_BOT) {
    // Il bot: solo danni dagli avversari in partita, o dall'ambiente (cadute) come per i giocatori.
    const chi = ev.damageSource?.damagingEntity;
    if (chi ? !puoFerire(chi, v) : partita?.stato !== STATO.ACTIVE_MATCH || (protettiFino.get(membroDi(v)?.id) ?? 0) > system.currentTick) ev.cancel = true;
    return;
  }
  if (v?.typeId !== "minecraft:player") return;
  // Nella hub solo colpi corpo a corpo tra giocatori della hub, e mai a chi ha il menu aperto;
  // in partita niente fuoco amico e niente danni subito dopo la rinascita.
  const a = ev.damageSource?.damagingEntity;
  if (!membro(v.id)) {
    const chi = (p) => p?.typeId === "minecraft:player" && { inHub: !membro(p.id), costruisce: costruttori.has(p.id), nelMenu: nelMenu.has(p.id) };
    if (!colpoNellaHub(ev.damageSource?.cause, chi(a), chi(v))) ev.cancel = true;
    return;
  }
  if (a?.typeId === "minecraft:player" || a?.typeId === TIPO_BOT) {
    if (!puoFerire(a, v)) ev.cancel = true;
  } else if (partita.stato !== STATO.ACTIVE_MATCH || partita.fineCongelata || (protettiFino.get(v.id) ?? 0) > system.currentTick) ev.cancel = true;
});

world.beforeEvents.playerBreakBlock.subscribe((ev) => {
  if (membro(ev.player.id)) ev.cancel = true;
  // A partita in corso l'arena è protetta anche da chi non gioca.
  else if (partita && dentro(partita.mappa.area, ev.block.location)) ev.cancel = true;
});

world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (!MENU_VARIANTI.includes(itemStack?.typeId) || source?.typeId !== "minecraft:player") return;
  if (membro(source.id)) partita.prova ? menuProva(source) : menuEquip(source); // in partita il menù serve a cambiare le armi
  else menuHub(source);
});

// La prova col bot anche da comando (la usano le prove automatiche): /scriptevent coop:dm_prova_bot, e con "fine" si ferma.
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity: p }) => {
  if (id !== "coop:dm_prova_bot" || p?.typeId !== "minecraft:player") return;
  if (message !== "fine") provaConBot(p);
  else if (partita?.prova && membro(p.id)) fermaProva(partita);
});

// Chi passa in Creativa da solo (per esempio con un comando) costruisce: non conta per la coda.
// A partita in corso no: si torna in Avventura nella hub, per non toccare l'arena mentre gli altri giocano.
world.afterEvents.playerGameModeChange.subscribe(({ player, toGameMode }) => {
  if (membro(player.id)) return;
  if (toGameMode === GameMode.Creative && partita) {
    costruttori.delete(player.id);
    coda.delete(player.id);
    player.sendMessage("§eAspetta la fine della partita per costruire le mappe.");
    inHub(player);
    vaiAllaHub(player);
  } else if (toGameMode === GameMode.Creative) {
    costruttori.add(player.id);
    coda.delete(player.id);
  } else costruttori.delete(player.id);
});

// ---------- Terzo schermo del tabellone: la prossima partita, o quella in corso ----------

function testoPannello() {
  if (partita) {
    const p = punteggi(partita.giocatori, partita.modalita);
    const stato =
      partita.modalita === "squadre"
        ? [`§9${colonne("BLU", p.get("blu"))}`, `§c${colonne("ROSSI", p.get("rossi"))}`]
        : [...partita.giocatori].sort((a, b) => b.kills - a.kills).slice(0, 4).map((g) => `§f${colonne(g.nome, g.kills)}`);
    const rimasti = partita.fine ? [`§7Tempo: ${tempo(Math.max(0, Math.ceil((partita.fine - system.currentTick) / 20)))}`] : [];
    return ["§cPARTITA IN CORSO", `§e${MODALITA[partita.modalita].breve}`, `§7${partita.mappa.nome}`, ...stato, ...rimasti].join("\n");
  }
  const inCoda = [...coda].map((id) => giocatore(id)?.name).filter(Boolean);
  // I nomi in coda vanno a capo da soli (righe da 24 lettere), al massimo fino alla fine dello schermo.
  const righeCoda = [];
  for (const nome of inCoda) {
    const ultima = righeCoda.length - 1;
    if (ultima >= 0 && righeCoda[ultima].length + 2 + nome.length <= 24) righeCoda[ultima] += `, ${nome}`;
    else righeCoda.push(nome);
  }
  return [
    "§aPROSSIMA PARTITA",
    `§e${MODALITA[config.modalita].nome}`,
    `§fMappa: ${nomeMappa(config.mappa)}`,
    `§f${config.obiettivo} eliminazioni`,
    `§f${config.durata ? `Durata: ${config.durata / 60} min` : "Durata: libera"}`,
    `§7In coda: ${inCoda.length || "nessuno"}`,
    ...righeCoda.slice(0, 3).map((r) => `§b${r}`),
  ].join("\n");
}
system.runInterval(() => {
  if (world.getAllPlayers().length) aggiornaCartello(2, testoPannello());
}, 20);

// ---------- Entrata nel mondo ----------

// Chi era uscito e rientra con lo stesso id durante la partita torna nella sua squadra, con il kit
// come dopo una rinascita e il punteggio conservato.
function rientroInPartita(player, g) {
  const ctx = partita;
  ctx.giocatori = dopoRientro(ctx.giocatori, player.id);
  costruttori.delete(player.id);
  coda.delete(player.id);
  pulisciGiocatore(player.id);
  sicuro(() => player.setGameMode(GameMode.Adventure));
  daiKit(player);
  sicuro(() => (player.nameTag = ""));
  const nemici = nemiciDi(g, ctx).map((n) => corpo(n)?.location).filter(Boolean);
  const punto = ctx.stato === STATO.PREPARATION && ctx.mappa.attesa ? ctx.mappa.attesa : sceltaRinascita(puntiRinascita(ctx.mappa, ctx.modalita, g.team), nemici);
  player.teleport(centro(punto), { dimension: world.getDimension("overworld") });
  sicuro(() => player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, ctx.stato === STATO.ACTIVE_MATCH));
  if (ctx.stato === STATO.ACTIVE_MATCH) protettiFino.set(player.id, system.currentTick + PROTEZIONE);
  player.sendMessage(`§bSei rientrato nella partita${SQUADRE[g.team] ? `, nei ${nomeTeam(g.team)}` : ""}§b. Il tuo punteggio è conservato: ${g.kills} eliminazioni.`);
}

function benvenuto(player) {
  const g = membro(player.id);
  if (g && partita && partita.stato !== STATO.MATCH_END) {
    rientroInPartita(player, g);
    aggiornaTabellone();
    return;
  }
  if (player.getGameMode() === GameMode.Creative && !partita) {
    costruttori.add(player.id);
    daiBacchetta(player);
    daiMenu(player);
  } else {
    // Anche chi entra in Creativa mentre c'è una partita va nella hub in Avventura.
    costruttori.delete(player.id);
    inHub(player);
    vaiAllaHub(player);
  }
  aggiornaTabellone();
  player.sendMessage("§bDeathmatch: usa il Menù Deathmatch (ultimo posto della barra) per entrare in coda e scegliere mappa e armi.");
  if (cittaPronta() || statoCitta()) return;
  player.sendMessage("§eLa città in rovina si sta costruendo: tra poco sarà pronta.");
  // Quando è finita, chi è entrato prima va nella hub.
  let volte = 0;
  const attesa = system.runInterval(() => {
    if (!player.isValid || ++volte > 150) return system.clearRun(attesa);
    if (!cittaPronta()) return;
    system.clearRun(attesa);
    if (!membro(player.id) && !costruttori.has(player.id) && posizioneHub()) {
      vaiAllaHub(player);
      player.sendMessage("§aCittà in rovina pronta!");
      aggiornaTabellone();
    }
  }, 40);
}

world.afterEvents.worldLoad.subscribe(() => {
  caricaConfig();
  inizializzaStatistiche();
  for (const [regola, valore] of [["keepInventory", true], ["doImmediateRespawn", true], ["doMobSpawning", false], ["doDayLightCycle", false], ["doWeatherCycle", false]])
    sicuro(() => (world.gameRules[regola] = valore));
  sicuro(() => world.setTimeOfDay(6000));
});
