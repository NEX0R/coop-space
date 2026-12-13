// Attachable (il modello che un oggetto ha in mano o indossato) per il visore del sito.
// Lo usano sia la costruzione (scripts/sito-contenuti.mjs, versione stabile) sia la pagina
// (sito/app.js, prototipi letti da GitHub): le viste devono essere le stesse nei due casi.
// Qui ci sono solo funzioni pure sui dati dei pack, niente browser e niente rete.

// Geometrie scritte nei due formati Bedrock -> { identificativo: geometria nel formato nuovo }
export function geometrieDa(j) {
  const out = {};
  if (!j) return out;
  for (const g of j["minecraft:geometry"] || []) if (g?.description?.identifier) out[g.description.identifier] = g;
  for (const [k, v] of Object.entries(j)) {
    if (!k.startsWith("geometry.") || !v || typeof v !== "object") continue;
    const id = k.split(":")[0];
    out[id] = { description: { identifier: id, texture_width: v.texturewidth, texture_height: v.textureheight }, bones: v.bones || [] };
  }
  return out;
}

// Copia della geometria senza le ossa nascoste (e i loro figli); con "solo" tiene solo quelle ossa.
export function filtraOssa(geo, nascoste, solo) {
  const ossa = geo.bones || [];
  const padre = new Map(ossa.map((o) => [o.name, o.parent]));
  const discendeDa = (nome, insieme) => {
    for (let n = nome, giri = 0; n && giri < 50; n = padre.get(n), giri++) if (insieme.has(n)) return true;
    return false;
  };
  const via = new Set(nascoste);
  const tieni = solo ? new Set(solo) : null;
  const bones = ossa
    .filter((o) => !discendeDa(o.name, via) && (!tieni || discendeDa(o.name, tieni)))
    .map((o) => (tieni && tieni.has(o.name) ? { ...o, parent: undefined } : o));
  return { ...geo, bones };
}

export const haCubi = (geo) => (geo?.bones || []).some((o) => (o.cubes || []).length && !o.neverRender);

// ---------- Molang minimo ----------
// Solo quello che serve a decidere cosa si vede: contesto dell'attachable (prima persona,
// mano o posto indossato) e le variabili assegnate in scripts.pre_animation con espressioni
// altrettanto semplici. Qualsiasi altra cosa (proprietà, query sul mondo...) vale "non lo so"
// (undefined): chi chiama lo dichiara in "anteprima parziale" invece di inventare.
export function valutaMolang(espr, contesto = {}, variabili = {}) {
  if (typeof espr === "boolean" || typeof espr === "number") return espr;
  if (typeof espr !== "string") return undefined;
  let sconosciuto = false;
  const valore = (nome) => {
    const breve = nome.split(".").pop();
    if (nome.startsWith("v.") || nome.startsWith("variable.")) {
      if (breve in variabili) return variabili[breve];
    } else if (["is_first_person", "item_slot"].includes(breve) && breve in contesto) return contesto[breve];
    sconosciuto = true;
    return 0;
  };
  const testo = espr.replace(/(?:context|c|variable|v|query|q)\.[a-zA-Z_][\w.]*/g, (nome) => JSON.stringify(valore(nome)));
  if (sconosciuto) return undefined;
  // Dopo le sostituzioni devono restare solo numeri, stringhe, true/false e operatori.
  const senzaStringhe = testo.replace(/'[^']*'|"[^"]*"/g, "0");
  if (!/^[\d\s.()=!<>&|+\-*/?:]*(?:(?:true|false)[\d\s.()=!<>&|+\-*/?:]*)*$/.test(senzaStringhe)) return undefined;
  if (/[^=!<>]=[^=]/.test(testo)) return undefined; // niente assegnazioni
  try {
    return Function(`"use strict"; return (${testo});`)();
  } catch {
    return undefined;
  }
}

