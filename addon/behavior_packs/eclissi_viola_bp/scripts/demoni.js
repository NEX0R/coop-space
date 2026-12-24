// Eclissi Viola: i tipi di nemici, in un posto solo.
export const MUTATO = "coop:mutato";
export const SPUTATORE = "coop:sputatore";
export const STRISCIANTE = "coop:strisciante";
export const BOIA = "coop:boia_scarti";
// Tutti quelli che dormono nei gruppi, lasciano un corpo e si svegliano insieme.
export const MUTATI = [MUTATO, SPUTATORE, STRISCIANTE];
export const DEMONI = [...MUTATI, BOIA];

const ENTITA = { sputatore: SPUTATORE, strisciante: STRISCIANTE, boia: BOIA };
export const entitaDi = (tipo) => ENTITA[tipo] ?? MUTATO;

// "mutato", "bruto", "sentinella", "sputatore", "strisciante" o "boia".
export function tipoDemone(entita) {
  const altro = Object.keys(ENTITA).find((t) => ENTITA[t] === entita.typeId);
  if (altro) return altro;
  const variante = entita.getComponent("minecraft:variant")?.value ?? 0;
  return variante === 1 ? "bruto" : variante === 2 ? "sentinella" : "mutato";
}
