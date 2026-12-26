// Prove da giocatore del compattatore di mob: un giocatore simulato usa il libretto del progetto sul Nucleo,
// tocca il Nucleo a mani vuote per montare la macchina e la smonta rompendo un pezzo con il piccone.
// La forma della macchina è copiata da CELLE in addon/.../scripts/compattatore.js (stesso ordine).
import { ItemStack, GameMode, Direction } from "@minecraft/server";
import { prova, pos, attesa, aspettaFinche, ZONA, creaGiocatore, contaOggetti } from "./aiuti.js";

const CELLE = [
  [-1, 0, 0, "barrel"], [0, 0, 0, "blast_furnace"], [1, 0, 0, "barrel"], [-1, 1, 0, "iron_block"], [0, 1, 0, "nucleo"], [1, 1, 0, "iron_block"], [-1, 2, 0, "iron_block"], [0, 2, 0, "iron_block"], [1, 2, 0, "iron_block"],
  [-1, 0, 1, "iron_block"], [0, 0, 1, "iron_block"], [1, 0, 1, "iron_block"], [-1, 1, 1, "piston"], [1, 1, 1, "piston"], [-1, 2, 1, "iron_block"], [0, 2, 1, "piston"], [1, 2, 1, "iron_block"],
  [-1, 0, 2, "iron_block"], [0, 0, 2, "copper_block"], [1, 0, 2, "iron_block"], [-1, 1, 2, "copper_block"], [0, 1, 2, "hopper"], [1, 1, 2, "copper_block"], [-1, 2, 2, "iron_block"], [0, 2, 2, "copper_block"], [1, 2, 2, "iron_block"],
  [0, 0, 3, "copper_grate"], [-1, 1, 3, "copper_grate"], [0, 1, 3, "copper_grate"], [1, 1, 3, "copper_grate"], [0, 2, 3, "copper_grate"],
];
// Nucleo in (7, 2, 2) che guarda a nord: la macchina va verso sud (+z); per chi la guarda, destra = ovest.
const cella = ([dx, dy, dz]) => pos(7 - dx, 1 + dy, 2 + dz);
const NUCLEO = pos(7, 2, 2);
const CENTRO_CAMERA = { x: ZONA.x + 7.5, y: ZONA.y + 2, z: ZONA.z + 3.5 };

function costruisci(dim, quante = CELLE.length) {
  dim.runCommand(`fill ${ZONA.x} ${ZONA.y} ${ZONA.z} ${ZONA.x + 15} ${ZONA.y} ${ZONA.z + 15} stone`);
  CELLE.slice(0, quante).forEach((c) => {
    const l = cella(c);
    if (c[3] === "nucleo") dim.runCommand(`setblock ${l.x} ${l.y} ${l.z} coop:nucleo_compattatore ["minecraft:cardinal_direction"="north"]`);
    else dim.runCommand(`setblock ${l.x} ${l.y} ${l.z} ${c[3]}`);
  });
}
const progetto = (dim) => dim.getEntities({ type: "coop:progetto_compattatore", location: CENTRO_CAMERA, maxDistance: 1.5 });
const macchina = (dim) => dim.getEntities({ type: "coop:compattatore", location: CENTRO_CAMERA, maxDistance: 1.5 });

// Tocca il Nucleo a mani vuote davvero, finché la macchina non si monta (al massimo 5 volte).
// useItemInSlotOnBlock qui non va bene (misurato sul server il 26/12): con la casella vuota restituisce false e non fa niente,
// e rifiuta ogni tocco che arriva a meno di 10 tick dal precedente. La prova di prima usava il libro che Sangue Immortale
// regala a chi entra e, quando il progetto appariva in fretta, toccava dopo 9 tick: falliva a torto. interactWithBlock non ha quel limite.
// Quanti tocchi sono serviti si legge nel risultato: più di uno vuol dire che il gioco ne ha perso qualcuno.
async function toccaAManiVuote(giocatore, dim) {
  giocatore.getComponent("minecraft:inventory").container.setItem(1, undefined);
  giocatore.selectedSlotIndex = 1;
  let tocchi = 0;
  while (tocchi < 5 && macchina(dim).length !== 1) {
    tocchi++;
    giocatore.lookAtBlock(NUCLEO);
    await attesa(5);
    giocatore.interactWithBlock(NUCLEO, Direction.North);
    await aspettaFinche(() => macchina(dim).length === 1, 20);
  }
  return tocchi;
}

async function tocca(giocatore, slot) {
  giocatore.lookAtBlock(NUCLEO);
  await attesa(5);
  giocatore.useItemInSlotOnBlock(slot, NUCLEO, Direction.North);
}

