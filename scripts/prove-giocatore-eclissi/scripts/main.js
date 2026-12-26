// Prove da giocatore di Eclissi Viola: un giocatore simulato entra nella Discarica e la percorre.
// Solo nel mondo usa-e-getta di `npm run prova-server -- --mod eclissi_viola` (Gametest è beta:
// questo pack non va mai in addon/). Stesso formato di scripts/prove-giocatore: ogni prova scrive
// "COOP-GIOCATORE <nome> OK|FALLITO|SALTATO ...", alla fine "COOP-GIOCATORE FINE".
import { BlockVolume, GameMode, InputPermissionCategory, ItemStack, system, world } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";

const DISCARICA = "coop:discarica";
const FONDO = 60;
const PARTENZA = { x: 0.5, y: FONDO + 3, z: -9.5 };
const CUMULI = ["coop:ammasso_carne", "coop:mucchio_ossa"];
const PAVIMENTO_SENTIERO = ["minecraft:packed_mud", "minecraft:nether_wart_block"];
const Y_SEGNO = FONDO - 42; // il segno "chunk costruito" della Discarica (discarica_dati.js)
// Regola 20: punti del sentiero, calcolati da discarica_dati.js (progetti/eclissi-viola/prove-logica.mjs li
// controlla): i primi due gruppi di Mutati, i punti di ripresa e dove stare.
const GRUPPO_1 = [{ x: 8.5, z: 48.5 }, { x: 7, z: 48.5 }];
const GRUPPO_2 = [{ x: -2.5, z: 83.1 }, { x: -4, z: 83.1 }, { x: -5.5, z: 83.1 }];
const LONTANO_1 = { x: 3.5, y: FONDO + 1, z: 36.5 }; // a 12,5 blocchi dal primo gruppo
const VICINO_1 = { x: 6.5, y: FONDO + 1, z: 42.5 }; // a 6 blocchi dal primo gruppo
const RIPRESA_1 = { x: 3.5, y: FONDO + 1, z: 35.5 };
const RIPRESA_3 = { x: -11.5, y: FONDO + 7, z: 109.5 }; // in cima al vicolo delle ossa
const NELLA_FOSSA = { x: 19.5, y: FONDO + 1, z: 125.5 }; // lontano da tutti i gruppi
const RIPRESA_10 = { x: 55.5, y: FONDO + 1, z: 321.5 }; // l'ultimo, nel cimitero prima dell'arena
const VICINO_PREMIO = { x: 65.5, y: FONDO + 1, z: 128.5 }; // accanto al piedistallo del bivio
const PRIMA_ARENA = { x: 29.5, y: FONDO + 1, z: 353.5 }; // sul sentiero, a 27 blocchi dal centro dell'arena
const INGRESSO_ARENA = { x: 24.5, y: FONDO + 1, z: 360.5 }; // regola 26: l'arena è più avanti, dopo cunicoli e cimitero
const VARCO = { x: 18.5, y: FONDO + 1, z: 390.5 }; // il portale, in fondo all'arena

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
const ARRIVO_RIFUGIO = { x: 0.5, y: 65, z: -12.5 }; // rifugio_dati.js
const rifugioPronto = (dim) => tipo(dim, 13, 67, 0) === "coop:velo" && tipo(dim, 0, 68, -5) === "minecraft:light_block_14" && tipo(dim, 0, 64, 0) === "minecraft:stone_bricks" && tipo(dim, 0, 65, 4) === "coop:altare_carne" && tipo(dim, -11, 65, 0) === "coop:fucina_carne" && tipo(dim, 3, 65, 12) === "minecraft:standing_sign";
const inventario = (p) => p.getComponent("minecraft:inventory")?.container;
const testo = (p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`;

// I giocatori simulati non caricano i chunk intorno a sé (quelli veri sì): la prova tiene caricate
// con aree di tick le zone che controlla. Solo qui, nel server di prova.
async function caricaZona(nome, from, to, dimensione = DISCARICA) {
  if (world.tickingAreaManager.hasTickingArea(nome)) return; // già caricata (due giocatori nella stessa prova)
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
    // Il segno si mette per ultimo, quando il pezzo è finito: sul server lento della build può arrivare dopo.
    if (!(await aspettaFinche(() => tipo(dim, 0, Y_SEGNO, -16) === "minecraft:bedrock", 200))) throw new Error(`manca il segno di chunk costruito sotto la partenza (a y ${Y_SEGNO}: ${tipo(dim, 0, Y_SEGNO, -16)})`);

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
    // Regola 42: nasce in fondo al vicolo (z 39), non all'imbocco, e arriva camminando.
    const zBoia = [boie()[0].location.z];
    if (zBoia[0] < 30) throw new Error(`il Boia della scena doveva partire dal fondo del vicolo (z 39), è a z ${zBoia[0].toFixed(1)}`);
    if (!(await aspettaFinche(() => {
      if (boie().length) zBoia.push(boie()[0].location.z);
      return boie().length === 0;
    }, 700))) throw new Error(`il Boia della scena doveva colpire e andarsene; è a ${testo(boie()[0].location)}, il giocatore a ${testo(giocatore.location)}`);
    if (zBoia.some((z, i) => i > 0 && Math.abs(z - zBoia[i - 1]) > 3) || zBoia[zBoia.length - 1] > -5) throw new Error(`il Boia della scena doveva camminare fino al giocatore senza salti: z ${zBoia.filter((_, i) => i % 10 === 0).map((z) => z.toFixed(1)).join(" ")}`);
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
    // Regola 47: mirando alla testa o ai piedi si prende il cadavere, non il pavimento.
    // Il cadavere si gira lungo z e ci si mette in piedi accanto alla testa, poi ai piedi, guardando in giù: di fianco
    // al centro lo sguardo sfiorava comunque la zona vecchia e la prova passava anche senza quella nuova.
    altro.teleport(altro.location, { rotation: { x: 0, y: 0 } });
    for (const lontano of [-0.92, 0.92]) {
      const punto = { x: altro.location.x, y: altro.location.y + 0.25, z: altro.location.z + lontano };
      giocatore.teleport({ x: punto.x + (punto.x > 0 ? -1.2 : 1.2), y: FONDO + 1, z: punto.z }, { dimension: dim });
      await attesa(5);
      giocatore.lookAtLocation(punto);
      await attesa(4);
      const visti = giocatore.getEntitiesFromViewDirection({ maxDistance: 6 }).map((v) => v.entity.id);
      if (!visti.includes(altro.id)) throw new Error(`mirando a ${testo(punto)} il cadavere a ${testo(altro.location)} non si prende (visti: ${visti.length})`);
    }
    // Colpendo un cadavere qualsiasi non arriva niente e il cadavere resta.
    await davanti(altro);
    const fame = giocatore.getComponent("minecraft:player.hunger");
    dim.runCommand("difficulty easy"); // in Pacifica la fame si ricarica da sola
    fame.setCurrentValue(10);
    const colpitoAltro = giocatore.attackEntity(altro);
    await attesa(10);
    const dopoPrimo = fame.currentValue;
    if (!altro.isValid) throw new Error(`colpito, un cadavere senza Braccia-spada è sparito (colpo riuscito: ${colpitoAltro})`);
    if (oggetti(giocatore).includes("coop:braccio_spada")) throw new Error("colpendo un cadavere senza Braccia-spada non doveva arrivare il Braccio-spada");
    // Regola 22: i cadaveri dell'inizio si assorbono, una volta ciascuno: 4 diversi (il primo colpito due volte)
    // danno 4 Sangue, che non basta per un livello (ne servono 5); il quinto è il corpo del Mutato, più avanti.
    await attesa(10);
    // Regola 50: assorbendo ci si sfama secondo il grado (Scarto 1, demone minore 2), e una volta sola a cadavere.
    giocatore.attackEntity(altro);
    await attesa(10);
    if (Math.abs(dopoPrimo - 11) > 0.01 || Math.abs(fame.currentValue - 11) > 0.01) throw new Error(`un cadavere doveva dare 1 punto fame una volta sola: da 10 a ${dopoPrimo}, ricolpito ${fame.currentValue} (colpo riuscito: ${colpitoAltro})`);
    fame.setCurrentValue(10);
    for (const c of cadaveri().filter((q) => !q.getProperty("coop:armato") && q.id !== altro.id).slice(0, 3)) {
      await attesa(10);
      await davanti(c);
      if (!giocatore.attackEntity(c)) throw new Error(`cadavere a ${testo(c.location)} non colpito`);
    }
    await attesa(10);
    if (Math.abs(fame.currentValue - 13) > 0.01) throw new Error(`3 cadaveri dovevano dare 3 punti fame: da 10 a ${fame.currentValue}`);
    dim.runCommand("difficulty peaceful");
    const veloce = () => giocatore.getComponent("minecraft:movement")?.currentValue ?? 0;
    giocatore.runCommand("scriptevent coop:ev_compra rapidita");
    await attesa(10);
    if (veloce() > 0.11) throw new Error("4 cadaveri dovevano dare 4 Sangue: lo stesso cadavere è stato assorbito due volte");
    if (new Set(cadaveri().map((c) => c.getProperty("coop:aspetto"))).size !== 3) throw new Error("i cadaveri dell'inizio dovevano avere i 3 aspetti degli Scarti");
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

    // Regola 12 (09/12): i gruppi di Mutati sono già nel vicolo e dormono; nessuna comparsa davanti al giocatore.
    const mutati = () => dim.getEntities({ type: "coop:mutato" });
    const vicinoA = (posti, d = 2) => mutati().filter((m) => posti.some((q) => Math.hypot(m.location.x - q.x, m.location.z - q.z) < d));
    const tra = (da, a) => mutati().filter((m) => m.location.z >= da && m.location.z < a);
    await caricaZona("ev_gruppi", { x: -16, y: FONDO, z: 16 }, { x: 15, y: FONDO, z: 95 });
    giocatore.teleport(LONTANO_1, { dimension: dim });
    if (!(await aspettaFinche(() => vicinoA(GRUPPO_1).length === 2 && vicinoA(GRUPPO_2).length === 3, 300))) throw new Error(`attesi i gruppi da 2 (z 48) e da 3 (z 83) già nel vicolo; ce ne sono ${vicinoA(GRUPPO_1).length} e ${vicinoA(GRUPPO_2).length}`);
    const vitaMutato = mutati()[0].getComponent("minecraft:health")?.effectiveMax;
    if (vitaMutato !== 14) throw new Error(`il Mutato doveva avere 14 di vita, ne ha ${vitaMutato}`);
    // Dormono: con il giocatore a 12 blocchi non si muovono.
    const primi = vicinoA(GRUPPO_1);
    const posti = primi.map((m) => ({ ...m.location }));
    await attesa(60);
    if (primi.some((m, i) => !vicino(m.location, posti[i], 0.6))) throw new Error("con il giocatore a 12 blocchi i Mutati del primo gruppo dovevano dormire (fermi), invece si sono mossi");
    // Regola 27: accovacciati a 6 blocchi non si svegliano.
    giocatore.isSneaking = true;
    giocatore.teleport(VICINO_1, { dimension: dim });
    await attesa(60);
    if (primi.some((m, i) => !vicino(m.location, posti[i], 0.6))) throw new Error("accovacciato a 6 blocchi, i Mutati dovevano continuare a dormire");
    // Regola 31: un colpo da accovacciati a uno che dorme fa il triplo (a mani nude 1 → 3) e sveglia solo lui.
    const silenziosi = [];
    const ascolta = world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage }) => {
      if (hurtEntity.typeId === "coop:mutato") silenziosi.push(damage);
    });
    const vuota = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((i) => !inventario(giocatore)?.getItem(i)); // a mani nude
    giocatore.selectedSlotIndex = vuota ?? 8;
    giocatore.teleport({ x: primi[0].location.x, y: primi[0].location.y, z: primi[0].location.z - 1.8 }, { dimension: dim });
    giocatore.lookAtEntity(primi[0]);
    await attesa(3);
    giocatore.attackEntity(primi[0]);
    const colpitoPiano = await aspettaFinche(() => silenziosi.length > 0, 20);
    world.afterEvents.entityHurt.unsubscribe(ascolta);
    if (!colpitoPiano || silenziosi[0] < 3 || silenziosi[0] % 3 !== 0) throw new Error(`il colpo silenzioso a mani nude doveva fare il triplo (3), ha fatto ${silenziosi[0]}`);
    if (primi[1].getDynamicProperty("coop:ev_sveglio") === true) throw new Error("il colpo silenzioso non doveva svegliare il compagno di gruppo");
    giocatore.isSneaking = false;
    giocatore.teleport(LONTANO_1, { dimension: dim });
    await attesa(5);
    // Avvicinandosi si svegliano e vengono verso il giocatore (si guarda che si muovano: arrivare addosso, sul
    // server lento della build, può chiedere troppo).
    giocatore.teleport(VICINO_1, { dimension: dim });
    if (!(await aspettaFinche(() => primi.some((m) => m.isValid && (!vicino(m.location, posti[primi.indexOf(m)], 1.5) || vicino(m.location, giocatore.location, 3))), 400))) throw new Error(`a 6 blocchi i Mutati dovevano svegliarsi e muoversi; sono a ${primi.map((m) => testo(m.location)).join(" / ")}; giocatore a ${testo(giocatore.location)}`);
    for (const m of tra(20, 60)) m.kill();
    if (!(await aspettaFinche(() => tra(20, 60).length === 0, 60))) throw new Error(`i Mutati uccisi non sono spariti (${tra(20, 60).length})`);
    // Regola 22: ogni Mutato ucciso lascia il suo corpo; colpendolo lo si assorbe e sparisce.
    const corpi = () => dim.getEntities({ type: "coop:corpo_mutato" });
    if (!(await aspettaFinche(() => corpi().length >= 2, 60))) throw new Error(`uccisi 2 Mutati, dovevano restare 2 corpi; ce ne sono ${corpi().length}`);
    const corpo = corpi()[0];
    await davanti(corpo);
    dim.runCommand("difficulty easy");
    await attesa(5);
    fame.setCurrentValue(10);
    giocatore.attackEntity(corpo);
    if (!(await aspettaFinche(() => !corpo.isValid, 40))) throw new Error("colpito, il corpo del Mutato doveva essere assorbito e sparire");
    if (Math.abs(fame.currentValue - 12) > 0.01) throw new Error(`il corpo di un demone minore doveva dare 2 punti fame: da 10 a ${fame.currentValue}`);
    dim.runCommand("difficulty peaceful");
    // Regola 24: con 5 di Sangue (4 dai cadaveri dell'inizio e 1 dal corpo) si compra Rapidità 1 (velocità ×1,3).
    const movimento = () => giocatore.getComponent("minecraft:movement")?.currentValue ?? 0;
    giocatore.runCommand("scriptevent coop:ev_compra rapidita");
    if (!(await aspettaFinche(() => Math.abs(movimento() - 0.13) < 0.002, 40))) throw new Error(`con Rapidità 1 la velocità doveva essere 0,13, è ${movimento()}`);
    // Regola 29: con il Braccio-spada arriva il Grumo di sangue; usandolo, 3 Sangue = 3 cuori.
    const inv = giocatore.getComponent("minecraft:inventory")?.container;
    let casella = -1;
    for (let i = 0; i < (inv?.size ?? 0); i++) if (inv?.getItem(i)?.typeId === "coop:grumo_sangue") casella = i;
    if (casella < 0) throw new Error(`con il Braccio-spada doveva arrivare il Grumo di sangue; inventario: ${oggetti(giocatore).join(", ")}`);
    const vitaOra = () => giocatore.getComponent("minecraft:health")?.currentValue ?? 0;
    giocatore.applyDamage(8);
    await attesa(5);
    const ferito = vitaOra();
    giocatore.runCommand("scriptevent coop:ev_sangue 3");
    await attesa(5);
    giocatore.useItemInSlot(casella);
    if (!(await aspettaFinche(() => vitaOra() >= Math.min(20, ferito + 6), 40))) throw new Error(`usando il Grumo con 3 Sangue la vita doveva salire di 6 (da ${ferito}), è ${vitaOra()}`);
    // Si muore: come ai falò, i gruppi lontani da tutti tornano al loro posto (regola 24).
    giocatore.kill();
    await attesa(20);
    giocatore.respawn();
    if (!(await aspettaFinche(() => giocatore.dimension.id === DISCARICA && vicino(giocatore.location, RIPRESA_1), 300))) throw new Error(`morto a z 42, doveva ripartire dal primo punto di ripresa (${testo(RIPRESA_1)}); è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
    if (!(await aspettaFinche(() => vicinoA(GRUPPO_1, 6).length === 2, 300))) throw new Error(`morto, il primo gruppo doveva tornare al suo posto (2 Mutati), ce ne sono ${vicinoA(GRUPPO_1, 6).length}`);
    for (const m of tra(20, 60)) m.kill();
    // Regola 13: si riparte con il Braccio-spada, che non cade a terra.
    if (!(await aspettaFinche(() => oggetti(giocatore).includes("coop:braccio_spada"), 40))) throw new Error(`morto, doveva ripartire con il Braccio-spada; inventario: ${oggetti(giocatore).join(", ") || "vuoto"}`);
    const caduti = dim.getEntities({ type: "minecraft:item" }).filter((i) => i.getComponent("minecraft:item")?.itemStack.typeId === "coop:braccio_spada");
    if (caduti.length > 0) throw new Error("morendo il Braccio-spada è caduto a terra (doveva restare in tasca)");

    // Regola 20: in cima al vicolo delle ossa (6 blocchi più in alto) la Discarica si costruisce intorno al
    // giocatore: pavimento rialzato, muri più alti, cumuli fuori.
    await caricaZona("ev_lontano", { x: -40, y: FONDO, z: 80 }, { x: 31, y: FONDO, z: 143 });
    giocatore.teleport(RIPRESA_3, { dimension: dim });
    if (!(await aspettaFinche(() => tipo(dim, -16, Y_SEGNO, 96) === "minecraft:bedrock" && CUMULI.includes(tipo(dim, -30, FONDO, 105)), 600))) {
      throw new Error(`la Discarica non si è costruita intorno al punto di ripresa in cima al vicolo (segno: ${tipo(dim, -16, Y_SEGNO, 96)}, fuori: ${tipo(dim, -30, FONDO, 105)})`);
    }
    const rialzato = tipo(dim, -12, FONDO + 6, 109);
    if (!PAVIMENTO_SENTIERO.includes(rialzato) || tipo(dim, -12, FONDO + 7, 109) !== "minecraft:air") throw new Error(`in cima al vicolo il pavimento doveva essere 6 blocchi più in alto (a y ${FONDO + 6}: ${rialzato})`);
    await attesa(20);
    for (const m of mutati()) m.kill();
    // Chi cade nel vuoto torna all'ultimo punto di ripresa (il terzo, appena raggiunto).
    giocatore.teleport({ ...RIPRESA_3, y: FONDO - 35 }, { dimension: dim });
    if (!(await aspettaFinche(() => giocatore.location.y >= FONDO && vicino(giocatore.location, RIPRESA_3), 60))) throw new Error(`caduto nel vuoto doveva tornare al punto di ripresa (${testo(RIPRESA_3)}), è a ${testo(giocatore.location)}`);

    // In due: un compagno comincia il suo prologo (il vicolo non ricomincia da capo: c'è già un giocatore).
    await caricaZona("ev_fine", { x: 0, y: FONDO, z: 112 }, { x: 79, y: FONDO, z: 239 });
    // Regola 20: nell'angolo nascosto del bivio 2 mele d'oro, una volta sola per giocatore.
    const mele = () => {
      const inv = giocatore.getComponent("minecraft:inventory")?.container;
      let n = 0;
      for (let i = 0; i < (inv?.size ?? 0); i++) if (inv?.getItem(i)?.typeId === "minecraft:golden_apple") n += inv.getItem(i)?.amount ?? 0;
      return n;
    };
    giocatore.teleport(VICINO_PREMIO, { dimension: dim });
    if (!(await aspettaFinche(() => mele() === 2, 400))) throw new Error(`nell'angolo del premio dovevano arrivare 2 mele d'oro, ce ne sono ${mele()} (piedistallo: ${tipo(dim, 64, FONDO + 1, 128)})`);
    giocatore.teleport({ ...VICINO_PREMIO, z: VICINO_PREMIO.z + 6 }, { dimension: dim });
    await attesa(20);
    giocatore.teleport(VICINO_PREMIO, { dimension: dim });
    await attesa(30);
    if (mele() !== 2) throw new Error(`tornando nell'angolo il premio non doveva ripetersi (mele: ${mele()})`);
    const compagno = spawnSimulatedPlayer({ dimension: mondo, x: 32.5, y: 101, z: 0.5 }, "Prova Compagno", GameMode.Survival);
    try {
      await attesa(20);
      compagno.runCommand("scriptevent coop:ev_prologo");
      if (!(await aspettaFinche(() => compagno.dimension.id === DISCARICA && compagno.inputPermissions.isPermissionCategoryEnabled(InputPermissionCategory.Movement), 900))) throw new Error(`il compagno doveva finire la scena d'apertura nella Discarica; è in ${compagno.dimension.id}`);
      if (tra(20, 60).length !== 0) throw new Error("con un giocatore già nel prologo, il compagno che comincia non doveva rimettere i Mutati uccisi");
      compagno.teleport(NELLA_FOSSA, { dimension: dim }); // a più di 20 blocchi da tutti i gruppi: non li sveglia
      await caricaZona("ev_arena", { x: 0, y: FONDO, z: 312 }, { x: 63, y: FONDO, z: 399 });
      // Regola 48: il Boia boss è già davanti al portale prima che lo si veda (nebbia a 24 blocchi), fermo.
      giocatore.addEffect("resistance", 200, { amplifier: 4, showParticles: false });
      giocatore.teleport(PRIMA_ARENA, { dimension: dim });
      if (!(await aspettaFinche(() => boie().length === 1, 100))) throw new Error(`a 27 blocchi dall'arena il Boia boss doveva essere già al suo posto (Boia: ${boie().length})`);
      await attesa(30);
      const fermo = boie()[0];
      if (!vicino(fermo.location, { x: 18.5, y: FONDO + 1, z: 378.5 }, 0.5) || fermo.getComponent("minecraft:health")?.effectiveMax === 160) throw new Error(`il Boia boss doveva aspettare fermo davanti al portale; è a ${testo(fermo.location)}`);
      // Regola 28: entrando nel Macello si sveglia, 120 di vita e 40 in più per il secondo giocatore.
      giocatore.teleport(INGRESSO_ARENA, { dimension: dim });
      await attesa(10);
      if (boie().length !== 1) throw new Error(`entrando nel Macello doveva esserci un solo Boia boss (Boia: ${boie().length})`);
      await attesa(20); // il punto di ripresa dopo il ponte si segna stando sul sentiero
      giocatore.teleport(VARCO, { dimension: dim });
      const boss = boie()[0];
      const vitaBoss = () => boss.getComponent("minecraft:health")?.currentValue ?? 0;
      if (boss.getComponent("minecraft:health")?.effectiveMax !== 160) throw new Error(`con due giocatori il Boia boss doveva avere 160 di vita, ne ha ${boss.getComponent("minecraft:health")?.effectiveMax}`);
      await attesa(30);
      if (giocatore.dimension.id !== DISCARICA) throw new Error("con il Boia vivo il portale doveva essere spento, invece il giocatore è passato");
      // Morto uno dei due: rinasce accanto al compagno vivo, e il Boia non torna a vita piena.
      boss.applyDamage(20);
      if (!(await aspettaFinche(() => vitaBoss() <= 140, 20))) throw new Error(`il Boia non ha preso il colpo da 20 (vita ${vitaBoss()})`);
      giocatore.kill();
      await attesa(20);
      giocatore.respawn();
      if (!(await aspettaFinche(() => giocatore.dimension.id === DISCARICA && vicino(giocatore.location, compagno.location, 3), 300))) throw new Error(`morto con il compagno vivo, doveva rinascere accanto a lui (${testo(compagno.location)}); è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
      if (vitaBoss() > 140) throw new Error(`con il compagno ancora vivo il Boia non doveva tornare a vita piena, ha ${vitaBoss()}`);
      // Rimasto da solo: chi muore riparte dal punto di ripresa (l'ultimo raggiunto: quello nel cimitero) e il Boia torna a vita piena.
      compagno.remove();
      giocatore.teleport(VARCO, { dimension: dim });
      await attesa(20);
      giocatore.kill();
      await attesa(20);
      giocatore.respawn();
      if (!(await aspettaFinche(() => giocatore.dimension.id === DISCARICA && vicino(giocatore.location, RIPRESA_10), 300))) throw new Error(`morto da solo contro il Boia, doveva ripartire dall'ultimo punto di ripresa, nel cimitero (${testo(RIPRESA_10)}); è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
      if (boss.isValid) throw new Error("morti tutti, il Boia ferito doveva andarsene (se ne ritrova uno a vita piena)");
      // Morto il Boia: cade il Braccio-mannaia, il portale si accende e porta al Rifugio, in sopravvivenza.
      giocatore.teleport(INGRESSO_ARENA, { dimension: dim });
      if (!(await aspettaFinche(() => boie().length === 1, 100))) throw new Error("tornando nell'arena il Boia boss doveva esserci di nuovo");
      const nuovo = boie()[0];
      await attesa(10);
      const vita = nuovo.getComponent("minecraft:health");
      if (vita?.effectiveMax !== 120 || vita.currentValue !== 120) throw new Error(`tornando da solo il Boia doveva avere 120 di vita piena, ha ${vita?.currentValue} su ${vita?.effectiveMax}`);
      const velo = () => tipo(dim, 18, FONDO + 3, 390);
      if (velo() !== "minecraft:air") throw new Error(`con il Boia vivo il portale doveva essere spento, dentro c'è ${velo()}`);
      nuovo.kill();
      const mannaie = () => dim.getEntities({ type: "minecraft:item" }).filter((i) => i.getComponent("minecraft:item")?.itemStack.typeId === "coop:mannaia_boia");
      if (!(await aspettaFinche(() => mannaie().length === 1, 60))) throw new Error(`morto il Boia doveva cadere un Braccio-mannaia (una per il giocatore rimasto), ce ne sono ${mannaie().length}`);
    } finally {
      if (compagno.isValid) compagno.remove();
    }
    await caricaZona("ev_rifugio", { x: -24, y: 64, z: -24 }, { x: 24, y: 64, z: 24 }, "coop:prigione");
    if (!(await aspettaFinche(() => tipo(dim, 18, FONDO + 3, 390) === "coop:velo", 60))) throw new Error(`morto il Boia, nel portale doveva accendersi il velo; c'è ${tipo(dim, 18, FONDO + 3, 390)}`);
    giocatore.teleport(VARCO, { dimension: dim });
    if (!(await aspettaFinche(() => giocatore.dimension.id === "coop:prigione", 100))) throw new Error(`morto il Boia, il portale doveva portare al Rifugio; il giocatore è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
    const prigione = world.getDimension("coop:prigione");
    if (!(await aspettaFinche(() => rifugioPronto(prigione), 600))) throw new Error(`il Rifugio non è costruito (pavimento: ${tipo(prigione, 0, 64, 0)}, altare: ${tipo(prigione, 0, 65, 4)}, cartello: ${tipo(prigione, 3, 65, 12)})`);
    if (!(await aspettaFinche(() => vicino(giocatore.location, ARRIVO_RIFUGIO), 60))) throw new Error(`nel Rifugio doveva stare all'ingresso (${testo(ARRIVO_RIFUGIO)}), è a ${testo(giocatore.location)}`);
    if (giocatore.getGameMode() !== GameMode.Adventure) throw new Error(`nel Rifugio attesa l'avventura, è ${giocatore.getGameMode()}`);
    return `${daSolo ? "entrato da solo (mondo nuovo)" : "entrato con /scriptevent coop:ev_prologo"}, inventario svuotato, scena del Boia (fermo, nessun danno, poi libero), 12 cadaveri e uno solo con le Braccia-spada, colpo e uso del cadavere giusto, tempo fermo, gruppi di Mutati già nel vicolo che dormono e si svegliano avvicinandosi, accovacciati non si svegliano, corpo del Mutato assorbito, Rapidità 1 (velocità 0,13), Grumo di sangue (+3 cuori), morte con i gruppi lontani rimessi come ai falò, punti di ripresa lungo il sentiero, vicolo rialzato di 6 blocchi, ritorno dal vuoto, 2 mele d'oro una volta sola nell'angolo del bivio, in due: compagno che non rimette il vicolo, Boia da 160, rinascita accanto al compagno senza ricaricare il Boia, da solo Boia a vita piena, Braccio-mannaia a terra, portale verso il Rifugio (caverna, cartello, avventura)`;
  } finally {
    giocatore.remove();
    world.tickingAreaManager.removeAllTickingAreas();
  }
});

