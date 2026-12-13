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
// Riferimento fisso: scripts/anteprima-prima-persona.py (ramo deathmatch-1v1), verificato
// sul braccio vuoto di Minecraft e sulle foto nel gioco. Coordinate di quello script:
// occhi in [0,24,0], sguardo verso +z, FOV verticale 70°, schermo 16:9; la catena è
// braccio destro della prima persona (osso rightArm, perno [-5,22,0], rotazione
// [95,-45,115], posizione [13.5,-10,12]) -> animazione dell'attachable, con le convenzioni
// dello script (rotazioni Z, poi Y, poi X; Y con segno invertito; posizione X invertita).
// La posa si "cuoce" in queste coordinate (un osso sintetico per cubo): il visore mette la
// camera fissa negli occhi, senza inquadrare il modello e senza trascinamento. Inquadrare
// il modello (camera che si allontana fino a farlo stare tutto) mostra l'arma di profilo,
// che è proprio la vista sbagliata da non mostrare.
export const BRACCIO_PRIMA_PERSONA = { pivot: [-5, 22, 0], rotation: [95, -45, 115], position: [13.5, -10, 12] };
export const OCCHI_PRIMA_PERSONA = [0, 24, 0];
export const FOV_PRIMA_PERSONA = 70;

const rad = (gradi) => (gradi * Math.PI) / 180;
// Rotazione Bedrock come nello script: Rx(x) · Ry(-y) · Rz(z).
function rotazioneBedrock([x, y, z]) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rad(x)), Math.sin(rad(x)), Math.cos(rad(-y)), Math.sin(rad(-y)), Math.cos(rad(z)), Math.sin(rad(z))];
  return [
    [cy * cz, -cy * sz, sy],
    [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
    [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy],
  ];
}
const perMatrice = (A, B) => A.map((riga) => B[0].map((_, j) => riga.reduce((s, v, k) => s + v * B[k][j], 0)));
const perVettore = (A, v) => A.map((riga) => riga.reduce((s, x, k) => s + x * v[k], 0));
// Trasformazione di un osso: p -> R·(p - perno) + perno + [-posX, posY, posZ].
function trasformazioneOsso({ pivot = [0, 0, 0], rotation = [0, 0, 0], position = [0, 0, 0] }) {
  const R = rotazioneBedrock(rotation);
  const Rp = perVettore(R, pivot);
  return { R, t: [pivot[0] - Rp[0] - position[0], pivot[1] - Rp[1] + position[1], pivot[2] - Rp[2] + position[2]] };
}
const componi = (A, B) => ({ R: perMatrice(A.R, B.R), t: perVettore(A.R, B.t).map((v, i) => v + A.t[i]) });
const applica = (T, p) => perVettore(T.R, p).map((v, i) => v + T.t[i]);

// Punto del modello (coordinate del file .geo.json) portato nelle coordinate degli occhi:
// catena = ossa dalla radice alla foglia, ognuna { pivot, rotation, position }.
export function posaPrimaPersona(punto, catena = []) {
  let T = trasformazioneOsso(BRACCIO_PRIMA_PERSONA);
  for (const osso of catena) T = componi(T, trasformazioneOsso(osso));
  return applica(T, punto);
}

// Proiezione sullo schermo 16:9 (x e y tra 0 e 1, origine in alto a sinistra), come lo
// script: x = 1/2 - vx/(2·vz·tan(FOV/2)·16/9), y = 1/2 - vy/(2·vz·tan(FOV/2)).
// Dietro gli occhi (vz <= 0) restituisce null.
export function schermoPrimaPersona(puntoPosato) {
  const [vx, vy, vz] = puntoPosato.map((v, i) => v - OCCHI_PRIMA_PERSONA[i]);
  if (vz <= 0.5) return null;
  const tan = Math.tan(rad(FOV_PRIMA_PERSONA / 2));
  return { x: 0.5 - vx / (2 * vz * tan * (16 / 9)), y: 0.5 - vy / (2 * vz * tan) };
}

