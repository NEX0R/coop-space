// Compattatore di mob: una macchina da 31 blocchi che, montata bene, diventa un pezzo unico.
// - Si monta con blocchi veri (vedi CELLE) dietro al Nucleo del compattatore; toccando il Nucleo a mani
//   vuote, se tutto è al suo posto, i blocchi diventano "parti" invisibili e compare il modello 3D unico
//   (entità coop:compattatore nella camera vuota). Restano blocchi veri solo il Nucleo e i due barili.
// - La ventola sul retro aspira i mob in una zona 7x7x7 davanti a sé (dietro la macchina), li tira dentro,
//   li compatta: il bottino normale e le Boccette magiche finiscono nel Barile d'uscita (a destra di chi
//   guarda il Nucleo); combustibile e boccette vuote si mettono nel Barile d'ingresso (a sinistra).
//   Funziona anche con i tubi, perché i barili restano contenitori veri.
// - Combustibile: 10 secondi di combustione per ogni mob (un carbone = 8 mob). Da ferma non consuma.
// - Esperienza: i punti di ogni mob restano nella macchina; ogni 7 punti una boccetta vuota diventa piena.
// - Rompendo un pezzo (o il Nucleo, o un barile) la macchina torna ai blocchi di partenza.
// - Libretto del progetto: toccando un blocco (o il Nucleo) mostra la macchina in trasparenza, solo i blocchi
//   che mancano, finché non è completa. Accovacciati + tocco, o tocco in aria: toglie l'anteprima.
// Solo API stabili: @minecraft/server 2.11.0 e @minecraft/server-ui 2.3.0.
import { system, world, ItemStack, BlockPermutation, GameMode } from "@minecraft/server";
import { ActionFormData, FormRejectError } from "@minecraft/server-ui";
import { prova } from "./prove.js";

const NUCLEO = "coop:nucleo_compattatore";
const PARTE = "coop:compattatore_parte";
const MACCHINA = "coop:compattatore";
const PROGETTO = "coop:progetto_compattatore";
const LIBRETTO = "coop:libretto_compattatore";
export const COSTO = 10; // secondi di combustione per ogni mob
export const PUNTI_BOCCETTA = 7; // una Boccetta magica di Minecraft dà in media 7 punti
const MAX_MOB = 8; // mob tirati insieme, per non pesare sul gioco
const PASSO = 0.45; // blocchi per mossa dell'aspiratore (ogni 2 tick: circa 4,5 blocchi al secondo)

// ---------------------------------------------------------------- forma della macchina
// [dx, dy, dz, tipo]: dx lato (-1 sinistra, +1 destra per chi guarda il Nucleo), dy piano (0 = base),
// dz profondità (0 = fila del Nucleo, 3 = ventola). La camera (0, 1, 1) deve restare vuota.
// Lo stesso ordine sta nel modello del progetto (bit della proprietà coop:mancanti_a/b).
export const CELLE = [
  [-1, 0, 0, "barile"], [0, 0, 0, "altoforno"], [1, 0, 0, "barile"], [-1, 1, 0, "ferro"], [0, 1, 0, "nucleo"], [1, 1, 0, "ferro"], [-1, 2, 0, "ferro"], [0, 2, 0, "ferro"], [1, 2, 0, "ferro"],
  [-1, 0, 1, "ferro"], [0, 0, 1, "ferro"], [1, 0, 1, "ferro"], [-1, 1, 1, "pistone"], [1, 1, 1, "pistone"], [-1, 2, 1, "ferro"], [0, 2, 1, "pistone"], [1, 2, 1, "ferro"],
  [-1, 0, 2, "ferro"], [0, 0, 2, "rame"], [1, 0, 2, "ferro"], [-1, 1, 2, "rame"], [0, 1, 2, "tramoggia"], [1, 1, 2, "rame"], [-1, 2, 2, "ferro"], [0, 2, 2, "rame"], [1, 2, 2, "ferro"],
  [0, 0, 3, "griglia"], [-1, 1, 3, "griglia"], [0, 1, 3, "griglia"], [1, 1, 3, "griglia"], [0, 2, 3, "griglia"],
];
const INGRESSO = 0; // indici in CELLE
const USCITA = 2;
const CELLA_NUCLEO = 4;
const RESTANO = new Set([INGRESSO, USCITA, CELLA_NUCLEO]); // restano blocchi veri
const CAMERA = [0, 1, 1];

const conVarianti = (nomi) => new Set(nomi.flatMap((n) => [`minecraft:${n}`, `minecraft:waxed_${n}`]));
const RAMI = conVarianti(["copper", "exposed_copper", "weathered_copper", "oxidized_copper"]);
RAMI.add("minecraft:copper_block");
RAMI.delete("minecraft:copper"); // il blocco di rame si chiama copper_block, quello cerato waxed_copper
const GRIGLIE = conVarianti(["copper_grate", "exposed_copper_grate", "weathered_copper_grate", "oxidized_copper_grate"]);
export const MATERIALI = {
  ferro: { uno: "blocco di ferro", tanti: "blocchi di ferro", ok: (t) => t === "minecraft:iron_block", blocco: "minecraft:iron_block" },
  pistone: { uno: "pistone", tanti: "pistoni", ok: (t) => t === "minecraft:piston" || t === "minecraft:sticky_piston", blocco: "minecraft:piston" },
  rame: { uno: "blocco di rame", tanti: "blocchi di rame", ok: (t) => RAMI.has(t), blocco: "minecraft:copper_block" },
  griglia: { uno: "griglia di rame", tanti: "griglie di rame", ok: (t) => GRIGLIE.has(t), blocco: "minecraft:copper_grate" },
  tramoggia: { uno: "tramoggia", tanti: "tramogge", ok: (t) => t === "minecraft:hopper", blocco: "minecraft:hopper" },
  barile: { uno: "barile", tanti: "barili", ok: (t) => t === "minecraft:barrel", blocco: "minecraft:barrel" },
  altoforno: { uno: "altoforno", tanti: "altoforni", ok: (t) => t === "minecraft:blast_furnace" || t === "minecraft:lit_blast_furnace", blocco: "minecraft:blast_furnace" },
  nucleo: { uno: "Nucleo del compattatore", tanti: "Nuclei", ok: (t) => t === NUCLEO, blocco: NUCLEO },
};

