// Terra Bruciata: regole pure (senza @minecraft/server), così le prove automatiche le controllano da sole.
// Storia: progetti/terra-bruciata/documento-di-gioco.md. Regole numerate: progetti/terra-bruciata/piano-prologo.md.

// Regola 4: un mondo è "nuovo" se, la prima volta che la mod lo vede, il tempo assoluto è sotto 1 minuto.
export const TICK_MONDO_NUOVO = 1200;
export function eMondoNuovo(tempoAssoluto) {
  return typeof tempoAssoluto === "number" && tempoAssoluto >= 0 && tempoAssoluto < TICK_MONDO_NUOVO;
}
