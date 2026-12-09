// Terra Bruciata, regola 11: la pianta del bunker. Regole pure (senza @minecraft/server), provate da sole.
// Coordinate LOCALI: x verso est, z verso sud, y = 0 il pavimento del bunker.
// Tutto sotto terra (regola 11 cambiata il 09/12 da Nexor): il tetto è a y 6, sopra 3 strati di terra e
// l'erba a y SUPERFICIE (10). In superficie resta solo l'edificio d'ingresso, con il portone; una rampa di
// mezze lastre (si sale senza saltare, anche con il pick-up) scende dall'edificio fino al garage.
//
//   z 0        muro nord
//   z 1-11     8 stanze a nord (larghe 8, muri in mezzo a x 9, 18, 27...)
//   z 12       muro con le porte
//   z 13-15    corridoio (x 1-71)
//   z 16       muro con le porte
//   z 17-31    a sud: Officina, Garage, Accesso, 4 spazi liberi
//   z 32       muro sud, aperto nel garage (x 21-25) verso la rampa
//   z 33-52    la rampa (x 21-25): sale da y 1 a y 11, mezzo blocco per ogni blocco
//   z 40-58    l'edificio d'ingresso (x 19-27, alto 8 sopra l'erba), portone nel muro sud (z 58)
//   z 59-61    la soletta di cemento davanti al portone; intorno, fino a z 72, il piazzale di ghiaia
//   a ovest dell'Officina, sotto terra: la sala dell'Estrattore petrolifero (x -9..-1)

export const BUNKER = { x2: 72, z2: 32, tetto: 6 }; // muri esterni da 0 a x2 e da 0 a z2
export const CORRIDOIO = { x1: 1, x2: 71, z1: 13, z2: 15 };
export const SUPERFICIE = 10; // y dell'erba sopra il bunker: si cammina a y 11
export const RAMPA = { x1: 21, x2: 25, z1: 33, z2: 52 }; // 20 blocchi, mezzo blocco di salita ciascuno
export const INGRESSO = { x1: 19, x2: 27, z1: 40, z2: 58, alto: 8 }; // l'edificio d'ingresso (muri esterni)
export const PORTONE_BUNKER = { x: 21, y: SUPERFICIE + 1, z: 58, asse: 0 }; // angolo in basso a ovest del portone 5x4
export const SOLETTA = { x1: 19, x2: 27, z1: 59, z2: 61 };
export const PIAZZALE = { x1: 12, x2: 34, z1: 59, z2: 72 };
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
  { id: "officina", nome: "Officina", x1: 1, x2: 14, z1: 17, z2: 31, lato: "sud", porta: 7 },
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
  garage: "Garage: qui si parcheggia il pick-up. Il serbatoio tiene la benzina.",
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
  recinto: "minecraft:oak_fence",
  aria: "minecraft:air",
};

// I pezzi da mettere, in ordine. Riempimenti { da: [x,y,z], a: [x,y,z], blocco }.
export function pezziBunker() {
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
  // Rampa: un blocco di cemento dal garage all'edificio d'ingresso (sotto terra, tetto a y 9), poi l'edificio
  // d'ingresso pieno fino a 8 sopra l'erba; dentro si scava il passaggio largo 5 e si mettono le mezze lastre.
  const R = RAMPA, I = INGRESSO;
  riempi(R.x1 - 1, 0, BUNKER.z2 + 1, R.x2 + 1, S - 1, I.z1 - 1, B.muro);
  riempi(I.x1, 0, I.z1, I.x2, S + I.alto, I.z2, B.muro);
  riempi(R.x1, 1, BUNKER.z2, R.x2, 5, BUNKER.z2, B.aria); // il garage si apre sulla rampa
  for (let z = R.z1; z <= R.z2; z++) {
    const m = mezziRampa(z), pieni = Math.floor(m / 2), cielo = z <= I.z1 ? S - 2 : S + I.alto - 1;
    riempi(R.x1, pieni + 1, z, R.x2, cielo, z, B.aria);
    if (m % 2) riempi(R.x1, pieni + 1, z, R.x2, pieni + 1, z, B.rampa);
  }
  riempi(R.x1, S + 1, R.z2 + 1, R.x2, S + I.alto - 1, I.z2 - 1, B.aria); // il pianerottolo in cima
  // Luci: nei muri lungo la rampa e nel tetto dell'edificio.
  for (let z = R.z1 + 2; z < I.z2; z += 5) {
    const y = Math.floor(sopraRampa(Math.min(z, R.z2))) + 2;
    for (const x of [R.x1 - 1, R.x2 + 1]) riempi(x, y, z, x, y, z, B.luce);
  }
  for (let z = I.z1 + 3; z < I.z2; z += 4) riempi(R.x1 + 2, S + I.alto, z, R.x1 + 2, S + I.alto, z, B.luce);
  // Vano del portone (il portone lo mette lo script), soletta di cemento, piazzale di ghiaia.
  const g = PORTONE_BUNKER;
  riempi(g.x, g.y, g.z, g.x + 4, g.y + 3, g.z, B.aria);
  riempi(PIAZZALE.x1, S, PIAZZALE.z1, PIAZZALE.x2, S, PIAZZALE.z2, B.ghiaia);
  riempi(SOLETTA.x1, S, SOLETTA.z1, SOLETTA.x2, S, SOLETTA.z2, B.muro);
  return p;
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
  return a;
}
const B_RECINTO = "minecraft:oak_fence";

// Divide un riempimento in pezzi di al massimo `lato` x `lato` in pianta (il gioco non vuole volumi enormi).
export function aPezzi(r, lato = 16) {
  const out = [];
  const [x1, y1, z1] = r.da.map((v, i) => Math.min(v, r.a[i]));
  const [x2, y2, z2] = r.da.map((v, i) => Math.max(v, r.a[i]));
  for (let x = x1; x <= x2; x += lato)
    for (let z = z1; z <= z2; z += lato) out.push({ da: [x, y1, z], a: [Math.min(x + lato - 1, x2), y2, Math.min(z + lato - 1, z2)], blocco: r.blocco });
  return out;
}
