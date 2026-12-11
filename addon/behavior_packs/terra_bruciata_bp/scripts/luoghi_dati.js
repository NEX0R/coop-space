// Terra Bruciata, regole 6, 26, 27: anelli di distanza, zombie, auto abbandonate, bottino, insediamento.
// Regole pure (senza @minecraft/server), provate da sole. Distanze in blocchi dal centro del bunker.
export const ANELLI = [300, 800, 2000]; // 0-300, 300-800, 800-2000, oltre
export function anello(d) {
  const i = ANELLI.findIndex((r) => d < r);
  return i === -1 ? ANELLI.length : i;
}
export const eNotte = (ora) => ora >= 13000 && ora < 23000; // world.getTimeOfDay()

// Regola 26: quanti zombie intorno a ogni giocatore (di giorno pochi, di notte tanti, di più lontano dal bunker).
// Regola 79 (giro 4): più zombie, di notte molti di più; di notte ne compaiono più insieme (un gruppetto).
export const zombiePerGiocatore = (notte, d) => (notte ? 14 + 6 * anello(d) : 4 + 2 * anello(d));
export const zombiePerGiro = (notte) => (notte ? 3 : 1); // ogni 2 secondi, per giocatore
export const TETTO_ZOMBIE = 70; // in tutto il mondo
// Di notte, lontano dal bunker: corridori, e ogni tanto scheletri e ragni zombie (regola 81).
export function tipoZombie(notte, d, caso) {
  if (!notte || d <= 150) return "coop:zombie_lento";
  if (caso < 0.3) return "coop:zombie_corridore";
  if (caso < 0.4) return "coop:scheletro_zombie";
  if (caso < 0.48) return "coop:ragno_zombie";
  return "coop:zombie_lento";
}
// Zona del bunker (coordinate locali, con l'ingresso, il piazzale, la sala dell'estrattore e un margine): lì non compaiono.
export const nelBunker = (l) => l.x >= -8 && l.x <= 80 && l.z >= -8 && l.z <= 98; // bunker, rampa e piazzale (pianta del giro 4)
// Dove compare: dietro il giocatore (fuori dalla vista), a 24-40 blocchi. yaw del gioco: 0 = sud.
export function puntoComparsa(pos, yaw, casoAngolo, casoDistanza) {
  const a = ((yaw + 180 + (casoAngolo - 0.5) * 160) * Math.PI) / 180;
  const d = 24 + casoDistanza * 16;
  return { x: pos.x - Math.sin(a) * d, z: pos.z + Math.cos(a) * d };
}

