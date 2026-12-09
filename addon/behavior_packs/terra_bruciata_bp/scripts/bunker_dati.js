// Terra Bruciata, regola 11: la pianta del bunker. Regole pure (senza @minecraft/server), provate da sole.
// Coordinate LOCALI: x verso est, z verso sud, y = 0 il pavimento. Il portone è nel muro sud (verso il piazzale).
//
//   z 0        muro nord
//   z 1-11     8 stanze a nord (larghe 8, muri in mezzo a x 9, 18, 27...)
//   z 12       muro con le porte
//   z 13-15    corridoio (x 1-71)
//   z 16       muro con le porte
//   z 17-31    a sud: Officina, Garage (portone), Accesso, 4 spazi liberi
//   z 32       muro sud, con il portone (x 21-25) davanti al piazzale (z 33-44)
//   fuori, a ovest dell'Officina: il cortile dell'Estrattore petrolifero (x -9..-1)

export const BUNKER = { x2: 72, z2: 32, tetto: 6 }; // muri esterni da 0 a x2 e da 0 a z2
export const CORRIDOIO = { x1: 1, x2: 71, z1: 13, z2: 15 };
export const PORTONE_BUNKER = { x: 21, y: 1, z: 32, asse: 0 }; // angolo in basso a ovest del portone 5x4
export const PIAZZALE = { x1: 14, x2: 32, z1: 33, z2: 44 };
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
export const origineBunker = (pos) => ({ x: Math.floor(pos.x) - Math.floor(PARTENZA.x), y: Math.floor(pos.y) - 1, z: Math.floor(pos.z) - Math.floor(PARTENZA.z) });

export const BLOCCHI = {
  muro: "minecraft:light_gray_concrete",
  pavimento: "minecraft:smooth_stone",
  luce: "minecraft:sea_lantern",
  chiuso: "minecraft:cracked_stone_bricks",
  terra: "minecraft:dirt",
  erba: "minecraft:grass_block",
  ghiaia: "minecraft:gravel",
  base: "minecraft:stone",
  recinto: "minecraft:oak_fence",
  aria: "minecraft:air",
};

// I pezzi da mettere, in ordine. Riempimenti { da: [x,y,z], a: [x,y,z], blocco }.
export function pezziBunker() {
  const B = BLOCCHI, p = [];
  const riempi = (x1, y1, z1, x2, y2, z2, blocco) => p.push({ da: [x1, y1, z1], a: [x2, y2, z2], blocco });
  // Terreno: via tutto sopra il pavimento (bunker, piazzale, cortile e un margine), sotto una base di pietra.
  riempi(-12, 1, -4, BUNKER.x2 + 4, 20, PIAZZALE.z2 + 2, B.aria);
  riempi(-10, -3, -3, BUNKER.x2 + 3, -1, BUNKER.z2 + 2, B.base);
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
  // Vano del portone (il portone lo mette lo script), piazzale di ghiaia.
  const g = PORTONE_BUNKER;
  riempi(g.x, 1, g.z, g.x + 4, 4, g.z, B.aria);
  riempi(PIAZZALE.x1, 0, PIAZZALE.z1, PIAZZALE.x2, 0, PIAZZALE.z2, B.ghiaia);
  // Cortile dell'estrattore: ghiaia, recinto, porta dall'Officina.
  const c = CORTILE;
  riempi(c.x1, 0, c.z1, c.x2, 0, c.z2, B.ghiaia);
  riempi(c.x1 - 1, 1, c.z1 - 1, c.x2, 1, c.z1 - 1, B.recinto);
  riempi(c.x1 - 1, 1, c.z2 + 1, c.x2, 1, c.z2 + 1, B.recinto);
  riempi(c.x1 - 1, 1, c.z1, c.x1 - 1, 1, c.z2, B.recinto);
  riempi(PORTA_CORTILE.x, 1, PORTA_CORTILE.z, PORTA_CORTILE.x, 2, PORTA_CORTILE.z, B.aria);
  // Coperto di terra: due strati sul tetto e un terrapieno a gradini a nord e a est.
  riempi(-1, BUNKER.tetto + 1, -1, BUNKER.x2 + 1, BUNKER.tetto + 1, BUNKER.z2 + 1, B.terra);
  riempi(-1, BUNKER.tetto + 2, -1, BUNKER.x2 + 1, BUNKER.tetto + 2, BUNKER.z2 + 1, B.erba);
  for (let k = 1; k <= 3; k++) {
    const h = BUNKER.tetto + 2 - 2 * k;
    riempi(-1 - k, 0, -1 - k, BUNKER.x2 + 1 + k, h - 1, -1 - k, B.terra);
    riempi(-1 - k, h, -1 - k, BUNKER.x2 + 1 + k, h, -1 - k, B.erba);
    riempi(BUNKER.x2 + 1 + k, 0, -1 - k, BUNKER.x2 + 1 + k, h - 1, BUNKER.z2 + 1, B.terra);
    riempi(BUNKER.x2 + 1 + k, h, -1 - k, BUNKER.x2 + 1 + k, h, BUNKER.z2 + 1, B.erba);
  }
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
