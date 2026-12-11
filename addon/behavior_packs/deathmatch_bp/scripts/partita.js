import {
  world,
  system,
  ItemStack,
  GameMode,
  InputPermissionCategory,
  EntityDamageCause,
} from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { STATO, puoAvviare, risultatoTempo, risultatoObiettivo, assegnaSquadre, sonoAlleati } from "./stati.js";
import { POS, costruisciArena, vaiAllaHub, vaiAllArena } from "./arena.js";
import {
  inizializzaStatistiche,
  azzeraRound,
  aggiornaRound,
  chiudiRound,
  registraPartita,
  salvaUltimaPartita,
  leggiUltimaPartita,
  testoStatistiche,
  aggiornaTabellone,
} from "./statistiche.js";

const CONFIG_CHIAVE = "coop:dm_config";
const CONFIG_DEFAULT = Object.freeze({ durata: 300, obiettivo: 10, respawn: 3 });
const SECONDI_PREPARAZIONE = 6;
const RAGGIO_GRANATA = 3.5;
const MAPPA_CLASSI = Object.freeze({
  assalto: { nome: "Assalto", granate: 2, stordenti: 2 },
  ricognitore: { nome: "Ricognitore", granate: 1, stordenti: 4 },
  demolizione: { nome: "Demolizione", granate: 4, stordenti: 1 },
});

let configurazione = { ...CONFIG_DEFAULT };
let partita = undefined;
let prossimoIdPartita = 1;
const schede = new Map();
const coda = new Set();
const bloccati = new Set();
const protettiFino = new Map();
const proiettiliGestiti = new Set();
const ricaricaArmi = new Map();

const isPlayer = (entity) => entity?.typeId === "minecraft:player";
const nome = (p) => p?.name ?? "Giocatore";
const giocatore = (id) => world.getPlayers().find((p) => p.id === id);
const informazione = (id) => schede.get(id);
const membroPartita = (id, ctx = partita) => Boolean(ctx?.giocatori.some((g) => g.id === id));

function safe(operation) {
  try { return operation(); } catch { return undefined; }
}

function caricaConfigurazione() {
  try {
    const raw = world.getDynamicProperty(CONFIG_CHIAVE);
    if (typeof raw !== "string") return;
    const letta = JSON.parse(raw);
    configurazione = {
      durata: Number.isInteger(letta.durata) && letta.durata >= 0 && letta.durata <= 3600 ? letta.durata : CONFIG_DEFAULT.durata,
      obiettivo: Number.isInteger(letta.obiettivo) && letta.obiettivo >= 1 && letta.obiettivo <= 100 ? letta.obiettivo : CONFIG_DEFAULT.obiettivo,
      respawn: Number.isInteger(letta.respawn) && letta.respawn >= 0 && letta.respawn <= 10 ? letta.respawn : CONFIG_DEFAULT.respawn,
    };
  } catch {
    configurazione = { ...CONFIG_DEFAULT };
  }
}

function salvaConfigurazione() {
  safe(() => world.setDynamicProperty(CONFIG_CHIAVE, JSON.stringify(configurazione)));
}

function preparaGiocatore(player) {
  safe(() => player.setGameMode(GameMode.Adventure));
  safe(() => player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true));
}

function blocca(player, blocco) {
  if (!player?.isValid) return;
  if (blocco) bloccati.add(player.id);
  else bloccati.delete(player.id);
  safe(() => player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, !blocco));
}

function creaOggetto(id, quantita = 1, etichetta = "") {
  const item = new ItemStack(id, quantita);
  if (etichetta) item.nameTag = etichetta;
  item.keepOnDeath = true;
  return item;
}

function inventario(player) {
  return safe(() => player.getComponent("minecraft:inventory")?.container);
}

function svuota(player) {
  safe(() => inventario(player)?.clearAll());
}

function daiMenuHub(player) {
  svuota(player);
  safe(() => inventario(player)?.setItem(0, creaOggetto("coop:dm_menu", 1, "§bDeathmatch: modalità e classifica")));
}

