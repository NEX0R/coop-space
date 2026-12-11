// Menu, forme di scavo e anteprima per picconi, asce e pale normali.
// Solo API stabili: @minecraft/server 2.11.0 e @minecraft/server-ui 2.3.0.
import { world, system, EquipmentSlot, GameMode, BlockPermutation } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { NORMALI, avantiDa, spigoli, mostra, angoli } from "./bacchette.js";
import { prova } from "./prove.js";
import { limiti, misura, chiediMisure, menuUnlock, leggiUnlock, scriviNumero, INFINITO_BLOCCHI, INFINITO_LATO } from "./sblocco.js";

const PROP_SCELTA = "coop:scavo_scelta";
const FORME = {
  un_blocco: { nome: "Un blocco (normale)", misure: [] },
  muro: { nome: "Muro", misure: ["larghezza", "altezza"] },
  pavimento: { nome: "Pavimento", misure: ["larghezza", "profondita"] },
  colonna: { nome: "Colonna", misure: ["lunghezza"] },
  tunnel: { nome: "Tunnel", misure: ["lunghezza"] },
  scale: { nome: "Scale", misure: ["lunghezza"] },
  blocco: { nome: "Blocco pieno", misure: ["larghezza", "altezza", "profondita"] },
  da_x_a_y: { nome: "Da X a Y", misure: [] },
  tutto: { nome: "Tutto da X a Y", misure: [] },
};
// "Tutto da X a Y": rompe ogni blocco nella scatola tra i due punti, di qualsiasi tipo (una casa intera),
// fino a 48 blocchi per lato, come la copia della bacchetta (con Unlock fino a INFINITO_LATO). Non tocca i blocchi
// con un inventario (bauli, barili, fornaci...), per non perdere quello che c'è dentro.
// Bedrock e simili (NERI): in sopravvivenza mai; in creativa sì, con tutte le forme (deciso da Nexor l'11/12).
const LATO_TUTTO = 48;
const VUOTI = new Set(["minecraft:air", "minecraft:water", "minecraft:flowing_water", "minecraft:lava", "minecraft:flowing_lava"]);
// "Annulla l'ultima distruzione": i blocchi rotti dall'ultimo colpo multiplo, con il loro stato, per rimetterli.
const ultimeDistruzioni = new Map(); // id giocatore -> { dimensione, voci: [{ pos, permutazione }] }
const NOMI_MISURE = { larghezza: "Larghezza", altezza: "Altezza", profondita: "Profondità", lunghezza: "Lunghezza" };
const INIZIALE = { vena: false, forma: "un_blocco", larghezza: 3, altezza: 3, profondita: 3, lunghezza: 5 };
const NERI = new Set([
  "minecraft:bedrock", "minecraft:barrier", "minecraft:command_block", "minecraft:chain_command_block",
  "minecraft:repeating_command_block", "minecraft:structure_block", "minecraft:jigsaw", "minecraft:end_portal_frame",
  "minecraft:end_portal", "minecraft:portal", "minecraft:reinforced_deepslate", "minecraft:light_block",
  "minecraft:allow", "minecraft:deny", "minecraft:border_block",
]);
const ATTREZZI = ["pickaxe", "axe", "shovel"];
const TAG_LIVELLO = [
  ["minecraft:wooden_tier", 4], ["minecraft:stone_tier", 9], ["minecraft:copper_tier", 16],
  ["minecraft:iron_tier", 27], ["minecraft:golden_tier", 64], ["minecraft:diamond_tier", 128],
  ["minecraft:netherite_tier", 225],
];
const TAG_RISERVA = {
  pickaxe: ["stone", "metal", "diamond_pick_diggable", "iron_pick_diggable", "stone_pick_diggable"],
  axe: ["wood", "log"],
  shovel: ["dirt", "sand", "gravel", "grass", "snow"],
};
// I nostri blocchi dicono con quale attrezzo si rompono con un'etichetta "coop:", nel file del blocco:
// "minecraft:tags": ["coop:da_piccone"]. Con format_version 1.26.60 la vecchia scrittura "tag:...": {} fa scartare il blocco.
const TAG_NOSTRI = { pickaxe: "coop:da_piccone", axe: "coop:da_ascia", shovel: "coop:da_pala" };
const anteprime = new Map();
const puntiX = new Map();
const facceColpite = new Map();
const ultimoMenu = new Map();
const GIRO_ANTEPRIMA = 1; // tick

const somma = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const per = (a, n) => ({ x: a.x * n, y: a.y * n, z: a.z * n });
const centrati = (n) => Array.from({ length: n }, (_, i) => i - Math.floor((n - 1) / 2));
// Le misure a mano con Unlock sono "vuoto = infinito" (null) e possono essere 0.
const vena = (lim) => (lim.sbloccato ? Math.min(lim.massimo, VENA_SBLOCCATA) : lim.massimo);
// Una vena si cerca blocco per blocco tutta in un tick: anche con Unlock si ferma a VENA_SBLOCCATA, per non bloccare il gioco.
const VENA_SBLOCCATA = 20000;
const chiavePos = (p) => `${p.x},${p.y},${p.z}`;