// ---------------------------------------------------------------- direzioni
// f = verso in cui guarda il Nucleo (stato minecraft:cardinal_direction): la macchina si allunga dietro.
const AVANTI = { north: { x: 0, z: -1 }, south: { x: 0, z: 1 }, west: { x: -1, z: 0 }, east: { x: 1, z: 0 } };
// Rotazione del modello: 0 sud, 1 ovest, 2 nord, 3 est (come l'imbardata di Minecraft, a passi di 90°).
const VERSO = { south: 0, west: 1, north: 2, east: 3 };
/** Blocco della cella (dx, dy, dz) per un Nucleo in n che guarda verso f. */
export function posizione(n, f, dx, dy, dz) {
  const a = AVANTI[f];
  const dietro = { x: -a.x, z: -a.z };
  const destra = { x: -dietro.z, z: dietro.x }; // destra di chi sta davanti e guarda la macchina
  return { x: n.x + dx * destra.x + dz * dietro.x, y: n.y + dy - 1, z: n.z + dx * destra.z + dz * dietro.z };
}
/** Punto al centro della cella (accetta anche numeri con la virgola). */
function punto(n, f, dx, dy, dz) {
  const p = posizione(n, f, 0, 0, 0);
  const a = AVANTI[f];
  const dietro = { x: -a.x, z: -a.z };
  const destra = { x: -dietro.z, z: dietro.x };
  return { x: p.x + 0.5 + dx * destra.x + dz * dietro.x, y: p.y + 0.5 + dy, z: p.z + 0.5 + dx * destra.z + dz * dietro.z };
}
const stessa = (a, b) => a.x === b.x && a.y === b.y && a.z === b.z;
const testo = (l) => `${l.x},${l.y},${l.z}`;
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
function versoDi(blocco) {
  try {
    return blocco.permutation.getState("minecraft:cardinal_direction") ?? "north";
  } catch {
    return "north";
  }
}

// ---------------------------------------------------------------- controllo dei blocchi
/** Celle sbagliate per un Nucleo in n che guarda verso f, e se la camera è occupata. */
export function controlla(dim, n, f) {
  const sbagliate = [];
  CELLE.forEach(([dx, dy, dz, tipo], i) => {
    const l = posizione(n, f, dx, dy, dz);
    const t = leggi(dim, l)?.typeId;
    if (!MATERIALI[tipo].ok(t)) sbagliate.push({ i, l, tipo, trovato: t });
  });
  const camera = leggi(dim, posizione(n, f, ...CAMERA));
  return { sbagliate, cameraPiena: camera !== undefined && !camera.isAir };
}
/** "Mancano: 2 blocchi di ferro, 1 pistone" */
export function elencoMancanti(sbagliate) {
  const conti = new Map();
  for (const s of sbagliate) conti.set(s.tipo, (conti.get(s.tipo) ?? 0) + 1);
  return [...conti].map(([t, k]) => `${k} ${k === 1 ? MATERIALI[t].uno : MATERIALI[t].tanti}`).join(", ");
}
/** I due numeri della figura del progetto: bit i acceso = la cella i manca (a: 0..15, b: 16..30). */
export function bitMancanti(sbagliate) {
  let a = 0;
  let b = 0;
  for (const { i } of sbagliate) {
    if (i < 16) a += 2 ** i;
    else b += 2 ** (i - 16);
  }
  return { a, b };
}

// ---------------------------------------------------------------- macchine salvate nel mondo
const INDICE = "coop:compattatori";
const chiave = (dimId, n) => `coop:compattatore:${dimId}:${testo(n)}`;
let macchine; // Map chiave -> dati
function tutte() {
  if (macchine) return macchine;
  macchine = new Map();
  let lista = [];
  try {
    lista = JSON.parse(world.getDynamicProperty(INDICE) ?? "[]");
  } catch {}
  for (const k of lista) {
    try {
      const m = JSON.parse(world.getDynamicProperty(k));
      if (m?.n) macchine.set(k, m);
    } catch {}
  }
  return macchine;
}
function salva(m) {
  const k = chiave(m.d, m.n);
  tutte().set(k, m);
  const { stato, lavora, mancante, ...daSalvare } = m; // stato, lavora e mancante si ricalcolano
  world.setDynamicProperty(k, JSON.stringify(daSalvare));
  world.setDynamicProperty(INDICE, JSON.stringify([...tutte().keys()]));
}
/** Cancella la macchina dai dati e toglie il modello, senza toccare i blocchi. */
export function dimentica(m) {
  const k = chiave(m.d, m.n);
  tutte().delete(k);
  world.setDynamicProperty(k, undefined);
  world.setDynamicProperty(INDICE, JSON.stringify([...tutte().keys()]));
  try {
    for (const e of modelli(world.getDimension(m.d), m)) e.remove();
  } catch {}
}
export function macchinaDel(dim, n) {
  return tutte().get(chiave(dim.id, n));
}
/** La macchina che usa il blocco in l (parte, Nucleo o barile). */
function macchinaIn(dim, l) {
  for (const m of tutte().values()) {
    if (m.d !== dim.id) continue;
    if (CELLE.some(([dx, dy, dz]) => stessa(posizione(m.n, m.f, dx, dy, dz), l))) return m;
  }
  return undefined;
}
const centroCamera = (m) => {
  const c = posizione(m.n, m.f, ...CAMERA);
  return { x: c.x + 0.5, y: c.y, z: c.z + 0.5 };
};
function modelli(dim, m) {
  return dim.getEntities({ type: MACCHINA, location: centroCamera(m), maxDistance: 0.8 });
}

