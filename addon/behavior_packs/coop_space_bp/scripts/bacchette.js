// Il potere delle bacchette da costruzione, ispirato alla mod "Building Gadgets".
//
// Come si usa nel gioco:
// - tocca un blocco con la bacchetta: costruisce con il modo e le misure scelti;
// - accovacciati e tocca un blocco (o usa la bacchetta in aria): si apre il menu,
//   dove si sceglie il blocco da usare, il modo, le misure, o si annulla l'ultima costruzione.
// Ogni bacchetta ha un massimo di blocchi per colpo: più il materiale è forte, più blocchi.
// In sopravvivenza consuma i blocchi dall'inventario e 1 punto di durata a colpo.
//
// Solo API stabili: @minecraft/server 2.11.0 e @minecraft/server-ui 2.3.0.
import { world, system, BlockPermutation, EquipmentSlot, GameMode, ItemStack, StructureSaveMode } from "@minecraft/server";
import { ActionFormData, ModalFormData, FormCancelationReason } from "@minecraft/server-ui";
import { prova } from "./prove.js";
import { limiti, misura, chiediMisure, menuUnlock, leggiUnlock, scriviNumero, INFINITO_BLOCCHI, INFINITO_LATO, BLOCCHI_PROTETTI } from "./sblocco.js";

const ETICHETTA = "coop:bacchetta_costruzione";

// Massimo di blocchi per colpo, per materiale, presi dalle mod:
// pietra 9, rame 16 (tra pietra e ferro, come gli attrezzi di rame), ferro 27 e diamante 128 come le bacchette della mod Construction Wand;
// netherite 225 = un muro 15x15, il massimo di Building Gadgets. Legno e oro scelti per stare in mezzo.
export const MASSIMI = {
  "coop:bacchetta_legno": 4,
  "coop:bacchetta_pietra": 9,
  "coop:bacchetta_rame": 16,
  "coop:bacchetta_ferro": 27,
  "coop:bacchetta_oro": 64,
  "coop:bacchetta_diamante": 128,
  "coop:bacchetta_netherite": 225,
};

// Ogni lato arriva al massimo a 15, come il "raggio" di Building Gadgets.
const LATO_MASSIMO = 15;

// I modi di costruire, come nella mod. "misure" dice quali cursori mostra il menu.
export const MODI = {
  forma: { nome: "Copia la forma", misure: [] },
  muro: { nome: "Muro verticale", misure: ["larghezza", "altezza"] },
  pavimento: { nome: "Pavimento", misure: ["larghezza", "profondita"] },
  da_x_a_y: { nome: "Da X a Y", misure: [] },
  colonna: { nome: "Colonna verticale", misure: ["lunghezza"] },
  fila: { nome: "Colonna orizzontale", misure: ["lunghezza"] },
  fino_a_me: { nome: "Fino a me", misure: [] },
  scale: { nome: "Scale", misure: ["lunghezza"] },
  superficie: { nome: "Superficie", misure: ["larghezza", "profondita"] },
  blocco: { nome: "Blocco pieno", misure: ["larghezza", "altezza", "profondita"] },
  copia: { nome: "Copia da X a Y", misure: [] },
  incolla: { nome: "Incolla la copia", misure: [] },
  sostituisci: { nome: "Sostituisci materiale", misure: [] },
};

const NOMI_MISURE = {
  larghezza: "Larghezza",
  altezza: "Altezza",
  profondita: "Profondità",
  lunghezza: "Lunghezza",
};

const SCELTA_INIZIALE = { modo: "muro", larghezza: 2, altezza: 2, profondita: 1, lunghezza: 4 };

// Le caselle che la bacchetta può riempire: non distrugge mai niente.
const VUOTI = new Set([
  "minecraft:air",
  "minecraft:water",
  "minecraft:flowing_water",
  "minecraft:lava",
  "minecraft:flowing_lava",
]);

// ---------- Geometria (senza giocatori: si può provare da sola) ----------

export const NORMALI = {
  Up: { x: 0, y: 1, z: 0 },
  Down: { x: 0, y: -1, z: 0 },
  North: { x: 0, y: 0, z: -1 },
  South: { x: 0, y: 0, z: 1 },
  East: { x: 1, y: 0, z: 0 },
  West: { x: -1, y: 0, z: 0 },
};

const somma = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const per = (v, k) => ({ x: v.x * k, y: v.y * k, z: v.z * k });
const scalare = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

// Direzione orizzontale "in avanti" (quella più vicina a dove si guarda).
export function avantiDa(vista) {
  if (Math.abs(vista.x) >= Math.abs(vista.z)) return { x: Math.sign(vista.x) || 1, y: 0, z: 0 };
  return { x: 0, y: 0, z: Math.sign(vista.z) || 1 };
}

// Da 1..n a scostamenti centrati: 3 -> -1,0,1; 4 -> -1,0,1,2.
function centrati(n) {
  const inizio = -Math.floor((n - 1) / 2);
  return Array.from({ length: n }, (_, i) => inizio + i);
}
function inAvanti(n) {
  return Array.from({ length: n }, (_, i) => i);
}

/**
 * Calcola le caselle da riempire, in ordine dalla più vicina alla più lontana.
 * @param {object} p
 * @param {{x:number,y:number,z:number}} p.blocco   il blocco toccato
 * @param {string} p.faccia                         "Up", "Down", "North", ...
 * @param {{x:number,y:number,z:number}} p.vista    direzione dello sguardo del giocatore
 * @param {{x:number,y:number,z:number}} p.giocatore posizione del giocatore
 * @param {object} p.scelta                         modo e misure
 * @param {number} p.massimo                        massimo di blocchi della bacchetta
 * @param {(pos:{x:number,y:number,z:number}) => boolean} [p.uguale] per "Superficie" e "Copia la forma": in questa casella c'è lo stesso blocco di quello toccato?
 * @param {(pos:{x:number,y:number,z:number}) => boolean} [p.libera] per "Copia la forma": si può costruire in questa casella?
 * @param {{x:number,y:number,z:number}} [p.puntoX] per "Da X a Y": la casella segnata col primo tocco
 * @param {number} [p.lato]                         misura massima di un lato (con Unlock: "infinito")
 * @param {number} [p.volumeMassimo]                "Da X a Y": caselle massime tra i due punti
 * @param {number} [p.minimo]                       misura più piccola: 1, con Unlock 0
 */
export function calcolaPosizioni({ blocco, faccia, vista, giocatore, scelta, massimo, uguale, libera, puntoX, lato = LATO_MASSIMO, volumeMassimo = 20000, minimo = 1 }) {
  const n = NORMALI[faccia];
  const partenza = somma(blocco, n);
  const verticale = n.y !== 0;
  const su = { x: 0, y: n.y < 0 ? -1 : 1, z: 0 };
  const avanti = avantiDa(vista);
  const destra = { x: -avanti.z, y: 0, z: avanti.x };
  // Sul lato di un blocco: "lungo la faccia" è l'asse orizzontale parallelo alla faccia.
  let lungo = { x: -n.z, y: 0, z: n.x };
  if (scalare(lungo, destra) < 0) lungo = per(lungo, -1);
  // Asse orizzontale della larghezza e asse della profondità.
  const assL = verticale ? destra : lungo;
  const assP = verticale ? avanti : n;
  const lim = (v) => misura(v, lato, minimo); // null = infinito; 0 = niente (con Unlock si può scrivere)
  const L = lim(scelta.larghezza);
  const A = lim(scelta.altezza);
  const P = lim(scelta.profondita);
  const N = lim(scelta.lunghezza);

  const posizioni = [];
  let origine = partenza; // si costruisce prima vicino a qui
  // Tetto delle caselle calcolate: con Unlock un "Blocco pieno" infinito sarebbe di milioni di caselle.
  const PIENO = {};
  const aggiungi = (pos) => {
    if (posizioni.length >= INFINITO_BLOCCHI) throw PIENO;
    posizioni.push(pos);
  };
  const metti = (a, b, c, assA, assB, assC) =>
    aggiungi(somma(somma(somma(partenza, per(assA, a)), per(assB, b)), per(assC, c)));

  try {
  switch (scelta.modo) {
    case "muro":
      for (const h of inAvanti(A)) for (const w of centrati(L)) metti(w, h, 0, assL, su, assP);
      break;
    case "pavimento":
      for (const d of inAvanti(P)) for (const w of centrati(L)) metti(w, d, 0, assL, assP, su);
      break;
    case "colonna":
      for (const h of inAvanti(N)) metti(h, 0, 0, su, assL, assP);
      break;
    case "fila":
      for (const d of inAvanti(N)) metti(d, 0, 0, assP, assL, su);
      break;
    case "fino_a_me": {
      // Dal blocco toccato verso il giocatore, fermandosi prima di lui.
      const piedi = { x: Math.floor(giocatore.x), y: Math.floor(giocatore.y), z: Math.floor(giocatore.z) };
      const passi = scalare({ x: piedi.x - partenza.x, y: piedi.y - partenza.y, z: piedi.z - partenza.z }, n);
      for (let i = 0; i < Math.min(passi, lato * 4); i++) metti(i, 0, 0, n, assL, su);
      break;
    }
    case "scale":
      for (const i of inAvanti(N)) aggiungi(somma(somma(partenza, per(assP, i)), per(su, i)));
      break;
    case "superficie": {
      // Copre solo le caselle che hanno sotto lo stesso blocco di quello toccato.
      const assS = verticale ? avanti : su;
      for (const d of centrati(P))
        for (const w of centrati(L)) {
          const pos = somma(somma(partenza, per(assL, w)), per(assS, d));
          if (!uguale || uguale(somma(pos, per(n, -1)))) aggiungi(pos);
        }
      break;
    }
    case "forma":
      return copiaForma(blocco, n, massimo, uguale, libera);
    case "da_x_a_y": {
      // Senza X segnato: solo la casella del primo tocco. Con X: tutto lo spazio da X a qui.
      if (!puntoX) {
        aggiungi(partenza);
        break;
      }
      origine = puntoX;
      const min = { x: Math.min(puntoX.x, partenza.x), y: Math.min(puntoX.y, partenza.y), z: Math.min(puntoX.z, partenza.z) };
      const max = { x: Math.max(puntoX.x, partenza.x), y: Math.max(puntoX.y, partenza.y), z: Math.max(puntoX.z, partenza.z) };
      const volume = (max.x - min.x + 1) * (max.y - min.y + 1) * (max.z - min.z + 1);
      if (volume > volumeMassimo) return { posizioni: [], richieste: volume, troppoGrande: true };
      for (let x = min.x; x <= max.x; x++)
        for (let y = min.y; y <= max.y; y++) for (let z = min.z; z <= max.z; z++) aggiungi({ x, y, z });
      break;
    }
    case "blocco":
      for (const d of inAvanti(P))
        for (const h of inAvanti(A)) for (const w of centrati(L)) metti(w, h, d, assL, su, assP);
      break;
  }
  } catch (e) {
    if (e !== PIENO) throw e;
  }

  const distanza = (p) =>
    Math.abs(p.x - origine.x) + Math.abs(p.y - origine.y) + Math.abs(p.z - origine.z);
  posizioni.sort((a, b) => distanza(a) - distanza(b));
  return { posizioni: posizioni.slice(0, massimo), richieste: posizioni.length };
}