function daiClasse(player, classeId, menuInPreparazione = false) {
  const classe = MAPPA_CLASSI[classeId] ?? MAPPA_CLASSI.assalto;
  const contenitore = inventario(player);
  if (!contenitore) return;
  safe(() => contenitore.clearAll());
  const oggetti = [
    creaOggetto("coop:dm_mitra", 1, "§fMitra"),
    creaOggetto("coop:dm_pistola", 1, "§fPistola"),
    creaOggetto("minecraft:iron_sword", 1, "§7Coltello"),
    creaOggetto("minecraft:snowball", classe.granate, "§cGranata"),
    creaOggetto("minecraft:egg", classe.stordenti, "§bGranata stordente"),
    creaOggetto("minecraft:arrow", 64, "§fMunizioni"),
  ];
  oggetti.forEach((item, index) => safe(() => contenitore.setItem(index, item)));
  if (menuInPreparazione) {
    safe(() => contenitore.setItem(8, creaOggetto("coop:dm_menu", 1, "§bScegli classe")));
  }
}

function consumaMunizione(player) {
  const contenitore = inventario(player);
  if (!contenitore) return false;
  for (let slot = 0; slot < contenitore.size; slot++) {
    const stack = safe(() => contenitore.getItem(slot));
    if (stack?.typeId !== "minecraft:arrow") continue;
    if (stack.amount <= 1) safe(() => contenitore.setItem(slot, undefined));
    else {
      stack.amount--;
      safe(() => contenitore.setItem(slot, stack));
    }
    return true;
  }
  return false;
}

function sparaArma(player, itemStack) {
  if (partita?.stato !== STATO.ACTIVE_MATCH || !membroPartita(player.id)) return;
  const mitra = itemStack.typeId === "coop:dm_mitra";
  const intervallo = mitra ? 4 : 8;
  const pronta = ricaricaArmi.get(player.id) ?? 0;
  if (system.currentTick < pronta) return;
  if (!consumaMunizione(player)) {
    player.onScreenDisplay.setActionBar("§cMunizioni finite: rientra in gioco per ricaricare.");
    return;
  }
  ricaricaArmi.set(player.id, system.currentTick + intervallo);
  try {
    const direzione = player.getViewDirection();
    const testa = player.getHeadLocation();
    const origine = {
      x: testa.x + direzione.x * 0.8,
      y: testa.y + direzione.y * 0.8,
      z: testa.z + direzione.z * 0.8,
    };
    const proiettile = player.dimension.spawnEntity("minecraft:arrow", origine);
    const componente = proiettile.getComponent("minecraft:projectile");
    componente.owner = player;
    componente.shoot({ x: direzione.x * 3.2, y: direzione.y * 3.2, z: direzione.z * 3.2 }, { uncertainty: mitra ? 1.2 : 0.5 });
    safe(() => player.playSound(mitra ? "crossbow.shoot" : "random.bow", { volume: 0.8, pitch: mitra ? 1.2 : 1.5 }));
  } catch (errore) {
    player.sendMessage(`§cColpo non partito: ${errore}`);
  }
}

function mostraTitolo(player, titolo, sottotitolo = "") {
  safe(() => player.onScreenDisplay.setTitle(titolo, { fadeInDuration: 0, stayDuration: 20, fadeOutDuration: 0 }));
  if (sottotitolo) safe(() => player.onScreenDisplay.setSubtitle(sottotitolo));
}

function giocatoriCoda() {
  return [...coda].map((id) => giocatore(id)).filter(Boolean);
}

function giocatoriHub() {
  return world.getPlayers().filter((p) => {
    const stato = informazione(p.id)?.stato;
    return stato === STATO.LOBBY || stato === STATO.MATCHMAKING;
  });
}

function cambiaStato(info, nuovo) {
  info.stato = nuovo;
}

function menuClasse(player, ctx) {
  if (partita !== ctx || ctx.stato !== STATO.PREPARATION || !membroPartita(player.id, ctx)) return;
  const form = new ActionFormData()
    .title("Scegli la classe")
    .body(`La preparazione dura ${SECONDI_PREPARAZIONE} secondi interi. Puoi cambiare classe fino al termine.\n\nOgni classe ha mitra, pistola, coltello, granata e stordente.`)
    .button("Assalto\n2 granate · 2 stordenti")
    .button("Ricognitore\n1 granata · 4 stordenti")
    .button("Demolizione\n4 granate · 1 stordente");
  form.show(player).then((risposta) => {
    if (risposta.canceled || partita !== ctx || ctx.stato !== STATO.PREPARATION || risposta.selection === undefined) return;
    const id = ["assalto", "ricognitore", "demolizione"][risposta.selection];
    const info = informazione(player.id);
    if (!info || !giocatore(player.id)) return;
    info.classe = id;
    daiClasse(player, id, true);
    player.sendMessage(`§aClasse selezionata: ${MAPPA_CLASSI[id].nome}. L'incontro parte allo zero del conto alla rovescia.`);
  }).catch(() => {
    if (player.isValid) player.sendMessage("§eTocca di nuovo la bussola per aprire la scelta classe.");
  });
}

