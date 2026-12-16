// "Prova con un bot" del Deathmatch, giocata davvero: npm run prova-server -- --mod deathmatch
// Il giocatore simulato sta fermo: il bot deve attraversare la mappa, trovarlo, ferirlo ed eliminarlo. Poi tocca al bot.
import { world, system, EntityDamageCause, ItemStack } from "@minecraft/server";
import { prova, attesa, aspettaFinche } from "./aiuti.js";

const BOT = "coop:dm_bot";
const punti = (nome) => {
  const ob = world.scoreboard.getObjective("dm_round"), chi = ob?.getParticipants().find((p) => p.displayName.includes(nome));
  return chi ? ob.getScore(chi) : undefined;
};
prova("deathmatch_bot", async ({ dim, creaGiocatore }) => {
  const bots = () => dim.getEntities({ type: BOT }).filter((e) => e.getComponent("minecraft:health")?.currentValue > 0);
  const giocatore = creaGiocatore({ x: 40, y: 101, z: 8 }, "Prova bot", "Adventure");
  const ferite = [];
  const ascolta = world.afterEvents.entityHurt.subscribe((e) => e.hurtEntity.id === giocatore.id && e.damageSource.damagingEntity?.typeId === BOT && ferite.push(e.damage));
  try {
    // La città può essere ancora in costruzione: si riprova finché la prova parte.
    let partita = false;
    for (let i = 0; i < 60 && !partita; i++) {
      giocatore.runCommand("scriptevent coop:dm_prova_bot");
      partita = await aspettaFinche(() => punti("Blu") !== undefined, 40);
    }
    if (!partita) throw new Error("la prova col bot non è partita");
    if (!(await aspettaFinche(() => bots().length === 1, 200))) throw new Error(`atteso 1 bot in campo, trovati ${bots().length}`);
    const bot = bots()[0], partenza = { ...bot.location }, distanza = () => Math.hypot(bot.location.x - giocatore.location.x, bot.location.z - giocatore.location.z);
    const lontano = distanza();
    let camminato = 0, piuVicino = lontano, tick = 0;
    // Il bot elimina il giocatore fermo entro 90 secondi.
    const eliminato = await aspettaFinche(() => {
      tick += 2;
      if (bot.isValid) {
        camminato = Math.max(camminato, Math.hypot(bot.location.x - partenza.x, bot.location.z - partenza.z));
        if (!ferite.length) piuVicino = distanza();
      }
      return punti("Rossi") >= 1;
    }, 1800);
    const racconto = `partito a ${lontano.toFixed(0)} blocchi, ne ha percorsi ${camminato.toFixed(0)}, prima ferita da ${piuVicino.toFixed(0)}, ferite ${ferite.map((f) => f.toFixed(1)).join(" ")}`;
    if (!eliminato) throw new Error(`il bot non ha eliminato il giocatore in 90 secondi (${racconto})`);
    if (giocatore.getComponent("minecraft:health").currentValue <= 0) giocatore.respawn();
    // Ora il giocatore elimina il bot: punto ai Blu e un bot nuovo in campo.
    await attesa(60);
    const colpito = await aspettaFinche(() => {
      const b = bots()[0];
      return b && b.applyDamage(100, { cause: EntityDamageCause.entityAttack, damagingEntity: giocatore }) && punti("Blu") >= 1;
    }, 200);
    if (!colpito || punti("Blu") !== 1) throw new Error(`eliminato il bot, atteso Blu 1, avuto ${punti("Blu")}`);
    if (!(await aspettaFinche(() => bots().length === 1, 200))) throw new Error("il bot eliminato non è rinato");
    // Fine: niente bot, niente barra, niente classifica.
    giocatore.runCommand("scriptevent coop:dm_prova_bot fine");
    if (!(await aspettaFinche(() => bots().length === 0 && punti("Blu") === undefined, 200))) throw new Error("finita la prova restano il bot o la barra dei punti");
    const partite = world.scoreboard.getObjective("dm_games")?.getScores().length ?? 0;
    if (partite) throw new Error("la prova col bot è finita nella classifica");
    if (giocatore.hasTag("coop_dm_bersaglio")) throw new Error("etichetta del bersaglio rimasta sul giocatore");
    return `${racconto}; eliminato dopo ${(tick / 20).toFixed(0)} s; bot eliminato e rinato; fine pulita, classifica intatta`;
  } finally {
    world.afterEvents.entityHurt.unsubscribe(ascolta);
    giocatore.remove();
  }
}, "deathmatch");

// Q (lascia oggetto) ricarica senza il segnale del colpo col calcio; il clic sinistro invece lo dà.
prova("deathmatch_q_ricarica", async ({ creaGiocatore }) => {
  const giocatore = creaGiocatore({ x: 40, y: 101, z: 8 }, "Prova Q", "Adventure");
  const inv = giocatore.getComponent("minecraft:inventory").container, colpi = [], braccio = [];
  const menu = () => Array.from({ length: 9 }, (_, i) => inv.getItem(i)?.typeId).find((id) => id?.startsWith("coop:dm_menu"));
  const ascolta = world.afterEvents.playerSwingStart.subscribe((e) => e.player.id === giocatore.id && braccio.push(e.swingSource));
  const guarda = system.runInterval(() => menu()?.includes("_calcio") && colpi.push(system.currentTick), 1);
  try {
    if (!(await aspettaFinche(() => menu() === "coop:dm_menu", 200))) throw new Error("il giocatore non ha il Menù Deathmatch");
    const esiti = [];
    for (const arma of ["coop:dm_assalto", "coop:dm_semiauto", "coop:dm_precisione"]) {
      giocatore.setItem(new ItemStack(arma, 1), 0, true);
      await attesa(20);
      colpi.length = braccio.length = 0;
      giocatore.attack();
      await attesa(20);
      if (!colpi.length) throw new Error(`${arma}: il clic sinistro non dà il segnale del colpo (braccio: ${braccio.join(" ") || "fermo"})`);
      const sinistro = braccio.join(" ");
      colpi.length = braccio.length = 0;
      if (!giocatore.dropSelectedItem()) throw new Error(`${arma}: non si riesce a lasciarla`);
      await attesa(20);
      if (colpi.length) throw new Error(`${arma}: Q dà il segnale del colpo (braccio: ${braccio.join(" ")})`);
      if (inv.getItem(0)?.typeId !== arma) throw new Error(`${arma}: dopo Q non è tornata in mano`);
      esiti.push(`${arma.replace("coop:dm_", "")}: sinistro ${sinistro}, Q ${braccio.join(" ") || "nessun movimento"}`);
    }
    return esiti.join("; ");
  } finally {
    world.afterEvents.playerSwingStart.unsubscribe(ascolta);
    system.clearRun(guarda);
    giocatore.remove();
  }
}, "deathmatch");
