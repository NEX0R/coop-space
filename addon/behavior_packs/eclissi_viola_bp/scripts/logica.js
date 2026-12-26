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
// tutto nel gruppo (53 dal 24/12, regola 39); di questi `sentinelle` (camminano e vedono a 8 blocchi) e `bruti` (grossi, 40 di vita).
export const GRUPPI = [
  { s: 30, mutati: 2 },
  { s: 68, mutati: 3 },
  { s: 112, mutati: 3 },
  { s: 160, mutati: 4 },
  { s: 228, mutati: 4 },
  { s: 285, mutati: 5, striscianti: 2 },
  { s: 340, mutati: 6, bruti: 1, striscianti: 3 },
  { s: 385, mutati: 5, sputatori: 1 },
  { s: 425, mutati: 5, bruti: 1, sputatori: 1 },
  { s: 452, mutati: 6, bruti: 1, sentinelle: 1, sputatori: 1 },
  { s: 30, mutati: 3, bruti: 1, via: 1 },
  { s: 40, mutati: 3, sentinelle: 1, via: 0 },
  { s: 80, mutati: 4, bruti: 1, sentinelle: 1, sputatori: 1, via: 0 },
];
// Che tipo è il nemico numero k del gruppo: sentinelle, bruti, sputatori, striscianti, poi i Mutati normali.
export function tipoNelGruppo(g, k) {
  let fino = 0;
  for (const [quanti, tipo] of [[g.sentinelle, "sentinella"], [g.bruti, "bruto"], [g.sputatori, "sputatore"], [g.striscianti, "strisciante"]]) {
    fino += quanti ?? 0;
    if (k < fino) return tipo;
  }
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
const MAI_BERSAGLIO = new Set(["minecraft:player", "minecraft:item", "minecraft:xp_orb", "minecraft:arrow", "coop:cadavere_braccio", "coop:corpo_mutato", "coop:custode", "coop:scheggia_ossa"]);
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

export const LIVELLO_ARMA_MAX = 5; // regola 37
export const NUM_RICORDI = 8; // regola 38

// Quanto Sangue dà ogni corpo assorbito.
export const SANGUE_DA = { mutato: 1, bruto: 3, sentinella: 1, sputatore: 2, strisciante: 1, cadavere: 1, boia: 15 };
// Regola 50: quanti punti fame dà assorbirlo, secondo il grado del demone (20 = barra piena, 2 = una coscia).
export const FAME_DA = { cadavere: 1, strisciante: 1, mutato: 2, sentinella: 3, sputatore: 3, bruto: 6, boia: 20 };
// Assorbendo: la fame sale fino al massimo; la sazietà (la riserva nascosta) di metà, mai oltre la fame.
export function sfama(fame, sazieta, tipo, massimo = 20) {
  const punti = FAME_DA[tipo] ?? 0;
  const nuova = Math.min(massimo, fame + punti);
  return { fame: nuova, sazieta: Math.max(sazieta, Math.min(nuova, sazieta + punti / 2)), presi: Math.ceil(nuova - fame) };
}

// Le statistiche e il loro livello massimo. Vigore: +2 cuori a livello (l'effetto Salute aumentata va a passi
// di 2 cuori: niente API stabile per la vita massima), 5 livelli = +10 cuori.
export const STATISTICHE = { vigore: 5, forza: 5, rapidita: 10, concentrazione: 10, sete: 5, avidita: 5 };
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

// Stato di un giocatore: { sangue, resto (decimi di Sangue dell'Avidità), punti (liberi, dagli angoli nascosti),
// livelli: { vigore, ... }, armi: { id: livello alla Fucina }, ricordi: [numeri trovati] }.
export function statoPulito(s) {
  const livelli = {};
  for (const n of NOMI_STATISTICHE) livelli[n] = limita(s?.livelli?.[n], 0, STATISTICHE[n]);
  const armi = {};
  for (const id of Object.keys(TECNICHE)) if (limita(s?.armi?.[id], 0, LIVELLO_ARMA_MAX) > 0) armi[id] = limita(s.armi[id], 0, LIVELLO_ARMA_MAX);
  const resto = Number(s?.resto) > 0 && Number(s.resto) < 1 ? Math.round(Number(s.resto) * 10) / 10 : 0;
  const ricordi = Array.isArray(s?.ricordi) ? [...new Set(s.ricordi.filter((n) => Number.isInteger(n) && n >= 0 && n < NUM_RICORDI))].sort((a, b) => a - b) : [];
  return { sangue: limita(s?.sangue, 0, 1e9), resto, punti: limita(s?.punti, 0, 1000), livelli, armi, ricordi };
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

// Regola 31: tutto il danno in più sta nel colpo stesso (arma + Forza + livello dell'arma), il triplo se silenzioso.
export const dannoFinale = (base, forza, arma, silenzioso) => (base + dannoForza(forza) + limita(arma, 0, LIVELLO_ARMA_MAX)) * (silenzioso ? MOLTIPLICATORE_SILENZIOSO : 1);
// Regola 33. Sete: vita ripresa a ogni colpo. Avidità: +20% di Sangue dai corpi a livello; `resto` = i decimi.
export const curaSete = (l) => 0.5 * limita(l, 0, STATISTICHE.sete);
export function bottino(quanto, l, resto = 0, frenesia = false) {
  const decimi = Math.round(quanto * (frenesia ? 2 : 1) * (10 + 2 * limita(l, 0, STATISTICHE.avidita)) + resto * 10);
  return { quanto: Math.floor(decimi / 10), resto: (decimi % 10) / 10 };
}

// Regola 37: la Fucina porta un'arma al livello dopo: 10 Sangue, poi 15, 20, 25, 30.
export const costoArma = (l) => 10 + 5 * limita(l, 0, LIVELLO_ARMA_MAX);
export function potenzia(stato, id) {
  const s = statoPulito(stato);
  if (!(id in TECNICHE)) return { errore: "arma" };
  const l = s.armi[id] ?? 0;
  if (l >= LIVELLO_ARMA_MAX) return { errore: "massimo" };
  if (s.sangue < costoArma(l)) return { errore: "sangue" };
  s.sangue -= costoArma(l);
  s.armi[id] = l + 1;
  return s;
}

// Regola 38: un Ricordo trovato: 2 Sangue; con l'ultimo, 3 punti liberi. null = l'aveva già.
export const SANGUE_RICORDO = 2;
export const PUNTI_RICORDI = 3;
export function trovaRicordo(stato, n) {
  const s = statoPulito(stato);
  if (s.ricordi.includes(n)) return null;
  const nuovo = statoPulito({ ...s, sangue: s.sangue + SANGUE_RICORDO, ricordi: [...s.ricordi, n] });
  if (nuovo.ricordi.length === s.ricordi.length) return null; // numero che non esiste
  const tutti = nuovo.ricordi.length === NUM_RICORDI;
  if (tutti) nuovo.punti += PUNTI_RICORDI;
  return { stato: nuovo, tutti };
}

// Regola 32: la Frenesia. Stato: { q: carica 0-99, ultima: tick dell'ultima uccisione, finoA: tick in cui finisce }.
export const CARICA_FRENESIA = { mutato: 20, sentinella: 20, sputatore: 20, strisciante: 12, bruto: 40, boia: 100 };
export const DURATA_FRENESIA = 200;
const ATTESA_FRENESIA = 100; // senza uccidere per tanti tick, la barra comincia a svuotarsi
export const attiva = (f, ora) => (f?.finoA ?? 0) > ora;
export function dopoUccisione(f, tipo, ora) {
  if (attiva(f, ora)) return { q: 0, ultima: ora, finoA: Math.min(ora + DURATA_FRENESIA, f.finoA + 20) };
  const q = (f?.q ?? 0) + (CARICA_FRENESIA[tipo] ?? 0);
  return q >= 100 ? { q: 0, ultima: ora, finoA: ora + DURATA_FRENESIA } : { q, ultima: ora, finoA: 0 };
}
// Ogni mezzo secondo.
export const colTempo = (f, ora) => (attiva(f, ora) || ora - f.ultima <= ATTESA_FRENESIA ? f : { ...f, q: Math.max(0, f.q - 4) });

// Regola 40: chi c'è nell'ondata n della Discarica senza fine (massimo 12 nemici, 14 in più giocatori).
export function ondata(n, giocatori = 1) {
  const altri = Math.max(0, Math.min(3, Math.floor(giocatori) - 1));
  const quanti = Math.min(altri ? 14 : 12, 3 + n + altri * 2);
  const lista = n % 5 === 0 ? ["boia"] : [];
  for (let k = 0; lista.length < quanti; k++) {
    if (n >= 3 && k % 5 === 4) lista.push("bruto");
    else if (n >= 2 && k % 4 === 1) lista.push("strisciante");
    else if (n >= 2 && k % 4 === 3) lista.push("sputatore");
    else lista.push("mutato");
  }
  return lista;
}
export const PAUSA_ONDE = 100;
