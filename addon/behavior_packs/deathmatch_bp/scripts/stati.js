export const STATO = Object.freeze({
  LOBBY: "LOBBY",
  MATCHMAKING: "MATCHMAKING",
  CLASS_SELECTION: "CLASS_SELECTION",
  PREPARATION: "PREPARATION",
  ACTIVE_MATCH: "ACTIVE_MATCH",
  MATCH_END: "MATCH_END",
});

export function puoAvviare(queueIds, hubIds, matchAttiva = false) {
  if (matchAttiva || queueIds.length !== 2 || hubIds.length !== 2) return false;
  const coda = new Set(queueIds);
  const hub = new Set(hubIds);
  return coda.size === 2 && hub.size === 2 && [...coda].every((id) => hub.has(id));
}

export function risultatoTempo(killA, killB) {
  if (killA === killB) return "pareggio";
  return killA > killB ? "A" : "B";
}

export function risultatoObiettivo(killA, killB, obiettivo) {
  if (killA >= obiettivo) return "A";
  if (killB >= obiettivo) return "B";
  return undefined;
}

export function assegnaSquadre(giocatori) {
  return giocatori.map((giocatore, indice) => ({ ...giocatore, team: indice % 2 === 0 ? "A" : "B" }));
}

export function sonoAlleati(teamA, teamB) {
  return teamA === teamB;
}
