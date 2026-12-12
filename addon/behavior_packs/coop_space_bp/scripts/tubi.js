// Tubi per oggetti, come in Mekanism: i tubi non hanno direzione, sono i LATI dei contenitori a decidere.
// - Ogni lato di un contenitore (cassa, barile, qualsiasi blocco con inventario) è Niente, Entrata o Uscita.
//   Si sceglie con la chiave inglese: toccando il contenitore si apre il menu "Lati" (6 tendine) con anche
//   il modo di distribuire: a turno, prima la più vicina, a caso. Salvato nel mondo, per posizione.
// - Da ogni lato Uscita che tocca un tubo esce 1 oggetto ogni 10 tick (mezzo secondo): passa per i tubi
//   collegati (al massimo 128) e entra in un contenitore che tocca la rete con un lato Entrata.
//   Se nessuno ha posto l'oggetto resta dov'era: non si perde mai. Funziona anche senza giocatori vicini,
//   purché la zona sia caricata (componente del blocco con minecraft:tick).
// - Il tubo mostra un braccio verso ogni tubo o contenitore vicino (stati coop:giu, coop:su, ...).
// - Con la chiave inglese in mano, guardando un contenitore, i suoi lati si colorano: blu entrata,
//   arancione uscita (scintille visibili solo a chi tiene la chiave).
// Solo API stabili: @minecraft/server 2.11.0 e @minecraft/server-ui 2.3.0.
import { system, world, EquipmentSlot, ItemStack, BlockPermutation } from "@minecraft/server";
import { ModalFormData, FormRejectError } from "@minecraft/server-ui";
import { prova } from "./prove.js";

const TUBO = "coop:tubo";
const CHIAVE = "coop:chiave_inglese";
const MAX_TUBI = 128;
// Le 6 direzioni, sempre in quest'ordine.
const LATI = ["giu", "su", "nord", "sud", "ovest", "est"];
const PASSI = [
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: -1 },
  { x: 0, y: 0, z: 1 },
  { x: -1, y: 0, z: 0 },
  { x: 1, y: 0, z: 0 },
];
const OPPOSTA = [1, 0, 3, 2, 5, 4];
const DA_FACCIA = { Down: 0, Up: 1, North: 2, South: 3, West: 4, East: 5 };
// Modo di ogni lato: N niente, E entrata, U uscita.
const MODI_LATO = ["N", "E", "U"];
const NOMI_MODI_LATO = ["Niente", "§9Entrata", "§6Uscita"];
// Come distribuisce: t a turno, v prima la più vicina, c a caso.
const DISTRIBUZIONI = ["t", "v", "c"];
const NOMI_DISTRIBUZIONI = ["A turno", "Prima la più vicina", "A caso"];

const vicino = (l, k) => ({ x: l.x + PASSI[k].x, y: l.y + PASSI[k].y, z: l.z + PASSI[k].z });
const chiaveLati = (dim, l) => `coop:lati:${dim.id}:${l.x},${l.y},${l.z}`;

