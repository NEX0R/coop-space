// Standard delle armi in mano (guide/armi-in-mano.md): un aggiornamento non deve mai spostare un'arma che nel gioco
// si vedeva nel posto giusto. Lo usa `npm run verify`; da solo:
//   npm run armi                                    elenco delle armi e della loro presa
//   npm run armi -- --conferma <id> <soprannome>    dopo averla guardata nel gioco: la presa di adesso è quella giusta
//
// Due prese possibili:
//   "gioco"    il disegno dell'oggetto con "minecraft:hand_equipped": lo mette in mano Minecraft, come le sue
//              spade. È quella normale: non ha numeri nostri, quindi nessun aggiornamento la può spostare.
//   "modello"  un modello 3D (attachable), con posizioni scritte da noi. Si usa solo dopo averla guardata nel gioco:
//              il registro (armi-in-mano.json) ne tiene l'impronta e, se cambia un numero, verify si ferma.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";

const radice = fileURLToPath(new URL("..", import.meta.url));
export const REGISTRO = join(radice, "scripts", "armi-in-mano.json");
// Quanto il disegno segue la diagonale dal basso a sinistra (impugnatura) all'alto a destra (punta): 1 = perfetto,
// 0 = dritto o rotondo. Le armi che nel gioco si vedono bene stanno tra 0,80 e 0,99.
export const DIAGONALE_MINIMA = 0.6;

const leggiJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/^\s*\/\/.*$/gm, ""));
  } catch {
    return null;
  }
};
const elenca = (dir) => (!existsSync(dir) ? [] : readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? elenca(join(dir, n)) : n.endsWith(".json") ? [join(dir, n)] : [])));
const sottocartelle = (dir) => (existsSync(dir) ? readdirSync(dir).map((n) => join(dir, n)).filter((p) => statSync(p).isDirectory()) : []);

// I pixel pieni di un PNG a 8 bit (null se è di un tipo che non sappiamo leggere: allora non si giudica).
export function pixelPieni(dati) {
  const larga = dati.readUInt32BE(16);
  const alta = dati.readUInt32BE(20);
  const [bit, tipo, , , intreccio] = dati.subarray(24, 29);
  const canali = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[tipo];
  if (bit !== 8 || intreccio !== 0 || !canali) return null;
  const pezzi = [];
  let trasparenze = null;
  for (let p = 8; p < dati.length; ) {
    const lungo = dati.readUInt32BE(p);
    const nome = dati.toString("latin1", p + 4, p + 8);
    if (nome === "IDAT") pezzi.push(dati.subarray(p + 8, p + 8 + lungo));
    if (nome === "tRNS") trasparenze = dati.subarray(p + 8, p + 8 + lungo);
    p += 12 + lungo;
  }
  const grezzi = inflateSync(Buffer.concat(pezzi));
  const riga = larga * canali;
  const px = Buffer.alloc(riga * alta);
  for (let y = 0; y < alta; y++) {
    const filtro = grezzi[y * (riga + 1)];
    for (let i = 0; i < riga; i++) {
      const a = i >= canali ? px[y * riga + i - canali] : 0;
      const b = y > 0 ? px[(y - 1) * riga + i] : 0;
      const c = i >= canali && y > 0 ? px[(y - 1) * riga + i - canali] : 0;
      const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      px[y * riga + i] = grezzi[y * (riga + 1) + 1 + i] + [0, a, b, (a + b) >> 1, paeth][filtro];
    }
  }
  const pieni = [];
  for (let y = 0; y < alta; y++)
    for (let x = 0; x < larga; x++) {
      const i = y * riga + x * canali;
      const alfa = tipo === 6 ? px[i + 3] : tipo === 4 ? px[i + 1] : tipo === 3 ? (trasparenze?.[px[i]] ?? 255) : 255;
      if (alfa > 10) pieni.push([x, y]);
    }
  return pieni;
}
export function diagonale(pieni) {
  const n = pieni.length;
  if (n < 3) return 0;
  const mx = pieni.reduce((t, p) => t + p[0], 0) / n;
  const my = pieni.reduce((t, p) => t + p[1], 0) / n;
  let [xy, xx, yy] = [0, 0, 0];
  for (const [x, y] of pieni) {
    xy += (x - mx) * (my - y);
    xx += (x - mx) ** 2;
    yy += (y - my) ** 2;
  }
  return xx && yy ? xy / Math.sqrt(xx * yy) : 0;
}

