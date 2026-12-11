// Terra Bruciata, regole 53-58 (richiesta di Lepsy del 10/12): il campo dei predoni e il superstite.
// Il campo si costruisce da solo quando un giocatore arriva a 100 blocchi; uccisi tutti i predoni la porta sbarrata
// della casa dei superstiti si apre (regola 67: niente più gabbia) e il superstite si può reclutare ("Vieni con noi?"); poi segue chi l'ha reclutato, a piedi o nel cassone del
// pick-up. Le regole pure sono in campo_dati.js.
import { BlockPermutation, BlockVolume, EntityComponentTypes, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { aPezzi } from "./bunker_dati.js";
import { aLocale, aMondo, origineSalvata } from "./bunker.js";
import { insediamento, postoAsciutto, riempiCasse, terrapieno } from "./luoghi.js";
import { bottino, nelBunker, LARGO_SCARPATA } from "./luoghi_dati.js";
import { dimenticaMappa, titoloATutti } from "./minimappa.js";
import { bariliSul } from "./barili.js";
import {
  CASA, FALO, PORTA_CASA, POSTI_PREDONI, POSTO_SUPERSTITE, RAGGIO_CAMPO, RAGGIO_CASSONE, VICINO_CAMPO, pezziCampo, postoCampo, predoniFiniti,
  predoniPerGiocatori, puoSalireNelCassone,
} from "./campo_dati.js";
import { prova, uguale, zonaDiProva } from "./prove.js";

const CENTRO = { x: 36, y: 0, z: 16 }; // il centro del bunker, come in luoghi.js
const PREDONE = "coop:predone", SUPERSTITE = "coop:superstite";
const ETICHETTA = "coop:tb_campo";
const json = (k) => {
  const v = world.getDynamicProperty(k);
  return typeof v === "string" ? JSON.parse(v) : undefined;
};
const numero = (k) => Number(world.getDynamicProperty(k) ?? 0);

// --- Dove sta il campo (scelto una volta, dopo l'insediamento).
export function campo() {
  let c = json("coop:tb_campo");
  const o = origineSalvata(), s = insediamento();
  if (!c && o && s) {
    c = postoCampo(aMondo(o, CENTRO), s);
    world.setDynamicProperty("coop:tb_campo", JSON.stringify(c));
  }
  return c;
}

// Lo stato del superstite ("gabbia" = chiuso nella casa: il nome resta per i mondi già avviati): { stato: "gabbia" | "libero" | "reclutato" | "cassone", id, padrone, pickup, aspetta }.
export function superstite() {
  return json("coop:tb_superstite") ?? { stato: "gabbia" };
}
const salvaSuperstite = (s) => world.setDynamicProperty("coop:tb_superstite", JSON.stringify(s));

let lavori = 0;
export function costruisciCampo(dim, c, y, giocatori) {
  lavori++;
  const { pezzi, casse } = pezziCampo();
  const R = RAGGIO_CAMPO + 1 + LARGO_SCARPATA, area = "tb_campo";
  return (async () => {
    try {
      await world.tickingAreaManager.createTickingArea(area, { dimension: dim, from: { x: c.x - R, y: y - 12, z: c.z - R }, to: { x: c.x + R, y: y + 10, z: c.z + R } });
    } catch {
      // si prova lo stesso
    }
    await new Promise((fatto) =>
      system.runJob((function* () {
        try {
          for (const r of pezzi)
            for (const q of aPezzi(r)) {
              dim.fillBlocks(new BlockVolume({ x: c.x + q.da[0], y: y + q.da[1], z: c.z + q.da[2] }, { x: c.x + q.a[0], y: y + q.a[1], z: c.z + q.a[2] }), q.stati ? BlockPermutation.resolve(q.blocco, q.stati) : q.blocco);
              yield;
            }
          for (const k of casse) {
            const pos = { x: c.x + k.x, y: y + k.y, z: c.z + k.z };
            dim.getBlock(pos)?.setPermutation(BlockPermutation.resolve("minecraft:chest"));
            riempiCasse(dim, pos, bottino("cassa", Math.random));
            yield;
          }
          yield* terrapieno(dim, c, RAGGIO_CAMPO, y, y - 4); // regola 69: niente sospeso
        } catch (e) {
          console.warn(`Terra Bruciata: campo (${e?.message ?? e})`);
        }
        fatto();
      })()),
    );
    world.setDynamicProperty("coop:tb_campo_y", y);
    // I predoni (regola 54), con l'etichetta del campo, e il superstite chiuso nella camera (regole 55 e 67).
    const tipi = predoniPerGiocatori(giocatori ?? Math.max(1, world.getPlayers().length));
    tipi.forEach((tipo, k) => {
      const p = POSTI_PREDONI[k % POSTI_PREDONI.length];
      try {
        const e = dim.spawnEntity(PREDONE, { x: c.x + p.x + 0.5, y: y + 1, z: c.z + p.z + 0.5 });
        e.addTag(ETICHETTA);
        e.triggerEvent(`coop:${tipo}`);
      } catch (err) {
        console.warn(`Terra Bruciata: predone (${err?.message ?? err})`);
      }
    });
    world.setDynamicProperty("coop:tb_predoni_totali", tipi.length);
    world.setDynamicProperty("coop:tb_predoni_morti", 0);
    const s = dim.spawnEntity(SUPERSTITE, { x: c.x + POSTO_SUPERSTITE.x, y: y + POSTO_SUPERSTITE.y, z: c.z + POSTO_SUPERSTITE.z });
    s.addTag(ETICHETTA);
    salvaSuperstite({ stato: "gabbia", id: s.id });
    try {
      world.tickingAreaManager.removeTickingArea(area);
    } catch {
      // già tolta
    }
    dimenticaMappa();
  })().finally(() => lavori--);
}

// Uccisi tutti i predoni: la porta sbarrata della casa si apre e il superstite si può reclutare.
function libera(dim) {
  const st = superstite();
  if (st.stato !== "gabbia") return;
  salvaSuperstite({ ...st, stato: "libero" });
  const c = campo(), y = world.getDynamicProperty("coop:tb_campo_y");
  if (c && y !== undefined)
    for (const p of PORTA_CASA)
      try {
        dim.getBlock({ x: c.x + p.x, y: y + p.y, z: c.z + p.z })?.setPermutation(BlockPermutation.resolve("minecraft:air"));
      } catch {
        // non caricato: il superstite si raggiunge lo stesso dall'alto
      }
  titoloATutti("§aIl superstite", "§fvuole venire con voi: toccalo");
}
world.afterEvents.entityDie.subscribe(
  ({ deadEntity }) => {
    let delCampo = false;
    try {
      delCampo = deadEntity.hasTag(ETICHETTA);
    } catch {
      return;
    }
    if (!delCampo) return;
    const morti = numero("coop:tb_predoni_morti") + 1;
    world.setDynamicProperty("coop:tb_predoni_morti", morti);
    if (predoniFiniti(morti, numero("coop:tb_predoni_totali"))) libera(world.getDimension("overworld"));
  },
  { entityTypes: [PREDONE] },
);

// Ogni 2 secondi: il campo si costruisce quando un giocatore arriva a 100 blocchi; chi arriva lo "raggiunge";
// se nel campo caricato non c'è più nessun predone (es. caduto nella lava fuori dal campo) si libera lo stesso.
system.runInterval(() => {
  const c = campo();
  if (!c || lavori) return;
  const dim = world.getDimension("overworld");
  const y = world.getDynamicProperty("coop:tb_campo_y");
  for (const p of world.getPlayers()) {
    if (p.dimension.id !== dim.id) continue;
    const d = Math.hypot(p.location.x - c.x, p.location.z - c.z);
    if (d > VICINO_CAMPO) continue;
    try {
      if (y === undefined) {
        // Regole 65 e 69: mai in acqua né su un pendio; se no si sposta sul posto buono più vicino, che resta fermo.
        const q = postoAsciutto(dim, c, RAGGIO_CAMPO, c.fermo);
        if (!q) return;
        if (q.x !== c.x || q.z !== c.z) {
          world.setDynamicProperty("coop:tb_campo", JSON.stringify({ ...c, x: q.x, z: q.z, fermo: true }));
          dimenticaMappa();
          return;
        }
        costruisciCampo(dim, c, q.y);
        return;
      }
      if (d <= RAGGIO_CAMPO + 8) world.setDynamicProperty("coop:tb_campo_raggiunto", true);
      if (d <= 40 && superstite().stato === "gabbia") {
        const vivi = dim.getEntities({ type: PREDONE, tags: [ETICHETTA], location: { x: c.x, y, z: c.z }, maxDistance: 64 });
        if (!vivi.length) {
          world.setDynamicProperty("coop:tb_predoni_morti", numero("coop:tb_predoni_totali"));
          libera(dim);
        }
      }
    } catch (e) {
      console.warn(`Terra Bruciata: campo (${e?.message ?? e})`);
    }
  }
}, 40);

// --- Toccare il superstite (o colpirlo, così va anche sul telefono senza il tasto "Interagisci").
const ultimoTocco = new Map();
function parla(player, e) {
  const ora = system.currentTick;
  if (ora - (ultimoTocco.get(player.id) ?? -99) < 10) return;
  ultimoTocco.set(player.id, ora);
  const st = superstite();
  const di = (testo) => player.sendMessage(`§7Superstite: §f${testo}`);
  if (st.stato === "gabbia") return di("Liberami dai predoni!");
  if (st.stato === "libero")
    return new ActionFormData()
      .title("Il superstite")
      .body("Mi avete salvato. Posso venire con voi?")
      .button("Sì, vieni con noi")
      .button("Non ora")
      .show(player)
      .then((r) => {
        if (r.canceled || r.selection !== 0 || superstite().stato !== "libero" || !e.isValid) return;
        recluta(player, e);
        di("Grazie! Vi seguo. Se salite sul pick-up salto nel cassone.");
        world.sendMessage(`§a${player.name} ha reclutato il superstite.`);
      });
  if (st.padrone !== player.id) {
    const p = world.getPlayers().find((g) => g.id === st.padrone);
    return di(`Seguo ${p?.name ?? "chi mi ha salvato"}.`);
  }
  new ActionFormData()
    .title("Il superstite")
    .body(st.aspetta ? "Aspetto qui." : "Ti seguo.")
    .button("Aspetta qui")
    .button("Seguimi")
    .show(player)
    .then((r) => {
      if (r.canceled || !e.isValid) return;
      const aspetta = r.selection === 0;
      e.triggerEvent(aspetta ? "coop:aspetta" : "coop:segui");
      salvaSuperstite({ ...superstite(), aspetta });
      di(aspetta ? "Va bene, resto qui." : "Arrivo!");
    });
}
// Con "Sì" il superstite diventa di chi ha accettato (tame, API stabile) e lo segue come un lupo.
function recluta(player, e) {
  try {
    e.getComponent(EntityComponentTypes.Tameable)?.tame(player);
  } catch {
    // già legato
  }
  e.triggerEvent("coop:segui");
  e.removeTag(ETICHETTA);
  salvaSuperstite({ stato: "reclutato", id: e.id, padrone: player.id, aspetta: false });
}
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  if (ev.target.typeId !== SUPERSTITE) return;
  ev.cancel = true;
  const { player, target } = ev;
  system.run(() => parla(player, target));
});
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
  if (hitEntity?.typeId === SUPERSTITE && damagingEntity?.typeId === "minecraft:player") parla(damagingEntity, hitEntity);
});

