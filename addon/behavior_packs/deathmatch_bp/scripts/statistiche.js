// Statistiche del Deathmatch: classifiche nel tabellone dei punteggi del mondo, ultima partita, tabellone della hub.
import { world, DisplaySlotId } from "@minecraft/server";
import { aggiornaCartello } from "./arena.js";

const NOMI = Object.freeze({
  dm_games: "Partite Deathmatch",
  dm_wins: "Vittorie Deathmatch",
  dm_losses: "Sconfitte Deathmatch",
  dm_draws: "Pareggi Deathmatch",
  dm_kills: "Eliminazioni Deathmatch",
});
const BARRA = "dm_round";

function obiettivo(id, nome = NOMI[id] ?? id) {
  try {
    return world.scoreboard.getObjective(id) ?? world.scoreboard.addObjective(id, nome);
  } catch {
    return undefined;
  }
}

export function inizializzaStatistiche() {
  for (const id of Object.keys(NOMI)) obiettivo(id);
  // Al caricamento del mondo non c'è nessuna partita in corso: via la barra laterale rimasta
  // da una partita interrotta chiudendo il mondo a metà.
  chiudiBarra();
}

// La barra a destra durante la partita: a squadre "Blu" e "Rossi", a tutti contro tutti un nome per giocatore.
export function mostraBarra(titolo, righe) {
  try {
    if (world.scoreboard.getObjective(BARRA)) world.scoreboard.removeObjective(BARRA);
    const ob = world.scoreboard.addObjective(BARRA, titolo);
    for (const [nome, punti] of righe) ob.setScore(nome, punti);
    world.scoreboard.setObjectiveAtDisplaySlot(DisplaySlotId.Sidebar, { objective: ob });
  } catch {
    // la barra non è indispensabile
  }
}
export function aggiornaBarra(nome, punti) {
  try {
    world.scoreboard.getObjective(BARRA)?.setScore(nome, punti);
  } catch {
    // niente
  }
}
export function chiudiBarra() {
  try {
    world.scoreboard.clearObjectiveAtDisplaySlot(DisplaySlotId.Sidebar);
    if (world.scoreboard.getObjective(BARRA)) world.scoreboard.removeObjective(BARRA);
  } catch {
    // niente
  }
}

const aggiungi = (chi, id, valore = 1) => {
  try {
    if (chi) obiettivo(id)?.addScore(chi, valore);
  } catch {
    // niente
  }
};

// righe: [{ player, kills, esito: "vittoria" | "sconfitta" | "pareggio" }] (player può essere già uscito)
export function registraPartita(righe) {
  for (const r of righe) {
    const chi = r.player?.isValid ? r.player : undefined;
    aggiungi(chi, "dm_games");
    aggiungi(chi, "dm_kills", r.kills);
    aggiungi(chi, r.esito === "vittoria" ? "dm_wins" : r.esito === "pareggio" ? "dm_draws" : "dm_losses");
  }
}

export function leggiUltimaPartita() {
  try {
    const raw = world.getDynamicProperty("coop:dm_ultima_partita");
    const d = typeof raw === "string" ? JSON.parse(raw) : undefined;
    return Array.isArray(d?.righe) ? d : undefined;
  } catch {
    return undefined;
  }
}

// dati: { modalita, mappa, righe: [{ nome, team, kills }], risultato }
export function salvaUltimaPartita(dati) {
  try {
    world.setDynamicProperty("coop:dm_ultima_partita", JSON.stringify(dati));
  } catch {
    // niente
  }
}

function classifica() {
  const giochi = obiettivo("dm_games");
  if (!giochi) return [];
  const punti = (id, p) => {
    try {
      return obiettivo(id)?.getScore(p) ?? 0;
    } catch {
      return 0;
    }
  };
  try {
    return giochi
      .getScores()
      .filter((r) => r.score > 0)
      .map(({ participant: p }) => ({
        nome: p.displayName,
        partite: punti("dm_games", p),
        vittorie: punti("dm_wins", p),
        sconfitte: punti("dm_losses", p),
        pareggi: punti("dm_draws", p),
        uccisioni: punti("dm_kills", p),
      }))
      .sort((a, b) => b.vittorie - a.vittorie || b.uccisioni - a.uccisioni || b.partite - a.partite || a.nome.localeCompare(b.nome));
  } catch {
    return [];
  }
}

function testoUltima(u) {
  if (!u) return "Nessuna partita ancora.";
  const righe = [...u.righe].sort((a, b) => b.kills - a.kills).map((r) => `${r.nome}: ${r.kills}`);
  return `${u.mappa ?? ""} · ${u.modalita ?? ""}\n${righe.join("\n")}\n${u.risultato}`;
}

export function testoStatistiche() {
  const c = classifica();
  const formatta = (r) => `${r.nome}: vittorie ${r.vittorie}, sconfitte ${r.sconfitte}, pareggi ${r.pareggi}, eliminazioni ${r.uccisioni}, partite ${r.partite}`;
  return [
    `§lULTIMA PARTITA§r\n${testoUltima(leggiUltimaPartita())}`,
    `§lCLASSIFICA§r\n${c.length ? c.slice(0, 10).map((r, i) => `${i + 1}. ${formatta(r)}`).join("\n") : "Nessun risultato."}`,
  ].join("\n\n");
}

// I primi due schermi del tabellone della hub (il terzo, "prossima partita", lo scrive partita.js).
// Il tabellone ha righe di 24 lettere fisse, una per colore: nome a sinistra, numeri allineati a destra.
export const colonne = (sinistra, ...numeri) => {
  const destra = numeri.map((n, i) => String(n).padStart(i === 0 ? 4 : 6)).join("");
  return String(sinistra).slice(0, 24 - destra.length).padEnd(24 - destra.length) + destra;
};

export function aggiornaTabellone() {
  const u = leggiUltimaPartita();
  const righe = u ? [...u.righe].sort((a, b) => b.kills - a.kills).slice(0, 5) : [];
  aggiornaCartello(
    0,
    u
      ? [
          "§eULTIMA PARTITA",
          `§7${u.mappa ?? ""}`,
          `§7${u.modalita ?? ""}`,
          ...righe.map((r) => `${r.team === "blu" ? "§9" : r.team === "rossi" ? "§c" : "§f"}${colonne(r.nome, r.kills)}`),
          `§e${u.risultato}`,
        ].join("\n")
      : "§eULTIMA PARTITA\n\n§7Ancora nessuna partita.\n§fEntra in coda dal\n§fMenu Deathmatch!",
  );
  const c = classifica().slice(0, 6);
  aggiornaCartello(
    1,
    c.length
      ? ["§bCLASSIFICA", `§7${colonne("GIOCATORE", "VITT", "ELIM")}`, ...c.map((r, i) => `${["§6", "§f", "§c"][i] ?? "§f"}${colonne(`${i + 1}. ${r.nome}`, r.vittorie, r.uccisioni)}`)].join("\n")
      : "§bCLASSIFICA\n\n§7Ancora vuota.",
  );
}