function lettura(player) {
  try {
    const testo = player.getDynamicProperty(PROP_SCELTA);
    if (typeof testo === "string") return { ...INIZIALE, ...JSON.parse(testo) };
  } catch {}
  return { ...INIZIALE };
}

function tipoAttrezzo(oggetto) {
  if (!oggetto) return undefined;
  return ATTREZZI.find((tipo) => oggetto.hasTag(`minecraft:is_${tipo}`));
}

function massimo(oggetto) {
  for (const [tag, quanti] of TAG_LIVELLO) if (oggetto.hasTag(tag)) return quanti;
  return 4;
}

function bloccoAdatto(permutazione, tipo, creativa = false) {
  if (NERI.has(permutazione.type.id)) return creativa;
  if (permutazione.hasTag(TAG_NOSTRI[tipo]) || permutazione.hasTag(`minecraft:is_${tipo}_item_destructible`)) return true;
  return TAG_RISERVA[tipo].some((tag) => permutazione.hasTag(tag));
}

// Per "Tutto da X a Y": si rompe qualsiasi blocco, tranne vuoti, blocchi con un inventario e, fuori dalla creativa, NERI.
export function rompibile(blocco, creativa = false) {
  if (!blocco || VUOTI.has(blocco.typeId)) return false;
  if (NERI.has(blocco.typeId)) return creativa;
  try {
    return !blocco.getComponent("minecraft:inventory");
  } catch {
    return true;
  }
}

/**
 * Rimette i blocchi rotti, solo dove ora c'è una casella vuota. "prendi(permutazione)" dice se si può rimettere
 * quel blocco (in sopravvivenza: se c'è nell'inventario). Restituisce { rimessi, mancanti }.
 */
