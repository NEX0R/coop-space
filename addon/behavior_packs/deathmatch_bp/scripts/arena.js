// Dove si gioca: la città in rovina (costruita dal codice) e le mappe costruite da voi, salvate nel mondo.
// Qui ci sono solo le cose che toccano il mondo; i calcoli stanno in citta.js e mappe.js.
import { world, system, BlockVolume } from "@minecraft/server";
import { progettoCitta, VERSIONE_CITTA, LATO } from "./citta.js";
import { ID_CITTA, MAX_MAPPE, facceMuri, normalizzaMappa, spezza } from "./mappe.js";

const CHIAVE_CITTA = "coop:dm_citta"; // { versione, origine }: scritta solo quando la città è finita e controllata
const CHIAVE_INDICE = "coop:dm_mappe"; // elenco degli id delle mappe vostre
const chiaveMappa = (id) => `coop:dm_mappa_${id}`;
const RIEMPIMENTI_PER_TICK = 12;

const dim = () => world.getDimension("overworld");
let progetto;
const progettoUnaVolta = () => (progetto ??= progettoCitta());
const leggiJson = (chiave) => {
  try {
    const raw = world.getDynamicProperty(chiave);
    return typeof raw === "string" ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
};
const scriviJson = (chiave, valore) => world.setDynamicProperty(chiave, valore === undefined ? undefined : JSON.stringify(valore));

// ---------- Zone caricate e lavori lunghi ----------

// Carica una zona del mondo (anche se nessuno è lì vicino), fa il lavoro e poi la lascia andare.
export async function conZona(id, area, lavoro) {
  const tam = world.tickingAreaManager;
  const opzioni = { dimension: dim(), from: area.min, to: area.max };
  if (tam.hasTickingArea(id)) tam.removeTickingArea(id);
  if (!tam.hasCapacity(opzioni)) throw new Error("la zona è troppo grande da caricare tutta insieme");
  let pronta = false, errore;
  tam.createTickingArea(id, opzioni).then(() => (pronta = true), (e) => (errore = e));
  for (let t = 0; t < 600 && !pronta && !errore; t += 5) await attendi(5);
  try {
    if (!pronta) throw new Error(`la zona non si è caricata (${errore ?? "troppo tempo"})`);
    return await lavoro(dim());
  } finally {
    try {
      tam.removeTickingArea(id);
    } catch {
      // già tolta
    }
  }
}

export const attendi = (tick) => new Promise((ok) => system.runTimeout(ok, tick));

// Riempie tante scatole { da, a, blocco } un po' per tick, senza bloccare il gioco.
function riempi(scatole, filtro) {
  return new Promise((ok, ko) => {
    system.runJob(
      (function* () {
        try {
          let n = 0;
          for (const s of scatole)
            for (const pezzo of spezza(s)) {
              const [x1, y1, z1] = pezzo.da, [x2, y2, z2] = pezzo.a;
              dim().fillBlocks(new BlockVolume({ x: x1, y: y1, z: z1 }, { x: x2, y: y2, z: z2 }), `minecraft:${pezzo.blocco}`, filtro ? { blockFilter: filtro } : undefined);
              if (++n % RIEMPIMENTI_PER_TICK === 0) yield;
            }
          ok();
        } catch (e) {
          ko(e);
        }
      })(),
    );
  });
}

// ---------- La città in rovina ----------

export const statoCitta = () => leggiJson(CHIAVE_CITTA);
export const cittaPronta = () => statoCitta()?.versione === VERSIONE_CITTA;

export function posizioneMondo([x, y, z], origine = statoCitta()?.origine) {
  return { x: origine.x + x, y: origine.y + y, z: origine.z + z };
}

// Il rettangolo che la città occupa (con la hub fuori dalle mura, a sud), in coordinate del mondo.
function ingombroCitta(origine) {
  return { min: { x: origine.x - 1, y: origine.y - 4, z: origine.z - 1 }, max: { x: origine.x + LATO, y: origine.y + 31, z: origine.z + 81 } };
}

const giaIn = new Set();
// Costruisce la città con l'angolo nord-ovest del terreno in `origine` (y = il pavimento). Scrive la proprietà solo se
// alla fine tutti i blocchi di controllo ci sono: altrimenti al prossimo avvio si riprova.
export async function costruisciCitta(origine) {
  if (giaIn.has("citta")) throw new Error("la città si sta già costruendo");
  giaIn.add("citta");
  try {
    const p = progettoUnaVolta();
    return await conZona("coop_dm_citta", ingombroCitta(origine), async (d) => {
      const sposta = ([x, y, z]) => [origine.x + x, origine.y + y, origine.z + z];
      await riempi(p.ops.map((o) => ({ da: sposta(o.da), a: sposta(o.a), blocco: o.blocco })));
      const mancanti = p.controlli.filter((c) => d.getBlock(posizioneMondo(c.pos, origine))?.typeId !== `minecraft:${c.blocco}`);
      if (mancanti.length) throw new Error(`mancano ${mancanti.length} blocchi di controllo (es. ${mancanti[0].blocco} a ${mancanti[0].pos})`);
      scriviJson(CHIAVE_CITTA, { versione: VERSIONE_CITTA, origine });
      preparaTabellone();
      try {
        world.setDefaultSpawnLocation(posizioneMondo(p.hub, origine));
      } catch {
        // non importante
      }
      return p.ops.length;
    });
  } finally {
    giaIn.delete("citta");
  }
}

// Il terreno attorno al punto di partenza è piatto e vuoto? Solo allora la città si costruisce da sola
// (in un mondo già usato non deve cancellare niente: lì si costruisce dal menu, scegliendo dove).
async function terrenoLibero() {
  const centro = { min: { x: -32, y: -64, z: -32 }, max: { x: 31, y: 0, z: 48 } };
  return conZona("coop_dm_controllo", centro, async (d) => {
    const alti = new Set(), tipi = new Set();
    for (let x = -32; x <= 31; x += 7)
      for (let z = -32; z <= 48; z += 8) {
        const b = d.getTopmostBlock({ x, z });
        if (!b) return undefined;
        alti.add(b.y);
        tipi.add(b.typeId);
      }
    if (alti.size !== 1 || tipi.size !== 1) return undefined;
    return { x: -32, y: [...alti][0], z: -32 };
  });
}

export async function avviaCitta() {
  if (cittaPronta()) return "pronta";
  const vecchia = statoCitta();
  const origine = vecchia?.origine ?? (await terrenoLibero());
  if (!origine) return "terreno occupato";
  await costruisciCitta(origine);
  return "costruita";
}

export function mappaCitta() {
  const s = statoCitta();
  if (s?.versione !== VERSIONE_CITTA) return undefined;
  const p = progettoUnaVolta(), w = (pos) => posizioneMondo(pos, s.origine);
  return {
    id: ID_CITTA,
    nome: "Città in rovina",
    area: { min: w([0, 1, 0]), max: w([LATO - 1, 27, LATO - 1]) },
    rinascita: { blu: p.rinascita.blu.map(w), rossi: p.rinascita.rossi.map(w), tutti: p.rinascita.tutti.map(w) },
    attesa: null,
    muri: true,
    fissa: true,
  };
}

export function posizioneHub() {
  const s = statoCitta();
  if (s?.versione === VERSIONE_CITTA) return posizioneMondo(progettoUnaVolta().hub, s.origine);
  try {
    const sp = world.getDefaultSpawnLocation();
    if (sp.y < 30000) return { x: sp.x + 0.5, y: sp.y, z: sp.z + 0.5 };
  } catch {
    // niente
  }
  return undefined;
}

export function vaiAllaHub(player) {
  const hub = posizioneHub();
  if (hub) player.teleport(hub, { dimension: dim(), keepVelocity: false });
}

// ---------- Il tabellone della hub ----------
// Tre pannelli 3D (entità coop:dm_tabellone) con davanti una scritta (coop:dm_scritta): il testo è il nome della
// scritta, sempre girato verso chi guarda e leggibile da lontano. Al posto dei cartelli di prima, che si tolgono.
const VECCHI_CARTELLI = [[27, 1, 67], [29, 1, 67], [31, 1, 67], [33, 1, 67], [35, 1, 67]];
const testi = [];
const ALTEZZA_SCRITTA = 1.15; // la scritta cresce verso l'alto: parte dal fondo dello schermo
const DAVANTI = 0.45; // verso la hub (sud)

function trova(tipo, tag) {
  try {
    return dim().getEntities({ type: tipo, tags: [tag] });
  } catch {
    return [];
  }
}

// Mette pannelli e scritte che mancano (solo dove la zona è caricata) e toglie i doppioni. Dà quanti pannelli ci sono.
export function preparaTabellone() {
  const s = statoCitta();
  if (s?.versione !== VERSIONE_CITTA) return 0;
  const d = dim();
  let pronti = 0;
  for (const pos of VECCHI_CARTELLI)
    try {
      const b = d.getBlock(posizioneMondo(pos, s.origine));
      if (b?.typeId === "minecraft:standing_sign") b.setType("minecraft:air");
    } catch {
      // zona non caricata
    }
  progettoUnaVolta().tabellone.forEach((pos, i) => {
    const w = posizioneMondo(pos, s.origine);
    try {
      if (!d.getBlock(w)) return; // zona non caricata: ci si riprova dopo
    } catch {
      return;
    }
    for (const [tipo, tag, dove] of [
      ["coop:dm_tabellone", `dm_pannello_${i}`, w],
      ["coop:dm_scritta", `dm_scritta_${i}`, { x: w.x, y: w.y + ALTEZZA_SCRITTA, z: w.z + DAVANTI }],
    ]) {
      const presenti = trova(tipo, tag);
      for (const doppio of presenti.slice(1)) doppio.remove();
      let e = presenti[0];
      if (!e) {
        e = d.spawnEntity(tipo, dove);
        e.addTag(tag);
      } else if (Math.abs(e.location.x - dove.x) + Math.abs(e.location.y - dove.y) + Math.abs(e.location.z - dove.z) > 0.05) e.teleport(dove);
      if (tipo === "coop:dm_scritta" && testi[i] !== undefined && e.nameTag !== testi[i]) e.nameTag = testi[i];
    }
    pronti++;
  });
  return pronti;
}

export function aggiornaCartello(indice, testo) {
  testi[indice] = testo;
  const e = trova("coop:dm_scritta", `dm_scritta_${indice}`)[0];
  if (e) {
    if (e.nameTag !== testo) e.nameTag = testo;
  }
  else preparaTabellone();
}

// Ogni 5 secondi: se qualcuno è vicino alla hub (zona caricata) e manca un pezzo del tabellone, si rimette.
system.runInterval(() => {
  if (world.getAllPlayers().length) preparaTabellone();
}, 100);

// ---------- Le mappe vostre ----------

const indice = () => {
  const l = leggiJson(CHIAVE_INDICE);
  return Array.isArray(l) ? l.filter((id) => typeof id === "string") : [];
};

export function leggiMappa(id) {
  if (id === ID_CITTA) return mappaCitta();
  const m = normalizzaMappa(leggiJson(chiaveMappa(id)));
  return m ? { ...m, id } : undefined;
}

// La città (se c'è) e poi le mappe vostre, nell'ordine in cui le avete fatte.
export function leggiMappe() {
  return [mappaCitta(), ...indice().map(leggiMappa)].filter(Boolean);
}

export const idMappeVostre = indice;

export function salvaMappa(mappa) {
  const ids = indice();
  if (!ids.includes(mappa.id)) {
    if (ids.length >= MAX_MAPPE) throw new Error(`ci sono già ${MAX_MAPPE} mappe: eliminane una`);
    ids.push(mappa.id);
  }
  const { fissa: _f, ...dati } = mappa;
  scriviJson(chiaveMappa(mappa.id), dati);
  scriviJson(CHIAVE_INDICE, ids);
}

export function eliminaMappa(id) {
  scriviJson(chiaveMappa(id), undefined);
  scriviJson(CHIAVE_INDICE, indice().filter((x) => x !== id));
}

// Muri invisibili: barriera sui 4 lati e sul soffitto, SOLO dove c'è aria (la costruzione non si tocca).
// togli = true li toglie: diventa aria solo la barriera che sta su quei lati.
export function muri(area, togli = false) {
  const scatole = facceMuri(area).map((f) => ({ ...f, blocco: togli ? "air" : "barrier" }));
  return conZona("coop_dm_muri", area, () => riempi(scatole, { includeTypes: [togli ? "minecraft:barrier" : "minecraft:air"] }));
}

world.afterEvents.worldLoad.subscribe(() => {
  system.runTimeout(async () => {
    try {
      const esito = await avviaCitta();
      if (esito === "costruita") console.log("[Deathmatch] Città in rovina costruita.");
      if (esito === "terreno occupato") console.log("[Deathmatch] Terreno già occupato: la città si costruisce dal menu del Deathmatch.");
    } catch (e) {
      console.warn(`[Deathmatch] Città non costruita: ${e?.message ?? e}`);
    }
  }, 40);
});
