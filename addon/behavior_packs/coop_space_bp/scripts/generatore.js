// Generatore di mostri del tutorial: una gabbia del mostro (mob_spawner) messa dal tutorial, che ogni 6 secondi
// fa comparire uno zombie, uno scheletro o un ragno (a turno) intorno a sé, con le fiamme della gabbia.
// Serve a far vedere il compattatore in funzione (tutorial.js, costruisciDimostrazione).
// - Funziona SOLO sulle gabbie registrate dal tutorial (proprietà del mondo coop:generatori): le gabbie
//   normali dei mondi non cambiano.
// - Fa comparire un mostro solo se c'è un giocatore entro 24 blocchi e intorno alla gabbia ce ne sono meno di 3.
// - Se la gabbia viene rotta, il generatore si toglie dalla lista da solo.
// Solo API stabili: @minecraft/server 2.11.0.
import { system, world } from "@minecraft/server";

const LISTA = "coop:generatori";
export const MOSTRI = ["minecraft:zombie", "minecraft:skeleton", "minecraft:spider"];
// zombie solo adulti: i piccoli a volte arrivano a cavallo di una gallina, che il compattatore non prende
const EVENTO = { "minecraft:zombie": "minecraft:as_adult" };
export const MASSIMO = 3; // mostri intorno alla gabbia, al massimo
export const RAGGIO = 2; // compaiono entro 2 blocchi dalla gabbia (il recinto interno è 7x7)
const VICINO = 24; // blocchi: serve un giocatore almeno così vicino
const OGNI = 120; // tick: 6 secondi

const chiave = (g) => `${g.d}|${g.x}|${g.y}|${g.z}`;
const turni = new Map(); // chiave -> prossimo mostro (indice in MOSTRI)

export function generatori() {
  try {
    return JSON.parse(world.getDynamicProperty(LISTA) ?? "[]");
  } catch {
    return [];
  }
}
function salva(lista) {
  world.setDynamicProperty(LISTA, JSON.stringify(lista));
}
/** Registra la gabbia in l come generatore del tutorial. */
export function registraGeneratore(dim, l) {
  const g = { d: dim.id, x: l.x, y: l.y, z: l.z };
  const lista = generatori().filter((x) => chiave(x) !== chiave(g));
  lista.push(g);
  salva(lista);
  return g;
}
export function togliGeneratore(g) {
  salva(generatori().filter((x) => chiave(x) !== chiave(g)));
  turni.delete(chiave(g));
}

/** Mostri intorno alla gabbia (nel recinto). */
export function mostriVicini(dim, g) {
  return dim.getEntities({
    location: { x: g.x - RAGGIO - 1, y: g.y - 1, z: g.z - RAGGIO - 1 },
    volume: { x: 2 * RAGGIO + 3, y: 4, z: 2 * RAGGIO + 3 },
    families: ["monster"],
  });
}

/**
 * Fa comparire il prossimo mostro intorno alla gabbia. Restituisce il mostro, o undefined se non serve
 * (già 3 mostri, nessun giocatore vicino, zona non caricata, nessun posto libero).
 * forza = anche senza giocatori vicini (per la prova automatica).
 */
export function generaUno(dim, g, forza = false) {
  let gabbia;
  try {
    gabbia = dim.getBlock(g);
  } catch {
    return undefined;
  }
  if (!gabbia) return undefined; // zona non caricata
  if (gabbia.typeId !== "minecraft:mob_spawner") {
    togliGeneratore(g); // gabbia rotta o sostituita
    return undefined;
  }
  const centro = { x: g.x + 0.5, y: g.y + 0.5, z: g.z + 0.5 };
  if (!forza && !dim.getPlayers({ location: centro, maxDistance: VICINO }).length) return undefined;
  if (mostriVicini(dim, g).length >= MASSIMO) return undefined;
  // un posto con due blocchi d'aria (piedi e testa), a caso intorno alla gabbia
  for (let t = 0; t < 12; t++) {
    const x = g.x + Math.floor(Math.random() * (2 * RAGGIO + 1)) - RAGGIO;
    const z = g.z + Math.floor(Math.random() * (2 * RAGGIO + 1)) - RAGGIO;
    if (x === g.x && z === g.z) continue;
    const piedi = dim.getBlock({ x, y: g.y, z });
    const testa = dim.getBlock({ x, y: g.y + 1, z });
    if (!piedi?.isAir || !testa?.isAir) continue;
    const k = chiave(g);
    const i = turni.get(k) ?? 0;
    const tipo = MOSTRI[i % MOSTRI.length];
    const dove = { x: x + 0.5, y: g.y, z: z + 0.5 };
    let mostro;
    try {
      mostro = dim.spawnEntity(tipo, dove, { initialPersistence: true, ...(EVENTO[tipo] ? { spawnEvent: EVENTO[tipo] } : {}) });
    } catch {
      return undefined; // per esempio in modalità pacifica
    }
    turni.set(k, i + 1);
    for (let p = 0; p < 6; p++) {
      try {
        dim.spawnParticle("minecraft:basic_flame_particle", { x: g.x + Math.random(), y: g.y + Math.random(), z: g.z + Math.random() });
        dim.spawnParticle("minecraft:basic_smoke_particle", { x: dove.x + Math.random() - 0.5, y: dove.y + Math.random(), z: dove.z + Math.random() - 0.5 });
      } catch {}
    }
    return mostro;
  }
  return undefined;
}

system.runInterval(() => {
  for (const g of generatori()) {
    try {
      generaUno(world.getDimension(g.d), g);
    } catch (e) {
      console.warn(`[coop generatore] ${e}`);
    }
  }
}, OGNI);