export function ripristina(dimensione, voci, prendi = () => true) {
  let rimessi = 0;
  let mancanti = 0;
  for (const { pos, permutazione } of voci) {
    let casella;
    try {
      casella = dimensione.getBlock(pos);
    } catch {
      continue;
    }
    if (!casella || !VUOTI.has(casella.typeId)) continue; // lì nel frattempo c'è altro: non si sostituisce
    if (!prendi(permutazione)) {
      mancanti++;
      continue;
    }
    casella.setPermutation(permutazione);
    rimessi++;
  }
  return { rimessi, mancanti };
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

function annullaDistruzione(player) {
  const ultima = ultimeDistruzioni.get(player.id);
  if (!ultima) {
    puntoAzione(player, "§eNon c'è nessuna distruzione da annullare.");
    return;
  }
  ultimeDistruzioni.delete(player.id);
  anteprime.delete(player.id);
  const creativa = player.getGameMode() === GameMode.Creative;
  const contenitore = player.getComponent("minecraft:inventory")?.container;
  // In sopravvivenza ogni blocco rimesso costa il suo oggetto: niente blocchi gratis (né doppi con quelli caduti a terra).
  const scorte = new Map();
  const usati = new Map();
  const prendi = (permutazione) => {
    if (creativa) return true;
    const oggetto = permutazione.getItemStack(1)?.typeId;
    if (!oggetto || !contenitore) return false;
    if (!scorte.has(oggetto)) scorte.set(oggetto, contaNellInventario(contenitore, oggetto));
    if (scorte.get(oggetto) <= 0) return false;
    scorte.set(oggetto, scorte.get(oggetto) - 1);
    usati.set(oggetto, (usati.get(oggetto) ?? 0) + 1);
    return true;
  };
  const { rimessi, mancanti } = ripristina(world.getDimension(ultima.dimensione), ultima.voci, prendi);
  if (contenitore) for (const [oggetto, quanti] of usati) togliDallInventario(contenitore, oggetto, quanti);
  let testo = `§aAnnullata l'ultima distruzione: rimessi ${rimessi} blocchi.`;
  if (mancanti) testo += ` §e${mancanti} non rimessi: servono quei blocchi nell'inventario.`;
  puntoAzione(player, testo);
}

/** Calcola le caselle candidate, senza accedere al mondo o ai giocatori. */
// lato: misura massima di un lato (con Unlock INFINITO_LATO); minimo: 1, con Unlock 0;
// latoTutto e volumeMassimo: i limiti di "Tutto da X a Y" e "Da X a Y".
export function calcolaScavo({ blocco, faccia, vista, scelta, massimo: limite, puntoX, lato = 15, minimo = 1, latoTutto = LATO_TUTTO, volumeMassimo = 20000 }) {
  const n = NORMALI[faccia];
  if (!n) return { posizioni: [], richieste: 0 };
  const avanti = avantiDa(vista);
  const destra = { x: -avanti.z, y: 0, z: avanti.x };
  const laterale = n.y ? destra : { x: -n.z, y: 0, z: n.x };
  const verticale = { x: 0, y: vista.y < -0.3 ? -1 : 1, z: 0 };
  // Secondo lato del rettangolo: verso l'alto sulle facce laterali, in avanti su quelle di sopra e di sotto.
  const secondo = n.y ? avanti : { x: 0, y: 1, z: 0 };
  const intero = (v) => misura(v, lato, minimo);
  const L = intero(scelta.larghezza), A = intero(scelta.altezza), P = intero(scelta.profondita), N = intero(scelta.lunghezza);
  const posizioni = [];
  // Tetto delle caselle: con Unlock un "Blocco pieno" infinito sarebbe di milioni di caselle.
  const PIENO = {};
  const aggiungi = (p) => {
    if (posizioni.length >= INFINITO_BLOCCHI) throw PIENO;
    posizioni.push(p);
  };
  const origine = { ...blocco };
  try {
  switch (scelta.forma) {
    case "un_blocco": aggiungi(origine); break;
    case "muro":
      for (const h of centrati(A)) for (const w of centrati(L)) aggiungi(somma(somma(origine, per(laterale, w)), per(secondo, h)));
      break;
    case "pavimento":
      for (let d = 0; d < P; d++) for (const w of centrati(L)) aggiungi(somma(somma(origine, per(destra, w)), per(avanti, d)));
      break;
    case "colonna": {
      const verso = faccia === "Up" ? { x: 0, y: -1, z: 0 } : { x: 0, y: 1, z: 0 };
      for (let i = 0; i < N; i++) aggiungi(somma(origine, per(verso, i)));
      break;
    }
    case "tunnel":
      for (let i = 0; i < N; i++) aggiungi(somma(origine, per(n, -i)));
      break;
    case "scale":
      for (let i = 0; i < N; i++) aggiungi(somma(somma(origine, per(avanti, i)), per(verticale, i)));
      break;
    case "blocco":
      for (let d = 0; d < P; d++) for (const h of centrati(A)) for (const w of centrati(L))
        aggiungi(somma(somma(somma(origine, per(laterale, w)), per(secondo, h)), per(n, -d)));
      break;
    case "da_x_a_y":
    case "tutto": {
      if (!puntoX) return { posizioni: [origine], richieste: 1, segnaX: true };
      const lo = { x: Math.min(puntoX.x, origine.x), y: Math.min(puntoX.y, origine.y), z: Math.min(puntoX.z, origine.z) };
      const hi = { x: Math.max(puntoX.x, origine.x), y: Math.max(puntoX.y, origine.y), z: Math.max(puntoX.z, origine.z) };
      const richieste = (hi.x - lo.x + 1) * (hi.y - lo.y + 1) * (hi.z - lo.z + 1);
      const lati = [hi.x - lo.x, hi.y - lo.y, hi.z - lo.z].map((d) => d + 1);
      if (scelta.forma === "tutto" ? lati.some((l) => l > latoTutto) : richieste > volumeMassimo) return { posizioni: [], richieste, troppoGrande: true };
      for (let x = lo.x; x <= hi.x; x++) for (let y = lo.y; y <= hi.y; y++) for (let z = lo.z; z <= hi.z; z++) aggiungi({ x, y, z });
      break;
    }
  }
  } catch (e) {
    if (e !== PIENO) throw e;
  }
  const uniche = [...new Map(posizioni.map((p) => [chiavePos(p), p])).values()];
  uniche.sort((a, b) => (Math.abs(a.x - origine.x) + Math.abs(a.y - origine.y) + Math.abs(a.z - origine.z)) -
    (Math.abs(b.x - origine.x) + Math.abs(b.y - origine.y) + Math.abs(b.z - origine.z)));
  return { posizioni: uniche.slice(0, limite), richieste: uniche.length, tagliate: uniche.length > limite };
}

/** Cerca i blocchi uguali connessi usando tutti i 26 vicini, dal più vicino. */
export function trovaVena(origine, uguale, limite) {
  const visti = new Set([chiavePos(origine)]), coda = [origine];
  const trovati = [];
  for (let indice = 0; indice < coda.length; indice++) {
    const p = coda[indice];
    const radice = indice === 0;
    const corrisponde = uguale(p);
    if (corrisponde) trovati.push(p);
    if (trovati.length >= limite) break;
    if (!corrisponde && !radice) continue;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      if (!(x || y || z)) continue;
      const vicino = { x: p.x + x, y: p.y + y, z: p.z + z }, k = chiavePos(vicino);
      if (visti.has(k)) continue;
      visti.add(k);
      if (uguale(vicino)) coda.push(vicino);
    }
  }
  return trovati;
}