// Regola 19: le tecniche delle armi. Su una piattaforma di pietra nell'overworld, lontano dalla Discarica:
// l'Affondo sposta il giocatore in avanti e ferisce il Mutato davanti; il Turbine (accovacciato) ferisce i Mutati
// intorno ma non un altro giocatore.
prova("tecniche", async () => {
  const mondo = world.getDimension("overworld");
  const C = { x: 300, y: 100, z: 0 };
  await caricaZona("ev_tecniche", { x: C.x - 12, y: C.y, z: C.z - 12 }, { x: C.x + 12, y: C.y, z: C.z + 12 }, "overworld");
  mondo.fillBlocks(new BlockVolume({ x: C.x - 10, y: C.y, z: C.z - 10 }, { x: C.x + 10, y: C.y, z: C.z + 10 }), "minecraft:stone");
  mondo.fillBlocks(new BlockVolume({ x: C.x - 10, y: C.y + 1, z: C.z - 10 }, { x: C.x + 10, y: C.y + 6, z: C.z + 10 }), "minecraft:air");
  const giocatore = spawnSimulatedPlayer({ dimension: mondo, x: C.x + 0.5, y: C.y + 1, z: C.z - 5.5 }, "Prova Tecniche", GameMode.Survival);
  const compagno = spawnSimulatedPlayer({ dimension: mondo, x: C.x + 2.5, y: C.y + 1, z: C.z + 4.5 }, "Prova Compagno", GameMode.Survival);
  const mutati = [];
  try {
    // In un mondo nuovo chi entra finisce nel prologo (regola 4): finita la scena, li si manda al Rifugio
    // (prologo fatto, sopravvivenza) e poi sulla piattaforma.
    for (const p of [giocatore, compagno]) await alRifugio(p);
    await attesa(40);
    for (const [p, dz] of [[giocatore, -5.5], [compagno, 4.5]]) {
      const ok = await aspettaFinche(() => {
        if (p.dimension.id === "minecraft:overworld" && Math.abs(p.location.x - C.x) < 10) return true;
        p.teleport({ x: C.x + 0.5, y: C.y + 1, z: C.z + dz }, { dimension: mondo });
        return false;
      }, 200);
      if (!ok) throw new Error(`${p.name} non arriva sulla piattaforma: è in ${p.dimension.id} a ${testo(p.location)}`);
    }
    await attesa(20);
    const inv = giocatore.getComponent("minecraft:inventory")?.container;
    inv?.clearAll();
    inv?.setItem(0, new ItemStack("coop:braccio_spada"));
    giocatore.selectedSlotIndex = 0;
    const vita = (e) => e.getComponent("minecraft:health")?.currentValue ?? 0;
    const mutato = (x, z) => {
      const m = mondo.spawnEntity("coop:mutato", { x: C.x + x, y: C.y + 1, z: C.z + z }, { spawnEvent: "coop:dorme" });
      mutati.push(m);
      return m;
    };
    // Affondo: il Mutato è 4 blocchi avanti; il giocatore guarda verso di lui (+z).
    const primo = mutato(0.5, -1.5);
    giocatore.teleport({ x: C.x + 0.5, y: C.y + 1, z: C.z - 5.5 }, { facingLocation: { x: C.x + 0.5, y: C.y + 1.6, z: C.z + 5 } });
    await attesa(10);
    const zPrima = giocatore.location.z;
    const usato = giocatore.useItemInSlot(0);
    if (!(await aspettaFinche(() => vita(primo) < 14, 40))) throw new Error(`l'Affondo doveva ferire il Mutato davanti (vita ${vita(primo)}, uso riuscito: ${usato}, ricarica ${giocatore.getItemCooldown("coop_braccio_spada")}, giocatore a ${testo(giocatore.location)})`);
    const avanti = giocatore.location.z - zPrima;
    if (avanti < 2) throw new Error(`l'Affondo doveva spostare il giocatore in avanti di qualche blocco, si è mosso di ${avanti.toFixed(1)}`);
    const ricarica = giocatore.getItemCooldown("coop_braccio_spada");
    if (ricarica <= 0) throw new Error("dopo l'Affondo il Braccio-spada doveva essere in ricarica");
    // Durante la ricarica non parte niente.
    const vitaDopo = vita(primo);
    giocatore.isSneaking = true;
    giocatore.useItemInSlot(0);
    await attesa(10);
    if (vita(primo) < vitaDopo) throw new Error("durante la ricarica il Turbine non doveva partire");
    // Turbine: dopo la ricarica (3 secondi), accovacciato, in mezzo a un Mutato e al compagno.
    await attesa(Math.max(0, ricarica) + 10);
    const secondo = mutato(-1.5, 2.5);
    giocatore.teleport({ x: C.x + 0.5, y: C.y + 1, z: C.z + 2.5 });
    compagno.teleport({ x: C.x + 2.5, y: C.y + 1, z: C.z + 2.5 });
    await attesa(10);
    giocatore.isSneaking = true;
    const vitaSecondo = vita(secondo);
    const vitaCompagno = vita(compagno);
    giocatore.useItemInSlot(0);
    if (!(await aspettaFinche(() => vita(secondo) < vitaSecondo, 40))) throw new Error(`il Turbine doveva ferire il Mutato a 2 blocchi (vita ${vita(secondo)}); accovacciato: ${giocatore.isSneaking}`);
    await attesa(10);
    if (vita(compagno) < vitaCompagno) throw new Error(`il Turbine non doveva ferire l'altro giocatore (vita da ${vitaCompagno} a ${vita(compagno)})`);
    return `Affondo: avanti di ${avanti.toFixed(1)} blocchi e Mutato ferito, ricarica di ${ricarica} tick che blocca; Turbine: Mutato ferito, compagno no`;
  } finally {
    for (const m of mutati) if (m.isValid) m.remove();
    giocatore.remove();
    compagno.remove();
    world.tickingAreaManager.removeAllTickingAreas();
  }
});

