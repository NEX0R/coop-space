// Terra Bruciata, regole 79-82 (giro 4): scheletro, ragno, strega ed Enderman zombie; bottino dei mob.
// Le regole pure sono in mob_dati.js.
import { system, world } from "@minecraft/server";
import { origineSalvata } from "./bunker.js";
import { RAGGIO_ENDERMAN, loGuarda, sostituto, statoEnderman } from "./mob_dati.js";
import { prova, uguale, zonaDiProva } from "./prove.js";

// Regola 81: nel mondo di Terra Bruciata (c'è il bunker) i mob ostili di Minecraft nati dal gioco diventano zombie.
export function sostituisci(entity, causa) {
  const nuovo = sostituto(entity.typeId, causa);
  if (!nuovo) return undefined;
  const { dimension, location } = entity;
  const rotazione = entity.getRotation();
  entity.remove();
  const z = dimension.spawnEntity(nuovo, location);
  z.setRotation(rotazione);
  return z;
}
world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
  if (!entity.isValid || !entity.typeId.startsWith("minecraft:") || !origineSalvata()) return;
  try {
    sostituisci(entity, cause);
  } catch {
    // il mob è già sparito
  }
});

// Regole 80-81 e 94: il danno di ossa (3 punti vita) e fiale marce (2 punti e veleno 5 s) è nel file del proiettile
// (minecraft:projectile, on_hit.impact_damage e mob_effect), come negli esempi Mojang.

// Regola 81: l'Enderman zombie. Lo script guarda ogni 5 tick chi è vicino e se lo sta guardando; il mob ha due
// gruppi di componenti, "fermo" (immobile, non attacca) e "caccia" (corre e attacca), scelti con gli eventi.
const ENDERMAN = "coop:enderman_zombie";
function puntiEnderman(e) {
  const l = e.location;
  return [0.4, 1.5, 2.6].map((h) => ({ x: l.x, y: l.y + h, z: l.z }));
}
function guardaQuesto(player, e) {
  const occhi = player.getHeadLocation(), dir = player.getViewDirection();
  if (!loGuarda(occhi, dir, puntiEnderman(e))) return false;
  // Un muro in mezzo: non lo vede.
  const petto = puntiEnderman(e)[1], v = { x: petto.x - occhi.x, y: petto.y - occhi.y, z: petto.z - occhi.z };
  const d = Math.hypot(v.x, v.y, v.z);
  try {
    const muro = player.dimension.getBlockFromRay(occhi, { x: v.x / d, y: v.y / d, z: v.z / d }, { maxDistance: d, includeLiquidBlocks: false, includePassableBlocks: false });
    return !muro;
  } catch {
    return true;
  }
}
export function aggiornaEnderman(e, giocatori) {
  const vicini = giocatori.filter((p) => p.dimension.id === e.dimension.id && Math.hypot(p.location.x - e.location.x, p.location.y - e.location.y, p.location.z - e.location.z) <= RAGGIO_ENDERMAN);
  const stato = statoEnderman(vicini.some((p) => guardaQuesto(p, e)), vicini.length > 0);
  if (e.getDynamicProperty("coop:stato") === stato) return stato;
  e.setDynamicProperty("coop:stato", stato);
  e.triggerEvent(`coop:${stato}`);
  return stato;
}
system.runInterval(() => {
  const giocatori = world.getPlayers();
  for (const nome of ["overworld", "nether", "the_end"])
    for (const e of world.getDimension(nome).getEntities({ type: ENDERMAN })) aggiornaEnderman(e, giocatori);
}, 5);

// ---------------------------------------------------------------------------------------------------------------
// Prove sul server.

prova("mob_regole", () => {
  const occhi = { x: 0, y: 1.6, z: 0 }, nord = { x: 0, y: 0, z: -1 };
  const enderman = (x, z) => [0.4, 1.5, 2.6].map((h) => ({ x, y: h, z }));
  uguale([loGuarda(occhi, nord, enderman(0, -20)), loGuarda(occhi, nord, enderman(0, 20)), loGuarda(occhi, nord, enderman(10, -20)), loGuarda(occhi, nord, enderman(2, -5)), loGuarda(occhi, nord, enderman(0, -60))], [true, false, false, true, false], "guardato davanti sì, alle spalle no, di lato no, vicino un po' di lato sì, troppo lontano no");
  uguale([statoEnderman(true, true), statoEnderman(false, true), statoEnderman(false, false)], ["fermo", "caccia", "fermo"], "attacca solo se non lo guardi");
  uguale([sostituto("minecraft:skeleton", "Spawned"), sostituto("minecraft:creeper", "Spawned"), sostituto("minecraft:spider", "Born"), sostituto("minecraft:pig", "Spawned")], ["coop:scheletro_zombie", "coop:creeper_zombie", undefined, undefined], "sostituti solo dei mob nati dal gioco");
});