// ---------------------------------------------------------------- montare e smontare
function versaContenuto(dim, blocco, dove) {
  const c = contenitore(blocco);
  if (!c) return;
  for (let s = 0; s < c.size; s++) {
    const o = c.getItem(s);
    if (o) dim.spawnItem(o, dove);
  }
  c.clearAll();
}
/** Prova a montare la macchina del Nucleo `nucleo`. Restituisce { ok, sbagliate, cameraPiena }. */
export function forma(nucleo) {
  const dim = nucleo.dimension;
  const n = { ...nucleo.location };
  const f = versoDi(nucleo);
  if (macchinaDel(dim, n)) return { ok: true, sbagliate: [], cameraPiena: false };
  const esito = controlla(dim, n, f);
  if (esito.sbagliate.length || esito.cameraPiena) return { ok: false, ...esito };
  const davanti = punto(n, f, 0, -1, -1.2);
  const parti = [];
  CELLE.forEach(([dx, dy, dz], i) => {
    if (RESTANO.has(i)) return;
    const b = dim.getBlock(posizione(n, f, dx, dy, dz));
    parti.push([i, b.typeId, b.permutation.getAllStates()]);
    versaContenuto(dim, b, davanti); // la tramoggia (e l'altoforno) non perdono quello che hanno dentro
    b.setType(PARTE);
  });
  const m = { d: dim.id, n, f, parti, xp: 0, fuoco: 0, acceso: true, tutti: false };
  salva(m);
  assicuraModello(dim, m);
  dim.playSound("random.anvil_use", punto(n, f, 0, 0, 1), { volume: 0.8 });
  return { ok: true, sbagliate: [], cameraPiena: false };
}
function oggettoDi(tipo) {
  if (tipo === "minecraft:lit_blast_furnace") return "minecraft:blast_furnace";
  return tipo;
}
/** Smonta la macchina: ogni parte torna il blocco di partenza. Il blocco in `rotto` cade come oggetto. */
export function smonta(m, rotto, lasciaCadere = true) {
  const dim = world.getDimension(m.d);
  for (const [i, tipo, stati] of m.parti) {
    const [dx, dy, dz] = CELLE[i];
    const l = posizione(m.n, m.f, dx, dy, dz);
    try {
      if (rotto && stessa(l, rotto)) {
        if (lasciaCadere) dim.spawnItem(new ItemStack(oggettoDi(tipo), 1), { x: l.x + 0.5, y: l.y + 0.5, z: l.z + 0.5 });
        continue;
      }
      const b = leggi(dim, l);
      if (b?.typeId !== PARTE) continue;
      try {
        b.setPermutation(BlockPermutation.resolve(tipo, stati));
      } catch {
        b.setType(tipo);
      }
    } catch (e) {
      console.warn(`[coop compattatore] ${e}`);
    }
  }
  dimentica(m);
}

function assicuraModello(dim, m) {
  const trovati = modelli(dim, m);
  for (const e of trovati.slice(1)) e.remove();
  let e = trovati[0];
  if (!e) {
    e = dim.spawnEntity(MACCHINA, centroCamera(m));
    e.setRotation({ x: 0, y: 0 });
  }
  if (e.getProperty("coop:verso") !== VERSO[m.f]) e.setProperty("coop:verso", VERSO[m.f]);
  const lavora = m.lavora === true;
  if (e.getProperty("coop:lavora") !== lavora) e.setProperty("coop:lavora", lavora);
  return e;
}

// ---------------------------------------------------------------- combustibile ed esperienza
const COMBUSTIBILI = {
  "minecraft:coal": 80,
  "minecraft:charcoal": 80,
  "minecraft:coal_block": 800,
  "minecraft:lava_bucket": 1000,
  "minecraft:blaze_rod": 120,
  "minecraft:dried_kelp_block": 200,
  "minecraft:stick": 5,
};
export function secondiDi(o) {
  if (!o) return 0;
  if (COMBUSTIBILI[o.typeId]) return COMBUSTIBILI[o.typeId];
  try {
    if (o.hasTag("minecraft:logs") || o.hasTag("minecraft:planks")) return 15;
  } catch {}
  return 0;
}
// Punti esperienza come in Minecraft; chi non è in lista: 5 se è un mostro, 2 se no.
const XP = {
  "minecraft:blaze": 10, "minecraft:evocation_illager": 10, "minecraft:guardian": 10, "minecraft:breeze": 10,
  "minecraft:ravager": 20, "minecraft:piglin_brute": 20, "minecraft:slime": 2, "minecraft:magma_cube": 2,
  "minecraft:endermite": 3, "minecraft:vex": 3, "minecraft:bat": 0,
};
export function puntiDi(e) {
  return XP[e.typeId] ?? (e.matches({ families: ["monster"] }) ? 5 : 2);
}
const MAI = new Set([
  "minecraft:player", "minecraft:villager", "minecraft:villager_v2", "minecraft:wandering_trader", "minecraft:iron_golem",
  "minecraft:snow_golem", "minecraft:ender_dragon", "minecraft:wither", "minecraft:warden", "minecraft:elder_guardian",
  "minecraft:npc", "minecraft:armor_stand", "minecraft:allay", MACCHINA, PROGETTO,
]);
/** Se l'aspiratore può prendere questa entità. tutti = anche gli animali. */
export function aspirabile(e, tutti) {
  if (MAI.has(e.typeId)) return false;
  try {
    if (!e.getComponent("minecraft:health")) return false; // oggetti a terra, frecce, barche...
    if (e.matches({ families: ["inanimate"] })) return false;
    if (e.nameTag) return false; // un nome dato con la targhetta lo protegge
    if (e.getComponent("minecraft:tameable")?.isTamed) return false;
    if (e.getComponent("minecraft:leashable")?.isLeashed) return false;
    if (!tutti && !e.matches({ families: ["monster"] })) return false;
  } catch {
    return false;
  }
  return true;
}