function menuStatistiche(player) {
  const form = new ActionFormData()
    .title("Tabellone Deathmatch")
    .body(testoStatistiche())
    .button("Torna alla hub");
  form.show(player).catch(() => {});
}

function menuConfigurazione(player) {
  if (partita && partita.stato !== STATO.MATCH_END) {
    player.sendMessage("§eLe impostazioni si cambiano nella hub, tra una partita e l'altra.");
    return;
  }
  const form = new ModalFormData()
    .title("Impostazioni Deathmatch")
    .textField("Durata in secondi (0 = senza limite)", "0–3600", { defaultValue: String(configurazione.durata) })
    .textField("Uccisioni per vincere (1–100)", "10", { defaultValue: String(configurazione.obiettivo) })
    .textField("Attesa respawn in secondi (0–10)", "3", { defaultValue: String(configurazione.respawn) });
  form.show(player).then((risposta) => {
    if (risposta.canceled || !risposta.formValues) return;
    const valori = risposta.formValues.map((valore) => Number(String(valore).trim()));
    const [durata, obiettivo, respawn] = valori;
    if (!Number.isInteger(durata) || durata < 0 || durata > 3600 || !Number.isInteger(obiettivo) || obiettivo < 1 || obiettivo > 100 || !Number.isInteger(respawn) || respawn < 0 || respawn > 10) {
      player.sendMessage("§cValori non validi: durata 0–3600, uccisioni 1–100, respawn 0–10.");
      return;
    }
    configurazione = { durata, obiettivo, respawn };
    salvaConfigurazione();
    player.sendMessage(`§aImpostazioni salvate: ${durata === 0 ? "tempo illimitato" : `${durata} s`}, ${obiettivo} uccisioni, respawn ${respawn} s.`);
  }).catch(() => {});
}

function menuHub(player) {
  const info = informazione(player.id);
  if (!info) return;
  const inCoda = coda.has(player.id);
  const presenti = giocatoriHub().length;
  const codaCount = giocatoriCoda().length;
  const attesa = partita && partita.stato !== STATO.MATCH_END
    ? "Una partita è in corso. Puoi leggere la classifica mentre attendi."
    : `${codaCount} in coda · ${presenti} nella hub. Il 1v1 parte quando tutti i presenti nella hub sono in coda e sono esattamente due.`;
  const form = new ActionFormData()
    .title("Hub Coop Space · Deathmatch")
    .body(`${attesa}\n\nDurata: ${configurazione.durata === 0 ? "senza limite" : `${configurazione.durata} secondi`} · Obiettivo: ${configurazione.obiettivo} · Respawn: ${configurazione.respawn} s`)
    .button(inCoda ? "Esci dalla coda Deathmatch" : "Entra nel Deathmatch 1v1")
    .button("Ultima partita e classifiche")
    .button("Impostazioni della partita");
  form.show(player).then((risposta) => {
    if (risposta.canceled || risposta.selection === undefined || !player.isValid) return;
    if (risposta.selection === 0) {
      if (coda.has(player.id)) {
        coda.delete(player.id);
        cambiaStato(info, STATO.LOBBY);
        player.sendMessage("§eSei uscito dalla coda.");
      } else {
        if (partita && partita.stato !== STATO.MATCH_END) {
          player.sendMessage("§eLa partita è già iniziata: resti nella hub per la prossima.");
        } else {
          coda.add(player.id);
          cambiaStato(info, STATO.MATCHMAKING);
          player.sendMessage("§aSei in coda per il Deathmatch 1v1.");
          provaAvvio();
        }
      }
      system.runTimeout(() => { if (player.isValid) menuHub(player); }, 1);
    } else if (risposta.selection === 1) menuStatistiche(player);
    else menuConfigurazione(player);
  }).catch(() => {});
}

