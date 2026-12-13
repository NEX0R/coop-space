// La mappa del Deathmatch: una città in rovina di 64x64 blocchi, sempre uguale (niente caso vero: un "seme" fisso).
// Solo dati, nessuna API di Minecraft: arena.js la costruisce nel mondo, scripts/prove-deathmatch.mjs la controlla.
// Coordinate locali: x e z da 0 a 63, y = 0 è il terreno (si cammina a y = 1). La hub sta fuori, a sud (z 66-78).
//
// Pianta (nord in alto). Le due metà sono uguali girate di mezzo giro: nessuna squadra parte avvantaggiata.
//   NO: Palazzo degli uffici (3 piani, crollato in un angolo)   NE: Condominio di mattoni (2 piani)
//   O : partenza dei Blu, in fondo alla strada                  E : partenza dei Rossi
//   SO: Condominio (girato)                                     SE: Palazzo degli uffici (girato)
//   Al centro la piazza con il cratere; due strade a croce con auto bruciate, barricate e macerie.

export const LATO = 64;
export const VERSIONE_CITTA = 1;
const MAX = LATO - 1;

// Numeri "a caso" ma sempre uguali, e uguali nei due punti simmetrici della mappa.
function hash(x, z, sale = 0) {
  const [a, b] = x + z * LATO <= MAX - x + (MAX - z) * LATO ? [x, z] : [MAX - x, MAX - z];
  let h = (a * 374761393 + b * 668265263 + sale * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function progettoCitta() {
  const ops = [];
  const box = (x1, y1, z1, x2, y2, z2, blocco) =>
    ops.push({ da: [Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2)], a: [Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2)], blocco });
  const blocco = (x, y, z, b) => box(x, y, z, x, y, z, b);
  // Quello che si costruisce in una metà si ripete, girato, nell'altra.
  const metà = [];
  const boxM = (x1, y1, z1, x2, y2, z2, b) => metà.push([x1, y1, z1, x2, y2, z2, b]);
  const bloccoM = (x, y, z, b) => boxM(x, y, z, x, y, z, b);

  // 1. Terreno e aria sopra.
  box(0, 1, 0, MAX, 30, MAX, "air");
  box(0, -3, 0, MAX, -1, MAX, "stone");
  box(0, 0, 0, MAX, 0, MAX, "coarse_dirt");
  const strada = (x, z) => (z >= 27 && z <= 36) || (x >= 27 && x <= 36);
  const piazza = (x, z) => x >= 24 && x <= 39 && z >= 24 && z <= 39;
  for (let x = 1; x < MAX; x++)
    for (let z = 1; z < MAX; z++) {
      const r = hash(x, z, 1);
      if (piazza(x, z)) blocco(x, 0, z, r < 0.3 ? "cracked_stone_bricks" : r < 0.4 ? "mossy_stone_bricks" : "stone_bricks");
      else if (strada(x, z)) {
        const bordo = z === 27 || z === 36 || x === 27 || x === 36;
        blocco(x, 0, z, bordo ? "smooth_stone" : r < 0.08 ? "gravel" : r < 0.16 ? "cobblestone" : r < 0.22 ? "andesite" : "gray_concrete");
      } else if (r < 0.2) blocco(x, 0, z, r < 0.08 ? "gravel" : r < 0.14 ? "podzol" : "dirt");
    }
  // Strisce bianche consumate in mezzo alle strade.
  for (let i = 2; i < MAX - 1; i += 4) {
    if (!piazza(i, 31) && hash(i, 31, 2) > 0.3) box(i, 0, 31, i + 1, 0, 32, "white_concrete");
    if (!piazza(31, i) && hash(31, i, 3) > 0.3) box(31, 0, i, 32, 0, i + 1, "white_concrete");
  }

  // 2. Mura di confine (pietra rotta) e barriera invisibile sopra, fino a y 26.
  for (const [x1, z1, x2, z2] of [[0, 0, MAX, 0], [0, MAX, MAX, MAX], [0, 0, 0, MAX], [MAX, 0, MAX, MAX]]) {
    for (let i = 0; i <= Math.max(x2 - x1, z2 - z1); i++) {
      const x = x1 === x2 ? x1 : x1 + i, z = z1 === z2 ? z1 : z1 + i, r = hash(x, z, 4);
      const alto = 4 + Math.floor(r * 4);
      box(x, 1, z, x, alto, z, r < 0.35 ? "cracked_stone_bricks" : r < 0.55 ? "mossy_stone_bricks" : "stone_bricks");
      box(x, alto + 1, z, x, 26, z, "barrier");
    }
  }

  // 3. Piazza: cratere al centro e quattro piedistalli rotti con un fuoco in cima.
  for (let x = 27; x <= 36; x++)
    for (let z = 27; z <= 36; z++) {
      const d = Math.hypot(x - 31.5, z - 31.5);
      if (d < 2.6) {
        blocco(x, 0, z, "air");
        blocco(x, -1, z, d < 1.5 ? "coal_block" : "coarse_dirt");
      } else if (d < 3.6) blocco(x, 0, z, "coarse_dirt");
      else if (d < 4.4 && hash(x, z, 5) < 0.45) blocco(x, 1, z, hash(x, z, 6) < 0.5 ? "cobblestone" : "gravel");
    }
  for (const [x, z, h] of [[25, 25, 3], [38, 25, 2], [25, 38, 2], [38, 38, 3]]) {
    box(x, 1, z, x, h, z, "chiseled_stone_bricks");
    blocco(x, h + 1, z, "campfire");
  }

  // 4. Palazzo degli uffici (NO): x 3-20, z 3-20, piani a y 0, 5, 10, tetto a 15 mezzo crollato.
  palazzo(boxM, bloccoM);
  // 5. Condominio di mattoni (NE): x 43-60, z 3-18, piani a y 0 e 5, tetto a 10 crollato.
  condominio(boxM, bloccoM);
  // 6. Strada: auto bruciate, barricate di sacchi, macerie, lampioni (metà mappa, poi girata).
  dettagliStrada(boxM, bloccoM);

  for (const [x1, y1, z1, x2, y2, z2, b] of metà) {
    box(x1, y1, z1, x2, y2, z2, b);
    box(MAX - x1, y1, MAX - z1, MAX - x2, y2, MAX - z2, b);
  }

  // Soffitto invisibile: nessuno esce saltando dai tetti (come i muri invisibili delle mappe fatte da voi).
  box(0, 27, 0, MAX, 27, MAX, "barrier");

  // 7. Hub, fuori dalle mura a sud: piazzale con sacchi di sabbia, luci e il tabellone.
  box(20, -3, 64, 43, -1, 80, "stone");
  box(20, 1, 64, 43, 12, 80, "air");
  box(20, 0, 64, 43, 0, 80, "smooth_stone");
  box(20, 1, 64, 43, 2, 64, "smooth_sandstone");
  box(20, 1, 80, 43, 2, 80, "smooth_sandstone");
  box(20, 1, 64, 20, 2, 80, "smooth_sandstone");
  box(43, 1, 64, 43, 2, 80, "smooth_sandstone");
  for (const [x, z] of [[20, 64], [43, 64], [20, 80], [43, 80]]) blocco(x, 3, z, "sea_lantern");
  box(28, 0, 70, 35, 0, 77, "polished_andesite");
  blocco(31, 0, 73, "sea_lantern");
  blocco(32, 0, 73, "sea_lantern");

  const giraM = ([x, y, z]) => [MAX - x, y, MAX - z];
  const blu = [[2, 1, 29], [2, 1, 34], [5, 1, 30], [5, 1, 33]];
  const tuttiMetà = [[3, 1, 31], [8, 1, 9], [48, 1, 8], [26, 1, 28], [31, 1, 5], [12, 1, 24]];
  return {
    ops,
    hub: [31.5, 1, 74.5],
    // Tabellone 3D: tre schermi (ultima partita, classifica, prossima partita) rivolti verso la hub.
    tabellone: [[27.5, 1, 67.5], [31.5, 1, 67.5], [35.5, 1, 67.5]],
    rinascita: {
      blu,
      rossi: blu.map(giraM),
      tutti: [...tuttiMetà, ...tuttiMetà.map(giraM)],
    },
    // Blocchi da controllare dopo la costruzione: se uno manca, la città si rifà.
    controlli: [
      { pos: [0, 26, 0], blocco: "barrier" },
      { pos: [MAX, 26, MAX], blocco: "barrier" },
      { pos: [31, 27, 31], blocco: "barrier" },
      { pos: [3, 9, 3], blocco: "stone_bricks" },
      { pos: [MAX - 3, 9, MAX - 3], blocco: "stone_bricks" },
      { pos: [25, 4, 25], blocco: "campfire" },
      { pos: [31, 0, 73], blocco: "sea_lantern" },
    ],
  };
}

