import { system } from "@minecraft/server";
import { puoAvviare, risultatoTempo, STATO } from "./stati.js";

function prova(nome, verifica) {
  try {
    if (!verifica()) throw new Error("condizione non verificata");
    console.warn(`COOP-TEST deathmatch_${nome} OK`);
  } catch (errore) {
    console.error(`COOP-TEST deathmatch_${nome} FALLITO: ${errore.message}`);
  }
}

system.afterEvents.scriptEventReceive.subscribe((event) => {
  if (event.id !== "coop:autotest") return;
  prova("stati", () => STATO.LOBBY === "LOBBY" && STATO.PREPARATION === "PREPARATION" && STATO.MATCH_END === "MATCH_END");
  prova("matchmaking", () => puoAvviare(["a", "b"], ["a", "b"]) && !puoAvviare(["a", "b"], ["a", "b", "c"]) && !puoAvviare(["a"], ["a"]));
  prova("squadre", () => !puoAvviare(["a", "a"], ["a", "b"]));
  prova("obiettivo", () => risultatoTempo(7, 4) === "A" && risultatoTempo(3, 5) === "B");
  prova("pareggio", () => risultatoTempo(4, 4) === "pareggio");
  console.warn("COOP-TEST FINE Deathmatch");
});