// "Copia la forma", come la bacchetta della mod Construction Wand: partendo dal blocco toccato segue tutti
// i blocchi uguali attaccati (anche in diagonale, così un arco a scalini resta intero) che stanno nello stesso
// piano della faccia toccata e hanno davanti una casella libera. Davanti a ognuno mette un blocco: la forma
// (una C, un anello, un muro...) si allunga di uno strato verso chi guarda. Si ferma al massimo della bacchetta,
// appena trova una casella in più del massimo: "richieste" > massimo basta per dirlo al giocatore,
// e la ricerca resta corta anche per l'anteprima, che si ricalcola mentre si guarda in giro.
export function copiaForma(blocco, n, massimo, uguale = () => true, libera = () => true) {
  // I due assi del piano della faccia: quelli dove la normale vale 0.
  const assi = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }].filter((a) => scalare(a, n) === 0);
  const vicini = [];
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) if (i || j) vicini.push(somma(per(assi[0], i), per(assi[1], j)));
  const chiave = (p) => `${p.x},${p.y},${p.z}`;
  const visti = new Set([chiave(blocco)]);
  const coda = [blocco];
  const posizioni = [];
  let richieste = 0;
  for (let i = 0; i < coda.length && richieste <= massimo; i++) {
    const davanti = somma(coda[i], n);
    if (!libera(davanti)) continue; // senza spazio davanti la forma si ferma qui
    richieste++;
    if (richieste <= massimo) posizioni.push(davanti);
    for (const v of vicini) {
      const p = somma(coda[i], v);
      const k = chiave(p);
      if (visti.has(k)) continue;
      visti.add(k);
      if (uguale(p)) coda.push(p);
    }
  }
  return { posizioni, richieste };
}

// ---------- Ricordi del giocatore ----------

const PROP_SCELTA = "coop:bacchetta_scelta";
const PROP_BLOCCO = "coop:bacchetta_blocco";
const ultimaCostruzione = new Map(); // id giocatore -> { dimensione, voci: [{ pos, tipo, oggetto }] }
const ultimoUso = new Map(); // id giocatore -> tick
const puntiX = new Map(); // id giocatore -> { dimensione, pos } del modo "Da X a Y"

function leggiPuntoX(player) {
  const punto = puntiX.get(player.id);
  return punto && punto.dimensione === player.dimension.id ? punto.pos : undefined;
}

function leggiScelta(player) {
  try {
    const testo = player.getDynamicProperty(PROP_SCELTA);
    if (typeof testo === "string") return { ...SCELTA_INIZIALE, ...JSON.parse(testo) };
  } catch {}
  return { ...SCELTA_INIZIALE };
}

function leggiBloccoScelto(player) {
  try {
    const testo = player.getDynamicProperty(PROP_BLOCCO);
    if (typeof testo !== "string") return undefined;
    const { tipo, stati } = JSON.parse(testo);
    return BlockPermutation.resolve(tipo, stati);
  } catch {
    return undefined;
  }
}

function ricordaBlocco(player, permutazione) {
  player.setDynamicProperty(
    PROP_BLOCCO,
    JSON.stringify({ tipo: permutazione.type.id, stati: permutazione.getAllStates() })
  );
}

function avviso(player, testo) {
  player.onScreenDisplay.setActionBar(testo);
}

function nomeBlocco(permutazione) {
  return { translate: permutazione.getItemStack(1)?.localizationKey ?? permutazione.type.id };
}

// ---------- Costruire ----------

function inCreativa(player) {
  return player.getGameMode() === GameMode.Creative;
}

function contaNellInventario(contenitore, tipo) {
  let totale = 0;
  for (let i = 0; i < contenitore.size; i++) {
    const oggetto = contenitore.getItem(i);
    if (oggetto?.typeId === tipo) totale += oggetto.amount;
  }
  return totale;
}

function togliDallInventario(contenitore, tipo, quanti) {
  for (let i = 0; i < contenitore.size && quanti > 0; i++) {
    const oggetto = contenitore.getItem(i);
    if (oggetto?.typeId !== tipo) continue;
    const via = Math.min(quanti, oggetto.amount);
    quanti -= via;
    if (via === oggetto.amount) contenitore.setItem(i, undefined);
    else {
      oggetto.amount -= via;
      contenitore.setItem(i, oggetto);
    }
  }
}

function restituisci(player, tipo, quanti) {
  const contenitore = player.getComponent("minecraft:inventory")?.container;
  while (quanti > 0) {
    const pila = new ItemStack(tipo, Math.min(quanti, 64));
    quanti -= pila.amount;
    const avanzo = contenitore?.addItem(pila);
    if (avanzo) player.dimension.spawnItem(avanzo, player.location);
  }
}

// Consuma 1 punto di durata; se la bacchetta finisce, si rompe.
function consumaDurata(player) {
  const equip = player.getComponent("minecraft:equippable");
  const bacchetta = equip?.getEquipment(EquipmentSlot.Mainhand);
  const durata = bacchetta?.getComponent("minecraft:durability");
  if (!durata) return;
  if (durata.damage + 1 > durata.maxDurability) { // si rompe quando il danno supera il massimo, come gli attrezzi
    equip.setEquipment(EquipmentSlot.Mainhand, undefined);
    player.playSound("random.break");
    return;
  }
  durata.damage += 1;
  equip.setEquipment(EquipmentSlot.Mainhand, bacchetta);
}

/**
 * Riempie le caselle vuote con il blocco scelto. Restituisce le posizioni riempite.
 * Senza `player` (per le prove) non consuma niente.
 */
export function piazza(dimensione, posizioni, permutazione, player) {
  const fatte = [];
  for (const _ of piazzaAPassi(dimensione, posizioni, permutazione, player, fatte));
  return fatte;
}

// Come piazza, ma si ferma ogni 256 caselle ("yield"): con system.runJob le costruzioni grandi di Unlock
// si fanno in più tick senza bloccare il gioco.
function* piazzaAPassi(dimensione, posizioni, permutazione, player, fatte) {
  let passi = 0;
  for (const pos of posizioni) {
    if (++passi % 256 === 0) yield;
    let casella;
    try {
      casella = dimensione.getBlock(pos);
    } catch {
      continue; // fuori dal mondo
    }
    if (!casella || !VUOTI.has(casella.typeId)) continue;
    if (player && occupataDalGiocatore(player, pos)) continue;
    casella.setPermutation(permutazione);
    fatte.push(pos);
  }
}

// Oltre queste caselle (solo con Unlock) non si controlla prima quali sono libere: lo fa piazzaAPassi mentre costruisce.
const CASELLE_PESANTI = 4096;

function occupataDalGiocatore(player, pos) {
  const p = player.location;
  const x = Math.floor(p.x);
  const y = Math.floor(p.y);
  const z = Math.floor(p.z);
  return pos.x === x && pos.z === z && (pos.y === y || pos.y === y + 1);
}

