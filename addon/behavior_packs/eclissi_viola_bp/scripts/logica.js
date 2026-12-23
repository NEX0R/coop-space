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
// Regola 26 (23/12 pomeriggio): 46 nemici. Sul sentiero altri 4 gruppi (cunicoli e cimitero); 3 gruppi stanno
// sulle strade alternative (`via`: 0 = altura, 1 = vicolo laterale) e si possono evitare. `mutati` = quanti in
// tutto nel gruppo; di questi `sentinelle` (camminano e vedono a 8 blocchi) e `bruti` (grossi, 40 di vita).
export const GRUPPI = [
  { s: 30, mutati: 2 },
  { s: 68, mutati: 3 },
  { s: 112, mutati: 3 },
  { s: 160, mutati: 4 },
  { s: 228, mutati: 4 },
  { s: 285, mutati: 4 },
  { s: 340, mutati: 4, bruti: 1 },
  { s: 385, mutati: 4 },
  { s: 425, mutati: 4, bruti: 1 },
  { s: 452, mutati: 5, bruti: 1, sentinelle: 1 },
  { s: 30, mutati: 3, bruti: 1, via: 1 },
  { s: 40, mutati: 3, sentinelle: 1, via: 0 },
  { s: 80, mutati: 3, bruti: 1, sentinelle: 1, via: 0 },
];
// Che tipo è il Mutato numero k del gruppo: prima le sentinelle, poi i bruti, poi i Mutati normali.
export function tipoNelGruppo(g, k) {
  const sent = g.sentinelle ?? 0;
  if (k < sent) return "sentinella";
  if (k < sent + (g.bruti ?? 0)) return "bruto";
  return "mutato";
}
export const DISTANZA_SVEGLIA = 10;

// Punti di ripresa: uno per gruppo (al suo progresso). Dove riprende chi è arrivato fino al progresso `s`
// (null = il cumulo della partenza).
export function sRipresa(s) {
  let r = null;
  for (const g of GRUPPI) if (g.via === undefined && Number(s) >= g.s) r = g.s;
  return r;
}

// Regola 28 (23/12, prima regola 16): il Boia boss ha 120 di vita, 40 in più per ogni altro giocatore nel
// prologo (al massimo 4). Sotto metà vita si arrabbia.
export function giocatoriBoss(quanti) {
  return Math.max(1, Math.min(4, Math.floor(Number(quanti) || 1)));
}
export const vitaBoss = (quanti) => 120 + 40 * (giocatoriBoss(quanti) - 1);
export const DANNO_BOIA = 8;
export const arrabbiato = (vita, vitaMassima) => vitaMassima > 0 && vita <= vitaMassima / 2;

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
const MAI_BERSAGLIO = new Set(["minecraft:player", "minecraft:item", "minecraft:xp_orb", "minecraft:arrow", "coop:cadavere_braccio", "coop:corpo_mutato"]);
export const eBersaglio = (idTipo) => typeof idTipo === "string" && !MAI_BERSAGLIO.has(idTipo);

export const DANNO = { affondo: 7, turbine: 5, schianto: 6, esecuzione: 12 };
// Esecuzione: il triplo su chi ha meno di un terzo della vita.
export function dannoEsecuzione(vita, vitaMassima) {
  return vitaMassima > 0 && vita < vitaMassima / 3 ? DANNO.esecuzione * 3 : DANNO.esecuzione;
}

// ---------------------------------------------------------------------------------------------
// Regole 22-24 (23/12 pomeriggio): Sangue, livelli e statistiche, come in un Souls.
// ---------------------------------------------------------------------------------------------
const limita = (n, min, max) => Math.max(min, Math.min(max, Math.floor(Number(n) || 0)));

// Quanto Sangue dà ogni corpo assorbito.
export const SANGUE_DA = { mutato: 1, bruto: 3, sentinella: 1, cadavere: 1, boia: 15 };

// Le statistiche e il loro livello massimo. Vigore: +2 cuori a livello (l'effetto Salute aumentata va a passi
// di 2 cuori: niente API stabile per la vita massima), 5 livelli = +10 cuori.
export const STATISTICHE = { vigore: 5, forza: 5, rapidita: 10, concentrazione: 10 };
export const NOMI_STATISTICHE = Object.keys(STATISTICHE);