// Tutto quello che decide dove sta in mano un'arma con modello 3D: attachable, modello, animazioni, disegno a video.
// I colori (texture) non contano: si possono cambiare senza riguardare la presa.
function impronta(attachable, indice, impugnata) {
  const d = attachable["minecraft:attachable"].description;
  const usati = [...Object.values(d.geometry ?? {}), ...Object.values(d.animations ?? {}), ...(d.render_controllers ?? []).flatMap((r) => (typeof r === "string" ? [r] : Object.keys(r)))];
  const ordinato = (v) => (Array.isArray(v) ? v.map(ordinato) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordinato(v[k])])) : v);
  const { textures, ...resto } = d;
  const tutto = { resto, impugnata, usati: Object.fromEntries([...new Set(usati)].sort().map((id) => [id, indice.get(id) ?? null])) };
  return createHash("sha256").update(JSON.stringify(ordinato(tutto))).digest("hex").slice(0, 16);
}

export function guardaArmi(addonDir) {
  const attachable = new Map();
  const indice = new Map(); // id di modelli, animazioni e render controller → contenuto
  const icone = new Map();
  for (const rp of sottocartelle(join(addonDir, "resource_packs"))) {
    for (const f of elenca(join(rp, "attachables"))) {
      const j = leggiJson(f);
      const id = j?.["minecraft:attachable"]?.description?.identifier;
      if (id) attachable.set(id, j);
    }
    for (const f of elenca(join(rp, "models"))) for (const g of leggiJson(f)?.["minecraft:geometry"] ?? []) indice.set(g.description?.identifier, g);
    for (const [cartella, chiave] of [["animations", "animations"], ["animation_controllers", "animation_controllers"], ["render_controllers", "render_controllers"]])
      for (const f of elenca(join(rp, cartella))) for (const [id, v] of Object.entries(leggiJson(f)?.[chiave] ?? {})) indice.set(id, v);
    const dati = leggiJson(join(rp, "textures", "item_texture.json"))?.texture_data ?? {};
    for (const [nome, v] of Object.entries(dati)) {
      const t = Array.isArray(v.textures) ? v.textures[0] : v.textures;
      icone.set(nome, join(rp, `${typeof t === "string" ? t : t?.path}.png`));
    }
  }
  const armi = [];
  for (const bp of sottocartelle(join(addonDir, "behavior_packs")))
    for (const f of elenca(join(bp, "items"))) {
      const item = leggiJson(f)?.["minecraft:item"];
      const id = item?.description?.identifier;
      const c = item?.components ?? {};
      const mano = c["minecraft:hand_equipped"];
      const impugnata = mano === true || mano?.value === true;
      if (!id || !(impugnata || "minecraft:damage" in c)) continue;
      const suo = attachable.get(id);
      const arma = { id, file: basename(f), impugnata, presa: suo ? "modello" : "gioco" };
      if (suo) arma.impronta = impronta(suo, indice, impugnata);
      else {
        const ic = c["minecraft:icon"];
        const nome = typeof ic === "string" ? ic : (ic?.textures?.default ?? ic?.texture);
        const png = icone.get(nome);
        const pieni = png && existsSync(png) ? pixelPieni(readFileSync(png)) : null;
        if (pieni) arma.diagonale = diagonale(pieni);
      }
      armi.push(arma);
    }
  return armi;
}

