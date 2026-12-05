// Eclissi Viola: regole pure (senza @minecraft/server), così le prove automatiche le controllano da sole.

// Un mondo è "nuovo" se, la prima volta che la mod lo vede, il tempo assoluto è sotto 1 minuto (1200 tick).
export const TICK_MONDO_NUOVO = 1200;
export function eMondoNuovo(tempoAssoluto) {
  return typeof tempoAssoluto === "number" && tempoAssoluto >= 0 && tempoAssoluto < TICK_MONDO_NUOVO;
}

// Piattaforma di prova del passo 2 (9x9): quale blocco va in ogni punto. Il centro è il segno
// che si controlla rientrando nel mondo (se manca, i blocchi messi dal codice non si sono salvati).
export const SEGNO_CENTRO = "minecraft:crying_obsidian";
export function bloccoPiattaforma(dx, dz) {
  if (dx === 0 && dz === 0) return SEGNO_CENTRO;
  if (Math.abs(dx) === 4 || Math.abs(dz) === 4) return "minecraft:bone_block";
  return (dx * 7 + dz * 13) % 5 === 0 ? "minecraft:nether_wart_block" : "minecraft:mud";
}
