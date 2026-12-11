// Terra Bruciata, regola 11: la pianta del bunker. Regole pure (senza @minecraft/server), provate da sole.
// Coordinate LOCALI: x verso est, z verso sud, y = 0 il pavimento del bunker.
// Tutto sotto terra (regola 11 cambiata il 09/12 da Nexor): il tetto è a y 6, sopra 3 strati di terra e
// l'erba a y SUPERFICIE (10). Entrata (10/12, Nexor): una rampa scavata nel terreno a cielo aperto, larga,
// di mezze lastre (si sale senza saltare, anche con il pick-up), con muri di contenimento, parapetti e luci;
// il portone è in fondo, nel muro del garage, sotto un architrave di cemento. Garage e Officina: una sala sola.
//
//   z 0        muro nord
//   z 1-11     8 stanze a nord (larghe 8, muri in mezzo a x 9, 18, 27...)
//   z 12       muro con le porte
//   z 13-15    corridoio (x 1-71)
//   z 16       muro con le porte
//   z 17-31    a sud: Officina e Garage (una sala sola, x 1-30), Accesso, 4 spazi liberi
//   z 32       muro sud, con il portone del garage (x 21-25, y 1-4)
//   z 33-36    la piazzola davanti al portone, sotto l'architrave (z 33-34, y 6-7)
//   z 37-56    la rampa a cielo aperto (corsia x 20-26): sale da y 1 a y 11, mezzo blocco per ogni blocco
//   z 57-71    il piazzale di ghiaia, all'altezza dell'erba
//   a ovest dell'Officina, sotto terra: la sala dell'Estrattore petrolifero (x -9..-1)

export const BUNKER = { x2: 72, z2: 32, tetto: 6 }; // muri esterni da 0 a x2 e da 0 a z2
export const CORRIDOIO = { x1: 1, x2: 71, z1: 13, z2: 15 };
export const SUPERFICIE = 10; // y dell'erba sopra il bunker: si cammina a y 11
export const CENTRO_ENTRATA = 23; // x del centro della corsia
export const RAMPA = { x1: 20, x2: 26, z1: 37, z2: 56 }; // 20 blocchi, mezzo blocco di salita ciascuno
export const PIAZZOLA = { z1: 33, z2: 36 }; // in piano, davanti al portone: la rampa parte quando il pick-up è fuori dall'architrave
export const ARCHITRAVE = { y1: 6, y2: 7, z1: 33, z2: 34 }; // 5 blocchi d'aria sopra la piazzola
export const PORTONE_BUNKER = { x: 21, y: 1, z: 32, asse: 0 }; // angolo in basso a ovest del portone 5x4
export const PIAZZALE = { x1: 12, x2: 34, z1: 57, z2: 71 };
// Il pick-up per le prove di passaggio: come "minecraft:collision_box" in entities/pickup.json.
export const SAGOMA_PICKUP = { largo: 3, alto: 2.25 };
// Stili dell'entrata (10/12): per ogni y, fin dove arriva l'aria a destra e a sinistra del centro (la corsia è 3).
export const STILI_ENTRATA = {
  dritti: () => 3, // muri dritti di cemento
  gradoni: (y) => (y <= 5 ? 3 : y <= 8 ? 5 : 7), // muri a gradoni con i ripiani d'erba
  scarpata: (y) => 3 + Math.max(0, y - 5), // muro basso, poi una scarpata di terra a gradini
};
export const STILE_ENTRATA = "gradoni";
export const CORTILE = { x1: -9, x2: -1, z1: 18, z2: 30 };
export const PORTA_CORTILE = { x: 0, z: 24 };
export const ESTRATTORE = { x: -5, y: 1, z: 24 };
export const CASSA_ESTRATTORE = { x: -5, y: 1, z: 26 };
export const SERBATOIO = { x: 17, y: 1, z: 18 };
export const POSTO_PICKUP = { x: 23.5, y: 1, z: 24.5 }; // in mezzo al garage
export const RECINTO = { x1: 47, x2: 52, z1: 2, z2: 8 }; // stanza Animali
export const CAMPO = { x1: 38, x2: 43, z1: 2, z2: 10, acqua: 6 }; // stanza Serra

