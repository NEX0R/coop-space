// Terra Bruciata, regole 4, 11, 13, 22: il bunker costruito dal codice, i giocatori che compaiono dentro,
// la riga della prima volta in una stanza, l'infermiere golem che cura. La pianta è in bunker_dati.js.
import { BlockPermutation, BlockVolume, system, world } from "@minecraft/server";
import { aPezzi, arredi, BLOCCHI, campioniArea, campioniBunker, candidatiPianura, eUnaPianura, sceltaPianura, votoPianura, CARTELLO_CREDITI, CARTELLO_ESTRATTORE, ESTRATTORE, PARTENZA, pezziStanza, protetto, PIAZZALE, PORTONE_BUNKER, POSTO_PICKUP, RAMPA, SUPERFICIE, SPIEGAZIONI, STANZE, mezziRampa, origineBunker, passaggioPickup, pezziBunker, postiStanza, stanza, stanzaIn } from "./bunker_dati.js";
import { muoviSerranda, piazzaPortone } from "./portone.js";
import { aggiornaMoto, benzina, ferisci, guidaUnTick, pickupNelGarage } from "./pickup.js";
import { conCoopSpace, prova, proveInCorso, uguale, zonaDiProva } from "./prove.js";
import { terreno } from "./luoghi.js";
import { curaInfermiere } from "./gradi.js";

const PROP = "coop:tb_bunker"; // origine del bunker nel mondo, in JSON
const GOLEM = "coop:golem_infermiere";
let costruzione = null; // promessa della costruzione in corso

export function origineSalvata() {
  const v = world.getDynamicProperty(PROP);
  return typeof v === "string" ? JSON.parse(v) : undefined;
}
export const aMondo = (o, p) => ({ x: o.x + p.x, y: o.y + p.y, z: o.z + p.z });
export const aLocale = (o, p) => ({ x: Math.floor(p.x) - o.x, y: Math.floor(p.y) - o.y, z: Math.floor(p.z) - o.z });

// Grado di una stanza (regola 14): proprietà del mondo, condivisa. Le regole dei gradi sono in gradi.js.
export const grado = (id) => world.getDynamicProperty(`coop:tb_grado_${id}`) ?? 1;

// Quale stanza del bunker contiene il giocatore (o un punto)?
export function stanzaDi(pos) {
  const o = origineSalvata();
  if (!o) return undefined;
  const l = aLocale(o, pos);
  return stanzaIn(l.x, l.y, l.z);
}

function cartello(dim, pos, verso, testo) {
  const b = dim.getBlock(pos);
  if (!b) return;
  b.setPermutation(BlockPermutation.resolve("minecraft:wall_sign", { facing_direction: verso }));
  const s = b.getComponent("minecraft:sign");
  s?.setText(testo);
  s?.setWaxed(true);
}

function* lavoroBunker(dim, o) {
  for (const r of pezziBunker())
    for (const q of aPezzi(r)) {
      const da = aMondo(o, { x: q.da[0], y: q.da[1], z: q.da[2] });
      const a = aMondo(o, { x: q.a[0], y: q.a[1], z: q.a[2] });
      dim.fillBlocks(new BlockVolume(da, a), q.blocco);
      yield;
    }
  piazzaPortone(dim, aMondo(o, PORTONE_BUNKER), PORTONE_BUNKER.asse, true);
  for (const s of STANZE) {
    if (s.futura && !sbloccate().includes(s.id)) continue; // regola 91: le stanze future non si vedono
    yield* arredaStanza(dim, o, s);
  }
  cartello(dim, aMondo(o, CARTELLO_CREDITI), CARTELLO_CREDITI.verso, CARTELLO_CREDITI.testo);
  cartello(dim, aMondo(o, CARTELLO_ESTRATTORE), CARTELLO_ESTRATTORE.verso, CARTELLO_ESTRATTORE.testo);
  for (const a of arredi()) {
    dim.getBlock(aMondo(o, a.pos))?.setPermutation(BlockPermutation.resolve(a.blocco, a.stati));
    yield;
  }
}
function* arredaStanza(dim, o, s) {
  const p = postiStanza(s);
  if (p.cartello) cartello(dim, aMondo(o, p.cartello), p.cartello.verso, s.futura ? "§lSpazio libero" : `§l${s.nome}`);
  if (p.pannello) dim.getBlock(aMondo(o, p.pannello))?.setPermutation(BlockPermutation.resolve("coop:pannello", { "minecraft:cardinal_direction": p.pannello.verso }));
  yield;
}

