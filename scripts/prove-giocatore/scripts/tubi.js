// Prove da giocatore dei tubi per oggetti: un giocatore simulato piazza i tubi e usa la chiave inglese
// come una persona. I lati dei contenitori si impostano con /scriptevent coop:lati (le proprietà del mondo
// sono separate per pack: questo pack non può scriverle direttamente).
import { ItemStack, GameMode, Direction, world } from "@minecraft/server";
import { prova, pos, attesa, aspettaFinche, ZONA, preparaBlocchi, creaGiocatore } from "./aiuti.js";

const TUBO = "coop:tubo";

function pavimento(dim) {
  dim.runCommand(`fill ${ZONA.x} ${ZONA.y} ${ZONA.z} ${ZONA.x + 15} ${ZONA.y} ${ZONA.z + 15} stone`);
}

function lati(giocatore, l, valore) {
  giocatore.runCommand(`scriptevent coop:lati ${l.x} ${l.y} ${l.z} ${valore}`);
}

function inventarioBlocco(dim, l) {
  return dim.getBlock(l)?.getComponent("minecraft:inventory")?.container;
}

function conta(contenitore, tipo) {
  let n = 0;
  for (let s = 0; s < (contenitore?.size ?? 0); s++) {
    const o = contenitore.getItem(s);
    if (o?.typeId === tipo) n += o.amount;
  }
  return n;
}

// Interazioni con i blocchi davvero avvenute (non annullate), per nome del giocatore.
const interazioni = new Map();
world.afterEvents.playerInteractWithBlock.subscribe(({ player, block }) => {
  interazioni.set(player.name, (interazioni.get(player.name) ?? []).concat(block.typeId));
});

// Si piazza sul pavimento, accanto al barile. (Sul fianco del barile una persona si accovaccia; il giocatore
// simulato non lo sa fare: il barile si aprirebbe invece di ricevere il tubo.)
async function piazza(giocatore, pavimentoSotto) {
  giocatore.lookAtBlock(pavimentoSotto);
  // Tra un uso e l'altro il gioco vuole qualche tick, come per una persona: si riprova fino a 3 volte.
  for (let tentativo = 0; tentativo < 3; tentativo++) {
    await attesa(5);
    if (giocatore.useItemInSlotOnBlock(0, pavimentoSotto, Direction.Up)) return true;
  }
  return false;
}

const braccio = (dim, l, lato) => dim.getBlock(l)?.permutation.getState(`coop:${lato}`) === true;

// Il giocatore in sopravvivenza piazza 1 tubo accanto a un barile: il tubo c'è, ha il braccio verso il
// barile, e il tubo è stato tolto dall'inventario. Poi un secondo barile dall'altra parte: compare il braccio.
prova("tubi_piazza", async ({ dim }) => {
  pavimento(dim);
  const barile = pos(5, 1, 5);
  const posto = pos(6, 1, 5);
  preparaBlocchi(dim, [{ posizione: barile, tipo: "minecraft:barrel" }]);
  const giocatore = creaGiocatore(dim, pos(6, 1, 8), "Prova tubo", GameMode.Survival, TUBO, 2);
  try {
    if (!(await piazza(giocatore, pos(6, 0, 5)))) throw new Error("il giocatore non è riuscito a usare il tubo sul barile");
    await aspettaFinche(() => dim.getBlock(posto)?.typeId === TUBO && braccio(dim, posto, "ovest"));
    if (dim.getBlock(posto)?.typeId !== TUBO) throw new Error(`atteso un tubo accanto al barile, c'è ${dim.getBlock(posto)?.typeId}`);
    if (!braccio(dim, posto, "ovest")) throw new Error("il tubo non mostra il braccio verso il barile (ovest)");
    const rimasti = giocatore.getComponent("minecraft:inventory")?.container?.getItem(0)?.amount ?? 0;
    if (rimasti !== 1) throw new Error(`in sopravvivenza il tubo piazzato va tolto: attesi 1 tubo in mano, ne ha ${rimasti}`);
    preparaBlocchi(dim, [{ posizione: pos(7, 1, 5), tipo: "minecraft:barrel" }]);
    await aspettaFinche(() => braccio(dim, posto, "est"));
    if (!braccio(dim, posto, "est")) throw new Error("dopo il secondo barile manca il braccio verso est");
    if (braccio(dim, posto, "su") || braccio(dim, posto, "nord")) throw new Error("il tubo mostra bracci verso l'aria");
    return "tubo piazzato, bracci verso i due barili";
  } finally {
    giocatore.remove();
  }
});

