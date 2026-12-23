// Eclissi Viola: regole pure (senza @minecraft/server), così le prove automatiche le controllano da sole.

// Un mondo è "nuovo" se, la prima volta che la mod lo vede, il tempo assoluto è sotto 1 minuto (1200 tick).
export const TICK_MONDO_NUOVO = 1200;
export function eMondoNuovo(tempoAssoluto) {
  return typeof tempoAssoluto === "number" && tempoAssoluto >= 0 && tempoAssoluto < TICK_MONDO_NUOVO;
}

// Regola 12 (cambiata il 09/12): lungo il sentiero 6 gruppi di Mutati già al loro posto, che dormono finché un
// giocatore non arriva a DISTANZA_SVEGLIA blocchi o li colpisce. In tutto 20 (prima le ondate erano 33).
// Regola 20 (23/12): s = progresso lungo il sentiero (discarica_dati.js), non più la z. Due gruppi nel vicolo
// delle ossa, uno in cima al vicolo, uno sulla rampa della fossa, due nella gola delle costole (prima e dopo
// il ponte: chi cade dal ponte riparte da quello prima).
export const GRUPPI = [
  { s: 30, mutati: 2 },
  { s: 68, mutati: 3 },
  { s: 112, mutati: 3 },
  { s: 160, mutati: 4 },
  { s: 228, mutati: 4 },
  { s: 285, mutati: 4 },
];
export const DISTANZA_SVEGLIA = 10;

// Punti di ripresa: uno per gruppo (al suo progresso). Dove riprende chi è arrivato fino al progresso `s`
// (null = il cumulo della partenza).
export function sRipresa(s) {
  let r = null;
  for (const g of GRUPPI) if (Number(s) >= g.s) r = g.s;
  return r;
}

// Regola 16 (09/12): il Boia boss ha 60 di vita, 30 in più per ogni altro giocatore nel prologo (al massimo 4).
export function giocatoriBoss(quanti) {
  return Math.max(1, Math.min(4, Math.floor(Number(quanti) || 1)));
}
export const vitaBoss = (quanti) => 60 + 30 * (giocatoriBoss(quanti) - 1);

// Regola 19 (23/12): due tecniche per arma, tasto Usa e Shift + tasto Usa. La ricarica è dell'arma: dopo una
// tecnica, tutte e due aspettano (si vede la barra sull'oggetto). Tempi in tick (20 al secondo).
export const TECNICHE = {
  "coop:braccio_spada": { normale: { nome: "affondo", ricarica: 60 }, shift: { nome: "turbine", ricarica: 120 } },
  "coop:mannaia_boia": { normale: { nome: "schianto", ricarica: 100 }, shift: { nome: "esecuzione", ricarica: 160 } },
};
export function tecnicaPer(idArma, accovacciato) {
  const t = TECNICHE[idArma];
  return t ? (accovacciato ? t.shift : t.normale) : undefined;
}
// Categoria della ricarica (la stessa di "minecraft:cooldown" nel file dell'oggetto).
export const categoriaRicarica = (idArma) => idArma.replace(":", "_");

// Chi prende danno dalle tecniche: mai i giocatori, gli oggetti a terra, i cadaveri, i proiettili.
const MAI_BERSAGLIO = new Set(["minecraft:player", "minecraft:item", "minecraft:xp_orb", "minecraft:arrow", "coop:cadavere_braccio"]);
export const eBersaglio = (idTipo) => typeof idTipo === "string" && !MAI_BERSAGLIO.has(idTipo);

export const DANNO = { affondo: 7, turbine: 5, schianto: 6, esecuzione: 12 };
// Esecuzione: il triplo su chi ha meno di un terzo della vita.
export function dannoEsecuzione(vita, vitaMassima) {
  return vitaMassima > 0 && vita < vitaMassima / 3 ? DANNO.esecuzione * 3 : DANNO.esecuzione;
}