// Regola 91: le stanze future sbloccate (proprietà del mondo, id separati da virgole).
export const sbloccate = () => String(world.getDynamicProperty("coop:tb_sbloccate") ?? "").split(",").filter(Boolean);
// Costruisce una stanza futura (vuoto, pavimento, porta, luci, cartello). Per ora si sblocca solo con
// /scriptevent coop:tb_sblocca <id> (scelta da Claude, da confermare: come si sbloccano nel gioco).
export function sblocca(dim, o, id) {
  const s = stanza(id);
  if (!s?.futura) return false;
  const pezzi = [];
  pezziStanza(s, (x1, y1, z1, x2, y2, z2, blocco) => pezzi.push({ da: [x1, y1, z1], a: [x2, y2, z2], blocco }));
  for (const r of pezzi) for (const q of aPezzi(r)) dim.fillBlocks(new BlockVolume(aMondo(o, { x: q.da[0], y: q.da[1], z: q.da[2] }), aMondo(o, { x: q.a[0], y: q.a[1], z: q.a[2] })), q.blocco);
  [...arredaStanza(dim, o, s)];
  if (!sbloccate().includes(id)) world.setDynamicProperty("coop:tb_sbloccate", [...sbloccate(), id].join(","));
  return true;
}
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity }) => {
  if (id !== "coop:tb_sblocca" || sourceEntity?.typeId !== "minecraft:player") return;
  const o = origineSalvata();
  if (!o) return sourceEntity.sendMessage("§cNessun bunker in questo mondo.");
  const nome = message.trim();
  if (sblocca(sourceEntity.dimension, o, nome)) sourceEntity.sendMessage(`§aStanza sbloccata: ${nome}`);
  else sourceEntity.sendMessage(`§cStanze future: ${STANZE.filter((s) => s.futura).map((s) => s.id).join(", ")}`);
});

// Regola 92: nel bunker non si rompe niente (né i giocatori né le esplosioni), tranne le piante della Serra e i
// blocchi posati dai giocatori nelle stanze (bunker_dati.js, protetto).
function protettoNelMondo(block) {
  const o = origineSalvata();
  if (!o || block.dimension.id !== "minecraft:overworld") return false;
  const l = aLocale(o, block.location);
  return protetto(l.x, l.y, l.z, block.typeId, sbloccate());
}
world.beforeEvents.playerBreakBlock.subscribe((ev) => {
  if (!protettoNelMondo(ev.block)) return;
  ev.cancel = true;
  const player = ev.player;
  system.run(() => player.onScreenDisplay.setActionBar("§7Il bunker non si rompe."));
});
world.beforeEvents.explosion.subscribe((ev) => {
  const blocchi = ev.getImpactedBlocks();
  const restano = blocchi.filter((b) => !protettoNelMondo(b));
  if (restano.length !== blocchi.length) ev.setImpactedBlocks(restano);
});

// Costruisce il bunker con l'origine `o` (angolo nord-ovest del pavimento). Tiene caricata la zona finché lavora.
export function costruisciBunker(dim, o, salva = true) {
  costruzione = (async () => {
    const area = `tb_bunker_${o.x}_${o.z}`;
    try {
      await world.tickingAreaManager.createTickingArea(area, { dimension: dim, from: aMondo(o, { x: -8, y: -4, z: -8 }), to: aMondo(o, { x: 80, y: SUPERFICIE + 18, z: PIAZZALE.z2 + 6 }) });
    } catch (e) {
      console.warn(`Terra Bruciata: zona del bunker non tenuta caricata (${e?.message ?? e}), provo lo stesso`);
    }
    await new Promise((fatto, errore) => {
      system.runJob((function* () {
        try {
          yield* lavoroBunker(dim, o);
          fatto();
        } catch (e) {
          errore(e);
        }
      })());
    });
    if (salva) world.setDynamicProperty(PROP, JSON.stringify(o));
    controllaGolem(dim, o);
    // Regola 25: il pick-up nel garage, una volta sola per mondo.
    if (salva && !world.getDynamicProperty("coop:tb_pickup")) {
      pickupNelGarage(dim, o);
      world.setDynamicProperty("coop:tb_pickup", true);
    }
    try {
      world.tickingAreaManager.removeTickingArea(area);
    } catch {
      // già tolta
    }
  })();
  return costruzione.finally(() => (costruzione = null));
}