async function sceltaMisure(player, forma, scelta, lim) {
  const misure = FORME[forma].misure;
  const nuova = { ...scelta, vena: false, forma };
  const massimoAttrezzo = lim.massimo;
  if (misure.length && lim.sbloccato) {
    // Unlock: le misure si scrivono, da 0 a infinito (casella vuota).
    const valori = await chiediMisure(mostra, player, FORME[forma].nome, misure, NOMI_MISURE, scelta,
      `Unlock: al massimo ${scriviNumero(leggiUnlock(player).blocchi)} blocchi per colpo, ${INFINITO_LATO} per lato.`);
    if (!valori) return;
    Object.assign(nuova, valori);
  } else if (misure.length) {
    const lato = Math.min(massimoAttrezzo, 15);
    const form = new ModalFormData().title(FORME[forma].nome).label(`Questo attrezzo rompe al massimo ${massimoAttrezzo} blocchi per colpo.`);
    for (const m of misure) form.slider(NOMI_MISURE[m], 1, lato, { defaultValue: misura(scelta[m] ?? 1, lato, 1) });
    form.submitButton("Fatto");
    const risposta = await mostra(form, player);
    if (risposta.canceled || !risposta.formValues) return;
    const numeri = risposta.formValues.filter((v) => typeof v === "number");
    misure.forEach((m, i) => nuova[m] = numeri[i] ?? nuova[m]);
  }
  player.setDynamicProperty(PROP_SCELTA, JSON.stringify(nuova));
  puntiX.delete(player.id);
  player.onScreenDisplay.setActionBar(`§aForma: ${FORME[forma].nome}`);
}

async function apriMenu(player, oggetto) {
  if (system.currentTick - (ultimoMenu.get(player.id) ?? -100) < 5) return;
  ultimoMenu.set(player.id, system.currentTick);
  const scelta = lettura(player), lim = limiti(player, massimo(oggetto), 15), unlock = leggiUnlock(player);
  const testoMassimo = lim.sbloccato ? `${scriviNumero(unlock.blocchi)} blocchi per colpo (Unlock)` : `${lim.massimo} blocchi per colpo`;
  const dettagli = scelta.forma === "un_blocco" ? "Un blocco" : `${FORME[scelta.forma]?.nome ?? scelta.forma}: ${FORME[scelta.forma]?.misure.map((m) => scriviNumero(scelta[m])).join("×")}`;
  const menu = new ActionFormData().title("Scavo multiplo")
    .body(`Vena: ${scelta.vena ? "SÌ" : "NO"}\nForma: ${dettagli}\nMassimo: ${testoMassimo}`)
    .button(`Vena: ${scelta.vena ? "SÌ" : "NO"}`);
  const azioni = [() => player.setDynamicProperty(PROP_SCELTA, JSON.stringify({ ...scelta, vena: !scelta.vena }))];
  for (const [id, forma] of Object.entries(FORME)) {
    menu.button(id === scelta.forma && !scelta.vena ? `§2> ${forma.nome} <` : forma.nome);
    azioni.push(() => sceltaMisure(player, id, scelta, lim));
  }
  menu.button("Annulla l'ultima distruzione");
  azioni.push(() => annullaDistruzione(player));
  menu.button(`Unlock: ${unlock.attivo ? "SÌ" : "NO"}`);
  azioni.push(() => menuUnlock(mostra, player));
  const risposta = await mostra(menu, player);
  if (!risposta.canceled && risposta.selection !== undefined) await azioni[risposta.selection]?.();
}

function puntoAzione(player, testo) { player.onScreenDisplay.setActionBar(testo); }

function consumaDurata(player, oggetto) {
  const equip = player.getComponent("minecraft:equippable");
  const inMano = equip?.getEquipment(EquipmentSlot.Mainhand);
  if (inMano?.typeId !== oggetto?.typeId) return false;
  const durata = inMano.getComponent("minecraft:durability");
  if (!durata) return true;
  const livello = inMano.getComponent("minecraft:enchantable")?.getEnchantment("unbreaking")?.level ?? 0;
  if (Math.random() >= 1 / (livello + 1)) return true;
  if (durata.damage + 1 > durata.maxDurability) { // si rompe quando il danno supera il massimo, come nel gioco
    equip?.setEquipment(EquipmentSlot.Mainhand, undefined);
    player.playSound("random.break");
    return false;
  }
  durata.damage++;
  equip?.setEquipment(EquipmentSlot.Mainhand, inMano);
  return true;
}

