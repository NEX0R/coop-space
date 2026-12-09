// Terra Bruciata, regole 8-10: il portone del bunker (5x6, 30 blocchi coop:portone con i loro stati).
// Porticina (colonna 2, righe 0-1): si apre e si chiude da sola. Il resto: serranda che si alza una fila alla
// volta dal basso e si richiude dall'alto, fermandosi sopra a chi c'è sotto.
import { BlockPermutation, GameMode, ItemStack, Player, system, world } from "@minecraft/server";
import { PORTONE, asseDaSguardo, ePorticina, ordineFile, origineDa, partiPortone } from "./dati.js";
import { prova, uguale } from "./prove.js";

const BLOCCO = "coop:portone";
const OGGETTO = "coop:portone_bunker";
// Si può piazzare al posto di questi (oltre all'aria).
const SOSTITUIBILI = new Set(["minecraft:short_grass", "minecraft:tall_grass", "minecraft:fern", "minecraft:large_fern", "minecraft:snow_layer", "minecraft:deadbush", "minecraft:short_dry_grass", "minecraft:tall_dry_grass"]);
const inMovimento = new Set(); // portoni che si stanno aprendo o chiudendo (chiave: angolo)
const chiave = (dim, o) => `${dim.id} ${o.x} ${o.y} ${o.z}`;

function suono(dim, pos, id) {
  try {
    dim.playSound(id, pos);
  } catch {
    // suono mancante: non importa
  }
}
const centro = (o, asse) => ({ x: o.x + (asse === 0 ? 2.5 : 0.5), y: o.y + 1, z: o.z + (asse === 1 ? 2.5 : 0.5) });

// Mette il portone chiuso con l'angolo in basso in `origine`. Restituisce false (senza toccare niente) se
// manca spazio. `forza`: lo mette comunque (il bunker costruito dal codice).
export function piazzaPortone(dim, origine, asse, forza = false) {
  const parti = partiPortone(origine, asse);
  if (!forza)
    for (const p of parti) {
      const b = dim.getBlock(p);
      if (!b || !(b.isAir || SOSTITUIBILI.has(b.typeId))) return false;
    }
  for (const p of parti)
    dim.getBlock(p)?.setPermutation(BlockPermutation.resolve(BLOCCO, { "coop:colonna": p.c, "coop:riga": p.r, "coop:asse": asse, "coop:aperto": false, "coop:porta": false }));
  return true;
}

// Cambia gli stati di una parte, se è ancora una parte di portone.
function cambia(dim, pos, stati) {
  const b = dim.getBlock(pos);
  if (b?.typeId !== BLOCCO) return;
  let perm = b.permutation;
  for (const [nome, valore] of Object.entries(stati)) perm = perm.withState(nome, valore);
  b.setPermutation(perm);
}
const stato = (dim, pos, nome) => {
  const b = dim.getBlock(pos);
  return b?.typeId === BLOCCO ? b.permutation.getState(nome) : undefined;
};

// Regola 9: la porticina.
export function giraPorticina(dim, origine, asse) {
  const porta = partiPortone(origine, asse).filter((p) => ePorticina(p.c, p.r));
  const aperta = !stato(dim, porta[0], "coop:porta");
  for (const p of porta) cambia(dim, p, { "coop:porta": aperta });
  suono(dim, porta[0], aperta ? "open.iron_door" : "close.iron_door");
  return aperta;
}

// C'è un'entità (anche solo con la testa) nella fila `r` del vano del portone?
function qualcunoNellaFila(dim, o, asse, r) {
  const lungo = (e) => (asse === 0 ? e.location.x - o.x : e.location.z - o.z); // lungo il portone, 0..5
  const attraverso = (e) => (asse === 0 ? e.location.z - o.z : e.location.x - o.x) - 0.5; // distanza dal pannello
  return dim.getEntities({ location: centro(o, asse), maxDistance: 8 }).some((e) => {
    if (lungo(e) < -0.3 || lungo(e) > PORTONE.largo + 0.3 || Math.abs(attraverso(e)) > 0.8) return false;
    const testa = e.getHeadLocation().y + 0.3;
    return e.location.y < o.y + r + 1 && testa > o.y + r;
  });
}

// Regola 10: la serranda. `apri` true/false; `avvisa` il giocatore se qualcosa la blocca.
// Restituisce una promessa che dice fin dove è arrivata (numero di file cambiate).
export function muoviSerranda(dim, origine, asse, apri, avvisa) {
  const k = chiave(dim, origine);
  if (inMovimento.has(k)) return Promise.resolve(0);
  inMovimento.add(k);
  const parti = partiPortone(origine, asse);
  const file = ordineFile(apri);
  suono(dim, centro(origine, asse), apri ? "tile.piston.out" : "tile.piston.in");
  return new Promise((fatto) => {
    let i = 0;
    const id = system.runInterval(() => {
      const r = file[i];
      const fila = parti.filter((p) => p.r === r);
      try {
        if (!apri) {
          // Non schiaccia: se qualcuno o qualcosa è in questa fila, si ferma qui sopra.
          const occupata = qualcunoNellaFila(dim, origine, asse, r);
          if (occupata) {
            avvisa?.onScreenDisplay?.setActionBar("§eQualcosa è sotto il portone: si è fermato.");
            system.clearRun(id);
            inMovimento.delete(k);
            return fatto(i);
          }
        }
        for (const p of fila) cambia(dim, p, { "coop:aperto": apri, "coop:porta": false });
      } catch {
        // zona scaricata: il portone resta dov'è
        system.clearRun(id);
        inMovimento.delete(k);
        return fatto(i);
      }
      i++;
      if (i >= file.length) {
        system.clearRun(id);
        inMovimento.delete(k);
        fatto(i);
      }
    }, PORTONE.tickPerFila);
  });
}

