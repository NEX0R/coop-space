// Eclissi Viola: la Discarica senza fine (regola 40). Dal varco del Rifugio si va in un'arena della Discarica con
// ondate sempre più dure; si esce dal varco dell'arena o morendo. Chi c'è nelle ondate lo decide logica.js.
import { system, world } from "@minecraft/server";
import { ondata, PAUSA_ONDE } from "./logica.js";
import { CENTRO_ONDE, nelPortale, ONDE, PORTA_ONDE, postoOnda } from "./discarica_dati.js";
import { accendiNebbia, aspettaChunk, chunkCostruito, DISCARICA } from "./discarica.js";
import { DEMONI, entitaDi } from "./demoni.js";
import { IN_ONDE, mettiAvventura, PRIGIONE, vaiAlRifugio } from "./rifugio.js";
import { nelVarcoOnde } from "./rifugio_dati.js";
import { aggiungiSangue } from "./potenziamenti.js";
import { avvisa } from "./barra.js";

const NEMICO = "coop:ev_nemico_onde"; // sul nemico: true
const RECORD = "coop:ev_record"; // sul giocatore: l'ondata più alta superata
const RECORD_MONDO = "coop:ev_record_mondo"; // sul mondo: { n, nome }
const vivo = (p) => p.isValid && (p.getComponent("minecraft:health")?.currentValue ?? 0) > 0;
const dentro = () => world.getPlayers().filter((p) => p.getDynamicProperty(IN_ONDE) === true && p.dimension.id === DISCARICA);

let partita = null; // { n: ondata, lotta: true/false, quando: tick della prossima ondata }

export function recordMondo() {
  try {
    const r = JSON.parse(String(world.getDynamicProperty(RECORD_MONDO) ?? "null"));
    return r && r.n > 0 ? r : { n: 0, nome: "-" };
  } catch {
    return { n: 0, nome: "-" };
  }
}

function nemici(dim) {
  return dim.getEntities({ location: CENTRO_ONDE, maxDistance: 40 }).filter((e) => DEMONI.includes(e.typeId) && e.getDynamicProperty(NEMICO) === true);
}
function pulisci() {
  try {
    for (const e of nemici(world.getDimension(DISCARICA))) e.remove();
  } catch {
    // zona non caricata
  }
}

export function entraOnde(player) {
  // Dentro non c'è nessun altro: si riparte dalla prima ondata, anche rientrando appena usciti.
  if (!dentro().some((p) => p.id !== player.id && vivo(p))) {
    if (partita) pulisci();
    partita = null;
  }
  player.setDynamicProperty(IN_ONDE, true);
  accendiNebbia(player);
  mettiAvventura(player);
  aspettaChunk(player, CENTRO_ONDE, () => {
    if (!player.isValid) return;
    accendiNebbia(player);
    const r = recordMondo();
    player.onScreenDisplay.setTitle({ rawtext: [{ text: "§5" }, { translate: "coop.ev.onde.titolo" }] }, { subtitle: { rawtext: [{ text: "§7" }, { translate: "coop.ev.onde.record", with: [String(player.getDynamicProperty(RECORD) ?? 0), String(r.n), r.nome] }] }, fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
  });
}

function comincia(dim, giocatori) {
  const lista = ondata(partita.n + 1, giocatori.length);
  const giro = Math.random();
  const posti = lista.map((_, k) => postoOnda(k, lista.length, giro));
  if (!posti.every((p) => chunkCostruito(dim, p.x, p.z))) return; // si riprova al prossimo giro
  partita.n++;
  partita.lotta = true;
  lista.forEach((tipo, k) => {
    try {
      const e = dim.spawnEntity(entitaDi(tipo), posti[k]);
      e.setDynamicProperty(NEMICO, true);
      if (tipo === "bruto") e.triggerEvent("coop:bruto");
      dim.spawnParticle("minecraft:large_explosion", { ...posti[k], y: posti[k].y + 1 });
    } catch {
      // un nemico in meno
    }
  });
  for (const p of giocatori) {
    p.playSound("mob.ravager.roar", { pitch: 0.8 });
    p.onScreenDisplay.setTitle("§r", { subtitle: { rawtext: [{ text: "§c" }, { translate: "coop.ev.onde.arriva", with: [String(partita.n)] }] }, fadeInDuration: 5, stayDuration: 30, fadeOutDuration: 10 });
  }
}

function superata(giocatori) {
  const n = partita.n;
  partita.lotta = false;
  partita.quando = system.currentTick + PAUSA_ONDE;
  for (const p of giocatori) {
    aggiungiSangue(p, n);
    p.playSound("random.levelup", { pitch: 0.8 });
    const nuovo = n > (Number(p.getDynamicProperty(RECORD)) || 0);
    if (nuovo) p.setDynamicProperty(RECORD, n);
    if (n > recordMondo().n) world.setDynamicProperty(RECORD_MONDO, JSON.stringify({ n, nome: p.name }));
    avvisa(p, { rawtext: [{ text: "§a" }, { translate: nuovo ? "coop.ev.onde.superata_record" : "coop.ev.onde.superata", with: [String(n), String(n)] }] }, 90);
  }
}

system.runInterval(() => {
  const giocatori = dentro().filter(vivo);
  if (giocatori.length === 0) {
    if (partita) pulisci();
    partita = null;
    return;
  }
  const dim = world.getDimension(DISCARICA);
  if (!chunkCostruito(dim, ONDE.x, ONDE.z)) return;
  if (!partita) {
    pulisci(); // quelli rimasti da una partita vecchia
    partita = { n: 0, lotta: false, quando: system.currentTick + PAUSA_ONDE };
  }
  try {
    if (!partita.lotta) {
      if (system.currentTick >= partita.quando) comincia(dim, giocatori);
    } else if (nemici(dim).length === 0) superata(giocatori);
  } catch {
    // zona non ancora caricata
  }
}, 20);

system.runInterval(() => {
  for (const p of world.getPlayers()) {
    if (!vivo(p)) continue;
    if (p.dimension.id === PRIGIONE && nelVarcoOnde(p.location)) entraOnde(p);
    else if (p.dimension.id === DISCARICA && p.getDynamicProperty(IN_ONDE) === true && nelPortale(p.location, PORTA_ONDE)) vaiAlRifugio(p);
  }
}, 5);