function barili(dim, m) {
  const [ix, iy, iz] = CELLE[INGRESSO];
  const [ux, uy, uz] = CELLE[USCITA];
  return {
    ingresso: contenitore(leggi(dim, posizione(m.n, m.f, ix, iy, iz))),
    uscita: contenitore(leggi(dim, posizione(m.n, m.f, ux, uy, uz))),
    fuoriUscita: punto(m.n, m.f, ux, uy, uz - 1),
  };
}
/** Mette nel barile d'uscita; quello che non entra cade davanti al barile. */
function metti(dim, b, oggetto) {
  const avanzo = b.uscita ? b.uscita.addItem(oggetto) : oggetto;
  if (avanzo) dim.spawnItem(avanzo, b.fuoriUscita);
}
/** Brucia un pezzo di combustibile dal barile d'ingresso. true se ha trovato qualcosa. */
function brucia(dim, m, b) {
  const c = b.ingresso;
  if (!c) return false;
  for (let s = 0; s < c.size; s++) {
    const o = c.getItem(s);
    const sec = secondiDi(o);
    if (!sec) continue;
    if (o.amount > 1) {
      o.amount -= 1;
      c.setItem(s, o);
    } else c.setItem(s, undefined);
    if (o.typeId === "minecraft:lava_bucket") metti(dim, b, new ItemStack("minecraft:bucket", 1));
    m.fuoco += sec;
    return true;
  }
  return false;
}
function contaIn(c, filtro) {
  let n = 0;
  if (!c) return 0;
  for (let s = 0; s < c.size; s++) {
    const o = c.getItem(s);
    if (o && filtro(o)) n += o.amount;
  }
  return n;
}
/** Riempie le boccette vuote del barile d'ingresso con i punti accumulati (al massimo 8 per volta). */
function riempiBoccette(dim, m, b) {
  let fatte = 0;
  while (m.xp >= PUNTI_BOCCETTA && fatte < 8 && b.ingresso && b.uscita) {
    const c = b.ingresso;
    let s = 0;
    while (s < c.size && c.getItem(s)?.typeId !== "minecraft:glass_bottle") s++;
    if (s >= c.size) break;
    const piena = new ItemStack("minecraft:experience_bottle", 1);
    if (b.uscita.addItem(piena)) break; // barile d'uscita pieno: la boccetta vuota resta dov'è
    const o = c.getItem(s);
    if (o.amount > 1) {
      o.amount -= 1;
      c.setItem(s, o);
    } else c.setItem(s, undefined);
    m.xp -= PUNTI_BOCCETTA;
    fatte++;
  }
  return fatte;
}

