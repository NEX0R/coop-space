// Eclissi Viola: regole pure (senza @minecraft/server), così le prove automatiche le controllano da sole.

// Un mondo è "nuovo" se, la prima volta che la mod lo vede, il tempo assoluto è sotto 1 minuto (1200 tick).
export const TICK_MONDO_NUOVO = 1200;
export function eMondoNuovo(tempoAssoluto) {
  return typeof tempoAssoluto === "number" && tempoAssoluto >= 0 && tempoAssoluto < TICK_MONDO_NUOVO;
}

// Regola 12 (cambiata il 09/12): lungo il vicolo 6 gruppi di Mutati già al loro posto, che dormono finché un
// giocatore non arriva a DISTANZA_SVEGLIA blocchi o li colpisce. In tutto 20 (prima le ondate erano 33).
export const GRUPPI = [
  { z: 30, mutati: 2 },
  { z: 60, mutati: 3 },
  { z: 90, mutati: 3 },
  { z: 120, mutati: 4 },
  { z: 150, mutati: 4 },
  { z: 180, mutati: 4 },
];
export const DISTANZA_SVEGLIA = 10;

// Punti di ripresa: uno ogni 30 blocchi di vicolo (le z dei gruppi). Dove riprende chi è arrivato fino a `z`
// (null = il cumulo della partenza).
export function zRipresa(z) {
  let r = null;
  for (const g of GRUPPI) if (Number(z) >= g.z) r = g.z;
  return r;
}

// Regola 16 (09/12): il Boia boss ha 60 di vita, 30 in più per ogni altro giocatore nel prologo (al massimo 4).
export function giocatoriBoss(quanti) {
  return Math.max(1, Math.min(4, Math.floor(Number(quanti) || 1)));
}
export const vitaBoss = (quanti) => 60 + 30 * (giocatoriBoss(quanti) - 1);