// Le variabili di scripts.pre_animation: "v.x = c.is_first_person;" e simili, in ordine.
function variabiliPreAnimazione(scripts, contesto) {
  const variabili = {};
  let sconosciute = false;
  for (const riga of [].concat(scripts?.pre_animation || [])) {
    for (const pezzo of String(riga).split(";")) {
      const m = pezzo.match(/^\s*(?:v|variable)\.([a-zA-Z_]\w*)\s*=\s*(.+)$/);
      if (!m) {
        if (pezzo.trim()) sconosciute = true;
        continue;
      }
      const v = valutaMolang(m[2], contesto, variabili);
      if (v === undefined) sconosciute = true;
      else variabili[m[1]] = v;
    }
  }
  return { variabili, sconosciute };
}

// Ossa nascoste dai render controller in questo contesto (prima persona, terza, indossato).
function ossaNascoste(renderControllers, scripts, contesto) {
  const { variabili, sconosciute: preSconosciute } = variabiliPreAnimazione(scripts, contesto);
  const nascoste = [];
  let tutto = false;
  let sconosciute = preSconosciute;
  for (const rc of renderControllers) {
    for (const voce of rc?.part_visibility || []) {
      for (const [osso, espr] of Object.entries(voce || {})) {
        const v = valutaMolang(espr, contesto, variabili);
        if (v === undefined) sconosciute = true;
        else if (!v) {
          if (osso === "*") tutto = true;
          else nascoste.push(osso);
        }
      }
    }
  }
  return { nascoste, tutto, sconosciute };
}

// ---------- prima persona ----------
// La stessa catena di scripts/anteprima-prima-persona.py (ramo deathmatch-1v1), verificata
// sul braccio vuoto di Minecraft: braccio destro della prima persona (osso rightArm, perno
// [-5,22,0], rotazione [95,-45,115], posizione [13.5,-10,12]) -> rightitem -> animazione
// dell'attachable. Qui il braccio è un osso padre con un'animazione sintetica e le ossa
// dell'attachable ci stanno sotto con la loro animazione: così l'inclinazione dell'arma
// è quella del gioco, non una posa inventata dal visore.
export const BRACCIO_PRIMA_PERSONA = { pivot: [-5, 22, 0], rotation: [95, -45, 115], position: [13.5, -10, 12] };

function componiPrimaPersona(geo) {
  const nomi = new Set((geo.bones || []).map((o) => o.name));
  const bones = [
    { name: "__braccio", pivot: BRACCIO_PRIMA_PERSONA.pivot },
    ...(geo.bones || []).map((o) => (o.parent && nomi.has(o.parent) ? o : { ...o, parent: "__braccio" })),
  ];
  return { ...geo, bones };
}

// ---------- armature del gioco base ----------
// geometry.humanoid.armor.* non sta in un file suo nei bedrock-samples: è in
// models/entity/player_armor.json come geometry.player.armor.* , nel formato vecchio con
// eredità ("geometry.player.armor.helmet:geometry.player.armor1") e ossa "reset" (senza cubi).
export function geometriaArmaturaVanilla(j, geoId) {
  const pezzo = String(geoId || "").match(/^geometry\.(?:humanoid|player)\.armor\.(\w+)$/)?.[1];
  if (!j || !pezzo) return null;
  const grezze = {};
  for (const [k, v] of Object.entries(j)) {
    if (!k.startsWith("geometry.") || !v || typeof v !== "object") continue;
    const [id, padre] = k.split(":");
    grezze[id] = { padre, dati: v };
  }
  const risolvi = (id, giri = 0) => {
    const g = grezze[id];
    if (!g || giri > 5) return null;
    const base = g.padre ? risolvi(g.padre, giri + 1) : null;
    const ossa = new Map((base?.bones || []).map((o) => [o.name, { ...o }]));
    for (const o of g.dati.bones || []) {
      const prima = ossa.get(o.name) || {};
      const unita = { ...prima, ...o };
      if (o.reset) {
        delete unita.cubes;
        unita.neverRender = true;
      }
      delete unita.reset;
      ossa.set(o.name, unita);
    }
    return {
      description: {
        identifier: geoId,
        texture_width: g.dati.texturewidth ?? base?.description.texture_width ?? 64,
        texture_height: g.dati.textureheight ?? base?.description.texture_height ?? 32,
      },
      bones: [...ossa.values()],
    };
  };
  const geo = risolvi(`geometry.player.armor.${pezzo}`);
  return geo && haCubi(geo) ? geo : null;
}

