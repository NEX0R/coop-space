// Terra Bruciata, regola 11 e restyle del giro 4 (regole 87-92, pianta B "due piani" scelta da Nexor l'11/12):
// la pianta del bunker. Regole pure (senza @minecraft/server), provate da sole.
// Coordinate LOCALI: x verso est, z verso sud, y = 0 il pavimento del piano di sotto.
// Tutto sotto terra: il guscio di cemento va da y 0 a y 11 (BUNKER.tetto), sopra 3 strati di terra e l'erba a y
// SUPERFICIE (15). Le forme e le altezze cambiano da stanza a stanza (regola 87):
//   sotto (pavimento y 0): il capannone alto 9 (Officina x 15-26 + Garage x 27-51, z 14-43) con il portone nel muro
//     sud (z 44); a ovest Fabbrica di armi, Fabbrica di armature e la sala dell'Estrattore (alta 7); a est la Serra
//     (alta 9) e gli Animali (alti 5).
//   sopra (pavimento y 5): Camera, Armeria e Infermeria a nord (z 1-12), con le porte sulla balconata (z 14-18) che
//     guarda nel capannone; dalla balconata una scala di mezze lastre scende nel garage.
//   Le stanze future (`futura`) non si costruiscono: restano cemento finché non si sbloccano (regola 91).
//   Fuori: la piazzola (z 45-48) sotto l'architrave, la rampa a cielo aperto (z 49-78, corsia x 30-36) che sale di
//   mezzo blocco ogni blocco fino all'erba, il piazzale di ghiaia (z 79-93).

export const SUPERFICIE = 15; // y dell'erba sopra il bunker: si cammina a y 16
export const BUNKER = { x2: 72, z2: 44, tetto: 11 }; // il guscio: da 0 a x2, da 0 a z2, da y 0 a y tetto
export const CENTRO_ENTRATA = 33; // x del centro della corsia
export const PIAZZOLA = { z1: 45, z2: 48 }; // in piano, davanti al portone: la rampa parte quando il pick-up è fuori dall'architrave
export const RAMPA = { x1: 30, x2: 36, z1: 49, z2: 48 + 2 * SUPERFICIE }; // mezzo blocco di salita ogni blocco
export const ARCHITRAVE = { y1: 6, y2: 7, z1: 45, z2: 46 }; // 5 blocchi d'aria sopra la piazzola
export const PORTONE_BUNKER = { x: 31, y: 1, z: 44, asse: 0 }; // angolo in basso a ovest del portone 5x4
export const PIAZZALE = { x1: 22, x2: 44, z1: RAMPA.z2 + 1, z2: RAMPA.z2 + 15 };
// Il pick-up per le prove di passaggio: come "minecraft:collision_box" in entities/pickup.json.
export const SAGOMA_PICKUP = { largo: 3, alto: 2.25 };
// Stili dell'entrata (10/12): per ogni y, fin dove arriva l'aria a destra e a sinistra del centro (la corsia è 3).
export const STILI_ENTRATA = {
  dritti: () => 3, // muri dritti di cemento
  gradoni: (y) => (y <= 5 ? 3 : y <= 10 ? 5 : 7), // muri a gradoni con i ripiani d'erba
  scarpata: (y) => 3 + Math.max(0, y - 5), // muro basso, poi una scarpata di terra a gradini
};
export const STILE_ENTRATA = "gradoni";

// Il capannone (Officina + Garage), la balconata del piano di sopra e la scala che ci sale dal garage.
export const CAPANNONE = { x1: 15, x2: 51, z1: 14, z2: 43, y2: 9 };
export const BALCONATA = { x1: 15, x2: 51, z1: 14, z2: 18, y: 5 }; // pavimento a y 5, ringhiera sul bordo (z 18)
export const SCALA = { x1: 45, x2: 47, z1: 19, z2: 28 }; // sale verso nord: a z2 mezzo blocco, a z1 il piano della balconata
export const CORTILE = { x1: 1, x2: 13, z1: 34, z2: 43, y1: 1, y2: 7 }; // la sala dell'Estrattore
export const PORTA_CORTILE = { x1: 14, x2: 14, z1: 37, z2: 39, y1: 1, y2: 3 };
export const ESTRATTORE = { x: 7, y: 1, z: 38 }; // il blocco che si ripara, in mezzo alla torre
export const CASSA_ESTRATTORE = { x: 7, y: 1, z: 41 };
export const SERBATOIO = { x: 47, y: 1, z: 38 }; // il rubinetto davanti alla cisterna grande
export const POSTO_PICKUP = { x: 33.5, y: 1, z: 32.5 }; // in mezzo al garage, davanti al portone
export const RECINTO = { x1: 56, x2: 68, z1: 32, z2: 41 }; // stanza Animali
export const CAMPO = { x1: 56, x2: 68, z1: 17, z2: 25, acqua: 21 }; // stanza Serra

