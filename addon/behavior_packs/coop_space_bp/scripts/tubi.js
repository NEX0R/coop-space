// Tubi per oggetti: una fila di tubi porta gli oggetti da una cassa a un'altra, da soli.
// - Ogni tubo ha lo stato "coop:uscita" (0 giù, 1 su, 2 nord, 3 sud, 4 ovest, 5 est): il foro
//   arancione è l'uscita, quello verde l'entrata (la parte opposta).
// - Un tubo con un contenitore attaccato all'entrata ne prende 1 oggetto ogni 10 tick (mezzo secondo)
//   e lo porta seguendo le uscite dei tubi, fino a un contenitore (al massimo 64 tubi di percorso).
//   Se l'arrivo è pieno o il percorso finisce nel vuoto, l'oggetto resta nella cassa di partenza.
// - Funziona anche senza giocatori vicini, purché la zona sia caricata (componente con minecraft:tick).
// - Piazzato contro un blocco, il tubo esce dalla parte opposta a quel blocco: messo su una cassa
//   la prende come partenza, e i tubi messi uno dopo l'altro continuano dritti.
// - La chiave inglese gira l'uscita del tubo (ruotaTubo).
// Solo API stabili: @minecraft/server 2.11.0.
import { system, world, BlockPermutation, ItemStack } from "@minecraft/server";
import { prova } from "./prove.js";

const TUBO = "coop:tubo";
const STATO = "coop:uscita";
const MAX_PERCORSO = 64;
// Un passo per ogni valore di coop:uscita.
const PASSI = [
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: -1 },
  { x: 0, y: 0, z: 1 },
  { x: -1, y: 0, z: 0 },
  { x: 1, y: 0, z: 0 },
];
const OPPOSTA = [1, 0, 3, 2, 5, 4];
const DA_FACCIA = { Down: 0, Up: 1, North: 2, South: 3, West: 4, East: 5 };

const vicino = (l, k) => ({ x: l.x + PASSI[k].x, y: l.y + PASSI[k].y, z: l.z + PASSI[k].z });
const uscita = (blocco) => Number(blocco.permutation.getState(STATO) ?? 0);

function leggi(dim, l) {
  try {
    return dim.getBlock(l);
  } catch {
    return undefined; // zona non caricata
  }
}
function contenitore(blocco) {
  try {
    return blocco?.getComponent("minecraft:inventory")?.container;
  } catch {
    return undefined;
  }
}

/** Porta l'uscita del tubo al valore successivo (5 torna a 0). Restituisce il nuovo valore. */
export function ruotaTubo(blocco) {
  if (blocco?.typeId !== TUBO) return undefined;
  const nuova = (uscita(blocco) + 1) % 6;
  blocco.setPermutation(blocco.permutation.withState(STATO, nuova));
  return nuova;
}

/** Il contenitore dove arriva il percorso che parte dal tubo, o undefined. */
function arrivo(tubo) {
  const dim = tubo.dimension;
  let qui = tubo;
  for (let i = 0; i < MAX_PERCORSO; i++) {
    const dopo = leggi(dim, vicino(qui.location, uscita(qui)));
    if (!dopo) return undefined;
    if (dopo.typeId === TUBO) {
      qui = dopo;
      continue;
    }
    return contenitore(dopo);
  }
  return undefined;
}

/** Sposta al massimo 1 oggetto dalla cassa all'entrata del tubo. Restituisce true se l'ha spostato. */
export function muoviUnOggetto(tubo) {
  const sorgente = contenitore(leggi(tubo.dimension, vicino(tubo.location, OPPOSTA[uscita(tubo)])));
  if (!sorgente || sorgente.emptySlotsCount === sorgente.size) return false;
  const destinazione = arrivo(tubo);
  if (!destinazione) return false;
  for (let s = 0; s < sorgente.size; s++) {
    const oggetto = sorgente.getItem(s);
    if (!oggetto) continue;
    const uno = oggetto.clone();
    uno.amount = 1;
    // addItem restituisce quello che non è entrato: se avanza, l'oggetto resta dov'era.
    if (destinazione.addItem(uno)) continue;
    if (oggetto.amount > 1) {
      oggetto.amount -= 1;
      sorgente.setItem(s, oggetto);
    } else {
      sorgente.setItem(s, undefined);
    }
    return true;
  }
  return false;
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent(TUBO, {
    onTick({ block }) {
      try {
        muoviUnOggetto(block);
      } catch (e) {
        console.warn(`[coop tubi] ${e}`);
      }
    },
    // L'uscita guarda dalla parte opposta al blocco su cui lo appoggi.
    beforeOnPlayerPlace(evento) {
      const k = DA_FACCIA[evento.face];
      if (k !== undefined && evento.permutationToPlace) {
        evento.permutationToPlace = evento.permutationToPlace.withState(STATO, k);
      }
    },
  });
});

