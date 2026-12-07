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

// Regola 12: lungo il vicolo un'ondata ogni 30 blocchi, da 3 a 8 Mutati, mai più di 12 vivi insieme.
export const ONDATE = [30, 60, 90, 120, 150, 180].map((z, i) => ({ z, mutati: 3 + i }));
export const MAX_MUTATI = 12;

// Quale ondata parte con il giocatore a `z` che ne ha già superate `superate` (-1 = nessuna).
export function ondataDaFarPartire(z, superate) {
  const n = Number(superate) || 0;
  return n < ONDATE.length && z >= ONDATE[n].z ? n : -1;
}

// Quanti Mutati far comparire adesso: quelli che mancano all'ondata, senza superare il tetto.
export function mutatiDaFare(rimasti, viviOra) {
  return Math.max(0, Math.min(rimasti, MAX_MUTATI - viviOra));
}

// Dove riprende chi ha superato `superate` ondate: la z del punto dell'ultima (null = la partenza).
export function zRipresa(superate) {
  const n = Math.min(Number(superate) || 0, ONDATE.length);
  return n > 0 ? ONDATE[n - 1].z : null;
}