// tipoId: rompe solo i blocchi di quel tipo; null = qualsiasi blocco rompibile ("Tutto da X a Y").
// primo: il blocco rotto a mano con questo colpo, per "Annulla l'ultima distruzione".
function scava(player, oggetto, dimensione, posizioni, tipoId, max, tagliate, primo, sbloccato = false) {
  const creative = player.getGameMode() === GameMode.Creative;
  const voci = primo ? [primo] : [];
  ultimeDistruzioni.set(player.id, { dimensione: dimensione.id, voci });
  // Si parte da quello che c'è in mano DOPO il colpo normale: se l'attrezzo si è appena rotto, non si continua.
  let rotti = 1, indice = 0, attrezzo = player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
  function* lavoro() {
    while (indice < posizioni.length) {
      const pos = posizioni[indice++];
      if (!creative && attrezzo?.typeId !== oggetto.typeId) break; // l'attrezzo si è rotto o è cambiato
      try {
        const casella = dimensione.getBlock(pos);
        if (tipoId ? casella?.typeId !== tipoId : !rompibile(casella, creative)) continue;
        voci.push({ pos, permutazione: casella.permutation });
        if (!creative) {
          const { x, y, z } = pos;
          try {
            player.runCommand(`loot spawn ${x + 0.5} ${y + 0.5} ${z + 0.5} mine ${x} ${y} ${z} mainhand`);
          } catch {
            dimensione.runCommand(`setblock ${x} ${y} ${z} air destroy`);
            rotti++;
            if (!consumaDurata(player, attrezzo)) break;
            attrezzo = player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
            yield;
            continue;
          }
        }
        dimensione.setBlockType(pos, "minecraft:air");
        rotti++;
        if (!creative) {
          if (!consumaDurata(player, attrezzo)) break;
          attrezzo = player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
        }
      } catch {}
      yield;
    }
    dimensione.playSound("dig.stone", posizioni[0] ?? player.location);
    if (!player.isValid) return;
    puntoAzione(player, `§aRotti ${rotti} blocchi${tagliate ? ` §e(${sbloccato ? "Unlock: al massimo" : "questo attrezzo ne rompe al massimo"} ${max})` : ""} §7(menu: annulla)`);
  }
  const generatore = lavoro();
  if (posizioni.length >= 64) system.runJob(generatore);
  else {
    for (let i = 0; i <= posizioni.length; i++) {
      const passo = generatore.next();
      if (passo.done) break;
    }
  }
}

world.beforeEvents.playerBreakBlock.subscribe(({ player, block }) => {
  try {
    const mira = player.getBlockFromViewDirection({ maxDistance: 8 });
    if (mira && chiavePos(mira.block.location) === chiavePos(block.location)) {
      facceColpite.set(`${player.id}|${chiavePos(block.location)}`, mira.face);
    }
  } catch {}
});

world.afterEvents.playerBreakBlock.subscribe(({ player, block, brokenBlockPermutation, itemStackBeforeBreak }) => {
  const chiaveFaccia = `${player.id}|${chiavePos(block.location)}`;
  const facciaColpita = facceColpite.get(chiaveFaccia) ?? "Up";
  facceColpite.delete(chiaveFaccia);
  const oggetto = itemStackBeforeBreak;
  const tipo = tipoAttrezzo(oggetto);
  if (!tipo) return;
  const scelta = lettura(player);
  const tutto = !scelta.vena && scelta.forma === "tutto";
  const creativa = player.getGameMode() === GameMode.Creative;
  if (!tutto && !bloccoAdatto(brokenBlockPermutation, tipo, creativa)) return;
  if (!scelta.vena && scelta.forma === "un_blocco") return;
  const primo = { pos: { ...block.location }, permutazione: brokenBlockPermutation };
  // Nel gioco un attrezzo si rompe quando il danno SUPERA il massimo. Se era già al massimo, il colpo normale
  // l'ha rotto (in quel momento risulta ancora in mano): niente blocchi in più.
  const durataPrima = oggetto.getComponent("minecraft:durability");
  if (durataPrima && durataPrima.damage >= durataPrima.maxDurability && player.getGameMode() !== GameMode.Creative) return;
  const lim = limiti(player, massimo(oggetto), 15);
  const max = lim.massimo, loc = block.location, dimensione = player.dimension, id = brokenBlockPermutation.type.id;
  const punto = puntiX.get(player.id);
  const uguale = (pos) => {
    try { return dimensione.getBlock(pos)?.typeId === id; } catch { return false; }
  };
  if (scelta.vena) {
    const maxVena = vena(lim);
    const trovati = trovaVena(loc, uguale, maxVena);
    scava(player, oggetto, dimensione, trovati.filter((p) => chiavePos(p) !== chiavePos(loc)).slice(0, Math.max(0, maxVena - 1)), id, maxVena, trovati.length >= maxVena, primo, lim.sbloccato);
    return;
  }
  // L'evento dopo la rottura non contiene la faccia: la ricordiamo nell'evento precedente.
  const faccia = facciaColpita;
  const latoTutto = lim.sbloccato ? INFINITO_LATO : LATO_TUTTO;
  const limite = tutto ? (lim.sbloccato ? lim.massimo : LATO_TUTTO ** 3) : Math.max(0, max - 1);
  const risultato = calcolaScavo({
    blocco: loc, faccia, vista: player.getViewDirection(), scelta, massimo: limite, puntoX: punto?.dimensione === dimensione.id ? punto.pos : undefined,
    lato: lim.lato, minimo: lim.sbloccato ? 0 : 1, latoTutto, volumeMassimo: lim.sbloccato ? INFINITO_BLOCCHI : 20000,
  });
  if (risultato.troppoGrande) {
    puntiX.delete(player.id);
    puntoAzione(player, tutto ? `§cTutto da X a Y: al massimo ${latoTutto} blocchi per lato.` : "§cDa X a Y: i due punti sono troppo lontani.");
    return;
  }
  if (risultato.segnaX) {
    puntiX.set(player.id, { dimensione: dimensione.id, pos: { ...loc } });
    puntoAzione(player, "§bPunto X segnato. Ora rompi il blocco Y."); return;
  }
  puntiX.delete(player.id);
  if (tutto) {
    // Quali blocchi si possono rompere lo controlla scava() mentre lavora: con Unlock le caselle sono troppe per un tick solo.
    const dentro = risultato.posizioni.filter((p) => chiavePos(p) !== chiavePos(loc));
    scava(player, oggetto, dimensione, dentro, null, limite, risultato.tagliate, primo, lim.sbloccato);
    return;
  }
  // Pochi blocchi: si tengono solo quelli uguali. Tanti (Unlock): lo controlla scava() mentre lavora.
  const aggiuntivi = risultato.posizioni.filter((p) => chiavePos(p) !== chiavePos(loc) && (risultato.posizioni.length > 4096 || uguale(p)));
  scava(player, oggetto, dimensione, aggiuntivi, id, max, risultato.tagliate || risultato.richieste > max, primo, lim.sbloccato);
});