// Angoli per il visore (bridge-model-viewer): un osso con perno [0,0,0], cubo centrato
// sull'origine e animazione { rotation: [-ex,-ey,ez], position: [-Cx,Cy,Cz] } viene reso
// con centro in C e assi ruotati da Rx(ex)·Ry(ey)·Rz(ez) nelle coordinate degli occhi.
// (Il visore specchia la x dei modelli Bedrock: la posizione X invertita e i segni degli
// angoli compensano esattamente quello specchio, verificato con la prova nel browser.)
function angoliVisore(R) {
  const ey = Math.asin(Math.max(-1, Math.min(1, R[0][2])));
  const cy = Math.cos(ey);
  const ex = Math.abs(cy) > 1e-6 ? Math.atan2(-R[1][2], R[2][2]) : Math.atan2(R[2][1], R[1][1]);
  const ez = Math.abs(cy) > 1e-6 ? Math.atan2(-R[0][1], R[0][0]) : 0;
  const gradi = (a) => (a * 180) / Math.PI;
  return [-gradi(ex), -gradi(ey), gradi(ez)];
}

const vettoreStatico = (v) => (Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number" && Number.isFinite(n)) ? v : null);

// Cuoce la posa di prima persona: ogni cubo diventa un osso sintetico già nelle coordinate
// degli occhi, con la sua animazione ferma. animazioni = { breve: dati } già scelte per
// questa vista. Restituisce { geo, animazioni, avvia, nonStatica, avvisi }.
// Avvisi (da dichiarare in "anteprima parziale", non da nascondere): la rotazione propria
// dei cubi qui non è applicata, e un osso con rotazione sia nel modello sia nell'animazione
// viene composto come matrici mentre Bedrock somma gli angoli. Oggi nessuna geometria
// attachable del progetto ha cubi/ossa ruotati, ma un'arma futura così verrebbe mostrata
// sbagliata senza avvisi se non lo dicessimo.
function cuociPrimaPersona(geo, animazioni) {
  // Valori di animazione per osso (somma se più animazioni toccano lo stesso osso).
  const perOsso = new Map();
  let nonStatica = false;
  for (const dati of Object.values(animazioni)) {
    for (const [nome, valori] of Object.entries(dati?.bones || {})) {
      const voce = perOsso.get(nome) || { rotation: [0, 0, 0], position: [0, 0, 0], ruotaInAnimazione: false };
      for (const chiave of ["rotation", "position"]) {
        if (valori?.[chiave] === undefined) continue;
        if (chiave === "rotation") voce.ruotaInAnimazione = true;
        const v = vettoreStatico(valori[chiave]);
        if (!v) nonStatica = true;
        else voce[chiave] = voce[chiave].map((n, i) => n + v[i]);
      }
      if (valori?.scale !== undefined && JSON.stringify(valori.scale) !== "[1,1,1]") nonStatica = true;
      perOsso.set(nome, voce);
    }
  }
  const ruota = (v) => {
    const s = vettoreStatico(v);
    return s ? s.some((n) => n !== 0) : v !== undefined;
  };
  const avvisi = [];
  if ((geo.bones || []).some((o) => !o.neverRender && (o.cubes || []).some((cubo) => ruota(cubo.rotation))))
    avvisi.push("in prima persona ci sono cubi ruotati nel modello: la loro rotazione non è applicata, la posa potrebbe non essere esatta come nel gioco");
  if ((geo.bones || []).some((o) => ruota(o.rotation) && perOsso.get(o.name)?.ruotaInAnimazione))
    avvisi.push("in prima persona un osso ha rotazione sia nel modello sia nell'animazione: qui le due rotazioni sono composte in modo approssimato, la posa potrebbe non essere esatta come nel gioco");
  const ossa = new Map((geo.bones || []).map((o) => [o.name, o]));
  const trasformazioni = new Map();
  const trasformazioneDi = (osso, giri = 0) => {
    if (trasformazioni.has(osso.name)) return trasformazioni.get(osso.name);
    const anim = perOsso.get(osso.name) || { rotation: [0, 0, 0], position: [0, 0, 0] };
    let T = trasformazioneOsso({ pivot: osso.pivot || [0, 0, 0], rotation: anim.rotation, position: anim.position });
    const rotGeo = vettoreStatico(osso.rotation);
    if (rotGeo) T = componi(T, trasformazioneOsso({ pivot: osso.pivot || [0, 0, 0], rotation: rotGeo }));
    const padre = osso.parent && ossa.has(osso.parent) && giri < 50 ? trasformazioneDi(ossa.get(osso.parent), giri + 1) : trasformazioneOsso(BRACCIO_PRIMA_PERSONA);
    const totale = componi(padre, T);
    trasformazioni.set(osso.name, totale);
    return totale;
  };
  const bones = [];
  const animCotte = {};
  for (const osso of geo.bones || []) {
    if (osso.neverRender) continue;
    const T = trasformazioneDi(osso);
    for (const cubo of osso.cubes || []) {
      const gonfia = typeof cubo.inflate === "number" ? cubo.inflate : 0;
      const size = (cubo.size || [0, 0, 0]).map((n) => n + 2 * gonfia);
      const centro = (cubo.origin || [0, 0, 0]).map((n, i) => n + (cubo.size || [0, 0, 0])[i] / 2);
      const C = applica(T, centro);
      const nome = `__prima_${osso.name}_${bones.length}`;
      // Facce est/ovest scambiate: il visore specchia la x, così ogni texture resta
      // sul lato del modello a cui appartiene.
      let uv = cubo.uv;
      if (uv && typeof uv === "object" && !Array.isArray(uv) && (uv.east || uv.west)) {
        const { east, west, ...resto } = uv;
        uv = { ...resto, ...(west ? { east: west } : {}), ...(east ? { west: east } : {}) };
      }
      bones.push({
        name: nome,
        pivot: [0, 0, 0],
        cubes: [{ origin: size.map((n) => -n / 2), size, ...(uv !== undefined ? { uv } : {}), ...(cubo.mirror ? { mirror: true } : {}) }],
      });
      animCotte[nome] = {
        loop: true,
        bones: { [nome]: { rotation: angoliVisore(T.R), position: [-C[0], C[1], C[2]] } },
      };
    }
  }
  return {
    geo: { ...geo, bones },
    animazioni: animCotte,
    avvia: Object.keys(animCotte),
    nonStatica,
    avvisi,
  };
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
      const cotta = cuociPrimaPersona(g, anim);
      parziale.push(...cotta.avvisi);
      if (cotta.nonStatica)
        parziale.push("in prima persona l'animazione non è ferma (valori nel tempo o Molang): si vede una posa ferma approssimata, camera negli occhi");
      viste[vista] = { geo: cotta.geo, animazioni: cotta.animazioni, avvia: cotta.avvia, primaPersona: true };
      continue;
    }
    viste[vista] = { geo: g, animazioni: anim, avvia };
  }
  if (viste.prima) parziale.push("in prima persona il braccio del giocatore non è disegnato: si vede solo l'oggetto, dagli occhi del giocatore con il mirino al centro");
  if (visibilitaSconosciuta)
    parziale.push("quali parti si vedono dipende da uno stato del gioco (part_visibility): qui potrebbero vedersene di più");
  if (!Object.keys(viste).length && texture) {
    // Nessuna vista è sopravvissuta ai filtri: meglio il modello grezzo, dichiarato, che niente.
    viste.terza = { geo, animazioni: {}, avvia: [] };
    parziale.push("non si capisce in quale vista il modello si vede: qui è mostrato grezzo, come nel file");
  }
  return { geoId, texture: texture || null, invisibile: false, viste, parziale };
}
