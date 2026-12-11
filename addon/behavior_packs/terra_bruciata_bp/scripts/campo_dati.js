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

// I pezzi del campo (coordinate locali dal centro, y 0 = il terreno): riempimenti, casse, falò, casa dei superstiti.
export const TENDE = [{ x: -11, z: -9 }, { x: 6, z: -9 }, { x: -11, z: 4 }, { x: 6, z: 4 }]; // angolo nord-ovest, 6 x 5
// Regola 67 (11/12): niente gabbia; il superstite è chiuso nella camera da letto di una casa di pietra dei superstiti,
// presa dai predoni. Cucina all'entrata (verso il falò), camera dietro; la porta è sbarrata con assi finché ci
// sono predoni vivi. Muri da x1 a x2 e da z1 a z2, la porta al centro del muro sud.
export const CASA = { x1: -4, x2: 4, z1: -7, z2: 3, tramezzo: -2 };
export const FALO = { x: 0, z: 7 };
export const POSTO_SUPERSTITE = { x: 1.5, y: 1, z: -3.5 }; // nella camera, accanto al letto
export const PORTA_CASA = [{ x: 0, y: 1, z: CASA.z2 }, { x: 0, y: 2, z: CASA.z2 }];
// Dove compaiono i predoni: davanti alle tende, intorno al falò.
export const POSTI_PREDONI = [{ x: -8, z: -3 }, { x: 9, z: -3 }, { x: -8, z: 10 }, { x: 9, z: 10 }, { x: 3, z: 9 }, { x: -3, z: 9 }, { x: 0, z: 11 }, { x: 12, z: 0 }];
// Muri un po' rovinati: quale pietra in quale punto (sempre la stessa, senza caso).
export function pietraMuro(x, y, z) {
  const k = (((x * 7 + y * 13 + z * 5) % 11) + 11) % 11;
  return k === 0 || k === 6 ? "minecraft:mossy_cobblestone" : k === 3 ? "minecraft:stone_bricks" : k === 8 ? "minecraft:cracked_stone_bricks" : "minecraft:cobblestone";
}

export function pezziCampo() {
  const R = RAGGIO_CAMPO, p = [], casse = [];
  const riempi = (x1, y1, z1, x2, y2, z2, blocco, stati) => p.push({ da: [x1, y1, z1], a: [x2, y2, z2], blocco, ...(stati ? { stati } : {}) });
  const uno = (x, y, z, blocco, stati) => riempi(x, y, z, x, y, z, blocco, stati);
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
  // La casa: muri di pietra alti 4 con qualche pietra muschiosa o crepata, tetto e pavimento di assi.
  const c = CASA;
  riempi(c.x1, 1, c.z1, c.x2, 4, c.z2, "minecraft:cobblestone");
  for (let y = 1; y <= 4; y++)
    for (let x = c.x1; x <= c.x2; x++)
      for (let z = c.z1; z <= c.z2; z++) {
        const muro = x === c.x1 || x === c.x2 || z === c.z1 || z === c.z2;
        if (muro && pietraMuro(x, y, z) !== "minecraft:cobblestone") uno(x, y, z, pietraMuro(x, y, z));
      }
  riempi(c.x1 + 1, 1, c.z1 + 1, c.x2 - 1, 4, c.z2 - 1, "minecraft:air");
  riempi(c.x1 + 1, 0, c.z1 + 1, c.x2 - 1, 0, c.z2 - 1, "minecraft:spruce_planks");
  riempi(c.x1, 5, c.z1, c.x2, 5, c.z2, "minecraft:spruce_planks");
  riempi(c.x1 + 1, 6, c.z1 + 1, c.x2 - 1, 6, c.z2 - 1, "minecraft:spruce_slab");
  // Finestre con le sbarre (due per lato, una sul retro) e il tramezzo di assi con il passaggio.
  for (const z of [0, -4]) for (const x of [c.x1, c.x2]) uno(x, 2, z, "minecraft:iron_bars");
  for (const x of [-2, 2]) uno(x, 2, c.z1, "minecraft:iron_bars");
  riempi(c.x1 + 1, 1, c.tramezzo, c.x2 - 1, 4, c.tramezzo, "minecraft:spruce_planks");
  riempi(0, 1, c.tramezzo, 0, 2, c.tramezzo, "minecraft:air");
  // Cucina (all'entrata): affumicatore, calderone, barile, tavolo con la lanterna, una cassa.
  uno(c.x1 + 1, 1, -1, "minecraft:smoker");
  uno(c.x1 + 1, 1, 0, "minecraft:cauldron");
  uno(c.x1 + 1, 1, 1, "minecraft:barrel");
  uno(c.x2 - 1, 1, 0, "minecraft:crafting_table");
  uno(c.x2 - 1, 2, 0, "minecraft:lantern");
  casse.push({ x: c.x2 - 1, y: 1, z: -1 });
  // Camera (dietro): letto, comodino con la lanterna, tappeto.
  uno(-2, 1, -4, "minecraft:bed", { direction: 2, head_piece_bit: false });
  uno(-2, 1, -5, "minecraft:bed", { direction: 2, head_piece_bit: true });
  uno(c.x1 + 1, 1, c.z1 + 1, "minecraft:barrel");
  uno(c.x1 + 1, 2, c.z1 + 1, "minecraft:lantern");
  riempi(0, 1, -5, 2, 1, -4, "minecraft:brown_carpet");
  // La porta sbarrata con le assi (si apre quando i predoni sono morti).
  for (const q of PORTA_CASA) uno(q.x, q.y, q.z, "minecraft:spruce_planks");
  // Il falò davanti alla casa, con due tronchi per sedersi.
  riempi(FALO.x, 1, FALO.z, FALO.x, 1, FALO.z, "minecraft:campfire");
  riempi(FALO.x - 2, 1, FALO.z - 1, FALO.x - 2, 1, FALO.z + 1, "minecraft:spruce_log");
  riempi(FALO.x + 2, 1, FALO.z - 1, FALO.x + 2, 1, FALO.z + 1, "minecraft:spruce_log");
  return { pezzi: p, casse };
}

// Missione "Recluta il superstite" (regola 58): lo stato del superstite nel mondo.
// "gabbia" (predoni vivi) → "libero" (si può reclutare) → "reclutato" (segue o aspetta) ↔ "cassone".
export const STATI_SUPERSTITE = ["gabbia", "libero", "reclutato", "cassone"];
export const predoniFiniti = (morti, totali) => totali > 0 && morti >= totali;