// Stanze: il vuoto (x, y, z da 1 a 2: il pavimento è a y1 - 1), la porta (un buco nel muro), il cartello con il nome
// (wall_sign, `verso` = facing_direction: 2 nord, 3 sud, 4 ovest, 5 est) e il pannello al muro, solo dove serve:
// nelle altre stanze i potenziamenti si fanno dall'oggetto principale (regola 88, `oggetti()`).
const porta = (x1, x2, z1, z2, y1) => ({ x1, x2, z1, z2, y1, y2: y1 + 2 });
const sopra = (id, nome, x1, x2, px, altro = {}) => ({ id, nome, x1, x2, z1: 1, z2: 12, y1: 6, y2: 10, porta: porta(px - 1, px + 1, 13, 13, 6), cartello: { x: px, y: 9, z: 14, verso: 3 }, ...altro });
const ovest = (id, nome, z1, z2, pz) => ({ id, nome, x1: 1, x2: 13, z1, z2, y1: 1, y2: 5, porta: porta(14, 14, pz - 1, pz + 1, 1), cartello: { x: 15, y: 4, z: pz, verso: 5 } });
const est = (id, nome, z1, z2, y2, pz, pannello) => ({ id, nome, x1: 53, x2: 71, z1, z2, y1: 1, y2, porta: porta(52, 52, pz - 1, pz + 1, 1), cartello: { x: 51, y: 4, z: pz, verso: 4 }, pannello });
export const STANZE = [
  sopra("accesso", "Camera", 15, 24, 20, { pannello: { x: 23, y: 7, z: 12, verso: "north" } }),
  sopra("armeria", "Armeria", 26, 34, 30),
  sopra("infermeria", "Infermeria", 36, 44, 40),
  { ...sopra("libero_1", "Spazio libero", 46, 51, 49), futura: true },
  { id: "officina", nome: "Officina", x1: 15, x2: 26, z1: 14, z2: 43, y1: 1, y2: 9, cartello: { x: 20, y: 4, z: 43, verso: 2 } },
  { id: "garage", nome: "Garage", x1: 27, x2: 51, z1: 14, z2: 43, y1: 1, y2: 9, cartello: { x: 40, y: 4, z: 43, verso: 2 }, pannello: { x: 43, y: 2, z: 43, verso: "north" } },
  ovest("fabbrica_armi", "Fabbrica di armi", 14, 22, 18),
  ovest("fabbrica_armature", "Fabbrica di armature", 24, 32, 28),
  est("serra", "Serra", 14, 28, 9, 21, { x: 53, y: 2, z: 24, verso: "east" }),
  est("animali", "Animali", 30, 43, 5, 36, { x: 53, y: 2, z: 39, verso: "east" }),
  { id: "libero_2", nome: "Spazio libero", x1: 53, x2: 71, z1: 1, z2: 12, y1: 1, y2: 5, porta: porta(61, 63, 13, 13, 1), cartello: { x: 62, y: 4, z: 14, verso: 3 }, futura: true },
  { id: "libero_3", nome: "Spazio libero", x1: 1, x2: 13, z1: 1, z2: 12, y1: 1, y2: 5, porta: porta(6, 8, 13, 13, 1), cartello: { x: 7, y: 4, z: 14, verso: 3 }, futura: true },
];
export const stanza = (id) => STANZE.find((s) => s.id === id);
export const CARTELLO_ESTRATTORE = { x: 15, y: 4, z: 38, verso: 5, testo: "§lEstrattore" };

// Regola 13: la riga che compare la prima volta che si entra in una stanza.
export const SPIEGAZIONI = {
  accesso: "Camera: qui rinasci. Dalla balconata la scala scende nel garage e al portone.",
  garage: "Garage: qui si parcheggia il pick-up. La cisterna tiene la benzina; il portone porta alla rampa.",
  officina: "Officina: tocca il banco da lavoro per i rottami e i progetti. A ovest le fabbriche e l'estrattore.",
  armeria: "Armeria: tocca un armadietto per il tuo kit (una volta sola).",
  fabbrica_armi: "Fabbrica di armi: tocca il banco per creare, riparare e potenziare le armi.",
  fabbrica_armature: "Fabbrica di armature: tocca il banco per creare, riparare e potenziare le armature.",
  infermeria: "Infermeria: l'infermiere golem ti cura se resti qui. Toccalo per migliorarla.",
  serra: "Serra: piante che crescono piano. Raccogli a mano.",
  animali: "Animali: galline e mucca. Raccogli a mano.",
};

// Quale stanza contiene il punto locale (x, y, z)? undefined nei muri, sulla balconata vista da fuori o fuori.
// Il pavimento conta come la stanza (y1 - 1): così un blocco posato a terra è nella stanza.
export function stanzaIn(x, y, z) {
  return STANZE.find((s) => x >= s.x1 && x < s.x2 + 1 && z >= s.z1 && z < s.z2 + 1 && y >= s.y1 - 1 && y < s.y2 + 1);
}

// Dove stanno porta, pannello e cartello di una stanza, e il centro del pavimento.
export function postiStanza(s) {
  return { porta: s.porta, pannello: s.pannello, cartello: s.cartello, centro: { x: (s.x1 + s.x2 + 1) / 2, y: s.y1, z: (s.z1 + s.z2 + 1) / 2 } };
}
export const PARTENZA = { x: 20.5, y: 6, z: 8.5 }; // dove si rinasce: in mezzo alla Camera, davanti ai letti
export const CARTELLO_CREDITI = { x: 24, y: 7, z: 6, verso: 4, testo: "§lTerra Bruciata§r\nun'idea di Lepsy,\nrealizzata con Nexor" };

// Origine del bunker (angolo nord-ovest del pavimento) perché chi è in `pos` sia in mezzo alla Camera.
// Chi è in `pos` sta sul terreno: l'erba sopra il bunker sarà all'altezza del blocco sotto i suoi piedi.
export const origineBunker = (pos) => ({ x: Math.floor(pos.x) - Math.floor(PARTENZA.x), y: Math.floor(pos.y) - 1 - SUPERFICIE, z: Math.floor(pos.z) - Math.floor(PARTENZA.z) });

