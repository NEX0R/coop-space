// Terra Bruciata, regole 46-52 (10/12, Nexor: "tenere traccia delle missioni, si prende il carburante e poi?"):
// le missioni in fila, i passi che si spuntano da soli e i premi. Solo regole pure, provate in prove_regole.js.

import { PEZZI_PER_ESTRATTORE } from "./gradi.js";
import { ZOMBIE_DA_INVESTIRE, premioGuerra } from "./guerra_dati.js";

// Gli id restano quelli di sempre (mondi già avviati); il numero mostrato è la posizione in ORDINE_MISSIONI.
export const MISSIONI = { 1: "Ruba la benzina", 2: "Ripara l'estrattore", 3: "Rimetti in piedi il bunker", 4: "Il pieno del bunker", 5: "Pick-up da guerra", 6: "Esplora", 7: "Recluta il superstite" };
// Regola 58 (Lepsy, 10/12): "Recluta il superstite" ha id 7 ma è la seconda. Nei mondi già oltre la missione 1
// non si torna indietro (si va avanti da dove si è).
export const ORDINE_MISSIONI = [1, 7, 2, 3, 4, 5, 6];
export const ULTIMA = 6; // "Esplora": resta aperta fino alla fase 2
export const prossimaMissione = (n) => ORDINE_MISSIONI[ORDINE_MISSIONI.indexOf(n) + 1] ?? ULTIMA;

export const TANICHE_MISSIONE = 3;
export const STANZE_MISSIONE = 3;
export const LITRI_MISSIONE = 400; // missione 4: il serbatoio del grado 1 tiene 200 litri, serve il Garage al grado 2
export const PREMI = {
  1: { rottami: 6, pezzi_ricambio: 2 },
  2: { crediti_aurora: 1, proiettili: 12 },
  3: { rottami: 10, pezzi_ricambio: 4 },
  4: { crediti_aurora: 2 },
  5: premioGuerra(false), // il Progetto: spuntoni (o il costo per montarli, se sono già imparati: premioDi)
  7: { bende: 6, cibo_scatola: 2 },
};
export const premioDi = (n, s = {}) => (n === 5 ? premioGuerra(!!s.spuntoniImparati) : PREMI[n]);
// Missioni dove i passi vanno in fila: un passo dopo fatto spunta anche quelli prima (se hai versato le taniche,
// le hai anche prese).
const IN_FILA = new Set([1, 2, 5, 7]);

// I passi di una missione dallo stato del mondo `s`:
// { insediamento, tanichePrese, tanicheVersate, pezzi, estrattore, stanzeGrado2, gradoPickup,
//   barilePreso, barileCaricato, gradoGarage, litri, progettoParaurti, paraurtiMontato, zombieInvestiti, spuntoniImparati,
//   campoRaggiunto, predoniMorti, predoniTotali, reclutato, superstiteNelBunker }.
// `giaFatti`: i passi spuntati prima (restano spuntati anche se, per esempio, i Pezzi si spendono).
export function passiMissione(n, s, giaFatti = []) {
  const conto = (a, b) => ({ conto: [Math.min(a ?? 0, b), b] });
  let passi;
  if (n === 1)
    passi = [
      { testo: "Vai all'insediamento", fatto: !!s.insediamento },
      { testo: "Prendi le taniche", ...conto(Math.max(s.tanichePrese ?? 0, s.tanicheVersate ?? 0), TANICHE_MISSIONE) },
      { testo: "Versale nel serbatoio o nel pick-up", ...conto(s.tanicheVersate, TANICHE_MISSIONE) },
    ];
  else if (n === 2)
    passi = [
      { testo: "Fai i Pezzi di ricambio in Officina", ...conto(s.pezzi, PEZZI_PER_ESTRATTORE) },
      { testo: "Tocca l'estrattore per ripararlo", fatto: !!s.estrattore },
    ];
  else if (n === 3)
    passi = [
      { testo: "Porta 3 stanze al grado 2", ...conto(s.stanzeGrado2, STANZE_MISSIONE) },
      { testo: "Migliora il pick-up al grado 2", fatto: (s.gradoPickup ?? 1) >= 2 },
    ];
  else if (n === 4)
    passi = [
      { testo: "Prendi un barile di petrolio", fatto: !!(s.barilePreso || s.barileCaricato) },
      { testo: "Caricalo sul pick-up", fatto: !!s.barileCaricato },
      { testo: "Porta il Garage al grado 2", fatto: (s.gradoGarage ?? 1) >= 2 },
      { testo: "Litri nel serbatoio", ...conto(s.litri, LITRI_MISSIONE) },
    ];
  else if (n === 5)
    passi = [
      { testo: "Trova il Progetto: paraurti", fatto: !!s.progettoParaurti },
      { testo: "Montalo nell'Officina", fatto: !!s.paraurtiMontato },
      { testo: "Investi zombie", ...conto(s.zombieInvestiti, ZOMBIE_DA_INVESTIRE) },
    ];
  else if (n === 7)
    passi = [
      { testo: "Raggiungi il campo dei predoni", fatto: !!s.campoRaggiunto },
      { testo: "Elimina i predoni", ...conto(s.predoniMorti, s.predoniTotali || 5) },
      { testo: "Accetta il superstite", fatto: !!s.reclutato },
      { testo: "Portalo al bunker", fatto: !!s.superstiteNelBunker },
    ];
  else return [{ testo: "Esplora la Terra Bruciata", fatto: false }];
  passi = passi.map((p, i) => ({ ...p, fatto: !!giaFatti[i] || (p.conto ? p.conto[0] >= p.conto[1] : p.fatto) }));
  if (IN_FILA.has(n)) for (let i = passi.length - 2; i >= 0; i--) if (passi[i + 1].fatto) passi[i].fatto = true;
  return passi;
}
export const missioneFinita = (n, passi) => n !== ULTIMA && passi.length > 0 && passi.every((p) => p.fatto);

