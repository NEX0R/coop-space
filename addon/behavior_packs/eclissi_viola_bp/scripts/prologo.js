// Eclissi Viola: il prologo nella Discarica (regole 9, 10 e 13 della scheda, cambiate il 07/12).
// Scena d'apertura (il Boia degli Scarti arriva dal vicolo e uccide il protagonista: non si gioca), risveglio tra
// i cadaveri degli altri Scarti, mezzi umani; uno solo ha le Braccia-spada: usandolo o colpendolo si prende il
// Braccio-spada. Tutti si assorbono, una volta per giocatore (regola 22).
import { EasingType, EntityComponentTypes, EquipmentSlot, InputPermissionCategory, ItemStack, Player, system, world } from "@minecraft/server";
import { CAMERA_COLPO, CAMERA_SCENA, CENTRO_RADURA, DISTANZA_COLPO, IMBOCCO, MIRA_COLPO, PARTENZA, cima, passoBoiaScena, postiCadaveri, S_BOIA_SCENA, S_BOIA_VISIBILE, stradaBoia } from "./discarica_dati.js";
import { chunkCostruito, DISCARICA } from "./discarica.js";
import { assorbiCadavere } from "./potenziamenti.js";
import { avvisa, riposaBarra } from "./barra.js";

export const PROLOGO = "coop:ev_prologo"; // proprietà del giocatore: assente, "discarica", "fatto"
const HA_BRACCIO = "coop:ev_braccio"; // true quando ha preso il Braccio-spada dal cadavere
const IN_SCENA = "coop:ev_scena"; // true durante la scena d'apertura
const SCENA_DI = "coop:ev_scena_di"; // sul Boia della scena: l'id del giocatore
const BRACCIO = "coop:braccio_spada";
export const BOIA = "coop:boia_scarti";
const CADAVERE = "coop:cadavere_braccio"; // uno Scarto morto, mezzo umano: uno solo ha le Braccia-spada
const BRACCIA = "coop:braccia"; // quante Braccia-spada si vedono sul cadavere (0-2)
const ARMATO = "coop:armato"; // true sul cadavere con le Braccia-spada
const ASPETTO = "coop:aspetto"; // quale dei 3 Scarti si vede (0-2); quello con le Braccia-spada è sempre lo 0
const NERO = { red: 0, green: 0, blue: 0 };
const BRILLA_DOPO = 600; // tick dal risveglio (30 secondi) prima che il cadavere giusto brilli

const nelPrologo = (p) => p.isValid && p.dimension.id === DISCARICA && p.getDynamicProperty(PROLOGO) === "discarica";
export const inScena = (p) => p.isValid && p.getDynamicProperty(IN_SCENA) === true;
const risvegli = new Map(); // id del giocatore → tick del risveglio (per far brillare il cadavere giusto)
const scene = new Map(); // id del giocatore → numero della sua scena: ricominciando, la scena vecchia si ferma

function sfuma(player, colore, entrata, tenuta, uscita) {
  try {
    player.camera.fade({ fadeTime: { fadeInTime: entrata, holdTime: tenuta, fadeOutTime: uscita }, fadeColor: colore });
  } catch {
    // la dissolvenza è solo scena
  }
}

// Durante la scena il giocatore non si muove e non gira la visuale.
function blocca(player, fermo) {
  try {
    player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, !fermo);
    player.inputPermissions.setPermissionCategory(InputPermissionCategory.Camera, !fermo);
  } catch {
    // giocatore appena uscito
  }
}

function inquadra(player, opzioni) {
  try {
    player.camera.setCamera("minecraft:free", opzioni);
  } catch {
    // la telecamera è solo scena
  }
}

// Durante la scena niente cuori, oggetti e mirino: è un filmato. Titoli e messaggi si vedono lo stesso.
function mostraBarre(player, si) {
  try {
    if (si) player.onScreenDisplay.resetHudElementsVisibility();
    else player.onScreenDisplay.hideAllExcept([]);
  } catch {
    // giocatore appena uscito
  }
}

// Appena entra: schermo nero, inventario vuoto (anche armatura e mano sinistra), giocatore fermo.
export function inizioRisveglio(player) {
  sfuma(player, NERO, 0, 3, 2);
  player.getComponent(EntityComponentTypes.Inventory)?.container?.clearAll();
  const equip = player.getComponent(EntityComponentTypes.Equippable);
  for (const slot of [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet, EquipmentSlot.Offhand]) equip?.setEquipment(slot);
  player.setDynamicProperty(HA_BRACCIO, undefined);
  togliBoiaDellaScena(player);
  player.setDynamicProperty(IN_SCENA, true);
  scene.set(player.id, (scene.get(player.id) ?? 0) + 1);
  blocca(player, true);
  mostraBarre(player, false);
}