world.beforeEvents.playerInteractWithBlock.subscribe((evento) => {
  const oggetto = evento.itemStack;
  if (!tipoAttrezzo(oggetto) || !evento.player.isSneaking) return;
  evento.cancel = true;
  if (!evento.isFirstEvent) return;
  system.run(() => apriMenu(evento.player, oggetto));
});

// Toccando il vuoto con l'attrezzo in mano si apre il menu, come con la bacchetta (accovacciati non serve).
world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (source.typeId !== "minecraft:player" || !tipoAttrezzo(itemStack)) return;
  apriMenu(source, itemStack);
});

// Scelta senza menu, con un comando: /scriptevent coop:scavo_scelta {"vena":true}
// oppure {"forma":"muro","larghezza":3,"altezza":3}. Cambia solo la scelta di chi lancia il comando.
// Serve alle prove da giocatore (un altro pack non può leggere né scrivere le proprietà di questo).
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity }) => {
  if (id !== "coop:scavo_scelta" || sourceEntity?.typeId !== "minecraft:player") return;
  try {
    const nuova = { ...lettura(sourceEntity), ...JSON.parse(message) };
    if (!FORME[nuova.forma]) throw new Error(`forma sconosciuta: ${nuova.forma}`);
    sourceEntity.setDynamicProperty(PROP_SCELTA, JSON.stringify(nuova));
    puntiX.delete(sourceEntity.id);
    puntoAzione(sourceEntity, `§aScavo: Vena ${nuova.vena ? "SÌ" : "NO"}, forma ${FORME[nuova.forma].nome}`);
  } catch (errore) {
    puntoAzione(sourceEntity, `§cScelta non valida: ${errore.message}`);
  }
});

function anteprima(player) {
  const oggetto = player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
  const tipo = tipoAttrezzo(oggetto), scelta = lettura(player);
  if (!tipo || player.isSneaking || (!scelta.vena && scelta.forma === "un_blocco")) { anteprime.delete(player.id); return; }
  const mira = player.getBlockFromViewDirection({ maxDistance: 6 });
  const tutto = !scelta.vena && scelta.forma === "tutto";
  const creativa = player.getGameMode() === GameMode.Creative;
  if (!mira || (tutto ? !rompibile(mira.block, creativa) : !bloccoAdatto(mira.block.permutation, tipo, creativa))) { anteprime.delete(player.id); return; }
  const lim = limiti(player, massimo(oggetto), 15);
  const massimoAttrezzo = lim.massimo, blocco = mira.block.location, id = mira.block.typeId;
  const punto = puntiX.get(player.id);
  const chiave = [player.dimension.id, chiavePos(blocco), mira.face, id, oggetto.typeId, player.getDynamicProperty(PROP_SCELTA), scelta.vena ? "" : `${player.getViewDirection().x.toFixed(1)},${player.getViewDirection().z.toFixed(1)}`, JSON.stringify(punto ?? null), player.getDynamicProperty("coop:unlock"), player.getGameMode()].join("|");
  let stato = anteprime.get(player.id);
  // Le forme enormi (Unlock) non si ricalcolano a ogni tick mentre ci si guarda intorno.
  const fermo = stato && stato.pesante && system.currentTick - stato.calcolato < 10;
  const daRifare = () => !stato || (stato.chiave !== chiave && !fermo);
  if (tutto && daRifare()) {
    // Solo gli angoli della scatola: contare i blocchi dentro (fino a 48x48x48) a ogni sguardo costerebbe troppo.
    const x = punto?.dimensione === player.dimension.id ? punto.pos : undefined;
    const lo = x ? { x: Math.min(x.x, blocco.x), y: Math.min(x.y, blocco.y), z: Math.min(x.z, blocco.z) } : blocco;
    const hi = x ? { x: Math.max(x.x, blocco.x), y: Math.max(x.y, blocco.y), z: Math.max(x.z, blocco.z) } : blocco;
    stato = { chiave, punti: angoli(lo, hi), calcolato: system.currentTick, tick: -100 };
    anteprime.set(player.id, stato);
  }
  if (daRifare()) {
    const uguale = (p) => { try { return player.dimension.getBlock(p)?.typeId === id; } catch { return false; } };
    const calcolo = scelta.vena
      ? { posizioni: trovaVena(blocco, uguale, Math.min(vena(lim), 2000)) }
      : calcolaScavo({ blocco, faccia: mira.face, vista: player.getViewDirection(), scelta, massimo: massimoAttrezzo, lato: lim.lato, minimo: lim.sbloccato ? 0 : 1 });
    const pesante = calcolo.posizioni.length > 4096;
    const valide = pesante ? calcolo.posizioni : calcolo.posizioni.filter((p) => uguale(p));
    stato = { chiave, punti: scelta.vena ? valide.slice(0, 48) : spigoli(valide), pesante, calcolato: system.currentTick, tick: -100 };
    anteprime.set(player.id, stato);
  }
  if (system.currentTick - stato.tick < 2) return;
  stato.tick = system.currentTick;
  for (const p of stato.punti) try { player.spawnParticle("coop:anteprima_scavo", { x: p.x + 0.5, y: p.y + 0.5, z: p.z + 0.5 }); } catch {}
}