// Prepara una costruzione: quali caselle riempire e con quale blocco. Serve sia per
// costruire sia per l'anteprima. Se non si può costruire, "errore" spiega perché.
// Con tante caselle (solo con Unlock, solo in creativa) non si controlla una per una se sono libere.
function progetto(player, bacchetta, blocco, faccia) {
  const lim = limiti(player, MASSIMI[bacchetta.typeId] ?? 4, LATO_MASSIMO);
  const massimo = lim.massimo;
  const permutazione = leggiBloccoScelto(player) ?? blocco.permutation;
  const tipoToccato = blocco.typeId;
  const dimensione = player.dimension;

  const scelta = leggiScelta(player);
  const { posizioni, richieste, troppoGrande } = calcolaPosizioni({
    blocco: blocco.location,
    faccia,
    vista: player.getViewDirection(),
    giocatore: player.location,
    scelta,
    massimo,
    puntoX: scelta.modo === "da_x_a_y" ? leggiPuntoX(player) : undefined,
    lato: lim.lato,
    volumeMassimo: lim.sbloccato ? INFINITO_BLOCCHI : 20000,
    minimo: lim.sbloccato ? 0 : 1,
    uguale: (pos) => {
      try {
        return dimensione.getBlock(pos)?.typeId === tipoToccato;
      } catch {
        return false;
      }
    },
    libera: (pos) => {
      try {
        return VUOTI.has(dimensione.getBlock(pos)?.typeId);
      } catch {
        return false;
      }
    },
  });

  // Quante caselle sono davvero vuote.
  const pesante = posizioni.length > CASELLE_PESANTI;
  let libere = pesante
    ? posizioni
    : posizioni.filter((pos) => {
        try {
          const c = dimensione.getBlock(pos);
          return c && VUOTI.has(c.typeId) && !occupataDalGiocatore(player, pos);
        } catch {
          return false;
        }
      });
  const risultato = { dimensione, permutazione, massimo, richieste, libere, pesante, troppoGrande, sbloccato: lim.sbloccato, creativa: inCreativa(player), scelta };
  if (troppoGrande) return { ...risultato, errore: "§cDa X a Y: i due punti sono troppo lontani." };
  if (massimo === 0) return { ...risultato, errore: "§eUnlock: 0 blocchi per colpo, la bacchetta non costruisce." };
  if (libere.length === 0) return { ...risultato, errore: "§eNiente da costruire qui: le caselle sono già piene." };

  // In sopravvivenza servono i blocchi nell'inventario.
  if (!risultato.creativa) {
    const oggetto = permutazione.getItemStack(1)?.typeId;
    const contenitore = player.getComponent("minecraft:inventory")?.container;
    if (!oggetto || !contenitore) return { ...risultato, errore: "§cQuesto blocco non si può costruire con la bacchetta." };
    const disponibili = contaNellInventario(contenitore, oggetto);
    if (disponibili === 0) {
      return {
        ...risultato,
        errore: { rawtext: [{ text: "§cNon hai blocchi di " }, nomeBlocco(permutazione), { text: " nell'inventario." }] },
      };
    }
    risultato.libere = libere.slice(0, disponibili);
    risultato.oggetto = oggetto;
    risultato.contenitore = contenitore;
  }
  return risultato;
}

function costruisci(player, bacchetta, blocco, faccia) {
  const modo = leggiScelta(player).modo;
  if (modo === "copia") return segnaCopia(player);
  if (modo === "incolla") return incollaCopia(player, blocco, faccia);
  if (modo === "sostituisci") return sostituisci(player, bacchetta, blocco);
  // "Da X a Y": il primo tocco segna X, il secondo costruisce.
  if (leggiScelta(player).modo === "da_x_a_y" && !leggiPuntoX(player)) {
    puntiX.set(player.id, { dimensione: player.dimension.id, pos: somma(blocco.location, NORMALI[faccia]) });
    avviso(player, "§bPunto X segnato. Ora tocca il blocco Y.");
    player.playSound("random.orb");
    return;
  }
  if (lavoriInCorso.has(player.id)) return;
  const p = progetto(player, bacchetta, blocco, faccia);
  if (p.errore) {
    avviso(player, p.errore);
    if (p.scelta.modo === "da_x_a_y" && p.troppoGrande) puntiX.delete(player.id);
    return;
  }
  puntiX.delete(player.id);
  anteprime.delete(player.id);
  const fatte = [];
  const fine = () => {
    if (fatte.length === 0) {
      if (player.isValid) avviso(player, "§eNiente da costruire qui: le caselle sono già piene.");
      return;
    }
    if (!p.creativa) {
      togliDallInventario(p.contenitore, p.oggetto, fatte.length);
      consumaDurata(player);
    }
    ultimaCostruzione.set(player.id, {
      dimensione: p.dimensione.id,
      voci: fatte.map((pos) => ({ pos, tipo: p.permutazione.type.id, oggetto: p.oggetto })),
    });
    p.dimensione.playSound("dig.stone", fatte[0]);
    if (!player.isValid) return;
    let testo = `§aCostruiti ${fatte.length} blocchi`;
    if (p.richieste > p.massimo)
      testo += p.sbloccato ? ` §e(Unlock: al massimo ${p.massimo} per colpo)` : ` §e(questa bacchetta ne fa al massimo ${p.massimo})`;
    avviso(player, testo);
  };
  // Poche caselle: subito. Tante (solo con Unlock): a passi, in più tick, senza bloccare il gioco.
  if (p.libere.length <= 2048) {
    for (const _ of piazzaAPassi(p.dimensione, p.libere, p.permutazione, player, fatte));
    fine();
    return;
  }
  lavoriInCorso.add(player.id);
  avviso(player, `§bCostruisco ${p.libere.length} caselle...`);
  system.runJob(
    (function* () {
      try {
        yield* piazzaAPassi(p.dimensione, p.libere, p.permutazione, player, fatte);
      } finally {
        lavoriInCorso.delete(player.id);
      }
      fine();
    })()
  );
}

// Anteprima, come i blocchi trasparenti di Building Gadgets: mentre guardi un blocco
// con la bacchetta in mano, scintille verdi segnano dove andranno i blocchi.
// Il mirino si controlla a ogni tick (0,05 secondi): appena cambia quello che guardi, le scintille
// si ridisegnano subito. Se non cambia niente, si ridisegnano ogni 2 tick (0,1 secondi); la scintilla
// "coop:anteprima_bacchetta" (resource pack) dura 0,15 secondi: niente buchi, e sparisce quasi subito.
// I calcoli (caselle libere, inventario) si rifanno solo quando cambia qualcosa.
const DISTANZA_ANTEPRIMA = 10;
const GIRO_MIRINO = 1; // tick
const GIRO_SCINTILLE = 2; // tick
const anteprime = new Map(); // id giocatore -> { chiave, punti, tick }
const PUNTI_PIENI = 48; // oltre, si segnano solo gli spigoli della forma
const PUNTI_SPIGOLI = 256; // oltre (forme enormi con Unlock), solo gli 8 angoli
const RICALCOLO_PESANTE = 10; // tick: le anteprime enormi si ricalcolano al massimo due volte al secondo