// Quando è posato sul cumulo parte la scena: titolo, e intanto il Boia si mette in cammino in fondo al vicolo.
export function fineRisveglio(player) {
  preparaCadaveri(player, true);
  player.teleport(PARTENZA, { dimension: player.dimension, facingLocation: { ...IMBOCCO, y: PARTENZA.y + 1.6 } });
  inquadra(player, { location: CAMERA_SCENA, facingLocation: { ...IMBOCCO, y: IMBOCCO.y + 1 } });
  player.onScreenDisplay.setTitle("§5Anno 412 dell'Eclissi", { subtitle: { rawtext: [{ text: "§7" }, { translate: "coop.ev.discarica" }] }, fadeInDuration: 30, stayDuration: 60, fadeOutDuration: 30 });
  const numero = scene.get(player.id);
  system.runTimeout(() => scenaBoia(player, numero), 20);
}

function togliBoiaDellaScena(player) {
  try {
    for (const b of world.getDimension(DISCARICA).getEntities({ type: BOIA })) if (b.getDynamicProperty(SCENA_DI) === player.id) b.remove();
  } catch {
    // Discarica non caricata
  }
}

// Il Boia della scena arriva dal vicolo fino al giocatore (lo muove lo script: la scena va uguale con ogni
// difficoltà, anche pacifica) e lo colpisce. Nasce dove la telecamera non arriva (regola 42), appena quel pezzo di
// vicolo è costruito; se dopo 10 secondi non lo è, parte da più vicino, comunque dentro la nebbia.
function scenaBoia(player, numero, tentativi = 80) {
  const attuale = () => inScena(player) && scene.get(player.id) === numero;
  if (!attuale() || !nelPrologo(player)) return;
  const dim = player.dimension;
  let boia;
  let s = tentativi > 40 ? S_BOIA_SCENA : S_BOIA_SCENA - 18; // quanto gli manca per uscire dal vicolo
  try {
    const da = stradaBoia(s);
    if (!chunkCostruito(dim, da.x, da.z)) throw new Error("vicolo non ancora costruito");
    boia = dim.spawnEntity(BOIA, da, { spawnEvent: "coop:in_scena" });
  } catch {
    if (tentativi > 0) system.runTimeout(() => scenaBoia(player, numero, tentativi - 1), 5); // zona non ancora pronta
    else fineScena(player);
    return;
  }
  boia.setDynamicProperty(SCENA_DI, player.id);
  boia.playAnimation("animation.coop.boia.trascina", { controller: "coop_scena", stopExpression: "0" });
  let visto = false;
  let diLato = false;
  let giri = 0;
  const id = system.runInterval(() => {
    giri++;
    if (!player.isValid || !boia.isValid || !attuale()) {
      system.clearRun(id);
      if (boia.isValid) boia.remove();
      return;
    }
    if (s > 0) {
      s = Math.max(0, s - passoBoiaScena(s));
      boia.teleport(stradaBoia(s), { facingLocation: { ...stradaBoia(s - 1), ...(s < 1 ? player.location : {}), y: IMBOCCO.y + 1 } });
      if (!visto && s <= S_BOIA_VISIBILE) {
        visto = true;
        player.playSound("mob.ravager.roar", { pitch: 0.6 });
        avvisa(player, "§7Qualcosa si trascina fuori dal vicolo...");
        inquadra(player, { location: CAMERA_SCENA, facingEntity: boia, easeOptions: { easeTime: 1 } });
      }
      return;
    }
    const p = player.location;
    const b = boia.location;
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const d = Math.hypot(dx, dz);
    if (!diLato && d <= DISTANZA_COLPO) {
      diLato = true;
      inquadra(player, { location: CAMERA_COLPO, facingLocation: MIRA_COLPO, easeOptions: { easeTime: 1.4, easeType: EasingType.InOutSine } });
    }
    if (d > 2 && giri < 600) {
      const x = b.x + (dx / d) * passoBoiaScena(0);
      const z = b.z + (dz / d) * passoBoiaScena(0);
      // Sul cumulo sale piano, non di scatto.
      const y = b.y + Math.max(-0.2, Math.min(0.2, cima(x, z) - b.y));
      boia.teleport({ x, y, z }, { facingLocation: { x: p.x, y: y + 1, z: p.z } });
      return;
    }
    system.clearRun(id);
    colpo(player, boia, attuale);
  }, 1);
}

