// Visore 3D del sito: modelli Bedrock (bridge-model-viewer), blocchi con le loro facce,
// oggetti a rilievo, miniature per le schede e prova di rottura fedele a Minecraft
// (tempi in tick, crepe e suoni originali letti dai server di Mojang, particelle come nel gioco).
import { StandaloneModelViewer, Model } from "bridge-model-viewer";
import {
  AddEquation, AmbientLight, Box3, BufferAttribute, Color, CustomBlending, DirectionalLight, DoubleSide, DstColorFactor,
  Matrix3, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PerspectiveCamera, PlaneGeometry, Raycaster, RepeatWrapping,
  Scene, Sphere, SrcColorFactor, TextureLoader, CanvasTexture, Vector2, Vector3, WebGLRenderer,
} from "three";

const TICK = 50; // ms: Minecraft fa 20 tick al secondo
const BLOCCO = 16; // unità del modello in un blocco
const CREPE_URL = (n) => `https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack/textures/environment/destroy_stage_${n}.png`;

let viewer = null;
let viewerPronto = null;
let sequenza = 0;
let primaPersonaAttuale = false; // camera fissa negli occhi: niente inquadratura, niente trascinamento
let audioAttivo = true;
let pulizia = []; // funzioni da chiamare quando si cambia modello
const cacheOggetti = new Map();

// ---------- utilità ----------
function dimensioni(box) { return { width: Math.max(1, box.clientWidth), height: Math.max(1, box.clientHeight) }; }
function coloreSfondo(box) { return new Color(getComputedStyle(box).backgroundColor || "#cfd8dc"); }

function immagine(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("non riesco a leggere la texture " + url));
    img.src = url;
  });
}

// Luce come in Minecraft: sopra piena, i lati più scuri (1 / 0,8 / 0,6), sotto 0,5.
function luci(scena) {
  for (const l of [...scena.children]) if (l.isAmbientLight || l.isDirectionalLight) scena.remove(l);
  scena.add(new AmbientLight(0xffffff, 0.5));
  const sole = new DirectionalLight(0xffffff, 0.59);
  sole.position.set(0.2, 1, 0.6);
  scena.add(sole);
}

// Camera puntata sul centro del modello, dal lato in alto a destra davanti (come l'icona di un blocco).
function inquadra(camera, controls, oggetto, margine = 1.1, direzione = null) {
  oggetto.updateMatrixWorld(true);
  const box = new Box3().setFromObject(oggetto);
  if (box.isEmpty()) box.set(new Vector3(-8, 0, -8), new Vector3(8, 16, 8));
  const centro = box.getCenter(new Vector3());
  const raggio = Math.max(1, box.getBoundingSphere(new Sphere()).radius);
  const fov = (camera.fov * Math.PI) / 180;
  const fovO = 2 * Math.atan(Math.tan(fov / 2) * camera.aspect);
  const distanza = (raggio * margine) / Math.sin(Math.min(fov, fovO) / 2);
  camera.position.copy(centro).addScaledVector((direzione || new Vector3(1, 0.8, 1)).clone().normalize(), distanza);
  camera.near = distanza / 100;
  camera.far = distanza * 10;
  camera.lookAt(centro);
  camera.updateProjectionMatrix();
  if (controls) {
    controls.target.copy(centro);
    controls.update();
  }
}

// Prima persona: camera fissa negli occhi del giocatore, come nel gioco e come
// scripts/anteprima-prima-persona.py: occhi [0,24,0], sguardo verso +z, FOV verticale 70°
// (lo schermo del visore diventa 16:9). Niente inquadratura automatica sul modello e
// niente trascinamento: inquadrare l'arma la mostra di profilo, che è la vista sbagliata.
function cameraNegliOcchi() {
  if (!viewer) return;
  const camera = viewer.camera;
  camera.fov = 70;
  camera.position.set(0, 24, 0);
  camera.near = 0.5;
  camera.far = 300;
  camera.lookAt(0, 24, 1);
  camera.updateProjectionMatrix();
  if (viewer.controls) {
    viewer.controls.target.set(0, 24, 1);
    viewer.controls.enabled = false;
  }
}

function liberaModello(model) {
  if (!model) return;
  const materiali = new Set();
  model.getGroup().traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) materiali.add(o.material);
  });
  for (const m of materiali) { m.map?.dispose(); m.dispose(); }
  model.dispose();
}