// Solo gli spigoli della scatola che contiene la forma: molte meno scintille, forma riconoscibile.
// Con forme enormi (Unlock) anche gli spigoli sarebbero migliaia: allora solo gli 8 angoli.
export function spigoli(posizioni) {
  if (posizioni.length <= PUNTI_PIENI) return posizioni;
  const assi = ["x", "y", "z"];
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const p of posizioni)
    for (const a of assi) {
      if (p[a] < min[a]) min[a] = p[a];
      if (p[a] > max[a]) max[a] = p[a];
    }
  const lista = posizioni.filter((p) => assi.filter((a) => p[a] === min[a] || p[a] === max[a]).length >= 2);
  return lista.length > PUNTI_SPIGOLI ? angoli(min, max) : lista;
}
function anteprima(player) {
  const bacchetta = player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
  if (!eUnaBacchetta(bacchetta) || player.isSneaking) {
    anteprime.delete(player.id);
    return;
  }
  if (leggiScelta(player).modo === "copia") {
    anteprimaCopia(player);
    return;
  }
  const mira = player.getBlockFromViewDirection({ maxDistance: DISTANZA_ANTEPRIMA });
  if (!mira) {
    anteprime.delete(player.id);
    return;
  }
  // Tutto quello che cambia la forma: se è uguale a prima, si riusano i punti già calcolati.
  const b = mira.block.location;
  const avanti = avantiDa(player.getViewDirection());
  const piedi = player.location;
  const chiave = [
    player.dimension.id, b.x, b.y, b.z, mira.face, mira.block.typeId, bacchetta.typeId,
    avanti.x, avanti.z, Math.floor(piedi.x), Math.floor(piedi.y), Math.floor(piedi.z),
    player.getDynamicProperty(PROP_SCELTA), player.getDynamicProperty(PROP_BLOCCO),
    JSON.stringify(leggiPuntoX(player) ?? null), JSON.stringify(puntiCopia.get(player.id) ?? null),
    lavoriInCorso.has(player.id), player.getDynamicProperty("coop:unlock"), player.getGameMode(),
  ].join("|");
  const adesso = system.currentTick;
  let stato = anteprime.get(player.id);
  // Una forma enorme (Unlock) non si ricalcola a ogni tick mentre ci si guarda intorno.
  const daRifare = !stato || (stato.chiave !== chiave && !(stato.pesante && adesso - stato.calcolato < RICALCOLO_PESANTE));
  if (daRifare) {
    const modo = leggiScelta(player).modo;
    const x = leggiPuntoX(player);
    let punti;
    let pesante = false;
    if (modo === "incolla") punti = puntiCopiaIncolla(player, mira, modo);
    else {
      const p = modo === "sostituisci" ? progettoSostituisci(player, bacchetta, mira.block, ANTEPRIMA_SOSTITUISCI) : progetto(player, bacchetta, mira.block, mira.face);
      pesante = p.richieste > CASELLE_PESANTI;
      punti = p.errore ? [] : spigoli(p.libere);
      // Sostituisci: i blocchi sono pieni, le scintille si mettono davanti, dalla parte che si guarda.
      if (modo === "sostituisci") punti = punti.map((pos) => somma(pos, NORMALI[mira.face]));
      if (x && p.scelta.modo === "da_x_a_y") punti = [x, ...punti];
    }
    stato = { chiave, punti, pesante, calcolato: adesso, tick: -100 };
    anteprime.set(player.id, stato);
  }
  if (adesso - stato.tick < GIRO_SCINTILLE) return;
  stato.tick = adesso;
  for (const pos of stato.punti) {
    try {
      player.spawnParticle("coop:anteprima_bacchetta", { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
    } catch {}
  }
}

function annulla(player) {
  const ultima = ultimaCostruzione.get(player.id);
  if (!ultima) {
    avviso(player, "§eNon c'è niente da annullare.");
    return;
  }
  ultimaCostruzione.delete(player.id);
  anteprime.delete(player.id);
  const dimensione = world.getDimension(ultima.dimensione);
  let tolti = 0;
  let mancanti = 0;
  const daRendere = new Map(); // oggetto -> quanti (solo in sopravvivenza)
  // "Sostituisci materiale": la voce ricorda il blocco di prima ("prima"). In sopravvivenza, per rimetterlo
  // serve il suo oggetto nell'inventario (era stato restituito): niente blocchi gratis.
  const contenitore = player.getComponent("minecraft:inventory")?.container;
  const scorte = new Map();
  const daTogliere = new Map();
  const prendi = (oggetto) => {
    if (!oggetto || !contenitore) return false;
    if (!scorte.has(oggetto)) scorte.set(oggetto, contaNellInventario(contenitore, oggetto));
    if (scorte.get(oggetto) <= 0) return false;
    scorte.set(oggetto, scorte.get(oggetto) - 1);
    daTogliere.set(oggetto, (daTogliere.get(oggetto) ?? 0) + 1);
    return true;
  };
  function* lavoro() {
    let passi = 0;
    for (const { pos, tipo, oggetto, prima, oggettoPrima } of ultima.voci) {
      if (++passi % 256 === 0) yield;
      try {
        const casella = dimensione.getBlock(pos);
        if (casella?.typeId !== tipo) continue;
        if (prima) {
          if (oggettoPrima && !prendi(oggettoPrima)) {
            mancanti++;
            continue;
          }
          casella.setPermutation(prima);
        } else casella.setType("minecraft:air");
        tolti++;
        if (oggetto) daRendere.set(oggetto, (daRendere.get(oggetto) ?? 0) + 1);
      } catch {}
    }
    if (!player.isValid) return;
    if (contenitore) for (const [oggetto, quanti] of daTogliere) togliDallInventario(contenitore, oggetto, quanti);
    for (const [oggetto, quanti] of daRendere) restituisci(player, oggetto, quanti);
    let testo = `§aAnnullata l'ultima costruzione (${tolti} blocchi).`;
    if (mancanti) testo += ` §e${mancanti} non rimessi: servono quei blocchi nell'inventario.`;
    avviso(player, testo);
  }
  // Le costruzioni enormi (Unlock) si tolgono a passi, in più tick.
  if (ultima.voci.length > 2048) system.runJob(lavoro());
  else for (const _ of lavoro());
}

// ---------- Sostituisci materiale (come l'Exchanging Gadget di Building Gadgets; richiesta di Nexor dell'11/12) ----------
// Scegli il blocco nuovo nel menu ("Usa questo blocco"), poi tocchi un blocco di un altro materiale: cambiano lui e
// tutti i blocchi dello stesso materiale attaccati a lui faccia contro faccia, fino al massimo della bacchetta.
// In sopravvivenza consuma i blocchi nuovi dall'inventario, restituisce quelli tolti e 1 punto di durata; bedrock
// e simili solo in creativa; i blocchi con un inventario (bauli, barili...) mai, per non perdere quello che c'è dentro.
// "Annulla l'ultima costruzione" rimette il materiale di prima.
const ANTEPRIMA_SOSTITUISCI = 4096; // l'anteprima ne cerca al massimo tanti (con Unlock potrebbero essere 250000)
const FACCE = [NORMALI.Up, NORMALI.Down, NORMALI.North, NORMALI.South, NORMALI.East, NORMALI.West];

/**
 * Cerca i blocchi attaccati faccia contro faccia, dal più vicino, finché "uguale" dice sì. Si ferma a "limite"
 * e ogni 512 caselle guardate fa "yield" (per system.runJob). Mette i risultati in "trovati".
 */
export function* cercaCollegati(origine, uguale, limite, trovati) {
  const chiave = (p) => `${p.x},${p.y},${p.z}`;
  const visti = new Set([chiave(origine)]);
  const coda = [origine];
  let passi = 0;
  for (let i = 0; i < coda.length && trovati.length < limite; i++) {
    trovati.push(coda[i]);
    for (const f of FACCE) {
      const p = somma(coda[i], f);
      const k = chiave(p);
      if (visti.has(k)) continue;
      visti.add(k);
      if (++passi % 512 === 0) yield;
      if (uguale(p)) coda.push(p);
    }
  }
}

function sostituibile(casella, tipo, creativa) {
  if (!casella || casella.typeId !== tipo) return false;
  if (BLOCCHI_PROTETTI.has(tipo) && !creativa) return false;
  try {
    return !casella.getComponent("minecraft:inventory");
  } catch {
    return true;
  }
}

// Controlli comuni a sostituzione e anteprima. "limite" (anteprima) taglia la ricerca.
function progettoSostituisci(player, bacchetta, blocco, limite = Infinity) {
  const lim = limiti(player, MASSIMI[bacchetta.typeId] ?? 4, LATO_MASSIMO);
  const scelto = leggiBloccoScelto(player);
  const creativa = inCreativa(player);
  const risultato = { dimensione: player.dimension, permutazione: scelto, massimo: lim.massimo, sbloccato: lim.sbloccato, creativa, scelta: leggiScelta(player), libere: [], richieste: 0 };
  if (!scelto) return { ...risultato, errore: "§ePrima scegli il blocco nuovo: accovacciati, tocca un blocco e \"Usa questo blocco\"." };
  const tipo = blocco.typeId;
  if (tipo === scelto.type.id) return { ...risultato, errore: "§eQuesto blocco è già del materiale scelto." };
  if (VUOTI.has(tipo) || !sostituibile(blocco, tipo, creativa)) return { ...risultato, errore: "§cQuesto blocco non si può sostituire." };
  if (lim.massimo === 0) return { ...risultato, errore: "§eUnlock: 0 blocchi per colpo, la bacchetta non costruisce." };
  const dimensione = player.dimension;
  const uguale = (pos) => {
    try {
      return sostituibile(dimensione.getBlock(pos), tipo, creativa);
    } catch {
      return false;
    }
  };
  const pronto = { ...risultato, tipo, uguale, origine: { ...blocco.location } };
  if (limite !== Infinity) {
    // Anteprima: le caselle si cercano subito, al massimo "limite". Con tante caselle si ricalcola più di rado.
    const trovati = [];
    for (const _ of cercaCollegati(pronto.origine, uguale, Math.min(lim.massimo, limite), trovati));
    pronto.libere = trovati;
    pronto.richieste = trovati.length >= 1024 ? CASELLE_PESANTI + 1 : trovati.length;
  }
  return pronto;
}

function sostituisci(player, bacchetta, blocco) {
  if (lavoriInCorso.has(player.id)) return;
  const p = progettoSostituisci(player, bacchetta, blocco);
  if (p.errore) {
    avviso(player, p.errore);
    return;
  }
  anteprime.delete(player.id);
  const { dimensione, permutazione: scelto, creativa } = p;
  const contenitore = player.getComponent("minecraft:inventory")?.container;
  const oggettoNuovo = scelto.getItemStack(1)?.typeId;
  let disponibili = Infinity;
  if (!creativa) {
    if (!oggettoNuovo || !contenitore) return avviso(player, "§cQuesto blocco non si può costruire con la bacchetta.");
    disponibili = contaNellInventario(contenitore, oggettoNuovo);
    if (disponibili === 0)
      return avviso(player, { rawtext: [{ text: "§cNon hai blocchi di " }, nomeBlocco(scelto), { text: " nell'inventario." }] });
  }
  const trovati = [];
  const voci = [];
  const tolti = new Map(); // oggetto di prima -> quanti (da restituire in sopravvivenza)
  function* lavoro() {
    yield* cercaCollegati(p.origine, p.uguale, Math.min(p.massimo, disponibili), trovati);
    let passi = 0;
    for (const pos of trovati) {
      if (++passi % 256 === 0) yield;
      let casella;
      try {
        casella = dimensione.getBlock(pos);
      } catch {
        continue;
      }
      if (!sostituibile(casella, p.tipo, creativa)) continue;
      const prima = casella.permutation;
      const oggettoPrima = creativa ? undefined : prima.getItemStack(1)?.typeId;
      casella.setPermutation(scelto);
      voci.push({ pos, tipo: scelto.type.id, oggetto: creativa ? undefined : oggettoNuovo, prima, oggettoPrima });
      if (oggettoPrima) tolti.set(oggettoPrima, (tolti.get(oggettoPrima) ?? 0) + 1);
    }
  }
  const fine = () => {
    if (!player.isValid || voci.length === 0) return;
    if (!creativa) {
      togliDallInventario(contenitore, oggettoNuovo, voci.length);
      for (const [oggetto, quanti] of tolti) restituisci(player, oggetto, quanti);
      consumaDurata(player);
    }
    ultimaCostruzione.set(player.id, { dimensione: dimensione.id, voci });
    dimensione.playSound("dig.stone", voci[0].pos);
    let testo = `§aSostituiti ${voci.length} blocchi`;
    if (trovati.length >= p.massimo) testo += p.sbloccato ? ` §e(Unlock: al massimo ${p.massimo} per colpo)` : ` §e(questa bacchetta ne fa al massimo ${p.massimo})`;
    else if (trovati.length >= disponibili) testo += " §e(blocchi dell'inventario finiti)";
    avviso(player, testo);
  };
  if (p.massimo <= 2048) {
    for (const _ of lavoro());
    fine();
    return;
  }
  // Tanti blocchi (solo con Unlock): ricerca e sostituzione a passi, senza bloccare il gioco.
  lavoriInCorso.add(player.id);
  avviso(player, "§bSostituisco...");
  system.runJob(
    (function* () {
      try {
        yield* lavoro();
      } finally {
        lavoriInCorso.delete(player.id);
      }
      fine();
    })()
  );
}

// ---------- Copia e incolla (come il Copy-Paste Gadget di Building Gadgets) ----------
// "Copia da X a Y": tocchi due angoli opposti; tutto quello che sta nella scatola tra i due (blocchi compresi)
// si salva nel mondo come struttura, una per giocatore, e resta anche dopo aver chiuso il gioco.
// "Incolla la copia": tocchi una faccia; la copia si mette lì, con la base al livello della casella davanti
// alla faccia, e si allarga dalla parte della faccia toccata. Come la bacchetta, riempie solo le caselle vuote:
// non distrugge niente. In sopravvivenza consuma i blocchi dall'inventario (quelli che mancano restano vuoti)
// e 1 punto di durata. "Annulla l'ultima costruzione" vale anche per l'incolla.
const LATO_COPIA = 48; // per lato: un palazzo intero, ma l'incolla resta di pochi secondi
const puntiCopia = new Map(); // id giocatore -> { dimensione, pos } del primo angolo
const lavoriInCorso = new Set(); // id giocatori che stanno costruendo, incollando o annullando a passi
export const nomeCopia = (player) => `coop:copia_${String(player.id).replace(/[^a-zA-Z0-9]/g, "_")}`;
// Con Unlock la copia arriva a 256 blocchi per lato, ma una struttura del gioco ha un massimo (come il blocco
// struttura: 64 in larghezza e profondità). Per questo la copia si salva a pezzi di 64×64 (in altezza intera):
// la proprietà del giocatore ricorda la misura totale e dove sta ogni pezzo.
const PROP_COPIA = "coop:copia_pezzi";
const LATO_PEZZO = 64;

/** Divide la scatola min..max in pezzi di "lato" blocchi in x e z: [{ min, max, scostamento }]. */
export function pezziCopia(min, max, lato = LATO_PEZZO) {
  const pezzi = [];
  for (let x = min.x; x <= max.x; x += lato)
    for (let z = min.z; z <= max.z; z += lato)
      pezzi.push({
        min: { x, y: min.y, z },
        max: { x: Math.min(max.x, x + lato - 1), y: max.y, z: Math.min(max.z, z + lato - 1) },
        scostamento: { x: x - min.x, y: 0, z: z - min.z },
      });
  return pezzi;
}

/** La copia del giocatore: { misura, pezzi: [{ struttura, scostamento }] }, o undefined se non ne ha. */
function leggiCopia(player) {
  try {
    const testo = player.getDynamicProperty(PROP_COPIA);
    if (typeof testo === "string") {
      const { misura: m, pezzi } = JSON.parse(testo);
      const lista = pezzi.map((p) => ({ struttura: world.structureManager.get(p.nome), scostamento: p.scostamento }));
      if (lista.every((p) => p.struttura)) return { misura: m, pezzi: lista };
      return undefined;
    }
  } catch {}
  // Copie fatte prima dei pezzi: una sola struttura con il nome del giocatore.
  const struttura = world.structureManager.get(nomeCopia(player));
  return struttura ? { misura: struttura.size, pezzi: [{ struttura, scostamento: { x: 0, y: 0, z: 0 } }] } : undefined;
}

function cancellaCopia(player) {
  const nomi = [nomeCopia(player)];
  try {
    const testo = player.getDynamicProperty(PROP_COPIA);
    if (typeof testo === "string") nomi.push(...JSON.parse(testo).pezzi.map((p) => p.nome));
  } catch {}
  for (const nome of nomi)
    try {
      world.structureManager.delete(nome);
    } catch {}
  player.setDynamicProperty(PROP_COPIA, undefined);
}

export function scatola(a, b) {
  const min = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), z: Math.min(a.z, b.z) };
  const max = { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z) };
  return { min, max, misura: { x: max.x - min.x + 1, y: max.y - min.y + 1, z: max.z - min.z + 1 } };
}