// Il colpo: il Boia alza il braccio e cala, lampo rosso, schermo nero. Non fa danno (entityHurt qui sotto).
function colpo(player, boia, attuale) {
  boia.playAnimation("animation.coop.boia.colpo", { controller: "coop_scena", stopExpression: "0" });
  system.runTimeout(() => {
    if (!player.isValid || !attuale()) return;
    player.playSound("game.player.hurt", { pitch: 0.8 });
    player.playSound("random.anvil_land", { pitch: 0.5, volume: 0.6 });
    sfuma(player, { red: 0.55, green: 0, blue: 0 }, 0.05, 0.25, 0.1);
    // Il nero parte a lampo finito: mandato prima, il gioco teneva il rosso per tutti e 4 i secondi (visto il 24/12).
    system.runTimeout(() => sfuma(player, NERO, 0.1, 3.7, 2.5), 11);
    system.runTimeout(() => attuale() && fineScena(player), 30);
  }, 10);
}

// Fine della scena (anche se era rimasta a metà): via il Boia, telecamera normale, giocatore libero.
export function fineScena(player) {
  if (!player.isValid) return;
  togliBoiaDellaScena(player);
  try {
    player.camera.clear();
  } catch {
    // niente telecamera da togliere
  }
  blocca(player, false);
  if (!inScena(player)) return mostraBarre(player, true);
  player.setDynamicProperty(IN_SCENA, undefined);
  // Cuori, oggetti e riga del Sangue tornano quando il nero comincia a schiarire.
  riposaBarra(player, 70);
  system.runTimeout(() => player.isValid && !inScena(player) && mostraBarre(player, true), 60);
  risvegli.set(player.id, system.currentTick);
  player.addEffect("slowness", 120, { amplifier: 1, showParticles: false });
  system.runTimeout(() => {
    if (!player.isValid) return;
    player.onScreenDisplay.setTitle("§7...", { subtitle: "§7ti risvegli tra gli scarti", fadeInDuration: 20, stayDuration: 50, fadeOutDuration: 20 });
  }, 60);
}

// Regola 10: i cadaveri degli Scarti nella radura, uno solo con le Braccia-spada. Ricominciando il prologo
// (`rimetti`) si rimettono tutti, con il cadavere giusto scelto di nuovo a caso.
function preparaCadaveri(player, rimetti, tentativi = 30) {
  system.runTimeout(() => {
    if (!nelPrologo(player)) return;
    const dim = player.dimension;
    try {
      const esistenti = dim.getEntities({ type: CADAVERE, location: CENTRO_RADURA, maxDistance: 24 });
      if (esistenti.length > 0 && !rimetti) return;
      for (const c of esistenti) c.remove();
      const { posti, armato } = postiCadaveri();
      posti.forEach((posto, i) => {
        const cadavere = dim.spawnEntity(CADAVERE, posto, { initialRotation: posto.giro });
        cadavere.setProperty(ARMATO, i === armato);
        cadavere.setProperty(BRACCIA, i === armato ? 2 : 0);
        cadavere.setProperty(ASPETTO, i === armato ? 0 : i % 3);
      });
    } catch {
      if (tentativi > 0) preparaCadaveri(player, true, tentativi - 1); // zona non ancora pronta
    }
  }, 20);
}

// Dopo 30 secondi dal risveglio, se non l'ha ancora preso, il cadavere giusto brilla appena.
system.runInterval(() => {
  for (const player of world.getPlayers()) {
    if (!nelPrologo(player) || inScena(player) || player.getDynamicProperty(HA_BRACCIO)) continue;
    const risveglio = risvegli.get(player.id) ?? -BRILLA_DOPO; // rientrato nel gioco: brilla subito
    if (system.currentTick - risveglio < BRILLA_DOPO) continue;
    try {
      const giusto = player.dimension.getEntities({ type: CADAVERE, location: CENTRO_RADURA, maxDistance: 24 }).find((c) => c.getProperty(ARMATO));
      if (!giusto) continue;
      const { x, y, z } = giusto.location;
      player.dimension.spawnParticle("minecraft:endrod", { x: x - 0.8 + Math.random() * 1.6, y: y + 0.2 + Math.random() * 0.8, z: z - 0.8 + Math.random() * 1.6 });
    } catch {
      // chunk non caricato
    }
  }
}, 8);

