// Terra Bruciata, regole 6, 26, 27: anelli di distanza, zombie, auto abbandonate, bottino, insediamento.
// Regole pure (senza @minecraft/server), provate da sole. Distanze in blocchi dal centro del bunker.
export const ANELLI = [300, 800, 2000]; // 0-300, 300-800, 800-2000, oltre
export function anello(d) {
  const i = ANELLI.findIndex((r) => d < r);
  return i === -1 ? ANELLI.length : i;
}
export const eNotte = (ora) => ora >= 13000 && ora < 23000; // world.getTimeOfDay()

// Regola 26: quanti zombie intorno a ogni giocatore (di giorno pochi, di notte tanti, di più lontano dal bunker).
export const zombiePerGiocatore = (notte, d) => (notte ? 6 + 4 * anello(d) : 2 + 2 * anello(d));
export const TETTO_ZOMBIE = 40; // in tutto il mondo
export const tipoZombie = (notte, d, caso) => (notte && d > 150 && caso < 0.35 ? "coop:zombie_corridore" : "coop:zombie_lento");
// Zona del bunker (coordinate locali, con l'ingresso, il piazzale, la sala dell'estrattore e un margine): lì non compaiono.
export const nelBunker = (l) => l.x >= -16 && l.x <= 80 && l.z >= -8 && l.z <= 78;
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
// I pezzi dell'insediamento (coordinate locali dal centro, y 0 = il terreno): riempimenti e casse.
export function pezziInsediamento(entrata) {
  const R = RAGGIO_INSEDIAMENTO, p = [], casse = [];
  const riempi = (x1, y1, z1, x2, y2, z2, blocco) => p.push({ da: [x1, y1, z1], a: [x2, y2, z2], blocco });
  riempi(-R - 2, 1, -R - 2, R + 2, 14, R + 2, "minecraft:air");
  riempi(-R - 2, -3, -R - 2, R + 2, -1, R + 2, "minecraft:dirt");
  riempi(-R - 2, 0, -R - 2, R + 2, 0, R + 2, "minecraft:coarse_dirt");
  // Recinzione con un'apertura di 5 verso il bunker (entrata: "nord", "sud", "est", "ovest").
  riempi(-R, 1, -R, R, 1, -R, "minecraft:spruce_fence");
  riempi(-R, 1, R, R, 1, R, "minecraft:spruce_fence");
  riempi(-R, 1, -R, -R, 1, R, "minecraft:spruce_fence");
  riempi(R, 1, -R, R, 1, R, "minecraft:spruce_fence");
  const buco = { nord: [-2, -R, 2, -R], sud: [-2, R, 2, R], ovest: [-R, -2, -R, 2], est: [R, -2, R, 2] }[entrata];
  riempi(buco[0], 1, buco[1], buco[2], 1, buco[3], "minecraft:air");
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
// Il blocco della strada in un punto: ghiaia, terra battuta, qualche buca.
export const bloccoStrada = (caso) => (caso < 0.06 ? "buca" : caso < 0.55 ? "minecraft:gravel" : caso < 0.85 ? "minecraft:coarse_dirt" : "minecraft:grass_path");

// Le missioni: missioni_dati.js.