function leggi(dim, l) {
  try {
    return dim.getBlock(l);
  } catch {
    return undefined; // zona non caricata
  }
}
function contenitore(blocco) {
  try {
    return blocco?.getComponent("minecraft:inventory")?.container;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------- lati dei contenitori
/** I lati di un contenitore: { lati: "NNNNNN" (ordine di LATI), modo: "t" | "v" | "c" }. */
export function leggiLati(dim, l) {
  const v = world.getDynamicProperty(chiaveLati(dim, l));
  if (typeof v === "string" && /^[NEU]{6}\|[tvc]$/.test(v)) return { lati: v.slice(0, 6), modo: v[7] };
  return { lati: "NNNNNN", modo: "t" };
}
export function salvaLati(dim, l, lati, modo = "t") {
  const chiave = chiaveLati(dim, l);
  if (lati === "NNNNNN" && modo === "t") world.setDynamicProperty(chiave, undefined);
  else world.setDynamicProperty(chiave, `${lati}|${modo}`);
}

// Lati senza menu, con un comando: /scriptevent coop:lati <x> <y> <z> NNNNNU|t
// (6 lettere nell'ordine sotto, sopra, nord, sud, ovest, est; poi t, v o c). Vale nella dimensione di chi lo lancia.
// Serve alle prove da giocatore (un altro pack non può leggere né scrivere le proprietà del mondo di questo).
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity, sourceBlock }) => {
  if (id !== "coop:lati") return;
  const dim = sourceEntity?.dimension ?? sourceBlock?.dimension ?? world.getDimension("overworld");
  const parti = message.trim().split(/\s+/);
  const [x, y, z] = parti.slice(0, 3).map(Number);
  const valore = parti[3] ?? "";
  const avviso = (testo) => (sourceEntity?.typeId === "minecraft:player" ? sourceEntity.onScreenDisplay.setActionBar(testo) : undefined);
  if (![x, y, z].every(Number.isInteger) || !/^[NEU]{6}\|[tvc]$/.test(valore)) {
    avviso("§cUso: /scriptevent coop:lati <x> <y> <z> NNNNNU|t");
    return;
  }
  salvaLati(dim, { x, y, z }, valore.slice(0, 6), valore[7]);
  avviso(`§aLati di ${x} ${y} ${z}: ${valore}`);
});

// Un contenitore rotto o nuovo non si porta dietro i lati di quello di prima.
world.afterEvents.playerBreakBlock.subscribe(({ block }) => {
  if (world.getDynamicProperty(chiaveLati(block.dimension, block.location)) !== undefined) salvaLati(block.dimension, block.location, "NNNNNN");
});
world.afterEvents.playerPlaceBlock.subscribe(({ block }) => {
  if (world.getDynamicProperty(chiaveLati(block.dimension, block.location)) !== undefined) salvaLati(block.dimension, block.location, "NNNNNN");
  if (block.typeId === TUBO) aggiornaBracci(block);
  for (let k = 0; k < 6; k++) {
    const b = leggi(block.dimension, vicino(block.location, k));
    if (b?.typeId === TUBO) aggiornaBracci(b);
  }
});

// ---------------------------------------------------------------- bracci del tubo
const siCollega = (b) => b !== undefined && (b.typeId === TUBO || contenitore(b) !== undefined);

/** Mostra un braccio verso ogni tubo o contenitore vicino. Restituisce la stringa dei bracci (es. "001100"). */
export function aggiornaBracci(tubo) {
  if (tubo?.typeId !== TUBO) return undefined; // sostituito nel frattempo
  let permutazione = tubo.permutation;
  let segno = "";
  let cambiato = false;
  for (let k = 0; k < 6; k++) {
    const c = siCollega(leggi(tubo.dimension, vicino(tubo.location, k)));
    segno += c ? "1" : "0";
    if (permutazione.getState(`coop:${LATI[k]}`) !== c) {
      permutazione = permutazione.withState(`coop:${LATI[k]}`, c);
      cambiato = true;
    }
  }
  if (cambiato) tubo.setPermutation(permutazione);
  return segno;
}

// ---------------------------------------------------------------- movimento
/** Contenitori raggiungibili dal tubo con un lato Entrata, dal più vicino. Esclude la posizione `esclusa`. */
function arrivi(tubo, esclusa) {
  const dim = tubo.dimension;
  const visti = new Set([`${tubo.location.x},${tubo.location.y},${tubo.location.z}`]);
  const coda = [{ blocco: tubo, distanza: 0 }];
  const trovati = new Map();
  while (coda.length) {
    const { blocco, distanza } = coda.shift();
    for (let k = 0; k < 6; k++) {
      const l = vicino(blocco.location, k);
      const chiave = `${l.x},${l.y},${l.z}`;
      if (visti.has(chiave)) continue;
      const b = leggi(dim, l);
      if (!b) continue;
      if (b.typeId === TUBO) {
        visti.add(chiave);
        if (visti.size <= MAX_TUBI) coda.push({ blocco: b, distanza: distanza + 1 });
        continue;
      }
      if (chiave === esclusa || trovati.has(chiave)) continue;
      // il lato del contenitore che tocca questo tubo è quello opposto a k
      if (leggiLati(dim, l).lati[OPPOSTA[k]] !== "E") continue;
      const c = contenitore(b);
      if (c) trovati.set(chiave, { contenitore: c, distanza, chiave });
    }
  }
  return [...trovati.values()].sort((a, b) => a.distanza - b.distanza || (a.chiave < b.chiave ? -1 : 1));
}