function haOggetto(player, id) {
  const inv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!inv) return false;
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === id) return true;
  return false;
}
const haBraccio = (player) => haOggetto(player, BRACCIO);
const GRUMO = "coop:grumo_sangue"; // regola 29: si paga Sangue per rigenerare la vita

// Dà il Braccio-spada se non ce l'ha (non cade mai alla morte: regola 13). La prima volta, l'OBIETTIVO.
export function prendiBraccio(player) {
  if (!haBraccio(player)) {
    const braccio = new ItemStack(BRACCIO);
    braccio.keepOnDeath = true;
    player.getComponent(EntityComponentTypes.Inventory)?.container?.addItem(braccio);
  }
  // Insieme al Braccio-spada arriva il Grumo di sangue (anche lui non cade alla morte).
  if (!haOggetto(player, GRUMO)) {
    const grumo = new ItemStack(GRUMO);
    grumo.keepOnDeath = true;
    player.getComponent(EntityComponentTypes.Inventory)?.container?.addItem(grumo);
  }
  if (player.getDynamicProperty(HA_BRACCIO)) return;
  player.setDynamicProperty(HA_BRACCIO, true);
  player.playSound("armor.equip_netherite", { pitch: 0.7 });
  player.onScreenDisplay.setTitle("§5OBIETTIVO", { subtitle: "§fuccidi tutti i demoni e scappa", fadeInDuration: 10, stayDuration: 80, fadeOutDuration: 20 });
  player.sendMessage("§5OBIETTIVO: §fuccidi tutti i demoni e scappa.");
}

// Rimette il Braccio-spada a chi l'aveva già preso (dopo la morte, se per qualche motivo è caduto).
export function ridaiBraccio(player) {
  if (player.getDynamicProperty(HA_BRACCIO)) prendiBraccio(player);
}

// Dal cadavere giusto, a chi non ha il Braccio-spada: la prima volta per ogni giocatore sparisce una delle due lame.
// Gli altri cadaveri (e quello giusto, una volta preso il braccio) si assorbono: +1 Sangue, una volta per giocatore.
function usaCadavere(cadavere, player) {
  if (!cadavere.isValid || inScena(player)) return;
  if (!cadavere.getProperty(ARMATO) || haBraccio(player)) {
    assorbiCadavere(player, cadavere);
    return;
  }
  if (!player.getDynamicProperty(HA_BRACCIO)) {
    const braccia = Number(cadavere.getProperty(BRACCIA) ?? 0);
    if (braccia > 0) cadavere.setProperty(BRACCIA, braccia - 1);
  }
  prendiBraccio(player);
}

// Usare il cadavere ("Strappa il Braccio-spada"). L'evento del gioco "giocatore usa un'entità" qui non scatta
// (provato sul server 1.26.66): scatta l'azione coop:usato del cadavere (minecraft:interact), che però non
// dice chi l'ha usato: è il giocatore più vicino, che deve stare a meno di 5 blocchi per arrivarci.
world.afterEvents.dataDrivenEntityTrigger.subscribe(
  ({ entity }) => {
    if (!entity.isValid || entity.dimension.id !== DISCARICA) return;
    const [player] = entity.dimension.getPlayers({ location: entity.location, closest: 1, maxDistance: 5 });
    if (player) usaCadavere(entity, player);
  },
  { entityTypes: [CADAVERE], eventTypes: ["coop:usato"] },
);

// Colpirlo vale come usarlo (sul telefono toccare = colpire). Il cadavere non si rompe (damage_sensor).
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
  if (hitEntity.typeId === CADAVERE && damagingEntity instanceof Player) usaCadavere(hitEntity, damagingEntity);
});

// Rientrando nel gioco a metà prologo: la scena rimasta a metà finisce, i cadaveri ci sono.
export function riprendiPrologo(player) {
  fineScena(player);
  if (nelPrologo(player)) preparaCadaveri(player, false);
}

// Durante la scena il colpo del Boia (e qualsiasi altro) non fa danno. I cadaveri non si rompono mai: lo dice
// già il loro damage_sensor, ma sul server 1.26.66 un colpo del giocatore li uccideva lo stesso.
world.beforeEvents.entityHurt.subscribe((evento) => {
  const ferito = evento.hurtEntity;
  if (ferito.typeId === CADAVERE) evento.cancel = true;
  else if (ferito instanceof Player && ferito.getDynamicProperty(IN_SCENA) === true) evento.cancel = true;
});
