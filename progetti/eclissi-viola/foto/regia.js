// Regia delle foto: gira SOLO nella copia della mod dentro il mondo "Eclissi Viola - foto" (scatta.mjs). Mai in addon/.
// Prima di ogni foto lo schermo si colora per mezzo secondo (magenta e ciano a turno; rosso = non riuscita; verde =
// fine): fotografo.py aspetta quel colore per sapere quando scattare. La scena d'apertura parte da sola, è quella vera.
// Uno scatto: fai (prepara, può durare), camera (dove si guarda; senza = occhi del giocatore), durante (12 tick dopo il
// colore: per quello che dura poco e per i menu, che coprirebbero il colore), poi (rimette a posto).
import { system, world } from "@minecraft/server";
import { uiManager } from "@minecraft/server-ui";
import { inScena } from "./prologo.js";
import { aspettaChunk, chunkCostruito, DISCARICA } from "./discarica.js";
import { ARENA, ARENA_BOIA, CENTRO_ONDE, cima, FONDO, IMBOCCO, ONDE, PARTENZA, PORTALE, RICORDI } from "./discarica_dati.js";
import { bossVivi } from "./portale.js";
import { colpoATerra } from "./boia.js";
import { entitaDi } from "./demoni.js";
import { PRIGIONE, vaiAlRifugio } from "./rifugio.js";
import { ALTARE, PIANO } from "./rifugio_dati.js";
import { parla } from "./custode.js";
import { usaAltare } from "./potenziamenti.js";
import { ELENCO } from "./elenco.js";
import { SCELTA } from "./scelta.js";

const COLORI = [{ red: 1, green: 0, blue: 1 }, { red: 0, green: 1, blue: 1 }];
const ROSSO = { red: 1, green: 0, blue: 0 };
const VERDE = { red: 0, green: 1, blue: 0 };
const lampo = (p, fadeColor, holdTime = 0.5) => p.camera.fade({ fadeColor, fadeTime: { fadeInTime: 0, holdTime, fadeOutTime: 0 } });
const aspetta = (t) => system.waitTicks(t);
async function finche(cosa, massimo = 1200) {
  for (let t = 0; t < massimo; t += 5) {
    try {
      if (cosa()) return;
    } catch {
      // zona non ancora pronta
    }
    await aspetta(5);
  }
  throw new Error("attesa troppo lunga");
}
const dim = () => world.getDimension(DISCARICA);
const pulita = (p) => {
  p.onScreenDisplay.hideAllExcept([]);
  p.addEffect("invisibility", 20000, { showParticles: false });
};
const normale = (p) => {
  p.onScreenDisplay.resetHudElementsVisibility();
  p.removeEffect("invisibility");
};

// Dagli occhi del giocatore (alti 1,62): il gioco non inclina la testa di un giocatore vero, la telecamera sì.
const occhi = (piedi, verso) => ({ location: { ...piedi, y: piedi.y + 1.62 }, facingLocation: verso });

const RICORDO = RICORDI[0];
const fisso = (location, facingLocation) => () => ({ location, facingLocation });

// ---- i cadaveri della radura
const cadaveri = () => dim().getEntities({ type: "coop:cadavere_braccio" });
const scelto = (armato, aspetto) =>
  cadaveri().filter((c) => c.getProperty("coop:armato") === armato && (armato || c.getProperty("coop:aspetto") === aspetto))
    .sort((a, b) => Math.hypot(a.location.x, a.location.z + 5) - Math.hypot(b.location.x, b.location.z + 5))[0];
// La telecamera sta dalla parte del centro della radura (mai dentro un muro), all'altezza degli occhi.
function vicinoA(e, d = 2.3, su = 1.9) {
  const { x, y, z } = e.location;
  const vx = 0.5 - x;
  const vz = -5.5 - z;
  const l = Math.hypot(vx, vz) || 1;
  return { location: { x: x + (vx / l) * d, y: y + su, z: z + (vz / l) * d }, facingLocation: { x, y: y + 0.2, z } };
}
const cadavere = (armato, aspetto) => ({ fai: pulita, camera: () => vicinoA(scelto(armato, aspetto)) });