// Regola 82: il bottino, tirato 400 volte per tabella con il gestore del bottino del gioco.
const BOTTINI = ["zombie_tb", "scheletro_zombie", "ragno_zombie", "strega_zombie", "enderman_zombie", "creeper_zombie", "ragno_grotte_zombie", "annegato_zombie"];
prova("bottino_mob", () => {
  const conti = {};
  for (const nome of BOTTINI) {
    const tabella = world.getLootTableManager().getLootTable(`entities/${nome}`);
    if (!tabella) throw new Error(`manca la tabella entities/${nome}`);
    const c = { carne: 0, rottami: 0, crediti: 0, tantiCrediti: 0, ossa: 0, extra: 0 };
    for (let i = 0; i < 400; i++) {
      const cose = world.getLootTableManager().generateLootFromTable(tabella) ?? [];
      const quanti = (id) => cose.filter((s) => s.typeId === id).reduce((n, s) => n + s.amount, 0);
      if (quanti("minecraft:rotten_flesh") > 0) c.carne++;
      if (quanti("coop:rottami") > 0) c.rottami++;
      const cr = quanti("coop:crediti_aurora");
      if (cr > 0) c.crediti++;
      if (cr > 1) c.tantiCrediti++;
      if (quanti("minecraft:bone") > 0) c.ossa++;
      if (quanti("minecraft:arrow") + quanti("minecraft:bow") > 0) c.extra++;
    }
    conti[nome] = c;
    uguale(c.carne, 400, `${nome}: carne marcia sempre`);
    uguale(c.crediti > 0 && c.crediti < 80, true, `${nome}: crediti ogni tanto (${c.crediti}/400)`);
    uguale(c.tantiCrediti < 20, true, `${nome}: tanti crediti molto rari (${c.tantiCrediti}/400)`);
    uguale(c.extra, 0, `${nome}: niente frecce né archi`);
  }
  const z = conti.zombie_tb;
  uguale(z.rottami > 280 && z.rottami < 360, true, `zombie: rottami da 4 su 5 (${z.rottami}/400)`);
  uguale(conti.scheletro_zombie.ossa, 400, "scheletro zombie: ossa sempre");
  for (const nome of BOTTINI.slice(1)) uguale(conti[nome].rottami > 40, true, `${nome}: rottami possibili (${conti[nome].rottami}/400)`);
  return BOTTINI.map((n) => `${n} rottami ${conti[n].rottami} crediti ${conti[n].crediti}`).join(", ");
});

