// Terra Bruciata, regole 6, 7, 27-30: auto abbandonate, strada rotta, primo insediamento e missioni.
// I posti si costruiscono dal codice quando un giocatore è vicino, una volta sola (proprietà del mondo).
// Le regole e le forme sono in luoghi_dati.js.
import { BlockPermutation, BlockVolume, ItemStack, system, world } from "@minecraft/server";
import { ESTRATTORE, PIAZZALE, aPezzi } from "./bunker_dati.js";
import { aMondo, origineSalvata } from "./bunker.js";
import { dimenticaMappa } from "./minimappa.js";
import {
  BARACCHE, BARILI_DEPOSITO, cassaLontana, RAGGIO_INSEDIAMENTO, TANICHE_PER_GIOCATORE, TORRE, bottino, bloccoStrada, cellaAuto, daRiempire, entrataVerso,
  bottinoAuto, pezziInsediamento, postoAuto, sceltaAuto, postoInsediamento, puntiStrada, zombieInsediamento,
} from "./luoghi_dati.js";
import { progettiImparati } from "./guerra.js";
import { MONTAGGI } from "./guerra_dati.js";
import { prova, uguale, zonaDiProva } from "./prove.js";

const CENTRO = { x: 36, y: 0, z: 16 };
const VICINO = 96;
const json = (k) => {
  const v = world.getDynamicProperty(k);
  return typeof v === "string" ? JSON.parse(v) : undefined;
};
const insieme = (k) => new Set(String(world.getDynamicProperty(k) ?? "").split(";").filter(Boolean));
const segna = (k, s, v) => {
  s.add(v);
  world.setDynamicProperty(k, [...s].join(";"));
};

// Il terreno vero in una colonna: il primo blocco solido sotto alberi, foglie e piante. undefined se non caricato.
const NON_TERRENO = /(leaves|_log|air|tallgrass|short_grass|tall_grass|fern|flower|bush|vine|snow_layer|sapling|mushroom|poppy|dandelion|tulip|orchid|allium|bluet|daisy|lily|rose|peony|lilac|sunflower)/;
export function terreno(dim, x, z) {
  let b;
  try {
    if (!dim.isChunkLoaded({ x, y: 0, z })) return undefined;
    b = dim.getTopmostBlock({ x, z });
  } catch {
    return undefined;
  }
  for (let k = 0; b && k < 40 && NON_TERRENO.test(b.typeId); k++) b = b.below();
  return b;
}
export function riempiCasse(dim, cassa, roba) {
  const c = dim.getBlock(cassa)?.getComponent("minecraft:inventory")?.container;
  if (!c) return;
  for (const r of roba)
    for (let resto = r.quanti; resto > 0; ) {
      const pila = new ItemStack(`coop:${r.id}`);
      pila.amount = Math.min(resto, pila.maxAmount);
      resto -= pila.amount;
      c.addItem(pila);
    }
}

// --- Regola 6: auto abbandonate (una per cella di 60 blocchi, nell'anello 0-300).
function auto(dim, o, player) {
  const centro = aMondo(o, CENTRO), fatte = insieme("coop:tb_auto");
  const pcx = cellaAuto(player.location.x, centro.x), pcz = cellaAuto(player.location.z, centro.z);
  for (let cx = pcx - 2; cx <= pcx + 2; cx++)
    for (let cz = pcz - 2; cz <= pcz + 2; cz++) {
      const k = `${cx},${cz}`;
      if (fatte.has(k)) continue;
      const p = postoAuto(cx, cz, centro);
      if (!p) {
        segna("coop:tb_auto", fatte, k);
        continue;
      }
      if (Math.hypot(p.x - player.location.x, p.z - player.location.z) > VICINO) continue;
      const t = terreno(dim, p.x, p.z);
      if (!t) continue; // non caricato: dopo
      segna("coop:tb_auto", fatte, k);
      if (t.isLiquid) continue;
      mettiAuto(dim, { x: p.x + 0.5, y: t.location.y + 1, z: p.z + 0.5 }, sceltaAuto(cx, cz));
    }
}
// Regola 43: l'auto è un'entità ferma con il modello del pick-up, del colore scelto, con il bottino dentro.
// (Le auto di blocchi già fatte nei mondi vecchi restano: le celle fatte sono in coop:tb_auto.)
export function mettiAuto(dim, pos, scelta) {
  const e = dim.spawnEntity(scelta.tipo, pos);
  e.setProperty("coop:colore", scelta.colore);
  e.setRotation({ x: 0, y: scelta.rotazione });
  const c = e.getComponent("minecraft:inventory")?.container;
  for (const r of bottinoAuto(Math.random)) c?.addItem(new ItemStack(`coop:${r.id}`, r.quanti));
  return e;
}