const turni = new Map(); // a chi tocca, per ogni lato Uscita (si riparte da capo se il mondo si ricarica)

/** Ordine in cui provare gli arrivi, secondo il modo scelto sul contenitore di partenza. */
function ordine(lista, modo, chiaveTurno) {
  if (modo === "v" || lista.length < 2) return lista;
  if (modo === "c") {
    const l = [...lista];
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  }
  const da = (turni.get(chiaveTurno) ?? 0) % lista.length;
  return [...lista.slice(da), ...lista.slice(0, da)];
}

/**
 * Per ogni contenitore attaccato al tubo con il lato Uscita verso il tubo, sposta 1 oggetto.
 * Restituisce quanti oggetti ha spostato.
 */
export function muoviOggetti(tubo) {
  const dim = tubo.dimension;
  let spostati = 0;
  for (let k = 0; k < 6; k++) {
    const l = vicino(tubo.location, k);
    const { lati, modo } = leggiLati(dim, l);
    if (lati[OPPOSTA[k]] !== "U") continue;
    const sorgente = contenitore(leggi(dim, l));
    if (!sorgente || sorgente.emptySlotsCount === sorgente.size) continue;
    const chiaveSorgente = `${l.x},${l.y},${l.z}`;
    const lista = arrivi(tubo, chiaveSorgente);
    if (!lista.length) continue;
    const chiaveTurno = `${chiaveLati(dim, l)}:${OPPOSTA[k]}`;
    const prove = ordine(lista, modo, chiaveTurno);
    fuori: for (let s = 0; s < sorgente.size; s++) {
      const oggetto = sorgente.getItem(s);
      if (!oggetto) continue;
      for (const arrivo of prove) {
        const uno = oggetto.clone();
        uno.amount = 1;
        // addItem restituisce quello che non è entrato: se avanza, l'oggetto resta dov'era.
        if (arrivo.contenitore.addItem(uno)) continue;
        if (oggetto.amount > 1) {
          oggetto.amount -= 1;
          sorgente.setItem(s, oggetto);
        } else {
          sorgente.setItem(s, undefined);
        }
        if (modo === "t") turni.set(chiaveTurno, lista.indexOf(arrivo) + 1);
        spostati++;
        break fuori;
      }
    }
  }
  if (spostati) {
    try {
      dim.playSound("random.pop", tubo.location, { volume: 0.15, pitch: 1.6 + Math.random() * 0.3 });
    } catch {}
  }
  return spostati;
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent(TUBO, {
    onTick({ block }) {
      if (block.typeId !== TUBO) return; // tolto da poco: lo scatto era già in coda
      try {
        aggiornaBracci(block);
        muoviOggetti(block);
      } catch (e) {
        console.warn(`[coop tubi] ${e}`);
      }
    },
  });
});

// ---------------------------------------------------------------- chiave inglese e menu dei lati
const ultimoUso = new Map();
world.beforeEvents.playerInteractWithBlock.subscribe((evento) => {
  const { player, block, blockFace, itemStack } = evento;
  if (itemStack?.typeId !== CHIAVE || !contenitore(block)) return;
  evento.cancel = true; // con la chiave in mano il contenitore non si apre: si apre il menu dei lati
  if (!evento.isFirstEvent) return;
  const adesso = system.currentTick;
  if (adesso - (ultimoUso.get(player.id) ?? -100) < 6) return;
  ultimoUso.set(player.id, adesso);
  const dim = block.dimension;
  const l = { ...block.location };
  const nome = block.localizationKey;
  const fronte = davantiDi(block.permutation, player.getViewDirection());
  // Prima dell'evento il mondo non si può cambiare: si lavora al tick dopo.
  system.run(() =>
    menuLati(player, dim, l, nome, fronte, DA_FACCIA[blockFace]).catch((e) => {
      if (!(e instanceof FormRejectError)) console.warn(`[coop tubi] ${e}`); // menu chiuso perché il giocatore è uscito: normale
    }),
  );
});

