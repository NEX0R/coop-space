// Terra Bruciata, regole 79-82 (giro 4): mob zombie. Regole pure (senza @minecraft/server), provate da sole.

// Regola 81: in un mondo di Terra Bruciata i mob ostili di Minecraft che nascono da soli diventano la loro versione
// zombie (solo quelli nati dal gioco: "Spawned"; quelli caricati da un mondo salvato restano come sono).
export const SOSTITUTI = {
  "minecraft:zombie": "coop:zombie_lento",
  "minecraft:husk": "coop:zombie_lento",
  "minecraft:skeleton": "coop:scheletro_zombie",
  "minecraft:stray": "coop:scheletro_zombie",
  "minecraft:spider": "coop:ragno_zombie",
  "minecraft:witch": "coop:strega_zombie",
  "minecraft:enderman": "coop:enderman_zombie",
  // Regola 93 (Nexor, 11/12): anche creeper, ragno delle grotte e annegato.
  "minecraft:creeper": "coop:creeper_zombie",
  "minecraft:cave_spider": "coop:ragno_grotte_zombie",
  "minecraft:drowned": "coop:annegato_zombie",
};
export const sostituto = (tipo, causa) => (causa === "Spawned" ? SOSTITUTI[tipo] : undefined);

// Tutti i mob zombie di Terra Bruciata (contano per il tetto e per "zombie vicini").
export const TIPI_ZOMBIE = ["coop:zombie_lento", "coop:zombie_corridore", "coop:scheletro_zombie", "coop:ragno_zombie", "coop:strega_zombie", "coop:enderman_zombie", "coop:creeper_zombie", "coop:ragno_grotte_zombie", "coop:annegato_zombie"];

// Regola 81: l'Enderman zombie attacca solo chi NON lo sta guardando; finché qualcuno lo guarda resta immobile.
// Lo guarda chi ha il centro dello schermo (direzione `dir`, lunga 1) puntato su uno dei suoi punti (piedi, petto,
// testa) entro un cono stretto: più largo da vicino, perché da vicino il mob occupa più schermo.
export const VISTA_ENDERMAN = 48;
export function loGuarda(occhi, dir, punti) {
  for (const p of punti) {
    const v = { x: p.x - occhi.x, y: p.y - occhi.y, z: p.z - occhi.z };
    const d = Math.hypot(v.x, v.y, v.z);
    if (d < 0.01) return true;
    if (d > VISTA_ENDERMAN) continue;
    const coseno = (v.x * dir.x + v.y * dir.y + v.z * dir.z) / d;
    if (coseno >= (d < 8 ? 0.85 : 0.95)) return true;
  }
  return false;
}
export const RAGGIO_ENDERMAN = 24;
// "caccia" se c'è qualcuno vicino e nessuno lo guarda; se no "fermo".
export const statoEnderman = (qualcunoLoGuarda, qualcunoVicino) => (qualcunoVicino && !qualcunoLoGuarda ? "caccia" : "fermo");