// --- Regola 57: nel cassone del pick-up. Ogni mezzo secondo.
const avvisati = new Set();
// Regola 67 (11/12): il pick-up su cui sta il giocatore, cercato tra i pick-up vicini con i loro passeggeri
// (lo stesso metodo di pickup.js; il componente "riding" del giocatore non lo dava e il superstite non saliva).
function pickupDi(player) {
  try {
    for (const e of player.dimension.getEntities({ type: "coop:pickup", location: player.location, maxDistance: 8 }))
      if ((e.getComponent(EntityComponentTypes.Rideable)?.getRiders() ?? []).some((r) => r.id === player.id)) return e;
  } catch {
    // non caricato
  }
  return undefined;
}
system.runInterval(() => {
  const st = superstite();
  if (st.stato !== "reclutato" && st.stato !== "cassone") return;
  const padrone = world.getPlayers().find((p) => p.id === st.padrone);
  try {
    if (st.stato === "reclutato") {
      const pk = padrone && pickupDi(padrone);
      if (!pk || st.aspetta) return avvisati.delete(st.padrone);
      const e = world.getEntity(st.id);
      if (!e?.isValid || Math.hypot(e.location.x - pk.location.x, e.location.z - pk.location.z) > RAGGIO_CASSONE) return;
      if (!puoSalireNelCassone(bariliSul(pk))) {
        if (!avvisati.has(st.padrone)) padrone.onScreenDisplay.setActionBar("§eNon c'è posto nel cassone: al massimo 2 barili con il superstite.");
        avvisati.add(st.padrone);
        return;
      }
      e.remove();
      pk.setProperty("coop:superstite", true);
      salvaSuperstite({ ...st, stato: "cassone", pickup: pk.id, id: undefined });
      pk.dimension.playSound("armor.equip_leather", pk.location);
      return;
    }
    // Nel cassone: quando chi l'ha reclutato scende, scende anche lui accanto al pick-up.
    const pk = world.getEntity(st.pickup);
    if (!pk?.isValid) return; // pick-up non caricato: dopo
    if (!padrone || pickupDi(padrone)?.id === pk.id) return; // padrone non in gioco: resta nel cassone
    const r = pk.getRotation().y * (Math.PI / 180);
    const pos = { x: pk.location.x + Math.cos(r) * 2.6, y: pk.location.y + 0.5, z: pk.location.z + Math.sin(r) * 2.6 };
    const e = pk.dimension.spawnEntity(SUPERSTITE, pos);
    pk.setProperty("coop:superstite", false);
    recluta(padrone, e);
  } catch (err) {
    console.warn(`Terra Bruciata: superstite (${err?.message ?? err})`);
  }
}, 10);

