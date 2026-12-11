// Terra Bruciata, regola 68 (11/12, Nexor: "armature indossate brutte, da rifare"): le texture da indossare (64x32)
// dei 6 materiali, disegnate pezzo per pezzo sulla mappa delle armature di Minecraft. Prima erano solo "rumore" su
// tutta la tela: gli stivali coprivano tutta la gamba e i gambali tutto il busto. Ora:
// - elmo con la visiera (fessura, vetro, occhialoni o buchi per gli occhi, secondo il materiale);
// - corpetto con piastre, rivetti, cinghie e cintura; spallacci; maniche intere, a maglia o assenti;
// - gambali con la cintura in vita e le ginocchiere (strato 2); stivali solo dalla caviglia in giù.
// Dove l'armatura non c'è il pixel è trasparente e si vede il vestito del giocatore.
// Uso: node progetti/terra-bruciata/disegna-armature.mjs   (SCALA=8: ingrandite in out/anteprima-tb, solo da guardare)
import { join } from "node:path";
import { png, hash, mix } from "./png.mjs";

const RP = Number(process.env.SCALA || 1) > 1 ? "out/anteprima-tb" : "addon/resource_packs/terra_bruciata_rp";
const rumore = (a, b, s) => (x, y) => mix(a, b, hash(x, y, s));

// Le scatole del modello delle armature (come in Minecraft): [x, y, larghezza, altezza, profondità].
const SCATOLE = { testa: [0, 0, 8, 8, 8], busto: [16, 16, 8, 12, 4], braccio: [40, 16, 4, 12, 4], gamba: [0, 16, 4, 12, 4] };
// Dal pixel della tela alla faccia: { parte, faccia, u, v, w, h } (u, v dentro la faccia, da in alto a sinistra).
function faccia(x, y) {
  for (const [parte, [ox, oy, w, h, d]] of Object.entries(SCATOLE)) {
    const facce = [
      ["sopra", ox + d, oy, w, d], ["sotto", ox + d + w, oy, w, d],
      ["destra", ox, oy + d, d, h], ["davanti", ox + d, oy + d, w, h], ["sinistra", ox + d + w, oy + d, d, h], ["dietro", ox + 2 * d + w, oy + d, w, h],
    ];
    for (const [nome, fx, fy, fw, fh] of facce)
      if (x >= fx && x < fx + fw && y >= fy && y < fy + fh) return { parte, faccia: nome, u: x - fx, v: y - fy, w: fw, h: fh };
  }
  return null;
}
const lato = (f) => f.faccia === "destra" || f.faccia === "sinistra";
const bordoFaccia = (f) => f.u === 0 || f.v === 0 || f.u === f.w - 1 || f.v === f.h - 1;

// I materiali: colori e qualche scelta di forma. base(x, y) = il colore del materiale in quel punto.
const M = {
  fortuna: { // rottami legati con le cinghie: assi, latta arrugginita, stracci; tanti buchi
    base: (x, y) => [rumore([110, 76, 46], [140, 100, 62], 20), rumore([128, 64, 32], [166, 92, 46], 3), rumore([90, 96, 70], [120, 126, 92], 21), rumore([96, 100, 100], [140, 144, 142], 1)][Math.floor(hash(x >> 2, y >> 1, 22) * 4)](x, y),
    scuro: [52, 40, 30], chiaro: [150, 120, 84], cinghia: [92, 62, 36], accento: [196, 150, 60],
    visiera: "buchi", maniche: "bracciale", buchi: true,
  },
  rinforzata: { // ferro con i rivetti, maglia di ferro sulle braccia
    base: rumore([108, 112, 114], [130, 134, 136], 25), scuro: [62, 64, 66], chiaro: [176, 180, 182], cinghia: [104, 70, 40], accento: [206, 206, 196],
    visiera: "fessura", maniche: "maglia", rivetti: true, fasce: true,
  },
  lamiera: { // lamiera saldata, macchie di ruggine, bulloni
    base: (x, y) => (hash(x >> 1, y >> 1, 26) > 0.86 ? rumore([128, 64, 32], [166, 92, 46], 3)(x, y) : rumore([150, 156, 160], [178, 184, 188], 27)(x, y)),
    scuro: [84, 86, 88], chiaro: [212, 216, 218], cinghia: [90, 60, 36], accento: [70, 72, 74],
    visiera: "maschera", maniche: "bracciale", saldature: true, rivetti: true,
  },
  antisommossa: { // nero e blu scuro, imbottiture grigie, visiera di vetro
    base: rumore([34, 38, 50], [48, 54, 68], 28), scuro: [18, 20, 26], chiaro: [88, 94, 108], cinghia: [26, 26, 28], accento: [84, 88, 96],
    vetro: [58, 86, 116], riflesso: [150, 180, 210], visiera: "vetro", maniche: "intere", imbottitura: true,
  },
  militare: { // mimetico, giubbotto con le tasche, elmetto con gli occhialoni
    base: (x, y) => [rumore([80, 92, 52], [100, 110, 64], 29), rumore([60, 56, 40], [76, 70, 50], 30), rumore([118, 110, 78], [136, 126, 90], 31)][Math.floor(hash(x >> 1, y >> 1, 32) * 3)](x, y),
    scuro: [44, 48, 30], chiaro: [140, 130, 94], cinghia: [58, 54, 38], accento: [214, 146, 54], vetro: [40, 36, 30],
    visiera: "occhialoni", maniche: "nessuna", tasche: true,
  },
  aurora: { // azzurro e viola, linee che brillano
    base: (x, y) => (hash(x >> 2, y >> 2, 33) > 0.72 ? rumore([116, 70, 166], [140, 96, 192], 34)(x, y) : rumore([66, 146, 156], [96, 176, 186], 35)(x, y)),
    scuro: [38, 84, 96], chiaro: [150, 226, 234], cinghia: [86, 56, 120], accento: [246, 236, 160],
    visiera: "luce", maniche: "intere", luce: true,
  },
};