// Con la chiave inglese in mano il barile non si apre (l'interazione viene annullata e parte il menu dei lati).
// Senza chiave, invece, il barile si apre normalmente.
prova("tubi_chiave_barile", async ({ dim }) => {
  pavimento(dim);
  const barile = pos(5, 1, 5);
  preparaBlocchi(dim, [{ posizione: barile, tipo: "minecraft:barrel" }]);
  const giocatore = creaGiocatore(dim, pos(5, 1, 8), "Prova chiave", GameMode.Survival, "coop:chiave_inglese");
  try {
    giocatore.lookAtBlock(barile);
    await attesa(5);
    interazioni.delete(giocatore.name);
    // useItemInSlotOnBlock fa scattare l'evento come una persona; interactWithBlock no.
    giocatore.useItemInSlotOnBlock(0, barile, Direction.South);
    await attesa(10); // il menu parte al tick dopo: se desse errore, il registro lo mostra
    if (interazioni.has(giocatore.name)) throw new Error("con la chiave inglese il barile si è aperto");
    giocatore.setItem(new ItemStack("minecraft:stick", 1), 0, true);
    await attesa(2);
    giocatore.useItemInSlotOnBlock(0, barile, Direction.South);
    await aspettaFinche(() => interazioni.has(giocatore.name), 20);
    if (!interazioni.has(giocatore.name)) throw new Error("senza chiave il barile doveva aprirsi (la prova non vede più la differenza)");
    return "chiave: niente apertura; bastone: si apre";
  } finally {
    giocatore.remove();
  }
});

// Il giocatore costruisce barile - tubo - tubo - barile, i lati si impostano col comando:
// i diamanti passano con il giocatore vicino, e lui non li vede cadere a terra.
prova("tubi_trasporto_giocatore", async ({ dim }) => {
  pavimento(dim);
  const da = pos(4, 1, 5);
  const a = pos(7, 1, 5);
  preparaBlocchi(dim, [
    { posizione: da, tipo: "minecraft:barrel" },
    { posizione: a, tipo: "minecraft:barrel" },
  ]);
  const giocatore = creaGiocatore(dim, pos(5, 1, 8), "Prova trasporto", GameMode.Survival, TUBO, 2);
  try {
    if (!(await piazza(giocatore, pos(5, 0, 5)))) throw new Error("primo tubo non piazzato");
    await aspettaFinche(() => dim.getBlock(pos(5, 1, 5))?.typeId === TUBO);
    if (!(await piazza(giocatore, pos(6, 0, 5)))) throw new Error("secondo tubo non piazzato");
    await aspettaFinche(() => dim.getBlock(pos(6, 1, 5))?.typeId === TUBO);
    if (dim.getBlock(pos(6, 1, 5))?.typeId !== TUBO) throw new Error("il secondo tubo non c'è");
    lati(giocatore, da, "NNNNNU|t"); // uscita verso est
    lati(giocatore, a, "NNNNEN|t"); // entrata da ovest
    inventarioBlocco(dim, da)?.setItem(0, new ItemStack("minecraft:diamond", 3));
    await aspettaFinche(() => conta(inventarioBlocco(dim, a), "minecraft:diamond") === 3, 200);
    const arrivati = conta(inventarioBlocco(dim, a), "minecraft:diamond");
    const rimasti = conta(inventarioBlocco(dim, da), "minecraft:diamond");
    if (arrivati !== 3 || rimasti !== 0) throw new Error(`attesi 3 diamanti arrivati, ne ho ${arrivati} (e ${rimasti} rimasti)`);
    const aTerra = dim.getEntities({ type: "minecraft:item", location: ZONA, volume: { x: 15, y: 10, z: 15 } }).length;
    if (aTerra) throw new Error(`${aTerra} oggetti caduti a terra`);
    return "3 diamanti passati nei tubi piazzati dal giocatore";
  } finally {
    giocatore.remove();
  }
});

// Il menu chiama "Davanti" il lato indicato da minecraft:cardinal_direction: si controlla che sia davvero
// il lato della cassa rivolto verso chi l'ha piazzata (una persona la mette con l'apertura verso di sé).
prova("tubi_verso_cassa", async ({ dim }) => {
  pavimento(dim);
  const giocatore = creaGiocatore(dim, pos(5, 1, 9), "Prova cassa", GameMode.Survival, "minecraft:chest", 1);
  try {
    if (!(await piazza(giocatore, pos(5, 0, 5)))) throw new Error("cassa non piazzata");
    await aspettaFinche(() => dim.getBlock(pos(5, 1, 5))?.typeId === "minecraft:chest");
    const verso = dim.getBlock(pos(5, 1, 5))?.permutation.getState("minecraft:cardinal_direction");
    // il giocatore sta a sud della cassa e guarda verso nord
    if (verso !== "south") throw new Error(`cassa piazzata guardando a nord: atteso verso "south" (verso il giocatore), trovato "${verso}"`);
    return "la cassa guarda verso chi l'ha piazzata";
  } finally {
    giocatore.remove();
  }
});