// ---------------------------------------------------------------- il lavoro
/** Zona di aspirazione: 7x7x7 davanti alla ventola (dietro la macchina). */
export function zona(m) {
  const a = posizione(m.n, m.f, -3, -2, 4);
  const b = posizione(m.n, m.f, 3, 4, 10);
  const min = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), z: Math.min(a.z, b.z) };
  return { location: min, volume: { x: Math.abs(a.x - b.x) + 1, y: Math.abs(a.y - b.y) + 1, z: Math.abs(a.z - b.z) + 1 } };
}
const distanza = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function lavora(m, lento) {
  const dim = world.getDimension(m.d);
  const nucleo = leggi(dim, m.n);
  if (!nucleo) return; // zona non caricata
  if (nucleo.typeId !== NUCLEO) return smonta(m, m.n, false); // Nucleo tolto in un altro modo (comando...)
  if (lento) {
    // una parte sparita (comando, pistone...) smonta la macchina. Si aspetta un giro: se l'ha rotta un
    // giocatore, ci pensa l'evento di rottura (che fa anche cadere il pezzo) e la macchina qui non c'è più.
    let mancante;
    for (const [i] of m.parti) {
      const [dx, dy, dz] = CELLE[i];
      const l = posizione(m.n, m.f, dx, dy, dz);
      const b = leggi(dim, l);
      if (b && b.typeId !== PARTE) {
        mancante = testo(l);
        if (m.mancante === mancante) return smonta(m, l, false);
        break;
      }
    }
    m.mancante = mancante;
  }
  const b = barili(dim, m);
  const camera = centroCamera(m);
  if (lento) {
    // il bottino caduto nella camera va nel barile d'uscita
    for (const e of dim.getEntities({ location: { x: camera.x, y: camera.y + 0.5, z: camera.z }, maxDistance: 1.6 })) {
      if (e.typeId === "minecraft:item") {
        const o = e.getComponent("minecraft:item")?.itemStack;
        if (o) metti(dim, b, o);
        e.remove();
      } else if (e.typeId === "minecraft:xp_orb") e.remove();
    }
    if (riempiBoccette(dim, m, b)) salva(m);
  }
  let mob = [];
  if (m.acceso) {
    const z = zona(m);
    mob = dim.getEntities({ location: z.location, volume: z.volume }).filter((e) => aspirabile(e, m.tutti)).slice(0, MAX_MOB);
  }
  const haFuoco = () => m.fuoco >= COSTO || contaIn(b.ingresso, (o) => secondiDi(o) > 0) > 0;
  const posto = b.uscita && b.uscita.emptySlotsCount > 0;
  if (!m.acceso) m.stato = "§7spento";
  else if (!b.uscita || !b.ingresso) m.stato = "§cmanca un barile";
  else if (!posto) m.stato = "§cbarile d'uscita pieno";
  else if (!haFuoco()) m.stato = "§cniente combustibile";
  else if (!mob.length) m.stato = "§ein attesa di mob";
  else m.stato = "§aal lavoro";
  const lavoraOra = m.stato === "§aal lavoro";
  if (lento || lavoraOra !== m.lavora) {
    m.lavora = lavoraOra;
    try {
      assicuraModello(dim, m);
    } catch {}
  }
  if (!lavoraOra) return;
  const bocca = punto(m.n, m.f, 0, 1, 4);
  if (lento) {
    dim.spawnParticle("minecraft:basic_smoke_particle", punto(m.n, m.f, 0, 3.4, -0.1));
    dim.spawnParticle("minecraft:basic_flame_particle", punto(m.n, m.f, 0, -0.1, -0.6));
  }
  let cambiato = false;
  for (const e of mob) {
    if (!e.isValid) continue;
    const l = e.location;
    const d = distanza(l, bocca);
    if (d > 1) {
      const k = Math.min(PASSO, d) / d;
      e.teleport({ x: l.x + (bocca.x - l.x) * k, y: l.y + (bocca.y - 0.5 - l.y) * k, z: l.z + (bocca.z - l.z) * k }, { keepVelocity: false });
      if (lento) dim.spawnParticle("minecraft:basic_smoke_particle", l);
      continue;
    }
    // arrivato alla ventola: dentro, nella camera, e via sotto la pressa
    if (m.fuoco < COSTO && !brucia(dim, m, b)) break;
    m.fuoco -= COSTO;
    m.xp += puntiDi(e);
    cambiato = true;
    e.teleport(camera, { keepVelocity: false });
    system.runTimeout(() => {
      try {
        if (e.isValid) e.kill();
      } catch {}
    }, 2);
    try {
      modelli(dim, m)[0]?.playAnimation("animation.coop.compattatore.pressa");
    } catch {}
    dim.playSound("tile.piston.out", camera, { volume: 0.7 });
  }
  if (cambiato) salva(m);
}

let giro = 0;
system.runInterval(() => {
  giro++;
  const lento = giro % 5 === 0; // ogni 10 tick
  for (const m of [...tutte().values()]) {
    try {
      lavora(m, lento);
    } catch (e) {
      console.warn(`[coop compattatore] ${e}`);
    }
  }
  if (lento) aggiornaProgetti();
}, 2);

// ---------------------------------------------------------------- rompere un pezzo
world.afterEvents.playerBreakBlock.subscribe(({ block, brokenBlockPermutation, player }) => {
  const t = brokenBlockPermutation.type.id;
  if (t !== PARTE && t !== NUCLEO && t !== "minecraft:barrel") return;
  const m = macchinaIn(block.dimension, block.location);
  if (!m) return;
  smonta(m, block.location, t === PARTE && player.getGameMode() !== GameMode.Creative);
});
world.afterEvents.blockExplode.subscribe(({ block, explodedBlockPermutation }) => {
  const t = explodedBlockPermutation.type.id;
  if (t !== PARTE && t !== NUCLEO && t !== "minecraft:barrel") return;
  const m = macchinaIn(block.dimension, block.location);
  if (m) smonta(m, block.location, t === PARTE);
});

// ---------------------------------------------------------------- toccare la macchina
function avvisoParticelle(dim, sbagliate) {
  for (const s of sbagliate) {
    if (s.trovato === undefined || s.trovato === "minecraft:air") continue;
    for (let k = 0; k < 3; k++) dim.spawnParticle("coop:anteprima_scavo", { x: s.l.x + Math.random(), y: s.l.y + Math.random(), z: s.l.z + Math.random() });
  }
}
function toccaNucleo(player, blocco) {
  const dim = blocco.dimension;
  let nucleo = blocco;
  if (blocco.typeId === PARTE) {
    const m = macchinaIn(dim, blocco.location);
    if (!m) return;
    nucleo = dim.getBlock(m.n);
  }
  if (!macchinaDel(dim, nucleo.location)) {
    const esito = forma(nucleo);
    if (esito.ok) {
      player.onScreenDisplay.setActionBar("§aCompattatore montato! Toccalo di nuovo per il menu.");
      return;
    }
    avvisoParticelle(dim, esito.sbagliate);
    const pezzi = [];
    if (esito.sbagliate.length) pezzi.push(`§cMancano: ${elencoMancanti(esito.sbagliate)}`);
    if (esito.cameraPiena) pezzi.push("§cLo spazio al centro (dietro il Nucleo) deve restare vuoto");
    player.onScreenDisplay.setActionBar(pezzi.join("\n"));
    player.sendMessage("§e[Compattatore]§r Usa il §fLibretto del progetto§r sul Nucleo per vedere dove vanno i blocchi.");
    return;
  }
  menu(player, dim, macchinaDel(dim, nucleo.location)).catch((e) => {
    if (!(e instanceof FormRejectError)) console.warn(`[coop compattatore] ${e}`);
  });
}
async function menu(player, dim, m) {
  const b = barili(dim, m);
  const pezzi = contaIn(b.ingresso, (o) => secondiDi(o) > 0);
  const secondiNelBarile = (() => {
    let s = 0;
    const c = b.ingresso;
    if (c) for (let i = 0; i < c.size; i++) s += secondiDi(c.getItem(i)) * (c.getItem(i)?.amount ?? 0);
    return s;
  })();
  const vuote = contaIn(b.ingresso, (o) => o.typeId === "minecraft:glass_bottle");
  const corpo = [
    `Stato: ${m.stato ?? "§7..."}§r`,
    `Combustibile: ${Math.floor(m.fuoco)} s acceso + ${pezzi} pezzi nel barile (circa ${Math.floor((m.fuoco + secondiNelBarile) / COSTO)} mob)`,
    `Esperienza: ${m.xp} punti (${Math.floor(m.xp / PUNTI_BOCCETTA)} boccette da riempire), boccette vuote nel barile: ${vuote}`,
    `Aspira: ${m.tutti ? "mostri e animali" : "solo i mostri"}`,
    "",
    "§7Barile a sinistra: combustibile e boccette vuote. Barile a destra: bottino e boccette piene. La ventola dietro aspira i mob nei 7 blocchi davanti a sé.",
  ].join("\n");
  const r = await new ActionFormData()
    .title("Compattatore")
    .body(corpo)
    .button(m.acceso ? "Spegni" : "Accendi")
    .button(m.tutti ? "Aspira solo i mostri" : "Aspira anche gli animali")
    .button("Chiudi")
    .show(player);
  if (r.canceled || !tutte().has(chiave(m.d, m.n))) return;
  if (r.selection === 0) m.acceso = !m.acceso;
  else if (r.selection === 1) m.tutti = !m.tutti;
  else return;
  salva(m);
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent("coop:compattatore", {
    onPlayerInteract({ block, player }) {
      if (!player) return;
      try {
        toccaNucleo(player, block);
      } catch (e) {
        console.warn(`[coop compattatore] ${e}`);
      }
    },
  });
});