// ---------- geometrie pronte ----------
// Oggetto a rilievo: un cubetto per ogni pixel opaco dell'icona, come gli oggetti tenuti in mano.
export async function geoOggetto(textureUrl) {
  if (cacheOggetti.has(textureUrl)) return cacheOggetti.get(textureUrl);
  const img = await immagine(textureUrl);
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const dati = ctx.getImageData(0, 0, c.width, c.height);
  const opaco = (x, y) => x >= 0 && y >= 0 && x < c.width && y < c.height && dati.data[(y * c.width + x) * 4 + 3] >= 8;
  const sx = 16 / c.width, sy = 16 / c.height;
  const uv = (x, y) => ({ uv: [x, y], uv_size: [1, 1] });
  const cubes = [];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (!opaco(x, y)) continue;
    const lato = (xx, yy) => (opaco(xx, yy) ? uv(xx, yy) : uv(x, y));
    cubes.push({
      origin: [-8 + x * sx, (c.height - y - 1) * sy, -0.5], size: [sx, sy, 1],
      uv: { north: uv(x, y), south: uv(x, y), east: lato(x + 1, y), west: lato(x - 1, y), up: lato(x, y - 1), down: lato(x, y + 1) },
    });
  }
  const geo = { description: { identifier: "geometry.coop.oggetto", texture_width: c.width, texture_height: c.height }, bones: [{ name: "oggetto", pivot: [0, 8, 0], cubes }] };
  cacheOggetti.set(textureUrl, geo);
  return geo;
}

// Icona piatta, come nell'inventario: una lastra sottile con l'icona davanti e dietro.
export async function geoIconaPiatta(textureUrl) {
  const img = await immagine(textureUrl);
  const uv = { north: { uv: [0, 0], uv_size: [img.naturalWidth, img.naturalHeight] }, south: { uv: [0, 0], uv_size: [img.naturalWidth, img.naturalHeight] } };
  return {
    description: { identifier: "geometry.coop.icona_piatta", texture_width: img.naturalWidth, texture_height: img.naturalHeight },
    bones: [{ name: "icona", pivot: [0, 8, 0], cubes: [{ origin: [-8, 0, -0.05], size: [16, 16, 0.1], uv }] }],
  };
}

// Cubo pieno con una texture per faccia: le sei facce finiscono in un'unica immagine (atlante).
const FACCE = ["north", "south", "east", "west", "up", "down"];
export async function geoBlocco(facce) {
  const urls = FACCE.map((f) => facce?.[f] || facce?.["*"] || Object.values(facce || {})[0]);
  const img = await Promise.all(urls.map(immagine));
  const lato = Math.max(16, ...img.map((i) => i.naturalWidth));
  const c = document.createElement("canvas");
  c.width = lato * 6; c.height = lato;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  img.forEach((i, n) => ctx.drawImage(i, 0, 0, i.naturalWidth, Math.min(i.naturalHeight, i.naturalWidth), n * lato, 0, lato, lato));
  const uv = Object.fromEntries(FACCE.map((f, n) => [f, { uv: [n * 16, 0], uv_size: [16, 16] }]));
  return {
    geo: { description: { identifier: "geometry.coop.blocco", texture_width: 96, texture_height: 16 }, bones: [{ name: "blocco", pivot: [0, 0, 0], cubes: [{ origin: [-8, 0, -8], size: [16, 16, 16], uv }] }] },
    texture: c.toDataURL("image/png"),
  };
}

// ---------- visore principale ----------
// scena: { geo, texture, tipo, primaPersona, animazioni, avvia: [id], durezza, velocita,
//          suoni: {rompi, colpo}, materiale, particelle: url, onStato: (testo) => {} }
const conTimeout = (promessa, ms, messaggio) =>
  Promise.race([promessa, new Promise((_, ko) => setTimeout(() => ko(new Error(messaggio)), ms))]);