function annullaPreparazione(ctx) {
  if (ctx.timerPreparazione !== undefined) safe(() => system.clearRun(ctx.timerPreparazione));
  if (ctx.timerPartita !== undefined) safe(() => system.clearRun(ctx.timerPartita));
}

function cancellaKit(player) {
  svuota(player);
  safe(() => player.removeEffect("slowness"));
  safe(() => player.removeEffect("blindness"));
  safe(() => player.removeEffect("weakness"));
  protettiFino.delete(player.id);
}

function rientraInHub(player, info) {
  cancellaKit(player);
  info.stato = STATO.LOBBY;
  info.team = undefined;
  info.classe = "assalto";
  preparaGiocatore(player);
  vaiAllaHub(player);
  daiMenuHub(player);
  blocca(player, false);
  menuHub(player);
}

function controllaChiusura(ctx) {
  if (partita !== ctx || ctx.stato !== STATO.MATCH_END) return;
  if (ctx.giocatori.every((g) => g.stato !== STATO.MATCH_END)) {
    partita = undefined;
    provaAvvio();
  }
}

function mostraRisultato(player, ctx) {
  if (!player?.isValid || partita !== ctx || ctx.stato !== STATO.MATCH_END) return;
  const vinto = ctx.vincitore === player.id;
  const pareggio = ctx.esito === "pareggio";
  const titolo = pareggio ? "Pareggio" : vinto ? "Vittoria!" : "Partita conclusa";
  const esito = pareggio ? "La partita è finita in pareggio." : `${ctx.vincitoreNome} ha vinto.`;
  const infoA = ctx.giocatori[0];
  const infoB = ctx.giocatori[1];
  const corpo = `${esito}\n\nSquadra A · ${infoA.nome}: ${infoA.kills} uccisioni\nSquadra B · ${infoB.nome}: ${infoB.kills} uccisioni\n\n${ctx.motivo}\n\nLe statistiche sono state salvate.\nTorna alla hub per rientrare nella coda.`;
  const form = new ActionFormData().title(titolo).body(corpo).button("Torna alla hub").button("Rivedi le classifiche");
  form.show(player).then((risposta) => {
    if (!player.isValid || partita !== ctx || ctx.stato !== STATO.MATCH_END || risposta.canceled) return;
    if (risposta.selection === 1) {
      menuStatistiche(player);
      system.runTimeout(() => mostraRisultato(player, ctx), 1);
      return;
    }
    const info = informazione(player.id);
    if (!info) return;
    info.stato = STATO.LOBBY;
    info.team = undefined;
    vaiAllaHub(player);
    daiMenuHub(player);
    blocca(player, false);
    controllaChiusura(ctx);
    if (partita !== ctx) menuHub(player);
  }).catch(() => {});
}

function concludiPartita(esito, vincitore, motivo) {
  const ctx = partita;
  if (!ctx || ctx.stato === STATO.MATCH_END) return;
  annullaPreparazione(ctx);
  ctx.stato = STATO.MATCH_END;
  ctx.esito = esito;
  ctx.vincitore = vincitore;
  ctx.vincitoreNome = ctx.giocatori.find((g) => g.id === vincitore)?.nome;
  ctx.motivo = motivo;
  chiudiRound();
  const risultato = esito === "pareggio" ? "Pareggio" : `Vince ${ctx.vincitoreNome}`;
  registraPartita(ctx.giocatori, esito, vincitore);
  salvaUltimaPartita({
    data: Date.now(),
    a: { nome: ctx.giocatori[0].nome, squadra: "A", kills: ctx.giocatori[0].kills },
    b: { nome: ctx.giocatori[1].nome, squadra: "B", kills: ctx.giocatori[1].kills },
    risultato,
  });
  aggiornaTabellone();
  for (const info of ctx.giocatori) {
    info.stato = STATO.MATCH_END;
    const player = giocatore(info.id);
    if (!player) continue;
    blocca(player, true);
    cancellaKit(player);
    safe(() => player.setGameMode(GameMode.Adventure));
    player.sendMessage(esito === "pareggio" ? "§eDeathmatch finito in pareggio." : info.id === vincitore ? "§aHai vinto il Deathmatch!" : `§c${ctx.vincitoreNome} ha vinto il Deathmatch.`);
    system.runTimeout(() => mostraRisultato(player, ctx), 1);
  }
  world.sendMessage(`§6Deathmatch concluso: ${risultato}. ${ctx.giocatori[0].nome} ${ctx.giocatori[0].kills} - ${ctx.giocatori[1].kills} ${ctx.giocatori[1].nome}.`);
}

