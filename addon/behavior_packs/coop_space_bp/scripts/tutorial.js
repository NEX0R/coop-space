// Tutorial di Coop Space: un quartiere con 6 stazioni (bacchette, scavo multiplo, tubi e compattatore), costruito come
// la mappa tutorial di Sangue Immortale (scripts/tutorial.js del pack di Jowa): pavimento, lanterne,
// cartelli in fila, una cassa con gli oggetti e una prova pronta da usare.
//   - Nel mondo tutorial (piatto, con uno strato di ardesia profonda sotto la terra: lo stesso segno
//     che usa Sangue Immortale) si costruisce da solo la prima volta, a est della piazza dei vampiri,
//     con una strada di ghiaia che parte dalla stazione 4 di Jowa.
//   - In qualsiasi altro mondo: /scriptevent coop:tutorial  (lo costruisce intorno a te).
// Pianta del quartiere (Q = centro):
//      1 Bacchette        2 Menu della bacchetta
//                  PIAZZA Q   <- strada dalla piazza di Sangue Immortale
//      4 Forme dello scavo  3 Scavo multiplo
//      5 Tubi: a nord della piazza, tra la 1 e la 2
//      6 Compattatore: a sud della piazza, tra la 3 e la 4; subito dopo, un compattatore già in funzione
// Solo API stabili: @minecraft/server 2.11.0.
import { world, system, ItemStack, BlockPermutation, Difficulty } from "@minecraft/server";
import { prova } from "./prove.js";
import { leggiLati, salvaLati } from "./tubi.js";
import { CELLE, MATERIALI, costruisci, forma, macchinaDel, dimentica, posizione } from "./compattatore.js";
import { registraGeneratore, generatori, togliGeneratore, generaUno, mostriVicini, MOSTRI } from "./generatore.js";

const FATTO = "coop:tutorial_fatto";
const v3 = (x, y, z) => ({ x, y, z });
const somma = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
const cmd = (dim, c) => {
  try {
    dim.runCommand(c);
    return true;
  } catch {
    return false;
  }
};
const riempi = (dim, a, b, blocco, modo = "") => cmd(dim, `fill ${a.x} ${a.y} ${a.z} ${b.x} ${b.y} ${b.z} ${blocco}${modo ? " " + modo : ""}`);
const metti = (dim, l, blocco) => cmd(dim, `setblock ${l.x} ${l.y} ${l.z} ${blocco}`);

/** cartello con lo stesso testo davanti e dietro, come nel tutorial di Jowa */
function cartello(dim, l, testo) {
  metti(dim, l, "standing_sign");
  try {
    const s = dim.getBlock(l)?.getComponent("minecraft:sign");
    s?.setText(testo, "Front");
    s?.setText(testo, "Back");
    s?.setWaxed?.(true);
  } catch {}
}
function cassa(dim, l, oggetti) {
  metti(dim, l, "chest");
  let c;
  try {
    c = dim.getBlock(l)?.getComponent("minecraft:inventory")?.container;
  } catch {}
  for (const [id, n] of oggetti) {
    try {
      c?.addItem(new ItemStack(id, n));
    } catch {}
  }
}

const BACCHETTE = ["legno", "pietra", "rame", "ferro", "oro", "diamante", "netherite"].map((m) => [`coop:bacchetta_${m}`, 1]);
const BLOCCHI = [["minecraft:stone_bricks", 64], ["minecraft:oak_planks", 64], ["minecraft:glass", 64]];