// ---- nomi dei lati rispetto al verso del contenitore (si salvano sempre per direzione del mondo)
const ORIZZONTALI = { north: 2, south: 3, west: 4, east: 5 };
function stato(permutazione, nome) {
  try {
    return permutazione.getState(nome);
  } catch {
    return undefined;
  }
}
/**
 * Il lato davanti del contenitore (indice in LATI): quello verso cui guarda (casse, fornaci, barili messi di lato).
 * Se il contenitore guarda in su o in giù (un barile messo a terra) o non ha un verso, è il lato verso chi guarda.
 */
export function davantiDi(permutazione, vista) {
  const cardinale = ORIZZONTALI[stato(permutazione, "minecraft:cardinal_direction")];
  if (cardinale !== undefined) return cardinale;
  const faccia = stato(permutazione, "facing_direction");
  if (typeof faccia === "number" && faccia >= 2 && faccia <= 5) return faccia;
  // il lato orizzontale che punta di più verso chi guarda (cioè contro la sua vista)
  let migliore = 3;
  for (let k = 2; k <= 5; k++) {
    if (-(PASSI[k].x * vista.x + PASSI[k].z * vista.z) > -(PASSI[migliore].x * vista.x + PASSI[migliore].z * vista.z)) migliore = k;
  }
  return migliore;
}
/**
 * In che ordine e con che nome mostrare i lati, guardando il contenitore da davanti:
 * [{ k, nome }] con Davanti, Dietro, Sinistra, Destra, Sopra, Sotto (k = indice in LATI).
 */
export function latiRelativi(davanti) {
  const f = PASSI[davanti];
  // stando davanti al contenitore si guarda verso -f: la destra di chi guarda è (f.z, -f.x)
  const destra = PASSI.findIndex((p) => p.y === 0 && p.x === f.z && p.z === -f.x);
  return [
    { k: davanti, nome: "Davanti" },
    { k: OPPOSTA[davanti], nome: "Dietro" },
    { k: OPPOSTA[destra], nome: "Sinistra" },
    { k: destra, nome: "Destra" },
    { k: 1, nome: "Sopra" },
    { k: 0, nome: "Sotto" },
  ];
}

async function menuLati(player, dim, l, nome, davanti, toccato) {
  const { lati, modo } = leggiLati(dim, l);
  const ordineMenu = latiRelativi(davanti);
  const form = new ModalFormData()
    .title({ rawtext: [{ text: "Lati: " }, { translate: nome }] })
    .label("§9Entrata§r: qui entrano gli oggetti dai tubi.\n§6Uscita§r: da qui escono nei tubi.\nSinistra e destra: come le vedi stando davanti.");
  for (const { k, nome: nomeLato } of ordineMenu) {
    const etichetta = k === toccato ? `${nomeLato} §7(l'hai toccato qui)` : nomeLato;
    form.dropdown(etichetta, NOMI_MODI_LATO, { defaultValueIndex: MODI_LATO.indexOf(lati[k]) });
  }
  form.dropdown("Come distribuisce le uscite", NOMI_DISTRIBUZIONI, { defaultValueIndex: DISTRIBUZIONI.indexOf(modo) });
  form.submitButton("Salva");
  const risposta = await form.show(player);
  if (risposta.canceled || !risposta.formValues) return;
  const numeri = risposta.formValues.filter((v) => typeof v === "number");
  if (numeri.length < 7) return;
  // le risposte sono nell'ordine del menu: si rimettono nell'ordine delle direzioni del mondo
  const nuoviLati = [...lati];
  ordineMenu.forEach(({ k }, i) => (nuoviLati[k] = MODI_LATO[numeri[i]] ?? "N"));
  const nuovi = nuoviLati.join("");
  salvaLati(dim, l, nuovi, DISTRIBUZIONI[numeri[6]] ?? "t");
  const entrate = [...nuovi].filter((c) => c === "E").length;
  const uscite = [...nuovi].filter((c) => c === "U").length;
  player.onScreenDisplay.setActionBar(`§9${entrate} entrate§r, §6${uscite} uscite§r: ${NOMI_DISTRIBUZIONI[numeri[6]]}`);
}