// Toccare una parte: la porticina (se la serranda è chiusa) o la serranda. La serranda si apre se la fila
// in alto è chiusa (chiusa del tutto, o fermata a metà), se no si chiude.
function tocca(block, player) {
  const perm = block.permutation;
  const c = perm.getState("coop:colonna"), r = perm.getState("coop:riga"), asse = perm.getState("coop:asse");
  const origine = origineDa(block.location, c, r, asse);
  const dim = block.dimension;
  if (ePorticina(c, r) && !perm.getState("coop:aperto")) return giraPorticina(dim, origine, asse);
  const altoAperto = stato(dim, { ...origine, y: origine.y + PORTONE.alto - 1 }, "coop:aperto");
  muoviSerranda(dim, origine, asse, !altoAperto, player);
}

// Regola 8: rompendo una parte si toglie tutto e torna l'oggetto (in creativa no).
function rotto(block, permutazione, player) {
  const c = permutazione.getState("coop:colonna"), r = permutazione.getState("coop:riga"), asse = permutazione.getState("coop:asse");
  const origine = origineDa(block.location, c, r, asse);
  const dim = block.dimension;
  for (const p of partiPortone(origine, asse)) if (dim.getBlock(p)?.typeId === BLOCCO) dim.getBlock(p).setType("minecraft:air");
  if (player?.getGameMode() !== GameMode.Creative) dim.spawnItem(new ItemStack(OGGETTO), centro(origine, asse));
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry, itemComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent(BLOCCO, {
    onPlayerInteract({ block, player }) {
      if (player) tocca(block, player);
    },
    onPlayerBreak({ block, brokenBlockPermutation, player }) {
      rotto(block, brokenBlockPermutation, player);
    },
  });
  // L'oggetto "Portone del bunker": il portone si piazza davanti a chi lo usa, centrato sul blocco toccato.
  itemComponentRegistry.registerCustomComponent(OGGETTO, {
    onUseOn({ source, block, blockFace }) {
      if (!(source instanceof Player)) return;
      const base = blockFace === "Up" ? block.above() : blockFace === "Down" ? block.below() : block[{ North: "north", South: "south", East: "east", West: "west" }[blockFace]]?.();
      if (!base) return;
      const asse = asseDaSguardo(source.getViewDirection());
      const origine = { x: base.x - (asse === 0 ? 2 : 0), y: base.y, z: base.z - (asse === 1 ? 2 : 0) };
      system.run(() => {
        if (!piazzaPortone(source.dimension, origine, asse)) return source.onScreenDisplay.setActionBar("§cNon c'è spazio: il portone vuole 5 blocchi liberi di larghezza e 6 di altezza.");
        suono(source.dimension, centro(origine, asse), "place.iron");
        if (source.getGameMode() === GameMode.Creative) return;
        const inv = source.getComponent("minecraft:inventory")?.container;
        const i = source.selectedSlotIndex;
        if (inv?.getItem(i)?.typeId === OGGETTO) inv.setItem(i, undefined);
      });
    },
  });
});

// Prova sul server di prova (senza giocatori): portone in una zona sua, porticina 2 blocchi, serranda 30,
// chiusura che si ferma sopra a un'entità (un supporto per armature).
prova("portone_apre_e_chiude", async () => {
  const dim = world.getDimension("overworld");
  const o = { x: 200, y: 100, z: 0 };
  await world.tickingAreaManager.createTickingArea("tb_prova_portone", { dimension: dim, from: { x: 198, y: 98, z: -2 }, to: { x: 206, y: 108, z: 2 } });
  dim.runCommand(`fill ${o.x - 2} ${o.y - 1} ${o.z - 2} ${o.x + 6} ${o.y + 7} ${o.z + 2} air`);
  dim.runCommand(`fill ${o.x - 2} ${o.y - 1} ${o.z - 2} ${o.x + 6} ${o.y - 1} ${o.z + 2} stone`);
  if (!piazzaPortone(dim, o, 0)) throw new Error("portone non piazzato su un posto libero");
  const parti = partiPortone(o, 0);
  const conta = (nome) => parti.filter((p) => stato(dim, p, nome)).length;
  uguale(parti.filter((p) => dim.getBlock(p)?.typeId === BLOCCO).length, 30, "parti piazzate");
  uguale(piazzaPortone(dim, { ...o, x: o.x + 1 }, 0), false, "secondo portone sopra il primo");
  giraPorticina(dim, o, 0);
  uguale(conta("coop:porta"), 2, "porticina aperta");
  giraPorticina(dim, o, 0);
  uguale(conta("coop:porta"), 0, "porticina chiusa");
  await muoviSerranda(dim, o, 0, true);
  uguale(conta("coop:aperto"), 30, "serranda aperta");
  // Un supporto per armature (alto 2 blocchi): una pecora senza giocatori vicini sparisce subito.
  const ostacolo = dim.spawnEntity("minecraft:armor_stand", { x: o.x + 1.5, y: o.y, z: o.z + 0.5 });
  const file = await muoviSerranda(dim, o, 0, false);
  if (ostacolo.isValid) ostacolo.remove();
  uguale([file, conta("coop:aperto")], [4, 10], "chiusura fermata sopra il supporto (4 file chiuse, 2 aperte)");
  await muoviSerranda(dim, o, 0, false);
  uguale(conta("coop:aperto"), 0, "serranda chiusa");
  dim.runCommand(`fill ${o.x - 2} ${o.y - 1} ${o.z - 2} ${o.x + 6} ${o.y + 7} ${o.z + 2} air`);
  world.tickingAreaManager.removeTickingArea("tb_prova_portone");
  return "porticina 2 parti, serranda 30, si ferma sopra il supporto per armature";
});