// dx, dz: posizione rispetto al centro del quartiere. Le prove (oltre) controllano casse, cartelli e prove pronte.
export const STAZIONI = [
  {
    dx: -14, dz: -14, colore: "lime_concrete",
    titolo: "§a§l1 Bacchette\n§a§lda\n§a§lcostruzione",
    cartelli: [
      "Tocca un blocco\ncon la\nbacchetta:\ncostruisce",
      "Scintille §averdi§r:\nanteprima di\ndove mette\ni blocchi",
      "Più forte, più\nblocchi: legno 4\npietra 9, rame\n16, ferro 27",
      "oro 64\ndiamante 128\nnetherite 225\nlati fino a 15",
    ],
    oggetti: [...BACCHETTE, ...BLOCCHI],
    // un muretto di quarzo su cui costruire
    extra: (dim, c, lontano) => riempi(dim, v3(c.x - 3, c.y, c.z + lontano * 3), v3(c.x + 3, c.y, c.z + lontano * 3), "quartz_block"),
    prova: (dim, c, lontano) => dim.getBlock(v3(c.x, c.y, c.z + lontano * 3))?.typeId === "minecraft:quartz_block",
  },
  {
    dx: 14, dz: -14, colore: "lime_concrete",
    titolo: "§a§l2 Menu della\n§a§lbacchetta",
    cartelli: [
      "Accovacciati e\ntocca un blocco\n(o tocca in\naria): menu",
      "9 modi: muro,\npavimento,\ncolonne, scale,\nfino a me...",
      "§aDa X a Y§r: tocca\nil primo blocco\n(X), poi il\nsecondo (Y)",
      "§aAnnulla§r: toglie\nl'ultima\ncostruzione",
      "Sopravvivenza:\nusa i blocchi\nche hai e 1 di\ndurata a colpo",
    ],
    oggetti: [["coop:bacchetta_ferro", 1], ["coop:bacchetta_diamante", 1], ...BLOCCHI],
    // due colonne di pietra: prova "Da X a Y" tra le due
    extra: (dim, c, lontano) => {
      riempi(dim, v3(c.x - 3, c.y, c.z + lontano * 3), v3(c.x - 3, c.y + 2, c.z + lontano * 3), "polished_andesite");
      riempi(dim, v3(c.x + 3, c.y, c.z + lontano * 3), v3(c.x + 3, c.y + 2, c.z + lontano * 3), "polished_andesite");
    },
    prova: (dim, c, lontano) =>
      dim.getBlock(v3(c.x - 3, c.y + 2, c.z + lontano * 3))?.typeId === "minecraft:polished_andesite" &&
      dim.getBlock(v3(c.x + 3, c.y + 2, c.z + lontano * 3))?.typeId === "minecraft:polished_andesite",
  },
  {
    dx: 14, dz: 14, colore: "red_concrete",
    titolo: "§c§l3 Scavo\n§c§lmultiplo",
    cartelli: [
      "Piccone, ascia\no pala:\naccovacciati e\ntocca = menu",
      "§cVena§r SÌ: rompi\nun blocco e\nviene via tutta\nla vena uguale",
      "Prova: vena di\nferro nella\npietra, albero\ncon l'ascia",
      "Fortuna e Tocco\ndi velluto\nvalgono. 1 di\ndurata a blocco",
    ],
    oggetti: [["minecraft:iron_pickaxe", 1], ["minecraft:diamond_pickaxe", 1], ["minecraft:diamond_axe", 1], ["minecraft:diamond_shovel", 1]],
    // collinetta di pietra con una vena di ferro che si vede, e un albero da tagliare
    extra: (dim, c, lontano) => {
      const z = c.z + lontano * 3;
      riempi(dim, v3(c.x - 4, c.y, z - 1), v3(c.x - 1, c.y + 2, z + 1), "stone");
      for (const [x, y] of [[-4, 0], [-3, 0], [-3, 1], [-2, 1], [-2, 2], [-1, 2]]) metti(dim, v3(c.x + x, c.y + y, z - lontano), "iron_ore");
      riempi(dim, v3(c.x + 1, c.y + 3, z - 1), v3(c.x + 4, c.y + 4, z + 1), "oak_leaves");
      riempi(dim, v3(c.x + 2, c.y + 5, z), v3(c.x + 3, c.y + 5, z), "oak_leaves");
      riempi(dim, v3(c.x + 3, c.y, z), v3(c.x + 3, c.y + 4, z), "oak_log");
    },
    prova: (dim, c, lontano) =>
      dim.getBlock(v3(c.x - 2, c.y + 1, c.z + lontano * 3 - lontano))?.typeId === "minecraft:iron_ore" &&
      dim.getBlock(v3(c.x + 3, c.y + 4, c.z + lontano * 3))?.typeId === "minecraft:oak_log",
  },
  {
    dx: -14, dz: 14, colore: "red_concrete",
    titolo: "§c§l4 Forme\n§c§ldello scavo",
    cartelli: [
      "Nel menu: muro,\npavimento,\ncolonna, tunnel,\nscale, blocco",
      "Rompe solo i\nblocchi §cuguali§r\na quello che\ncolpisci",
      "Massimo come le\nbacchette: pietra\n9, ferro 27,\ndiamante 128",
      "Scintille §crosse§r:\nanteprima di\ncosa rompi",
    ],
    oggetti: [["minecraft:stone_pickaxe", 1], ["minecraft:iron_pickaxe", 1], ["minecraft:diamond_pickaxe", 1], ["minecraft:netherite_pickaxe", 1], ["minecraft:diamond_shovel", 1]],
    // un blocco di pietra per tunnel e scale, e uno di sabbia per la pala
    extra: (dim, c, lontano) => {
      const z = c.z + lontano * 3;
      riempi(dim, v3(c.x - 4, c.y, z - 1), v3(c.x, c.y + 4, z + 1), "stone");
      riempi(dim, v3(c.x + 2, c.y, z - 1), v3(c.x + 4, c.y + 2, z + 1), "sand");
    },
    prova: (dim, c, lontano) =>
      dim.getBlock(v3(c.x - 2, c.y + 4, c.z + lontano * 3))?.typeId === "minecraft:stone" &&
      dim.getBlock(v3(c.x + 3, c.y + 2, c.z + lontano * 3))?.typeId === "minecraft:sand",
  },
  {
    dx: 0, dz: -14, colore: "orange_concrete",
    titolo: "§6§l5 Tubi\n§6§lper oggetti",
    cartelli: [
      "I tubi portano\ngli oggetti da\nuna cassa\nall'altra, da soli",
      "§6Chiave inglese§r\nsu una cassa:\nsi apre il menu\ndei lati",
      "Lato §6Uscita§r:\nescono.\nLato §9Entrata§r:\nentrano",
      "Chiave in mano:\nguarda la cassa\ne vedi i lati\ncolorati",
      "Distribuisce a\nturno, alla più\nvicina o a caso:\nscegli nel menu",
    ],
    oggetti: [["coop:chiave_inglese", 1], ["coop:tubo", 32], ["minecraft:chest", 4], ["minecraft:cobblestone", 64]],
    // cassa di ciottoli e mele (uscita a est) → 5 tubi → due casse (entrata) che si riempiono a turno
    extra: (dim, c, lontano) => {
      const z = c.z + lontano * 3;
      cassa(dim, v3(c.x - 3, c.y, z), [["minecraft:cobblestone", 64], ["minecraft:apple", 16]]);
      salvaLati(dim, v3(c.x - 3, c.y, z), "NNNNNU", "t");
      riempi(dim, v3(c.x - 2, c.y, z), v3(c.x + 2, c.y, z), "coop:tubo");
      metti(dim, v3(c.x + 3, c.y, z), "chest");
      salvaLati(dim, v3(c.x + 3, c.y, z), "NNNNEN");
      metti(dim, v3(c.x, c.y + 1, z), "chest");
      salvaLati(dim, v3(c.x, c.y + 1, z), "ENNNNN");
    },
    prova: (dim, c, lontano) =>
      dim.getBlock(v3(c.x + 2, c.y, c.z + lontano * 3))?.typeId === "coop:tubo" &&
      leggiLati(dim, v3(c.x - 3, c.y, c.z + lontano * 3)).lati === "NNNNNU" &&
      leggiLati(dim, v3(c.x, c.y + 1, c.z + lontano * 3)).lati === "ENNNNN",
  },
  {
    dx: 0, dz: 14, colore: "gray_concrete",
    titolo: "§8§l6 Compattatore\n§8§ldi mob",
    cartelli: [
      "Tocca il §fNucleo§r\ncon il §fLibretto\n§fdel progetto§r:\nvedi dove va",
      "31 blocchi:\nferro, pistoni,\nrame, griglie,\nbarili, altoforno",
      "Tutto a posto:\ntocca il Nucleo\na mani vuote,\ndiventa unico",
      "Barile §6sinistro§r:\ncarbone e\nboccette vuote\n(anche coi tubi)",
      "Barile §6destro§r:\nbottino e\nboccette piene.\nVentola: dietro",
    ],
    oggetti: [
      ["coop:libretto_compattatore", 1], ["coop:nucleo_compattatore", 1],
      ...Object.entries(CELLE.reduce((conti, c) => {
        if (c[3] !== "nucleo") conti[MATERIALI[c[3]].blocco] = (conti[MATERIALI[c[3]].blocco] ?? 0) + 1;
        return conti;
      }, {})),
      ["minecraft:coal", 16], ["minecraft:glass_bottle", 16], ["minecraft:husk_spawn_egg", 4],
    ],
    // il Nucleo già posato, che guarda verso i cartelli: la macchina si costruisce dietro
    extra: (dim, c, lontano) => {
      dim.getBlock(v3(c.x, c.y + 1, c.z))?.setPermutation(BlockPermutation.resolve("coop:nucleo_compattatore", { "minecraft:cardinal_direction": lontano > 0 ? "north" : "south" }));
    },
    prova: (dim, c) => dim.getBlock(v3(c.x, c.y + 1, c.z))?.typeId === "coop:nucleo_compattatore",
  },
];