export async function mostra(canvas, scena) {
  const mio = ++sequenza;
  for (const f of pulizia.splice(0)) f();
  const box = canvas.parentElement;
  const mirino = box.querySelector("#mirino");
  if (mirino) mirino.hidden = true;
  primaPersonaAttuale = !!scena.primaPersona;
  box.classList.toggle("prima-persona", primaPersonaAttuale); // schermo 16:9 in prima persona
  // Prima apertura: si dice cosa sta caricando, invece di un "Caricamento…" muto.
  // La texture si precarica con un tetto di tempo: se non arriva, errore chiaro
  // invece di restare appesi per sempre.
  if (typeof scena.texture === "string" && scena.texture && !/\.tga($|\?)/i.test(scena.texture)) {
    scena.onStato?.("Caricamento… (texture del modello)");
    try {
      await conTimeout(immagine(scena.texture), 15000, "la texture del modello non arriva (rete lenta o file mancante): riprova");
    } catch (e) {
      if (mio !== sequenza) return false;
      throw e;
    }
    if (mio !== sequenza) return false;
  }
  scena.onStato?.(viewer ? "Caricamento… (modello 3D)" : "Caricamento… (visore 3D, prima apertura)");
  if (!viewer) {
    viewer = new StandaloneModelViewer(canvas, scena.geo, scena.texture, { ...dimensioni(box), antialias: true });
    luci(viewer.scene);
    viewer.positionCamera = () =>
      primaPersonaAttuale ? cameraNegliOcchi() : inquadra(viewer.camera, viewer.controls, viewer.model.getGroup());
    viewerPronto = viewer.loadedModel;
    await conTimeout(viewerPronto, 30000, "il visore 3D non si è avviato (rete lenta?): riprova");
    new ResizeObserver(() => { Object.assign(viewer.options, dimensioni(box)); viewer.onResize(); }).observe(box);
  } else {
    await viewerPronto;
    const nuovo = new Model(scena.geo, scena.texture);
    await conTimeout(nuovo.create(), 30000, "il modello 3D non si è caricato (rete lenta?): riprova");
    if (mio !== sequenza) { liberaModello(nuovo); return false; }
    const vecchio = viewer.model;
    viewer.scene.remove(vecchio.getGroup());
    liberaModello(vecchio);
    viewer.model = nuovo;
    viewer.scene.add(nuovo.getGroup());
  }
  if (mio !== sequenza) return false;
  // Prima persona: posa già cotta nelle coordinate degli occhi (sito/attachable.js),
  // niente giro di 180° e camera fissa negli occhi. Altre viste: modello girato di
  // fronte e inquadrato, trascinabile.
  viewer.model.getGroup().rotation.set(0, primaPersonaAttuale ? 0 : Math.PI, 0);
  if (!primaPersonaAttuale) {
    viewer.camera.fov = 40;
    if (viewer.controls) viewer.controls.enabled = true;
  }
  viewer.scene.background = coloreSfondo(box);
  Object.assign(viewer.options, dimensioni(box));
  viewer.onResize(); // dimensioni + camera (fissa negli occhi o inquadratura)
  for (const [id, dati] of Object.entries(scena.animazioni || {})) viewer.model.animator.addAnimation(id, dati);
  if (scena.avvia?.length) animazioni(scena.avvia);
  else if (primaPersonaAttuale) cameraNegliOcchi();
  if (scena.tipo === "blocco") preparaRottura(box, scena);
  if (mirino) mirino.hidden = !primaPersonaAttuale;
  viewer.requestRendering();
  window.__visore = viewer;
  return true;
}

// Avvia queste animazioni (le altre si fermano) e reinquadra il modello nella nuova posa.
export function animazioni(ids = []) {
  if (!viewer) return;
  const model = viewer.getModel();
  const animator = model.animator;
  animator.pauseAll();
  for (const osso of model.getBoneMap().values()) {
    const r = osso.userData.defaultRotation, p = osso.userData.defaultPosition;
    if (!Array.isArray(r) || !Array.isArray(p)) { animator.setupDefaultBonePoses(); break; }
  }
  for (const osso of model.getBoneMap().values()) {
    osso.rotation.fromArray(osso.userData.defaultRotation);
    osso.position.fromArray(osso.userData.defaultPosition);
    osso.scale.set(1, 1, 1);
  }
  for (const id of ids) if (animator.animations.has(id)) animator.play(id);
  if (model.shouldTick) model.tick();
  // In prima persona la camera resta fissa negli occhi anche dopo le animazioni.
  if (primaPersonaAttuale) cameraNegliOcchi();
  else inquadra(viewer.camera, viewer.controls, model.getGroup());
  viewer.requestRendering();
}

