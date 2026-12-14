// Terra Bruciata, regole 27-29 e 46-52: le missioni in fila, con i passi spuntati da soli, i premi e la tabella
// sempre visibile a destra dello schermo (la tabella laterale del gioco). Le regole pure sono in missioni_dati.js.
import { DisplaySlotId, EntityComponentTypes, ItemStack, ObjectiveSortOrder, system, world } from "@minecraft/server";
import { ESTRATTORE, PARTENZA, STANZE } from "./bunker_dati.js";
import { aMondo, grado, origineSalvata } from "./bunker.js";
import { estrattoreRiparato, litri } from "./pannello.js";
import { titoloATutti } from "./minimappa.js";
import { insediamento } from "./luoghi.js";
import { RAGGIO_INSEDIAMENTO } from "./luoghi_dati.js";
import { testoCosto } from "./gradi.js";
import { MISSIONI, ULTIMA, premioDi, missioneFinita, passiMissione, prossimaMissione, righeTabella, titoloTabella } from "./missioni_dati.js";
import { prova, uguale, zonaDiProva } from "./prove.js";
import { progettiImparati } from "./guerra.js";
import { campo, statoCampo } from "./campo.js";

const TABELLA = "coop_tb_missione";
const numero = (k) => world.getDynamicProperty(k) ?? 0;
const giaFatti = () => JSON.parse(String(world.getDynamicProperty("coop:tb_passi") ?? "[]"));
const missione = () => world.getDynamicProperty("coop:tb_missione");

// Quante ne ha di un oggetto un contenitore.
function conta(container, tipo) {
  let n = 0;
  for (let i = 0; i < (container?.size ?? 0); i++) {
    const it = container.getItem(i);
    if (it?.typeId === tipo) n += it.amount;
  }
  return n;
}

// Lo stato del mondo che serve ai passi. Le taniche prese contano nelle tasche di tutti e nel cassone dei pick-up.
export function statoMissioni() {
  const dim = world.getDimension("overworld");
  const giocatori = world.getPlayers();
  const tasche = (tipo) => giocatori.reduce((n, p) => n + conta(p.getComponent(EntityComponentTypes.Inventory)?.container, tipo), 0);
  let cassone = 0;
  const pickup = dim.getEntities({ type: "coop:pickup" });
  for (const e of pickup) cassone += conta(e.getComponent(EntityComponentTypes.Inventory)?.container, "coop:tanica_benzina");
  const prese = Math.max(numero("coop:tb_taniche_prese"), tasche("coop:tanica_benzina") + cassone);
  world.setDynamicProperty("coop:tb_taniche_prese", prese);
  const s = insediamento();
  return {
    insediamento: !!s && giocatori.some((p) => p.dimension.id === dim.id && Math.hypot(p.location.x - s.x, p.location.z - s.z) <= RAGGIO_INSEDIAMENTO + 4),
    tanichePrese: prese,
    tanicheVersate: numero("coop:tb_taniche_versate"),
    pezzi: tasche("coop:pezzi_ricambio"),
    estrattore: estrattoreRiparato(),
    stanzeGrado2: STANZE.filter((st) => !st.futura && grado(st.id) >= 2).length,
    gradoPickup: grado("pickup"),
    // Missione 4 (regole 39-40): barili presi e caricati (anche da chi ne ha uno in mano o in un cassone adesso).
    barilePreso: world.getDynamicProperty("coop:tb_barile_preso") === true || tasche("coop:barile_in_mano") > 0,
    barileCaricato: world.getDynamicProperty("coop:tb_barile_caricato") === true || pickup.some((e) => Number(e.getProperty("coop:barili") ?? 0) > 0),
    gradoGarage: grado("garage"),
    litri: litri(),
    // Missione 5 (regole 41-42): il progetto trovato (in tasca o già imparato), il paraurti montato, gli zombie investiti.
    progettoParaurti: !!progettiImparati().paraurti || tasche("coop:progetto_paraurti") > 0,
    paraurtiMontato: world.getDynamicProperty("coop:tb_montato_paraurti") === true || pickup.some((e) => e.getProperty("coop:paraurti") === true),
    zombieInvestiti: numero("coop:tb_zombie_investiti"),
    spuntoniImparati: !!progettiImparati().spuntoni,
    // Missione "Recluta il superstite" (regola 58).
    ...statoCampo(),
  };
}