// Regola 63: il bunker nasce in pianura. I punti da guardare, dal più vicino: dove si è, poi anelli di 8 punti
// ogni PASSO_PIANURA blocchi (fino a 5 anelli, cioè 1280 blocchi). PIANURE = i biomi buoni.
export const PASSO_PIANURA = 256;
export const PIANURE = ["plains", "sunflower_plains"];
export const eUnaPianura = (id) => PIANURE.includes(String(id ?? "").replace(/^minecraft:/, ""));
export function candidatiPianura(x, z, anelli = 5) {
  const punti = [{ x: Math.floor(x), z: Math.floor(z) }];
  for (let r = 1; r <= anelli; r++)
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      punti.push({ x: Math.floor(x) + Math.round(Math.cos(a)) * r * PASSO_PIANURA, z: Math.floor(z) + Math.round(Math.sin(a)) * r * PASSO_PIANURA });
    }
  return punti;
}

// Regola 63, corretta il 11/12: nel mondo vero il bioma si guardava in un punto solo (dove si rinasce) e il bunker,
// largo 83 e lungo 72 (pianta del giro 3), finiva per metà in collina. Ora per ogni candidato si guardano 9 punti sopra tutta l'area
// (angoli, metà dei lati, centro): il posto è buono se sono tutti pianura, asciutti e con al massimo SALTO_BUNKER
// blocchi di dislivello. L'erba del bunker va all'altezza di mezzo dei 9 punti.
export const AREA_BUNKER = { x1: -4, x2: BUNKER.x2 + 4, z1: -4, z2: PIAZZALE.z2 + 2 }; // locale: dal guscio al piazzale
export const SALTO_BUNKER = 6;
// `n` punti per lato (3 = 9 punti), `fuori` blocchi oltre il bordo (per il controllo nel mondo già costruito).
export function campioniArea(o, n = 3, fuori = 0) {
  const x1 = AREA_BUNKER.x1 - fuori, x2 = AREA_BUNKER.x2 + fuori, z1 = AREA_BUNKER.z1 - fuori, z2 = AREA_BUNKER.z2 + fuori;
  const passi = [...Array(n).keys()].map((k) => k / (n - 1));
  return passi.flatMap((fx) => passi.map((fz) => ({ x: o.x + Math.round(x1 + (x2 - x1) * fx), z: o.z + Math.round(z1 + (z2 - z1) * fz) })));
}
export const campioniBunker = (posto) => campioniArea(origineBunker(posto));
// `v` = i 9 punti valutati ({ bioma, h, bagnato }): quanti in pianura, se c'è acqua, il dislivello, se è buono.
export function votoPianura(v) {
  const h = v.filter((p) => p.h !== undefined).map((p) => p.h);
  const pianure = v.filter((p) => eUnaPianura(p.bioma)).length, bagnato = v.some((p) => p.bagnato || p.h === undefined);
  const salto = h.length ? Math.max(...h) - Math.min(...h) : Infinity;
  return { pianure, bagnato, salto, buono: pianure === v.length && !bagnato && salto <= SALTO_BUNKER, h: h.length ? [...h].sort((a, b) => a - b)[Math.floor(h.length / 2)] : undefined };
}
// Tra i candidati valutati ({ voto, ... }) in ordine di distanza: il primo buono; se no il migliore asciutto con
// almeno 6 punti su 9 in pianura (più pianura, poi meno dislivello); se no undefined (il bunker resta dov'è).
export function sceltaPianura(valutati) {
  const buono = valutati.find((c) => c.voto.buono);
  if (buono) return buono;
  const ok = valutati.filter((c) => !c.voto.bagnato && c.voto.pianure >= 6);
  return ok.reduce((m, c) => (!m || c.voto.pianure > m.voto.pianure || (c.voto.pianure === m.voto.pianure && c.voto.salto < m.voto.salto) ? c : m), undefined);
}

// La rampa: per ogni z, di quanti mezzi blocchi sale il punto dove si cammina sopra il pavimento del garage
// (a z1 mezzo blocco, a z2 2·SUPERFICIE mezzi blocchi, cioè l'erba), e a che y si cammina.
export const mezziRampa = (z) => z - RAMPA.z1 + 1;
export const sopraRampa = (z) => 1 + mezziRampa(z) / 2;

export const BLOCCHI = {
  muro: "minecraft:light_gray_concrete",
  pavimento: "minecraft:smooth_stone",
  luce: "minecraft:sea_lantern",
  chiuso: "minecraft:cracked_stone_bricks",
  terra: "minecraft:dirt",
  erba: "minecraft:grass_block",
  ghiaia: "minecraft:gravel",
  base: "minecraft:stone",
  rampa: "minecraft:smooth_stone_slab",
  giallo: "minecraft:yellow_concrete",
  nero: "minecraft:black_concrete",
  macchia: "minecraft:gray_concrete",
  muschio: "minecraft:mossy_cobblestone",
  ringhiera: "minecraft:iron_bars",
  lanterna: "minecraft:lantern",
  sacchi: "minecraft:packed_mud",
  sacchi_sopra: "minecraft:mud_brick_slab",
  ragnatela: "minecraft:web",
  tappeto: "minecraft:moss_carpet",
  rampicante: "minecraft:vine",
  recinto: "minecraft:oak_fence",
  lampada: "minecraft:verdant_froglight",
  aria: "minecraft:air",
};