// Chiave inglese su un tubo: gira l'uscita e lo dice nella barra sopra gli slot.
const NOMI = ["giù", "su", "nord", "sud", "ovest", "est"];
world.afterEvents.playerInteractWithBlock.subscribe(({ block, itemStack, player, isFirstEvent }) => {
  if (!isFirstEvent || itemStack?.typeId !== "coop:chiave_inglese" || block.typeId !== TUBO) return;
  const nuova = ruotaTubo(block);
  player.onScreenDisplay.setActionBar(`§6Uscita del tubo: ${NOMI[nuova]}`);
});

// ---------------------------------------------------------------- prove automatiche (npm run prova-server)
const sposta = (l, dx, dy, dz) => ({ x: l.x + dx, y: l.y + dy, z: l.z + dz });
function tubo(dim, l, k) {
  dim.getBlock(l).setPermutation(BlockPermutation.resolve(TUBO, { [STATO]: k }));
}
function cassa(dim, l) {
  dim.setBlockType(l, "minecraft:chest");
  return contenitore(dim.getBlock(l));
}
function conta(c, id) {
  let n = 0;
  for (let s = 0; s < c.size; s++) {
    const o = c.getItem(s);
    if (o?.typeId === id) n += o.amount;
  }
  return n;
}

// Cassa → 3 tubi verso est → cassa: i 3 diamanti arrivano tutti, senza giocatori vicini.
prova("tubi_trasporto", async ({ dim, origine, aspetta }) => {
  const da = cassa(dim, sposta(origine, 1, 1, 1));
  for (let i = 2; i <= 4; i++) tubo(dim, sposta(origine, i, 1, 1), 5);
  const a = cassa(dim, sposta(origine, 5, 1, 1));
  da.setItem(0, new ItemStack("minecraft:diamond", 3));
  await aspetta(60);
  const partiti = conta(da, "minecraft:diamond");
  const arrivati = conta(a, "minecraft:diamond");
  if (arrivati !== 3 || partiti !== 0) throw new Error(`attesi 3 diamanti nella seconda cassa, ne ho ${arrivati} (e ${partiti} nella prima)`);
  return "3 diamanti in 60 tick";
});

// Percorso con una curva verso l'alto: est, poi su, poi est.
prova("tubi_curva", async ({ dim, origine, aspetta }) => {
  const da = cassa(dim, sposta(origine, 1, 1, 3));
  tubo(dim, sposta(origine, 2, 1, 3), 5);
  tubo(dim, sposta(origine, 3, 1, 3), 1);
  tubo(dim, sposta(origine, 3, 2, 3), 5);
  const a = cassa(dim, sposta(origine, 4, 2, 3));
  da.setItem(4, new ItemStack("minecraft:apple", 2));
  await aspetta(40);
  if (conta(a, "minecraft:apple") !== 2) throw new Error(`attese 2 mele in arrivo, ne ho ${conta(a, "minecraft:apple")}`);
});

// Arrivo pieno, o percorso che finisce nel vuoto: niente si perde.
prova("tubi_niente_perso", async ({ dim, origine, aspetta }) => {
  const da = cassa(dim, sposta(origine, 1, 1, 5));
  tubo(dim, sposta(origine, 2, 1, 5), 5);
  const a = cassa(dim, sposta(origine, 3, 1, 5));
  for (let s = 0; s < a.size; s++) a.setItem(s, new ItemStack("minecraft:cobblestone", 64));
  da.setItem(0, new ItemStack("minecraft:diamond", 2));
  const da2 = cassa(dim, sposta(origine, 1, 1, 7));
  tubo(dim, sposta(origine, 2, 1, 7), 5); // dopo c'è solo aria
  da2.setItem(0, new ItemStack("minecraft:emerald", 2));
  await aspetta(40);
  if (conta(da, "minecraft:diamond") !== 2) throw new Error(`con l'arrivo pieno dovevano restare 2 diamanti, ne restano ${conta(da, "minecraft:diamond")}`);
  if (conta(da2, "minecraft:emerald") !== 2) throw new Error(`verso l'aria dovevano restare 2 smeraldi, ne restano ${conta(da2, "minecraft:emerald")}`);
  const oggettiATerra = dim.getEntities({ type: "minecraft:item", location: origine, volume: { x: 15, y: 10, z: 15 } }).length;
  if (oggettiATerra) throw new Error(`${oggettiATerra} oggetti caduti a terra`);
});

// La chiave inglese gira il tubo: 0 → 1 → ... → 5 → 0.
prova("chiave_inglese_ruota", async ({ dim, origine }) => {
  const l = sposta(origine, 1, 1, 9);
  tubo(dim, l, 4);
  const visti = [];
  for (let i = 0; i < 3; i++) visti.push(ruotaTubo(dim.getBlock(l)));
  if (visti.join(",") !== "5,0,1") throw new Error(`attesi 5,0,1, trovati ${visti.join(",")}`);
  new ItemStack("coop:chiave_inglese", 1);
  return "4 → 5 → 0 → 1";
});