function iniziaCombattimento(ctx) {
  if (partita !== ctx || ctx.stato !== STATO.PREPARATION) return;
  ctx.stato = STATO.ACTIVE_MATCH;
  ctx.tickInizio = system.currentTick;
  ctx.giocatori.forEach((info) => { info.kills = 0; info.stato = STATO.ACTIVE_MATCH; ricaricaArmi.delete(info.id); });
  azzeraRound(ctx.giocatori);
  for (const info of ctx.giocatori) {
    const player = giocatore(info.id);
    if (!player) {
      concludiPartita("forfeit", ctx.giocatori.find((g) => g.id !== info.id)?.id, `${info.nome} si è disconnesso durante l'avvio.`);
      return;
    }
    daiClasse(player, info.classe, false);
    blocca(player, false);
    mostraTitolo(player, "VIA!", "Il Deathmatch è iniziato");
    player.sendMessage("§aCombattimento iniziato. Buona partita!");
  }
  if (ctx.durata > 0) {
    ctx.timerPartita = system.runInterval(() => {
      if (partita !== ctx || ctx.stato !== STATO.ACTIVE_MATCH) return;
      const trascorsi = Math.floor((system.currentTick - ctx.tickInizio) / 20);
      const restanti = Math.max(0, ctx.durata - trascorsi);
      for (const info of ctx.giocatori) {
        const player = giocatore(info.id);
        if (player) safe(() => player.onScreenDisplay.setActionBar(`§eTempo: ${restanti}s  §f${ctx.giocatori[0].kills} - ${ctx.giocatori[1].kills}`));
      }
      if (restanti === 0) {
        const a = ctx.giocatori[0].kills;
        const b = ctx.giocatori[1].kills;
        const vincitore = risultatoTempo(a, b);
        concludiPartita(vincitore === "pareggio" ? "pareggio" : "vittoria", vincitore === "pareggio" ? undefined : ctx.giocatori[vincitore === "A" ? 0 : 1].id, "Tempo scaduto.");
      }
    }, 20);
  } else {
    for (const info of ctx.giocatori) giocatore(info.id)?.onScreenDisplay.setActionBar(`§eTempo illimitato  §f0 - 0`);
  }
}

function avviaPreparazione(ctx) {
  if (partita !== ctx || ctx.giocatori.some((g) => !giocatore(g.id))) return;
  ctx.stato = STATO.PREPARATION;
  ctx.tickPreparazione = system.currentTick;
  ctx.giocatori.forEach((info) => {
    info.stato = STATO.PREPARATION;
    info.stato = STATO.PREPARATION;
    const player = giocatore(info.id);
    if (!player) return;
    daiClasse(player, info.classe, true);
    blocca(player, true);
    mostraTitolo(player, "6", "Preparazione · scegli la classe dalla bussola");
    player.sendMessage("§ePreparazione: 6 secondi. Movimento, attacchi e interazioni sono bloccati.");
    menuClasse(player, ctx);
  });
  let ultimo = SECONDI_PREPARAZIONE;
  ctx.timerPreparazione = system.runInterval(() => {
    if (partita !== ctx || ctx.stato !== STATO.PREPARATION) return;
    const passati = system.currentTick - ctx.tickPreparazione;
    const restanti = SECONDI_PREPARAZIONE * 20 - passati;
    if (restanti <= 0) {
      safe(() => system.clearRun(ctx.timerPreparazione));
      iniziaCombattimento(ctx);
      return;
    }
    const secondo = Math.ceil(restanti / 20);
    if (secondo === ultimo) return;
    ultimo = secondo;
    for (const info of ctx.giocatori) {
      const player = giocatore(info.id);
      if (player) mostraTitolo(player, String(secondo), "Preparazione · scegli la classe dalla bussola");
    }
  }, 1);
}

