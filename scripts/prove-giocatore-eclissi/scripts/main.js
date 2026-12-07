// Prove da giocatore di Eclissi Viola: un giocatore simulato entra nella Discarica e la percorre.
// Solo nel mondo usa-e-getta di `npm run prova-server -- --mod eclissi_viola` (Gametest è beta:
// questo pack non va mai in addon/). Stesso formato di scripts/prove-giocatore: ogni prova scrive
// "COOP-GIOCATORE <nome> OK|FALLITO|SALTATO ...", alla fine "COOP-GIOCATORE FINE".
import { GameMode, InputPermissionCategory, ItemStack, system, world } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";

const DISCARICA = "coop:discarica";
const FONDO = 60;
const PARTENZA = { x: 0.5, y: FONDO + 3, z: -9.5 };
const CUMULI = ["coop:ammasso_carne", "coop:mucchio_ossa"];
const PAVIMENTO_SENTIERO = ["minecraft:packed_mud", "minecraft:nether_wart_block"];

const attesa = (tick = 10) => new Promise((fatto) => system.runTimeout(fatto, tick));
async function aspettaFinche(condizione, massimoTick = 100) {
  for (let t = 0; t <= massimoTick; t += 2) {
    try {
      if (condizione()) return true;
    } catch {
      // zona o giocatore non ancora pronti
    }
    await attesa(2);
  }
  return false;
}
const vicino = (a, b, d = 1.5) => Math.abs(a.x - b.x) < d && Math.abs(a.y - b.y) < d && Math.abs(a.z - b.z) < d;
const tipo = (dim, x, y, z) => dim.getBlock({ x, y, z })?.typeId;
const oggetti = (giocatore) => {
  const inv = giocatore.getComponent("minecraft:inventory")?.container;
  const tipi = [];
  for (let i = 0; i < (inv?.size ?? 0); i++) if (inv?.getItem(i)) tipi.push(inv.getItem(i)?.typeId);
  return tipi;
};
const testo = (p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`;

// I giocatori simulati non caricano i chunk intorno a sé (quelli veri sì): la prova tiene caricate
// con aree di tick le zone che controlla. Solo qui, nel server di prova.
async function caricaZona(nome, from, to, dimensione = DISCARICA) {
  const dim = world.getDimension(dimensione);
  const pronta = world.tickingAreaManager.createTickingArea(nome, { dimension: dim, from, to });
  let fatta = false;
  const scaduta = attesa(400).then(() => {
    if (!fatta) throw new Error(`la zona ${nome} non si è caricata in 20 secondi`);
  });
  await Promise.race([pronta, scaduta]);
  fatta = true;
}

const prove = [];
const prova = (nome, funzione) => prove.push({ nome, funzione });

prova("discarica", async () => {
  const mondo = world.getDimension("overworld");
  const giocatore = spawnSimulatedPlayer({ dimension: mondo, x: 32.5, y: 101, z: 0.5 }, "Prova Discarica", GameMode.Survival);
  try {
    // Regola 4: nel mondo nuovo si entra da soli. Se il giocatore simulato non fa scattare l'ingresso,
    // lo si fa entrare con il comando di prova (regola 15).
    await caricaZona("ev_partenza", { x: -48, y: FONDO, z: -64 }, { x: 48, y: FONDO, z: 47 });
    const daSolo = await aspettaFinche(() => giocatore.dimension.id === DISCARICA, 60);
    if (!daSolo) giocatore.runCommand("scriptevent coop:ev_prologo");
    const dim = world.getDimension(DISCARICA);
    if (!(await aspettaFinche(() => giocatore.dimension.id === DISCARICA && vicino(giocatore.location, PARTENZA) && tipo(dim, 0, FONDO + 2, -10) === "coop:ammasso_carne", 600))) {
      throw new Error(`atteso sul cumulo della partenza (${testo(PARTENZA)}) nella Discarica; è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
    }
    if (giocatore.getGameMode() !== GameMode.Adventure) throw new Error(`nella Discarica attesa la modalità avventura, è ${giocatore.getGameMode()}`);
    // L'eclissi è eterna: tempo fermo a mezzogiorno (cielo viola e sole ad anello sono grafica: si guardano nel gioco).
    if (world.gameRules.doDayLightCycle || Math.abs(world.getTimeOfDay() - 6000) > 20) throw new Error(`il tempo doveva essere fermo a 6000, è ${world.getTimeOfDay()} (ciclo del giorno: ${world.gameRules.doDayLightCycle})`);
    if (tipo(dim, 0, FONDO - 1, -16) !== "minecraft:bedrock") throw new Error("manca il segno di chunk costruito sotto la partenza");

    // Regola 9 e 15: ricominciando il prologo l'inventario si svuota.
    giocatore.getComponent("minecraft:inventory")?.container?.addItem(new ItemStack("minecraft:dirt", 5));
    giocatore.runCommand("scriptevent coop:ev_prologo");
    if (!(await aspettaFinche(() => oggetti(giocatore).length === 0, 100))) throw new Error(`ricominciando il prologo l'inventario doveva svuotarsi; contiene ${oggetti(giocatore).join(", ")}`);

    // Regola 9: la scena d'apertura. Il giocatore è fermo; il Boia della scena arriva, lo colpisce senza
    // togliere vita e se ne va; poi il giocatore è di nuovo libero.
    const permesso = (c) => giocatore.inputPermissions.isPermissionCategoryEnabled(c);
    const salute = () => giocatore.getComponent("minecraft:health")?.currentValue ?? 0;
    if (permesso(InputPermissionCategory.Movement)) throw new Error("durante la scena il giocatore doveva essere fermo (movimento bloccato)");
    const boie = () => dim.getEntities({ type: "coop:boia_scarti" });
    if (!(await aspettaFinche(() => boie().length > 0, 300))) throw new Error("nella scena il Boia non è arrivato entro 15 secondi");
    if (boie().length !== 1) throw new Error(`nella scena atteso un solo Boia, ce ne sono ${boie().length}`);
    if (!(await aspettaFinche(() => boie().length === 0, 600))) throw new Error(`il Boia della scena doveva colpire e andarsene; è a ${testo(boie()[0].location)}, il giocatore a ${testo(giocatore.location)}`);
    if (salute() < 20) throw new Error(`il colpo della scena non doveva togliere vita, il giocatore ha ${salute()}`);
    if (!(await aspettaFinche(() => permesso(InputPermissionCategory.Movement) && permesso(InputPermissionCategory.Camera), 60))) throw new Error("dopo la scena il giocatore doveva essere libero di muoversi e guardarsi intorno");

    // Regola 10: 12 cadaveri di Mutati, uno solo con le Braccia-spada.
    const cadaveri = () => dim.getEntities({ type: "coop:cadavere_braccio" });
    if (!(await aspettaFinche(() => cadaveri().length >= 12, 100))) throw new Error(`attesi 12 cadaveri di Mutati, ce ne sono ${cadaveri().length}`);
    await attesa(10);
    if (cadaveri().length !== 12) throw new Error(`attesi 12 cadaveri di Mutati, ce ne sono ${cadaveri().length}`);
    const armati = cadaveri().filter((c) => c.getProperty("coop:armato"));
    if (armati.length !== 1) throw new Error(`atteso un solo cadavere con le Braccia-spada, ce ne sono ${armati.length}`);
    const cadavere = armati[0];
    if (cadavere.getProperty("coop:braccia") !== 2) throw new Error(`il cadavere giusto doveva avere 2 Braccia-spada, ne ha ${cadavere.getProperty("coop:braccia")}`);
    const altro = cadaveri().find((c) => !c.getProperty("coop:armato"));
    if (altro?.getProperty("coop:braccia") !== 0) throw new Error("un cadavere senza Braccia-spada ne mostra qualcuna");
    const davanti = async (entita) => {
      giocatore.teleport({ x: entita.location.x, y: FONDO + 1, z: entita.location.z + 1.8 }, { dimension: dim });
      await attesa(5);
      giocatore.lookAtEntity(entita);
      await attesa(2);
    };
    // Colpendo un cadavere qualsiasi non arriva niente e il cadavere resta.
    await davanti(altro);
    const colpitoAltro = giocatore.attackEntity(altro);
    await attesa(10);
    if (!altro.isValid) throw new Error(`colpito, un cadavere senza Braccia-spada è sparito (colpo riuscito: ${colpitoAltro})`);
    if (oggetti(giocatore).includes("coop:braccio_spada")) throw new Error("colpendo un cadavere senza Braccia-spada non doveva arrivare il Braccio-spada");
    // Colpendo quello giusto arriva il Braccio-spada, il cadavere resta e perde una lama.
    await davanti(cadavere);
    const colpito = giocatore.attackEntity(cadavere);
    if (!(await aspettaFinche(() => oggetti(giocatore).includes("coop:braccio_spada"), 40))) throw new Error(`colpendo il cadavere giusto non è arrivato il Braccio-spada (colpo riuscito: ${colpito}); inventario: ${oggetti(giocatore).join(", ") || "vuoto"}`);
    await attesa(10);
    if (!cadavere.isValid) throw new Error("il cadavere giusto, colpito, è sparito");
    if (cadavere.getProperty("coop:braccia") !== 1) throw new Error(`preso il Braccio-spada, sul cadavere doveva restarne 1, ne restano ${cadavere.getProperty("coop:braccia")}`);
    // Usandolo (minecraft:interact) senza Braccio-spada in tasca lo si riprende, senza staccare la seconda lama.
    giocatore.getComponent("minecraft:inventory")?.container?.clearAll();
    const usato = giocatore.interactWithEntity(cadavere);
    if (!(await aspettaFinche(() => oggetti(giocatore).includes("coop:braccio_spada"), 40))) throw new Error(`usando il cadavere (in avventura) non è arrivato il Braccio-spada (interazione riuscita: ${usato}); inventario: ${oggetti(giocatore).join(", ") || "vuoto"}`);
    await attesa(10);
    if (cadavere.getProperty("coop:braccia") !== 1) throw new Error("lo stesso giocatore non deve staccare la seconda lama");

    // Vicolo: pavimento, aria sopra, muri ai lati.
    if (!(await aspettaFinche(() => PAVIMENTO_SENTIERO.includes(tipo(dim, 0, FONDO, 20)) && [-4, 4].every((x) => CUMULI.includes(tipo(dim, x, FONDO + 5, 20))), 400))) throw new Error(`vicolo a z 20 non costruito (pavimento: ${tipo(dim, 0, FONDO, 20)})`);
    for (let y = FONDO + 1; y <= FONDO + 6; y++) if (tipo(dim, 0, y, 20) !== "minecraft:air") throw new Error(`vicolo non libero a y ${y}: ${tipo(dim, 0, y, 20)}`);
    for (const x of [-4, 4]) if (!CUMULI.includes(tipo(dim, x, FONDO + 5, 20))) throw new Error(`manca il muro del vicolo a x ${x}: ${tipo(dim, x, FONDO + 5, 20)}`);
    if (tipo(dim, 3, FONDO + 2, 7) !== "minecraft:crying_obsidian" && tipo(dim, -3, FONDO + 2, 13) !== "minecraft:crying_obsidian") throw new Error("mancano le luci deboli nei muri del vicolo");

    // Regola 12: ondate di Mutati lungo il vicolo, mai più di 12 vivi; ogni ondata superata è un punto di ripresa.
    const mutati = () => dim.getEntities({ type: "coop:mutato" });
    await caricaZona("ev_ondate", { x: -16, y: FONDO, z: 16 }, { x: 15, y: FONDO, z: 95 });
    giocatore.teleport({ x: 0.5, y: FONDO + 1, z: 31.5 }, { dimension: dim });
    if (!(await aspettaFinche(() => mutati().length >= 3, 200))) throw new Error(`a z 31 doveva partire la prima ondata (3 Mutati), ce ne sono ${mutati().length}`);
    await attesa(20);
    if (mutati().length !== 3) throw new Error(`la prima ondata doveva avere 3 Mutati, ne ha ${mutati().length}`);
    const vitaMutato = mutati()[0].getComponent("minecraft:health")?.effectiveMax;
    if (vitaMutato !== 14) throw new Error(`il Mutato doveva avere 14 di vita, ne ha ${vitaMutato}`);
    for (const m of mutati()) m.kill();
    // (Le proprietà dinamiche della mod non si leggono da questo pack: l'ondata superata si vede dalla
    // seconda ondata che parte e dal punto di ripresa.)
    if (!(await aspettaFinche(() => mutati().length === 0, 60))) throw new Error(`i Mutati uccisi non sono spariti (${mutati().length})`);
    await attesa(30);
    // Tetto: con 10 Mutati già vivi, la seconda ondata (4) ne fa comparire solo 2; gli altri 2 dopo.
    for (let k = 0; k < 10; k++) dim.spawnEntity("coop:mutato", { x: 0.5, y: FONDO + 1, z: 22.5 });
    giocatore.teleport({ x: 0.5, y: FONDO + 1, z: 61.5 }, { dimension: dim });
    await attesa(60);
    if (mutati().length !== 12) throw new Error(`con 10 Mutati già vivi e un'ondata da 4 dovevano essercene 12 (il tetto), ce ne sono ${mutati().length}`);
    // Uccisi quelli, arrivano gli ultimi 2 della seconda ondata; uccisi anche loro, l'ondata è superata.
    for (const m of mutati()) m.kill();
    if (!(await aspettaFinche(() => mutati().filter((m) => (m.getComponent("minecraft:health")?.currentValue ?? 0) > 0).length === 2, 100))) throw new Error(`dopo il tetto dovevano comparire gli ultimi 2 Mutati dell'ondata, ce ne sono ${mutati().length}`);
    await attesa(10);
    for (const m of mutati()) m.kill();
    await attesa(40);

    // Camminando lontano la Discarica si costruisce intorno al giocatore.
    await caricaZona("ev_lontano", { x: -16, y: FONDO, z: 80 }, { x: 63, y: FONDO, z: 127 });
    giocatore.teleport({ x: 0.5, y: FONDO + 1, z: 100.5 }, { dimension: dim });
    if (!(await aspettaFinche(() => tipo(dim, 0, FONDO - 1, 96) === "minecraft:bedrock" && CUMULI.includes(tipo(dim, 40, FONDO, 100)), 600))) {
      throw new Error(`la Discarica non si è costruita intorno a z 100 (segno: ${tipo(dim, 0, FONDO - 1, 96)}, fuori: ${tipo(dim, 40, FONDO, 100)})`);
    }

    // Chi cade nel vuoto torna all'ultimo punto di ripresa (seconda ondata superata: z 60).
    giocatore.teleport({ x: 0.5, y: FONDO - 40, z: 100.5 }, { dimension: dim });
    if (!(await aspettaFinche(() => giocatore.location.y >= FONDO && Math.abs(giocatore.location.z - 60.5) < 1.5, 60))) throw new Error(`caduto nel vuoto doveva tornare al punto di ripresa (z 60.5), è a ${testo(giocatore.location)}`);
    // Regola 13: si muore davvero; si riparte dal punto di ripresa con il Braccio-spada, che non cade a terra.
    giocatore.kill();
    await attesa(20);
    giocatore.respawn();
    if (!(await aspettaFinche(() => giocatore.dimension.id === DISCARICA && giocatore.location.y >= FONDO && Math.abs(giocatore.location.z - 60.5) < 1.5, 300))) throw new Error(`morto, doveva ripartire dal punto di ripresa (z 60.5) nella Discarica; è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
    if (!(await aspettaFinche(() => oggetti(giocatore).includes("coop:braccio_spada"), 40))) throw new Error(`morto, doveva ripartire con il Braccio-spada; inventario: ${oggetti(giocatore).join(", ") || "vuoto"}`);
    const caduti = dim.getEntities({ type: "minecraft:item" }).filter((i) => i.getComponent("minecraft:item")?.itemStack.typeId === "coop:braccio_spada");
    if (caduti.length > 0) throw new Error("morendo il Braccio-spada è caduto a terra (doveva restare in tasca)");
    // Regola 16: superate tutte le ondate (qui la 3, 4, 5 e 6), in fondo al vicolo arriva il Boia boss.
    await caricaZona("ev_fine", { x: -16, y: FONDO, z: 128 }, { x: 15, y: FONDO, z: 223 });
    for (const z of [90, 120, 150, 180]) {
      giocatore.teleport({ x: 0.5, y: FONDO + 1, z: z + 1.5 }, { dimension: dim });
      if (!(await aspettaFinche(() => mutati().length > 0, 200))) throw new Error(`a z ${z} doveva partire un'ondata di Mutati`);
      await attesa(15);
      for (const m of mutati()) m.kill();
      if (!(await aspettaFinche(() => mutati().length === 0, 60))) throw new Error(`a z ${z} i Mutati uccisi non sono spariti`);
      await attesa(30);
      if (mutati().length > 0) throw new Error(`a z ${z} dopo l'ondata sono comparsi altri ${mutati().length} Mutati`);
    }
    // Nel varco con il Boia vivo il portale è spento: si resta nella Discarica.
    const VARCO = { x: 0.5, y: FONDO + 1, z: 208.5 };
    giocatore.teleport(VARCO, { dimension: dim });
    if (!(await aspettaFinche(() => boie().length === 1, 100))) throw new Error(`superate le ondate, davanti al portale doveva arrivare il Boia boss (Boia: ${boie().length})`);
    const boss = boie()[0];
    const vitaBoss = () => boss.getComponent("minecraft:health")?.currentValue ?? 0;
    if (boss.getComponent("minecraft:health")?.effectiveMax !== 60) throw new Error(`il Boia boss doveva avere 60 di vita, ne ha ${boss.getComponent("minecraft:health")?.effectiveMax}`);
    await attesa(30);
    if (giocatore.dimension.id !== DISCARICA) throw new Error("con il Boia vivo il portale doveva essere spento, invece il giocatore è passato");
    // Chi muore ritrova il Boia a vita piena.
    boss.applyDamage(20);
    if (!(await aspettaFinche(() => vitaBoss() <= 40, 20))) throw new Error(`il Boia non ha preso il colpo da 20 (vita ${vitaBoss()})`);
    giocatore.kill();
    await attesa(20);
    giocatore.respawn();
    if (!(await aspettaFinche(() => giocatore.dimension.id === DISCARICA && Math.abs(giocatore.location.z - 180.5) < 1.5, 300))) throw new Error(`morto contro il Boia, doveva ripartire dall'ultima ondata (z 180.5); è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
    if (vitaBoss() !== 60) throw new Error(`morto il giocatore, il Boia doveva tornare a vita piena (60), ha ${vitaBoss()}`);
    // Morto il Boia, il portale si accende e porta al Rifugio, in sopravvivenza.
    boss.kill();
    await attesa(10);
    await caricaZona("ev_rifugio", { x: -8, y: 64, z: -8 }, { x: 8, y: 64, z: 8 }, "coop:prigione");
    giocatore.teleport(VARCO, { dimension: dim });
    if (!(await aspettaFinche(() => giocatore.dimension.id === "coop:prigione", 100))) throw new Error(`morto il Boia, il portale doveva portare al Rifugio; il giocatore è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
    const prigione = world.getDimension("coop:prigione");
    if (!(await aspettaFinche(() => tipo(prigione, 0, 64, 0) === "minecraft:stone_bricks" && tipo(prigione, 0, 65, 2) === "minecraft:standing_sign", 100))) throw new Error(`il Rifugio non è costruito (pavimento: ${tipo(prigione, 0, 64, 0)}, cartello: ${tipo(prigione, 0, 65, 2)})`);
    for (let y = 65; y <= 69; y++) if (tipo(prigione, 0, y, 0) !== "minecraft:air") throw new Error(`nel Rifugio manca l'aria a y ${y}: ${tipo(prigione, 0, y, 0)}`);
    if (giocatore.getGameMode() !== GameMode.Survival) throw new Error(`nel Rifugio attesa la sopravvivenza, è ${giocatore.getGameMode()}`);
    return `${daSolo ? "entrato da solo (mondo nuovo)" : "entrato con /scriptevent coop:ev_prologo"}, inventario svuotato, scena del Boia (fermo, nessun danno, poi libero), 12 cadaveri e uno solo con le Braccia-spada, colpo e uso del cadavere giusto (resta, una lama in meno), tempo fermo, ondate di Mutati (3, poi tetto 12), vicolo e cumuli costruiti, ritorno dal vuoto e dopo la morte al punto di ripresa con il Braccio-spada, Boia boss da 60 dopo le 6 ondate (portale spento finché vive, a vita piena se muori), portale acceso verso il Rifugio (stanza, cartello, sopravvivenza)`;
  } finally {
    giocatore.remove();
    world.tickingAreaManager.removeAllTickingAreas();
  }
});

system.afterEvents.scriptEventReceive.subscribe(async (evento) => {
  if (evento.id !== "coop:prove_giocatore") return;
  if (world.getAllPlayers().some((p) => !p.name.startsWith("Prova "))) {
    console.warn("COOP-GIOCATORE prove_giocatore SALTATO: il mondo contiene giocatori veri");
    console.warn("COOP-GIOCATORE FINE");
    return;
  }
  for (const { nome, funzione } of prove) {
    try {
      const dettaglio = await funzione();
      console.warn(`COOP-GIOCATORE ${nome} OK${dettaglio ? ` (${dettaglio})` : ""}`);
    } catch (errore) {
      const dettaglio = (errore?.message ?? String(errore)) + (errore?.stack ? ` [${String(errore.stack).split(String.fromCharCode(10)).slice(0, 3).join(" | ")}]` : "");
      if (/not available|not supported|unsupported|gametest|beta api/i.test(dettaglio)) console.warn(`COOP-GIOCATORE ${nome} SALTATO: giocatore simulato non disponibile (${dettaglio})`);
      else console.error(`COOP-GIOCATORE ${nome} FALLITO: ${dettaglio}`);
    }
  }
  console.warn("COOP-GIOCATORE FINE");
});