// Gli 8 angoli di una scatola (per le scintille dell'anteprima).
export function angoli(min, max) {
  const lista = [];
  for (const x of new Set([min.x, max.x])) for (const y of new Set([min.y, max.y])) for (const z of new Set([min.z, max.z])) lista.push({ x, y, z });
  return lista;
}

// Angolo più basso della copia incollata toccando "faccia" con la casella "partenza" davanti alla faccia.
export function angoloIncolla(partenza, faccia, misura) {
  const n = NORMALI[faccia];
  const angolo = {};
  for (const a of ["x", "y", "z"]) {
    if (n[a] > 0) angolo[a] = partenza[a]; // si allarga dalla parte della faccia
    else if (n[a] < 0) angolo[a] = partenza[a] - misura[a] + 1;
    else if (a === "y") angolo[a] = partenza[a]; // sui lati la base sta al livello del tocco
    else angolo[a] = partenza[a] - Math.floor((misura[a] - 1) / 2); // centrata
  }
  return angolo;
}

// ---------- Direzione dell'incolla (richiesta di Nexor dell'11/12) ----------
// La copia si può incollare girata di un quarto di giro alla volta, in senso orario visto da sopra.
// Si girano le posizioni e anche i blocchi che guardano da una parte (scale, porte, torce, tronchi, letti...).
export const DIREZIONI = ["Come l'originale", "Girata a destra (90°)", "Girata al contrario (180°)", "Girata a sinistra (270°)"];

/** Il punto p (dentro una scatola di misura m) dopo "giri" quarti di giro in senso orario, visto da sopra. */
export function ruotaPunto(p, m, giri) {
  switch (((giri % 4) + 4) % 4) {
    case 1:
      return { x: m.z - 1 - p.z, y: p.y, z: p.x };
    case 2:
      return { x: m.x - 1 - p.x, y: p.y, z: m.z - 1 - p.z };
    case 3:
      return { x: p.z, y: p.y, z: m.x - 1 - p.x };
    default:
      return p;
  }
}

/** La misura della copia girata: con un quarto o tre quarti di giro larghezza e profondità si scambiano. */
export const misuraRuotata = (m, giri) => (giri % 2 ? { x: m.z, y: m.y, z: m.x } : m);

const ORARIO = ["north", "east", "south", "west"]; // in senso orario, visto da sopra
const giraNome = (nome, giri) => {
  const i = ORARIO.indexOf(nome);
  return i < 0 ? nome : ORARIO[(i + giri) % 4];
};
// Stati con un numero al posto del nome: in che ordine stanno le direzioni.
const NUMERI = {
  facing_direction: ["down", "up", "north", "south", "west", "east"], // dispenser, pistoni, scale a pioli, barili
  weirdo_direction: ["east", "west", "south", "north"], // scale
  direction: ["south", "west", "north", "east"], // letti, campane
  direction_botola: ["east", "west", "south", "north"], // botole: "direction" con un altro ordine
};
const ASSE = { x: "z", z: "x" };

/** Il blocco girato di "giri" quarti di giro in senso orario. Gli stati che non conosce restano come sono. */
export function ruotaPermutazione(permutazione, giri) {
  giri = ((giri % 4) + 4) % 4;
  if (!giri || !permutazione) return permutazione;
  let nuova = permutazione;
  const metti = (nome, valore) => {
    try {
      nuova = nuova.withState(nome, valore);
    } catch {}
  };
  const botola = permutazione.type.id.includes("trapdoor");
  for (const [nome, v] of Object.entries(permutazione.getAllStates())) {
    if (typeof v === "string" && ["minecraft:cardinal_direction", "minecraft:facing_direction", "minecraft:block_face", "torch_facing_direction"].includes(nome))
      metti(nome, giraNome(v, giri));
    else if (typeof v === "number" && (nome === "facing_direction" || nome === "weirdo_direction" || nome === "direction")) {
      const ordine = NUMERI[nome === "direction" && botola ? "direction_botola" : nome];
      const girato = ordine.indexOf(giraNome(ordine[v], giri));
      if (girato >= 0) metti(nome, girato);
    } else if ((nome === "pillar_axis" || nome === "portal_axis") && giri % 2 && ASSE[v]) metti(nome, ASSE[v]);
    else if (nome === "ground_sign_direction" || nome === "minecraft:sixteen_way_rotation") metti(nome, (v + 4 * giri) % 16);
  }
  return nuova;
}

// Mette i blocchi della copia dal basso in alto, solo nelle caselle vuote. "prendi(permutazione, pos)" dice se
// si può mettere quel blocco (in sopravvivenza: se c'è nell'inventario). Si usa con system.runJob: a ogni
// "yield" il gioco può fermarsi e riprendere al tick dopo, così non si blocca.
// Con una copia a pezzi: "scostamento" dice dove sta il pezzo nella copia intera, "totale" la misura della copia
// intera, "giri" quanti quarti di giro (angolo è quello della copia già girata, vedi misuraRuotata).
export function* incolla(dimensione, struttura, angolo, fatte, prendi = () => true, { scostamento = { x: 0, y: 0, z: 0 }, giri = 0, totale = struttura.size } = {}) {
  const m = struttura.size;
  let passi = 0;
  for (let y = 0; y < m.y; y++)
    for (let x = 0; x < m.x; x++)
      for (let z = 0; z < m.z; z++) {
        if (++passi % 256 === 0) yield;
        const originale = struttura.getBlockPermutation({ x, y, z });
        const tipo = originale?.type.id;
        if (!tipo || VUOTI.has(tipo) || tipo === "minecraft:structure_void") continue;
        const permutazione = ruotaPermutazione(originale, giri);
        const qui = ruotaPunto({ x: scostamento.x + x, y: scostamento.y + y, z: scostamento.z + z }, totale, giri);
        const pos = somma(angolo, qui);
        let casella;
        try {
          casella = dimensione.getBlock(pos);
        } catch {
          continue;
        }
        if (!casella || !VUOTI.has(casella.typeId)) continue;
        const oggetto = prendi(permutazione, pos);
        if (oggetto === false) continue;
        casella.setPermutation(permutazione);
        fatte.push({ pos, tipo, oggetto: typeof oggetto === "string" ? oggetto : undefined });
      }
}