system.runInterval(() => {
  for (const player of world.getAllPlayers()) try { anteprima(player); } catch {}
}, GIRO_ANTEPRIMA);

prova("vena_scavo", async () => {
  const blocchi = new Set(["0,0,0", "1,0,0", "1,1,0", "-1,0,0", "4,0,0"]);
  const risultato = trovaVena({ x: 0, y: 0, z: 0 }, (p) => blocchi.has(chiavePos(p)), 3);
  if (risultato.length !== 3 || risultato.some((p) => p.x === 4)) throw new Error("la vena non ha rispettato attacchi o massimo");
  if (trovaVena({ x: 0, y: 0, z: 0 }, (p) => blocchi.has(chiavePos(p)), 20).some((p) => p.x === 4)) throw new Error("la vena ha incluso un blocco staccato");
  return "vicini uguali, limite rispettato";
});

prova("forme_scavo", async () => {
  const base = { x: 10, y: 10, z: 10 }, comune = { blocco: base, faccia: "Up", vista: { x: 0, y: 0, z: 1 }, massimo: 225 };
  const muro = calcolaScavo({ ...comune, scelta: { forma: "muro", larghezza: 3, altezza: 3 } }).posizioni;
  const tunnel = calcolaScavo({ ...comune, faccia: "North", scelta: { forma: "tunnel", lunghezza: 5 } }).posizioni;
  const muroLato = calcolaScavo({ ...comune, faccia: "North", scelta: { forma: "muro", larghezza: 3, altezza: 3 } }).posizioni;
  if (muro.length !== 9 || muro.some((p) => p.y !== 10)) throw new Error("Muro 3x3 sulla faccia di sopra: doveva essere orizzontale");
  if (muroLato.length !== 9 || !muroLato.some((p) => p.x === 9 && p.y === 11 && p.z === 10)) throw new Error("Muro 3x3 sul lato errato");
  if (tunnel.length !== 5 || !tunnel.some((p) => p.x === 10 && p.y === 10 && p.z === 14)) throw new Error("Tunnel 5 errato");
  return "Muro 3x3 e Tunnel 5";
});

prova("etichette_scavo", async () => {
  const ottone = BlockPermutation.resolve("coop:blocco_ottone");
  if (!bloccoAdatto(ottone, "pickaxe")) throw new Error("il blocco di ottone non risulta adatto al piccone: etichetta coop:da_piccone non letta");
  if (bloccoAdatto(ottone, "shovel")) throw new Error("il blocco di ottone risulta adatto alla pala");
  if (!bloccoAdatto(BlockPermutation.resolve("minecraft:stone"), "pickaxe")) throw new Error("la pietra non risulta adatta al piccone");
  if (!bloccoAdatto(BlockPermutation.resolve("minecraft:oak_log"), "axe")) throw new Error("il tronco di quercia non risulta adatto all'ascia");
  if (!bloccoAdatto(BlockPermutation.resolve("minecraft:dirt"), "shovel")) throw new Error("la terra non risulta adatta alla pala");
  if (!bloccoAdatto(BlockPermutation.resolve("minecraft:coal_ore"), "pickaxe")) throw new Error("il carbone non risulta adatto al piccone");
  if (bloccoAdatto(BlockPermutation.resolve("minecraft:bedrock"), "pickaxe")) throw new Error("la bedrock risulta rompibile");
  return "ottone, pietra, tronco, terra, carbone, bedrock";
});