function avviaPartita(giocatori) {
  if (partita || giocatori.length !== 2) return;
  const assegnati = assegnaSquadre(giocatori.map((player) => ({ player })));
  const infos = assegnati.map(({ player, team }) => {
    const info = informazione(player.id) ?? { id: player.id, nome: nome(player), identita: player.scoreboardIdentity };
    info.nome = nome(player);
    info.identita = player.scoreboardIdentity;
    info.team = team;
    info.classe = "assalto";
    info.kills = 0;
    info.stato = STATO.CLASS_SELECTION;
    coda.delete(player.id);
    schede.set(player.id, info);
    preparaGiocatore(player);
    svuota(player);
    blocca(player, true);
    vaiAllArena(player, info.team);
    return info;
  });
  partita = {
    id: prossimoIdPartita++,
    stato: STATO.CLASS_SELECTION,
    giocatori: infos,
    obiettivo: configurazione.obiettivo,
    durata: configurazione.durata,
    respawn: configurazione.respawn,
  };
  const ctx = partita;
  for (const info of infos) {
    const player = giocatore(info.id);
    if (player) player.sendMessage(`§bSquadra ${info.team}. Sei nell'arena Deathmatch.`);
  }
  avviaPreparazione(ctx);
}

function provaAvvio() {
  if (partita) return;
  const hub = giocatoriHub();
  const queued = giocatoriCoda();
  const queueIds = queued.map((p) => p.id);
  const hubIds = hub.map((p) => p.id);
  if (puoAvviare(queueIds, hubIds, false)) {
    avviaPartita(queued);
    return;
  }
  if (hub.length > 2 && queued.length >= 2 && queued.length === hub.length) {
    for (const player of hub) player.sendMessage("§eLa prima versione supporta due giocatori: il Deathmatch partirà quando nella hub resteranno esattamente due persone.");
  }
}

function annullaPartitaPerDisconnessione(ctx, rimasto) {
  annullaPreparazione(ctx);
  partita = undefined;
  for (const info of ctx.giocatori) {
    coda.delete(info.id);
    if (info.id === rimasto) {
      const player = giocatore(info.id);
      if (player) {
        info.stato = STATO.LOBBY;
        vaiAllaHub(player);
        daiMenuHub(player);
        blocca(player, false);
        player.sendMessage("§eL'altro giocatore si è disconnesso prima dell'inizio.");
      }
    } else info.stato = STATO.LOBBY;
  }
  provaAvvio();
}

function eliminaPlayer(event) {
  const morto = event.deadEntity;
  if (!isPlayer(morto) || !partita || !membroPartita(morto.id)) return;
  const ctx = partita;
  if (ctx.stato !== STATO.ACTIVE_MATCH) return;
  const mortoInfo = informazione(morto.id);
  if (!mortoInfo) return;
  const sorgente = event.damageSource?.damagingEntity;
  const killer = isPlayer(sorgente) ? informazione(sorgente.id) : undefined;
  if (killer && killer.id !== mortoInfo.id && killer.team !== mortoInfo.team && membroPartita(killer.id, ctx)) {
    killer.kills++;
    aggiornaRound(killer, killer.kills);
    const killerPlayer = giocatore(killer.id);
    if (killerPlayer) killerPlayer.sendMessage(`§aEliminazione! §f${killer.kills}/${ctx.obiettivo}`);
    const obiettivo = risultatoObiettivo(ctx.giocatori[0].kills, ctx.giocatori[1].kills, ctx.obiettivo);
    if (obiettivo) {
      concludiPartita("vittoria", killer.id, `Obiettivo raggiunto: ${ctx.obiettivo} eliminazioni.`);
      return;
    }
  }
  bloccati.add(morto.id);
}

function respawnPlayer(event) {
  const player = event.player;
  if (event.initialSpawn) {
    const info = {
      id: player.id,
      nome: nome(player),
      identita: player.scoreboardIdentity,
      team: undefined,
      classe: "assalto",
      kills: 0,
      stato: STATO.LOBBY,
    };
    schede.set(player.id, info);
    costruisciArena();
    inizializzaStatistiche();
    caricaConfigurazione();
    aggiornaTabellone();
    preparaGiocatore(player);
    vaiAllaHub(player);
    daiMenuHub(player);
    player.sendMessage("§bDeathmatch 1v1 attivo. Usa la bussola per scegliere modalità, leggere la classifica o modificare la partita.");
    system.runTimeout(() => { if (player.isValid) menuHub(player); }, 20);
    return;
  }

  if (!partita || partita.stato !== STATO.ACTIVE_MATCH || !membroPartita(player.id)) return;
  const ctx = partita;
  const info = informazione(player.id);
  if (!info) return;
  blocca(player, true);
  svuota(player);
  mostraTitolo(player, "Rientro", `Respawn tra ${ctx.respawn} secondi`);
  const attesa = ctx.respawn * 20;
  system.runTimeout(() => {
    if (partita !== ctx || ctx.stato !== STATO.ACTIVE_MATCH || !player.isValid) return;
    vaiAllArena(player, info.team);
    daiClasse(player, info.classe, false);
    protettiFino.set(player.id, system.currentTick + 40);
    blocca(player, false);
    mostraTitolo(player, "In gioco", "Protezione spawn · 2 secondi");
    player.sendMessage("§aSei rientrato con la classe selezionata.");
  }, Math.max(1, attesa));
}