// Con la chiave in mano, i lati del contenitore guardato si colorano (solo per chi tiene la chiave).
const PUNTI = [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]];
function scintilleLati(player) {
  if (player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand)?.typeId !== CHIAVE) return;
  const blocco = player.getBlockFromViewDirection({ maxDistance: 7 })?.block;
  if (!blocco || !contenitore(blocco)) return;
  const { lati } = leggiLati(blocco.dimension, blocco.location);
  const c = { x: blocco.location.x + 0.5, y: blocco.location.y + 0.5, z: blocco.location.z + 0.5 };
  for (let k = 0; k < 6; k++) {
    if (lati[k] === "N") continue;
    const particella = lati[k] === "E" ? "coop:lato_entrata" : "coop:lato_uscita";
    const p = PASSI[k];
    for (const [a, b] of PUNTI) {
      // a e b si muovono sulla faccia, 0.52 la porta appena fuori dal blocco
      const pos = p.x ? { x: c.x + p.x * 0.52, y: c.y + a, z: c.z + b } : p.y ? { x: c.x + a, y: c.y + p.y * 0.52, z: c.z + b } : { x: c.x + a, y: c.y + b, z: c.z + p.z * 0.52 };
      player.spawnParticle(particella, pos);
    }
  }
}
system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    try {
      scintilleLati(player);
    } catch {}
  }
}, 5);

// ---------------------------------------------------------------- prove automatiche (npm run prova-server)
const sposta = (l, dx, dy, dz) => ({ x: l.x + dx, y: l.y + dy, z: l.z + dz });
function tubo(dim, l) {
  dim.setBlockType(l, TUBO);
}
/** una cassa con i lati scelti (es. { est: "U" }) e il modo di distribuire */
function cassa(dim, l, scelti = {}, modo = "t") {
  dim.setBlockType(l, "minecraft:barrel"); // i barili non si uniscono tra loro come le casse doppie
  salvaLati(dim, l, LATI.map((n) => scelti[n] ?? "N").join(""), modo);
  return contenitore(dim.getBlock(l));
}
function conta(c, id) {
  let n = 0;
  for (let s = 0; s < c.size; s++) {
    const o = c.getItem(s);
    if (o?.typeId === id) n += o.amount;
  }
  return n;
}

// Uscita a est → 3 tubi → Entrata a ovest: i 3 diamanti arrivano tutti, senza giocatori vicini.
prova("tubi_trasporto", async ({ dim, origine, aspetta }) => {
  const da = cassa(dim, sposta(origine, 1, 1, 1), { est: "U" });
  for (let i = 2; i <= 4; i++) tubo(dim, sposta(origine, i, 1, 1));
  const a = cassa(dim, sposta(origine, 5, 1, 1), { ovest: "E" });
  da.setItem(0, new ItemStack("minecraft:diamond", 3));
  await aspetta(60);
  const partiti = conta(da, "minecraft:diamond");
  const arrivati = conta(a, "minecraft:diamond");
  if (arrivati !== 3 || partiti !== 0) throw new Error(`attesi 3 diamanti nella seconda cassa, ne ho ${arrivati} (e ${partiti} nella prima)`);
  return "3 diamanti in 60 tick";
});