// --- Regola 27: dove sta l'insediamento (scelto una volta, a caso).
export function insediamento() {
  let s = json("coop:tb_insediamento");
  const o = origineSalvata();
  if (!s && o) {
    s = postoInsediamento(aMondo(o, CENTRO), Math.random(), Math.random());
    world.setDynamicProperty("coop:tb_insediamento", JSON.stringify(s));
  }
  return s;
}
let lavori = 0; // costruzioni in corso (una alla volta)
function costruisciInsediamento(dim, centro, s, y, giocatori) {
  lavori++;
  const { pezzi, casse } = pezziInsediamento(entrataVerso(s, centro));
  const base = { x: s.x, y, z: s.z };
  const R = RAGGIO_INSEDIAMENTO + 2, area = `tb_insediamento`;
  return (async () => {
    try {
      await world.tickingAreaManager.createTickingArea(area, { dimension: dim, from: { x: s.x - R, y: y - 4, z: s.z - R }, to: { x: s.x + R, y: y + 14, z: s.z + R } });
    } catch {
      // si prova lo stesso
    }
    await new Promise((fatto) =>
      system.runJob((function* () {
        try {
          for (const r of pezzi)
            for (const q of aPezzi(r)) {
              dim.fillBlocks(new BlockVolume({ x: base.x + q.da[0], y: base.y + q.da[1], z: base.z + q.da[2] }, { x: base.x + q.a[0], y: base.y + q.a[1], z: base.z + q.a[2] }), q.blocco);
              yield;
            }
          for (const c of casse) {
            const pos = { x: base.x + c.x, y: base.y + c.y, z: base.z + c.z };
            dim.getBlock(pos)?.setPermutation(BlockPermutation.resolve("minecraft:chest"));
            yield;
          }
        } catch (e) {
          console.warn(`Terra Bruciata: insediamento (${e?.message ?? e})`);
        }
        fatto();
      })()),
    );
    world.setDynamicProperty("coop:tb_insediamento_y", y);
    riempi(dim, s, y, casse, true, giocatori);
    mettiProgetti(dim, s, y, entrataVerso(s, centro));
    try {
      world.tickingAreaManager.removeTickingArea(area);
    } catch {
      // già tolta
    }
    dimenticaMappa();
  })().finally(() => lavori--);
}
// Regola 41: i progetti, una volta per mondo: paraurti nel deposito, spuntoni nella baracca più lontana dall'entrata.
// Se l'insediamento c'era già (mondi vecchi) arrivano al primo riempimento.
function mettiProgetti(dim, s, y, entrata) {
  const messi = JSON.parse(String(world.getDynamicProperty("coop:tb_progetti_messi") ?? "{}")), imparati = progettiImparati();
  const { casse } = pezziInsediamento(entrata);
  const dove = { paraurti: casse.find((c) => c.tipo === "deposito"), spuntoni: cassaLontana(casse, entrata) };
  for (const [tipo, c] of Object.entries(dove)) {
    if (messi[tipo] || imparati[tipo] || !c) continue;
    riempiCasse(dim, { x: s.x + c.x, y: y + c.y, z: s.z + c.z }, [{ id: MONTAGGI[tipo].progetto, quanti: 1 }]);
    messi[tipo] = true;
  }
  world.setDynamicProperty("coop:tb_progetti_messi", JSON.stringify(messi));
}
// Riempie le casse (bottino), il deposito (solo la prima volta) e rimette gli zombie al loro posto.
// `quanti` (solo nelle prove): giocatori da contare, se no quelli del mondo.
function riempi(dim, s, y, casse, primaVolta, quanti) {
  const giocatori = quanti ?? Math.max(1, world.getPlayers().length);
  for (const c of casse) {
    const pos = { x: s.x + c.x, y: y + c.y, z: s.z + c.z };
    if (c.tipo === "deposito") {
      if (primaVolta) riempiCasse(dim, pos, [{ id: "tanica_benzina", quanti: TANICHE_PER_GIOCATORE * giocatori }]);
    } else riempiCasse(dim, pos, bottino("cassa", Math.random));
  }
  // Regola 39: i barili del deposito (solo dove non ci sono già).
  for (const b of BARILI_DEPOSITO) {
    const blocco = dim.getBlock({ x: s.x + b.x, y: y + b.y, z: s.z + b.z });
    if (blocco?.isAir) blocco.setPermutation(BlockPermutation.resolve("coop:barile_petrolio"));
  }
  world.setDynamicProperty("coop:tb_insediamento_giorno", world.getDay());
  const n = zombieInsediamento(Math.random());
  for (let k = 0; k < n; k++) {
    const b = BARACCHE[k % BARACCHE.length];
    try {
      dim.spawnEntity(k % 4 === 3 ? "coop:zombie_corridore" : "coop:zombie_lento", { x: s.x + b.x + 2.5 + (k % 2), y: y + 1, z: s.z + b.z + 2.5 + (k % 3) - 1 });
    } catch {
      // non caricato
    }
  }
}
function vicinoInsediamento(dim, o, player) {
  const s = insediamento();
  if (!s || lavori) return;
  if (Math.hypot(s.x - player.location.x, s.z - player.location.z) > VICINO) return;
  const y = world.getDynamicProperty("coop:tb_insediamento_y");
  if (y === undefined) {
    const t = terreno(dim, s.x, s.z);
    if (t) costruisciInsediamento(dim, aMondo(o, CENTRO), s, t.isLiquid ? t.location.y + 1 : t.location.y);
    return;
  }
  if (daRiempire(world.getDynamicProperty("coop:tb_insediamento_giorno"), world.getDay())) {
    riempi(dim, s, y, pezziInsediamento(entrataVerso(s, aMondo(o, CENTRO))).casse.filter((c) => c.tipo !== "deposito"), false);
    mettiProgetti(dim, s, y, entrataVerso(s, aMondo(o, CENTRO)));
  }
}

