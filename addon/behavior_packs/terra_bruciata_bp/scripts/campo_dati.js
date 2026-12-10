// Terra Bruciata, regole 53-58 (richiesta di Lepsy del 10/12): il campo dei predoni e il superstite.
// Solo regole pure (senza @minecraft/server), provate in prove_regole.js.

export const DISTANZA_CAMPO = 220; // dal bunker
export const VICINO_CAMPO = 100; // si costruisce quando un giocatore arriva a 100 blocchi
export const RAGGIO_CAMPO = 14;
export const MAX_BARILI_CON_SUPERSTITE = 2; // regola 57
export const RAGGIO_CASSONE = 16; // il superstite salta nel cassone se è entro 16 blocchi dal pick-up

// Regola 53: a 220 blocchi dal bunker, nella direzione dell'insediamento girata di 90 gradi.
export function postoCampo(bunker, insediamento) {
  const dx = insediamento.x - bunker.x, dz = insediamento.z - bunker.z, l = Math.hypot(dx, dz) || 1;
  return { x: Math.round(bunker.x - (dz / l) * DISTANZA_CAMPO), z: Math.round(bunker.z + (dx / l) * DISTANZA_CAMPO) };
}

// Regola 54: 3 di mischia + 2 tiratori, +1 per ogni giocatore in più (alternati: mischia, tiratore, ...).
export function predoniPerGiocatori(n) {
  const tipi = ["mischia", "mischia", "mischia", "tiratore", "tiratore"];
  for (let k = 0; k < Math.max(0, n - 1); k++) tipi.push(k % 2 ? "tiratore" : "mischia");
  return tipi;
}

// Regola 57: il superstite sale nel cassone solo con al massimo 2 barili; con lui a bordo, al massimo 2 barili.
export const puoSalireNelCassone = (barili) => barili <= MAX_BARILI_CON_SUPERSTITE;

// I pezzi del campo (coordinate locali dal centro, y 0 = il terreno): riempimenti, casse, falò, gabbia.
export const TENDE = [{ x: -10, z: -9 }, { x: 5, z: -9 }, { x: -10, z: 4 }, { x: 5, z: 4 }]; // angolo nord-ovest, 6 x 5
export const GABBIA = { x: -2, z: -2, lato: 5 }; // staccionate, 3 x 3 dentro, porta verso sud
export const FALO = { x: 0, z: 7 };
export const POSTO_SUPERSTITE = { x: 0.5, y: 1, z: 0.5 };
// La porta della gabbia (si apre quando i predoni sono morti).
export const PORTA_GABBIA = [{ x: 0, y: 1, z: GABBIA.z + GABBIA.lato - 1 }, { x: 0, y: 2, z: GABBIA.z + GABBIA.lato - 1 }];
// Dove compaiono i predoni: davanti alle tende, intorno al falò.
export const POSTI_PREDONI = [{ x: -7, z: -3 }, { x: 8, z: -3 }, { x: -7, z: 10 }, { x: 8, z: 10 }, { x: 3, z: 9 }, { x: -3, z: 9 }, { x: 0, z: 11 }, { x: 12, z: 0 }];

export function pezziCampo() {
  const R = RAGGIO_CAMPO, p = [], casse = [];
  const riempi = (x1, y1, z1, x2, y2, z2, blocco) => p.push({ da: [x1, y1, z1], a: [x2, y2, z2], blocco });
  riempi(-R, 1, -R, R, 10, R, "minecraft:air");
  riempi(-R, -3, -R, R, -1, R, "minecraft:dirt");
  riempi(-R, 0, -R, R, 0, R, "minecraft:coarse_dirt");
  // Tende di lana marrone a capanna (6 lunghe, 5 larghe), aperte verso il centro.
  for (const t of TENDE) {
    riempi(t.x, 1, t.z, t.x + 5, 1, t.z + 4, "minecraft:brown_wool");
    riempi(t.x, 2, t.z + 1, t.x + 5, 2, t.z + 3, "minecraft:brown_wool");
    riempi(t.x, 3, t.z + 2, t.x + 5, 3, t.z + 2, "minecraft:brown_wool");
    riempi(t.x, 1, t.z + 1, t.x + 5, 1, t.z + 3, "minecraft:air");
    riempi(t.x, 2, t.z + 2, t.x + 5, 2, t.z + 2, "minecraft:air");
    const chiusa = t.x < 0 ? t.x : t.x + 5; // il lato verso l'esterno è chiuso
    riempi(chiusa, 1, t.z + 1, chiusa, 2, t.z + 3, "minecraft:brown_wool");
    casse.push({ x: t.x < 0 ? t.x + 1 : t.x + 4, y: 1, z: t.z + 2 });
  }
  // La gabbia: staccionate alte 2, tetto di assi, la porta chiusa da una staccionata.
  const g = GABBIA, f = g.lato - 1;
  riempi(g.x, 1, g.z, g.x + f, 2, g.z + f, "minecraft:spruce_fence");
  riempi(g.x + 1, 1, g.z + 1, g.x + f - 1, 2, g.z + f - 1, "minecraft:air");
  riempi(g.x, 3, g.z, g.x + f, 3, g.z + f, "minecraft:spruce_planks");
  // Il falò in mezzo, con due tronchi per sedersi.
  riempi(FALO.x, 1, FALO.z, FALO.x, 1, FALO.z, "minecraft:campfire");
  riempi(FALO.x - 2, 1, FALO.z - 1, FALO.x - 2, 1, FALO.z + 1, "minecraft:spruce_log");
  riempi(FALO.x + 2, 1, FALO.z - 1, FALO.x + 2, 1, FALO.z + 1, "minecraft:spruce_log");
  return { pezzi: p, casse };
}

// Missione "Recluta il superstite" (regola 58): lo stato del superstite nel mondo.
// "gabbia" (predoni vivi) → "libero" (si può reclutare) → "reclutato" (segue o aspetta) ↔ "cassone".
export const STATI_SUPERSTITE = ["gabbia", "libero", "reclutato", "cassone"];
export const predoniFiniti = (morti, totali) => totali > 0 && morti >= totali;
