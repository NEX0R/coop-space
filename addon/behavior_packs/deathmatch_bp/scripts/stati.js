// Logica pura del Deathmatch (nessuna API di Minecraft): si prova anche fuori dal gioco con scripts/prove-deathmatch.mjs.

export const STATO = Object.freeze({
  LOBBY: "LOBBY",
  MATCHMAKING: "MATCHMAKING",
  PREPARATION: "PREPARATION",
  ACTIVE_MATCH: "ACTIVE_MATCH",
  MATCH_END: "MATCH_END",
});

// Due modalità, come negli sparatutto: a squadre (Blu contro Rossi) o tutti contro tutti.
export const MODALITA = Object.freeze({
  squadre: { nome: "Deathmatch a squadre", breve: "Squadre" },
  tutti: { nome: "Tutti contro tutti", breve: "Tutti contro tutti" },
});
export const SQUADRE = Object.freeze({
  blu: { nome: "Blu", colore: "§9" },
  rossi: { nome: "Rossi", colore: "§c" },
});

// La partita parte quando almeno due giocatori sono in coda e tutti quelli nella hub sono in coda
// (oppure quando qualcuno preme "Avvia ora": allora basta avere almeno due giocatori in coda).
export function puoAvviare(codaIds, hubIds, matchAttiva = false, subito = false) {
  if (matchAttiva) return false;
  const coda = new Set(codaIds);
  if (coda.size < 2 || coda.size !== codaIds.length) return false;
  if (subito) return true;
  const hub = new Set(hubIds);
  return hub.size === coda.size && [...coda].every((id) => hub.has(id));
}

// Squadre equilibrate: a turno Blu, Rossi, Blu… (a squadre); a tutti contro tutti ognuno è la squadra di sé stesso.
// presente: false segna chi è uscito dal mondo a partita in corso (il punteggio resta, vedi dopoUscita).
export function assegnaSquadre(giocatori, modalita = "squadre") {
  return giocatori.map((g, i) => ({ ...g, presente: true, team: modalita === "tutti" ? `solo_${g.id}` : i % 2 === 0 ? "blu" : "rossi" }));
}

export function sonoAlleati(teamA, teamB) {
  return teamA !== undefined && teamA === teamB;
}

// Punteggi: a squadre la somma delle eliminazioni di ogni squadra; a tutti contro tutti quelle di ognuno.
export function punteggi(giocatori, modalita = "squadre") {
  const p = new Map();
  if (modalita === "squadre") for (const id of Object.keys(SQUADRE)) p.set(id, 0);
  for (const g of giocatori) p.set(g.team, (p.get(g.team) ?? 0) + (g.kills ?? 0));
  return p;
}

// Chi vince adesso: la squadra (o il giocatore) con più eliminazioni, "pareggio" se in testa sono più d'uno.
export function inTesta(giocatori, modalita = "squadre") {
  const p = [...punteggi(giocatori, modalita).entries()].sort((a, b) => b[1] - a[1]);
  if (!p.length || (p.length > 1 && p[0][1] === p[1][1])) return "pareggio";
  return p[0][0];
}

// Qualcuno ha raggiunto l'obiettivo? Dà la squadra vincente, oppure undefined.
export function obiettivoRaggiunto(giocatori, modalita, obiettivo) {
  for (const [team, punti] of punteggi(giocatori, modalita)) if (punti >= obiettivo) return team;
  return undefined;
}

// Obiettivo congelato: appena una squadra raggiunge l'obiettivo il vincitore è deciso e non cambia più,
// anche se un'altra eliminazione arriva prima che la partita si chiuda davvero.
export function vincitoreCongelato(giocatori, modalita, obiettivo, giaDeciso) {
  return giaDeciso ?? obiettivoRaggiunto(giocatori, modalita, obiettivo);
}

// La partita può continuare? A squadre servono tutte e due le squadre, a tutti contro tutti almeno due giocatori.
// Conta solo chi è presente nel mondo: chi è uscito resta in elenco con il suo punteggio, ma non tiene in piedi la partita.
export function squadreInGioco(giocatori, modalita = "squadre") {
  const team = new Set(giocatori.filter((g) => g.presente !== false).map((g) => g.team));
  return modalita === "squadre" ? team.has("blu") && team.has("rossi") : team.size >= 2;
}

// Chi resta vince per abbandono: a squadre la squadra con giocatori presenti se l'altra è vuota,
// a tutti contro tutti l'ultimo giocatore presente. undefined se la partita può continuare (o non resta nessuno).
export function vincitorePerAbbandono(giocatori, modalita = "squadre") {
  const presenti = giocatori.filter((g) => g.presente !== false);
  if (modalita === "squadre") {
    const team = new Set(presenti.map((g) => g.team));
    if (team.size === 1) return [...team][0];
    return undefined;
  }
  return presenti.length === 1 ? presenti[0].team : undefined;
}

// Un giocatore esce dal mondo a partita in corso: resta in elenco con presente: false e il punteggio conservato.
// Dà il nuovo elenco, se la partita può continuare e l'eventuale vincitore per abbandono (deciso esplicitamente,
// mai ricalcolato dal punteggio: chi stava vincendo ed esce non regala la vittoria a chi resta ultimo in classifica).
export function dopoUscita(giocatori, id, modalita = "squadre") {
  const nuovi = giocatori.map((g) => (g.id === id ? { ...g, presente: false } : g));
  return { giocatori: nuovi, continua: squadreInGioco(nuovi, modalita), vincitore: vincitorePerAbbandono(nuovi, modalita) };
}

// Lo stesso giocatore rientra durante la partita: torna presente nella sua squadra, punteggio conservato.
export function dopoRientro(giocatori, id) {
  return giocatori.map((g) => (g.id === id ? { ...g, presente: true } : g));
}

// Punto di rinascita: tra i punti possibili quello più lontano dal nemico più vicino (come negli sparatutto).
// punti: [{x,y,z}], nemici: [{x,y,z}]. Senza nemici, il primo punto.
export function sceltaRinascita(punti, nemici) {
  if (!punti.length) return undefined;
  if (!nemici.length) return punti[0];
  let migliore = punti[0], distanzaMigliore = -1;
  for (const p of punti) {
    const vicino = Math.min(...nemici.map((n) => (p.x - n.x) ** 2 + (p.y - n.y) ** 2 + (p.z - n.z) ** 2));
    if (vicino > distanzaMigliore) {
      distanzaMigliore = vicino;
      migliore = p;
    }
  }
  return migliore;
}

// Tempo in minuti e secondi per la barra in basso.
export const tempo = (secondi) => `${Math.floor(secondi / 60)}:${String(secondi % 60).padStart(2, "0")}`;

// Caricatore: quanti colpi restano dopo uno sparo e se serve ricaricare.
export function dopoSparo(colpi, capienza) {
  const restano = Math.max(0, Math.min(colpi, capienza) - 1);
  return { colpi: restano, ricarica: restano === 0 };
}

// Nella hub ci si può colpire solo corpo a corpo (machete o pugni), tra giocatori che sono nella hub e non costruiscono.
// Chi ha il menu aperto è immortale. attaccante e vittima: { inHub, costruisce, nelMenu }; causa: quella di Minecraft.
export function colpoNellaHub(causa, attaccante, vittima) {
  if (!vittima?.inHub || vittima.costruisce || vittima.nelMenu) return false;
  return causa === "entityAttack" && !!attaccante?.inHub && !attaccante.costruisce;
}