// --- Regola 7: la strada rotta, dal piazzale all'entrata, a pezzi di 16 blocchi.
function strada(dim, o, player) {
  const s = insediamento();
  if (!s) return;
  const da = aMondo(o, { x: (PIAZZALE.x1 + PIAZZALE.x2) / 2, y: 0, z: PIAZZALE.z2 + 1 });
  const verso = entrataVerso(s, aMondo(o, CENTRO)), R = RAGGIO_INSEDIAMENTO + 3;
  const a = { x: s.x + (verso === "est" ? R : verso === "ovest" ? -R : 0), z: s.z + (verso === "sud" ? R : verso === "nord" ? -R : 0) };
  const fatti = insieme("coop:tb_strada");
  puntiStrada(da, a).forEach((punti, k) => {
    if (fatti.has(String(k))) return;
    const m = punti[Math.floor(punti.length / 2)];
    if (Math.hypot(m.x - player.location.x, m.z - player.location.z) > 64) return;
    const fondi = [];
    for (const p of punti)
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          const t = terreno(dim, p.x + dx, p.z + dz);
          if (!t) return; // un pezzo non caricato: tutto il pezzo dopo
          fondi.push(t);
        }
    for (const t of fondi) {
      const b = bloccoStrada(Math.random());
      if (t.isLiquid) t.setPermutation(BlockPermutation.resolve("minecraft:spruce_planks")); // ponticello
      else if (b === "buca") {
        t.below()?.setPermutation(BlockPermutation.resolve("minecraft:gravel"));
        t.setPermutation(BlockPermutation.resolve("minecraft:air"));
      } else {
        t.setPermutation(BlockPermutation.resolve(b));
        const sopra = t.above();
        if (sopra && !sopra.isAir && !sopra.isLiquid) sopra.setPermutation(BlockPermutation.resolve("minecraft:air"));
      }
    }
    segna("coop:tb_strada", fatti, String(k));
    dimenticaMappa();
  });
}

// Le missioni (regole 27-29 e 46-52) sono in missioni.js.
system.runInterval(() => {
  const o = origineSalvata();
  if (!o) return;
  const dim = world.getDimension("overworld");
  for (const player of world.getPlayers()) {
    if (player.dimension.id !== dim.id) continue;
    try {
      auto(dim, o, player);
      strada(dim, o, player);
      vicinoInsediamento(dim, o, player);
    } catch (e) {
      console.warn(`Terra Bruciata: luoghi (${e?.message ?? e})`);
    }
  }
}, 40);

// Regola 30: comandi di prova (servono i trucchi). coop:tb_insediamento porta all'insediamento (coop:tb_missione è in missioni.js).
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity }) => {
  if (sourceEntity?.typeId !== "minecraft:player") return;
  if (id === "coop:tb_insediamento") {
    const s = insediamento();
    if (!s) return sourceEntity.sendMessage("§cPrima serve il bunker (/scriptevent coop:tb_bunker).");
    const y = world.getDynamicProperty("coop:tb_insediamento_y");
    sourceEntity.teleport({ x: s.x + 0.5, y: (y ?? 100) + 2, z: s.z + RAGGIO_INSEDIAMENTO + 6.5 });
    if (y === undefined) sourceEntity.addEffect("slow_falling", 400, { showParticles: false });
    sourceEntity.sendMessage(`§6Insediamento a ${s.x} ${s.z}.`);
  }
});