// Numeri "casuali" fissi per un posto (stesso mondo = stesse auto).
export const hash = (x, y, s) => {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

// Regola 6: auto abbandonate nell'anello 0-300, circa una ogni 60 blocchi (una per cella 60x60, spostata a caso).
export const CELLA_AUTO = 60;
export function postoAuto(cx, cz, centro) {
  const x = Math.round(centro.x + (cx + 0.5) * CELLA_AUTO + (hash(cx, cz, 7) - 0.5) * 36);
  const z = Math.round(centro.z + (cz + 0.5) * CELLA_AUTO + (hash(cx, cz, 8) - 0.5) * 36);
  const d = Math.hypot(x - centro.x, z - centro.z);
  if (d < 75 || d >= ANELLI[0]) return null; // non addosso al bunker, solo nel primo anello
  return { x, z };
}
export const cellaAuto = (v, c) => Math.floor((v - c) / CELLA_AUTO);
// Regola 43: le auto abbandonate sono entità con il modello del pick-up rovinato. Ogni veicolo ha i suoi colori
// (l'indice è la proprietà `coop:colore`, nell'ordine delle texture del file client): un veicolo o un colore nuovo
// si aggiunge qui e comincia a uscire da solo.
export const VEICOLI = [{ tipo: "coop:auto_abbandonata", colori: ["rosso", "blu", "verde", "bianco", "giallo"] }];
// Veicolo, colore e rotazione di un'auto, dalla sua cella (sempre gli stessi per la stessa cella).
export function sceltaAuto(cx, cz) {
  const tutte = VEICOLI.flatMap((v) => v.colori.map((nome, colore) => ({ tipo: v.tipo, colore, nome })));
  return { ...tutte[Math.floor(hash(cx, cz, 10) * tutte.length) % tutte.length], rotazione: Math.round(hash(cx, cz, 11) * 360) - 180 };
}
// Dentro un'auto: il bottino di sempre, con sempre almeno un Cibo in scatola (regola 43: "Rottami e Cibo in scatola").
export function bottinoAuto(caso) {
  const b = bottino("auto", caso);
  if (!b.some((r) => r.id === "cibo_scatola")) b.push({ id: "cibo_scatola", quanti: 1 });
  return b;
}

// Bottino (regola 23): `caso()` dà numeri in [0, 1). Restituisce [{ id, quanti }] (id senza "coop:").
export function bottino(tipo, caso) {
  const ricco = tipo === "cassa" ? 2 : 1;
  const out = [];
  const forse = (p, id, min, max) => {
    if (caso() < p) out.push({ id, quanti: min + Math.floor(caso() * (max - min + 1)) });
  };
  forse(1, "rottami", 1 * ricco, 3 * ricco);
  forse(0.5 * ricco, "cibo_scatola", 1, ricco);
  forse(0.3 * ricco, "bende", 1, ricco);
  forse(0.3 * ricco, "proiettili", 3, 3 * ricco);
  forse(0.2 * ricco, "crediti_aurora", 1, 2 * ricco);
  return out;
}

// Regola 27: il primo insediamento, a 350-450 blocchi dal bunker in una direzione a caso (scelta una volta).
export function postoInsediamento(centro, casoAngolo, casoDistanza) {
  const a = casoAngolo * 2 * Math.PI, d = 350 + casoDistanza * 100;
  return { x: Math.round(centro.x + Math.cos(a) * d), z: Math.round(centro.z + Math.sin(a) * d) };
}
export const RAGGIO_INSEDIAMENTO = 22;
export const BARACCHE = [{ x: -15, z: -15 }, { x: 9, z: -15 }, { x: -15, z: 9 }, { x: 9, z: 9 }, { x: -3, z: 12 }]; // angolo nord-ovest, 6x6
export const DEPOSITO = { x: -4, z: -5, largo: 8, lungo: 6 }; // in mezzo
export const TORRE = { x: 14, z: -3 };
// Regola 39: 2 barili di petrolio nel deposito, ai due lati (di nuovo pieni dopo 3 giorni, come le casse).
export const BARILI_DEPOSITO = [{ x: DEPOSITO.x + 1, y: 1, z: DEPOSITO.z + 3 }, { x: DEPOSITO.x + DEPOSITO.largo - 2, y: 1, z: DEPOSITO.z + 3 }];
export const TANICHE_PER_GIOCATORE = 3;
export const GIORNI_RIEMPIRE = 3;
export const zombieInsediamento = (caso) => 8 + Math.floor(caso * 5); // 8-12
// Le casse si riempiono di nuovo dopo 3 giorni di Minecraft.
export const daRiempire = (ultimoGiorno, oggi) => ultimoGiorno === undefined || oggi - ultimoGiorno >= GIORNI_RIEMPIRE;
export const RECINZIONE = "coop:recinzione_ferro", FILO = "coop:filo_spinato";
// I pezzi dell'insediamento (coordinate locali dal centro, y 0 = il terreno): riempimenti e casse.
export function pezziInsediamento(entrata) {
  const R = RAGGIO_INSEDIAMENTO, p = [], casse = [];
  const riempi = (x1, y1, z1, x2, y2, z2, blocco) => p.push({ da: [x1, y1, z1], a: [x2, y2, z2], blocco });
  riempi(-R - 2, 1, -R - 2, R + 2, 14, R + 2, "minecraft:air");
  riempi(-R - 2, -3, -R - 2, R + 2, -1, R + 2, "minecraft:dirt");
  riempi(-R - 2, 0, -R - 2, R + 2, 0, R + 2, "minecraft:coarse_dirt");
  // Regole 85-86: recinzione di ferro alta 2 con il filo spinato sopra e ai piedi, all'esterno; apertura di 5
  // verso il bunker (entrata: "nord", "sud", "est", "ovest").
  const rete = (x1, z1, x2, z2, dir) => p.push({ da: [x1, 1, z1], a: [x2, 2, z2], blocco: RECINZIONE, stati: { "minecraft:cardinal_direction": dir } });
  rete(-R, -R, R, -R, "north");
  rete(-R, R, R, R, "north");
  rete(-R, -R, -R, R, "east");
  rete(R, -R, R, R, "east");
  riempi(-R, 3, -R, R, 3, -R, FILO);
  riempi(-R, 3, R, R, 3, R, FILO);
  riempi(-R, 3, -R, -R, 3, R, FILO);
  riempi(R, 3, -R, R, 3, R, FILO);
  const F = R + 1;
  riempi(-F, 1, -F, F, 1, -F, FILO);
  riempi(-F, 1, F, F, 1, F, FILO);
  riempi(-F, 1, -F, -F, 1, F, FILO);
  riempi(F, 1, -F, F, 1, F, FILO);
  const buco = { nord: [-2, -F, 2, -R], sud: [-2, R, 2, F], ovest: [-F, -2, -R, 2], est: [R, -2, F, 2] }[entrata];
  riempi(buco[0], 1, buco[1], buco[2], 3, buco[3], "minecraft:air");
  // Baracche 6x6 con la porta verso il centro e una cassa dentro.
  for (const b of BARACCHE) {
    riempi(b.x, 1, b.z, b.x + 5, 3, b.z + 5, "minecraft:spruce_planks");
    riempi(b.x + 1, 1, b.z + 1, b.x + 4, 3, b.z + 4, "minecraft:air");
    riempi(b.x, 4, b.z, b.x + 5, 4, b.z + 5, "minecraft:dark_oak_planks");
    const versoX = b.x < 0 ? b.x + 5 : b.x;
    riempi(versoX, 1, b.z + 2, versoX, 2, b.z + 2, "minecraft:air");
    casse.push({ x: b.x < 0 ? b.x + 1 : b.x + 4, y: 1, z: b.z + 4, tipo: "cassa" });
  }
  // Deposito della benzina: mattoni, porta verso sud, cassa con le taniche.
  const d = DEPOSITO;
  riempi(d.x, 1, d.z, d.x + d.largo - 1, 4, d.z + d.lungo - 1, "minecraft:brick_block");
  riempi(d.x + 1, 1, d.z + 1, d.x + d.largo - 2, 3, d.z + d.lungo - 2, "minecraft:air");
  riempi(d.x + 3, 1, d.z + d.lungo - 1, d.x + 4, 2, d.z + d.lungo - 1, "minecraft:air");
  casse.push({ x: d.x + 1, y: 1, z: d.z + 1, tipo: "deposito" });
  casse.push({ x: d.x + d.largo - 2, y: 1, z: d.z + 1, tipo: "cassa" });
  // Torre dell'acqua: quattro pali e la vasca.
  const t = TORRE;
  for (const [a, b] of [[0, 0], [3, 0], [0, 3], [3, 3]]) riempi(t.x + a, 1, t.z + b, t.x + a, 8, t.z + b, "minecraft:spruce_log");
  riempi(t.x, 9, t.z, t.x + 3, 12, t.z + 3, "minecraft:spruce_planks");
  riempi(t.x + 1, 10, t.z + 1, t.x + 2, 12, t.z + 2, "minecraft:water");
  return { pezzi: p, casse };
}
// Da che parte guarda l'entrata: verso il bunker.
// Regola 41: la cassa (di una baracca) più lontana dall'entrata, dove sta il Progetto: spuntoni.
export function cassaLontana(casse, entrata) {
  const R = RAGGIO_INSEDIAMENTO, e = { nord: [0, -R], sud: [0, R], est: [R, 0], ovest: [-R, 0] }[entrata] ?? [0, R];
  const d = (c) => Math.hypot(c.x - e[0], c.z - e[1]);
  return casse.filter((c) => c.tipo === "cassa").reduce((a, c) => (d(c) > d(a) ? c : a));
}
export function entrataVerso(insediamento, centro) {
  const dx = centro.x - insediamento.x, dz = centro.z - insediamento.z;
  return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? "est" : "ovest") : dz > 0 ? "sud" : "nord";
}