prova("scavo_tutto_e_annulla", async ({ dim, origine: o }) => {
  const at = (x, y, z) => ({ x: o.x + x, y: o.y + y, z: o.z + z });
  // Una casetta di materiali diversi, con un baule: "Tutto da X a Y" deve prendere tutto tranne il baule.
  dim.setBlockType(at(1, 0, 1), "minecraft:stone");
  dim.setBlockType(at(2, 0, 1), "minecraft:oak_planks");
  dim.setBlockType(at(1, 1, 1), "minecraft:glass");
  dim.setBlockType(at(2, 1, 2), "minecraft:chest");
  const { posizioni } = calcolaScavo({ blocco: at(2, 1, 2), faccia: "Up", vista: { x: 0, y: 0, z: 1 }, scelta: { forma: "tutto" }, massimo: LATO_TUTTO ** 3, puntoX: at(1, 0, 1) });
  if (posizioni.length !== 8) throw new Error(`scatola 2x2x2: attese 8 caselle, trovate ${posizioni.length}`);
  const troppo = calcolaScavo({ blocco: at(0, 0, 0), faccia: "Up", vista: { x: 0, y: 0, z: 1 }, scelta: { forma: "tutto" }, massimo: 1, puntoX: at(0, 0, 49) });
  if (!troppo.troppoGrande) throw new Error("49 blocchi di lato dovevano essere troppi");
  const daRompere = posizioni.filter((p) => rompibile(dim.getBlock(p)));
  if (daRompere.length !== 3) throw new Error(`attesi 3 blocchi da rompere (pietra, assi, vetro; baule escluso), trovati ${daRompere.length}`);
  const voci = daRompere.map((pos) => ({ pos, permutazione: dim.getBlock(pos).permutation }));
  for (const p of daRompere) dim.setBlockType(p, "minecraft:air");
  dim.setBlockType(at(1, 1, 1), "minecraft:dirt"); // nel frattempo qualcuno ha messo terra dove c'era il vetro
  const { rimessi } = ripristina(dim, voci);
  if (rimessi !== 2) throw new Error(`attesi 2 blocchi rimessi (la terra resta), trovati ${rimessi}`);
  if (dim.getBlock(at(1, 0, 1))?.typeId !== "minecraft:stone" || dim.getBlock(at(2, 0, 1))?.typeId !== "minecraft:oak_planks")
    throw new Error("pietra e assi non sono tornate al loro posto");
  if (dim.getBlock(at(1, 1, 1))?.typeId !== "minecraft:dirt") throw new Error("annullare ha sostituito la terra messa dopo");
  if (dim.getBlock(at(2, 1, 2))?.typeId !== "minecraft:chest") throw new Error("il baule è stato toccato");
  return "3 blocchi di tipi diversi, baule escluso, 2 rimessi senza toccare la terra";
});

prova("scavo_unlock_bedrock", async ({ dim, origine: o }) => {
  const bedrock = BlockPermutation.resolve("minecraft:bedrock");
  if (bloccoAdatto(bedrock, "pickaxe", false)) throw new Error("in sopravvivenza la bedrock non si deve rompere");
  if (!bloccoAdatto(bedrock, "shovel", true)) throw new Error("in creativa la bedrock si deve rompere con tutti gli attrezzi");
  const pos = { x: o.x + 1, y: o.y, z: o.z + 1 };
  dim.setBlockType(pos, "minecraft:bedrock");
  if (rompibile(dim.getBlock(pos), false) || !rompibile(dim.getBlock(pos), true)) throw new Error("Tutto da X a Y: bedrock sbagliata (solo in creativa)");
  dim.setBlockType(pos, "minecraft:chest");
  if (rompibile(dim.getBlock(pos), true)) throw new Error("anche in creativa il baule resta escluso");
  const comune = { blocco: { x: 0, y: 0, z: 0 }, faccia: "Up", vista: { x: 0, y: 0, z: 1 }, massimo: INFINITO_BLOCCHI, lato: INFINITO_LATO, minimo: 0 };
  const muro = calcolaScavo({ ...comune, scelta: { forma: "muro", larghezza: null, altezza: 1 } });
  if (muro.posizioni.length !== INFINITO_LATO) throw new Error(`muro largo infinito: attese ${INFINITO_LATO} caselle, trovate ${muro.posizioni.length}`);
  if (calcolaScavo({ ...comune, scelta: { forma: "tunnel", lunghezza: 0 } }).posizioni.length !== 0) throw new Error("tunnel lungo 0 doveva essere vuoto");
  const tutto = calcolaScavo({ ...comune, scelta: { forma: "tutto" }, puntoX: { x: 0, y: 0, z: 99 }, latoTutto: INFINITO_LATO });
  if (tutto.troppoGrande || tutto.posizioni.length !== 100) throw new Error("Tutto da X a Y con Unlock: 100 blocchi di lato dovevano andare");
  return "bedrock solo in creativa, baule escluso, muro infinito, zero, Tutto da X a Y oltre 48";
});