// Regola 4: chi entra per la prima volta compare nella Camera, con il punto di rinascita lì.
function accogli(player) {
  const o = origineSalvata();
  if (!o || !player.isValid) return;
  const dim = world.getDimension("overworld");
  const pos = aMondo(o, PARTENZA);
  player.teleport(pos, { dimension: dim, rotation: { x: 0, y: 0 } }); // guarda la porta della Camera (sud)
  player.setSpawnPoint({ dimension: dim, ...pos });
  player.setDynamicProperty("coop:tb_arrivato", true);
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn || player.getDynamicProperty("coop:tb_arrivato")) return;
  if (origineSalvata()) return accogli(player);
  if (world.getDynamicProperty("coop:tb_mondo") !== "nuovo" || costruzione) return costruzione?.then(() => accogli(player));
  // Insieme a Coop Space (anteprima del gruppo, prima che Terra Bruciata sia una mod separata) il bunker
  // automatico no: sul server di prova rovinerebbe le zone delle prove degli altri. C'è /scriptevent coop:tb_bunker.
  if (conCoopSpace() || proveInCorso()) return;
  // Mondo nuovo, primo giocatore: il bunker nasce nella pianura più vicina (regola 63), se no intorno a lui.
  const dim = world.getDimension("overworld"), qui = { ...player.location };
  player.onScreenDisplay.setTitle("§6Terra Bruciata", { subtitle: "Il bunker si sta preparando...", fadeInDuration: 10, stayDuration: 200, fadeOutDuration: 20 });
  player.addEffect("resistance", 1600, { amplifier: 255, showParticles: false });
  costruzione = postoInPianura(dim, qui).then((posto) => {
    const o = origineBunker(posto ?? qui);
    world.setDynamicProperty("coop:tb_pianura_voto", JSON.stringify(posto?.voto ?? null));
    return costruisciBunker(dim, o).then(() => {
      world.setDefaultSpawnLocation(aMondo(o, PARTENZA));
      for (const p of world.getPlayers()) if (!p.getDynamicProperty("coop:tb_arrivato")) accogli(p);
    });
  });
});

// Regola 63 (corretta il 11/12): il primo candidato dove tutta l'area del bunker è pianura piana e asciutta
// (bunker_dati.js, campioniBunker e votoPianura). Ogni candidato si carica con una zona tenuta caricata grande come
// il bunker (al massimo 10 s l'uno, `tempo` in tutto). Dà dove starebbe un giocatore, con l'erba all'altezza di mezzo,
// o null se nessun posto va bene (sceltaPianura).
export async function postoInPianura(dim, pos, candidati = candidatiPianura(pos.x, pos.z), tempo = 60000) {
  const fine = Date.now() + tempo, area = "tb_cerca_pianura", valutati = [];
  for (const c of candidati) {
    if (Date.now() > fine) break;
    try {
      const punti = campioniBunker({ x: c.x, y: 0, z: c.z });
      const xs = punti.map((p) => p.x), zs = punti.map((p) => p.z);
      let pronta = false;
      const zona = { dimension: dim, from: { x: Math.min(...xs), y: 0, z: Math.min(...zs) }, to: { x: Math.max(...xs), y: 0, z: Math.max(...zs) } };
      world.tickingAreaManager.createTickingArea(area, zona).then(() => (pronta = true), () => {});
      for (let t = 0; t < 200 && !pronta; t += 5) await new Promise((r) => system.runTimeout(r, 5));
      if (!pronta) continue;
      const voto = votoPianura(punti.map((p) => valutaPunto(dim, p)));
      valutati.push({ c, voto });
      if (voto.buono) break;
    } catch (e) {
      console.warn(`Terra Bruciata: pianura in ${c.x} ${c.z} non controllata (${e?.message ?? e})`);
    } finally {
      try {
        world.tickingAreaManager.removeTickingArea(area);
      } catch {
        // non c'era
      }
    }
  }
  const s = sceltaPianura(valutati);
  return s ? { x: s.c.x + 0.5, y: s.voto.h + 1, z: s.c.z + 0.5, voto: s.voto } : null;
}
function valutaPunto(dim, p) {
  const b = terreno(dim, p.x, p.z);
  return b ? { bioma: dim.getBiome(b.location)?.id, h: b.location.y, bagnato: b.isLiquid } : { h: undefined };
}