// Le stanze future sbloccate (regola 91) si costruiscono con gli stessi pezzi: vuoto, pavimento, porta, luci.
export function pezziStanza(s, riempi, B = BLOCCHI) {
  riempi(s.x1, s.y1, s.z1, s.x2, s.y2, s.z2, B.aria);
  riempi(s.x1, s.y1 - 1, s.z1, s.x2, s.y1 - 1, s.z2, s.pavimento ?? B.pavimento);
  if (s.porta) riempi(s.porta.x1, s.porta.y1, s.porta.z1, s.porta.x2, s.porta.y2, s.porta.z2, B.aria);
  for (let x = s.x1 + 1; x <= s.x2; x += 4) for (let z = s.z1 + 1; z <= s.z2; z += 4) riempi(x, s.y2 + 1, z, x, s.y2 + 1, z, B.luce);
}

// Quello che sta dentro il vuoto delle stanze ma è muratura: balconata, ringhiera, pilastri, scala, lampade della Serra.
// Riempimenti { da, a, blocco }; servono anche alla regola 92 (non si rompono).
export function strutture() {
  const B = BLOCCHI, p = [], b = BALCONATA, sc = SCALA;
  const riempi = (x1, y1, z1, x2, y2, z2, blocco) => p.push({ da: [x1, y1, z1], a: [x2, y2, z2], blocco });
  riempi(b.x1, b.y, b.z1, b.x2, b.y, b.z2, B.pavimento);
  riempi(b.x1, b.y + 1, b.z2, sc.x1 - 1, b.y + 1, b.z2, B.ringhiera);
  riempi(sc.x2 + 1, b.y + 1, b.z2, b.x2, b.y + 1, b.z2, B.ringhiera);
  for (const x of [20, 26, 38]) riempi(x, 1, b.z2, x, b.y - 1, b.z2, B.muro); // pilastri sotto la balconata
  // La scala: a ogni blocco verso nord mezzo blocco più su, fino al pavimento della balconata.
  for (let z = sc.z1; z <= sc.z2; z++) {
    const k = sc.z2 - z + 1, pieni = Math.floor(k / 2);
    if (pieni) riempi(sc.x1, 1, z, sc.x2, pieni, z, B.muro);
    if (k % 2) riempi(sc.x1, pieni + 1, z, sc.x2, pieni + 1, z, B.rampa);
  }
  riempi(sc.x2 + 1, 2, sc.z1, sc.x2 + 1, 2, sc.z2, B.ringhiera); // corrimano verso il garage
  // Serra alta 9: lampade appese a 4 blocchi dal campo (dal soffitto la luce non basterebbe alle piante).
  for (const x of [58, 62, 66])
    for (const z of [18, 24]) {
      riempi(x, 6, z, x, 9, z, B.ringhiera);
      riempi(x, 5, z, x, 5, z, B.lampada);
    }
  return p;
}

// I pezzi da mettere, in ordine. Riempimenti { da: [x,y,z], a: [x,y,z], blocco }.
export function pezziBunker(stile = STILE_ENTRATA) {
  const B = BLOCCHI, p = [], S = SUPERFICIE;
  const riempi = (x1, y1, z1, x2, y2, z2, blocco) => p.push({ da: [x1, y1, z1], a: [x2, y2, z2], blocco });
  // Terreno: una base di pietra, poi tutto pieno di terra fino all'erba (riempie grotte e buchi), così il
  // bunker è sempre sotto terra. Sopra l'erba il terreno resta com'è, tranne intorno all'ingresso.
  const terreno = (x1, z1, x2, z2) => {
    riempi(x1, -3, z1, x2, -1, z2, B.base);
    riempi(x1, 0, z1, x2, S - 1, z2, B.terra);
    riempi(x1, S, z1, x2, S, z2, B.erba);
  };
  terreno(-4, -4, BUNKER.x2 + 4, BUNKER.z2 + 4);
  // Piazzale e ingresso: terreno spianato all'altezza dell'erba.
  terreno(PIAZZALE.x1 - 2, BUNKER.z2 + 1, PIAZZALE.x2 + 2, PIAZZALE.z2 + 2);
  riempi(PIAZZALE.x1 - 2, S + 1, BUNKER.z2 + 1, PIAZZALE.x2 + 2, S + 16, PIAZZALE.z2 + 2, B.aria);
  // Il guscio pieno, poi si scavano le stanze (non le future) e la sala dell'estrattore, con il pavimento di ghiaia.
  riempi(0, 0, 0, BUNKER.x2, BUNKER.tetto, BUNKER.z2, B.muro);
  for (const s of STANZE) if (!s.futura) pezziStanza(s, riempi, B);
  pezziStanza({ ...CORTILE, porta: PORTA_CORTILE, pavimento: B.ghiaia }, riempi, B);
  for (const q of strutture()) p.push(q);
  pezziEntrata(riempi, stile);
  // Piazzale di ghiaia all'altezza dell'erba.
  riempi(PIAZZALE.x1, S, PIAZZALE.z1, PIAZZALE.x2, S, PIAZZALE.z2, B.ghiaia);
  return p;
}