// Rampa di mezzi blocchi lungo z, da y (in cima al pavimento) a y + 5: 10 gradini di mezzo blocco.
function rampa(boxM, x1, x2, zInizio, verso, yPavimento, materiale, mezzo) {
  for (let i = 0; i < 10; i++) {
    const z = zInizio + i * verso, cima = yPavimento + 1 + 0.5 * (i + 1); // altezza dove si cammina
    const pieni = Math.floor(cima) - 1;
    if (pieni >= yPavimento + 1) boxM(x1, yPavimento + 1, z, x2, pieni, z, materiale);
    if (cima % 1) boxM(x1, Math.floor(cima), z, x2, Math.floor(cima), z, mezzo);
  }
}

function palazzo(boxM, bloccoM) {
  const [x1, z1, x2, z2] = [3, 3, 20, 20];
  // Muri con colonne d'angolo, tre piani.
  boxM(x1, 1, z1, x2, 15, z2, "light_gray_concrete");
  boxM(x1 + 1, 1, z1 + 1, x2 - 1, 15, z2 - 1, "air");
  for (const [x, z] of [[x1, z1], [x2, z1], [x1, z2], [x2, z2]]) boxM(x, 1, z, x, 15, z, "stone_bricks");
  for (const y of [5, 10]) boxM(x1 + 1, y, z1 + 1, x2 - 1, y, z2 - 1, "smooth_stone");
  // Finestre su ogni piano e ingressi verso le due strade (est e sud) e verso la piazza.
  for (const yb of [1, 6, 11]) {
    for (let i = x1 + 2; i <= x2 - 2; i += 3) {
      boxM(i, yb + 1, z1, i + 1, yb + 2, z1, "air");
      boxM(i, yb + 1, z2, i + 1, yb + 2, z2, "air");
    }
    for (let i = z1 + 2; i <= z2 - 2; i += 3) {
      boxM(x1, yb + 1, i, x1, yb + 2, i + 1, "air");
      boxM(x2, yb + 1, i, x2, yb + 2, i + 1, "air");
    }
  }
  boxM(x2, 1, 10, x2, 3, 12, "air");
  boxM(10, 1, z2, 12, 3, z2, "air");
  boxM(x2, 1, 17, x2, 3, 18, "air");
  // Rampe: terra → primo piano lungo il muro ovest, primo → secondo lungo il muro est.
  rampa(boxM, x1 + 1, x1 + 2, z1 + 3, 1, 0, "stone_bricks", "stone_brick_slab");
  boxM(x1 + 1, 5, z1 + 3, x1 + 2, 5, z1 + 11, "air");
  rampa(boxM, x2 - 2, x2 - 1, z2 - 3, -1, 5, "stone_bricks", "stone_brick_slab");
  boxM(x2 - 2, 10, z2 - 11, x2 - 1, 10, z2 - 3, "air");
  // Tetto mezzo crollato e buchi nei pavimenti (si spara e si salta tra i piani).
  for (let x = x1 + 1; x < x2; x++)
    for (let z = z1 + 1; z < z2; z++) {
      if (hashLocale(x, z, 7) < 0.55) bloccoM(x, 15, z, hashLocale(x, z, 8) < 0.3 ? "cracked_stone_bricks" : "smooth_stone");
      const libera = x > x1 + 3 && x < x2 - 3; // lontano dalle rampe
      if (libera && hashLocale(x, z, 9) < 0.1) bloccoM(x, 5, z, "air");
      if (libera && hashLocale(x, z, 10) < 0.14) bloccoM(x, 10, z, "air");
    }
  // Crollo nell'angolo nord-est: muri e piani spariscono a gradini, macerie sotto.
  for (let x = 14; x <= x2; x++)
    for (let z = z1; z <= 9; z++) {
      const da = 3 + Math.floor(((x2 - x) + (z - z1)) * 0.9 + hashLocale(x, z, 11) * 2);
      if (da <= 15) boxM(x, da, z, x, 15, z, "air");
      if (x < x2 && z > z1 && hashLocale(x, z, 12) < 0.4) bloccoM(x, 1, z, hashLocale(x, z, 13) < 0.5 ? "cobblestone" : "gravel");
    }
  // Ripari dentro: banconi e casse al piano terra e al primo piano.
  boxM(8, 1, 8, 11, 1, 8, "spruce_planks");
  boxM(13, 1, 14, 13, 1, 17, "spruce_planks");
  boxM(9, 6, 14, 12, 6, 14, "spruce_planks");
  boxM(8, 11, 8, 10, 11, 8, "spruce_planks");
}