// Stanze. `porta`: x del centro della porta (3 blocchi) nel muro verso il corridoio.
const nord = (i, id, nome) => ({ id, nome, x1: 1 + 9 * i, x2: 8 + 9 * i, z1: 1, z2: 11, lato: "nord", porta: 4 + 9 * i });
export const STANZE = [
  nord(0, "armeria", "Armeria"),
  nord(1, "fabbrica_armi", "Fabbrica di armi"),
  nord(2, "fabbrica_armature", "Fabbrica di armature"),
  nord(3, "infermeria", "Infermeria"),
  nord(4, "serra", "Serra"),
  nord(5, "animali", "Animali"),
  { ...nord(6, "libero_1", "Spazio libero"), libera: true },
  { ...nord(7, "libero_2", "Spazio libero"), libera: true },
  // Officina e Garage: una sala sola (10/12, Nexor), divisa solo per i pannelli e i gradi.
  { id: "officina", nome: "Officina", x1: 1, x2: 15, z1: 17, z2: 31, lato: "sud", porta: 7 },
  { id: "garage", nome: "Garage", x1: 16, x2: 30, z1: 17, z2: 31, lato: "sud", porta: 23 },
  { id: "accesso", nome: "Accesso", x1: 32, x2: 40, z1: 17, z2: 31, lato: "sud", porta: 36 },
  { id: "libero_3", nome: "Spazio libero", x1: 42, x2: 48, z1: 17, z2: 31, lato: "sud", porta: 45, libera: true },
  { id: "libero_4", nome: "Spazio libero", x1: 50, x2: 56, z1: 17, z2: 31, lato: "sud", porta: 53, libera: true },
  { id: "libero_5", nome: "Spazio libero", x1: 58, x2: 64, z1: 17, z2: 31, lato: "sud", porta: 61, libera: true },
  { id: "libero_6", nome: "Spazio libero", x1: 66, x2: 71, z1: 17, z2: 31, lato: "sud", porta: 68, libera: true },
];
export const stanza = (id) => STANZE.find((s) => s.id === id);

// Regola 13: la riga che compare la prima volta che si entra in una stanza.
export const SPIEGAZIONI = {
  accesso: "Accesso: qui rinasci. Il portone del garage porta fuori.",
  garage: "Garage: qui si parcheggia il pick-up. Il serbatoio tiene la benzina; il portone porta alla rampa.",
  officina: "Officina: rottami in pezzi di ricambio. La porta a ovest va all'estrattore.",
  armeria: "Armeria: prendi il tuo kit dalla rastrelliera (una volta sola).",
  fabbrica_armi: "Fabbrica di armi: crea, ripara e potenzia le armi.",
  fabbrica_armature: "Fabbrica di armature: crea, ripara e potenzia le armature.",
  infermeria: "Infermeria: l'infermiere golem ti cura se resti qui.",
  serra: "Serra: piante che crescono piano. Raccogli a mano.",
  animali: "Animali: galline e mucca. Raccogli a mano.",
};

// Quale stanza contiene il punto locale (x, y, z)? undefined nel corridoio o fuori.
export function stanzaIn(x, y, z) {
  if (y < 0 || y > BUNKER.tetto) return undefined;
  return STANZE.find((s) => x >= s.x1 && x < s.x2 + 1 && z >= s.z1 && z < s.z2 + 1);
}

