// Terra Bruciata, regola 26: gli zombie compaiono dal codice vicino ai giocatori, mai nel bunker né sul piazzale.
// Le regole (quanti, dove, quale) sono in luoghi_dati.js.
import { system, world } from "@minecraft/server";
import { aLocale, aMondo, origineSalvata } from "./bunker.js";
import { TETTO_ZOMBIE, eNotte, nelBunker, puntoComparsa, tipoZombie, zombiePerGiocatore, zombiePerGiro } from "./luoghi_dati.js";
import { TIPI_ZOMBIE as TIPI } from "./mob_dati.js";

const CENTRO = { x: 36, y: 0, z: 16 };
export const zombieVicini = (dim, pos, r) => TIPI.reduce((n, type) => n + dim.getEntities({ type, location: pos, maxDistance: r }).length, 0);

function comparsa() {
  const o = origineSalvata();
  if (!o) return;
  const dim = world.getDimension("overworld");
  const centro = aMondo(o, CENTRO);
  const notte = eNotte(world.getTimeOfDay());
  let totale = TIPI.reduce((n, type) => n + dim.getEntities({ type }).length, 0);
  for (const player of world.getPlayers()) {
    if (totale >= TETTO_ZOMBIE || player.dimension.id !== dim.id) continue;
    const pos = player.location;
    if (nelBunker(aLocale(o, pos))) continue;
    const d = Math.hypot(pos.x - centro.x, pos.z - centro.z);
    if (zombieVicini(dim, pos, 48) >= zombiePerGiocatore(notte, d)) continue;
    // Regola 79: di notte un gruppetto alla volta, vicini tra loro.
    const p0 = puntoComparsa(pos, player.getRotation().y, Math.random(), Math.random());
    for (let i = 0; i < zombiePerGiro(notte) && totale < TETTO_ZOMBIE; i++) {
      const p = { x: p0.x + (i ? Math.random() * 6 - 3 : 0), z: p0.z + (i ? Math.random() * 6 - 3 : 0) };
      if (nelBunker(aLocale(o, { x: p.x, y: o.y + 1, z: p.z }))) continue;
      try {
        if (!dim.isChunkLoaded({ x: p.x, y: 0, z: p.z })) continue;
        const b = dim.getTopmostBlock({ x: p.x, z: p.z });
        if (!b || b.isLiquid || b.typeId.includes("leaves")) continue;
        dim.spawnEntity(tipoZombie(notte, d, Math.random()), { x: Math.floor(p.x) + 0.5, y: b.location.y + 1, z: Math.floor(p.z) + 0.5 });
        totale++;
      } catch {
        // zona non caricata
      }
    }
  }
}
system.runInterval(comparsa, 40);
