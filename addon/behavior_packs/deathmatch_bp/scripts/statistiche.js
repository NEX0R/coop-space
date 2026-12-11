import { world, DisplaySlotId } from "@minecraft/server";
import { aggiornaCartello } from "./arena.js";

const NOMI = Object.freeze({
  dm_games: "Partite Deathmatch",
  dm_wins: "Vittorie Deathmatch",
  dm_losses: "Sconfitte Deathmatch",
  dm_draws: "Pareggi Deathmatch",
  dm_kills: "Eliminazioni Deathmatch",
  all_games: "Partite totali",
  all_wins: "Vittorie totali",
  all_losses: "Sconfitte totali",
  all_draws: "Pareggi totali",
  all_kills: "Eliminazioni totali",
  dm_round: "Deathmatch 1v1",
});

function obiettivo(id) {
  try {
    return world.scoreboard.getObjective(id) ?? world.scoreboard.addObjective(id, NOMI[id] ?? id);
  } catch {
    return undefined;
  }
}

function punteggio(id, identita) {
  try {
    return obiettivo(id)?.getScore(identita) ?? 0;
  } catch {
    return 0;
  }
}

export function inizializzaStatistiche() {
  for (const id of Object.keys(NOMI)) obiettivo(id);
}

export function azzeraRound(giocatori) {
  const ob = obiettivo("dm_round");
  try {
    world.scoreboard.setObjectiveAtDisplaySlot(DisplaySlotId.Sidebar, { objective: ob });
  } catch {}
  for (const g of giocatori) {
    if (g.identita) {
      try { ob?.setScore(g.identita, 0); } catch {}
    }
  }
}

export function aggiornaRound(giocatore, uccisioni) {
  try {
    if (giocatore.identita) obiettivo("dm_round")?.setScore(giocatore.identita, uccisioni);
  } catch {}
}

export function chiudiRound() {
  try { world.scoreboard.clearObjectiveAtDisplaySlot(DisplaySlotId.Sidebar); } catch {}
}

function aggiorna(identita, id, valore = 1) {
  if (!identita) return;
  try { obiettivo(id)?.addScore(identita, valore); } catch {}
}

export function registraPartita(giocatori, esito, vincitore) {
  for (const g of giocatori) {
    aggiorna(g.identita, "dm_games");
    aggiorna(g.identita, "all_games");
    aggiorna(g.identita, "dm_kills", g.kills);
    aggiorna(g.identita, "all_kills", g.kills);
    if (esito === "pareggio") {
      aggiorna(g.identita, "dm_draws");
      aggiorna(g.identita, "all_draws");
    } else if (g.id === vincitore) {
      aggiorna(g.identita, "dm_wins");
      aggiorna(g.identita, "all_wins");
    } else {
      aggiorna(g.identita, "dm_losses");
      aggiorna(g.identita, "all_losses");
    }
  }
}

export function leggiUltimaPartita() {
  try {
    const raw = world.getDynamicProperty("coop:dm_ultima_partita");
    return typeof raw === "string" ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

export function salvaUltimaPartita(dati) {
  try { world.setDynamicProperty("coop:dm_ultima_partita", JSON.stringify(dati)); } catch {}
}

function classifica(gruppo = "dm") {
  const giochi = obiettivo(`${gruppo}_games`);
  if (!giochi) return [];
  let righe = [];
  try {
    righe = giochi.getScores()
      .filter((r) => r.score > 0)
      .map(({ participant }) => ({
        nome: participant.displayName,
        partite: punteggio(`${gruppo}_games`, participant),
        vittorie: punteggio(`${gruppo}_wins`, participant),
        sconfitte: punteggio(`${gruppo}_losses`, participant),
        pareggi: punteggio(`${gruppo}_draws`, participant),
        uccisioni: punteggio(`${gruppo}_kills`, participant),
      }))
      .sort((a, b) => b.vittorie - a.vittorie || b.uccisioni - a.uccisioni || b.partite - a.partite || a.nome.localeCompare(b.nome));
  } catch {}
  return righe;
}

export function testoStatistiche() {
  const ultima = leggiUltimaPartita();
  const ultimaTesto = !ultima
    ? "Nessuna partita ancora."
    : `${ultima.a.nome} (${ultima.a.kills}) vs ${ultima.b.nome} (${ultima.b.kills})\n${ultima.risultato}`;
  const formatta = (r) => `${r.nome}: V ${r.vittorie}, S ${r.sconfitte}, P ${r.pareggi}, K ${r.uccisioni}, G ${r.partite}`;
  const generale = classifica("all");
  const modalita = classifica("dm");
  return [
    `ULTIMA PARTITA\n${ultimaTesto}`,
    `CLASSIFICA GENERALE\n${generale.length ? generale.slice(0, 10).map((r, i) => `${i + 1}. ${formatta(r)}`).join("\n") : "Nessun risultato."}`,
    `DEATHMATCH\n${modalita.length ? modalita.slice(0, 10).map((r, i) => `${i + 1}. ${formatta(r)}`).join("\n") : "Nessun risultato."}`,
  ].join("\n\n");
}

function breve(nome, max = 14) {
  const n = String(nome ?? "Giocatore");
  return n.length > max ? `${n.slice(0, max - 1)}…` : n;
}

export function aggiornaTabellone() {
  const ultima = leggiUltimaPartita();
  aggiornaCartello(0, ultima
    ? `§lULTIMA PARTITA\nA: ${breve(ultima.a.nome)} K${ultima.a.kills}\nB: ${breve(ultima.b.nome)} K${ultima.b.kills}\n${breve(ultima.risultato, 18)}`
    : "§lULTIMA PARTITA\nNessun risultato\n\nTocca: classifica");

  const generale = classifica("all");
  const dm = classifica("dm");
  for (let i = 0; i < 2; i++) {
    const g = generale[i];
    const m = dm[i];
    aggiornaCartello(i + 1, g
      ? `§lGENERALE #${i + 1}\n${breve(g.nome)}\nV${g.vittorie} S${g.sconfitte} P${g.pareggi}\nK${g.uccisioni} G${g.partite}`
      : `§lGENERALE #${i + 1}\nNessun risultato\n\n`);
    aggiornaCartello(i + 3, m
      ? `§lDEATHMATCH #${i + 1}\n${breve(m.nome)}\nV${m.vittorie} S${m.sconfitte} P${m.pareggi}\nK${m.uccisioni} G${m.partite}`
      : `§lDEATHMATCH #${i + 1}\nNessun risultato\n\n`);
  }
}
