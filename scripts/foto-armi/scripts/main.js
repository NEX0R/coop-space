// Mette in mano le armi una alla volta e cambia inquadratura: prima persona, da dietro, da davanti.
// Prima di ogni inquadratura lo schermo si colora per mezzo secondo: scripts/foto-armi.py aspetta quel colore
// per sapere quando scattare e che cosa sta guardando. Gira solo nel mondo delle foto.
import { ItemStack, system, world } from "@minecraft/server";
import { ARMI } from "./armi.js";

// Le due viste da fuori stanno dal lato della mano destra (il personaggio guarda verso +z): da dritto l'arma si
// vedrebbe di taglio. I numeri sono la posizione della telecamera rispetto ai piedi.
const VISTE = [
  { camera: null, colore: { red: 1, green: 0, blue: 1 } },
  { camera: { x: -2.3, y: 1.4, z: -1.7 }, colore: { red: 0, green: 1, blue: 1 } },
  { camera: { x: -2.1, y: 1.4, z: 2 }, colore: { red: 1, green: 1, blue: 0 } },
];
const NON_ESISTE = { red: 1, green: 0, blue: 0 };
const FINE = { red: 0, green: 1, blue: 0 };
const X = 5000.5; // lontano dal tutorial, che si costruisce da solo vicino a 0, 0
const Z = 5000.5;

const lampo = (player, fadeColor, tenuto = 0.5) => player.camera.fade({ fadeColor, fadeTime: { fadeInTime: 0, holdTime: tenuto, fadeOutTime: 0 } });

let posto;
async function posa(player) {
  const dim = world.getDimension("overworld");
  player.setGameMode("Creative");
  world.setTimeOfDay(6000);
  dim.setWeather("Clear");
  world.gameRules.doDayLightCycle = false;
  world.gameRules.doMobSpawning = false;
  player.teleport({ x: X, y: 100, z: Z }, { dimension: dim });
  await system.waitTicks(100);
  const terra = dim.getTopmostBlock({ x: X, z: Z })?.location.y ?? 99;
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) dim.setBlockType({ x: X + x, y: terra + 1, z: Z + z }, "minecraft:smooth_stone");
  posto = { x: X, y: terra + 2, z: Z };
  player.teleport(posto, { dimension: dim, rotation: { x: 0, y: 0 } });
  player.onScreenDisplay.hideAllExcept([]);
  await system.waitTicks(100); // la visuale smette di oscillare dopo lo spostamento
}

async function giro(player) {
  await posa(player);
  const zaino = player.getComponent("minecraft:inventory").container;
  zaino.clearAll();
  player.selectedSlotIndex = 0;
  for (const id of ARMI) {
    let esiste = true;
    try {
      zaino.setItem(0, new ItemStack(id, 1));
    } catch {
      esiste = false;
      zaino.setItem(0, undefined);
    }
    await system.waitTicks(20); // l'animazione di quando si cambia oggetto
    for (const v of VISTE) {
      lampo(player, esiste ? v.colore : NON_ESISTE);
      const p = posto;
      player.teleport(p, { rotation: { x: 0, y: 0 } }); // sempre dritto, anche se qualcuno ha mosso il mouse
      if (v.camera) player.camera.setCamera("minecraft:free", { location: { x: p.x + v.camera.x, y: p.y + v.camera.y, z: p.z + v.camera.z }, facingLocation: { x: p.x - 0.2, y: p.y + 0.95, z: p.z + 0.2 } });
      else player.camera.clear();
      await system.waitTicks(50);
    }
  }
  player.camera.clear();
  lampo(player, FINE, 3);
}

let partito = false;
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn || partito) return;
  partito = true;
  system.runTimeout(() => giro(player).catch((e) => console.error(`foto-armi: ${e}`)), 60);
});