// Controllo nel mondo vero (11/12, solo con i trucchi): /scriptevent coop:tb_pianura_controllo scrive in chat quanti
// dei 25 punti sopra e intorno al bunker (fino a 12 blocchi fuori dal bordo, zona caricata apposta) sono pianura,
// il dislivello e il voto del posto scelto quando il bunker è nato (proprietà coop:tb_pianura_voto).
system.afterEvents.scriptEventReceive.subscribe(async ({ id, sourceEntity }) => {
  if (id !== "coop:tb_pianura_controllo" || sourceEntity?.typeId !== "minecraft:player") return;
  const o = origineSalvata();
  if (!o) return sourceEntity.sendMessage("§cNessun bunker in questo mondo.");
  const punti = campioniArea(o, 5, 12), xs = punti.map((p) => p.x), zs = punti.map((p) => p.z), area = "tb_controllo_pianura";
  let pronta = false;
  world.tickingAreaManager.createTickingArea(area, { dimension: sourceEntity.dimension, from: { x: Math.min(...xs), y: 0, z: Math.min(...zs) }, to: { x: Math.max(...xs), y: 0, z: Math.max(...zs) } }).then(() => (pronta = true), () => {});
  for (let t = 0; t < 200 && !pronta; t += 5) await new Promise((r) => system.runTimeout(r, 5));
  const v = punti.map((p) => valutaPunto(sourceEntity.dimension, p));
  try {
    world.tickingAreaManager.removeTickingArea(area);
  } catch {
    // non c'era
  }
  const voto = votoPianura(v), biomi = {}, nome = (p) => String(p.bioma ?? "?").replace("minecraft:", "");
  for (const p of v) biomi[nome(p)] = (biomi[nome(p)] ?? 0) + 1;
  const scelto = JSON.parse(String(world.getDynamicProperty("coop:tb_pianura_voto") ?? "null"));
  const testo = `PIANURA ${voto.pianure}/${v.length} DISLIVELLO ${voto.salto} ${Object.entries(biomi).map(([b, n]) => `${b}:${n}`).join(" ")} SCELTO ${scelto ? `${scelto.pianure}/9 salto ${scelto.salto}` : "?"}`;
  console.warn(`Terra Bruciata: ${testo}`);
  sourceEntity.sendMessage(`§e${testo}`);
});

// Regola 30: /scriptevent coop:tb_bunker costruisce il bunker vicino a chi lo scrive (anche in un mondo vecchio).
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
  if (id !== "coop:tb_bunker" || sourceEntity?.typeId !== "minecraft:player") return;
  const o = origineBunker(sourceEntity.location);
  sourceEntity.sendMessage("§6Costruisco il bunker qui intorno...");
  costruisciBunker(sourceEntity.dimension, o).then(() => {
    world.setDefaultSpawnLocation(aMondo(o, PARTENZA));
    accogli(sourceEntity);
    sourceEntity.sendMessage("§aBunker pronto: sei nella Camera.");
  });
});

// Regola 22: l'infermiere golem. Uno solo, nell'Infermeria; se manca (o è scappato) torna.
function controllaGolem(dim, o) {
  const inf = postiStanza(stanza("infermeria"));
  const centro = aMondo(o, inf.centro);
  try {
    if (!dim.isChunkLoaded(centro)) return;
  } catch {
    return;
  }
  const golem = dim.getEntities({ type: GOLEM, location: centro, maxDistance: 24 });
  for (const g of golem.slice(1)) g.remove();
  let g = golem[0];
  if (g && stanzaDi(g.location)?.id !== "infermeria") g.teleport({ x: centro.x, y: centro.y, z: centro.z });
  if (!g) g = dim.spawnEntity(GOLEM, centro);
  g.nameTag = `Infermiere ${"★".repeat(grado("infermeria"))}`;
}