// Il prossimo livello costa 5 Sangue, poi 6, 7... (contano tutti i livelli già presi).
export const costoLivello = (livelliPresi) => 5 + limita(livelliPresi, 0, 1000);
export const livelliPresi = (livelli = {}) => NOMI_STATISTICHE.reduce((t, n) => t + limita(livelli[n], 0, STATISTICHE[n]), 0);

// Rapidità: velocità ×(1 + 0,3 a livello): al 10 è 4 volte. Concentrazione: ricarica −6% a livello (−60%).
export const VELOCITA_BASE = 0.1; // il movimento normale del giocatore
export const fattoreVelocita = (l) => 1 + 0.3 * limita(l, 0, STATISTICHE.rapidita);
export const ricaricaCon = (tick, l) => Math.max(1, Math.round(tick * (1 - 0.06 * limita(l, 0, STATISTICHE.concentrazione))));
// Forza: +1 di danno a livello. Vigore: amplificatore dell'effetto Salute aumentata (-1 = nessun effetto).
export const dannoForza = (l) => limita(l, 0, STATISTICHE.forza);
export const amplificatoreVigore = (l) => limita(l, 0, STATISTICHE.vigore) - 1;

// Stato di un giocatore: { sangue, punti (liberi, dagli angoli nascosti), livelli: { vigore, ... } }.
export function statoPulito(s) {
  const livelli = {};
  for (const n of NOMI_STATISTICHE) livelli[n] = limita(s?.livelli?.[n], 0, STATISTICHE[n]);
  return { sangue: limita(s?.sangue, 0, 1e9), punti: limita(s?.punti, 0, 1000), livelli };
}

// Compra un livello di `nome`: prima con un punto libero, se no con il Sangue. Restituisce il nuovo stato, o
// { errore: "massimo" | "sangue" | "nome" }.
export function compra(stato, nome) {
  const s = statoPulito(stato);
  if (!(nome in STATISTICHE)) return { errore: "nome" };
  if (s.livelli[nome] >= STATISTICHE[nome]) return { errore: "massimo" };
  if (s.punti > 0) s.punti--;
  else {
    const costo = costoLivello(livelliPresi(s.livelli));
    if (s.sangue < costo) return { errore: "sangue" };
    s.sangue -= costo;
  }
  s.livelli[nome]++;
  return s;
}

// Regola 23: morendo, il Sangue non speso resta a terra (la macchia); quella di prima, se c'era, è persa.
export function allaMorte(stato, dove) {
  const s = statoPulito(stato);
  const macchia = s.sangue > 0 ? { x: dove.x, y: dove.y, z: dove.z, q: s.sangue } : null;
  s.sangue = 0;
  return { stato: s, macchia };
}
export const DISTANZA_MACCHIA = 1.8;

// Regola 27: accovacciati, i Mutati che dormono si svegliano solo entro 4 blocchi. Le Sentinelle vedono a 8,
// accovacciati o no. Colpo da accovacciati a uno che dorme: danno triplo, e il gruppo non si sveglia.
export const DISTANZA_SVEGLIA_ACCOVACCIATO = 4;
export const DISTANZA_SENTINELLA = 8;
export const distanzaSveglia = (accovacciato, sentinella = false) => (sentinella ? DISTANZA_SENTINELLA : accovacciato ? DISTANZA_SVEGLIA_ACCOVACCIATO : DISTANZA_SVEGLIA);
export const MOLTIPLICATORE_SILENZIOSO = 3;

// Regola 29 (23/12 sera): con il Grumo di sangue (tasto Usa) si paga Sangue per rigenerare la vita: 3 Sangue
// = 6 di vita (3 cuori), una volta ogni 2 secondi. Non si paga se la vita è già piena.
export const COSTO_CURA = 3;
export const CURA = 6;
export const RICARICA_CURA = 40;
export function cura(stato, vita, vitaMassima) {
  const s = statoPulito(stato);
  if (vita >= vitaMassima) return { errore: "pieno" };
  if (s.sangue < COSTO_CURA) return { errore: "poco" };
  s.sangue -= COSTO_CURA;
  return { stato: s, vita: Math.min(vitaMassima, vita + CURA) };
}