// Il colore di un pixel: null = trasparente. strato 1 = elmo, corpetto, stivali; strato 2 = gambali.
function colore(m, strato, x, y) {
  const f = faccia(x, y);
  if (!f) return null;
  const b = m.base(x, y);
  const { u, v, w, h } = f;
  // Rivetti agli angoli delle facce di metallo.
  const rivetto = m.rivetti && (u === 1 || u === w - 2) && (v === 1 || v === h - 2);
  if (strato === 1 && f.parte === "testa") {
    if (f.faccia === "sotto") return null;
    if (m.visiera === "occhialoni") { // elmetto: copre solo la fronte e la nuca
      if (f.faccia !== "sopra" && v > (f.faccia === "dietro" ? 5 : 3)) {
        if (lato(f) && v <= 6 && u === 3) return m.cinghia; // sottogola
        return null;
      }
      if (f.faccia === "davanti" && v === 3) return u === 0 || u === 7 ? m.cinghia : (u === 1 || u === 2 || u === 5 || u === 6) ? (u === 1 || u === 5 ? m.accento : m.vetro) : m.scuro;
      if (lato(f) && v === 3) return m.cinghia;
      if (f.faccia !== "sopra" && v === 2) return m.scuro; // bordo dell'elmetto
      return b;
    }
    if (f.faccia === "sopra") return (u === 3 || u === 4) && !m.buchi ? m.chiaro : b; // cresta
    if (f.faccia === "davanti") {
      if (m.visiera === "buchi" && v === 3 && (u === 1 || u === 2 || u === 5 || u === 6)) return null;
      if (m.visiera === "fessura") { if (v === 3 && u >= 1 && u <= 6) return m.scuro; if ((u === 3 || u === 4) && v >= 4 && v <= 6) return m.chiaro; }
      if (m.visiera === "maschera") { if (v >= 3 && v <= 4 && u >= 1 && u <= 6) return v === 3 ? m.scuro : [40, 60, 40]; if (v === 6 && u % 2 === 1) return m.scuro; }
      if (m.visiera === "vetro") { if (v >= 2 && v <= 6 && u >= 1 && u <= 6) return u - (6 - v) === 0 || u - (6 - v) === 1 ? m.riflesso : m.vetro; }
      if (m.visiera === "luce" && (v === 3 || v === 4) && u >= 1 && u <= 6) return v === 3 ? m.accento : m.chiaro;
    }
    if (v === h - 1) return m.scuro; // orlo in basso
    if (m.luce && lato(f) && v === 4) return m.accento;
    if (rivetto && f.faccia !== "sopra") return m.accento;
    return b;
  }
  if (strato === 1 && f.parte === "busto") {
    if (f.faccia === "sotto") return b;
    if (f.faccia === "sopra") return m.chiaro;
    if (v >= 10) return v === 10 ? m.cinghia : (f.faccia === "davanti" && (u === 3 || u === 4) ? m.accento : m.cinghia); // cintura con la fibbia
    if (f.faccia === "davanti" || f.faccia === "dietro") {
      if (m.buchi) { // cinghie a X sul davanti, una sola diagonale dietro; qualche buco tra i rottami
        const d1 = Math.abs(u - Math.round((v * 7) / 9)) < 1, d2 = f.faccia === "davanti" && Math.abs(7 - u - Math.round((v * 7) / 9)) < 1;
        if (d1 || d2) return m.cinghia;
        if (hash(u, v, f.faccia === "davanti" ? 40 : 41) > 0.86) return null;
        return b;
      }
      if (m.tasche && f.faccia === "davanti" && v >= 5 && v <= 8 && u !== 2 && u !== 5) return v === 5 ? m.chiaro : mix(b, m.scuro, 0.35); // tre tasche
      if (m.tasche && f.faccia === "dietro" && v >= 1 && v <= 8 && u >= 1 && u <= 6) return v === 1 || u === 1 || u === 6 ? m.cinghia : mix(b, m.scuro, 0.25); // zaino
      if (m.saldature && (u === 3 || v === 5)) return m.scuro;
      if (m.fasce && (v === 3 || v === 7)) return m.scuro;
      if (m.imbottitura && f.faccia === "davanti" && v >= 1 && v <= 8 && u >= 1 && u <= 6) return v % 2 === 0 ? m.accento : mix(m.accento, m.chiaro, 0.4);
      if (m.luce && (u === 3 || u === 4) && v >= 2 && v <= 5) return v === 3 || v === 4 ? [255, 250, 200] : m.accento; // nucleo
      if (m.luce && v === 7) return m.accento;
      if (rivetto) return m.accento;
      if (v === 0) return m.scuro; // colletto
      return b;
    }
    if (m.buchi && hash(u, v, 42) > 0.8) return null;
    if (m.tasche && v >= 2 && v <= 5) return mix(b, m.scuro, 0.3);
    return b;
  }
  if (strato === 1 && f.parte === "braccio") { // spallaccio in alto, poi la manica secondo il materiale
    if (f.faccia === "sopra") return m.chiaro;
    if (v <= 3 && f.faccia !== "sotto") return v === 3 ? m.scuro : v === 0 ? m.chiaro : m.luce && v === 2 ? m.accento : b;
    if (m.maniche === "nessuna") return null;
    if (m.maniche === "bracciale") { if (v >= 7 && v <= 10 && f.faccia !== "sotto") return v === 7 || v === 10 ? m.cinghia : b; return null; }
    if (m.maniche === "maglia") { if (f.faccia === "sotto") return null; return (u + v) % 2 === 0 ? [150, 154, 156] : [72, 74, 76]; }
    if (f.faccia === "sotto") return m.scuro;
    if (v >= 5 && v <= 6 && m.imbottitura) return m.accento; // gomitiera
    if (m.luce && v === 7) return m.accento;
    if (v === 11) return m.scuro; // guanto
    return b;
  }
  if (strato === 1 && f.parte === "gamba") { // stivali: solo dalla caviglia in giù
    if (f.faccia === "sopra") return null;
    if (f.faccia === "sotto") return m.scuro;
    if (v < 7) return null;
    if (v === 11) return m.scuro; // suola
    if (v === 7) return m.chiaro; // risvolto
    if (m.tasche && f.faccia === "davanti" && (u === 1 || u === 2) && v <= 10) return v % 2 ? m.chiaro : m.cinghia; // lacci
    if (m.buchi && v === 9) return m.cinghia; // stracci legati
    if (m.luce && v === 9) return m.accento;
    return m.tasche ? mix(b, m.scuro, 0.5) : b;
  }
  if (strato === 2 && f.parte === "busto") { // gambali: solo la cintura e i fianchi
    if (f.faccia === "sopra") return null;
    if (f.faccia === "sotto") return b;
    if (v < 8) return null;
    if (v <= 9) return f.faccia === "davanti" && (u === 3 || u === 4) && v === 8 ? m.accento : m.cinghia;
    return b;
  }
  if (strato === 2 && f.parte === "gamba") {
    if (f.faccia === "sopra") return null;
    if (f.faccia === "sotto") return b;
    if (f.faccia === "davanti" && v >= 4 && v <= 6) return m.imbottitura ? m.accento : m.luce ? (v === 5 ? m.accento : m.chiaro) : v === 4 ? m.chiaro : mix(b, m.chiaro, 0.3); // ginocchiera
    if (m.buchi && v >= 8 && v <= 9) return u === 1 ? m.cinghia : null;
    if (m.maniche === "maglia" && v >= 7) return (u + v) % 2 === 0 ? [150, 154, 156] : [72, 74, 76];
    if (m.tasche && lato(f) && v >= 1 && v <= 4 && u >= 1 && u <= 2) return v === 1 ? m.chiaro : mix(b, m.scuro, 0.35); // tasca sulla coscia
    if (m.saldature && v === 3) return m.scuro;
    if (m.imbottitura && (u === 0 || u === w - 1) && lato(f)) return m.accento; // strisce sui fianchi
    if (m.luce && lato(f) && u === 1) return m.accento;
    if (v === h - 1) return m.scuro;
    return b;
  }
  return null;
}

for (const [mat, m] of Object.entries(M))
  for (const s of [1, 2])
    png(join(RP, `textures/models/armor/${mat}_${s}.png`), 64, 32, (x, y) => { const c = colore(m, s, x, y); return c ? [...c, 255] : [0, 0, 0, 0]; });
console.log(`Texture delle armature scritte in ${RP}/textures/models/armor (6 materiali, 2 strati).`);