// Per la missione (regola 58): portato al bunker, a piedi o nel cassone di un pick-up dentro il bunker.
export function statoCampo() {
  const st = superstite(), o = origineSalvata();
  const giocatori = Math.max(1, world.getPlayers().length);
  let nelBunkerOra = false;
  if (o) {
    const e = st.stato === "cassone" ? world.getEntity(st.pickup) : st.id ? world.getEntity(st.id) : undefined;
    if (e?.isValid && (st.stato === "reclutato" || st.stato === "cassone")) nelBunkerOra = nelBunker(aLocale(o, e.location));
  }
  return {
    campoRaggiunto: world.getDynamicProperty("coop:tb_campo_raggiunto") === true,
    predoniMorti: numero("coop:tb_predoni_morti"),
    predoniTotali: numero("coop:tb_predoni_totali") || predoniPerGiocatori(giocatori).length,
    reclutato: st.stato === "reclutato" || st.stato === "cassone",
    superstiteNelBunker: nelBunkerOra,
  };
}

// Regola 30 (prove): /scriptevent coop:tb_campo porta al campo dei predoni.
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
  if (id !== "coop:tb_campo" || sourceEntity?.typeId !== "minecraft:player") return;
  const c = campo();
  if (!c) return sourceEntity.sendMessage("§cPrima servono il bunker e l'insediamento.");
  const y = world.getDynamicProperty("coop:tb_campo_y");
  sourceEntity.teleport({ x: c.x + FALO.x + 0.5, y: (y ?? 100) + 2, z: c.z + RAGGIO_CAMPO + 6.5 });
  if (y === undefined) sourceEntity.addEffect("slow_falling", 400, { showParticles: false });
  sourceEntity.sendMessage(`§6Campo dei predoni a ${c.x} ${c.z}.`);
});