// Larghezza in pixel di un testo nel font del gioco (i colori § non contano). Serve perché la tabella a destra
// taglia ogni riga oltre circa 100 pixel (screenshot del 10/12: "Raggiungi il campo d…").
const STRETTE = { i: 2, l: 3, t: 4, I: 4, " ": 4, ".": 2, ",": 2, ":": 2, ";": 2, "!": 2, "'": 2, "|": 2, "`": 3, f: 5, k: 5, "(": 5, ")": 5, "[": 4, "]": 4, "<": 5, ">": 5, "*": 5 };
export const larghezza = (testo) => [...testo.replace(/§./g, "")].reduce((t, c) => t + (STRETTE[c] ?? 6), 0);
export const MAX_RIGA = 103; // "Accetta il superstite" (103) si vedeva intera, "Raggiungi il campo de" (105) no 
// Spezza un testo in righe di al massimo `max` pixel, tra le parole.
export function aCapo(testo, max = MAX_RIGA) {
  const righe = [];
  let riga = "";
  // Un conto ("2/3") resta attaccato alla parola prima, così non finisce da solo su una riga.
  const parole = testo.split(" ").reduce((a, p) => (/^\d+\/\d+$/.test(p) && a.length ? [...a.slice(0, -1), `${a.at(-1)} ${p}`] : [...a, p]), []);
  for (const parola of parole) {
    const prova = riga ? `${riga} ${parola}` : parola;
    if (riga && larghezza(prova) > max) {
      righe.push(riga);
      riga = parola;
    } else riga = prova;
  }
  if (riga) righe.push(riga);
  return righe;
}

// Le righe della tabella a destra dello schermo (regola 46). Ogni riga è diversa (il gioco le tiene per nome):
// le righe lunghe vanno a capo (regola 62), con due spazi davanti; i doppioni prendono un §r in più in fondo.
export function righeTabella(n, passi, testoPremio) {
  const righe = [];
  const metti = (inizio, colore, testo) => aCapo(testo).forEach((r, i) => righe.push(`${colore}${i ? "  " : inizio}${r}`));
  for (const p of passi) metti(p.fatto ? "✔ " : "- ", p.fatto ? "§a" : "§f", `${p.testo}${p.conto ? ` ${p.conto[0]}/${p.conto[1]}` : ""}`);
  if (testoPremio) metti("", "§7", `Premio: ${testoPremio}`);
  if (n === ULTIMA) metti("", "§7", "Altre missioni con la fase 2");
  const viste = new Set();
  return righe.map((r) => {
    while (viste.has(r)) r += "§r";
    viste.add(r);
    return r;
  });
}
export const titoloTabella = (n) => (n === ULTIMA ? "§6Esplora" : `§6Missione ${ORDINE_MISSIONI.indexOf(n) + 1}: ${MISSIONI[n]}`);
