// Terra Bruciata, regole 6, 7, 27-30: auto abbandonate, strada rotta, primo insediamento e missioni.
// I posti si costruiscono dal codice quando un giocatore è vicino, una volta sola (proprietà del mondo).
// Le regole e le forme sono in luoghi_dati.js.
import { BlockPermutation, BlockVolume, ItemStack, system, world } from "@minecraft/server";
import { ESTRATTORE, PIAZZALE, aPezzi } from "./bunker_dati.js";
import { aMondo, origineSalvata } from "./bunker.js";
import { dimenticaMappa } from "./minimappa.js";
import {
  FILO, RECINZIONE, BARACCHE, BARILI_DEPOSITO, cassaLontana, RAGGIO_INSEDIAMENTO, TANICHE_PER_GIOCATORE, TORRE, bottino, bloccoStrada, cellaAuto, daRiempire, entrataVerso,
  bottinoAuto, pezziInsediamento, postoAuto, sceltaAuto, postoInsediamento, puntiStrada, zombieInsediamento, pianoStrada, pilone, paletto, campioniZona, candidatiPosto, LARGO_PONTE,
  SALTO_MAX, altezzaZona, sceltaPosto, cimaTerrapieno, LARGO_SCARPATA, gradiniStrada, LARGO_GRADINI, LATO_STRADA,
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
// Regola 71 (11/12): anche bambù, canne da zucchero (`reeds`), cactus e le altre piante alte (la strada ci passava sopra).
const NON_TERRENO = /(leaves|_log|air|tallgrass|short_grass|tall_grass|dry_grass|fern|flower|bush|vine|snow_layer|sapling|mushroom|poppy|dandelion|tulip|orchid|allium|bluet|daisy|lily|rose|peony|lilac|sunflower|bamboo|reeds|sugar_cane|cactus|dripleaf|pitcher|azalea|petals|leaf_litter|carpet|web|cocoa|pumpkin|melon_block|bee_nest|hanging_roots|spore_blossom|glow_lichen)/;
export const nonTerreno = (id) => NON_TERRENO.test(id);
export function terreno(dim, x, z) {
  let b;
  try {
    if (!dim.isChunkLoaded({ x, y: 0, z })) return undefined;
    b = dim.getTopmostBlock({ x, z });
  } catch {
    return undefined;
  }
  for (let k = 0; b && k < 40 && NON_TERRENO.test(b.typeId); k++) b = b.below();
  // getTopmostBlock salta l'acqua (scoperto l'11/12: dà il fondo, e insediamento, campo e strada finivano sul fondo
  // dell'acqua, regola 65): se sopra c'è acqua si sale fino alla superficie, così chi chiama vede `isLiquid`.
  for (let k = 0; b && k < 64; k++) {
    const su = b.above();
    if (!su || !(su.isLiquid || /water/.test(su.typeId))) break;
    b = su;
  }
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
      const bagna = bagnato(dim, p.x, p.z);
      if (bagna === undefined) continue;
      segna("coop:tb_auto", fatte, k);
      if (t.isLiquid || bagna) continue; // regola 65: mai un'auto in acqua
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
  const R = RAGGIO_INSEDIAMENTO + 2 + LARGO_SCARPATA, area = `tb_insediamento`;
  return (async () => {
    try {
      await world.tickingAreaManager.createTickingArea(area, { dimension: dim, from: { x: s.x - R, y: y - 12, z: s.z - R }, to: { x: s.x + R, y: y + 14, z: s.z + R } });
    } catch {
      // si prova lo stesso
    }
    await new Promise((fatto) =>
      system.runJob((function* () {
        try {
          for (const r of pezzi)
            for (const q of aPezzi(r)) {
              dim.fillBlocks(new BlockVolume({ x: base.x + q.da[0], y: base.y + q.da[1], z: base.z + q.da[2] }, { x: base.x + q.a[0], y: base.y + q.a[1], z: base.z + q.a[2] }), q.stati ? BlockPermutation.resolve(q.blocco, q.stati) : q.blocco);
              yield;
            }
          for (const c of casse) {
            const pos = { x: base.x + c.x, y: base.y + c.y, z: base.z + c.z };
            dim.getBlock(pos)?.setPermutation(BlockPermutation.resolve("minecraft:chest"));
            yield;
          }
          yield* terrapieno(dim, s, RAGGIO_INSEDIAMENTO + 2, y, y - 4); // regola 69: niente sospeso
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
    // Regole 65 e 69: mai in acqua né su un pendio. Se si sposta, la strada si rifà verso il posto nuovo, che resta fermo.
    const q = postoAsciutto(dim, s, RAGGIO_INSEDIAMENTO, s.fermo);
    if (!q) return;
    if (q.x !== s.x || q.z !== s.z) {
      world.setDynamicProperty("coop:tb_insediamento", JSON.stringify({ ...s, x: q.x, z: q.z, fermo: true }));
      world.setDynamicProperty("coop:tb_strada", undefined);
      return;
    }
    costruisciInsediamento(dim, aMondo(o, CENTRO), s, q.y);
    return;
  }
  if (daRiempire(world.getDynamicProperty("coop:tb_insediamento_giorno"), world.getDay())) {
    riempi(dim, s, y, pezziInsediamento(entrataVerso(s, aMondo(o, CENTRO))).casse.filter((c) => c.tipo !== "deposito"), false);
    mettiProgetti(dim, s, y, entrataVerso(s, aMondo(o, CENTRO)));
  }
}

// --- Regola 7 e 64: la strada rotta, dal piazzale all'entrata, a pezzi di 16 blocchi. Sopra si liberano 4 blocchi
// (gli alberi toccati si tolgono interi: niente tronchi o foglie sospesi); fossi, burroni e acqua diventano un ponte
// di assi in piano con i piloni fino al fondo; paletti ai lati ogni 12 blocchi.
const ALBERO = /(_log|_wood|leaves|vine|cocoa|bee_nest|mangrove_roots|_stem|wart_block|shroomlight)$/;
function abbattiAlbero(dim, inizio) {
  const coda = [inizio], visti = new Set();
  const { x: x0, y: y0, z: z0 } = inizio.location;
  while (coda.length && visti.size < 300) {
    const b = coda.pop();
    const k = `${b.location.x},${b.location.y},${b.location.z}`;
    if (visti.has(k)) continue;
    visti.add(k);
    b.setPermutation(BlockPermutation.resolve("minecraft:air"));
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const l = { x: b.location.x + dx, y: b.location.y + dy, z: b.location.z + dz };
      if (Math.abs(l.x - x0) > 5 || Math.abs(l.z - z0) > 5 || l.y < y0 - 1) continue;
      let n;
      try {
        n = dim.getBlock(l);
      } catch {
        continue;
      }
      if (n && ALBERO.test(n.typeId)) coda.push(n);
    }
  }
}
// Piante alte (regola 71): si tolgono intere, fino in cima, come gli alberi.
const COLONNA = /(bamboo|reeds|sugar_cane|cactus|kelp|dripleaf|pitcher)/;
function liberaSopra(dim, base, quanti = 4) {
  for (let h = 1; h <= quanti; h++) {
    const b = base.above(h);
    if (!b || b.isAir || b.isLiquid || b.typeId.startsWith("coop:")) continue;
    if (ALBERO.test(b.typeId)) abbattiAlbero(dim, b);
    else if (COLONNA.test(b.typeId)) for (let c = b, k = 0; c && k < 32 && COLONNA.test(c.typeId); k++, c = c.above()) metti(c, "minecraft:air");
    else b.setPermutation(BlockPermutation.resolve("minecraft:air"));
  }
}
// Il fondo di un punto: { y, acqua } (per l'acqua y è la superficie + 1); undefined se non è caricato.
function fondoStrada(dim, p) {
  const t = terreno(dim, p.x, p.z);
  if (!t) return undefined;
  const acqua = t.isLiquid || /water/.test(t.typeId);
  return { y: acqua ? t.location.y + 1 : t.location.y, acqua, t };
}
const metti = (b, id) => b?.setPermutation(BlockPermutation.resolve(id));
function strada(dim, o, player) {
  const s = insediamento();
  if (!s) return;
  const da = aMondo(o, { x: (PIAZZALE.x1 + PIAZZALE.x2) / 2, y: 0, z: PIAZZALE.z2 + 1 });
  const verso = entrataVerso(s, aMondo(o, CENTRO)), R = RAGGIO_INSEDIAMENTO + 3;
  const a = { x: s.x + (verso === "est" ? R : verso === "ovest" ? -R : 0), z: s.z + (verso === "sud" ? R : verso === "nord" ? -R : 0) };
  const fatti = insieme("coop:tb_strada");
  const pezzi = puntiStrada(da, a), tutti = pezzi.flat();
  const l = Math.hypot(a.x - da.x, a.z - da.z) || 1;
  const n = { x: -(a.z - da.z) / l, z: (a.x - da.x) / l }; // di lato
  const lato = (p, m) => ({ x: Math.round(p.x + n.x * m), z: Math.round(p.z + n.z * m) });
  // Le colonne di un punto: larga 2·LATO_STRADA + 1 (regola 72), a mezzi passi per non lasciare buchi in diagonale.
  const colonne = (p) => {
    const v = new Map();
    for (let m = -LATO_STRADA; m <= LATO_STRADA; m += 0.5) {
      const c = lato(p, m);
      v.set(`${c.x},${c.z}`, c);
    }
    return [...v.values()];
  };
  const W = LARGO_PONTE + LARGO_GRADINI;
  let inizio = 0;
  pezzi.forEach((punti, k) => {
    const i0 = inizio;
    inizio += punti.length;
    if (fatti.has(String(k))) return;
    const m = punti[Math.floor(punti.length / 2)];
    if (Math.hypot(m.x - player.location.x, m.z - player.location.z) > 64) return;
    // Il fondo del pezzo e di W punti prima e dopo (ponti e gradini guardano lontano); tutto caricato, se no dopo.
    const w0 = Math.max(0, i0 - W), w1 = Math.min(tutti.length - 1, i0 + punti.length - 1 + W);
    const fondi = [];
    for (let i = w0; i <= w1; i++) {
      const f = fondoStrada(dim, tutti[i]);
      if (!f) return;
      fondi.push(f);
    }
    const piano = pianoStrada(fondi.map((f) => f.y));
    const mezzi = gradiniStrada(piano); // regola 70: in mezzi blocchi
    for (let j = 0; j < punti.length; j++) {
      const i = i0 + j, f = fondi[i - w0], p = punti[j];
      const y = Math.floor(mezzi[i - w0] / 2), lastra = mezzi[i - w0] % 2 === 1;
      const ponte = f.acqua || piano[i - w0] - f.y >= 2;
      for (const c of colonne(p)) {
        if (ponte) {
          const b = dim.getBlock({ x: c.x, y, z: c.z });
          if (!b) continue;
          metti(b, "minecraft:spruce_planks");
          liberaSopra(dim, b);
          if (lastra) metti(b.above(), "minecraft:spruce_slab");
          continue;
        }
        const t = terreno(dim, c.x, c.z);
        if (!t) continue;
        const ty = t.location.y;
        const b = dim.getBlock({ x: c.x, y, z: c.z });
        if (!b) continue;
        // Si scava (terreno più alto) o si riempie di terra (più basso, anche una pozza): il piano a y.
        for (let yy = ty + 1; yy < y && yy - ty <= 8; yy++) metti(dim.getBlock({ x: c.x, y: yy, z: c.z }), "minecraft:dirt");
        const scelto = bloccoStrada(Math.random());
        if (scelto === "buca" && ty === y && !lastra) {
          metti(b, "minecraft:air");
          metti(b.below(), "minecraft:gravel");
        } else metti(b, scelto === "buca" ? "minecraft:gravel" : scelto);
        liberaSopra(dim, b, Math.max(4, ty - y + 4));
        if (lastra) metti(b.above(), "minecraft:smooth_stone_slab");
      }
      // Piloni del ponte: staccionata dai due lati, dal piano fino al fondo (anche dentro l'acqua).
      if (ponte && pilone(i, y, f.y, f.acqua))
        for (const c of [lato(p, -LATO_STRADA), lato(p, LATO_STRADA)])
          for (let yy = y - 1, k2 = 0; k2 < 40; yy--, k2++) {
            const b = dim.getBlock({ x: c.x, y: yy, z: c.z });
            if (!b || !(b.isAir || b.isLiquid || ALBERO.test(b.typeId) || /grass|fern|flower|kelp|seagrass/.test(b.typeId))) break;
            metti(b, "minecraft:spruce_fence");
          }
      // Paletti appena fuori dalla strada (sul ponte fanno da parapetto).
      const pl = paletto(i);
      if (pl) {
        const c = lato(p, (LATO_STRADA + 1) * pl);
        if (ponte) metti(dim.getBlock({ x: c.x, y, z: c.z }), "minecraft:spruce_planks"), metti(dim.getBlock({ x: c.x, y: y + 1, z: c.z }), "minecraft:spruce_fence");
        else {
          const t = terreno(dim, c.x, c.z);
          if (t && !t.isLiquid && t.above()?.isAir) metti(t.above(), "minecraft:spruce_fence");
        }
      }
    }
    segna("coop:tb_strada", fatti, String(k));
    dimenticaMappa();
  });
}

// --- Regola 65: una zona (insediamento, campo) non va mai in acqua. Se il centro o il bordo sono bagnati si cerca il
// posto asciutto più vicino (candidatiPosto). Dà il posto, oppure undefined se serve aspettare che il terreno si carichi.
export function bagnato(dim, x, z) {
  let b;
  try {
    if (!dim.isChunkLoaded({ x, y: 0, z })) return undefined;
    b = dim.getTopmostBlock({ x, z });
  } catch {
    return undefined;
  }
  // getTopmostBlock salta l'acqua (scoperto con la prova dell'11/12: dà il fondo): si guarda anche il blocco sopra.
  try {
    const su = b?.above();
    if (su && (su.isLiquid || /water/.test(su.typeId))) return true;
  } catch {
    // fuori dal mondo
  }
  for (let k = 0; b && k < 40; k++) {
    if (b.isLiquid || b.isWaterlogged || /water|kelp|seagrass/.test(b.typeId)) return true;
    if (!NON_TERRENO.test(b.typeId)) return false;
    b = b.below();
  }
  return false;
}
// Regola 69: anche piano (dislivello tra i 9 punti al massimo SALTO_MAX, se no il meno ripido). Dà { x, z, y } con y
// l'altezza di mezzo dei 9 punti. Con `fermo` (posto già scelto) non cerca altrove: dà solo l'altezza.
export function quota(dim, x, z) {
  const t = terreno(dim, x, z);
  return t ? (t.isLiquid ? t.location.y + 1 : t.location.y) : undefined;
}
export function postoAsciutto(dim, c, raggio, fermo = false) {
  let tuttiCaricati = true;
  const valutati = [];
  for (const q of fermo ? [c] : candidatiPosto(c, raggio)) {
    const punti = campioniZona(q, raggio);
    const prove = punti.map((p) => bagnato(dim, p.x, p.z)), h = punti.map((p) => quota(dim, p.x, p.z));
    if (prove.includes(undefined) || h.includes(undefined)) {
      tuttiCaricati = false;
      continue;
    }
    const v = { x: q.x, z: q.z, y: altezzaZona(h), bagnato: prove.includes(true), salto: Math.max(...h) - Math.min(...h) };
    if (fermo) return v;
    valutati.push(v);
    if (!v.bagnato && v.salto <= SALTO_MAX) return v;
  }
  // Si aspetta che il terreno si carichi, ma non per sempre: i posti più lontani (fino a 3 raggi) possono restare
  // fuori dalla distanza di simulazione (visto l'11/12 con l'insediamento in un lago: non nasceva mai). Dopo
  // PAZIENZA tentativi si sceglie tra quelli caricati.
  const chiave = `${c.x},${c.z}`, n = (tentativi.get(chiave) ?? 0) + 1;
  tentativi.set(chiave, n);
  if (!tuttiCaricati && n < PAZIENZA) return undefined;
  return sceltaPosto(valutati) ?? valutati.find((v) => v.x === c.x && v.z === c.z); // tutto acqua: resta dov'era (sulla superficie)
}
const tentativi = new Map(), PAZIENZA = 15; // controlli ogni 2 s: 30 s
// Regola 69: terrapieno sotto la piattaforma (fino a `sotto`) e scarpata intorno (cimaTerrapieno). Si riempie solo il
// vuoto (aria, acqua, piante, alberi) sotto la cima di ogni colonna; in cima alla scarpata erba, o il blocco della
// strada se la strada passava di lì. Una colonna a ogni passo del lavoro.
const VUOTO = (b) => !b || b.isAir || b.isLiquid || NON_TERRENO.test(b.typeId);
export function* terrapieno(dim, c, raggio, y, sotto) {
  const R = raggio + LARGO_SCARPATA;
  for (let dx = -R; dx <= R; dx++)
    for (let dz = -R; dz <= R; dz++) {
      const cima = cimaTerrapieno(dx, dz, raggio, y, sotto);
      if (cima === undefined) continue;
      try {
        const x = c.x + dx, z = c.z + dz;
        let k = cima;
        while (k > cima - 64 && VUOTO(dim.getBlock({ x, y: k, z }))) k--;
        if (k < cima && k > cima - 64) {
          const suolo = dim.getBlock({ x, y: k, z })?.typeId;
          const sopra = cima === sotto ? "minecraft:dirt" : /gravel|grass_path|coarse_dirt/.test(suolo ?? "") ? suolo : "minecraft:grass_block";
          if (k + 1 <= cima - 1) dim.fillBlocks(new BlockVolume({ x, y: k + 1, z }, { x, y: cima - 1, z }), "minecraft:dirt");
          dim.getBlock({ x, y: cima, z })?.setPermutation(BlockPermutation.resolve(sopra));
        }
      } catch {
        // fuori dal mondo o non caricato
      }
      yield;
    }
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

// Regola 69: con i posti lontani non caricati la scelta arriva lo stesso, al più dopo PAZIENZA tentativi.
prova("posto_con_pazienza", async () => {
  const c = { x: 5003, z: 4997 };
  const dim = await zonaDiProva("tb_prova_pazienza", { x: c.x - 30, y: 60, z: c.z - 30 }, { x: c.x + 30, y: 100, z: c.z + 30 });
  try {
    const risposte = [];
    for (let i = 0; i < PAZIENZA; i++) risposte.push(postoAsciutto(dim, c, RAGGIO_INSEDIAMENTO));
    const primo = risposte.findIndex(Boolean), r = risposte[primo];
    uguale([primo === 0 || primo === PAZIENZA - 1, Number.isFinite(r?.y)], [true, true], `scelta al tentativo ${primo + 1} (${r?.x} ${r?.z}, altezza ${r?.y}, dislivello ${r?.salto})`);
    return `posto ${r.x} ${r.z} al tentativo ${primo + 1}`;
  } finally {
    world.tickingAreaManager.removeTickingArea("tb_prova_pazienza");
  }
});
// Regola 86: chi sta nel filo spinato (piedi o testa) è rallentato e perde 1 punto vita ogni mezzo secondo.
// Lo script guarda ogni 5 tick i giocatori e i mob vicini a un giocatore (entro 24 blocchi).
export function nelFilo(e, ferisci) {
  const l = e.location;
  const dentro = [0.1, 1.2].some((h) => e.dimension.getBlock({ x: Math.floor(l.x), y: Math.floor(l.y + h), z: Math.floor(l.z) })?.typeId === FILO);
  if (!dentro) return false;
  e.addEffect("slowness", 20, { amplifier: 2, showParticles: false });
  if (ferisci) e.applyDamage(1, { cause: "contact" });
  return true;
}
system.runInterval(() => {
  const ferisci = system.currentTick % 10 < 5, visti = new Set();
  for (const p of world.getPlayers()) {
    let vicini;
    try {
      vicini = p.dimension.getEntities({ location: p.location, maxDistance: 24 });
    } catch {
      continue;
    }
    for (const e of vicini) {
      if (visti.has(e.id) || !e.getComponent("minecraft:health")) continue;
      visti.add(e.id);
      try {
        nelFilo(e, ferisci);
      } catch {
        // mob appena sparito
      }
    }
  }
}, 5);

// Prova senza giocatori: l'insediamento si costruisce con le sue casse (deposito con le taniche).
// Regola 86: un superstite nel filo spinato rallenta e perde vita.
prova("filo_spinato", async () => {
  const dim = await zonaDiProva("tb_prova_filo", { x: 520, y: 96, z: 0 }, { x: 528, y: 104, z: 8 });
  const tick = (n = 1) => new Promise((r) => system.runTimeout(r, n));
  dim.runCommand("fill 520 99 0 528 103 8 air");
  dim.runCommand("fill 520 98 0 528 98 8 stone");
  dim.runCommand("fill 523 99 3 525 99 5 coop:filo_spinato");
  const e = dim.spawnEntity("coop:superstite", { x: 524.5, y: 99, z: 4.5 });
  e.addTag("coop:tb_prova");
  try {
    const vita = () => e.getComponent("minecraft:health")?.currentValue, prima = vita();
    await tick(2);
    const dentro = [nelFilo(e, true)];
    await tick(12);
    dentro.push(nelFilo(e, true));
    uguale([dentro, e.getEffect("slowness")?.amplifier, vita() <= prima - 2], [[true, true], 2, true], `nel filo: rallentato e ferito (vita ${prima} → ${vita()})`);
    e.teleport({ x: 521.5, y: 99, z: 1.5 });
    await tick(2);
    uguale(nelFilo(e, true), false, "fuori dal filo: niente");
    uguale(BlockPermutation.resolve(RECINZIONE, { "minecraft:cardinal_direction": "east" }).getState("minecraft:cardinal_direction"), "east", "la recinzione gira");
    return "rallenta e ferisce";
  } finally {
    if (e.isValid) e.remove();
    dim.runCommand("fill 520 98 0 528 103 8 air");
    world.tickingAreaManager.removeTickingArea("tb_prova_filo");
  }
});

prova("insediamento_costruito", async () => {
  // Senza toccare l'origine del bunker del mondo: con l'origine, auto e zombie nascerebbero vicino ai giocatori
  // simulati delle altre prove.
  const dim = world.getDimension("overworld");
  const s = { x: 1024, z: -2048 }, centro = { x: 1024, z: -2048 + 400 };
  // Nomi Bedrock giusti (un nome Java fa fallire il comando senza avvisi).
  const nomi = new Set([...pezziInsediamento("sud").pezzi.map((q) => q.blocco), ...[0.01, 0.3, 0.7, 0.9].map(bloccoStrada).filter((b) => b !== "buca"), "minecraft:spruce_planks", "minecraft:chest", "minecraft:smooth_stone_slab", "minecraft:spruce_slab", "minecraft:dirt"]);
  for (const n of nomi) BlockPermutation.resolve(n);
  for (const q of pezziInsediamento("sud").pezzi) if (q.stati) BlockPermutation.resolve(q.blocco, q.stati);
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
    // Regole 85-86: recinzione di ferro alta 2, filo spinato sopra e ai piedi all'esterno, apertura verso il bunker.
    const R = RAGGIO_INSEDIAMENTO, b = (x, y, z) => dim.getBlock({ x: s.x + x, y: 80 + y, z: s.z + z });
    uguale([b(0, 1, -R)?.typeId, b(0, 2, -R)?.typeId, b(0, 3, -R)?.typeId, b(0, 1, -R - 1)?.typeId, b(R, 1, 5)?.permutation.getState("minecraft:cardinal_direction"), b(0, 1, R)?.typeId, b(0, 1, R + 1)?.typeId], [RECINZIONE, RECINZIONE, FILO, FILO, "east", "minecraft:air", "minecraft:air"], "recinzione di ferro alta 2, filo sopra e fuori, apertura a sud");
    // Regola 43: l'auto abbandonata nasce del colore scelto, con il bottino dentro (sempre del Cibo in scatola).
    await zonaDiProva("tb_prova_auto", { x: s.x - 8, y: 76, z: s.z - 8 }, { x: s.x + 8, y: 90, z: s.z + 8 });
    const auto = mettiAuto(dim, { x: s.x + 0.5, y: 82, z: s.z + 0.5 }, { tipo: "coop:auto_abbandonata", colore: 3, rotazione: 90 });
    await new Promise((r) => system.runTimeout(r, 2)); // le proprietà valgono dal tick dopo
    const roba = auto.getComponent("minecraft:inventory").container;
    let ciboAuto = 0;
    for (let i = 0; i < roba.size; i++) if (roba.getItem(i)?.typeId === "coop:cibo_scatola") ciboAuto += roba.getItem(i).amount;
    uguale([auto.getProperty("coop:colore"), ciboAuto > 0, Math.round(auto.getRotation().y)], [3, true, 90], "auto bianca, girata, con il cibo dentro");
    auto.remove();
    // Regola 65: una colonna con l'acqua in cima è "bagnata", una di pietra no (auto e campo la saltano).
    const metti = (dx, dy, dz, b) => dim.getBlock({ x: s.x + dx, y: 200 + dy, z: s.z + dz })?.setPermutation(BlockPermutation.resolve(b));
    metti(6, 0, 6, "minecraft:stone");
    metti(6, 1, 6, "minecraft:water");
    metti(-6, 0, -6, "minecraft:stone");
    const bagnati = [bagnato(dim, s.x + 6, s.z + 6), bagnato(dim, s.x - 6, s.z - 6), terreno(dim, s.x + 6, s.z + 6)?.isLiquid];
    const cima = dim.getTopmostBlock({ x: s.x + 6, z: s.z + 6 })?.typeId;
    for (const [dx, dy, dz] of [[6, 1, 6], [6, 0, 6], [-6, 0, -6]]) metti(dx, dy, dz, "minecraft:air");
    uguale(bagnati, [true, false, true], `acqua in cima: bagnato e terreno liquido; pietra: asciutto (in cima: ${cima})`);
    world.tickingAreaManager.removeTickingArea("tb_prova_auto");
    uguale(BARILI_DEPOSITO.map((b) => dim.getBlock({ x: s.x + b.x, y: 80 + b.y, z: s.z + b.z })?.typeId), ["coop:barile_petrolio", "coop:barile_petrolio"], "2 barili nel deposito");
    // Regola 69: sotto il bordo della piattaforma e nella scarpata niente vuoto (il terreno qui è più basso di 80 o no:
    // in tutti e due i casi sotto la cima c'è un blocco pieno).
    const R2 = RAGGIO_INSEDIAMENTO + 2, R3 = R2 + LARGO_SCARPATA + 2;
    await zonaDiProva("tb_prova_terrapieno", { x: s.x - R3, y: 60, z: s.z - R3 }, { x: s.x + R3, y: 90, z: s.z + R3 });
    const pieno = (dx, yy, dz) => !VUOTO(dim.getBlock({ x: s.x + dx, y: yy, z: s.z + dz }));
    const suolo = quota(dim, s.x + R2 + 9, s.z - R2 - 9);
    const esito = [pieno(R2, 75, 0), pieno(-R2, 75, R2), pieno(R2 + 3, 77, 0), pieno(0, 73, -R2 - 7)];
    world.tickingAreaManager.removeTickingArea("tb_prova_terrapieno");
    uguale(esito, [true, true, true, true], `terrapieno sotto il bordo e scarpata (terreno fuori a ${suolo})`);
    const z = dim.getEntities({ location: { x: s.x, y: 81, z: s.z }, maxDistance: 30 }).filter((e) => e.typeId.startsWith("coop:zombie"));
    z.forEach((e) => e.remove());
    return `${casse.length} casse, ${taniche} taniche, ${z.length} zombie (senza giocatori spariscono presto)`;
  } finally {
    for (const k of ["coop:tb_insediamento_y", "coop:tb_insediamento_giorno", "coop:tb_progetti_messi"]) world.setDynamicProperty(k, undefined);
  }
});