// Manda un giocatore simulato al Rifugio, finita la scena d'apertura del mondo nuovo.
async function alRifugio(p) {
  if (!(await aspettaFinche(() => p.dimension.id !== DISCARICA || p.inputPermissions.isPermissionCategoryEnabled(InputPermissionCategory.Movement), 900))) throw new Error(`${p.name}: la scena d'apertura non è finita`);
  await caricaZona("ev_rifugio", { x: -24, y: 64, z: -24 }, { x: 24, y: 64, z: 24 }, "coop:prigione");
  p.runCommand("scriptevent coop:ev_rifugio");
  const prigione = world.getDimension("coop:prigione");
  if (!(await aspettaFinche(() => p.dimension.id === "coop:prigione" && rifugioPronto(prigione) && vicino(p.location, ARRIVO_RIFUGIO), 900))) throw new Error(`${p.name} non è nel Rifugio costruito: è in ${p.dimension.id} a ${testo(p.location)}`);
  return prigione;
}

// Regole 31, 35-38 e 41: Rifugio, Custode, manichino, Fucina, Forza, colpo silenzioso, Sete, Ricordi.
prova("rifugio", async () => {
  const mondo = world.getDimension("overworld");
  const giocatore = spawnSimulatedPlayer({ dimension: mondo, x: 32.5, y: 101, z: 0.5 }, "Prova Rifugio", GameMode.Survival);
  const colpi = [];
  const ascolta = world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage, damageSource }) => {
    if (damageSource.damagingEntity?.id === giocatore.id) colpi.push({ tipo: hurtEntity.typeId, damage });
  });
  try {
    await attesa(20);
    const dim = await alRifugio(giocatore);
    const uno = (tipoEntita) => dim.getEntities({ type: tipoEntita });
    if (!(await aspettaFinche(() => uno("coop:custode").length === 1 && uno("coop:manichino").length === 2, 200))) throw new Error(`attesi una Custode e 2 manichini, ce ne sono ${uno("coop:custode").length} e ${uno("coop:manichino").length}`);
    await attesa(100);
    if (uno("coop:custode").length !== 1 || uno("coop:manichino").length !== 2) throw new Error("Custode o manichini si sono moltiplicati");
    const inv = giocatore.getComponent("minecraft:inventory")?.container;
    inv?.clearAll();
    inv?.setItem(0, new ItemStack("coop:braccio_spada"));
    giocatore.selectedSlotIndex = 0;
    const colpisci = async (vittima) => {
      const prima = colpi.length;
      giocatore.teleport({ x: vittima.location.x, y: vittima.location.y, z: vittima.location.z - 1.8 }, { dimension: vittima.dimension });
      await attesa(15);
      giocatore.lookAtEntity(vittima);
      await attesa(2);
      giocatore.attackEntity(vittima);
      await aspettaFinche(() => colpi.length > prima, 20);
      return colpi[prima]?.damage;
    };
    const custode = uno("coop:custode")[0];
    if ((await colpisci(custode)) !== undefined || !custode.isValid) throw new Error("la Custode non si deve ferire");
    const manichino = uno("coop:manichino")[0];
    const base = await colpisci(manichino);
    if (!(base >= 7)) throw new Error(`il Braccio-spada sul manichino doveva fare almeno 7 di danno, ha fatto ${base}`);
    // Fucina +1 (10 Sangue) e Forza 1 (5 Sangue): 2 di danno in più nello stesso colpo; la scritta sull'arma.
    giocatore.runCommand("scriptevent coop:ev_sangue 21");
    giocatore.runCommand("scriptevent coop:ev_potenzia braccio_spada");
    giocatore.runCommand("scriptevent coop:ev_compra forza");
    giocatore.runCommand("scriptevent coop:ev_compra sete");
    if (!(await aspettaFinche(() => (inv?.getItem(0)?.getRawLore?.() ?? inv?.getItem(0)?.getLore() ?? []).length === 1, 40))) throw new Error("la Fucina doveva scrivere il livello sotto il nome dell'arma");
    const forte = await colpisci(manichino);
    if (Math.abs(forte - base - 2) > 0.01) throw new Error(`con +1 e Forza 1 il danno doveva salire di 2 (da ${base}), è ${forte}`);
    if (manichino.getComponent("minecraft:health")?.currentValue !== 1000) throw new Error("il manichino doveva tornare come nuovo dopo il colpo");
    // Sete 1: un colpo a un demone ridà mezzo punto di vita.
    const vita = () => giocatore.getComponent("minecraft:health")?.currentValue ?? 0;
    const bruto = dim.spawnEntity("coop:mutato", { x: 5.5, y: 65, z: -5.5 }, { spawnEvent: "coop:dorme" });
    bruto.triggerEvent("coop:bruto");
    giocatore.applyDamage(6);
    await attesa(15);
    const ferito = vita();
    await colpisci(bruto);
    // (Sul server pacifico la vita risale anche da sola, ma a punti interi: il mezzo punto è della Sete.)
    if (!(await aspettaFinche(() => Math.abs(((vita() - ferito) % 1) - 0.5) < 0.01, 20))) throw new Error(`con Sete 1 un colpo doveva ridare 0,5 di vita (da ${ferito}), è ${vita()}`);
    bruto.remove();
    // Ricordi: tutti e 8, i punti liberi si spendono (una Forza in più senza Sangue).
    giocatore.runCommand("scriptevent coop:ev_ricordi");
    await attesa(5);
    for (let k = 0; k < 3; k++) giocatore.runCommand("scriptevent coop:ev_compra forza");
    await attesa(5);
    const conRicordi = await colpisci(manichino);
    if (Math.abs(conRicordi - forte - 3) > 0.01) throw new Error(`coi 3 punti dei Ricordi la Forza doveva salire di 3 (da ${forte}), il danno è ${conRicordi}`);
    // Chi muore nel Rifugio rinasce nel Rifugio.
    giocatore.kill();
    await attesa(20);
    giocatore.respawn();
    if (!(await aspettaFinche(() => giocatore.dimension.id === "coop:prigione" && vicino(giocatore.location, ARRIVO_RIFUGIO), 300))) throw new Error(`morto nel Rifugio doveva rinascere lì; è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
    return `una Custode e 2 manichini, Custode intoccabile, danno ${base} → ${forte} con Fucina +1 e Forza 1 → ${conRicordi} coi punti dei Ricordi, scritta sull'arma, Sete +0,5, rinascita nel Rifugio`;
  } finally {
    world.afterEvents.entityHurt.unsubscribe(ascolta);
    giocatore.remove();
    world.tickingAreaManager.removeAllTickingAreas();
  }
});