// Dove stanno porta, pannello e cartello di una stanza.
export function postiStanza(s) {
  const nordSud = s.lato === "nord";
  const zMuro = nordSud ? 12 : 16;
  return {
    zMuro,
    porta: { x1: s.porta - 1, x2: s.porta + 1, z: zMuro },
    // Pannello sul muro della porta, dentro la stanza, due blocchi a est della porta; guarda dentro la stanza.
    pannello: { x: s.porta + 3, y: 2, z: nordSud ? 11 : 17, verso: nordSud ? "north" : "south" },
    // Cartello con il nome nel corridoio, sopra la porta (o sul muro, per gli spazi liberi).
    cartello: { x: s.porta, y: s.libera ? 2 : 4, z: nordSud ? 13 : 15, verso: nordSud ? 3 : 2 },
    centro: { x: (s.x1 + s.x2 + 1) / 2, y: 1, z: (s.z1 + s.z2 + 1) / 2 },
  };
}
export const PARTENZA = { x: 36.5, y: 1, z: 26.5 }; // dove si rinasce: in mezzo all'Accesso
export const CARTELLO_CREDITI = { x: 40, y: 2, z: 24, verso: 4, testo: "§lTerra Bruciata§r\nun'idea di Lepsy,\nrealizzata con Nexor" };

// Origine del bunker (angolo nord-ovest del pavimento) perché chi è in `pos` sia in mezzo all'Accesso.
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
// largo 83 e lungo 72, finiva per metà in collina. Ora per ogni candidato si guardano 9 punti sopra tutta l'area
// (angoli, metà dei lati, centro): il posto è buono se sono tutti pianura, asciutti e con al massimo SALTO_BUNKER
// blocchi di dislivello. L'erba del bunker va all'altezza di mezzo dei 9 punti.
export const AREA_BUNKER = { x1: -10, x2: 72, z1: 0, z2: 71 }; // locale: estrattore a ovest, piazzale a sud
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
// (a z1 mezzo blocco, a z2 venti mezzi blocchi = 10, cioè l'erba), e a che y si cammina.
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
  aria: "minecraft:air",
};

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
  terreno(-12, -4, BUNKER.x2 + 4, BUNKER.z2 + 4);
  // Piazzale e ingresso: terreno spianato all'altezza dell'erba.
  terreno(PIAZZALE.x1 - 2, BUNKER.z2 + 1, PIAZZALE.x2 + 2, PIAZZALE.z2 + 2);
  riempi(PIAZZALE.x1 - 2, S + 1, BUNKER.z2 + 1, PIAZZALE.x2 + 2, S + 16, PIAZZALE.z2 + 2, B.aria);
  // Il guscio pieno, poi si scavano corridoio e stanze.
  riempi(0, 0, 0, BUNKER.x2, BUNKER.tetto, BUNKER.z2, B.muro);
  riempi(CORRIDOIO.x1, 1, CORRIDOIO.z1, CORRIDOIO.x2, 5, CORRIDOIO.z2, B.aria);
  riempi(CORRIDOIO.x1, 0, CORRIDOIO.z1, CORRIDOIO.x2, 0, CORRIDOIO.z2, B.pavimento);
  for (const s of STANZE) {
    riempi(s.x1, 1, s.z1, s.x2, 5, s.z2, B.aria);
    riempi(s.x1, 0, s.z1, s.x2, 0, s.z2, B.pavimento);
    const { porta } = postiStanza(s);
    riempi(porta.x1, 1, porta.z, porta.x2, 3, porta.z, s.libera ? B.chiuso : B.aria);
  }
  // Luci nel soffitto: una ogni 4 blocchi nelle stanze e nel corridoio.
  for (const r of [...STANZE, CORRIDOIO])
    for (let x = r.x1 + 1; x <= r.x2; x += 4) for (let z = r.z1 + 1; z <= r.z2; z += 4) riempi(x, BUNKER.tetto, z, x, BUNKER.tetto, z, B.luce);
  // Sala dell'estrattore, sotto terra a ovest dell'Officina: cemento, pavimento di ghiaia, porta dall'Officina.
  const c = CORTILE;
  riempi(c.x1 - 1, 0, c.z1 - 1, -1, BUNKER.tetto, c.z2 + 1, B.muro);
  riempi(c.x1, 1, c.z1, c.x2, 5, c.z2, B.aria);
  riempi(c.x1, 0, c.z1, c.x2, 0, c.z2, B.ghiaia);
  for (let z = c.z1 + 2; z <= c.z2; z += 4) for (const x of [c.x1 + 1, c.x2 - 1]) riempi(x, BUNKER.tetto, z, x, BUNKER.tetto, z, B.luce);
  riempi(PORTA_CORTILE.x, 1, PORTA_CORTILE.z, PORTA_CORTILE.x, 2, PORTA_CORTILE.z, B.aria);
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