/**
 * Una stazione con il centro in c. `verso` = da che parte sta la piazza (+1 o -1 sull'asse z):
 * cartelli e cassa da quella parte, la prova pronta dalla parte opposta (`lontano`).
 */
export function costruisciStazione(dim, c, st, verso) {
  const lontano = -verso;
  riempi(dim, v3(c.x - 5, c.y, c.z - 5), v3(c.x + 5, c.y + 6, c.z + 5), "air");
  riempi(dim, v3(c.x - 5, c.y - 1, c.z - 5), v3(c.x + 5, c.y - 1, c.z + 5), "stone_bricks");
  riempi(dim, v3(c.x - 1, c.y - 1, c.z - 1), v3(c.x + 1, c.y - 1, c.z + 1), st.colore);
  for (const [dx, dz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
    metti(dim, v3(c.x + dx, c.y, c.z + dz), "stone_brick_wall");
    metti(dim, v3(c.x + dx, c.y + 1, c.z + dz), "lantern");
  }
  const tutti = [st.titolo, ...st.cartelli];
  const zCartelli = c.z + verso * 4;
  const inizio = c.x - Math.floor(tutti.length / 2);
  tutti.forEach((t, i) => cartello(dim, v3(inizio + i, c.y, zCartelli), t));
  const cassaIn = v3(inizio + tutti.length + 1, c.y, zCartelli);
  cassa(dim, cassaIn, st.oggetti);
  try {
    st.extra(dim, c, lontano);
  } catch (e) {
    console.warn(`[coop tutorial] ${e}`);
  }
  return { cassa: cassaIn, primoCartello: v3(inizio, c.y, zCartelli), lontano };
}

/** il quartiere intero con il centro in q (q.y = primo blocco d'aria sopra il terreno) */
export function costruisciQuartiere(dim, q) {
  riempi(dim, v3(q.x - 20, q.y, q.z - 20), v3(q.x + 20, q.y + 6, q.z + 20), "air");
  riempi(dim, v3(q.x - 5, q.y - 1, q.z - 5), v3(q.x + 5, q.y - 1, q.z + 5), "smooth_stone");
  riempi(dim, v3(q.x - 1, q.y - 1, q.z - 1), v3(q.x + 1, q.y - 1, q.z + 1), "lime_concrete");
  for (const [dx, dz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
    metti(dim, v3(q.x + dx, q.y, q.z + dz), "cobblestone_wall");
    metti(dim, v3(q.x + dx, q.y + 1, q.z + dz), "lantern");
  }
  cartello(dim, v3(q.x, q.y, q.z - 3), "§a§lCOOP SPACE\n§rTutorial");
  cartello(dim, v3(q.x - 1, q.y, q.z - 3), "Bacchette:\nstazioni 1 e 2\n(verso nord)");
  cartello(dim, v3(q.x + 1, q.y, q.z - 3), "Scavo multiplo:\nstazioni 3 e 4\n(verso sud)");
  cartello(dim, v3(q.x + 2, q.y, q.z - 3), "Tubi:\nstazione 5\n(dritto a nord)");
  cartello(dim, v3(q.x - 2, q.y, q.z - 3), "Compattatore:\nstazione 6\n(dritto a sud)");
  cassa(dim, v3(q.x + 2, q.y, q.z + 3), [["coop:bacchetta_diamante", 1], ["minecraft:diamond_pickaxe", 1], ["minecraft:stone_bricks", 64]]);
  cartello(dim, v3(q.x, q.y, q.z + 3), "Cassa: una\nbacchetta e un\npiccone per\niniziare");
  for (const st of STAZIONI) {
    try {
      costruisciStazione(dim, v3(q.x + st.dx, q.y, q.z + st.dz), st, -Math.sign(st.dz));
      // vialetto di ghiaia dalla piazza alla stazione
      for (let k = 6; k <= 8; k++) metti(dim, v3(q.x + Math.sign(st.dx) * k, q.y - 1, q.z + Math.sign(st.dz) * k), "gravel");
    } catch (e) {
      console.warn(`[coop tutorial] ${e}`);
    }
  }
  try {
    costruisciDimostrazione(dim, v3(q.x, q.y, q.z + DIMOSTRAZIONE.dz));
  } catch (e) {
    console.warn(`[coop tutorial] ${e}`);
  }
}

// ---------------------------------------------------------------- compattatore in funzione (accanto alla stazione 6)
// Una pedana con un compattatore già montato e, dietro la ventola, un recinto di vetro con un generatore di mostri
// (generatore.js). Il tetto di ardesia ferma il sole: zombie e scheletri non bruciano. q = davanti al Nucleo,
// primo blocco d'aria sopra il pavimento; il Nucleo guarda a nord (verso q), la macchina va a sud.
//   z q.z      cartelli, si sta qui per aprire i barili
//   z +1..+4   la macchina (barili e Nucleo davanti, ventola a +4)
//   z +4..+12  il recinto 9x9 (vetro e tetto), dentro 7x7 = la zona dell'aspiratore; la gabbia a +8
export const DIMOSTRAZIONE = { dz: 20 }; // rispetto al centro del quartiere: subito a sud della stazione 6 (z 9-19)
export const CARTELLI_DIMO = [
  "§8§lCompattatore\n§8§lin funzione",
  "La gabbia fa\nun mostro ogni\n6 secondi: la\nventola lo tira",
  "Barile §6destro§r:\nbottino e\nBoccette\nmagiche",
  "Barile §6sinistro§r:\n64 carboni e\n64 boccette\nvuote",
];
export function costruisciDimostrazione(dim, q) {
  const n = v3(q.x, q.y + 1, q.z + 1);
  const f = "north";
  const vecchia = macchinaDel(dim, n);
  if (vecchia) dimentica(vecchia); // ricostruita sopra una vecchia: niente doppioni nei dati
  for (const g of generatori()) if (g.d === dim.id && Math.abs(g.x - q.x) <= 6 && g.z >= q.z && g.z <= q.z + 13) togliGeneratore(g);
  riempi(dim, v3(q.x - 6, q.y, q.z), v3(q.x + 6, q.y + 6, q.z + 13), "air");
  riempi(dim, v3(q.x - 6, q.y - 1, q.z), v3(q.x + 6, q.y - 1, q.z + 13), "stone_bricks");
  riempi(dim, v3(q.x - 1, q.y - 1, q.z), v3(q.x + 1, q.y - 1, q.z), "gray_concrete");
  // recinto: vetro intorno (la ventola chiude il lato nord), tetto scuro sopra
  const a = v3(q.x - 4, q.y, q.z + 4);
  const b = v3(q.x + 4, q.y + 2, q.z + 12);
  riempi(dim, a, v3(a.x, b.y, b.z), "glass");
  riempi(dim, v3(b.x, a.y, a.z), b, "glass");
  riempi(dim, v3(a.x, a.y, b.z), b, "glass");
  riempi(dim, a, v3(q.x - 2, b.y, a.z), "glass");
  riempi(dim, v3(q.x + 2, a.y, a.z), v3(b.x, b.y, a.z), "glass");
  riempi(dim, v3(a.x, b.y + 1, a.z), v3(b.x, b.y + 1, b.z), "deepslate_tiles");
  // la macchina, montata, con combustibile e boccette nel barile d'ingresso
  costruisci(dim, n, f);
  const ingresso = dim.getBlock(posizione(n, f, ...CELLE[0]))?.getComponent("minecraft:inventory")?.container;
  ingresso?.addItem(new ItemStack("minecraft:coal", 64));
  ingresso?.addItem(new ItemStack("minecraft:glass_bottle", 64));
  forma(dim.getBlock(n));
  // la gabbia al centro del recinto
  const gabbia = v3(q.x, q.y, q.z + 8);
  metti(dim, gabbia, "mob_spawner");
  const g = registraGeneratore(dim, gabbia);
  // cartelli a sinistra di chi guarda il Nucleo (a ovest), lanterne agli angoli
  CARTELLI_DIMO.forEach((t, i) => cartello(dim, v3(q.x - 5 + i, q.y, q.z), t));
  for (const dx of [-6, 6]) {
    metti(dim, v3(q.x + dx, q.y, q.z), "stone_brick_wall");
    metti(dim, v3(q.x + dx, q.y + 1, q.z), "lantern");
  }
  return { n, f, gabbia: g, primoCartello: v3(q.x - 5, q.y, q.z) };
}

// ---------------------------------------------------------------- nel mondo tutorial
// Stesso segno del mondo di Sangue Immortale: bedrock, ardesia profonda, terra sotto (0, 0).
export function eMondoTutorial(dim) {
  const t = (y) => {
    try {
      return dim.getBlock(v3(0, y, 0))?.typeId;
    } catch {
      return undefined;
    }
  };
  return t(-64) === "minecraft:bedrock" && t(-63) === "minecraft:deepslate" && t(-62) === "minecraft:dirt";
}

const PIAZZA = v3(0, -59, 0); // la piazza di Sangue Immortale
const QUARTIERE = v3(110, -59, 0); // fuori dai 62 blocchi che il tutorial di Jowa svuota e lontano dai suoi villaggi

function avvisa(player) {
  try {
    player.sendMessage("§a[Sem1 Utilities]§r Il quartiere delle §abacchette§r, dello §cscavo multiplo§r, dei §6tubi§r e del §8compattatore§r è pronto: dalla piazza segui la §fstrada di ghiaia§r che passa per la stazione 4 e va avanti dritta (x 110).");
  } catch {}
}

/** costruisce il quartiere nel mondo tutorial, dopo che Sangue Immortale ha costruito il suo (che svuota la zona intorno alla piazza) */
// Stazione 6 (compattatore) nei mondi dove il quartiere era già stato costruito prima che esistesse.
const FATTO_6 = "coop:tutorial_compattatore_fatto";
function aggiungiStazione6(player, tentativi = 0) {
  if (world.getDynamicProperty(FATTO_6) || !player.isValid) return;
  const dim = player.dimension;
  if (!eMondoTutorial(dim)) return;
  const st = STAZIONI[5];
  const c = v3(QUARTIERE.x + st.dx, QUARTIERE.y, QUARTIERE.z + st.dz);
  let pronto = false;
  try {
    pronto = !!dim.getBlock(c) && !!dim.getBlock(v3(c.x, c.y, c.z + 5));
  } catch {}
  if (!pronto) {
    if (tentativi < 30) system.runTimeout(() => aggiungiStazione6(player, tentativi + 1), 20);
    return;
  }
  world.setDynamicProperty(FATTO_6, true);
  costruisciStazione(dim, c, st, -1);
  for (let k = 6; k <= 8; k++) metti(dim, v3(QUARTIERE.x, QUARTIERE.y - 1, QUARTIERE.z + k), "gravel");
  cartello(dim, v3(QUARTIERE.x - 2, QUARTIERE.y, QUARTIERE.z - 3), "Compattatore:\nstazione 6\n(dritto a sud)");
  player.sendMessage("§a[Sem1 Utilities]§r Nuova stazione nel quartiere: §86 Compattatore§r, a sud della piazza (x 110, z 14).");
}

// Compattatore in funzione nei mondi dove il quartiere era già stato costruito prima che esistesse.
const FATTO_DIMO = "coop:tutorial_dimostrazione_fatto";
const AREA_DIMO = "tickingarea add 100 -65 18 120 -49 36 coop_tutorial_dimo true";
function aggiungiDimostrazione(player, tentativi = 0) {
  if (world.getDynamicProperty(FATTO_DIMO) || !player.isValid) return;
  const dim = player.dimension;
  if (!eMondoTutorial(dim)) return;
  if (tentativi === 0) cmd(dim, AREA_DIMO);
  const q = v3(QUARTIERE.x, QUARTIERE.y, QUARTIERE.z + DIMOSTRAZIONE.dz);
  let pronto = false;
  try {
    pronto = !!dim.getBlock(q) && !!dim.getBlock(v3(q.x, q.y, q.z + 13));
  } catch {}
  if (!pronto) {
    if (tentativi < 30) system.runTimeout(() => aggiungiDimostrazione(player, tentativi + 1), 20);
    return;
  }
  world.setDynamicProperty(FATTO_DIMO, true);
  costruisciDimostrazione(dim, q);
  player.sendMessage("§a[Sem1 Utilities]§r Nuovo nel quartiere: un §8compattatore in funzione§r, con una gabbia che fa mostri, subito a sud della stazione 6 (x 110, z 20).");
}

function avviaNelTutorial(player, tentativi = 0) {
  if (!player.isValid) return; // uscito dal mondo nel frattempo
  if (world.getDynamicProperty(FATTO)) {
    aggiungiStazione6(player);
    // dopo la stazione 6 (che le sta accanto), se c'era da aggiungere anche quella
    return system.runTimeout(() => aggiungiDimostrazione(player), 40);
  }
  const dim = player.dimension;
  if (!eMondoTutorial(dim)) return;
  if (tentativi === 0) {
    cmd(dim, `tickingarea add 20 -65 -24 140 -49 24 coop_tutorial true`);
    cmd(dim, AREA_DIMO);
  }
  // la zona si carica in qualche tick: riprova finché il centro del quartiere non è leggibile
  let pronto = false;
  try {
    pronto = !!dim.getBlock(QUARTIERE) && !!dim.getBlock(v3(QUARTIERE.x, QUARTIERE.y, QUARTIERE.z + DIMOSTRAZIONE.dz + 13));
  } catch {}
  if (!pronto) {
    if (tentativi < 30) system.runTimeout(() => avviaNelTutorial(player, tentativi + 1), 20);
    return;
  }
  world.setDynamicProperty(FATTO, true);
  world.setDynamicProperty(FATTO_6, true);
  world.setDynamicProperty(FATTO_DIMO, true);
  costruisciQuartiere(dim, QUARTIERE);
  // strada di ghiaia dalla stazione 4 di Jowa (x 15-25) alla piazza del quartiere, e un cartello in piazza
  for (let x = 26; x < QUARTIERE.x - 5; x++) metti(dim, v3(x, PIAZZA.y - 1, 0), "gravel");
  cartello(dim, v3(4, PIAZZA.y, 0), "§a§lCOOP SPACE\n§rbacchette e\nscavo: strada\noltre la staz. 4");
  cartello(dim, v3(QUARTIERE.x - 7, PIAZZA.y, 1), "§a§lCOOP SPACE\n§rbacchette e\nscavo multiplo");
  avvisa(player);
}

/** C'è qualcosa da costruire nel mondo tutorial: il quartiere, o una parte aggiunta dopo (stazione 6, compattatore in funzione). */
export function tutorialDaFare() {
  return !world.getDynamicProperty(FATTO) || !world.getDynamicProperty(FATTO_6) || !world.getDynamicProperty(FATTO_DIMO);
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  // nei mondi dove il quartiere c'è già si continua lo stesso: avviaNelTutorial aggiunge solo le parti nuove
  if (!initialSpawn || !tutorialDaFare()) return;
  // 15 secondi: Sangue Immortale costruisce piazza e stazioni dopo 6 secondi e i villaggi entro 13
  system.runTimeout(() => {
    try {
      avviaNelTutorial(player);
    } catch (e) {
      console.warn(`[coop tutorial] ${e}`);
    }
  }, 300);
});

system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
  if (id !== "coop:tutorial" || sourceEntity?.typeId !== "minecraft:player") return;
  const l = sourceEntity.location;
  const q = v3(Math.floor(l.x), Math.floor(l.y), Math.floor(l.z));
  system.run(() => {
    costruisciQuartiere(sourceEntity.dimension, q);
    try {
      sourceEntity.sendMessage("§a[Sem1 Utilities]§r Tutorial costruito intorno a te: 6 stazioni, bacchette (1 e 2), scavo multiplo (3 e 4), tubi (5) e compattatore (6), e a sud della 6 un compattatore in funzione.");
    } catch {}
  });
});