// ---------------------------------------------------------------- libretto del progetto
const progetti = new Map(); // id giocatore -> { dim, n, f, entita }
/** Dove va la macchina toccando `blocco` sulla faccia `faccia`, guardando nella direzione `vista`. */
export function ancoraggio(blocco, faccia, vista) {
  if (blocco.typeId === NUCLEO) return { n: { ...blocco.location }, f: versoDi(blocco) };
  const passi = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], West: [-1, 0, 0], East: [1, 0, 0] };
  const [px, py, pz] = passi[faccia] ?? [0, 1, 0];
  const base = { x: blocco.location.x + px, y: blocco.location.y + py, z: blocco.location.z + pz }; // cella del bruciatore
  // la macchina guarda verso chi la costruisce
  const f = Math.abs(vista.x) > Math.abs(vista.z) ? (vista.x > 0 ? "west" : "east") : vista.z > 0 ? "north" : "south";
  return { n: { x: base.x, y: base.y + 1, z: base.z }, f };
}
function togliProgetto(id) {
  const p = progetti.get(id);
  progetti.delete(id);
  try {
    if (p?.entita?.isValid) p.entita.remove();
  } catch {}
}
function usaLibretto(player, blocco, faccia) {
  togliProgetto(player.id);
  if (!blocco || player.isSneaking) {
    player.onScreenDisplay.setActionBar("§7Anteprima del compattatore tolta.");
    return;
  }
  const { n, f } = ancoraggio(blocco, faccia, player.getViewDirection());
  progetti.set(player.id, { dim: blocco.dimension, n, f, entita: undefined });
  player.sendMessage("§e[Compattatore]§r Metti i blocchi dove vedi le figure trasparenti. Il Nucleo guarda verso di te, la ventola sta dietro. Alla fine tocca il Nucleo a mani vuote.");
  aggiornaProgetti();
}
function aggiornaProgetti() {
  for (const [id, p] of progetti) {
    const player = world.getEntity(id);
    if (!player?.isValid) {
      togliProgetto(id);
      continue;
    }
    try {
      if (macchinaDel(p.dim, p.n)) {
        togliProgetto(id);
        continue;
      }
      const { sbagliate, cameraPiena } = controlla(p.dim, p.n, p.f);
      const centro = posizione(p.n, p.f, ...CAMERA);
      if (!p.entita?.isValid) {
        p.entita = p.dim.spawnEntity(PROGETTO, { x: centro.x + 0.5, y: centro.y, z: centro.z + 0.5 });
        p.entita.setRotation({ x: 0, y: 0 });
        p.entita.setProperty("coop:verso", VERSO[p.f]);
      }
      const { a, b } = bitMancanti(sbagliate);
      if (p.entita.getProperty("coop:mancanti_a") !== a) p.entita.setProperty("coop:mancanti_a", a);
      if (p.entita.getProperty("coop:mancanti_b") !== b) p.entita.setProperty("coop:mancanti_b", b);
      avvisoParticelle(p.dim, sbagliate);
      if (cameraPiena) p.dim.spawnParticle("coop:anteprima_scavo", { x: centro.x + 0.5, y: centro.y + 0.5, z: centro.z + 0.5 });
      const inMano = player.getComponent("minecraft:inventory")?.container?.getItem(player.selectedSlotIndex)?.typeId === LIBRETTO;
      if (!inMano) continue;
      if (!sbagliate.length && !cameraPiena) player.onScreenDisplay.setActionBar("§aProgetto completo! Tocca il Nucleo a mani vuote.");
      else player.onScreenDisplay.setActionBar(`${sbagliate.length ? `Mancano: ${elencoMancanti(sbagliate)}` : ""}${cameraPiena ? "\n§cIl centro deve restare vuoto" : ""}`);
    } catch (e) {
      console.warn(`[coop compattatore] ${e}`);
    }
  }
}
const ultimoUso = new Map();
function troppoPresto(player) {
  const adesso = system.currentTick;
  if (adesso - (ultimoUso.get(player.id) ?? -100) < 6) return true;
  ultimoUso.set(player.id, adesso);
  return false;
}
world.beforeEvents.playerInteractWithBlock.subscribe((evento) => {
  const { player, block, blockFace, itemStack } = evento;
  if (itemStack?.typeId !== LIBRETTO) return;
  evento.cancel = true;
  if (!evento.isFirstEvent || troppoPresto(player)) return;
  system.run(() => usaLibretto(player, block, blockFace));
});
world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (itemStack?.typeId !== LIBRETTO || troppoPresto(source)) return;
  usaLibretto(source, undefined);
});
world.afterEvents.playerLeave.subscribe(({ playerId }) => togliProgetto(playerId));