// Regola 7: la strada rotta, a pezzi di 16 blocchi, dal piazzale all'entrata dell'insediamento.
export const PEZZO_STRADA = 16;
export function puntiStrada(da, a) {
  const lungo = Math.hypot(a.x - da.x, a.z - da.z), n = Math.ceil(lungo);
  const pezzi = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, onda = Math.sin(t * 9) * 3 * Math.sin(t * Math.PI);
    const nx = -(a.z - da.z) / lungo, nz = (a.x - da.x) / lungo;
    const k = Math.floor(i / PEZZO_STRADA);
    (pezzi[k] ??= []).push({ x: Math.round(da.x + (a.x - da.x) * t + nx * onda), z: Math.round(da.z + (a.z - da.z) * t + nz * onda) });
  }
  return pezzi;
}
// Il blocco della strada in un punto (regola 64, più leggibile): ghiaia e sentiero, un po' di terra grossa,
// rare buche (ghiaia un blocco più in basso, mai un buco nel vuoto).
export const bloccoStrada = (caso) => (caso < 0.04 ? "buca" : caso < 0.6 ? "minecraft:gravel" : caso < 0.89 ? "minecraft:grass_path" : "minecraft:coarse_dirt");

// Regola 64: il piano della strada. `fondo[i]` = altezza del fondo nel punto i (per l'acqua: la superficie + 1).
// Un avvallamento più stretto di 2·LARGO_PONTE punti diventa un ponte in piano (chiusura: il minimo tra il massimo
// a sinistra e il massimo a destra). Dà l'altezza del piano per ogni punto; dove il piano è più alto del fondo c'è il ponte.
export const LARGO_PONTE = 12;
export function pianoStrada(fondo) {
  return fondo.map((_, i) => {
    let sx = -Infinity, dx = -Infinity;
    for (let k = Math.max(0, i - LARGO_PONTE); k <= i; k++) sx = Math.max(sx, fondo[k]);
    for (let k = i; k <= Math.min(fondo.length - 1, i + LARGO_PONTE); k++) dx = Math.max(dx, fondo[k]);
    return Math.min(sx, dx);
  });
}
// Regola 70 (11/12, Nexor: "dove la strada scende di colpo c'è un taglio da saltare"): la strada non salta mai.
// Profilo in MEZZI blocchi (dispari = mezza lastra sopra il blocco): tra due punti vicini al massimo 1 blocco; dove il
// terreno salta di più, metà si scava e metà si riempie (media tra la strada "tutta scavata" e "tutta riempita").
// Poi, dove un gradino di 1 blocco segue un tratto in piano, si mette una mezza lastra (si sale senza saltare).
// Ogni punto dipende solo dai LARGO_GRADINI punti per lato (la strada si fa a pezzi).
export const LARGO_GRADINI = 12; // un salto fino a 24 blocchi diventa una scala
export function gradiniStrada(h) {
  const p = h.map((_, i) => {
    let sotto = Infinity, sopra = -Infinity;
    for (let k = Math.max(0, i - LARGO_GRADINI); k <= Math.min(h.length - 1, i + LARGO_GRADINI); k++) {
      const d = 2 * Math.abs(i - k);
      sotto = Math.min(sotto, 2 * h[k] + d);
      sopra = Math.max(sopra, 2 * h[k] - d);
    }
    return Math.floor((sotto + sopra) / 2);
  });
  return p.map((v, i) => {
    const a = p[i - 1], b = p[i + 1];
    return (b === v + 2 && a === v) || (a === v + 2 && b === v) || (a === v + 2 && b === v + 2) ? v + 1 : v;
  });
}
// Regola 72 (11/12): la strada è larga 5 (prima 3): da -LATO_STRADA a +LATO_STRADA dal centro.
export const LATO_STRADA = 2;
// Un pilone ogni 4 punti del ponte, se il piano è almeno 2 blocchi sopra il fondo (o sull'acqua).
export const pilone = (i, piano, fondo, acqua) => i % 4 === 0 && (acqua || piano - fondo >= 2);
// Paletti ai lati della strada: ogni 12 punti, alternati a destra e a sinistra, appena fuori dalla strada.
export const paletto = (i) => (i % 12 === 6 ? (i % 24 === 6 ? 1 : -1) : 0);