// Un numero da 0 a 1 sempre uguale per lo stesso punto: crepe, muschio e rampicanti senza Math.random.
export function caso(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Fondo della trincea dell'entrata: la y del blocco pieno più alto della colonna (dx dal centro, z), dove
// sopra c'è aria (sulla corsia può esserci una mezza lastra in più). Fuori dalla trincea: SUPERFICIE.
export function fondoEntrata(dx, z, stile = STILE_ENTRATA) {
  const w = STILI_ENTRATA[stile];
  const m = z >= RAMPA.z1 ? mezziRampa(z) : 0, corsia = Math.floor(m / 2);
  if (Math.abs(dx) <= 3) return corsia;
  let y = 0;
  while (y <= SUPERFICIE && w(y) < Math.abs(dx)) y++;
  return Math.min(SUPERFICIE, Math.max(y - 1, corsia + (m % 2)));
}

// L'entrata a cielo aperto: piazzola, rampa, muri di contenimento, architrave, parapetti, luci, segni di abbandono.
function pezziEntrata(riempi, stile) {
  const B = BLOCCHI, S = SUPERFICIE, w = STILI_ENTRATA[stile], C = CENTRO_ENTRATA, W = w(S) + 1;
  const zA = PIAZZOLA.z1, zB = RAMPA.z2;
  const uno = (x, y, z, b) => riempi(x, y, z, x, y, z, b);
  // Tutto pieno di cemento (muri di contenimento e il muro sopra il portone); nella scarpata, terra sopra y 5.
  riempi(C - W, 0, BUNKER.z2, C + W, S, zB, B.muro);
  if (stile === "scarpata") riempi(C - W, 6, zA, C + W, S - 1, zB, B.terra);
  for (let z = zA; z <= zB; z++) {
    const m = z >= RAMPA.z1 ? mezziRampa(z) : 0, corsia = Math.floor(m / 2);
    riempi(C - 3, corsia, z, C + 3, corsia, z, B.pavimento);
    riempi(C - 3, corsia + 1, z, C + 3, S, z, B.aria);
    if (m % 2) riempi(C - 3, corsia + 1, z, C + 3, corsia + 1, z, B.rampa);
    for (let dx = 4; dx < W; dx++)
      for (const x of [C - dx, C + dx]) {
        const f = fondoEntrata(dx, z, stile);
        const ripiano = f > corsia + (m % 2) || f === S; // il gradone è più alto della rampa: erba (se no un cordolo)
        uno(x, f, z, ripiano ? B.erba : B.muro);
        if (f < S) riempi(x, f + 1, z, x, S, z, B.aria);
        if (ripiano && f < S && caso(x, f, z) < 0.25) uno(x, f + 1, z, B.tappeto);
      }
  }
  // Il vano del portone (il portone lo mette lo script) e l'architrave a strisce gialle e nere.
  const g = PORTONE_BUNKER, a = ARCHITRAVE, wa = w(a.y1) + 1;
  riempi(g.x, g.y, g.z, g.x + 4, g.y + 3, g.z, B.aria);
  riempi(C - wa, a.y1, a.z1, C + wa, a.y2, a.z2, B.muro);
  for (let x = C - wa; x <= C + wa; x++) uno(x, a.y1, a.z2, (x + 100) % 2 ? B.giallo : B.nero);
  for (const x of [C - w(a.y1 - 1), C + w(a.y1 - 1)]) uno(x, a.y1 - 1, a.z1, B.ragnatela);
  // Muri: crepe, macchie e muschio in basso, dove si vedono. Luci nei muri lungo la corsia.
  for (let z = zA; z <= zB; z++)
    for (let y = 1; y <= S; y++)
      for (const verso of [-1, 1]) {
        const dentro = w(y), x = C + verso * (dentro + 1);
        const fondo = fondoEntrata(dentro, z, stile);
        if (y <= fondo || (stile === "scarpata" && y > 5) || (z <= a.z2 && y >= a.y1)) continue;
        const r = caso(x, y, z);
        if (y <= fondo + 2 && r < 0.3) uno(x, y, z, B.muschio);
        else if (r < 0.1) uno(x, y, z, B.chiuso);
        else if (r < 0.2) uno(x, y, z, B.macchia);
      }
  for (let z = zA + 1; z <= zB; z += 5) {
    const m = z >= RAMPA.z1 ? mezziRampa(z) : 0, y = Math.floor(m / 2) + (m % 2) + 2;
    if (y <= S) for (const verso of [-1, 1]) uno(C + verso * (w(y) + 1), y, z, B.luce);
  }
  // Parapetti: ringhiera sul bordo, colonnine di cemento con una lanterna; ringhiera anche sopra il portone.
  for (let z = BUNKER.z2; z <= zB; z++)
    for (const x of [C - W, C + W]) {
      const colonna = (z - BUNKER.z2) % 6 === 0;
      if (!colonna && caso(x, S + 1, z) < 0.12) continue; // un pezzo di ringhiera caduto
      uno(x, S + 1, z, colonna ? B.muro : B.ringhiera);
      if (colonna) uno(x, S + 2, z, B.lanterna);
    }
  riempi(C - W + 1, S + 1, BUNKER.z2, C + W - 1, S + 1, BUNKER.z2, B.ringhiera);
  // Sacchi di sabbia ai lati della rampa, in cima.
  for (const verso of [-1, 1])
    for (let k = 1; k <= 3; k++) {
      const x = C + verso * (W + k);
      riempi(x, S + 1, zB - 1, x, S + 1, zB + 1, B.sacchi);
      if (k < 3) riempi(x, S + 2, zB, x, S + 2, zB + 1, B.sacchi_sopra);
    }
}

// Regola 2 delle correzioni del 10/12: il pick-up passa dal garage al piazzale senza incastrarsi. Si sposta la
// sagoma del pick-up lungo la corsia a passi di mezzo blocco; `solido(x, y, z)` dice "pieno", "lastra" o
// undefined (aria, rampicanti, il portone che si apre). Restituisce i punti dove non passa ([] = passa).
// Sopra il pick-up servono `margine` blocchi liberi (al portone, alto 4 per scelta di Nexor, solo 1,5).
export function passaggioPickup(solido, sagoma = SAGOMA_PICKUP, margine = 2) {
  const problemi = [], cx = CENTRO_ENTRATA + 0.5, mezzo = sagoma.largo / 2, largo = mezzo + margine / 2;
  const celle = (a, b) => { const c = []; for (let v = Math.floor(a); v < b; v++) c.push(v); return c; };
  let sotto = 1; // il pavimento del garage
  for (let cz = BUNKER.z2 - 3.5; cz <= PIAZZALE.z1 + 2.5; cz += 0.5) {
    const zs = celle(cz - mezzo, cz + mezzo);
    // Su cosa poggia: la cosa più alta sotto la sagoma, raggiungibile con un gradino di 1 blocco e 1/16.
    let nuovo = -Infinity;
    for (const x of celle(cx - mezzo, cx + mezzo))
      for (const z of zs)
        for (let y = Math.floor(sotto + 1.0625); y >= Math.floor(sotto) - 2; y--) {
          const t = solido(x, y, z);
          if (!t) continue;
          const cima = y + (t === "lastra" ? 0.5 : 1);
          if (cima <= sotto + 1.0625) { nuovo = Math.max(nuovo, cima); break; }
        }
    if (nuovo === -Infinity) { problemi.push(`z ${cz}: niente sotto`); break; }
    sotto = nuovo;
    // Sopra: libero per la larghezza del pick-up + margine e l'altezza del pick-up + margine.
    const su = sagoma.alto + (zs.includes(PORTONE_BUNKER.z) ? 1.5 : margine);
    for (const x of celle(cx - largo, cx + largo))
      for (const z of zs)
        for (let y = Math.floor(sotto); y < sotto + su; y++) {
          const t = solido(x, y, z);
          const base = y, cima = y + (t === "lastra" ? 0.5 : 1);
          if (t && cima > sotto + 0.001 && base < sotto + su) problemi.push(`z ${cz}: ${t} a ${x},${y},${z}`);
        }
    if (problemi.length > 3) break;
  }
  return problemi;
}

// Regole 88-90: gli oggetti principali delle stanze, più grandi di un blocco. Toccandone un pezzo qualsiasi si apre
// il menu della stanza (Migliora compreso) o si usa l'oggetto. `azione`: "pannello" (menu della stanza `stanza`),
// "serbatoio" (versare benzina), "estrattore" (ripararlo, migliorarlo). I blocchi "coop:" hanno il loro componente.
export function oggetti() {
  const lista = [];
  const ogg = (id, azione, stanza, blocchi) => lista.push({ id, azione, stanza, blocchi });
  const b = (x, y, z, blocco, stati) => ({ pos: { x, y, z }, blocco, ...(stati ? { stati } : {}) });
  // Officina: il banco da lavoro 6x2 (piano di legno a mezz'altezza) con le piastre e una lanterna sopra.
  const banco = [];
  for (let x = 18; x <= 23; x++) for (const z of [30, 31]) banco.push(b(x, 1, z, "minecraft:spruce_slab", { "minecraft:vertical_half": "top" }));
  banco.push(b(18, 2, 30, "minecraft:lantern"), b(20, 2, 31, "minecraft:heavy_weighted_pressure_plate"), b(22, 2, 30, "minecraft:light_weighted_pressure_plate"));
  ogg("banco_officina", "pannello", "officina", banco);
  // Armeria (regola 90): 2 armadietti di ferro alti 2 contro il muro nord.
  const arm = [];
  for (const x of [28, 32]) for (const alto of [false, true]) arm.push(b(x, alto ? 7 : 6, 1, "coop:armadietto", { "minecraft:cardinal_direction": "south", "coop:sopra": alto }));
  ogg("armadietti", "pannello", "armeria", arm);
  // Fabbriche: il banco contro il muro ovest.
  ogg("banco_armi", "pannello", "fabbrica_armi", [b(1, 1, 15, "minecraft:blast_furnace"), b(1, 1, 17, "minecraft:smithing_table"), b(1, 1, 18, "minecraft:anvil"), b(1, 1, 19, "minecraft:smithing_table")]);
  ogg("banco_armature", "pannello", "fabbrica_armature", [b(1, 1, 27, "minecraft:loom"), b(1, 1, 28, "minecraft:smithing_table"), b(1, 1, 29, "minecraft:loom"), b(1, 1, 31, "minecraft:cauldron")]);
  // Garage (regola 89): la cisterna 3x3x3 di rame ossidato con una fascia nera e l'imbuto in cima; davanti il rubinetto.
  const cis = [b(SERBATOIO.x, SERBATOIO.y, SERBATOIO.z, "coop:serbatoio")];
  for (let x = 46; x <= 48; x++)
    for (let z = 39; z <= 41; z++)
      for (let y = 1; y <= 3; y++) cis.push(b(x, y, z, y === 2 ? "minecraft:black_concrete" : "minecraft:waxed_weathered_copper"));
  cis.push(b(47, 4, 40, "minecraft:hopper"));
  for (const [x, z] of [[46, 39], [48, 39], [46, 41], [48, 41]]) cis.push(b(x, 4, z, "minecraft:iron_bars"));
  ogg("cisterna", "serbatoio", "garage", cis);
  // Sala dell'estrattore (regola 89): la torre di trivellazione 5x5 alta 6 sopra il blocco della pompa.
  const e = ESTRATTORE, torre = [b(e.x, e.y, e.z, "coop:estrattore")];
  for (let y = 2; y <= 5; y++) torre.push(b(e.x, y, e.z, "minecraft:iron_bars")); // l'asta della trivella
  for (const dx of [-2, 2]) for (const dz of [-2, 2]) for (let y = 1; y <= 5; y++) torre.push(b(e.x + dx, y, e.z + dz, "minecraft:iron_bars"));
  for (let d = -2; d <= 2; d++)
    for (const [x, z] of [[e.x + d, e.z - 2], [e.x + d, e.z + 2], [e.x - 2, e.z + d], [e.x + 2, e.z + d]])
      if (!torre.some((t) => t.pos.x === x && t.pos.y === 6 && t.pos.z === z)) torre.push(b(x, 6, z, (x + z) % 2 ? "minecraft:yellow_concrete" : "minecraft:black_concrete"));
  torre.push(b(e.x, 6, e.z, "minecraft:iron_block")); // la carrucola
  ogg("estrattore", "estrattore", undefined, torre);
  return lista;
}

// Regole 15-21 e 87: l'arredamento delle stanze (oggetti principali compresi). { pos, blocco, stati? } (pos locale).
export function arredi() {
  const a = [];
  const metti = (x, y, z, blocco, stati) => a.push({ pos: { x, y, z }, blocco, ...(stati ? { stati } : {}) });
  for (const o of oggetti()) a.push(...o.blocchi);
  // Camera (regola 78): 2 letti contro il muro nord, un comodino con la lanterna, il baule, la libreria, un tappeto.
  for (const x of [16, 19]) {
    metti(x, 6, 1, "minecraft:bed", { direction: 2, head_piece_bit: true });
    metti(x, 6, 2, "minecraft:bed", { direction: 2, head_piece_bit: false });
  }
  metti(17, 6, 1, "minecraft:barrel");
  metti(17, 7, 1, "minecraft:lantern");
  metti(15, 6, 12, "minecraft:chest");
  for (const y of [6, 7]) metti(24, y, 1, "minecraft:bookshelf");
  for (let x = 17; x <= 22; x++) for (let z = 4; z <= 6; z++) metti(x, 6, z, "minecraft:gray_carpet");
  // Armeria: la rastrelliera tra i due armadietti, barili, un bersaglio.
  metti(30, 7, 1, "coop:rastrelliera", { "minecraft:cardinal_direction": "south" });
  metti(26, 6, 1, "minecraft:barrel");
  metti(34, 6, 1, "minecraft:barrel");
  metti(34, 6, 7, "minecraft:target");
  // Infermeria: tre lettini bianchi, il calderone, l'alambicco.
  for (const x of [37, 40, 43]) for (const z of [1, 2]) metti(x, 6, z, "minecraft:white_wool");
  metti(44, 6, 12, "minecraft:cauldron");
  metti(36, 6, 12, "minecraft:brewing_stand");
  // Officina: barili, banco degli attrezzi e incudine vicino al muro sud, il baule.
  for (const z of [32, 33, 34]) metti(15, 1, z, "minecraft:barrel");
  metti(15, 2, 32, "minecraft:barrel");
  metti(15, 1, 41, "minecraft:crafting_table");
  metti(15, 1, 42, "minecraft:anvil");
  metti(16, 1, 43, "minecraft:chest");
  // Garage: le strisce gialle del posto del pick-up sul pavimento, barili e baule vicino alla cisterna.
  for (let z = 26; z <= 40; z++) for (const x of [30, 36]) metti(x, 0, z, "minecraft:yellow_concrete");
  metti(51, 1, 43, "minecraft:barrel");
  metti(50, 1, 43, "minecraft:chest");
  // Fabbriche: bauli e barili.
  metti(1, 1, 14, "minecraft:chest");
  metti(11, 1, 14, "minecraft:barrel");
  metti(12, 1, 14, "minecraft:barrel");
  metti(1, 1, 24, "minecraft:barrel");
  metti(1, 1, 32, "minecraft:chest");
  // Serra: campo con un canale d'acqua in mezzo, grano, carote e patate; la compostiera.
  for (let x = CAMPO.x1; x <= CAMPO.x2; x++)
    for (let z = CAMPO.z1; z <= CAMPO.z2; z++) {
      if (z === CAMPO.acqua) { metti(x, 0, z, "minecraft:water"); continue; }
      metti(x, 0, z, "minecraft:farmland");
      metti(x, 1, z, z < CAMPO.acqua - 2 ? "minecraft:wheat" : z < CAMPO.acqua ? "minecraft:carrots" : z < CAMPO.acqua + 3 ? "minecraft:potatoes" : "minecraft:wheat");
    }
  metti(54, 1, 15, "minecraft:composter");
  // Animali: recinto con il cancello verso la porta, fieno.
  for (let x = RECINTO.x1; x <= RECINTO.x2; x++) for (const z of [RECINTO.z1, RECINTO.z2]) metti(x, 1, z, "minecraft:oak_fence");
  for (let z = RECINTO.z1 + 1; z < RECINTO.z2; z++) for (const x of [RECINTO.x1, RECINTO.x2]) metti(x, 1, z, z === 36 && x === RECINTO.x1 ? "minecraft:fence_gate" : "minecraft:oak_fence");
  metti(70, 1, 42, "minecraft:hay_block");
  metti(70, 1, 31, "minecraft:hay_block");
  // Sala dell'estrattore: la cassa delle taniche e due barili.
  metti(CASSA_ESTRATTORE.x, CASSA_ESTRATTORE.y, CASSA_ESTRATTORE.z, "minecraft:chest");
  metti(1, 1, 43, "minecraft:barrel");
  metti(13, 1, 34, "minecraft:barrel");
  // Entrata: rampicanti che scendono dal bordo dei muri della rampa.
  const w = STILI_ENTRATA[STILE_ENTRATA], C = CENTRO_ENTRATA, S = SUPERFICIE;
  for (let z = RAMPA.z1; z <= RAMPA.z2; z++)
    for (const verso of [-1, 1]) {
      if (caso(C + verso, 99, z) > 0.3) continue;
      const lungo = 2 + Math.floor(caso(C, 98, z) * 3);
      for (let y = S; y > S - lungo && w(y) === w(S) && y > fondoEntrata(w(y), z) + 1; y--)
        metti(C + verso * w(y), y, z, "minecraft:vine", { vine_direction_bits: verso > 0 ? 8 : 2 });
    }
  return a;
}

// Il pezzo di oggetto (regola 88) nel punto locale, o undefined.
let mappaOggetti;
export function oggettoIn(x, y, z) {
  if (!mappaOggetti) {
    mappaOggetti = new Map();
    for (const o of oggetti()) for (const q of o.blocchi) mappaOggetti.set(`${q.pos.x},${q.pos.y},${q.pos.z}`, o);
  }
  return mappaOggetti.get(`${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`);
}

// Regola 92: il bunker non si rompe. Un blocco (punto locale) è protetto se sta nel guscio o nell'entrata (dalla base
// di pietra fino all'erba esclusa; l'entrata fino ai parapetti), comprese le stanze future, tranne: le piante della
// Serra (si raccolgono) e quello che un giocatore ha posato nel vuoto di una stanza (non è un arredo né una struttura).
// `sbloccate`: id delle stanze future già costruite.
export const PIANTE_SERRA = ["minecraft:wheat", "minecraft:carrots", "minecraft:potatoes"];
let fissi;
export function protetto(x, y, z, tipo, sbloccate = []) {
  x = Math.floor(x), y = Math.floor(y), z = Math.floor(z);
  if (PIANTE_SERRA.includes(tipo)) return false;
  const W = STILI_ENTRATA[STILE_ENTRATA](SUPERFICIE) + 4;
  const guscio = x >= -4 && x <= BUNKER.x2 + 4 && z >= -4 && z <= BUNKER.z2 + 4 && y >= -3 && y < SUPERFICIE;
  const entrata = Math.abs(x - CENTRO_ENTRATA) <= W && z > BUNKER.z2 && z <= RAMPA.z2 + 2 && y >= -3 && y <= SUPERFICIE + 2;
  if (!guscio && !entrata) return false;
  const dentro = (s) => x >= s.x1 && x <= s.x2 && z >= s.z1 && z <= s.z2 && y >= s.y1 && y <= s.y2;
  const vuoto = STANZE.some((s) => (!s.futura || sbloccate.includes(s.id)) && dentro(s)) || dentro(CORTILE);
  if (!vuoto) return true;
  if (!fissi) {
    fissi = new Set(arredi().map((q) => `${q.pos.x},${q.pos.y},${q.pos.z}`));
    for (const s of STANZE) for (const p of [s.pannello, s.cartello]) if (p) fissi.add(`${p.x},${p.y},${p.z}`);
    for (const p of [CARTELLO_CREDITI, CARTELLO_ESTRATTORE]) fissi.add(`${p.x},${p.y},${p.z}`);
  }
  if (fissi.has(`${x},${y},${z}`)) return true;
  return strutture().some((q) => x >= Math.min(q.da[0], q.a[0]) && x <= Math.max(q.da[0], q.a[0]) && y >= Math.min(q.da[1], q.a[1]) && y <= Math.max(q.da[1], q.a[1]) && z >= Math.min(q.da[2], q.a[2]) && z <= Math.max(q.da[2], q.a[2]));
}

// Divide un riempimento in pezzi di al massimo `lato` x `lato` in pianta (il gioco non vuole volumi enormi).
export function aPezzi(r, lato = 16) {
  const out = [];
  const [x1, y1, z1] = r.da.map((v, i) => Math.min(v, r.a[i]));
  const [x2, y2, z2] = r.da.map((v, i) => Math.max(v, r.a[i]));
  for (let x = x1; x <= x2; x += lato)
    for (let z = z1; z <= z2; z += lato) out.push({ da: [x, y1, z], a: [Math.min(x + lato - 1, x2), y2, Math.min(z + lato - 1, z2)], blocco: r.blocco, ...(r.stati ? { stati: r.stati } : {}) });
  return out;
}