// ---------------------------------------------------------------- prove automatiche (npm run prova-server)
/** Costruisce la macchina con i blocchi veri (per le prove e il tutorial). `salta` = indici da lasciare vuoti. */
export function costruisci(dim, n, f, salta = []) {
  CELLE.forEach(([dx, dy, dz, tipo], i) => {
    if (salta.includes(i)) return;
    const l = posizione(n, f, dx, dy, dz);
    if (tipo === "nucleo") dim.getBlock(l).setPermutation(BlockPermutation.resolve(NUCLEO, { "minecraft:cardinal_direction": f }));
    else dim.setBlockType(l, MATERIALI[tipo].blocco);
  });
  dim.setBlockType(posizione(n, f, ...CAMERA), "minecraft:air");
}
// Nella zona di prova (16x11x16): Nucleo a metà, che guarda a nord; la macchina va verso sud e la zona
// di aspirazione (7 blocchi) dopo. Pavimento di pietra sotto tutto.
function preparaProva(dim, origine) {
  const n = { x: origine.x + 7, y: origine.y + 2, z: origine.z + 1 };
  dim.runCommand(`fill ${origine.x} ${origine.y} ${origine.z} ${origine.x + 15} ${origine.y} ${origine.z + 15} stone`);
  return { n, f: "north" };
}
async function aspettaChe(aspetta, condizione, tick = 100) {
  for (let t = 0; t <= tick; t += 2) {
    if (condizione()) return true;
    await aspetta(2);
  }
  return false;
}
const oggettiIn = (c, tipo) => contaIn(c, (o) => o.typeId === tipo);

prova("compattatore_forma_e_smonta", async ({ dim, origine }) => {
  const { n, f } = preparaProva(dim, origine);
  costruisci(dim, n, f);
  const esito = forma(dim.getBlock(n));
  const m = macchinaDel(dim, n);
  try {
    if (!esito.ok || !m) throw new Error(`la macchina completa non si monta: ${elencoMancanti(esito.sbagliate)}`);
    const ferro = posizione(n, f, ...CELLE[3]);
    if (dim.getBlock(ferro)?.typeId !== PARTE) throw new Error(`il ferro doveva diventare ${PARTE}, è ${dim.getBlock(ferro)?.typeId}`);
    if (dim.getBlock(posizione(n, f, ...CELLE[USCITA]))?.typeId !== "minecraft:barrel") throw new Error("il barile d'uscita doveva restare un barile");
    if (modelli(dim, m).length !== 1) throw new Error(`atteso 1 modello della macchina, trovati ${modelli(dim, m).length}`);
    // rompo un blocco di ferro: gli altri tornano blocchi veri, il rotto cade come oggetto
    dim.setBlockType(ferro, "minecraft:air");
    smonta(m, ferro, true);
    const pistone = posizione(n, f, ...CELLE[12]);
    if (dim.getBlock(pistone)?.typeId !== "minecraft:piston") throw new Error(`il pistone doveva tornare, c'è ${dim.getBlock(pistone)?.typeId}`);
    const caduti = dim.getEntities({ type: "minecraft:item", location: { x: ferro.x + 0.5, y: ferro.y + 0.5, z: ferro.z + 0.5 }, maxDistance: 1.5 });
    if (!caduti.some((e) => e.getComponent("minecraft:item")?.itemStack.typeId === "minecraft:iron_block")) throw new Error("il blocco di ferro rotto non è caduto");
    if (macchinaDel(dim, n)) throw new Error("dopo lo smontaggio la macchina è ancora salvata");
    if (dim.getEntities({ type: MACCHINA, location: centroCamera(m), maxDistance: 1 }).length) throw new Error("il modello è rimasto dopo lo smontaggio");
    return "montata, 28 parti, smontata";
  } finally {
    if (macchinaDel(dim, n)) dimentica(macchinaDel(dim, n));
  }
});

prova("compattatore_incompleto", async ({ dim, origine }) => {
  const { n, f } = preparaProva(dim, origine);
  costruisci(dim, n, f, [3, 12]);
  dim.setBlockType(posizione(n, f, ...CELLE[3]), "minecraft:stone");
  const esito = forma(dim.getBlock(n));
  if (esito.ok || macchinaDel(dim, n)) {
    if (macchinaDel(dim, n)) dimentica(macchinaDel(dim, n));
    throw new Error("la macchina si è montata anche con un pistone mancante e della pietra al posto del ferro");
  }
  const elenco = elencoMancanti(esito.sbagliate);
  if (elenco !== "1 blocco di ferro, 1 pistone") throw new Error(`elenco dei mancanti sbagliato: "${elenco}"`);
  const { a, b } = bitMancanti(esito.sbagliate);
  if (a !== 2 ** 3 + 2 ** 12 || b !== 0) throw new Error(`bit del progetto sbagliati: a=${a} b=${b}`);
  dim.setBlockType(posizione(n, f, ...CAMERA), "minecraft:stone");
  if (!controlla(dim, n, f).cameraPiena) throw new Error("la camera piena di pietra non viene segnalata");
  return elenco;
});

