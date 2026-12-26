// Eclissi Viola: i tipi di nemici, in un posto solo.
export const MUTATO = "coop:mutato";
export const SPUTATORE = "coop:sputatore";
export const STRISCIANTE = "coop:strisciante";
export const BOIA = "coop:boia_scarti";
// Tutti quelli che dormono nei gruppi, lasciano un corpo e si svegliano insieme.
export const MUTATI = [MUTATO, SPUTATORE, STRISCIANTE];
export const DEMONI = [...MUTATI, BOIA];

// Il corpo a terra ha l'aspetto di chi è morto: la proprietà coop:tipo è il posto in questo elenco (lo stesso
// ordine sta in render_controllers/corpo_mutato.render_controllers.json).
export const ASPETTO_CORPO = ["mutato", "bruto", "sentinella", "sputatore", "strisciante"];

const ENTITA = { sputatore: SPUTATORE, strisciante: STRISCIANTE, boia: BOIA };
export const entitaDi = (tipo) => ENTITA[tipo] ?? MUTATO;

// "mutato", "bruto", "sentinella", "sputatore", "strisciante" o "boia".
export function tipoDemone(entita) {
  const altro = Object.keys(ENTITA).find((t) => ENTITA[t] === entita.typeId);
  if (altro) return altro;
  const variante = entita.getComponent("minecraft:variant")?.value ?? 0;
  return variante === 1 ? "bruto" : variante === 2 ? "sentinella" : "mutato";
}