// Regola 40: la Discarica senza fine.
prova("onde", async () => {
  const mondo = world.getDimension("overworld");
  const giocatore = spawnSimulatedPlayer({ dimension: mondo, x: 32.5, y: 101, z: 0.5 }, "Prova Onde", GameMode.Survival);
  try {
    await attesa(20);
    await alRifugio(giocatore);
    const dim = world.getDimension(DISCARICA);
    await caricaZona("ev_onde", { x: 272, y: FONDO, z: 32 }, { x: 327, y: FONDO, z: 95 });
    // Dal varco del Rifugio.
    giocatore.teleport({ x: 13.5, y: 65, z: 0.5 });
    if (!(await aspettaFinche(() => giocatore.dimension.id === DISCARICA && vicino(giocatore.location, { x: 300.5, y: FONDO + 1, z: 60.5 }, 3), 900))) throw new Error(`il varco doveva portare nell'arena; è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
    giocatore.addEffect("resistance", 20000, { amplifier: 4, showParticles: false });
    const nemici = () => ["coop:mutato", "coop:sputatore", "coop:strisciante", "coop:boia_scarti"].flatMap((t) => dim.getEntities({ type: t, location: { x: 300, y: FONDO, z: 60 }, maxDistance: 40 }));
    const conta = () => nemici().map((e) => e.typeId.slice(5)).sort().join(" ");
    if (!(await aspettaFinche(() => nemici().length === 4, 900))) throw new Error(`alla prima ondata attesi 4 nemici, ce ne sono ${nemici().length}`);
    const posti = nemici().map((e) => ({ e, dove: { ...e.location } }));
    if (!(await aspettaFinche(() => posti.some(({ e, dove }) => e.isValid && !vicino(e.location, dove, 1.5)), 200))) throw new Error("i nemici dell'ondata dovevano essere svegli e muoversi");
    const uccidi = () => nemici().forEach((e) => e.kill());
    uccidi();
    if (!(await aspettaFinche(() => nemici().length === 5, 400))) throw new Error(`alla seconda ondata attesi 5 nemici, ce ne sono ${nemici().length}`);
    const seconda = conta();
    if (!seconda.includes("sputatore") || !seconda.includes("strisciante")) throw new Error(`nella seconda ondata mancano Sputatori o Striscianti: ${seconda}`);
    // Lo Sputatore spara la sua scheggia, e fa male. Nel server di prova pacifico i mostri non attaccano i
    // giocatori: solo per questo pezzo la difficoltà è normale.
    nemici().filter((e) => e.typeId !== "coop:sputatore").forEach((e) => e.kill());
    giocatore.removeEffect("resistance");
    const ferite = [];
    const ascolta = world.afterEvents.entityHurt.subscribe(({ hurtEntity, damage, damageSource }) => {
      if (hurtEntity.id === giocatore.id) ferite.push(`${damage} da ${damageSource.damagingEntity?.typeId ?? "?"} con ${damageSource.damagingProjectile?.typeId ?? "?"}`);
    });
    dim.runCommand("difficulty normal");
    let scheggia = false;
    const colpito = await aspettaFinche(() => {
      scheggia ||= dim.getEntities({ type: "coop:scheggia_ossa" }).length > 0;
      return ferite.length > 0;
    }, 600);
    dim.runCommand("difficulty peaceful");
    world.afterEvents.entityHurt.unsubscribe(ascolta);
    if (!colpito || !ferite[0].includes("coop:scheggia_ossa")) throw new Error(`lo Sputatore doveva colpire con la scheggia in 30 secondi (scheggia vista: ${scheggia}; ferite: ${ferite.join(", ") || "nessuna"}; sputatori: ${nemici().map((e) => testo(e.location)).join(" / ")}; giocatore ${testo(giocatore.location)})`);
    giocatore.addEffect("resistance", 20000, { amplifier: 4, showParticles: false });
    uccidi();
    if (!(await aspettaFinche(() => nemici().length === 0, 60))) throw new Error("i nemici uccisi non sono spariti");
    // Dal varco dell'arena si torna al Rifugio; l'arena si svuota.
    giocatore.teleport({ x: 300.5, y: FONDO + 1, z: 75.5 });
    if (!(await aspettaFinche(() => giocatore.dimension.id === "coop:prigione" && vicino(giocatore.location, ARRIVO_RIFUGIO), 300))) throw new Error(`dal varco dell'arena doveva tornare al Rifugio; è in ${giocatore.dimension.id}`);
    // Morendo nell'arena si torna al Rifugio.
    giocatore.removeEffect("resistance");
    giocatore.runCommand("scriptevent coop:ev_onde");
    if (!(await aspettaFinche(() => nemici().length === 4, 900))) throw new Error(`rientrando si doveva ripartire dalla prima ondata (4 nemici), ce ne sono ${nemici().length}`);
    giocatore.kill();
    await attesa(20);
    giocatore.respawn();
    if (!(await aspettaFinche(() => giocatore.dimension.id === "coop:prigione" && vicino(giocatore.location, ARRIVO_RIFUGIO), 300))) throw new Error(`morto nell'arena doveva rinascere nel Rifugio; è in ${giocatore.dimension.id} a ${testo(giocatore.location)}`);
    if (!(await aspettaFinche(() => nemici().length === 0, 100))) throw new Error(`arena vuota, i nemici dovevano sparire: ${conta()}`);
    return `varco del Rifugio, prima ondata da 4 svegli, seconda da 5 (${seconda}), scheggia dello Sputatore a segno (${ferite[0]}), uscita dal varco, morte con ritorno al Rifugio e arena svuotata`;
  } finally {
    world.getDimension("overworld").runCommand("difficulty peaceful");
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
