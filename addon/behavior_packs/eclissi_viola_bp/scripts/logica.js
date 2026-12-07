// Eclissi Viola: regole pure (senza @minecraft/server), così le prove automatiche le controllano da sole.

// Un mondo è "nuovo" se, la prima volta che la mod lo vede, il tempo assoluto è sotto 1 minuto (1200 tick).
export const TICK_MONDO_NUOVO = 1200;
export function eMondoNuovo(tempoAssoluto) {
  return typeof tempoAssoluto === "number" && tempoAssoluto >= 0 && tempoAssoluto < TICK_MONDO_NUOVO;
}

// Nella Discarica non si muore: un colpo può lasciare al massimo a 1 di vita (mezzo cuore).
// Restituisce il danno da applicare davvero (0 = colpo annullato).
export function dannoConsentito(vita, danno) {
  if (!(vita > 0) || !(danno > 0)) return 0;
  return Math.max(0, Math.min(danno, vita - 1));
}