// ---------------------------------------------------------------- prove automatiche (npm run prova-server)
// Ogni stazione entra nella zona di prova (16x11x16): centro a 7 blocchi dall'origine.
for (const [i, st] of STAZIONI.entries()) {
  prova(`tutorial_stazione_${i + 1}`, async ({ dim, origine }) => {
    const c = somma(origine, v3(7, 1, 7));
    const r = costruisciStazione(dim, c, st, -Math.sign(st.dz));
    const contenitore = dim.getBlock(r.cassa)?.getComponent("minecraft:inventory")?.container;
    if (!contenitore) throw new Error("la cassa non c'è");
    const dentro = [];
    for (let s = 0; s < contenitore.size; s++) {
      const o = contenitore.getItem(s);
      if (o) dentro.push(o.typeId);
    }
    const mancano = st.oggetti.map(([id]) => id).filter((id) => !dentro.includes(id));
    if (mancano.length) throw new Error(`nella cassa mancano: ${mancano.join(", ")}`);
    const testo = dim.getBlock(r.primoCartello)?.getComponent("minecraft:sign")?.getText("Front");
    if (!testo || !testo.includes(st.titolo.split("\n")[0])) throw new Error(`il cartello del titolo dice "${testo}"`);
    for (let k = 0; k < st.cartelli.length; k++) {
      const t = dim.getBlock(somma(r.primoCartello, v3(k + 1, 0, 0)))?.getComponent("minecraft:sign")?.getText("Front");
      if (t !== st.cartelli[k]) throw new Error(`il cartello ${k + 2} dice "${t}"`);
    }
    if (!st.prova(dim, c, r.lontano)) throw new Error("la prova pronta (blocchi da usare) non è stata costruita");
    return `${dentro.length} oggetti, ${st.cartelli.length + 1} cartelli`;
  });
}