// ---- l'arena vuota (Discarica senza fine): nemici in fila, girati verso la telecamera
const TIPI = ["mutato", "bruto", "sentinella", "sputatore", "strisciante", "boia"];
const posto = (k) => ({ x: ONDE.x - 10 + k * 4 + 0.5, y: FONDO + 1, z: ONDE.z + 4.5 });
let vivi = [];
async function mettiNemici(p) {
  pulita(p);
  await new Promise((fatto) => aspettaChunk(p, { ...CENTRO_ONDE, z: CENTRO_ONDE.z - 9 }, fatto));
  await finche(() => [-1, 0, 1].every((a) => [-1, 0, 1].every((b) => chunkCostruito(dim(), ONDE.x + a * 14, ONDE.z + b * 14))));
  await aspetta(80);
  vivi = TIPI.map((tipo, k) => {
    const e = dim().spawnEntity(entitaDi(tipo), posto(k), { spawnEvent: tipo === "boia" ? "coop:in_scena" : tipo === "sentinella" ? "coop:pattuglia" : "coop:dorme", initialRotation: 180 });
    if (tipo === "bruto") e.triggerEvent("coop:bruto");
    return e;
  });
  await aspetta(100);
}
const nemico = (k) => ({
  fai: (p) => (k === 0 ? mettiNemici(p) : undefined),
  camera: () => {
    const { x, y, z } = vivi[k].location;
    const alto = TIPI[k] === "strisciante" ? 0.4 : TIPI[k] === "bruto" || TIPI[k] === "boia" ? 1.5 : 1.1;
    return { location: { x: x + 1, y: y + alto + 0.7, z: z - (alto > 1.4 ? 4 : 3) }, facingLocation: { x, y: y + alto, z } };
  },
});
// La foto si scatta circa 30 tick dopo il colore: i cinque nemici muoiono 8 tick prima, tutti per mano del giocatore.
const frenesia = {
  fai: (p) => {
    normale(p);
    vivi[5].remove();
    p.teleport({ x: ONDE.x + 0.5, y: FONDO + 1, z: ONDE.z - 1 }, { rotation: { x: 5, y: 0 } });
  },
  durante: (p) =>
    system.runTimeout(() => {
      for (const e of vivi.slice(0, 5)) e.applyDamage(1000, { cause: "entityAttack", damagingEntity: p });
    }, 10),
};
const corpo = (k) => ({
  fai: async (p) => {
    if (k > 0) return;
    pulita(p);
    await aspetta(20);
  },
  camera: () => {
    const corpi = dim().getEntities({ type: "coop:corpo_mutato" }).filter((e) => e.getProperty("coop:tipo") === k);
    if (corpi.length !== 1) throw new Error(`corpi trovati al posto ${k}: ${corpi.length}`);
    const { x, y, z } = corpi[0].location;
    return { location: { x: x + 1.3, y: y + 2, z: z - 2 }, facingLocation: { x, y: y + 0.2, z } };
  },
});

// ---- l'arena del Boia
async function vai(p, dove) {
  p.addEffect("resistance", 4000, { amplifier: 255, showParticles: false });
  await new Promise((fatto) => aspettaChunk(p, dove, fatto));
  await finche(() => chunkCostruito(dim(), ARENA.x, ARENA.z) && chunkCostruito(dim(), PORTALE.x, PORTALE.z));
}
const versoArena = (piedi) => () => occhi(piedi, { x: ARENA.x + 0.5, y: FONDO + 2.4, z: ARENA.z + 0.5 });
const LONTANO = { x: 29.5, y: FONDO + 1, z: 353.5 };
const INGRESSO = { x: 24.5, y: FONDO + 1, z: 360.5 };