// Senza lati impostati non si muove niente; con il lato Entrata sbagliato (non verso il tubo) nemmeno.
prova("tubi_solo_lati_giusti", async ({ dim, origine, aspetta }) => {
  const da = cassa(dim, sposta(origine, 1, 1, 1));
  tubo(dim, sposta(origine, 2, 1, 1));
  const a = cassa(dim, sposta(origine, 3, 1, 1), { ovest: "E" });
  da.setItem(0, new ItemStack("minecraft:diamond", 2));
  const da2 = cassa(dim, sposta(origine, 1, 1, 3), { est: "U" });
  tubo(dim, sposta(origine, 2, 1, 3));
  const a2 = cassa(dim, sposta(origine, 3, 1, 3), { su: "E" });
  da2.setItem(0, new ItemStack("minecraft:emerald", 2));
  await aspetta(40);
  if (conta(a, "minecraft:diamond") || conta(a2, "minecraft:emerald")) throw new Error("si è mosso qualcosa senza il lato Uscita o Entrata giusto");
});

// Percorso con una curva verso l'alto, e un tubo che non porta da nessuna parte di lato.
prova("tubi_curva", async ({ dim, origine, aspetta }) => {
  const da = cassa(dim, sposta(origine, 1, 1, 3), { est: "U" });
  tubo(dim, sposta(origine, 2, 1, 3));
  tubo(dim, sposta(origine, 2, 1, 4)); // ramo morto
  tubo(dim, sposta(origine, 3, 1, 3));
  tubo(dim, sposta(origine, 3, 2, 3));
  tubo(dim, sposta(origine, 3, 3, 3));
  const a = cassa(dim, sposta(origine, 3, 4, 3), { giu: "E" });
  da.setItem(4, new ItemStack("minecraft:apple", 2));
  await aspetta(40);
  if (conta(a, "minecraft:apple") !== 2) throw new Error(`attese 2 mele in arrivo, ne ho ${conta(a, "minecraft:apple")}`);
});

// Arrivo pieno, o nessun arrivo: niente si perde e niente cade a terra.
prova("tubi_niente_perso", async ({ dim, origine, aspetta }) => {
  const da = cassa(dim, sposta(origine, 1, 1, 5), { est: "U" });
  tubo(dim, sposta(origine, 2, 1, 5));
  const a = cassa(dim, sposta(origine, 3, 1, 5), { ovest: "E" });
  for (let s = 0; s < a.size; s++) a.setItem(s, new ItemStack("minecraft:cobblestone", 64));
  da.setItem(0, new ItemStack("minecraft:diamond", 2));
  const da2 = cassa(dim, sposta(origine, 1, 1, 7), { est: "U" });
  tubo(dim, sposta(origine, 2, 1, 7));
  da2.setItem(0, new ItemStack("minecraft:emerald", 2));
  await aspetta(40);
  if (conta(da, "minecraft:diamond") !== 2) throw new Error(`con l'arrivo pieno dovevano restare 2 diamanti, ne restano ${conta(da, "minecraft:diamond")}`);
  if (conta(da2, "minecraft:emerald") !== 2) throw new Error(`senza arrivo dovevano restare 2 smeraldi, ne restano ${conta(da2, "minecraft:emerald")}`);
  const aTerra = dim.getEntities({ type: "minecraft:item", location: origine, volume: { x: 15, y: 10, z: 15 } }).length;
  if (aTerra) throw new Error(`${aTerra} oggetti caduti a terra`);
});

// Due arrivi: vicino (sopra il primo tubo) e lontano (in fondo). Restituisce quanti ne riceve ciascuno.
async function dueArrivi(dim, origine, aspetta, modo, z) {
  const da = cassa(dim, sposta(origine, 1, 1, z), { est: "U" }, modo);
  for (let i = 2; i <= 4; i++) tubo(dim, sposta(origine, i, 1, z));
  const vicina = cassa(dim, sposta(origine, 2, 2, z), { giu: "E" });
  const lontana = cassa(dim, sposta(origine, 5, 1, z), { ovest: "E" });
  da.setItem(0, new ItemStack("minecraft:gold_ingot", 4));
  await aspetta(80);
  return [conta(vicina, "minecraft:gold_ingot"), conta(lontana, "minecraft:gold_ingot")];
}
prova("tubi_a_turno", async ({ dim, origine, aspetta }) => {
  const [v, l] = await dueArrivi(dim, origine, aspetta, "t", 1);
  if (v !== 2 || l !== 2) throw new Error(`a turno attesi 2 e 2, trovati ${v} vicino e ${l} lontano`);
  return "2 e 2";
});
prova("tubi_piu_vicina", async ({ dim, origine, aspetta }) => {
  const [v, l] = await dueArrivi(dim, origine, aspetta, "v", 1);
  if (v !== 4 || l !== 0) throw new Error(`prima la più vicina: attesi 4 e 0, trovati ${v} e ${l}`);
  return "4 e 0";
});
prova("tubi_a_caso", async ({ dim, origine, aspetta }) => {
  const [v, l] = await dueArrivi(dim, origine, aspetta, "c", 1);
  if (v + l !== 4) throw new Error(`a caso: dovevano arrivare 4 lingotti in tutto, trovati ${v + l}`);
  return `${v} e ${l}`;
});