// Se il montaggio non riesce, dice com'era la scena: dov'è il giocatore, cosa ha in mano, quali blocchi non sono quelli giusti.
function situazione(dim, giocatore) {
  try {
    const l = giocatore.location;
    const mano = giocatore.getComponent("minecraft:inventory")?.container?.getItem(giocatore.selectedSlotIndex)?.typeId ?? "niente";
    const nomi = { nucleo: "coop:nucleo_compattatore" };
    const diversi = CELLE.map((c) => [c[3], dim.getBlock(cella(c))?.typeId]).filter(([atteso, vero]) => vero !== (nomi[atteso] ?? `minecraft:${atteso}`)).map(([atteso, vero]) => `${atteso}->${vero}`);
    const vista = giocatore.getBlockFromViewDirection({ maxDistance: 6 })?.block;
    const vicini = dim.getEntities({ location: CENTRO_CAMERA, maxDistance: 8 }).map((e) => e.typeId);
    return `giocatore a ${(l.x - ZONA.x).toFixed(1)} ${(l.y - ZONA.y).toFixed(1)} ${(l.z - ZONA.z).toFixed(1)}, casella ${giocatore.selectedSlotIndex} con ${mano}, guarda ${vista?.typeId}; blocchi diversi: ${diversi.join(", ") || "nessuno"}; vicini: ${vicini.join(", ")}`;
  } catch (e) {
    return `scena non leggibile: ${e}`;
  }
}

prova("compattatore_libretto_e_montaggio", async ({ dim }) => {
  // solo la prima fila (9 blocchi, Nucleo compreso): il resto manca
  costruisci(dim, 9);
  const giocatore = creaGiocatore(dim, pos(7, 1, 0), "Prova compattatore", GameMode.Survival, "coop:libretto_compattatore");
  try {
    await tocca(giocatore, 0);
    await aspettaFinche(() => progetto(dim).length === 1, 60);
    const p = progetto(dim)[0];
    if (!p) throw new Error("con il libretto sul Nucleo non compare il progetto trasparente");
    await aspettaFinche(() => p.getProperty("coop:mancanti_b") > 0, 40);
    const a = p.getProperty("coop:mancanti_a");
    const b = p.getProperty("coop:mancanti_b");
    // mancano le celle 9..30: nessuna delle prime 9
    if ((a & 0x1ff) !== 0 || a !== 0xfe00 || b !== 0x7fff) throw new Error(`blocchi mancanti sbagliati nel progetto: a=${a} b=${b} (attesi 65024 e 32767)`);
    // completo la macchina: il progetto non mostra più niente
    costruisci(dim);
    await aspettaFinche(() => p.getProperty("coop:mancanti_a") === 0 && p.getProperty("coop:mancanti_b") === 0, 60);
    if (p.getProperty("coop:mancanti_a") !== 0 || p.getProperty("coop:mancanti_b") !== 0) throw new Error("a macchina completa il progetto mostra ancora blocchi mancanti");
    // a mani vuote tocco il Nucleo: la macchina si monta
    const tocchi = await toccaAManiVuote(giocatore, dim);
    await aspettaFinche(() => macchina(dim).length === 1, 60);
    if (macchina(dim).length !== 1) throw new Error(`toccando il Nucleo a mani vuote la macchina non si è montata (${situazione(dim, giocatore)})`);
    const ferro = dim.getBlock(cella(CELLE[3]))?.typeId;
    if (ferro !== "coop:compattatore_parte") throw new Error(`il ferro doveva diventare una parte, è ${ferro}`);
    if (dim.getBlock(cella(CELLE[0]))?.typeId !== "minecraft:barrel") throw new Error("il barile d'ingresso doveva restare un barile");
    await aspettaFinche(() => progetto(dim).length === 0, 40);
    if (progetto(dim).length) throw new Error("dopo il montaggio il progetto trasparente è rimasto");
    // rompo un pezzo con il piccone: la macchina torna blocchi e il pezzo cade
    giocatore.setItem(new ItemStack("minecraft:iron_pickaxe", 1), 0, true);
    giocatore.selectedSlotIndex = 0;
    const pezzo = cella(CELLE[3]);
    giocatore.lookAtBlock(pezzo);
    await attesa(3);
    giocatore.breakBlock(pezzo, Direction.North);
    await aspettaFinche(() => dim.getBlock(pezzo)?.typeId === "minecraft:air", 200);
    giocatore.stopBreakingBlock();
    if (dim.getBlock(pezzo)?.typeId !== "minecraft:air") throw new Error("il giocatore non è riuscito a rompere il pezzo della macchina");
    await aspettaFinche(() => macchina(dim).length === 0, 40);
    if (macchina(dim).length) throw new Error("rotto un pezzo, il modello della macchina è rimasto");
    const pistone = dim.getBlock(cella(CELLE[12]))?.typeId;
    if (pistone !== "minecraft:piston") throw new Error(`il pistone doveva tornare blocco vero, è ${pistone}`);
    await attesa(5);
    const caduti = contaOggetti(dim, "minecraft:iron_block", { x: pezzo.x - 2, y: pezzo.y - 2, z: pezzo.z - 3 }, { x: 4, y: 4, z: 4 });
    // il giocatore è vicino: il pezzo caduto può finire subito nel suo inventario
    const inv = giocatore.getComponent("minecraft:inventory")?.container;
    let raccolti = 0;
    for (let s = 0; s < (inv?.size ?? 0); s++) if (inv.getItem(s)?.typeId === "minecraft:iron_block") raccolti += inv.getItem(s).amount;
    if (caduti + raccolti < 1) throw new Error("il blocco di ferro rotto non è caduto (né a terra né raccolto)");
    return `progetto con i 22 blocchi mancanti, poi vuoto; montata a mani vuote al tocco numero ${tocchi}; smontata col piccone`;
  } finally {
    giocatore.remove();
    for (const e of [...progetto(dim), ...macchina(dim)]) e.remove();
  }
});