function condominio(boxM, bloccoM) {
  const [x1, z1, x2, z2] = [43, 3, 60, 18];
  boxM(x1, 1, z1, x2, 10, z2, "brick_block");
  boxM(x1 + 1, 1, z1 + 1, x2 - 1, 10, z2 - 1, "air");
  for (const [x, z] of [[x1, z1], [x2, z1], [x1, z2], [x2, z2]]) boxM(x, 1, z, x, 10, z, "stone_bricks");
  boxM(x1 + 1, 5, z1 + 1, x2 - 1, 5, z2 - 1, "dark_oak_planks");
  boxM(51, 1, z1 + 1, 51, 4, z2 - 1, "brick_block"); // muro in mezzo con due porte
  boxM(51, 1, 6, 51, 3, 7, "air");
  boxM(51, 1, 13, 51, 3, 14, "air");
  for (const yb of [1, 6]) {
    for (let i = x1 + 2; i <= x2 - 2; i += 4) {
      boxM(i, yb + 1, z1, i + 1, yb + 2, z1, "air");
      boxM(i, yb + 1, z2, i + 1, yb + 2, z2, "air");
    }
    for (let i = z1 + 2; i <= z2 - 2; i += 4) {
      boxM(x1, yb + 1, i, x1, yb + 2, i + 1, "air");
      boxM(x2, yb + 1, i, x2, yb + 2, i + 1, "air");
    }
  }
  boxM(x1, 1, 9, x1, 3, 11, "air"); // ingresso verso la strada
  boxM(46, 1, z2, 48, 3, z2, "air"); // ingresso verso sud
  rampa(boxM, x2 - 2, x2 - 1, z2 - 2, -1, 0, "stone_bricks", "stone_brick_slab");
  boxM(x2 - 2, 5, z2 - 10, x2 - 1, 5, z2 - 2, "air");
  // Tetto crollato a metà, muro ovest del primo piano sfondato.
  for (let x = x1 + 1; x < x2; x++)
    for (let z = z1 + 1; z < z2; z++) if (x > 50 && hashLocale(x, z, 14) < 0.7) bloccoM(x, 10, z, "dark_oak_planks");
  for (let z = z1 + 1; z < z2; z++) {
    const da = 6 + Math.floor(hashLocale(x1, z, 15) * 4);
    boxM(x1, da, z, x1, 10, z, "air");
  }
  boxM(46, 6, 7, 48, 6, 7, "dark_oak_planks");
  boxM(54, 1, 9, 56, 1, 10, "dark_oak_planks");
}

