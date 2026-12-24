// Eclissi Viola: costruisce la Discarica intorno ai giocatori mentre camminano.
// Com'è fatta ogni colonna lo decide discarica_dati.js; qui si mettono i blocchi, un chunk alla volta,
// dentro system.runJob così il gioco non si blocca. Solo API stabili di @minecraft/server 2.11.0.
import { BlockPermutation, BlockVolume, system, world } from "@minecraft/server";
import { ARIA_LIBERA, colonna, FONDO, FOSSA, RAGGIO_CHUNK, Y_SEGNO } from "./discarica_dati.js";

export const DISCARICA = "coop:discarica";
// Segno "chunk costruito": bedrock nell'angolo del chunk, giù nel vuoto (Y_SEGNO). Messo per ultimo. Dal 23/12
// (regola 20) sta più in basso: i pezzi costruiti con la pianta vecchia si ricostruiscono da soli.
const SEGNO = "minecraft:bedrock";
const NEBBIA = "coop:nebbia_discarica";
const ALTO = FONDO + FOSSA.bordo + ARIA_LIBERA; // il blocco più alto che la Discarica può mettere

const fatti = new Set(); // chunk già costruiti ("cx,cz"), solo in memoria: il segno nel mondo vale di più
let coda = []; // chunk da costruire, i più vicini ai giocatori per primi
let lavoro = false;

const chiave = (cx, cz) => `${cx},${cz}`;
const angolo = (cx, cz) => ({ x: cx * 16, y: Y_SEGNO, z: cz * 16 });

// Vero se il chunk che contiene (x, z) è caricato e già costruito.
export function chunkCostruito(dim, x, z) {
  const cx = Math.floor(x / 16);
  const cz = Math.floor(z / 16);
  if (fatti.has(chiave(cx, cz))) return true;
  try {
    if (!dim.isChunkLoaded(angolo(cx, cz))) return false;
    if (dim.getBlock(angolo(cx, cz))?.typeId !== SEGNO) return false;
  } catch {
    return false;
  }
  fatti.add(chiave(cx, cz));
  return true;
}

function* costruisciChunk(dim, cx, cz) {
  for (let dx = 0; dx < 16; dx++) {
    for (let dz = 0; dz < 16; dz++) {
      const x = cx * 16 + dx;
      const z = cz * 16 + dz;
      const c = colonna(x, z);
      // Prima si svuota tutta la colonna (anche i pezzi rimasti di una pianta vecchia), poi si riempie.
      dim.fillBlocks(new BlockVolume({ x, y: FONDO, z }, { x, y: ALTO, z }), "minecraft:air");
      for (const p of c.pezzi) dim.fillBlocks(new BlockVolume({ x, y: p.da, z }, { x, y: p.a, z }), p.blocco);
      for (const s of c.singoli) {
        if ("stati" in s) dim.setBlockPermutation({ x, y: s.y, z }, BlockPermutation.resolve(s.blocco, s.stati));
        else dim.setBlockType({ x, y: s.y, z }, s.blocco);
      }
    }
    yield;
  }
  dim.setBlockType(angolo(cx, cz), SEGNO);
}

function* lavoraCoda() {
  const dim = world.getDimension(DISCARICA);
  while (coda.length > 0) {
    const k = coda.shift();
    const [cx, cz] = k.split(",").map(Number);
    try {
      if (!chunkCostruito(dim, cx * 16, cz * 16) && dim.isChunkLoaded(angolo(cx, cz))) {
        yield* costruisciChunk(dim, cx, cz);
        fatti.add(k);
      }
    } catch {
      // chunk scaricato a metà (il giocatore si è allontanato): si riprova al prossimo controllo
    }
    yield;
  }
  lavoro = false;
}

// Ogni secondo: quali chunk mancano intorno ai giocatori nella Discarica.
export function controllaDiscarica() {
  const vicini = new Map();
  for (const player of world.getPlayers()) {
    if (player.dimension.id !== DISCARICA) continue;
    const pcx = Math.floor(player.location.x / 16);
    const pcz = Math.floor(player.location.z / 16);
    for (let dx = -RAGGIO_CHUNK; dx <= RAGGIO_CHUNK; dx++) {
      for (let dz = -RAGGIO_CHUNK; dz <= RAGGIO_CHUNK; dz++) {
        const k = chiave(pcx + dx, pcz + dz);
        if (fatti.has(k)) continue;
        const d = dx * dx + dz * dz;
        if (!vicini.has(k) || vicini.get(k) > d) vicini.set(k, d);
      }
    }
  }
  coda = [...vicini].sort((a, b) => a[1] - b[1]).map(([k]) => k);
  if (!lavoro && coda.length > 0) {
    lavoro = true;
    system.runJob(lavoraCoda());
  }
}
system.runInterval(controllaDiscarica, 20);

// Nebbia grigio-viola (resource pack, fogs/nebbia_discarica.json): oltre ~24 blocchi non si vede niente.
// Ogni comando nel suo try: "remove" senza una nebbia da togliere può fallire, e non deve fermare "push".
function comando(player, testo) {
  try {
    player.runCommand(testo);
  } catch {
    // niente da togliere, o giocatore non più valido
  }
}
export function accendiNebbia(player) {
  comando(player, "fog @s remove ev");
  comando(player, `fog @s push ${NEBBIA} ev`);
}
export function spegniNebbia(player) {
  comando(player, "fog @s remove ev");
}

// Tiene il giocatore fermo in aria sopra `punto` finché il chunk lì sotto non è costruito, poi ce lo posa
// e chiama `poi`.
// Una sola attesa per giocatore: una nuova (per esempio ricominciando il prologo) sostituisce quella di prima.
const attese = new Map();
export function aspettaChunk(player, punto, poi) {
  const dim = world.getDimension(DISCARICA);
  if (attese.has(player.id)) system.clearRun(attese.get(player.id));
  let giri = 0;
  const id = system.runInterval(() => {
    giri++;
    if (!player.isValid) return system.clearRun(id);
    if (chunkCostruito(dim, punto.x, punto.z)) {
      system.clearRun(id);
      player.teleport(punto, { dimension: dim });
      poi?.();
      return;
    }
    if (giri > 600) {
      system.clearRun(id);
      player.sendMessage("§cEclissi Viola: la Discarica non si è caricata.");
      return;
    }
    player.teleport({ ...punto, y: punto.y + 1 }, { dimension: dim });
    if (giri === 2) controllaDiscarica(); // subito, senza aspettare il controllo di ogni secondo
  }, 1);
  attese.set(player.id, id);
}