function giocatoreLascia({ playerId }) {
  coda.delete(playerId);
  bloccati.delete(playerId);
  protettiFino.delete(playerId);
  const info = informazione(playerId);
  if (info) info.nome = info.nome || "Giocatore disconnesso";
  if (!partita || !membroPartita(playerId)) {
    schede.delete(playerId);
    provaAvvio();
    return;
  }
  const ctx = partita;
  if (ctx.stato === STATO.MATCH_END) {
    if (info) info.stato = STATO.LOBBY;
    controllaChiusura(ctx);
    return;
  }
  const altro = ctx.giocatori.find((g) => g.id !== playerId);
  if (ctx.stato === STATO.ACTIVE_MATCH) {
    concludiPartita("forfeit", altro?.id, `${info?.nome ?? "Un giocatore"} si è disconnesso.`);
    if (info) info.stato = STATO.LOBBY;
    controllaChiusura(ctx);
  } else annullaPartitaPerDisconnessione(ctx, altro?.id);
}

function validaDanno(event) {
  const vittima = event.hurtEntity;
  const attaccante = event.damageSource?.damagingEntity;
  const vittimaInfo = isPlayer(vittima) ? informazione(vittima.id) : undefined;
  const attaccanteInfo = isPlayer(attaccante) ? informazione(attaccante.id) : undefined;
  if (vittimaInfo && bloccati.has(vittimaInfo.id)) {
    event.cancel = true;
    return;
  }
  if (vittimaInfo && protettiFino.get(vittimaInfo.id) > system.currentTick) {
    event.cancel = true;
    return;
  }
  if (!partita) return;
  const vittimaInMatch = vittimaInfo && membroPartita(vittimaInfo.id);
  const attaccanteInMatch = attaccanteInfo && membroPartita(attaccanteInfo.id);
  if ((vittimaInMatch || attaccanteInMatch) && partita.stato !== STATO.ACTIVE_MATCH) {
    event.cancel = true;
    return;
  }
  if (vittimaInMatch && attaccanteInMatch && sonoAlleati(vittimaInfo.team, attaccanteInfo.team)) event.cancel = true;
  else if (vittimaInMatch && isPlayer(attaccante) && !attaccanteInMatch) event.cancel = true;
  else if (attaccanteInMatch && isPlayer(vittima) && !vittimaInMatch) event.cancel = true;
}

function usaOggetto(event) {
  const player = event.source;
  if (!isPlayer(player)) return;
  const info = informazione(player.id);
  if (!info) return;
  const menu = event.itemStack?.typeId === "coop:dm_menu";
  if (menu && (info.stato === STATO.LOBBY || info.stato === STATO.MATCHMAKING)) {
    event.cancel = true;
    system.run(() => menuHub(player));
    return;
  }
  if (menu && partita?.stato === STATO.PREPARATION && membroPartita(player.id)) {
    event.cancel = true;
    const ctx = partita;
    system.run(() => menuClasse(player, ctx));
    return;
  }
  if (menu && partita?.stato === STATO.MATCH_END && membroPartita(player.id)) {
    event.cancel = true;
    const ctx = partita;
    system.run(() => mostraRisultato(player, ctx));
    return;
  }
  if (info.stato === STATO.CLASS_SELECTION || info.stato === STATO.PREPARATION || info.stato === STATO.MATCH_END) event.cancel = true;
}

function dopoUsoOggetto(event) {
  const player = event.source;
  if (!isPlayer(player) || !informazione(player.id)) return;
  if (event.itemStack?.typeId === "coop:dm_mitra" || event.itemStack?.typeId === "coop:dm_pistola") sparaArma(player, event.itemStack);
}