// Regole 15-21: l'arredamento delle stanze. { pos, blocco, stati? } (pos locale).
export function arredi() {
  const a = [];
  const metti = (x, y, z, blocco, stati) => a.push({ pos: { x, y, z }, blocco, ...(stati ? { stati } : {}) });
  // Armeria: due rastrelliere sul muro di fondo (guardano verso la porta), barili.
  metti(4, 2, 1, "coop:rastrelliera", { "minecraft:cardinal_direction": "south" });
  metti(5, 2, 1, "coop:rastrelliera", { "minecraft:cardinal_direction": "south" });
  metti(1, 1, 1, "minecraft:barrel");
  metti(8, 1, 1, "minecraft:barrel");
  // Fabbriche e infermeria: qualche mobile.
  metti(11, 1, 2, "minecraft:smithing_table");
  metti(13, 1, 2, "minecraft:grindstone");
  metti(15, 1, 2, "minecraft:blast_furnace");
  metti(20, 1, 2, "minecraft:smithing_table");
  metti(22, 1, 2, "minecraft:loom");
  metti(24, 1, 2, "minecraft:cauldron");
  for (const x of [29, 30, 33, 34]) metti(x, 1, 2, "minecraft:white_wool");
  // Serra: campo con un canale d'acqua in mezzo, grano, carote e patate.
  for (let x = CAMPO.x1; x <= CAMPO.x2; x++)
    for (let z = CAMPO.z1; z <= CAMPO.z2; z++) {
      if (z === CAMPO.acqua) { metti(x, 0, z, "minecraft:water"); continue; }
      metti(x, 0, z, "minecraft:farmland");
      metti(x, 1, z, z < 4 || z > 8 ? "minecraft:wheat" : z < 6 ? "minecraft:carrots" : "minecraft:potatoes");
    }
  // Animali: recinto con il cancello verso la porta, fieno.
  for (let x = RECINTO.x1; x <= RECINTO.x2; x++) for (const z of [RECINTO.z1, RECINTO.z2]) metti(x, 1, z, x === 49 && z === RECINTO.z2 ? "minecraft:fence_gate" : B_RECINTO);
  for (let z = RECINTO.z1 + 1; z < RECINTO.z2; z++) for (const x of [RECINTO.x1, RECINTO.x2]) metti(x, 1, z, B_RECINTO);
  metti(53, 1, 1, "minecraft:hay_block");
  // Officina: banco, incudine, barili. Garage: serbatoio. Cortile: estrattore e la sua cassa.
  metti(2, 1, 30, "minecraft:crafting_table");
  metti(4, 1, 30, "minecraft:anvil");
  metti(1, 1, 18, "minecraft:barrel");
  metti(2, 1, 18, "minecraft:barrel");
  metti(SERBATOIO.x, SERBATOIO.y, SERBATOIO.z, "coop:serbatoio");
  metti(ESTRATTORE.x, ESTRATTORE.y, ESTRATTORE.z, "coop:estrattore");
  metti(CASSA_ESTRATTORE.x, CASSA_ESTRATTORE.y, CASSA_ESTRATTORE.z, "minecraft:chest");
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
const B_RECINTO = "minecraft:oak_fence";

// Divide un riempimento in pezzi di al massimo `lato` x `lato` in pianta (il gioco non vuole volumi enormi).
export function aPezzi(r, lato = 16) {
  const out = [];
  const [x1, y1, z1] = r.da.map((v, i) => Math.min(v, r.a[i]));
  const [x2, y2, z2] = r.da.map((v, i) => Math.max(v, r.a[i]));
  for (let x = x1; x <= x2; x += lato)
    for (let z = z1; z <= z2; z += lato) out.push({ da: [x, y1, z], a: [Math.min(x + lato - 1, x2), y2, Math.min(z + lato - 1, z2)], blocco: r.blocco, ...(r.stati ? { stati: r.stati } : {}) });
  return out;
}