// Gli angoli della copia si segnano dove si trova il personaggio, anche in aria (richiesta di Nexor dell'11/12):
// la casella dei piedi. Una nuvoletta la mostra prima, così si vede dove andrà l'angolo.
export function puntoGiocatore(posizione) {
  return { x: Math.floor(posizione.x), y: Math.floor(posizione.y), z: Math.floor(posizione.z) };
}

function segnaCopia(player) {
  const punto = puntiCopia.get(player.id);
  const pos = puntoGiocatore(player.location);
  if (!punto || punto.dimensione !== player.dimension.id) {
    puntiCopia.set(player.id, { dimensione: player.dimension.id, pos });
    avviso(player, "§bPrimo angolo segnato dove sei. Ora vai nell'angolo opposto (anche in aria) e usa di nuovo la bacchetta.");
    player.playSound("random.orb");
    return;
  }
  puntiCopia.delete(player.id);
  const { min, max, misura } = scatola(punto.pos, pos);
  const lato = limiti(player, 0, LATO_COPIA).lato; // con Unlock: INFINITO_LATO
  if (misura.x > lato || misura.y > lato || misura.z > lato) {
    avviso(player, `§cTroppo grande: si copia al massimo ${lato} blocchi per lato (ora ${misura.x}×${misura.y}×${misura.z}).`);
    return;
  }
  cancellaCopia(player);
  const base = nomeCopia(player);
  const salvati = [];
  try {
    pezziCopia(min, max).forEach((pezzo, i) => {
      const nome = `${base}_${i}`;
      world.structureManager.createFromWorld(nome, player.dimension, pezzo.min, pezzo.max, { includeEntities: false, saveMode: StructureSaveMode.World });
      salvati.push({ nome, scostamento: pezzo.scostamento });
    });
  } catch {
    for (const { nome } of salvati)
      try {
        world.structureManager.delete(nome);
      } catch {}
    avviso(player, "§cNon riesco a copiare questa zona (troppo lontana o fuori dal mondo).");
    return;
  }
  player.setDynamicProperty(PROP_COPIA, JSON.stringify({ misura, pezzi: salvati }));
  player.setDynamicProperty(PROP_SCELTA, JSON.stringify({ ...leggiScelta(player), modo: "incolla", rotazione: 0 }));
  player.playSound("random.orb");
  avviso(player, `§aCopiata una zona ${misura.x}×${misura.y}×${misura.z}. Ora la bacchetta incolla: tocca dove metterla.`);
}

function incollaCopia(player, blocco, faccia) {
  const copia = leggiCopia(player);
  if (!copia) {
    avviso(player, "§eNon hai ancora copiato niente: scegli \"Copia da X a Y\" nel menu.");
    return;
  }
  if (lavoriInCorso.has(player.id)) return;
  const creativa = inCreativa(player);
  const contenitore = player.getComponent("minecraft:inventory")?.container;
  // In sopravvivenza: quanti blocchi di ogni tipo ci sono nell'inventario, e quanti se ne usano.
  const scorte = new Map();
  const usati = new Map();
  const prendi = (permutazione, pos) => {
    if (occupataDalGiocatore(player, pos)) return false;
    if (creativa) return true;
    const oggetto = permutazione.getItemStack(1)?.typeId;
    if (!oggetto || !contenitore) return false;
    if (!scorte.has(oggetto)) scorte.set(oggetto, contaNellInventario(contenitore, oggetto));
    if (scorte.get(oggetto) <= 0) return false;
    scorte.set(oggetto, scorte.get(oggetto) - 1);
    usati.set(oggetto, (usati.get(oggetto) ?? 0) + 1);
    return oggetto;
  };
  const giri = leggiScelta(player).rotazione ?? 0;
  const angolo = angoloIncolla(somma(blocco.location, NORMALI[faccia]), faccia, misuraRuotata(copia.misura, giri));
  const dimensione = player.dimension;
  const fatte = [];
  if (!creativa) consumaDurata(player);
  lavoriInCorso.add(player.id);
  anteprime.delete(player.id);
  avviso(player, "§bIncollo la copia...");
  function* lavoro() {
    try {
      for (const pezzo of copia.pezzi)
        yield* incolla(dimensione, pezzo.struttura, angolo, fatte, prendi, { scostamento: pezzo.scostamento, giri, totale: copia.misura });
    } finally {
      lavoriInCorso.delete(player.id);
    }
    if (!player.isValid) return;
    if (!creativa && contenitore) for (const [oggetto, quanti] of usati) togliDallInventario(contenitore, oggetto, quanti);
    if (fatte.length === 0) {
      avviso(player, creativa ? "§eNiente da incollare qui: le caselle sono già piene." : "§eNiente incollato: servono i blocchi della copia nell'inventario.");
      return;
    }
    ultimaCostruzione.set(player.id, { dimensione: dimensione.id, voci: fatte });
    dimensione.playSound("dig.stone", fatte[0].pos);
    avviso(player, `§aIncollati ${fatte.length} blocchi`);
  }
  system.runJob(lavoro());
}

// Anteprima di "Copia da X a Y": una nuvoletta dove sei (lì andrà l'angolo), una sull'angolo già segnato
// e le scintille verdi sugli angoli della scatola che verrà copiata.
function anteprimaCopia(player) {
  const adesso = system.currentTick;
  const stato = anteprime.get(player.id);
  if (stato && adesso - stato.tick < GIRO_SCINTILLE) return;
  anteprime.set(player.id, { chiave: "copia", punti: [], tick: adesso });
  const qui = puntoGiocatore(player.location);
  const punto = puntiCopia.get(player.id);
  const x = punto && punto.dimensione === player.dimension.id ? punto.pos : undefined;
  const disegna = (particella, pos) => {
    try {
      player.spawnParticle(particella, { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
    } catch {}
  };
  disegna("coop:nuvoletta", qui);
  if (!x) return;
  disegna("coop:nuvoletta", x);
  const { min, max } = scatola(x, qui);
  for (const pos of angoli(min, max)) disegna("coop:anteprima_bacchetta", pos);
}

// Scintille del modo Incolla: gli angoli della scatola.
function puntiCopiaIncolla(player, mira, modo) {
  if (lavoriInCorso.has(player.id)) return [];
  const copia = leggiCopia(player);
  if (!copia) return [];
  const m = misuraRuotata(copia.misura, leggiScelta(player).rotazione ?? 0);
  const angolo = angoloIncolla(somma(mira.block.location, NORMALI[mira.face]), mira.face, m);
  return angoli(angolo, { x: angolo.x + m.x - 1, y: angolo.y + m.y - 1, z: angolo.z + m.z - 1 });
}

// ---------- Menu ----------

// Il gioco può rifiutare il menu se il giocatore sta ancora toccando: riprova qualche volta.
export async function mostra(form, player) {
  for (let tentativo = 0; tentativo < 10; tentativo++) {
    const risposta = await form.show(player);
    if (risposta.cancelationReason !== FormCancelationReason.UserBusy) return risposta;
    await new Promise((fatto) => system.runTimeout(fatto, 5));
  }
  return { canceled: true };
}

async function apriMenu(player, bacchetta, bloccoToccato) {
  const lim = limiti(player, MASSIMI[bacchetta.typeId] ?? 4, LATO_MASSIMO);
  const unlock = leggiUnlock(player);
  const testoMassimo = lim.sbloccato ? `${scriviNumero(unlock.blocchi)} blocchi per colpo (Unlock)` : `${lim.massimo} blocchi per colpo`;
  const scelta = leggiScelta(player);
  const bloccoScelto = leggiBloccoScelto(player);

  const menu = new ActionFormData()
    .title("Bacchetta da costruzione")
    .body({
      rawtext: [
        { text: `Modo: ${MODI[scelta.modo]?.nome ?? scelta.modo}\nMassimo: ${testoMassimo}\nBlocco: ` },
        bloccoScelto ? nomeBlocco(bloccoScelto) : { text: "quello che tocchi" },
      ],
    });
  const azioni = [];
  if (bloccoToccato) {
    menu.button({ rawtext: [{ text: "Usa questo blocco: " }, nomeBlocco(bloccoToccato)] });
    azioni.push(() => {
      ricordaBlocco(player, bloccoToccato);
      player.sendMessage({ rawtext: [{ text: "§aBlocco scelto: " }, nomeBlocco(bloccoToccato)] });
    });
  }
  if (bloccoScelto) {
    menu.button("Usa il blocco che tocchi");
    azioni.push(() => {
      player.setDynamicProperty(PROP_BLOCCO, undefined);
      avviso(player, "§aOra la bacchetta copia il blocco che tocchi.");
    });
  }
  for (const [chiave, modo] of Object.entries(MODI)) {
    menu.button(chiave === scelta.modo ? `§2> ${modo.nome} <` : modo.nome);
    azioni.push(() => sceltaMisure(player, chiave, scelta, lim));
  }
  menu.button("Annulla l'ultima costruzione");
  azioni.push(() => annulla(player));
  menu.button(`Unlock: ${unlock.attivo ? "SÌ" : "NO"}`);
  azioni.push(() => menuUnlock(mostra, player));

  const risposta = await mostra(menu, player);
  if (risposta.canceled || risposta.selection === undefined) return;
  await azioni[risposta.selection]?.();
}

async function sceltaMisure(player, modo, scelta, lim) {
  const misure = MODI[modo].misure;
  const massimo = lim.massimo;
  const nuova = { ...scelta, modo };
  if (misure.length > 0 && lim.sbloccato) {
    // Unlock: le misure si scrivono, da 0 a infinito (casella vuota).
    const valori = await chiediMisure(mostra, player, MODI[modo].nome, misure, NOMI_MISURE, scelta,
      `Unlock: al massimo ${scriviNumero(leggiUnlock(player).blocchi)} blocchi per colpo, ${INFINITO_LATO} per lato.`);
    if (!valori) return;
    Object.assign(nuova, valori);
  } else if (misure.length > 0) {
    const lato = Math.min(massimo, LATO_MASSIMO);
    const form = new ModalFormData()
      .title(MODI[modo].nome)
      .label(`Questa bacchetta piazza al massimo ${massimo} blocchi per colpo.`);
    for (const m of misure) {
      form.slider(NOMI_MISURE[m], 1, lato, { defaultValue: Math.min(lato, Math.max(1, scelta[m] ?? 1)) });
    }
    form.submitButton("Fatto");
    const risposta = await mostra(form, player);
    if (risposta.canceled || !risposta.formValues) return;
    const numeri = risposta.formValues.filter((v) => typeof v === "number");
    misure.forEach((m, i) => (nuova[m] = numeri[i] ?? nuova[m]));
  }
  // Incolla: da che parte deve guardare la copia.
  if (modo === "incolla" && leggiCopia(player)) {
    const form = new ModalFormData()
      .title(MODI.incolla.nome)
      .label("Da che parte deve guardare la copia? \"A destra\" = girata in senso orario, vista da sopra. Le scintille mostrano dove andrà.")
      .dropdown("Direzione", DIREZIONI, { defaultValueIndex: scelta.rotazione ?? 0 })
      .submitButton("Fatto");
    const risposta = await mostra(form, player);
    if (risposta.canceled || !risposta.formValues) return;
    nuova.rotazione = risposta.formValues.find((v) => typeof v === "number") ?? 0;
  }
  player.setDynamicProperty(PROP_SCELTA, JSON.stringify(nuova));
  puntiX.delete(player.id);
  puntiCopia.delete(player.id);
  if (modo === "copia") {
    avviso(player, "§aModo: Copia da X a Y. Vai nel primo angolo (anche in aria, la nuvoletta lo mostra) e usa la bacchetta.");
    return;
  }
  if (modo === "incolla" && !leggiCopia(player)) {
    avviso(player, "§eModo: Incolla la copia. Prima copia qualcosa con \"Copia da X a Y\".");
    return;
  }
  if (modo === "sostituisci") {
    avviso(player, leggiBloccoScelto(player)
      ? "§aModo: Sostituisci materiale. Tocca il materiale da cambiare."
      : "§eModo: Sostituisci materiale. Prima scegli il blocco nuovo: accovacciati, tocca un blocco e \"Usa questo blocco\".");
    return;
  }
  if (modo === "incolla") {
    avviso(player, `§aModo: Incolla la copia, ${DIREZIONI[nuova.rotazione ?? 0].toLowerCase()}. Tocca dove metterla.`);
    return;
  }
  const totale = misure.reduce((t, m) => t * (nuova[m] ?? Infinity), 1);
  let testo = `§aModo: ${MODI[modo].nome}`;
  if (misure.length > 0) testo += ` ${misure.map((m) => scriviNumero(nuova[m])).join("×")}`;
  if (totale > massimo) testo += ` §e(ne costruirà ${massimo})`;
  avviso(player, testo);
}

// ---------- Eventi ----------

function eUnaBacchetta(oggetto) {
  return oggetto?.hasTag(ETICHETTA) === true;
}

// Evita doppi colpi quando si tiene premuto o il tocco si ripete.
function troppoPresto(player) {
  const adesso = system.currentTick;
  if (adesso - (ultimoUso.get(player.id) ?? -100) < 6) return true;
  ultimoUso.set(player.id, adesso);
  return false;
}

world.beforeEvents.playerInteractWithBlock.subscribe((evento) => {
  const { player, block, blockFace, itemStack } = evento;
  if (!eUnaBacchetta(itemStack)) return;
  evento.cancel = true; // con la bacchetta in mano non si aprono bauli o porte
  if (!evento.isFirstEvent || troppoPresto(player)) return;
  const accovacciato = player.isSneaking;
  const permutazione = block.permutation;
  // Prima dell'evento il mondo non si può cambiare: si lavora al tick dopo.
  system.run(() => {
    if (accovacciato) apriMenu(player, itemStack, permutazione);
    else costruisci(player, itemStack, block, blockFace);
  });
});

system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    try {
      anteprima(player);
    } catch {}
  }
}, GIRO_MIRINO);