function interazioneBlocco(event) {
  const player = event.player;
  const info = informazione(player.id);
  if (!info) return;
  if (info.stato === STATO.LOBBY || info.stato === STATO.MATCHMAKING) {
    if (event.block.typeId.includes("sign")) {
      event.cancel = true;
      system.run(() => menuStatistiche(player));
    }
    return;
  }
  if (info.stato !== STATO.ACTIVE_MATCH) event.cancel = true;
  else event.cancel = true;
}

function interazioneEntita(event) {
  const info = informazione(event.player.id);
  if (info && info.stato !== STATO.ACTIVE_MATCH) event.cancel = true;
  else if (info) event.cancel = true;
}

function gestisciGranata(event) {
  const projectile = event.projectile;
  if (!projectile?.isValid || proiettiliGestiti.has(projectile.id)) return;
  const source = event.source;
  if (!isPlayer(source) || !membroPartita(source.id) || partita?.stato !== STATO.ACTIVE_MATCH) return;
  const tipo = projectile.typeId;
  if (tipo !== "minecraft:snowball" && tipo !== "minecraft:egg") return;
  proiettiliGestiti.add(projectile.id);
  system.run(() => proiettiliGestiti.delete(projectile.id));
  const ctx = partita;
  const lanciatore = informazione(source.id);
  const stordente = tipo === "minecraft:egg";
  for (const target of world.getPlayers()) {
    const info = informazione(target.id);
    if (!info || !membroPartita(info.id, ctx) || sonoAlleati(info.team, lanciatore?.team) || target.dimension.id !== event.dimension.id) continue;
    const pos = target.location;
    const dx = pos.x - event.location.x;
    const dy = pos.y - event.location.y;
    const dz = pos.z - event.location.z;
    if (dx * dx + dy * dy + dz * dz > RAGGIO_GRANATA * RAGGIO_GRANATA) continue;
    if (protettiFino.get(target.id) > system.currentTick) continue;
    if (stordente) {
      safe(() => target.addEffect("slowness", 60, { amplifier: 4, showParticles: false }));
      safe(() => target.addEffect("blindness", 60, { amplifier: 0, showParticles: false }));
      target.sendMessage("§bGranata stordente! Movimento rallentato per 3 secondi.");
    } else {
      safe(() => target.applyDamage(8, { cause: EntityDamageCause.entityExplosion, damagingEntity: source }));
      target.sendMessage("§cGranata esplosa vicino a te.");
    }
  }
  safe(() => projectile.remove());
}

world.afterEvents.playerSpawn.subscribe(respawnPlayer);
world.afterEvents.entityDie.subscribe(eliminaPlayer);
world.afterEvents.playerLeave.subscribe(giocatoreLascia);
world.afterEvents.projectileHitBlock.subscribe(gestisciGranata);
world.afterEvents.projectileHitEntity.subscribe(gestisciGranata);
world.afterEvents.itemUse.subscribe(dopoUsoOggetto);

world.beforeEvents.entityHurt.subscribe(validaDanno);
world.beforeEvents.itemUse.subscribe(usaOggetto);
world.beforeEvents.playerBreakBlock.subscribe((event) => {
  if (informazione(event.player.id)) event.cancel = true;
});
world.beforeEvents.playerInteractWithBlock.subscribe(interazioneBlocco);
world.beforeEvents.playerInteractWithEntity.subscribe(interazioneEntita);

system.runTimeout(() => {
  inizializzaStatistiche();
  caricaConfigurazione();
  if (world.getPlayers().length > 0) {
    costruisciArena();
    aggiornaTabellone();
  }
  for (const player of world.getPlayers()) {
    if (!informazione(player.id)) {
      const info = { id: player.id, nome: nome(player), identita: player.scoreboardIdentity, team: undefined, classe: "assalto", kills: 0, stato: STATO.LOBBY };
      schede.set(player.id, info);
      preparaGiocatore(player);
      vaiAllaHub(player);
      daiMenuHub(player);
      system.runTimeout(() => { if (player.isValid) menuHub(player); }, 20);
    }
  }
}, 1);

export const gestioneDeathmatch = Object.freeze({
  get stato() { return partita?.stato ?? STATO.LOBBY; },
  get configurazione() { return { ...configurazione }; },
  leggiUltimaPartita,
  risultatoTempo,
  avviaPreparazione,
});