const SCATTI = {
  // radura
  risveglio: { fai: (p) => (normale(p), p.teleport(PARTENZA, { facingLocation: { ...IMBOCCO, y: FONDO + 2 } })) },
  "radura dall'alto": { fai: pulita, camera: fisso({ x: 0.5, y: FONDO + 14, z: -15.5 }, { x: 0.5, y: FONDO + 1, z: -5.5 }) },
  "scarto tipo 1": cadavere(false, 0),
  "scarto tipo 2": cadavere(false, 1),
  "scarto tipo 3": cadavere(false, 2),
  "cadavere con l'arma": cadavere(true),
  "assorbire un cadavere": {
    fai: (p) => {
      normale(p);
      const v = vicinoA(scelto(false, 1), 1.9, 0);
      p.teleport(v.location, { facingLocation: v.facingLocation });
    },
    camera: () => {
      const v = vicinoA(scelto(false, 1), 1.9, 0);
      return occhi(v.location, v.facingLocation);
    },
    durante: () => system.runTimeout(() => scelto(false, 1).triggerEvent("coop:usato"), 12),
  },
  "Ricordo: il blocco": {
    fai: async (p) => {
      await finche(() => chunkCostruito(dim(), RICORDO.x, RICORDO.z));
      p.teleport({ x: RICORDO.x + 3.5, y: cima(RICORDO.x + 3, RICORDO.z), z: RICORDO.z - 1.5 });
    },
    camera: () => occhi({ x: RICORDO.x + 2.9, y: FONDO + 1, z: RICORDO.z - 1 }, { x: RICORDO.x + 0.5, y: FONDO + 1.5, z: RICORDO.z + 0.5 }),
  },
  "Ricordo: il testo": { fai: (p) => (p.camera.clear(), p.teleport({ x: RICORDO.x + 1.9, y: cima(RICORDO.x + 1, RICORDO.z), z: RICORDO.z + 0.5 }, { rotation: { x: 0, y: 0 } })) },
  // nemici
  ...Object.fromEntries(TIPI.map((t, k) => [`vivo: ${t}`, nemico(k)])),
  Frenesia: frenesia,
  ...Object.fromEntries(TIPI.slice(0, 5).map((t, k) => [`ucciso: ${t}`, corpo(k)])),
  // boia
  "Boia boss: da 27 blocchi": {
    fai: async (p) => {
      pulita(p);
      await vai(p, LONTANO);
      await finche(() => bossVivi().length === 1);
      await aspetta(80);
    },
    camera: versoArena(LONTANO),
  },
  "Boia boss: appena sveglio": { fai: (p) => void p.teleport(INGRESSO), camera: versoArena(INGRESSO), tieni: 40 },
  "Boia boss: colpo a terra": {
    fai: (p) => {
      bossVivi()[0].teleport(ARENA_BOIA);
      p.teleport({ ...ARENA_BOIA, z: ARENA_BOIA.z - 2.5 }, { facingLocation: ARENA_BOIA });
    },
    camera: fisso({ x: ARENA_BOIA.x + 6, y: FONDO + 3.6, z: ARENA_BOIA.z - 6 }, { x: ARENA_BOIA.x, y: FONDO + 2, z: ARENA_BOIA.z - 0.5 }),
    durante: () => system.runTimeout(() => colpoATerra(bossVivi()[0]), 3),
  },
  "portale acceso": {
    fai: async (p) => {
      for (const b of bossVivi()) b.kill();
      p.teleport({ x: ARENA.x + 0.5, y: FONDO + 1, z: ARENA.z + 4.5 });
      await aspetta(150);
    },
    camera: () => occhi({ x: ARENA.x + 3, y: FONDO + 1, z: ARENA.z + 4 }, { x: PORTALE.x + 0.5, y: FONDO + 3.4, z: PORTALE.z + 0.5 }),
  },
  // rifugio
  "Rifugio: arrivo": {
    fai: async (p) => {
      normale(p);
      p.camera.clear();
      vaiAlRifugio(p);
      const rif = world.getDimension(PRIGIONE);
      await finche(() => p.dimension.id === PRIGIONE && rif.getBlock({ x: ALTARE.x, y: PIANO + 1, z: ALTARE.z })?.typeId === "coop:altare_carne" && rif.getEntities({ type: "coop:custode" }).length > 0);
      await aspetta(260);
    },
  },
  Custode: { fai: pulita, camera: fisso({ x: 1.4, y: PIANO + 2.7, z: -5 }, { x: 0.5, y: PIANO + 2, z: -2.5 }) },
  Fucina: { camera: fisso({ x: -6, y: PIANO + 3, z: -3 }, { x: -11.5, y: PIANO + 1.6, z: 0.5 }) },
  "varco senza fine": { camera: fisso({ x: 6.5, y: PIANO + 3, z: -2 }, { x: 13.5, y: PIANO + 3, z: 0.5 }) },
  "manichini e cancello": { camera: fisso({ x: -1, y: PIANO + 3, z: 5 }, { x: -4, y: PIANO + 1.8, z: 12 }) },
  "menu della Custode": {
    fai: (p) => (normale(p), p.camera.clear(), p.teleport({ x: 0.5, y: PIANO + 1, z: -5.5 }, { rotation: { x: 0, y: 0 } })),
    durante: (p) => parla(p, "cosa_fare"),
    poi: (p) => uiManager.closeAllForms(p),
  },
  "menu dell'altare": {
    fai: (p) => (p.camera.clear(), p.teleport({ x: 0.5, y: PIANO + 1, z: 1.5 }, { rotation: { x: 20, y: 0 } })),
    durante: (p) => usaAltare(p, { x: ALTARE.x, y: PIANO + 1, z: ALTARE.z }),
    poi: (p) => uiManager.closeAllForms(p),
  },
};

async function giro(p) {
  await finche(() => inScena(p), 4000);
  await finche(() => !inScena(p), 4000);
  await aspetta(170);
  const nomi = SCELTA.flatMap((g) => ELENCO[g]);
  for (const [i, nome] of nomi.entries()) {
    const f = SCATTI[nome];
    let errore;
    let vista;
    try {
      await f.fai?.(p);
      vista = f.camera?.();
    } catch (e) {
      errore = e;
      console.warn(`foto ${nome}: ${e}`);
    }
    lampo(p, errore ? ROSSO : COLORI[i % 2]);
    if (f.durante) system.runTimeout(() => f.durante(p), 12);
    if (vista) p.camera.setCamera("minecraft:free", vista);
    else p.camera.clear();
    await aspetta(f.tieni ?? 45);
    try {
      f.poi?.(p);
    } catch (e) {
      console.warn(`foto ${nome}, dopo: ${e}`);
    }
    if (f.poi) await aspetta(10);
  }
  p.camera.clear();
  normale(p);
  lampo(p, VERDE, 3);
}

let partito = false;
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn || partito) return;
  partito = true;
  giro(player).catch((e) => console.error(`regia: ${e}`));
});
// In silenzio: le foto non hanno bisogno dei rumori.
system.runInterval(() => {
  for (const p of world.getPlayers()) {
    try {
      p.runCommand("stopsound @s");
    } catch {
      // giocatore appena uscito
    }
  }
}, 2);