// Regola 65: dove controllare che una zona non sia in acqua (il centro e 8 punti sul bordo) e dove cercare
// un posto asciutto se lo è (il centro, poi anelli a 1, 2 e 3 volte il raggio, 8 direzioni).
export function campioniZona(c, raggio) {
  const p = [{ x: c.x, z: c.z }];
  for (let k = 0; k < 8; k++) p.push({ x: Math.round(c.x + Math.cos((k * Math.PI) / 4) * raggio), z: Math.round(c.z + Math.sin((k * Math.PI) / 4) * raggio) });
  return p;
}
export function candidatiPosto(c, raggio) {
  const p = [{ x: c.x, z: c.z }];
  for (const m of [1, 2, 3]) for (let k = 0; k < 8; k++) p.push({ x: Math.round(c.x + Math.cos((k * Math.PI) / 4) * raggio * m), z: Math.round(c.z + Math.sin((k * Math.PI) / 4) * raggio * m) });
  return p;
}
// Regola 69 (visto nel gioco l'11/12: l'insediamento in cima a una collina sporgeva nel vuoto). Una zona va in un posto
// asciutto e piano: tra i 9 punti di campioniZona al massimo SALTO_MAX blocchi di dislivello. Il piano sta all'altezza
// di mezzo (mediana) dei 9 punti.
export const SALTO_MAX = 6;
export const altezzaZona = (h) => [...h].sort((a, b) => a - b)[Math.floor(h.length / 2)];
// Tra i posti valutati ({ bagnato, salto }) nell'ordine di candidatiPosto: il primo asciutto e piano, se no
// l'asciutto meno ripido; undefined se sono tutti bagnati.
export function sceltaPosto(v) {
  const asciutti = v.filter((p) => !p.bagnato);
  return asciutti.find((p) => p.salto <= SALTO_MAX) ?? asciutti.reduce((m, p) => (!m || p.salto < m.salto ? p : m), undefined);
}
// Sotto la piattaforma (raggio dal centro, quadrata) un terrapieno di terra fino a `sotto`; intorno una scarpata larga
// LARGO_SCARPATA che scende di 1 blocco a ogni passo (si sale saltando). Dà fin dove riempire la colonna (dx, dz)
// dal suolo in su, o undefined se fuori.
export const LARGO_SCARPATA = 8;
export function cimaTerrapieno(dx, dz, raggio, y, sotto) {
  const e = Math.max(Math.abs(dx), Math.abs(dz)) - raggio;
  if (e <= 0) return sotto;
  return e > LARGO_SCARPATA ? undefined : y - e;
}

// Le missioni: missioni_dati.js.