export function impostaAudio(attivo) { audioAttivo = attivo; }

let velocitaAttuale = 1;
export function impostaAttrezzo(velocita) { velocitaAttuale = Math.max(1, Number(velocita) || 1); }

// Tick per rompere un blocco: ceil(30 × durezza / velocità attrezzo); 0 = subito.
export function tickRottura(durezza, velocita = 1) {
  return durezza > 0 ? Math.ceil((30 * durezza) / Math.max(1, velocita)) : 0;
}

// ---------- crepe ----------
const loader = new TextureLoader();
let crepe = null; // Promise<Texture[]>
function texCrepe() {
  crepe ??= Promise.all(
    Array.from({ length: 10 }, (_, n) =>
      new Promise((ok) => loader.load(CREPE_URL(n), ok, undefined, () => ok(crepaDisegnata(n)))),
    ),
  ).then((lista) => {
    for (const t of lista) { t.magFilter = t.minFilter = NearestFilter; t.wrapS = t.wrapT = RepeatWrapping; t.needsUpdate = true; }
    return lista;
  });
  return crepe;
}
// Riserva se i server di Mojang non rispondono: crepe disegnate a mano.
function crepaDisegnata(fase) {
  const c = document.createElement("canvas"); c.width = c.height = 16;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgba(0,0,0,.75)";
  let x = 8, y = 8, seme = 7;
  const caso = () => ((seme = (seme * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < (fase + 1) * 5; i++) { ctx.fillRect(x, y, 1, 1); x = (x + Math.round(caso() * 2 - 1) + 16) % 16; y = (y + Math.round(caso() * 2 - 1) + 16) % 16; }
  return new CanvasTexture(c);
}

// Copia di ogni pezzo del modello con le coordinate della texture proiettate sulla faccia:
// le crepe coprono tutto il modello, non solo un cubo, come nel gioco.
function preparaCrepe(gruppo) {
  gruppo.updateMatrixWorld(true);
  const inversa = new Matrix4().copy(gruppo.matrixWorld).invert();
  const materiale = new MeshBasicMaterial({
    transparent: true, depthWrite: false, alphaTest: 0.1, side: DoubleSide,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: DstColorFactor, blendDst: SrcColorFactor,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  });
  const pezzi = [];
  gruppo.traverse((o) => o.isMesh && !o.userData.crepa && pezzi.push(o));
  const strati = pezzi.map((m) => {
    const rel = new Matrix4().multiplyMatrices(inversa, m.matrixWorld);
    const nm = new Matrix3().getNormalMatrix(rel);
    const g = m.geometry.clone();
    const pos = g.attributes.position, nor = g.attributes.normal;
    const uv = new Float32Array(pos.count * 2);
    const p = new Vector3(), n = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(rel);
      n.fromBufferAttribute(nor, i).applyMatrix3(nm);
      const x = p.x + 8, y = p.y, z = p.z + 8;
      const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
      const [u, v] = ax >= ay && ax >= az ? [z, y] : ay >= az ? [x, z] : [x, y];
      uv[i * 2] = u / BLOCCO; uv[i * 2 + 1] = v / BLOCCO;
    }
    g.setAttribute("uv", new BufferAttribute(uv, 2));
    const s = new Mesh(g, materiale);
    s.userData.crepa = true; s.visible = false; s.renderOrder = 1;
    m.add(s);
    return s;
  });
  let attuale = -1;
  return {
    async fase(n) {
      if (n === attuale) return;
      attuale = n;
      if (n < 0) { strati.forEach((s) => (s.visible = false)); return; }
      const t = (await texCrepe())[Math.min(9, n)];
      if (attuale !== n) return;
      if (materiale.map !== t) { const prima = !materiale.map; materiale.map = t; if (prima) materiale.needsUpdate = true; }
      strati.forEach((s) => (s.visible = true));
      viewer?.requestRendering();
    },
    libera() { strati.forEach((s) => { s.parent?.remove(s); s.geometry.dispose(); }); materiale.dispose(); },
  };
}

// ---------- suoni ----------
let audioCtx = null;
function contesto() {
  audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}
const caso = (a, b) => a + Math.random() * (b - a);

// File originali sul server di Mojang. Si suonano con <audio> (il server non permette fetch da altri siti).
function suona(def, materiale, rottura) {
  if (!audioAttivo) return;
  const finto = () => suonoFinto(materiale, rottura);
  if (!def?.file?.length) return finto();
  const a = new Audio(def.file[Math.floor(Math.random() * def.file.length)]);
  a.preservesPitch = a.mozPreservesPitch = a.webkitPreservesPitch = false;
  const [min, max] = def.tono || [1, 1];
  a.playbackRate = Math.min(4, Math.max(0.25, caso(min, max)));
  a.volume = Math.min(1, Math.max(0, def.volume ?? 1));
  a.play().catch(finto);
}
function precarica(def) { for (const f of def?.file || []) { const a = new Audio(); a.preload = "auto"; a.src = f; } }

// Suoni imitati, se quelli veri non si possono suonare (niente rete, o formato non letto dal browser).
function suonoFinto(materiale, rottura = false) {
  const a = contesto(), t = a.currentTime;
  const metal = materiale === "metal";
  const fruscio = ["gravel", "sand", "grass", "stone"].includes(materiale);
  const gain = a.createGain();
  if (fruscio) {
    const n = a.createBuffer(1, Math.floor(a.sampleRate * 0.11), a.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = a.createBufferSource(), filtro = a.createBiquadFilter();
    src.buffer = n; filtro.type = "lowpass"; filtro.frequency.value = materiale === "stone" ? 360 : 1300;
    gain.gain.setValueAtTime(rottura ? 0.24 : 0.12, t); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(filtro).connect(gain).connect(a.destination); src.start(t);
    return;
  }
  const osc = a.createOscillator();
  osc.type = metal ? "triangle" : "sine";
  osc.frequency.setValueAtTime(metal ? (rottura ? 920 : 620) : materiale === "wood" ? 110 : 75, t);
  gain.gain.setValueAtTime(rottura ? 0.22 : 0.12, t); gain.gain.exponentialRampToValueAtTime(0.001, t + (rottura ? 0.22 : 0.08));
  osc.connect(gain).connect(a.destination); osc.start(t); osc.stop(t + (rottura ? 0.23 : 0.09));
}

// ---------- particelle (come TerrainParticle di Minecraft) ----------
async function preparaParticelle(url) {
  const img = await immagine(url);
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const alfa = ctx.getImageData(0, 0, c.width, c.height).data;
  const tex = new CanvasTexture(c);
  tex.magFilter = tex.minFilter = NearestFilter;
  // Colore × 0,6 come nel gioco.
  const materiale = new MeshBasicMaterial({ map: tex, color: new Color(0.6, 0.6, 0.6), alphaTest: 0.1, side: DoubleSide, transparent: true });
  const W = c.width, H = c.height, ritaglio = Math.max(1, Math.min(4, W / 4));
  // Un ritaglio 4×4 a caso della texture, scegliendo una zona non trasparente.
  const uvCaso = () => {
    let x = 0, y = 0;
    for (let t = 0; t < 12; t++) {
      x = Math.floor(Math.random() * (W - ritaglio + 1)); y = Math.floor(Math.random() * (H - ritaglio + 1));
      if (alfa[((y + Math.floor(ritaglio / 2)) * W + x + Math.floor(ritaglio / 2)) * 4 + 3] > 25) break;
    }
    return [x / W, 1 - (y + ritaglio) / H, (x + ritaglio) / W, 1 - y / H];
  };
  return { materiale, uvCaso, libera() { tex.dispose(); materiale.dispose(); } };
}

function nuovaParticella(sistema, scena, pos, vel, scala = 1) {
  // quadSize di Minecraft: 0,1 × (0,5..1) blocchi di mezzo lato → lato 1,6..3,2 unità.
  const lato = 0.2 * (Math.random() * 0.5 + 0.5) * BLOCCO * scala;
  const g = new PlaneGeometry(lato, lato);
  const [u0, v0, u1, v1] = sistema.uvCaso();
  g.setAttribute("uv", new BufferAttribute(new Float32Array([u0, v1, u1, v1, u0, v0, u1, v0]), 2));
  const m = new Mesh(g, sistema.materiale);
  m.position.copy(pos);
  scena.add(m);
  return { m, pos: pos.clone(), prima: pos.clone(), vel, eta: 0, vita: Math.floor(4 / (Math.random() * 0.9 + 0.1)), lato };
}

// Velocità iniziale di Particle(x, y, z, xa, ya, za): spinta + caso, normalizzata (blocchi/tick).
function velocita(xa, ya, za) {
  let x = xa + (Math.random() * 2 - 1) * 0.4, y = ya + (Math.random() * 2 - 1) * 0.4, z = za + (Math.random() * 2 - 1) * 0.4;
  const f = (Math.random() + Math.random() + 1) * 0.15, l = Math.hypot(x, y, z) || 1;
  x = (x / l) * f * 0.4; y = (y / l) * f * 0.4 + 0.1; z = (z / l) * f * 0.4;
  return new Vector3(x, y, z);
}

// ---------- prova di rottura ----------
function preparaRottura(box, scena) {
  const gruppo = viewer.getModel().getGroup();
  const crepeModello = preparaCrepe(gruppo);
  const suoni = scena.suoni || {};
  precarica(suoni.colpo); precarica(suoni.rompi);
  let sistema = null;
  const sistemaPronto = preparaParticelle(scena.particelle || scena.texture).then((s) => (sistema = s)).catch(() => null);
  const particelle = [];
  const raggio = new Raycaster();
  let premuto = false, rotto = false, ticks = 0, totali = 0, faccia = null, raf = 0, ultimo = 0, accumulo = 0, ricompari = 0;

  const scatola = () => new Box3().setFromObject(gruppo);
  const colpisci = (e) => {
    const r = viewer.canvasElement.getBoundingClientRect();
    raggio.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), viewer.camera);
    const hit = raggio.intersectObject(gruppo, true).find((h) => h.object.isMesh && !h.object.userData.crepa);
    if (!hit) return null;
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    const asse = Math.abs(n.x) >= Math.abs(n.y) && Math.abs(n.x) >= Math.abs(n.z) ? "x" : Math.abs(n.y) >= Math.abs(n.z) ? "y" : "z";
    return { asse, segno: Math.sign(n[asse]) || 1 };
  };

  const particellaScavo = () => {
    if (!sistema || !faccia) return;
    const b = scatola(), d = b.getSize(new Vector3()), u = 0.1 * BLOCCO;
    const p = new Vector3(caso(b.min.x + u, b.max.x - u), caso(b.min.y + u, b.max.y - u), caso(b.min.z + u, b.max.z - u));
    p[faccia.asse] = faccia.segno > 0 ? b.max[faccia.asse] + u : b.min[faccia.asse] - u;
    if (d[faccia.asse] <= 0) return;
    const v = velocita(0, 0, 0);
    v.x *= 0.2; v.y = (v.y - 0.1) * 0.2 + 0.1; v.z *= 0.2; // setPower(0.2)
    particelle.push(nuovaParticella(sistema, viewer.scene, p, v.multiplyScalar(BLOCCO), 0.6));
  };

  const rompi = () => {
    rotto = true; premuto = false;
    crepeModello.fase(-1);
    suona(suoni.rompi, scena.materiale, true);
    const b = scatola(), d = b.getSize(new Vector3());
    gruppo.visible = false;
    if (sistema) {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) {
        const fx = (i + 0.5) / 4, fy = (j + 0.5) / 4, fz = (k + 0.5) / 4;
        const p = new Vector3(b.min.x + fx * d.x, b.min.y + fy * d.y, b.min.z + fz * d.z);
        particelle.push(nuovaParticella(sistema, viewer.scene, p, velocita(fx - 0.5, fy - 0.5, fz - 0.5).multiplyScalar(BLOCCO)));
      }
    }
    ricompari = 24; // dopo poco più di un secondo il blocco torna, per riprovare
    avvia();
  };

  const tickGioco = () => {
    if (premuto && !rotto) {
      if (ticks % 4 === 0) suona(suoni.colpo, scena.materiale, false);
      ticks++;
      particellaScavo();
      crepeModello.fase(Math.floor((ticks / totali) * 10) - 1);
      if (ticks >= totali) rompi();
    }
    const suolo = scatola().min.y;
    for (let i = particelle.length - 1; i >= 0; i--) {
      const p = particelle[i];
      p.prima.copy(p.pos);
      if (p.eta++ >= p.vita) { viewer.scene.remove(p.m); p.m.geometry.dispose(); particelle.splice(i, 1); continue; }
      p.vel.y -= 0.04 * BLOCCO;
      p.pos.add(p.vel);
      let aTerra = false;
      if (p.pos.y - p.lato / 2 <= suolo && p.vel.y < 0) { p.pos.y = suolo + p.lato / 2; p.vel.y = 0; aTerra = true; }
      p.vel.multiplyScalar(0.98);
      if (aTerra) { p.vel.x *= 0.7; p.vel.z *= 0.7; }
    }
    if (ricompari > 0 && --ricompari === 0) { gruppo.visible = true; rotto = false; }
  };

  const ciclo = (ora) => {
    accumulo += Math.min(500, ora - ultimo); ultimo = ora;
    while (accumulo >= TICK) { tickGioco(); accumulo -= TICK; }
    const t = accumulo / TICK;
    for (const p of particelle) { p.m.position.lerpVectors(p.prima, p.pos, t); p.m.quaternion.copy(viewer.camera.quaternion); }
    viewer.requestRendering();
    raf = premuto || particelle.length || ricompari > 0 ? requestAnimationFrame(ciclo) : 0;
  };
  const avvia = () => { if (!raf) { ultimo = performance.now(); accumulo = 0; raf = requestAnimationFrame(ciclo); } };

  const giu = (e) => {
    if (premuto || rotto || (e.pointerType === "mouse" && e.button !== 0)) return;
    const f = colpisci(e);
    if (!f) return; // fuori dal blocco: si gira il modello
    e.stopPropagation(); e.preventDefault(); // il blocco non gira mentre si scava
    contesto();
    faccia = f; premuto = true; ticks = 0;
    totali = tickRottura(scena.durezza ?? 1.5, velocitaAttuale);
    if (totali === 0) { rompi(); return; }
    tickGioco(); // il primo colpo parte subito
    avvia();
  };
  const su = () => { if (!premuto) return; premuto = false; ticks = 0; crepeModello.fase(-1); viewer.requestRendering(); };
  box.addEventListener("pointerdown", giu, true);
  window.addEventListener("pointerup", su);
  window.addEventListener("pointercancel", su);
  box.oncontextmenu = (e) => e.preventDefault();
  box.classList.add("visore-rottura");

  pulizia.push(() => {
    box.removeEventListener("pointerdown", giu, true);
    window.removeEventListener("pointerup", su);
    window.removeEventListener("pointercancel", su);
    box.oncontextmenu = null;
    box.classList.remove("visore-rottura");
    cancelAnimationFrame(raf);
    for (const p of particelle) { viewer.scene.remove(p.m); p.m.geometry.dispose(); }
    particelle.length = 0;
    crepeModello.libera();
    sistemaPronto.then((s) => s?.libera());
    gruppo.visible = true;
  });
}