// Ogni secondo: la riga della prima volta in una stanza (regola 13); ogni 10 secondi l'infermiere cura.
let secondi = 0;
system.runInterval(() => {
  const o = origineSalvata();
  if (!o) return;
  secondi++;
  const cura = true; // regola 77: ogni secondo
  for (const player of world.getPlayers()) {
    if (player.dimension.id !== "minecraft:overworld") continue;
    const s = stanzaDi(player.location);
    if (!s) continue;
    const viste = String(player.getDynamicProperty("coop:tb_stanze_viste") ?? "");
    if (SPIEGAZIONI[s.id] && !viste.split(",").includes(s.id)) {
      player.setDynamicProperty("coop:tb_stanze_viste", viste ? `${viste},${s.id}` : s.id);
      player.onScreenDisplay.setActionBar(`§e${SPIEGAZIONI[s.id]}`);
    }
    if (cura && s.id === "infermeria") {
      const vita = player.getComponent("minecraft:health");
      if (vita && vita.currentValue < vita.effectiveMax) vita.setCurrentValue(Math.min(vita.effectiveMax, vita.currentValue + curaInfermiere(grado("infermeria"))));
      // Dal grado 4 l'infermiere toglie anche i mali (regola 38).
      if (grado("infermeria") >= 4) for (const m of ["poison", "hunger", "weakness", "slowness"]) player.removeEffect(m);
    }
  }
  if (secondi % 5 === 0) controllaGolem(world.getDimension("overworld"), o);
}, 20);