// Dove punta la minimappa: segue il passo (regola 49).
function obiettivoDi(n, passi) {
  const o = origineSalvata(), s = insediamento();
  const bunker = o ? aMondo(o, PARTENZA) : undefined;
  let dove;
  if (n === 1) dove = passi[1]?.fatto ? bunker : s;
  else if (n === 2) dove = o ? aMondo(o, ESTRATTORE) : undefined;
  else if (n === 4) dove = passi[0]?.fatto ? bunker : grado("estrattore") >= 3 && o ? aMondo(o, ESTRATTORE) : s; // il barile: insediamento o estrattore
  else if (n === 5 && !passi[0]?.fatto) dove = s; // il Progetto: paraurti è nel deposito dell'insediamento
  else if (n === 7) dove = passi[2]?.fatto ? bunker : campo(); // prima il campo dei predoni, poi il bunker
  else if (n !== ULTIMA) dove = bunker;
  return dove ? { nome: MISSIONI[n], x: Math.floor(dove.x), z: Math.floor(dove.z) } : { nome: MISSIONI[n] };
}

export function impostaMissione(n) {
  world.setDynamicProperty("coop:tb_missione", n);
  world.setDynamicProperty("coop:tb_passi", "[]");
  titoloATutti(titoloTabella(n).replace(/: .*/, ""), `§f${MISSIONI[n]}`);
}

// Il premio a ogni giocatore presente; quello che non entra in tasca cade ai suoi piedi.
function premia(n, stato) {
  const premio = premioDi(n, stato);
  if (!premio) return;
  for (const p of world.getPlayers()) {
    const inv = p.getComponent(EntityComponentTypes.Inventory)?.container;
    for (const [id, quanti] of Object.entries(premio)) {
      const resto = inv?.addItem(new ItemStack(`coop:${id}`, quanti));
      if (resto) p.dimension.spawnItem(resto, p.location);
    }
    p.dimension.playSound("random.levelup", p.location);
  }
  world.sendMessage(`§6Premio: ${testoCosto(premio)}.`);
}

let ultimaTabella = "";
function tabella(n, passi, stato) {
  const premio = premioDi(n, stato);
  const titolo = titoloTabella(n), righe = righeTabella(n, passi, premio ? testoCosto(premio) : "");
  const chiave = `${titolo}\n${righe.join("\n")}`;
  if (chiave === ultimaTabella && world.scoreboard.getObjective(TABELLA)) return;
  ultimaTabella = chiave;
  if (world.scoreboard.getObjective(TABELLA)) world.scoreboard.removeObjective(TABELLA);
  const ob = world.scoreboard.addObjective(TABELLA, titolo);
  righe.forEach((r, i) => ob.setScore(r, i + 1));
  world.scoreboard.setObjectiveAtDisplaySlot(DisplaySlotId.Sidebar, { objective: ob, sortOrder: ObjectiveSortOrder.Ascending });
}

// Un giro: passi nuovi spuntati (con suono e riga in chat), missione finita → premio e la prossima.
export function aggiornaMissioni(stato = statoMissioni()) {
  let n = missione();
  if (n === undefined || !MISSIONI[n]) {
    impostaMissione(1);
    n = 1;
  }
  const prima = giaFatti();
  const passi = passiMissione(n, stato, prima);
  const nuovi = passi.filter((p, i) => p.fatto && !prima[i]);
  if (nuovi.length) {
    world.setDynamicProperty("coop:tb_passi", JSON.stringify(passi.map((p) => p.fatto)));
    for (const p of nuovi) world.sendMessage(`§a✔ ${p.testo}`);
    for (const g of world.getPlayers()) g.dimension.playSound("random.orb", g.location, { pitch: 1.2 });
  }
  if (missioneFinita(n, passi)) {
    world.sendMessage(`§a✔ Missione finita: ${MISSIONI[n]}.`);
    premia(n, stato);
    impostaMissione(prossimaMissione(n));
    return aggiornaMissioni(stato);
  }
  world.setDynamicProperty("coop:tb_obiettivo", JSON.stringify(obiettivoDi(n, passi)));
  tabella(n, passi, stato);
  return { n, passi };
}

