// Eclissi Viola: script principale. Solo API stabili di @minecraft/server 2.11.0.
// Storia e regole: progetti/eclissi-viola/documento-di-gioco.md e piano-prologo.md.
// Passo 2 (prova tecnica): dimensioni, ingresso nella Discarica nei mondi nuovi, piattaforma messa dal codice.
import { GameMode, Player, system, world } from "@minecraft/server";
import { bloccoPiattaforma, eMondoNuovo, SEGNO_CENTRO } from "./logica.js";

// Sostituito da npm run package con la versione del pacchetto.
const VERSIONE = "__VERSIONE_COOP__";
const DISCARICA = "coop:discarica";
const PRIGIONE = "coop:prigione";
const CENTRO = { x: 0, y: 64, z: 0 }; // centro della piattaforma di prova nella Discarica
const SOPRA = { x: 0.5, y: CENTRO.y + 1, z: 0.5 };
const PROLOGO = "coop:ev_prologo"; // proprietà del giocatore: assente, "discarica", "fatto"

// Le dimensioni si registrano solo qui, all'avvio del mondo. Nascono vuote: tutto lo mette il codice.
system.beforeEvents.startup.subscribe((evento) => {
  for (const id of [DISCARICA, PRIGIONE]) {
    try {
      evento.dimensionRegistry.registerCustomDimension(id);
    } catch (e) {
      console.warn(`Eclissi Viola: dimensione ${id} non registrata (${e})`);
    }
  }
});

// "nuovo" o "vecchio", deciso una volta sola la prima volta che la mod vede il mondo.
function statoMondo() {
  let stato = world.getDynamicProperty("coop:ev_mondo");
  if (stato === undefined) {
    stato = eMondoNuovo(world.getAbsoluteTime()) ? "nuovo" : "vecchio";
    world.setDynamicProperty("coop:ev_mondo", stato);
  }
  return stato;
}
world.afterEvents.worldLoad.subscribe(() => statoMondo());

function costruisciPiattaforma(dim) {
  for (let dx = -4; dx <= 4; dx++) {
    for (let dz = -4; dz <= 4; dz++) dim.setBlockType({ x: CENTRO.x + dx, y: CENTRO.y, z: CENTRO.z + dz }, bloccoPiattaforma(dx, dz));
  }
  world.setDynamicProperty("coop:ev_piattaforma", true);
}

// Aspetta che la zona sia caricata (una dimensione nuova non lo è subito), tenendo fermo il giocatore
// in aria, poi controlla la piattaforma: se non c'è la costruisce, se doveva esserci lo dice in chat.
function preparaDiscarica(player) {
  const dim = world.getDimension(DISCARICA);
  let giri = 0;
  const id = system.runInterval(() => {
    giri++;
    if (!player.isValid) return system.clearRun(id);
    let blocco;
    try {
      blocco = dim.getBlock(CENTRO);
    } catch {
      blocco = undefined; // zona non ancora caricata
    }
    if (!blocco) {
      if (giri > 200) {
        system.clearRun(id);
        player.sendMessage("§cEclissi Viola: la Discarica non si è caricata.");
      } else player.teleport(SOPRA, { dimension: dim });
      return;
    }
    system.clearRun(id);
    const costruita = world.getDynamicProperty("coop:ev_piattaforma") === true;
    if (blocco.typeId !== SEGNO_CENTRO) {
      if (costruita) player.sendMessage("§c(prova) La piattaforma NON c'è più: i blocchi messi dal codice non si sono salvati. La rifaccio.");
      costruisciPiattaforma(dim);
    } else if (costruita) {
      player.sendMessage("§a(prova) Piattaforma ritrovata: i blocchi messi dal codice si salvano.");
    }
    player.teleport(SOPRA, { dimension: dim });
  }, 1);
}

function entraNellaDiscarica(player) {
  player.setDynamicProperty(PROLOGO, "discarica");
  if (player.getGameMode() === GameMode.Survival) player.setGameMode(GameMode.Adventure);
  player.teleport(SOPRA, { dimension: world.getDimension(DISCARICA) });
  preparaDiscarica(player);
}

// Rifugio provvisorio (per ora solo una piattaforma nella Prigione): fine del prologo.
function vaiAlRifugio(player) {
  const dim = world.getDimension(PRIGIONE);
  player.setDynamicProperty(PROLOGO, "fatto");
  if (player.getGameMode() === GameMode.Adventure) player.setGameMode(GameMode.Survival);
  player.teleport(SOPRA, { dimension: dim });
  let giri = 0;
  const id = system.runInterval(() => {
    giri++;
    if (!player.isValid || giri > 200) return system.clearRun(id);
    try {
      if (!dim.getBlock(CENTRO)) return player.teleport(SOPRA, { dimension: dim });
    } catch {
      return player.teleport(SOPRA, { dimension: dim });
    }
    system.clearRun(id);
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) dim.setBlockType({ x: dx, y: CENTRO.y, z: dz }, "minecraft:stone_bricks");
    player.teleport(SOPRA, { dimension: dim });
    player.sendMessage("§7Il Rifugio: in costruzione.");
  }, 1);
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn) return;
  player.sendMessage(`§5Eclissi Viola ${VERSIONE} attivo.`);
  if (player.getDynamicProperty(PROLOGO) === undefined && statoMondo() === "nuovo") entraNellaDiscarica(player);
  else if (player.dimension.id === DISCARICA) preparaDiscarica(player);
});

// Nella Discarica: avventura (non si rompono blocchi) e chi cade nel vuoto torna sulla piattaforma.
system.runInterval(() => {
  for (const player of world.getPlayers()) {
    if (player.dimension.id !== DISCARICA) continue;
    if (player.getGameMode() === GameMode.Survival) player.setGameMode(GameMode.Adventure);
    if (player.location.y < CENTRO.y - 40) player.teleport(SOPRA);
  }
}, 10);

// Comandi di prova (servono i trucchi): /scriptevent coop:ev_prologo e /scriptevent coop:ev_rifugio.
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
  if (!(sourceEntity instanceof Player)) return;
  if (id === "coop:ev_prologo") entraNellaDiscarica(sourceEntity);
  else if (id === "coop:ev_rifugio") vaiAlRifugio(sourceEntity);
});