// I bracci: verso il tubo e verso la cassa sì, verso l'aria no.
prova("tubi_bracci", async ({ dim, origine }) => {
  cassa(dim, sposta(origine, 1, 1, 9));
  tubo(dim, sposta(origine, 2, 1, 9));
  tubo(dim, sposta(origine, 2, 2, 9));
  const segno = aggiornaBracci(dim.getBlock(sposta(origine, 2, 1, 9)));
  // ordine: giu su nord sud ovest est
  if (segno !== "010010") throw new Error(`bracci attesi 010010 (su e ovest), trovati ${segno}`);
  if (dim.getBlock(sposta(origine, 2, 1, 9)).permutation.getState("coop:ovest") !== true) throw new Error("il braccio verso la cassa non si vede");
  return segno;
});

// I lati si salvano e si rileggono; "tutto Niente" cancella il salvataggio.
prova("tubi_lati_salvati", async ({ dim, origine }) => {
  const l = sposta(origine, 1, 1, 11);
  salvaLati(dim, l, "NEUNNE", "v");
  const r = leggiLati(dim, l);
  if (r.lati !== "NEUNNE" || r.modo !== "v") throw new Error(`riletti ${r.lati} ${r.modo}`);
  salvaLati(dim, l, "NNNNNN", "t");
  if (world.getDynamicProperty(chiaveLati(dim, l)) !== undefined) throw new Error("il salvataggio vuoto non è stato cancellato");
  new ItemStack(CHIAVE, 1);
});

// Nomi dei lati nel menu: rispetto al verso del contenitore, non nord/sud/est/ovest.
prova("tubi_nomi_lati", async () => {
  const nomi = (davanti) => Object.fromEntries(latiRelativi(davanti).map(({ k, nome }) => [nome, LATI[k]]));
  // cassa che guarda a nord: chi sta davanti guarda verso sud, la sua destra è a ovest
  const cassaNord = davantiDi(BlockPermutation.resolve("minecraft:chest", { "minecraft:cardinal_direction": "north" }), { x: 0, y: 0, z: 1 });
  const n = nomi(cassaNord);
  if (n.Davanti !== "nord" || n.Dietro !== "sud" || n.Destra !== "ovest" || n.Sinistra !== "est" || n.Sopra !== "su" || n.Sotto !== "giu") {
    throw new Error(`cassa verso nord: ${JSON.stringify(n)}`);
  }
  // barile messo di lato, aperto verso est
  const barileEst = davantiDi(BlockPermutation.resolve("minecraft:barrel", { facing_direction: 5 }), { x: 0, y: 0, z: 1 });
  if (LATI[barileEst] !== "est") throw new Error(`barile verso est: davanti è ${LATI[barileEst]}`);
  // barile a terra (aperto in su): davanti è il lato verso chi guarda (chi guarda verso nord sta a sud)
  const barileSu = davantiDi(BlockPermutation.resolve("minecraft:barrel", { facing_direction: 1 }), { x: 0.1, y: -0.5, z: -0.9 });
  const s = nomi(barileSu);
  if (s.Davanti !== "sud" || s.Destra !== "est") throw new Error(`barile a terra guardato verso nord: ${JSON.stringify(s)}`);
  return "cassa, barile di lato, barile a terra";
});