// Prova senza giocatori: l'insediamento si costruisce con le sue casse (deposito con le taniche).
prova("insediamento_costruito", async () => {
  // Senza toccare l'origine del bunker del mondo: con l'origine, auto e zombie nascerebbero vicino ai giocatori
  // simulati delle altre prove.
  const dim = world.getDimension("overworld");
  const s = { x: 1024, z: -2048 }, centro = { x: 1024, z: -2048 + 400 };
  // Nomi Bedrock giusti (un nome Java fa fallire il comando senza avvisi).
  const nomi = new Set([...pezziInsediamento("sud").pezzi.map((q) => q.blocco), ...[0.01, 0.3, 0.7, 0.9].map(bloccoStrada).filter((b) => b !== "buca"), "minecraft:spruce_planks", "minecraft:chest"]);
  for (const n of nomi) BlockPermutation.resolve(n);
  try {
    // 1 giocatore: sul server di prova ci possono essere i giocatori simulati delle altre prove (10/12: 18 taniche).
    await costruisciInsediamento(dim, centro, s, 80, 1);
    const { casse } = pezziInsediamento(entrataVerso(s, centro));
    uguale(entrataVerso(s, centro), "sud", "entrata verso il bunker");
    const deposito = casse.find((c) => c.tipo === "deposito");
    const c = dim.getBlock({ x: s.x + deposito.x, y: 80 + deposito.y, z: s.z + deposito.z })?.getComponent("minecraft:inventory")?.container;
    let taniche = 0;
    for (let i = 0; i < (c?.size ?? 0); i++) if (c.getItem(i)?.typeId === "coop:tanica_benzina") taniche += c.getItem(i).amount;
    uguale(taniche, TANICHE_PER_GIOCATORE, "3 taniche per giocatore (1 senza giocatori)");
    const progetto = (cassa, id) => {
      const k = dim.getBlock({ x: s.x + cassa.x, y: 80 + cassa.y, z: s.z + cassa.z })?.getComponent("minecraft:inventory")?.container;
      for (let i = 0; i < (k?.size ?? 0); i++) if (k.getItem(i)?.typeId === `coop:${id}`) return true;
      return false;
    };
    uguale([progetto(deposito, "progetto_paraurti"), progetto(cassaLontana(casse, "sud"), "progetto_spuntoni")], [true, true], "progetti: paraurti nel deposito, spuntoni nella baracca più lontana");
    uguale(dim.getBlock({ x: s.x + TORRE.x, y: 85, z: s.z + TORRE.z })?.typeId, "minecraft:spruce_log", "torre dell'acqua");
    // Regola 43: l'auto abbandonata nasce del colore scelto, con il bottino dentro (sempre del Cibo in scatola).
    await zonaDiProva("tb_prova_auto", { x: s.x - 8, y: 76, z: s.z - 8 }, { x: s.x + 8, y: 90, z: s.z + 8 });
    const auto = mettiAuto(dim, { x: s.x + 0.5, y: 82, z: s.z + 0.5 }, { tipo: "coop:auto_abbandonata", colore: 3, rotazione: 90 });
    await new Promise((r) => system.runTimeout(r, 2)); // le proprietà valgono dal tick dopo
    const roba = auto.getComponent("minecraft:inventory").container;
    let ciboAuto = 0;
    for (let i = 0; i < roba.size; i++) if (roba.getItem(i)?.typeId === "coop:cibo_scatola") ciboAuto += roba.getItem(i).amount;
    uguale([auto.getProperty("coop:colore"), ciboAuto > 0, Math.round(auto.getRotation().y)], [3, true, 90], "auto bianca, girata, con il cibo dentro");
    auto.remove();
    world.tickingAreaManager.removeTickingArea("tb_prova_auto");
    uguale(BARILI_DEPOSITO.map((b) => dim.getBlock({ x: s.x + b.x, y: 80 + b.y, z: s.z + b.z })?.typeId), ["coop:barile_petrolio", "coop:barile_petrolio"], "2 barili nel deposito");
    const z = dim.getEntities({ location: { x: s.x, y: 81, z: s.z }, maxDistance: 30 }).filter((e) => e.typeId.startsWith("coop:zombie"));
    z.forEach((e) => e.remove());
    return `${casse.length} casse, ${taniche} taniche, ${z.length} zombie (senza giocatori spariscono presto)`;
  } finally {
    for (const k of ["coop:tb_insediamento_y", "coop:tb_insediamento_giorno", "coop:tb_progetti_messi"]) world.setDynamicProperty(k, undefined);
  }
});