prova("compattatore_aspira", async ({ dim, origine, aspetta }) => {
  const { n, f } = preparaProva(dim, origine);
  costruisci(dim, n, f);
  forma(dim.getBlock(n));
  const m = macchinaDel(dim, n);
  try {
    if (!m) throw new Error("la macchina non si è montata");
    m.tutti = true;
    const b = barili(dim, m);
    // senza combustibile: la pecora resta
    const dove = punto(n, f, 0, -0.5, 6);
    const pecora = dim.spawnEntity("minecraft:sheep", dove);
    await aspetta(30);
    if (!pecora.isValid) throw new Error("senza combustibile la pecora è stata aspirata lo stesso");
    if (m.stato !== "§cniente combustibile") throw new Error(`stato senza combustibile: "${m.stato}"`);
    // con un carbone e due boccette vuote
    b.ingresso.addItem(new ItemStack("minecraft:coal", 1));
    b.ingresso.addItem(new ItemStack("minecraft:glass_bottle", 2));
    const presa = await aspettaChe(aspetta, () => !pecora.isValid, 160);
    if (!presa) throw new Error(`la pecora non è stata aspirata (stato: ${m.stato})`);
    // quello che cade nella camera va nel barile d'uscita (un diamante: la pecora potrebbe essere un agnellino senza bottino)
    dim.spawnItem(new ItemStack("minecraft:diamond", 1), { ...centroCamera(m), y: centroCamera(m).y + 0.3 });
    const arrivato = await aspettaChe(aspetta, () => oggettiIn(b.uscita, "minecraft:diamond") === 1, 60);
    if (!arrivato) throw new Error("quello che cade nella camera non arriva nel barile d'uscita");
    if (m.fuoco !== 80 - COSTO) throw new Error(`combustibile: attesi ${80 - COSTO} secondi, sono ${m.fuoco}`);
    if (oggettiIn(b.ingresso, "minecraft:coal") !== 0) throw new Error("il carbone non è stato bruciato");
    if (m.xp !== 2) throw new Error(`esperienza: attesi 2 punti, sono ${m.xp}`);
    // esperienza in boccette: 14 punti = 2 boccette
    m.xp = 14;
    const piene = await aspettaChe(aspetta, () => oggettiIn(b.uscita, "minecraft:experience_bottle") === 2, 40);
    if (!piene) throw new Error(`boccette piene: attese 2, sono ${oggettiIn(b.uscita, "minecraft:experience_bottle")}`);
    if (oggettiIn(b.ingresso, "minecraft:glass_bottle") !== 0) throw new Error("le boccette vuote non sono state usate");
    // solo mostri: una seconda pecora non viene presa. Sul server senza giocatori gli animali possono
    // sparire da soli, quindi si controlla la regola e che i punti non cambino.
    m.tutti = false;
    const xpPrima = m.xp;
    const seconda = dim.spawnEntity("minecraft:sheep", dove);
    if (aspirabile(seconda, false) || !aspirabile(seconda, true)) throw new Error("regola sbagliata: la pecora va presa solo con \"anche gli animali\"");
    await aspetta(10);
    if (m.xp !== xpPrima) throw new Error(`con "solo mostri" la pecora è stata compattata (punti ${xpPrima} -> ${m.xp})`);
    if (seconda.isValid && distanza(seconda.location, dove) > 1.5) throw new Error("con \"solo mostri\" la pecora è stata tirata verso la ventola");
    if (seconda.isValid) seconda.remove();
    return `pecora compattata, bottino nel barile, 70 s di combustibile, 2 boccette`;
  } finally {
    if (macchinaDel(dim, n)) dimentica(macchinaDel(dim, n));
    for (const e of dim.getEntities({ location: origine, volume: { x: 15, y: 10, z: 15 } })) if (e.typeId !== "minecraft:player") e.remove();
  }
});

prova("compattatore_combustibili_e_libretto", async ({ dim, origine }) => {
  const sec = (id) => secondiDi(new ItemStack(id, 1));
  if (sec("minecraft:coal") !== 80 || sec("minecraft:oak_log") !== 15 || sec("minecraft:oak_planks") !== 15 || sec("minecraft:dirt") !== 0) {
    throw new Error(`secondi sbagliati: carbone ${sec("minecraft:coal")}, tronco ${sec("minecraft:oak_log")}, assi ${sec("minecraft:oak_planks")}, terra ${sec("minecraft:dirt")}`);
  }
  // libretto: toccando la faccia di sopra di un blocco guardando verso nord, il Nucleo guarda a sud (verso di me)
  dim.setBlockType(origine, "minecraft:stone");
  const { n, f } = ancoraggio(dim.getBlock(origine), "Up", { x: 0, y: -0.5, z: -1 });
  if (f !== "south" || !stessa(n, { x: origine.x, y: origine.y + 2, z: origine.z })) throw new Error(`ancoraggio sbagliato: ${testo(n)} ${f}`);
  // la macchina va dietro il Nucleo, cioè a nord se il Nucleo guarda a sud
  const ventola = posizione(n, f, 0, 1, 3);
  if (ventola.z !== n.z - 3 || ventola.x !== n.x) throw new Error(`la ventola doveva stare 3 blocchi a nord del Nucleo, è a ${testo(ventola)}`);
  const ingresso = posizione(n, f, -1, 0, 0);
  // chi guarda verso nord ha l'ovest a sinistra
  if (ingresso.x !== n.x - 1) throw new Error(`il barile d'ingresso doveva stare a sinistra (ovest), è a ${testo(ingresso)}`);
  return "carbone 80 s, tronchi e assi 15 s; libretto orientato";
});