function auto(boxM, x, z, lungaX) {
  const [dx, dz] = lungaX ? [3, 1] : [1, 3];
  boxM(x, 1, z, x + dx, 1, z + dz, "black_concrete");
  if (lungaX) boxM(x + 1, 2, z, x + 2, 2, z + 1, "gray_concrete");
  else boxM(x, 2, z + 1, x + 1, 2, z + 2, "gray_concrete");
}

function dettagliStrada(boxM, bloccoM) {
  auto(boxM, 14, 28, true);
  auto(boxM, 21, 34, true);
  auto(boxM, 28, 9, false);
  auto(boxM, 34, 16, false);
  auto(boxM, 44, 21, true);
  // Sacchi di sabbia: riparo basso (si spara da sopra).
  boxM(9, 1, 28, 9, 1, 30, "smooth_sandstone");
  boxM(9, 1, 33, 9, 1, 35, "smooth_sandstone");
  boxM(18, 1, 31, 19, 1, 32, "smooth_sandstone");
  boxM(28, 1, 21, 30, 1, 21, "smooth_sandstone");
  boxM(33, 1, 4, 35, 1, 4, "smooth_sandstone");
  // Bottega crollata a nord-est della piazza: muro a L alto 3.
  boxM(37, 1, 20, 41, 3, 20, "stone_bricks");
  boxM(41, 1, 20, 41, 3, 25, "stone_bricks");
  boxM(39, 1, 20, 39, 2, 20, "air");
  // Mucchi di macerie.
  for (const [x, z] of [[23, 7], [7, 23], [24, 18], [48, 24], [56, 23]]) {
    boxM(x, 1, z, x + 2, 1, z + 2, "cobblestone");
    bloccoM(x + 1, 2, z + 1, "mossy_cobblestone");
    bloccoM(x, 2, z + 1, "stone_brick_slab");
  }
  // Lampioni spenti ai bordi delle strade.
  for (const [x, z] of [[12, 26], [22, 37], [26, 12], [37, 6]]) boxM(x, 1, z, x, 4, z, "cobblestone_wall");
}

// Come hash, ma senza la simmetria: dentro un edificio (che poi viene girato tutto intero).
function hashLocale(x, z, sale) {
  let h = (x * 374761393 + z * 668265263 + sale * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