// Usare la bacchetta in aria apre il menu; nel modo "Copia da X a Y" (senza accovacciarsi) segna invece l'angolo dove sei.
world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (!eUnaBacchetta(itemStack) || troppoPresto(source)) return;
  if (!source.isSneaking && leggiScelta(source).modo === "copia") segnaCopia(source);
  else apriMenu(source, itemStack);
});

// ---------- Prova automatica di "Copia la forma" (npm run prova-server) ----------
// Una C di terra in piedi, con gli angoli in diagonale come un arco, e un anello di terra a terra con il centro vuoto.
prova("bacchetta_forma", async ({ dim, origine }) => {
  const o = origine;
  const terra = BlockPermutation.resolve("minecraft:dirt");
  const metti = (x, y, z, tipo = "minecraft:dirt") => dim.setBlockType({ x: o.x + x, y: o.y + y, z: o.z + z }, tipo);
  const eTerra = (x, y, z) => dim.getBlock({ x: o.x + x, y: o.y + y, z: o.z + z })?.typeId === "minecraft:dirt";
  const casella = (dim2) => ({
    uguale: (pos) => dim2.getBlock(pos)?.typeId === "minecraft:dirt",
    libera: (pos) => VUOTI.has(dim2.getBlock(pos)?.typeId),
  });
  // La C nel piano x-y, a z = 2: sopra e sotto x 2..4, a sinistra x 1 per y 1..3 (attaccata agli angoli in diagonale).
  const c = [[2, 0], [3, 0], [4, 0], [1, 1], [1, 2], [1, 3], [2, 4], [3, 4], [4, 4]];
  for (const [x, y] of c) metti(x, y, 2);
  metti(5, 2, 2, "minecraft:stone"); // un blocco diverso vicino: non fa parte della forma
  const base = { faccia: "South", vista: { x: 0, y: 0, z: 1 }, giocatore: o, scelta: { modo: "forma" }, ...casella(dim) };
  const corta = calcolaPosizioni({ ...base, blocco: { x: o.x + 1, y: o.y + 2, z: o.z + 2 }, massimo: 4 });
  if (corta.posizioni.length !== 4 || !(corta.richieste > 4)) throw new Error(`con massimo 4: attese 4 caselle e richieste > 4, trovate ${corta.posizioni.length} e ${corta.richieste}`);
  const { posizioni } = calcolaPosizioni({ ...base, blocco: { x: o.x + 1, y: o.y + 2, z: o.z + 2 }, massimo: 225 });
  piazza(dim, posizioni, terra);
  const mancano = c.filter(([x, y]) => !eTerra(x, y, 3));
  if (mancano.length) throw new Error(`la C non si è copiata a z+1: mancano ${mancano.map((m) => m.join(",")).join(" ")}`);
  if (posizioni.length !== c.length) throw new Error(`attese ${c.length} caselle per la C, costruite ${posizioni.length}`);
  // Di nuovo sulla copia: la fila di C si allunga ancora.
  piazza(dim, calcolaPosizioni({ ...base, blocco: { x: o.x + 3, y: o.y + 4, z: o.z + 3 }, massimo: 225 }).posizioni, terra);
  if (!c.every(([x, y]) => eTerra(x, y, 4))) throw new Error("il secondo tocco non ha aggiunto la terza C");
  // L'anello 3x3 a terra (centro vuoto), toccato sopra: si alza il muro, il centro resta vuoto.
  for (let x = 8; x <= 10; x++) for (let z = 8; z <= 10; z++) if (x !== 9 || z !== 9) metti(x, 0, z);
  const anello = calcolaPosizioni({ ...base, faccia: "Up", blocco: { x: o.x + 8, y: o.y, z: o.z + 8 }, massimo: 225 });
  piazza(dim, anello.posizioni, terra);
  if (anello.posizioni.length !== 8) throw new Error(`anello: attese 8 caselle, trovate ${anello.posizioni.length}`);
  if (eTerra(9, 1, 9)) throw new Error("anello: il centro è stato riempito");
  return "C copiata due volte (9 blocchi), massimo rispettato, anello alzato di uno";
});