system.runInterval(() => {
  if (!origineSalvata() || !world.getPlayers().length) return;
  try {
    aggiornaMissioni();
  } catch (e) {
    console.warn(`Terra Bruciata: missioni (${e?.message ?? e})`);
  }
}, 20);

// Regola 51: /scriptevent coop:tb_missione <n> salta a una missione (servono i trucchi).
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity }) => {
  if (id !== "coop:tb_missione" || sourceEntity?.typeId !== "minecraft:player") return;
  const n = Number(message);
  if (!MISSIONI[n]) return sourceEntity.sendMessage(`§cMissioni: ${Object.keys(MISSIONI).join(", ")}.`);
  impostaMissione(n);
});

// Prova sul server (regola 52): taniche nel cassone di un pick-up → passo "Prendi le taniche" spuntato; 3 taniche
// versate → missione 2 (Recluta il superstite). Le proprietà del mondo tornano com'erano.
prova("missioni", async () => {
  const dim = world.getDimension("overworld");
  const chiavi = ["coop:tb_missione", "coop:tb_passi", "coop:tb_taniche_prese", "coop:tb_taniche_versate", "coop:tb_obiettivo"];
  const salvate = chiavi.map((k) => world.getDynamicProperty(k));
  await zonaDiProva("tb_prova_missioni", { x: 400, y: 96, z: 0 }, { x: 410, y: 104, z: 10 });
  const e = dim.spawnEntity("coop:pickup", { x: 405.5, y: 100, z: 5.5 });
  e.addTag("coop:tb_prova");
  try {
    world.setDynamicProperty("coop:tb_missione", 1);
    for (const k of chiavi.slice(1)) world.setDynamicProperty(k, undefined);
    e.getComponent(EntityComponentTypes.Inventory).container.addItem(new ItemStack("coop:tanica_benzina", 3));
    const stato = statoMissioni();
    uguale(stato.tanichePrese, 3, "le taniche nel cassone del pick-up contano come prese");
    let r = aggiornaMissioni({ ...stato, insediamento: true });
    uguale([r.n, r.passi.map((p) => p.fatto)], [1, [true, true, false]], "missione 1: insediamento e taniche spuntati, manca versarle");
    const premio1 = premioDi(1);
    uguale(world.scoreboard.getObjective(TABELLA)?.getParticipants().length, righeTabella(1, r.passi, premio1 ? testoCosto(premio1) : "").length, "la tabella ha una riga per pezzo di testo (i passi vanno a capo) e il premio");
    r = aggiornaMissioni({ ...stato, insediamento: false, tanichePrese: 0, tanicheVersate: 3 });
    uguale(r.n, 7, "3 taniche versate: missione 2, il superstite (i passi spuntati restano spuntati)");
    uguale(world.scoreboard.getObjective(TABELLA)?.displayName, "§6Missione 2: Recluta il superstite", "titolo della tabella");
    return `missione 1 → 2, tabella: ${world.scoreboard.getObjective(TABELLA)?.getParticipants().length} righe`;
  } finally {
    if (e.isValid) e.remove();
    chiavi.forEach((k, i) => world.setDynamicProperty(k, salvate[i]));
    if (world.scoreboard.getObjective(TABELLA)) world.scoreboard.removeObjective(TABELLA);
    ultimaTabella = "";
    world.tickingAreaManager.removeTickingArea("tb_prova_missioni");
  }
});