// Prova senza giocatori: bunker in una zona sua, controlla portone, pannelli, cartelli e infermiere.
prova("bunker_costruito", async () => {
  for (const b of Object.values(BLOCCHI)) BlockPermutation.resolve(b); // nomi Bedrock giusti
  const dim = world.getDimension("overworld");
  const o = { x: 512, y: 80, z: 512 };
  await costruisciBunker(dim, o, false);
  const conta = (tipo, pos) => (dim.getBlock(aMondo(o, pos))?.typeId === tipo ? 1 : 0);
  let portone = 0;
  for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) portone += conta("coop:portone", { x: PORTONE_BUNKER.x + c, y: PORTONE_BUNKER.y + r, z: PORTONE_BUNKER.z });
  uguale(portone, 20, "parti del portone del bunker");
  // La rampa: mezze lastre dove serve; poi la sagoma del pick-up percorre davvero il passaggio, a mezzi blocchi.
  const rampa = [];
  for (let z = RAMPA.z1; z <= RAMPA.z2; z++)
    for (let x = RAMPA.x1; x <= RAMPA.x2; x++) {
      const m = mezziRampa(z), y = Math.floor(m / 2) + 1;
      if (m % 2 && !conta(BLOCCHI.rampa, { x, y, z })) rampa.push(`lastra ${x},${y},${z}`);
    }
  if (rampa.length) throw new Error(`rampa: ${rampa.slice(0, 5).join("; ")}`);
  const passa = new Set(["minecraft:air", "minecraft:vine", "minecraft:web", "coop:portone"]); // il portone si apre
  const solido = (x, y, z) => {
    const t = dim.getBlock(aMondo(o, { x, y, z }))?.typeId;
    return !t || passa.has(t) ? undefined : t.endsWith("_slab") ? "lastra" : "pieno";
  };
  const problemi = passaggioPickup(solido);
  if (problemi.length) throw new Error(`il pick-up si incastra: ${problemi.join("; ")}`);
  const conPannello = STANZE.filter((s) => !s.futura && s.pannello);
  uguale(conPannello.reduce((n, s) => n + conta("coop:pannello", s.pannello), 0), conPannello.length, "pannelli al muro");
  // Regola 91: le stanze future non ci sono (cemento al centro); regola 92 vista dalle regole pure in prove_regole.js.
  const future = STANZE.filter((s) => s.futura);
  uguale(future.reduce((n, s) => n + conta(BLOCCHI.muro, postiStanza(s).centro), 0), future.length, "stanze future non costruite");
  // Una stanza futura sbloccata compare: vuoto al centro e cartello.
  const lib = future[0];
  sblocca(dim, o, lib.id);
  world.setDynamicProperty("coop:tb_sbloccate", undefined); // la prova non lascia stanze sbloccate nel mondo
  uguale([conta("minecraft:air", postiStanza(lib).centro), conta("minecraft:wall_sign", lib.cartello)], [1, 1], `stanza ${lib.id} sbloccata`);
  const crediti = dim.getBlock(aMondo(o, CARTELLO_CREDITI))?.getComponent("minecraft:sign")?.getText() ?? "";
  if (!crediti.includes("Lepsy")) throw new Error(`cartello dei crediti: "${crediti}"`);
  uguale(dim.getBlock(aMondo(o, PARTENZA))?.typeId, "minecraft:air", "aria dove si rinasce");
  uguale(dim.getBlock(aMondo(o, ESTRATTORE))?.typeId, "coop:estrattore", "estrattore nella sua sala");
  const mancano = arredi().filter((a) => dim.getBlock(aMondo(o, a.pos))?.typeId !== a.blocco).map((a) => a.blocco);
  if (mancano.length) throw new Error(`arredi mancanti: ${[...new Set(mancano)].join(", ")}`);
  const centro = aMondo(o, postiStanza(stanza("infermeria")).centro);
  const golem = dim.getEntities({ type: GOLEM, location: centro, maxDistance: 8 });
  uguale(golem.length, 1, "infermiere nell'infermeria");
  golem.forEach((g) => g.remove());
  // Il pick-up: benzina iniziale, non si rompe del tutto, si ferma quando è rotto.
  const pk = pickupNelGarage(dim, o);
  uguale(Math.round(benzina(pk)), 60, "benzina iniziale del pick-up");
  aggiornaMoto(pk);
  ferisci(pk, 500);
  uguale([pk.isValid, pk.getComponent("minecraft:health").currentValue, pk.getDynamicProperty("coop:va")], [true, 1, false], "pick-up rotto: resta, salute 1, fermo");
  pk.remove();
  // Il pick-up esce davvero: portone aperto, joystick avanti dal garage su per la rampa fino al piazzale
  // (richiesta di Nexor del 10/12: "uscendo dal bunker si è messa a volare"). Non deve mai staccarsi dal suolo.
  await zonaDiProva("tb_prova_uscita", aMondo(o, { x: 20, y: -2, z: 28 }), aMondo(o, { x: 46, y: SUPERFICIE + 10, z: PIAZZALE.z1 + 10 }));
  await muoviSerranda(dim, aMondo(o, PORTONE_BUNKER), PORTONE_BUNKER.asse, true);
  const esce = dim.spawnEntity("coop:pickup", aMondo(o, POSTO_PICKUP));
  esce.addTag("coop:tb_prova");
  esce.setDynamicProperty("coop:benzina", 100);
  esce.setRotation({ x: 0, y: 0 });
  const tick = () => new Promise((r) => system.runTimeout(r, 1));
  const terra = o.y + SUPERFICIE + 1; // y del piazzale
  let piuAlto = -999, quando = 0, alto = "";
  try {
    for (let i = 0; i < 240 && esce.location.z < o.z + PIAZZALE.z1 + 6; i++) {
      guidaUnTick(esce, { x: 0, y: 1 });
      await tick();
      const l = esce.location;
      // Il suolo atteso: pavimento del bunker (y 1) fino alla rampa, poi mezzo blocco ogni blocco, poi il piazzale.
      const zr = Math.floor(l.z) - o.z;
      const suolo = o.y + (zr < RAMPA.z1 ? 1 : zr > RAMPA.z2 ? SUPERFICIE + 1 : 1 + mezziRampa(zr) / 2);
      if (l.y - suolo > piuAlto) {
        piuAlto = l.y - suolo;
        quando = i;
        alto = `z ${zr}, y ${(l.y - o.y).toFixed(2)}, v ${JSON.stringify(esce.getVelocity())}`;
      }
    }
    const fine = esce.location;
    uguale(piuAlto < 1.6, true, `il pick-up non vola (al massimo ${piuAlto.toFixed(2)} blocchi sopra il suolo, al tick ${quando}: ${alto})`);
    uguale([fine.z >= o.z + PIAZZALE.z1, Math.abs(fine.y - terra) < 0.6], [true, true], `arriva sul piazzale (z ${(fine.z - o.z).toFixed(1)}, y ${(fine.y - o.y).toFixed(2)})`);
  } finally {
    if (esce.isValid) esce.remove();
    world.tickingAreaManager.removeTickingArea("tb_prova_uscita");
  }
  return `portone 20, ${conPannello.length} pannelli, ${future.length} stanze future nascoste, crediti, infermiere, pick-up che esce dalla rampa (al massimo ${piuAlto.toFixed(2)} sopra il suolo)`;
});

