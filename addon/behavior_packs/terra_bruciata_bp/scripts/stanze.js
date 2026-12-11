// Terra Bruciata, regole 14 e 20: quello che fanno da sole le stanze. Serra (grado 2: piante più veloci),
// Animali (galline e mucche nel recinto, al massimo una volta al giorno), Accesso (grado 2: 2 Bende alla rinascita).
import { ItemStack, system, world } from "@minecraft/server";
import { CAMPO, RECINTO } from "./bunker_dati.js";
import { aMondo, grado, origineSalvata } from "./bunker.js";
import { animali, mancantiAnimali, pianteSerra, rinascita } from "./gradi.js";
import { dai } from "./pannello.js";

const PIANTE = ["minecraft:wheat", "minecraft:carrots", "minecraft:potatoes"];

// Serra al grado 2: ogni 15 secondi 6 piante a caso del campo crescono di un passo (al grado 1 crescono da sole, piano).
function serra(dim, o) {
  if (grado("serra") < 2) return;
  for (let k = 0; k < pianteSerra(grado("serra")); k++) {
    const x = CAMPO.x1 + Math.floor(Math.random() * (CAMPO.x2 - CAMPO.x1 + 1));
    const z = CAMPO.z1 + Math.floor(Math.random() * (CAMPO.z2 - CAMPO.z1 + 1));
    const b = dim.getBlock(aMondo(o, { x, y: 1, z }));
    if (!b || !PIANTE.includes(b.typeId)) continue;
    const g = b.permutation.getState("growth");
    if (typeof g === "number" && g < 7) b.setPermutation(b.permutation.withState("growth", g + 1));
  }
}

// Animali: quanti ce ne sono nel recinto; quelli che mancano tornano, ma al massimo una volta al giorno.
function recinto(dim, o) {
  const da = aMondo(o, { x: RECINTO.x1 + 1, y: 1, z: RECINTO.z1 + 1 });
  const volume = { x: RECINTO.x2 - RECINTO.x1 - 2, y: 3, z: RECINTO.z2 - RECINTO.z1 - 2 };
  const ci = {};
  for (const tipo of Object.keys(animali(1))) ci[tipo] = dim.getEntities({ type: tipo, location: da, volume }).length;
  const manca = mancantiAnimali(ci, grado("animali"));
  if (!Object.keys(manca).length || world.getDynamicProperty("coop:tb_animali_giorno") === world.getDay()) return;
  world.setDynamicProperty("coop:tb_animali_giorno", world.getDay());
  for (const [tipo, n] of Object.entries(manca))
    for (let k = 0; k < n; k++) dim.spawnEntity(tipo, { x: da.x + 0.5 + (k % 3), y: da.y, z: da.z + 0.5 + Math.floor(k / 3) });
}

system.runInterval(() => {
  const o = origineSalvata();
  if (!o) return;
  const dim = world.getDimension("overworld");
  try {
    if (!dim.isChunkLoaded(aMondo(o, { x: CAMPO.x1, y: 1, z: CAMPO.z1 }))) return;
    serra(dim, o);
    recinto(dim, o);
  } catch {
    // zona non caricata
  }
}, 300);

// Accesso al grado 2: chi rinasce (dopo essere morto) ha 2 Bende in tasca.
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn || !origineSalvata() || grado("accesso") < 2) return;
  const r = rinascita(grado("accesso"));
  // Regola 78: le Bende direttamente in mano (nello slot scelto, se è vuoto).
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (r.bende && inv && !inv.getItem(player.selectedSlotIndex)) inv.setItem(player.selectedSlotIndex, new ItemStack("coop:bende", r.bende));
  else if (r.bende) dai(player, "bende", r.bende);
  if (r.cibo_scatola) dai(player, "cibo_scatola", r.cibo_scatola);
  if (r.resistenza) player.addEffect("resistance", r.resistenza * 20, { amplifier: 0 });
  player.onScreenDisplay.setActionBar(`§aLa Camera ti ha dato ${r.bende} Bende${r.cibo_scatola ? ` e ${r.cibo_scatola} Cibo in scatola` : ""}.`);
});