// ---------- le viste di un attachable ----------
// descrizione: description dell'attachable; geo: geometria già risolta (o null);
// texture: percorso/URL già pronto per il visore; animazioni: { breve: { completo, dati } };
// renderControllers: gli oggetti dei controller nominati (quelli non trovati mancano);
// slotIndossato: "head"/"chest"/"legs"/"feet" se l'oggetto è indossabile, altrimenti null.
// Restituisce { geoId, texture, invisibile, viste: { prima?, terza?, indossato? }, parziale: [] }
// dove ogni vista è { geo, animazioni: { breve: dati }, avvia: [breve], primaPersona? }.
const CONTROLLER_NOTI = new Set(["controller.render.item_default", "controller.render.armor", "controller.render.item_sprite"]);

export function preparaAttachable({ descrizione: d, geo, texture, animazioni = {}, renderControllers = [], slotIndossato = null }) {
  const parziale = [];
  const geoId = d?.geometry?.default || Object.values(d?.geometry || {})[0] || null;
  if (Object.keys(d?.geometry || {}).length > 1)
    parziale.push("l'attachable ha più geometrie e il gioco sceglie quale usare: qui si vede quella predefinita");
  if (Object.keys(d?.textures || {}).length > 1 && !(Object.keys(d.textures).length === 2 && d.textures.enchanted))
    parziale.push("l'attachable ha più texture e il gioco sceglie quale usare: qui si vede quella predefinita");
  if (d?.textures?.enchanted) parziale.push("il brillio degli oggetti incantati non si vede");
  for (const nome of [].concat(d?.render_controllers || [])) {
    const chiave = typeof nome === "string" ? nome : Object.keys(nome || {})[0];
    if (chiave && !CONTROLLER_NOTI.has(chiave) && !renderControllers.some((rc) => rc?.__nome === chiave))
      parziale.push(`render controller ${chiave} non letto: parti nascoste o texture scelte dal gioco potrebbero mancare`);
  }
  for (const rc of renderControllers) {
    if (rc?.arrays && Object.keys(rc.arrays).length)
      parziale.push("il render controller sceglie geometria o texture da un elenco secondo lo stato: qui si vede la scelta predefinita");
    if (rc?.uv_anim || rc?.overlay_color || rc?.color)
      parziale.push("il render controller cambia texture o colore secondo lo stato (uv_anim/overlay_color): non reso");
  }
  if (d?.scripts?.scale !== undefined && Number(d.scripts.scale) !== 1)
    parziale.push(`scala dell'attachable (scripts.scale: ${d.scripts.scale}) non applicata`);
  if (!geo) {
    parziale.push(`modello in mano non caricato: geometria ${geoId || "?"} non trovata nei pack né nel gioco base`);
    return { geoId, texture: texture || null, invisibile: false, viste: {}, parziale };
  }
  if (!haCubi(geo)) return { geoId, texture: texture || null, invisibile: true, viste: {}, parziale };
  if (!texture) parziale.push("texture dell'attachable non trovata: il modello in mano non si può mostrare");

  // Animazioni: scripts.animate dice quando girano; la condizione sulla prima persona
  // separa le due viste. Senza scripts.animate si riconoscono dal nome (prima/terza).
  const perVista = { prima: [], terza: [], indossato: [] };
  const animate = d?.scripts?.animate;
  const classifica = (breve, condizione) => {
    if (condizione === undefined) {
      const testo = `${breve} ${animazioni[breve]?.completo || ""}`;
      if (/prima|first/i.test(testo)) return ["prima"];
      if (/terza|third/i.test(testo)) return ["terza"];
      return null;
    }
    if (typeof condizione !== "string") return ["prima", "terza", "indossato"];
    const inPrima = valutaMolang(condizione, { is_first_person: 1, item_slot: "main_hand" });
    const inTerza = valutaMolang(condizione, { is_first_person: 0, item_slot: "main_hand" });
    if (inPrima === undefined || inTerza === undefined) return null;
    const viste = [];
    if (inPrima) viste.push("prima");
    if (inTerza) viste.push("terza", "indossato");
    return viste;
  };
  if (Array.isArray(animate) && animate.length) {
    for (const voce of animate) {
      const [breve, condizione] = typeof voce === "string" ? [voce, true] : Object.entries(voce || {})[0] || [];
      if (!breve) continue;
      const viste = classifica(breve, condizione === true ? true : condizione);
      if (!viste) parziale.push(`animazione "${breve}" non applicata: la sua condizione non si sa valutare fuori dal gioco`);
      else for (const v of viste) perVista[v].push(breve);
    }
  } else {
    for (const breve of Object.keys(d?.animations || {})) {
      const viste = classifica(breve, undefined);
      if (viste) for (const v of viste) perVista[v].push(breve);
      else parziale.push(`animazione "${breve}" non applicata: non si capisce se è di prima o di terza persona`);
    }
  }
  for (const breve of new Set([...perVista.prima, ...perVista.terza, ...perVista.indossato]))
    if (!animazioni[breve]?.dati)
      parziale.push(`animazione "${breve}" (${animazioni[breve]?.completo || "?"}) non trovata nei pack né nel gioco base`);

  const armatura = /^geometry\.(humanoid|player)\.armor\./.test(geoId || "") ||
    [].concat(d?.render_controllers || []).some((n) => (typeof n === "string" ? n : Object.keys(n || {})[0]) === "controller.render.armor");
  const contesti = {
    prima: { is_first_person: 1, item_slot: "main_hand" },
    terza: { is_first_person: 0, item_slot: "main_hand" },
    indossato: { is_first_person: 0, item_slot: slotIndossato || "chest" },
  };
  const viste = {};
  let visibilitaSconosciuta = false;
  for (const vista of ["prima", "terza", "indossato"]) {
    if (vista === "indossato" && !slotIndossato && !armatura) continue;
    if (vista !== "indossato" && armatura) continue; // in mano un'armatura si vede come icona, non come modello
    const { nascoste, tutto, sconosciute } = ossaNascoste(renderControllers, d?.scripts, contesti[vista]);
    visibilitaSconosciuta ||= sconosciute;
    if (tutto) continue;
    let g = filtraOssa(geo, nascoste);
    if (!haCubi(g)) continue; // in questa vista il gioco non mostra niente (es. medaglione in mano)
    const anim = {};
    const avvia = [];
    for (const breve of perVista[vista]) {
      if (animazioni[breve]?.dati) {
        anim[breve] = animazioni[breve].dati;
        avvia.push(breve);
      }
    }
    if (vista === "prima") {
      g = componiPrimaPersona(g);
      anim.__braccio = { loop: true, bones: { __braccio: { rotation: BRACCIO_PRIMA_PERSONA.rotation, position: BRACCIO_PRIMA_PERSONA.position } } };
      avvia.unshift("__braccio");
    }
    viste[vista] = { geo: g, animazioni: anim, avvia, ...(vista === "prima" ? { primaPersona: true } : {}) };
  }
  if (viste.prima) parziale.push("in prima persona il braccio del giocatore non è disegnato: si vede solo l'oggetto, nella posa del gioco");
  if (visibilitaSconosciuta)
    parziale.push("quali parti si vedono dipende da uno stato del gioco (part_visibility): qui potrebbero vedersene di più");
  if (!Object.keys(viste).length && texture) {
    // Nessuna vista è sopravvissuta ai filtri: meglio il modello grezzo, dichiarato, che niente.
    viste.terza = { geo, animazioni: {}, avvia: [] };
    parziale.push("non si capisce in quale vista il modello si vede: qui è mostrato grezzo, come nel file");
  }
  return { geoId, texture: texture || null, invisibile: false, viste, parziale };
}