prova("pianura_regole", () => {
  const c = candidatiPianura(100.7, -20.2);
  uguale(c.length, 41, "punti da guardare");
  uguale(c[0], { x: 100, z: -21 }, "si comincia da dove si è");
  uguale(c[1], { x: 356, z: -21 }, "primo anello a 256 blocchi");
  const d = c.map((p) => Math.max(Math.abs(p.x - 100), Math.abs(p.z + 21)));
  uguale(d.every((v, i) => i === 0 || v >= d[i - 1]), true, "dal più vicino al più lontano");
  uguale([eUnaPianura("minecraft:plains"), eUnaPianura("sunflower_plains"), eUnaPianura("minecraft:desert"), eUnaPianura(undefined)], [true, true, false, false], "biomi buoni");
  // 11/12: tutta l'area del bunker, non un punto solo.
  const p = campioniBunker({ x: 100.5, y: 70, z: 50.5 }), o = origineBunker({ x: 100.5, y: 70, z: 50.5 });
  uguale(p.length, 9, "9 punti sull'area");
  uguale([Math.min(...p.map((q) => q.x)) - o.x, Math.max(...p.map((q) => q.x)) - o.x, Math.min(...p.map((q) => q.z)) - o.z, Math.max(...p.map((q) => q.z)) - o.z], [-4, 76, -4, PIAZZALE.z2 + 2], "dal guscio al piazzale");
  const punti = (biomi, h) => biomi.map((b, i) => ({ bioma: b, h: h[i], bagnato: false }));
  const nove = (b) => Array(9).fill(b);
  const piano = votoPianura(punti(nove("minecraft:plains"), [64, 65, 66, 64, 65, 67, 63, 64, 65]));
  uguale([piano.buono, piano.salto, piano.h], [true, 4, 65], "tutta pianura e piana: buono, erba all'altezza di mezzo");
  uguale(votoPianura(punti([...nove("plains").slice(0, 8), "forest"], Array(9).fill(64))).buono, false, "un angolo nel bosco: no");
  uguale(votoPianura(punti(nove("plains"), [64, 64, 64, 64, 64, 64, 64, 64, 75])).buono, false, "una collina di 11 blocchi: no");
  const bagnato = votoPianura([...punti(nove("plains").slice(0, 8), Array(8).fill(64)), { bioma: "plains", h: 63, bagnato: true }]);
  uguale(bagnato.buono, false, "un lago: no");
  const v = (pianure, salto, b = false) => ({ voto: { pianure, salto, bagnato: b, buono: pianure === 9 && salto <= 6 && !b } });
  uguale(sceltaPianura([v(9, 9), v(9, 3), v(9, 1)]), v(9, 3), "il primo buono, dal più vicino");
  uguale(sceltaPianura([v(5, 1), v(7, 9), v(8, 3, true), v(7, 2)]), v(7, 2), "se no la più pianura asciutta, poi la più piana");
  uguale(sceltaPianura([v(5, 1), v(9, 2, true)]), undefined, "se no niente");
});

prova("pianura_nel_mondo", async () => {
  // Il bioma si legge davvero; nel mondo del server di prova (piatto) il primo punto è pianura, se no null.
  const dim = await zonaDiProva("tb_prova_pianura", { x: 467, y: 60, z: 8 }, { x: 468, y: 120, z: 9 });
  try {
    const b = terreno(dim, 467, 8);
    const bioma = dim.getBiome(b?.location ?? { x: 467, y: 100, z: 8 })?.id;
    uguale(typeof bioma, "string", `bioma letto (${bioma})`);
    const posto = await postoInPianura(dim, { x: 467, y: 100, z: 8 }, [{ x: 467, z: 8 }]);
    const voto = posto?.voto ? `${posto.voto.pianure}/9 pianura, dislivello ${posto.voto.salto}` : "nessun posto";
    if (eUnaPianura(bioma)) uguale(posto !== null && Math.floor(posto.x) === 467, true, `pianura trovata dove si è (${bioma}, ${voto})`);
    else uguale(posto, null, `fuori dalla pianura (${bioma}) non si costruisce`);
    return `${bioma}, ${voto}`;
  } finally {
    try {
      world.tickingAreaManager.removeTickingArea("tb_prova_pianura");
    } catch {
      // già tolta
    }
  }
});