// Copia e incolla: una piccola costruzione (2x2 di pietra con un'asse sopra) copiata e incollata altrove;
// una casella già occupata dal vetro non viene toccata. Più gli angoli di incolla sopra e su un lato.
prova("bacchetta_copia_incolla", async ({ dim, origine: o }) => {
  const a = angoloIncolla({ x: 0, y: 0, z: 0 }, "North", { x: 3, y: 2, z: 4 });
  if (a.x !== -1 || a.y !== 0 || a.z !== -3) throw new Error(`angolo sul lato nord sbagliato: ${JSON.stringify(a)}`);
  const at = (x, y, z) => ({ x: o.x + x, y: o.y + y, z: o.z + z });
  for (const [x, z] of [[1, 1], [2, 1], [1, 2], [2, 2]]) dim.setBlockType(at(x, 0, z), "minecraft:stone");
  dim.setBlockType(at(1, 1, 1), "minecraft:oak_planks");
  const nome = "coop:copia_prova";
  try {
    world.structureManager.delete(nome);
  } catch {}
  const struttura = world.structureManager.createFromWorld(nome, dim, at(1, 0, 1), at(2, 1, 2), { includeEntities: false, saveMode: StructureSaveMode.Memory });
  try {
    const angolo = angoloIncolla(at(8, 0, 8), "Up", struttura.size);
    if (angolo.x !== o.x + 8 || angolo.y !== o.y || angolo.z !== o.z + 8) throw new Error(`angolo sopra sbagliato: ${JSON.stringify(angolo)}`);
    const vetro = { x: angolo.x + 1, y: angolo.y, z: angolo.z + 1 };
    dim.setBlockType(vetro, "minecraft:glass");
    const fatte = [];
    for (const _ of incolla(dim, struttura, angolo, fatte));
    const tipo = (x, y, z) => dim.getBlock({ x: angolo.x + x, y: angolo.y + y, z: angolo.z + z })?.typeId;
    if (fatte.length !== 4) throw new Error(`attesi 4 blocchi incollati (uno bloccato dal vetro), trovati ${fatte.length}`);
    if (tipo(0, 0, 0) !== "minecraft:stone" || tipo(1, 0, 0) !== "minecraft:stone" || tipo(0, 0, 1) !== "minecraft:stone")
      throw new Error("la pietra della copia non è al suo posto");
    if (tipo(0, 1, 0) !== "minecraft:oak_planks") throw new Error(`l'asse doveva stare sopra il primo angolo, trovato ${tipo(0, 1, 0)}`);
    if (tipo(1, 0, 1) !== "minecraft:glass") throw new Error("il vetro che c'era è stato sostituito");
    if (tipo(1, 1, 1) !== "minecraft:air") throw new Error("l'aria della copia ha riempito una casella");
    return "copia 2x2x2 incollata, vetro rispettato, angoli giusti";
  } finally {
    world.structureManager.delete(nome);
  }
});

// ---------- Prove di Unlock, copia a pezzi e incolla girata (npm run prova-server) ----------
prova("bacchetta_unlock", async () => {
  const base = { blocco: { x: 0, y: 0, z: 0 }, faccia: "Up", vista: { x: 0, y: 0, z: 1 }, giocatore: { x: 0, y: 5, z: 0 }, massimo: INFINITO_BLOCCHI, lato: INFINITO_LATO, minimo: 0 };
  const infinito = calcolaPosizioni({ ...base, scelta: { modo: "pavimento", larghezza: null, profondita: 1 } });
  if (infinito.posizioni.length !== INFINITO_LATO) throw new Error(`larghezza infinita: attese ${INFINITO_LATO} caselle, trovate ${infinito.posizioni.length}`);
  const zero = calcolaPosizioni({ ...base, scelta: { modo: "pavimento", larghezza: 0, profondita: 5 } });
  if (zero.posizioni.length !== 0) throw new Error(`larghezza 0: attese 0 caselle, trovate ${zero.posizioni.length}`);
  const enorme = calcolaPosizioni({ ...base, scelta: { modo: "blocco", larghezza: null, altezza: null, profondita: null } });
  if (enorme.richieste !== INFINITO_BLOCCHI) throw new Error(`blocco pieno infinito: atteso il tetto di ${INFINITO_BLOCCHI} caselle, trovate ${enorme.richieste}`);
  const normale = calcolaPosizioni({ ...base, lato: undefined, minimo: undefined, massimo: 225, scelta: { modo: "pavimento", larghezza: 0, profondita: null } });
  if (normale.posizioni.length !== 15) throw new Error(`senza Unlock 0 vale 1 e infinito 15: attese 15 caselle, trovate ${normale.posizioni.length}`);
  if (spigoli(enorme.posizioni).length !== 8) throw new Error("anteprima di una forma enorme: attesi solo gli 8 angoli");
  return `infinito ${INFINITO_LATO}, zero, tetto ${INFINITO_BLOCCHI}, limiti normali, 8 angoli`;
});

prova("bacchetta_copia_pezzi_girata", async ({ dim, origine: o }) => {
  const qui = puntoGiocatore({ x: -0.5, y: 64.9, z: 3.2 }); // l'angolo della copia è la casella dei piedi, anche in aria
  if (qui.x !== -1 || qui.y !== 64 || qui.z !== 3) throw new Error(`angolo dove sei sbagliato: ${JSON.stringify(qui)}`);
  const pezzi256 = pezziCopia({ x: 0, y: 0, z: 0 }, { x: 255, y: 9, z: 255 });
  if (pezzi256.length !== 16 || pezzi256[15].scostamento.x !== 192 || pezzi256[15].scostamento.z !== 192)
    throw new Error(`256x256 doveva fare 16 pezzi da 64, trovati ${pezzi256.length}`);
  const scala = BlockPermutation.resolve("minecraft:oak_stairs", { weirdo_direction: 0 }); // guarda a est
  if (ruotaPermutazione(scala, 1).getState("weirdo_direction") !== 2) throw new Error("scala girata a destra: da est doveva guardare a sud");
  const tronco = BlockPermutation.resolve("minecraft:oak_log", { pillar_axis: "x" });
  if (ruotaPermutazione(tronco, 3).getState("pillar_axis") !== "z") throw new Error("tronco sdraiato girato: l'asse doveva passare da x a z");
  const at = (x, y, z) => ({ x: o.x + x, y: o.y + y, z: o.z + z });
  // Una fila 3x1x2: pietra, assi, e vetro nell'angolo opposto. Pezzi di 2 blocchi: due pezzi.
  dim.setBlockType(at(0, 0, 0), "minecraft:stone");
  dim.setBlockType(at(1, 0, 0), "minecraft:oak_planks");
  dim.setBlockType(at(2, 0, 1), "minecraft:glass");
  const { min, max, misura: m } = scatola(at(0, 0, 0), at(2, 0, 1));
  const pezzi = pezziCopia(min, max, 2);
  if (pezzi.length !== 2) throw new Error(`attesi 2 pezzi, trovati ${pezzi.length}`);
  const nomi = pezzi.map((_, i) => `coop:copia_prova_${i}`);
  try {
    const strutture = pezzi.map((p, i) => {
      try {
        world.structureManager.delete(nomi[i]);
      } catch {}
      return world.structureManager.createFromWorld(nomi[i], dim, p.min, p.max, { includeEntities: false, saveMode: StructureSaveMode.Memory });
    });
    const tipo = (p) => dim.getBlock(p)?.typeId;
    for (const giri of [0, 1]) {
      const angolo = at(giri ? 5 : 10, 0, 10); // vicino: la zona di prova caricata è piccola
      const fatte = [];
      pezzi.forEach((p, i) => {
        for (const _ of incolla(dim, strutture[i], angolo, fatte, undefined, { scostamento: p.scostamento, giri, totale: m }));
      });
      if (fatte.length !== 3) throw new Error(`incolla con ${giri} giri: attesi 3 blocchi, trovati ${fatte.length}`);
      const qui = (x, z) => ({ x: angolo.x + x, y: angolo.y, z: angolo.z + z });
      // Senza giri come l'originale; girata a destra la fila lungo x va lungo z.
      const attesi = giri === 0 ? [[0, 0, "stone"], [1, 0, "oak_planks"], [2, 1, "glass"]] : [[1, 0, "stone"], [1, 1, "oak_planks"], [0, 2, "glass"]];
      for (const [x, z, t] of attesi)
        if (tipo(qui(x, z)) !== `minecraft:${t}`) throw new Error(`incolla con ${giri} giri: in ${x},${z} atteso ${t}, trovato ${tipo(qui(x, z))}`);
    }
    return "16 pezzi per 256, scala e tronco girati, copia a 2 pezzi incollata dritta e girata";
  } finally {
    for (const nome of nomi)
      try {
        world.structureManager.delete(nome);
      } catch {}
  }
});

// Sostituisci materiale: si prendono solo i blocchi attaccati faccia contro faccia, fino al massimo;
// bauli mai, bedrock solo in creativa.
prova("bacchetta_sostituisci", async ({ dim, origine: o }) => {
  const at = (x, y, z) => ({ x: o.x + x, y: o.y + y, z: o.z + z });
  // Una L di pietra (4 blocchi), una pietra attaccata solo in diagonale e una terra in mezzo.
  for (const [x, y] of [[1, 0], [2, 0], [3, 0], [1, 1]]) dim.setBlockType(at(x, y, 1), "minecraft:stone");
  dim.setBlockType(at(2, 1, 2), "minecraft:stone"); // tocca la L solo di spigolo: resta fuori
  dim.setBlockType(at(4, 0, 1), "minecraft:dirt");
  const uguale = (pos) => sostituibile(dim.getBlock(pos), "minecraft:stone", false);
  const tutti = [];
  for (const _ of cercaCollegati(at(1, 0, 1), uguale, 225, tutti));
  if (tutti.length !== 4) throw new Error(`L di pietra: attesi 4 blocchi, trovati ${tutti.length}`);
  if (tutti.some((p) => p.z !== o.z + 1)) throw new Error("ha preso anche la pietra attaccata solo di spigolo");
  const pochi = [];
  for (const _ of cercaCollegati(at(1, 0, 1), uguale, 2, pochi));
  if (pochi.length !== 2) throw new Error(`con massimo 2: trovati ${pochi.length}`);
  const pos = at(8, 0, 8);
  dim.setBlockType(pos, "minecraft:chest");
  if (sostituibile(dim.getBlock(pos), "minecraft:chest", true)) throw new Error("il baule non si deve sostituire");
  dim.setBlockType(pos, "minecraft:bedrock");
  if (sostituibile(dim.getBlock(pos), "minecraft:bedrock", false) || !sostituibile(dim.getBlock(pos), "minecraft:bedrock", true))
    throw new Error("bedrock: si sostituisce solo in creativa");
  return "L di 4 blocchi, spigolo escluso, massimo rispettato, baule escluso, bedrock solo in creativa";
});