// Per le prove (anche quella da giocatore): /scriptevent coop:tb_superstite_qui mette accanto a chi lo lancia il
// superstite già reclutato da lui (quello vecchio si toglie, anche dal cassone). Serve /scriptevent: solo con i trucchi.
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
  if (id !== "coop:tb_superstite_qui" || sourceEntity?.typeId !== "minecraft:player") return;
  const st = superstite();
  try {
    if (st.id) world.getEntity(st.id)?.remove();
    if (st.pickup) world.getEntity(st.pickup)?.setProperty("coop:superstite", false);
  } catch {
    // non caricato
  }
  const l = sourceEntity.location;
  recluta(sourceEntity, sourceEntity.dimension.spawnEntity(SUPERSTITE, { x: l.x + 1.5, y: l.y, z: l.z }));
});

// Prova sul server (regole 60 e 67): il campo si costruisce con la casa dei superstiti, falò, predoni con l'etichetta e superstite;
// uccisi i predoni la porta si apre e il superstite si può reclutare.
prova("campo_costruito", async () => {
  const chiavi = ["coop:tb_campo", "coop:tb_campo_y", "coop:tb_predoni_totali", "coop:tb_predoni_morti", "coop:tb_superstite", "coop:tb_campo_raggiunto"];
  const salvate = chiavi.map((k) => world.getDynamicProperty(k));
  const c = { x: 3000, z: 3000 }, y = 80;
  const dim = await zonaDiProva("tb_prova_campo", { x: c.x - 24, y: y - 4, z: c.z - 24 }, { x: c.x + 24, y: y + 10, z: c.z + 24 });
  for (const q of pezziCampo().pezzi) BlockPermutation.resolve(q.blocco, q.stati); // nomi e stati Bedrock giusti
  const vicini = () => dim.getEntities({ location: { x: c.x, y: y + 1, z: c.z }, maxDistance: 30 });
  try {
    world.setDynamicProperty("coop:tb_campo", JSON.stringify(c));
    await costruisciCampo(dim, c, y, 1);
    const blocco = (p) => dim.getBlock({ x: c.x + p.x, y: y + p.y, z: c.z + p.z })?.typeId;
    uguale([blocco({ ...PORTA_CASA[0] }), blocco({ x: FALO.x, y: 1, z: FALO.z }), blocco({ x: -2, y: 1, z: -4 }), blocco({ x: CASA.x1, y: 2, z: 0 }), blocco({ x: 0, y: 5, z: 0 })], ["minecraft:spruce_planks", "minecraft:campfire", "minecraft:bed", "minecraft:iron_bars", "minecraft:spruce_planks"], "casa con la porta sbarrata, letto, finestre, tetto; falò");
    const predoni = vicini().filter((e) => e.typeId === PREDONE && e.hasTag(ETICHETTA));
    uguale(predoni.length, 5, "5 predoni con l'etichetta (1 giocatore)");
    const sup = vicini().filter((e) => e.typeId === SUPERSTITE);
    uguale([sup.length, superstite().stato, superstite().id === sup[0]?.id], [1, "gabbia", true], "il superstite nella casa");
    for (const e of predoni) e.kill();
    for (let t = 0; t < 40 && superstite().stato === "gabbia"; t += 5) await new Promise((r) => system.runTimeout(r, 5));
    uguale([numero("coop:tb_predoni_morti"), superstite().stato, blocco({ ...PORTA_CASA[0] })], [5, "libero", "minecraft:air"], "uccisi i predoni: porta aperta, superstite da reclutare");
    return `campo con ${predoni.length} predoni, superstite libero`;
  } finally {
    for (const e of vicini()) if (e.typeId === PREDONE || e.typeId === SUPERSTITE || e.typeId === "minecraft:item" || e.typeId === "minecraft:arrow") e.remove();
    chiavi.forEach((k, i) => world.setDynamicProperty(k, salvate[i]));
    world.tickingAreaManager.removeTickingArea("tb_prova_campo");
  }
});