// ---------- miniature per le schede ----------
let rendererMini = null;
const codaMini = [];
let occupato = false;
const LATO_MINI = 128;

export function miniatura(scena) {
  return new Promise((ok, ko) => { codaMini.push({ scena, ok, ko }); prossimaMini(); });
}
async function prossimaMini() {
  if (occupato) return;
  const lavoro = codaMini.shift();
  if (!lavoro) return;
  occupato = true;
  try { lavoro.ok(await disegnaMini(lavoro.scena)); } catch (e) { lavoro.ko(e); }
  occupato = false;
  prossimaMini();
}
async function disegnaMini({ geo, texture, animazioni: anim = {}, avvia = [] }) {
  if (!rendererMini) {
    rendererMini = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    rendererMini.setPixelRatio(1);
    rendererMini.setSize(LATO_MINI, LATO_MINI, false);
    rendererMini.setClearColor(0x000000, 0);
  }
  const model = new Model(geo, texture);
  await model.create();
  const scena = new Scene();
  luci(scena);
  const gruppo = model.getGroup();
  gruppo.rotation.set(0, Math.PI, 0);
  scena.add(gruppo);
  for (const [id, dati] of Object.entries(anim)) model.animator.addAnimation(id, dati);
  for (const id of avvia) if (model.animator.animations.has(id)) model.animator.play(id);
  if (model.shouldTick) model.tick();
  const camera = new PerspectiveCamera(30, 1, 0.1, 1000);
  inquadra(camera, null, gruppo, 1.0);
  rendererMini.render(scena, camera);
  const url = rendererMini.domElement.toDataURL("image/png");
  liberaModello(model);
  return url;
}
