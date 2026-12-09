// Terra Bruciata, regola 24: la minimappa nell'HUD. Lo script manda ogni secondo il disegno nel testo del titolo,
// con un prefisso che ui/hud_screen.json del resource pack riconosce (il titolo normale allora non si vede).
import { PlatformType, system, world } from "@minecraft/server";
import { PARTENZA } from "./bunker_dati.js";
import { aMondo, origineSalvata } from "./bunker.js";
import { MAPPA, PREFISSO, testoMappa, tipoCasella } from "./minimappa_dati.js";

// Il terreno si legge una volta per casella e si tiene in memoria.
const memoria = new Map();
function tipo(dim, cx, cz) {
  const k = `${cx},${cz}`;
  const t = memoria.get(k);
  if (t) return t;
  let b;
  try {
    const punto = { x: cx * MAPPA.blocchi + 3, y: 0, z: cz * MAPPA.blocchi + 3 };
    if (!dim.isChunkLoaded(punto)) return "ignoto";
    b = dim.getTopmostBlock(punto);
  } catch {
    return "ignoto"; // non caricata: si riprova dopo
  }
  if (!b) return "ignoto";
  const nuovo = tipoCasella(b.typeId);
  if (memoria.size > 20000) memoria.clear();
  memoria.set(k, nuovo);
  return nuovo;
}
// Dopo che si costruisce qualcosa (strada, insediamento) le caselle vanno rilette.
export const dimenticaMappa = () => memoria.clear();

// Un titolo normale: la minimappa si ferma 5 secondi, così non lo copre.
const pausa = new Map();
export function titolo(player, testo, sottotitolo) {
  pausa.set(player.id, system.currentTick + 100);
  player.onScreenDisplay.setTitle(testo, { subtitle: sottotitolo, fadeInDuration: 10, stayDuration: 70, fadeOutDuration: 20 });
}
export function titoloATutti(testo, sottotitolo) {
  for (const p of world.getPlayers()) titolo(p, testo, sottotitolo);
}

// L'obiettivo condiviso (regola 29): { nome, x, z } in una proprietà del mondo, scritto dalle missioni.
export function obiettivo() {
  const v = world.getDynamicProperty("coop:tb_obiettivo");
  return typeof v === "string" ? JSON.parse(v) : undefined;
}

system.runInterval(() => {
  const o = origineSalvata();
  if (!o) return;
  const ob = obiettivo();
  const bunker = aMondo(o, PARTENZA);
  const giocatori = world.getPlayers({ excludeTags: ["coop:tb_senza_mappa"] });
  for (const player of giocatori) {
    if (player.dimension.id !== "minecraft:overworld") continue;
    if ((pausa.get(player.id) ?? 0) > system.currentTick) continue;
    const dim = player.dimension;
    const pos = player.location;
    const segni = [{ pos: bunker, segno: "bunker" }];
    for (const p of dim.getEntities({ type: "coop:pickup", location: pos, maxDistance: 64 })) segni.push({ pos: p.location, segno: "pickup" });
    for (const c of giocatori) if (c.id !== player.id && c.dimension.id === dim.id) segni.push({ pos: c.location, segno: "compagno" });
    const telefono = player.clientSystemInfo?.platformType === PlatformType.Mobile;
    const testo = testoMappa(pos, player.getRotation().y, (cx, cz) => tipo(dim, cx, cz), segni, ob);
    player.onScreenDisplay.setTitle((telefono ? PREFISSO.telefono : PREFISSO.pc) + testo, { fadeInDuration: 0, stayDuration: 60, fadeOutDuration: 0 });
  }
}, 20);