// Regole 80-81: i mob nascono, i mob di Minecraft diventano zombie, l'osso lanciato ferisce, l'Enderman zombie
// passa da "fermo" a "caccia" e torna "fermo".
prova("mob_zombie", async () => {
  const dim = await zonaDiProva("tb_prova_mob", { x: 480, y: 96, z: 0 }, { x: 500, y: 106, z: 15 });
  const tick = (n = 1) => new Promise((r) => system.runTimeout(r, n));
  dim.runCommand("fill 480 99 0 500 105 15 air");
  dim.runCommand("fill 480 98 0 500 98 15 stone");
  const fatti = [], difficolta = world.getDifficulty();
  world.setDifficulty("Easy"); // il server di prova è in Pacifica: lì i mob ostili non nascono
  try {
    for (const [vanilla, nostro] of [["minecraft:skeleton", "coop:scheletro_zombie"], ["minecraft:spider", "coop:ragno_zombie"], ["minecraft:witch", "coop:strega_zombie"], ["minecraft:enderman", "coop:enderman_zombie"], ["minecraft:husk", "coop:zombie_lento"], ["minecraft:creeper", "coop:creeper_zombie"], ["minecraft:cave_spider", "coop:ragno_grotte_zombie"], ["minecraft:drowned", "coop:annegato_zombie"]]) {
      const v = dim.spawnEntity(vanilla, { x: 482.5, y: 99, z: 2.5 });
      v.addTag("coop:tb_prova");
      const z = sostituisci(v, "Spawned");
      fatti.push(z);
      uguale([v.isValid, z?.typeId], [false, nostro], `${vanilla} diventa ${nostro}`);
    }
    uguale(sostituto("minecraft:skeleton", "Loaded"), undefined, "uno scheletro caricato da un mondo salvato resta com'è");
    // L'osso lanciato contro un bersaglio.
    // Bersaglio: un superstite (ha la salute e non scappa; gli animali sul server di prova spariscono).
    const bersaglio = dim.spawnEntity("coop:superstite", { x: 495.5, y: 99, z: 7.5 });
    bersaglio.addTag("coop:tb_prova");
    bersaglio.nameTag = "Prova";
    const vita = () => bersaglio.getComponent("minecraft:health")?.currentValue;
    const vitaPrima = vita();
    fatti.push(bersaglio);
    let colpito = false, dove = "niente";
    const ascolta = world.afterEvents.entityHurt.subscribe(({ hurtEntity }) => {
      if (hurtEntity.id === bersaglio.id) colpito = true;
    });
    const sulBlocco = world.afterEvents.projectileHitBlock.subscribe((ev) => {
      if (ev.projectile?.typeId === "coop:osso_lanciato") dove = `blocco ${JSON.stringify(ev.location)}`;
    });
    const sulMob = world.afterEvents.projectileHitEntity.subscribe((ev) => {
      if (ev.projectile?.typeId === "coop:osso_lanciato") dove = `mob ${ev.getEntityHit()?.entity?.typeId}`;
    });
    let osso;
    try {
      osso = dim.spawnEntity("coop:osso_lanciato", { x: 491.5, y: 100, z: 7.5 });
      fatti.push(osso);
      osso.getComponent("minecraft:projectile").shoot({ x: 1, y: 0.02, z: 0 });
      for (let t = 0; t < 40 && !colpito; t++) await tick();
    } finally {
      world.afterEvents.entityHurt.unsubscribe(ascolta);
      world.afterEvents.projectileHitBlock.unsubscribe(sulBlocco);
      world.afterEvents.projectileHitEntity.unsubscribe(sulMob);
    }
    uguale([colpito, vita() <= vitaPrima - 3], [true, true], `l'osso lanciato toglie 3 punti vita al bersaglio (vita ${vitaPrima} → ${vita()}, colpito: ${dove}, osso ${osso?.isValid ? JSON.stringify(osso.location) : "sparito"})`);
    // Regola 94: la fiala marcia avvelena (mob_effect nel file del proiettile, non nello script).
    await tick(12); // passa l'invulnerabilità dopo il colpo dell'osso
    const fiala = dim.spawnEntity("coop:fiala_marcia", { x: 491.5, y: 100, z: 7.5 });
    fatti.push(fiala);
    fiala.getComponent("minecraft:projectile").shoot({ x: 1, y: 0.02, z: 0 });
    for (let t = 0; t < 40 && !bersaglio.getEffect("poison"); t++) await tick();
    uguale(bersaglio.getEffect("poison") !== undefined, true, "la fiala marcia avvelena il bersaglio");
    // Enderman zombie: senza giocatori resta fermo; i gruppi si scambiano con gli eventi.
    const e = dim.spawnEntity("coop:enderman_zombie", { x: 490.5, y: 99, z: 12.5 });
    e.addTag("coop:resta"); // senza giocatori vicini i mob zombie spariscono subito, se non hanno questa etichetta
    fatti.push(e);
    for (let t = 0; t < 2; t++) {
      await tick();
      if (!e.isValid) throw new Error(`l'Enderman zombie di prova è sparito dopo ${t + 1} tick (difficoltà ${world.getDifficulty()})`);
    }
    const passo = () => e.getComponent("minecraft:movement")?.currentValue;
    uguale(aggiornaEnderman(e, []), "fermo", "nessuno vicino: fermo");
    await tick(2);
    const fermo = passo();
    e.triggerEvent("coop:caccia");
    await tick(2);
    const caccia = passo();
    e.triggerEvent("coop:fermo");
    await tick(2);
    uguale([fermo, caccia > 0.2, passo()], [0, true, 0], "fermo non si muove, a caccia corre");
    e.remove();
    // Regola 93: il creeper zombie si gonfia ed esplode come il creeper (miccia di 1,5 s) e ferisce chi è vicino.
    const creeper = dim.spawnEntity("coop:creeper_zombie", { x: 486.5, y: 99, z: 12.5 });
    creeper.addTag("coop:resta");
    fatti.push(creeper);
    const vicino = dim.spawnEntity("coop:superstite", { x: 488.5, y: 99, z: 12.5 });
    vicino.addTag("coop:tb_prova");
    fatti.push(vicino);
    const vitaVicino = () => vicino.getComponent("minecraft:health")?.currentValue;
    const primaBoom = vitaVicino();
    await tick(2);
    creeper.triggerEvent("coop:inizia_a_esplodere");
    await tick(10);
    const durante = creeper.isValid;
    for (let t = 0; t < 60 && creeper.isValid; t++) await tick();
    uguale([durante, creeper.isValid, vicino.isValid ? vitaVicino() < primaBoom : true], [true, false, true], `il creeper zombie esplode dopo la miccia e ferisce chi è vicino (vita ${primaBoom} → ${vicino.isValid ? vitaVicino() : "morto"})`);
    return "8 mob sostituiti, osso che colpisce, Enderman fermo/caccia, creeper zombie che esplode";
  } finally {
    for (const f of fatti) if (f?.isValid) f.remove();
    for (const z of dim.getEntities({ location: { x: 490, y: 100, z: 7 }, maxDistance: 20 })) if (z.typeId !== "minecraft:player") z.remove();
    dim.runCommand("fill 480 98 0 500 105 15 air");
    world.setDifficulty(difficolta);
    world.tickingAreaManager.removeTickingArea("tb_prova_mob");
  }
});