// Compattatore in funzione: pedana montata, barile pieno, tetto contro il sole; la gabbia fa i 3 mostri a turno
// (non più di 3) e la macchina li compatta, con le Boccette magiche nel barile d'uscita.
// Il server di prova è in modalità pacifica (i mostri spariscono subito): per la prova si passa a "facile".
prova("tutorial_compattatore_in_funzione", async ({ dim, origine, aspetta }) => {
  const q = somma(origine, v3(7, 1, 1));
  const prima = world.getDifficulty();
  let r;
  try {
    r = costruisciDimostrazione(dim, q);
    const m = macchinaDel(dim, r.n);
    if (!m) throw new Error("il compattatore della pedana non si è montato");
    const conta = (c, id) => {
      let k = 0;
      for (let s = 0; s < (c?.size ?? 0); s++) if (c.getItem(s)?.typeId === id) k += c.getItem(s).amount;
      return k;
    };
    const barile = (i) => dim.getBlock(posizione(r.n, r.f, ...CELLE[i]))?.getComponent("minecraft:inventory")?.container;
    if (conta(barile(0), "minecraft:coal") !== 64 || conta(barile(0), "minecraft:glass_bottle") !== 64) throw new Error("nel barile sinistro non ci sono 64 carboni e 64 boccette vuote");
    if (dim.getBlock(r.gabbia)?.typeId !== "minecraft:mob_spawner") throw new Error("la gabbia non c'è");
    const tetto = dim.getBlock(v3(r.gabbia.x, r.gabbia.y + 3, r.gabbia.z))?.typeId;
    if (tetto !== "minecraft:deepslate_tiles") throw new Error(`sopra la gabbia doveva esserci il tetto, c'è ${tetto}`);
    if (!generatori().some((g) => g.x === r.gabbia.x && g.y === r.gabbia.y && g.z === r.gabbia.z)) throw new Error("la gabbia non è registrata come generatore");
    const testo = dim.getBlock(r.primoCartello)?.getComponent("minecraft:sign")?.getText("Front");
    if (testo !== CARTELLI_DIMO[0]) throw new Error(`il primo cartello dice "${testo}"`);
    world.setDifficulty(Difficulty.Easy);
    const mostri = [];
    for (let k = 0; k < 4; k++) mostri.push(generaUno(dim, r.gabbia, true));
    const tipi = mostri.slice(0, 3).map((e) => e?.typeId);
    if (tipi.join() !== MOSTRI.join()) throw new Error(`mostri a turno sbagliati: ${tipi.join(", ")}`);
    if (mostri[3]) throw new Error("con 3 mostri nel recinto la gabbia ne ha fatto un quarto");
    const presi = await aspettaFinche(aspetta, () => mostri.slice(0, 3).every((e) => !e.isValid), 600);
    if (!presi) throw new Error(`i mostri non sono stati compattati (ancora ${mostriVicini(dim, r.gabbia).length} nel recinto, stato: ${m.stato})`);
    const piene = await aspettaFinche(aspetta, () => conta(barile(2), "minecraft:experience_bottle") >= 2, 60);
    if (!piene) throw new Error(`Boccette magiche nel barile destro: attese 2, sono ${conta(barile(2), "minecraft:experience_bottle")}`);
    return `3 mostri a turno, compattati, ${conta(barile(2), "minecraft:experience_bottle")} Boccette magiche`;
  } finally {
    world.setDifficulty(prima);
    if (r) {
      togliGeneratore(r.gabbia);
      const m = macchinaDel(dim, r.n);
      if (m) dimentica(m);
    }
    for (const e of dim.getEntities({ location: origine, volume: { x: 15, y: 10, z: 15 } })) if (e.typeId !== "minecraft:player") e.remove();
  }
});
async function aspettaFinche(aspetta, condizione, tick) {
  for (let t = 0; t <= tick; t += 5) {
    if (condizione()) return true;
    await aspetta(5);
  }
  return false;
}

// Nei mondi con il quartiere già costruito, all'ingresso si deve ancora guardare se mancano le parti nuove
// (prima l'ingresso si fermava appena il quartiere risultava fatto, e le parti nuove non arrivavano mai).
prova("tutorial_parti_nuove_nei_mondi_vecchi", async () => {
  const chiavi = [FATTO, FATTO_6, FATTO_DIMO];
  const prima = chiavi.map((k) => world.getDynamicProperty(k));
  try {
    for (const k of chiavi) world.setDynamicProperty(k, true);
    if (tutorialDaFare()) throw new Error("con tutto costruito risulta ancora qualcosa da fare");
    world.setDynamicProperty(FATTO_DIMO, undefined);
    if (!tutorialDaFare()) throw new Error("quartiere fatto ma senza il compattatore in funzione: all'ingresso non si aggiungerebbe");
    world.setDynamicProperty(FATTO_DIMO, true);
    world.setDynamicProperty(FATTO_6, undefined);
    if (!tutorialDaFare()) throw new Error("quartiere fatto ma senza la stazione 6: all'ingresso non si aggiungerebbe");
    return "parti mancanti riconosciute";
  } finally {
    chiavi.forEach((k, i) => world.setDynamicProperty(k, prima[i]));
  }
});
