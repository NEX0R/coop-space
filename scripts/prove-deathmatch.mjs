import assert from "node:assert/strict";
import { assegnaSquadre, puoAvviare, risultatoObiettivo, risultatoTempo, sonoAlleati, STATO } from "../addon/behavior_packs/deathmatch_bp/scripts/stati.js";

const controlli = [
  ["stati", () => STATO.LOBBY === "LOBBY" && STATO.MATCHMAKING === "MATCHMAKING" && STATO.CLASS_SELECTION === "CLASS_SELECTION" && STATO.PREPARATION === "PREPARATION" && STATO.ACTIVE_MATCH === "ACTIVE_MATCH" && STATO.MATCH_END === "MATCH_END"],
  ["matchmaking 1v1", () => puoAvviare(["a", "b"], ["a", "b"]) && !puoAvviare(["a"], ["a"]) && !puoAvviare(["a", "b"], ["a", "b", "c"]) && !puoAvviare(["a", "a"], ["a", "b"]) && !puoAvviare(["a", "b"], ["a", "b"], true)],
  ["squadre estendibili", () => {
    const risultato = assegnaSquadre([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }]);
    return risultato.map((p) => p.team).join("") === "ABAB" && sonoAlleati("A", "A") && !sonoAlleati("A", "B");
  }],
  ["obiettivo", () => risultatoObiettivo(9, 8, 10) === undefined && risultatoObiettivo(10, 8, 10) === "A" && risultatoObiettivo(6, 10, 10) === "B"],
  ["timer e pareggio", () => risultatoTempo(7, 4) === "A" && risultatoTempo(4, 7) === "B" && risultatoTempo(4, 4) === "pareggio"],
];

let errori = 0;
for (const [nome, controlla] of controlli) {
  try {
    assert.equal(controlla(), true);
    console.log(`PASS ${nome}`);
  } catch (errore) {
    errori++;
    console.error(`FAIL ${nome}: ${errore.message}`);
  }
}
if (errori) process.exitCode = 1;