export function controllaArmi(addonDir, registro = leggiJson(REGISTRO) ?? {}) {
  const errori = [];
  const note = [];
  const armi = guardaArmi(addonDir);
  for (const a of armi) {
    const noto = registro[a.id];
    if (a.presa === "gioco") {
      if (!a.impugnata) errori.push(`l'arma ${a.id} non ha "minecraft:hand_equipped": true: in mano si vedrebbe piatta come un oggetto qualsiasi, non impugnata.`);
      if (a.diagonale !== undefined && a.diagonale < DIAGONALE_MINIMA) errori.push(`il disegno di ${a.id} non è in diagonale (${a.diagonale.toFixed(2)}, minimo ${DIAGONALE_MINIMA}): in mano sta storto. Impugnatura in basso a sinistra, punta in alto a destra, come le spade di Minecraft.`);
      if (noto?.presa === "modello") errori.push(`${a.id} aveva un modello 3D confermato nel gioco e ora non c'è più: rimettilo, o conferma la presa nuova dopo averla guardata.`);
    } else if (noto?.presa === "gioco") errori.push(`${a.id} usa la presa di Minecraft e ora ha un modello 3D (attachable) mai confermato: toglilo, o guardalo prima nel gioco.`);
    else if (noto && noto.impronta !== a.impronta) errori.push(`è cambiata la presa di ${a.id}, confermata nel gioco il ${noto.confermata}: rimetti modello e animazioni com'erano, o riguardala nel gioco.`);
    else if (!noto) note.push(`${a.id} ha un modello 3D in mano non ancora confermato nel gioco.`);
    if (!noto && a.presa === "gioco") note.push(`${a.id} non è nel registro delle armi.`);
  }
  return { armi, errori, note };
}
const scriviRegistro = (registro, file = REGISTRO) => {
  const righe = Object.keys(registro).sort().map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(registro[k])}`);
  writeFileSync(file, `{\n${righe.join(",\n")}\n}\n`);
};
// Ogni arma nuova con la presa di Minecraft entra da sola nel registro: da quel momento un modello 3D aggiunto dopo
// ferma verify. Senza, le armi dei rami in lavorazione (come il Braccio-spada del 23/12) restavano scoperte.
// Non serve una persona: la mette in mano il gioco. I modelli 3D invece si registrano solo con --conferma.
export function registraPrese(addonDir, file = REGISTRO) {
  const registro = leggiJson(file) ?? {};
  const nuove = guardaArmi(addonDir).filter((a) => !registro[a.id] && a.presa === "gioco" && a.impugnata && !(a.diagonale < DIAGONALE_MINIMA));
  for (const a of nuove) registro[a.id] = { presa: "gioco", registrata: new Date().toISOString().slice(0, 10) };
  if (nuove.length) scriviRegistro(registro, file);
  return nuove.map((a) => a.id);
}
export const COME_CONFERMARE = "Regole in guide/armi-in-mano.md. Si conferma solo dopo che una persona l'ha vista nel gioco: npm run armi -- --conferma <id> <soprannome>";

function principale() {
  const addonDir = join(radice, "addon");
  const registro = leggiJson(REGISTRO) ?? {};
  const [cosa, id, chi] = process.argv.slice(2);
  if (cosa === "--conferma") {
    const a = guardaArmi(addonDir).find((x) => x.id === id);
    if (!a || !chi) {
      console.error(a ? "Scrivi anche il soprannome di chi l'ha guardata nel gioco." : `Nessuna arma si chiama ${id}.`);
      process.exit(1);
    }
    registro[id] = { presa: a.presa, ...(a.impronta ? { impronta: a.impronta } : {}), confermata: new Date().toISOString().slice(0, 10), da: chi };
    scriviRegistro(registro);
    console.log(`Confermata la presa di ${id} (${a.presa}).`);
    return;
  }
  const { armi, errori, note } = controllaArmi(addonDir, registro);
  for (const a of armi) console.log(`${a.id.padEnd(34)} ${a.presa.padEnd(8)} ${a.diagonale !== undefined ? `diagonale ${a.diagonale.toFixed(2)}` : (a.impronta ?? "")}  ${registro[a.id]?.confermata ? `confermata ${registro[a.id].confermata} (${registro[a.id].da})` : registro[a.id] ? `registrata ${registro[a.id].registrata}` : "non confermata"}`);
  for (const n of note) console.log(`Nota: ${n}`);
  for (const e of errori) console.error(`ERRORE: ${e}`);
  if (errori.length) console.error(COME_CONFERMARE);
  process.exit(errori.length ? 1 : 0);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) principale();
