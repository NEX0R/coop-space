// Legge i contenuti dell'add-on per il sito: una voce per blocco, oggetto ed entità, con la mod
// a cui appartiene, chi ci ha lavorato (da git, solo soprannomi), la data dell'ultima modifica e
// tutto quello che serve al visore per mostrarlo come nel gioco.
// Le risorse originali di Minecraft (modelli, animazioni e suoni del gioco base) NON finiscono nel
// repository: qui si leggono solo i loro indirizzi sui server ufficiali Mojang, e il browser le
// scarica da lì. Senza rete il sito si costruisce lo stesso (suoni imitati, modelli mancanti segnalati).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import zlib from "node:zlib";

// Vero se il PNG è tutto trasparente (nel gioco non si vede niente). Legge solo PNG a 8 bit con
// trasparenza per pixel (RGBA o grigio+alfa); per gli altri risponde falso.
export function pngTuttoTrasparente(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.readUInt32BE(0) !== 0x89504e47) return false;
    let p = 8, w = 0, h = 0, tipo = 0, prof = 0, interlacciato = 0;
    const dati = [];
    while (p < b.length) {
      const n = b.readUInt32BE(p), t = b.toString("ascii", p + 4, p + 8);
      if (t === "IHDR") { w = b.readUInt32BE(p + 8); h = b.readUInt32BE(p + 12); prof = b[p + 16]; tipo = b[p + 17]; interlacciato = b[p + 20]; }
      if (t === "IDAT") dati.push(b.subarray(p + 8, p + 8 + n));
      p += 12 + n;
    }
    const canali = { 6: 4, 4: 2 }[tipo];
    if (!canali || prof !== 8 || interlacciato) return false;
    const raw = zlib.inflateSync(Buffer.concat(dati));
    const riga = w * canali;
    let prec = Buffer.alloc(riga);
    for (let y = 0; y < h; y++) {
      const filtro = raw[y * (riga + 1)];
      const r = Buffer.from(raw.subarray(y * (riga + 1) + 1, (y + 1) * (riga + 1)));
      for (let i = 0; i < riga; i++) {
        const a = i >= canali ? r[i - canali] : 0, su = prec[i], c = i >= canali ? prec[i - canali] : 0;
        const pa = Math.abs(su - c), pb = Math.abs(a - c), pc = Math.abs(a + su - 2 * c);
        const pred = [0, a, su, (a + su) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? su : c][filtro];
        r[i] = (r[i] + pred) & 255;
      }
      for (let x = canali - 1; x < riga; x += canali) if (r[x] !== 0) return false;
      prec = r;
    }
    return true;
  } catch {
    return false;
  }
}


const SAMPLES = "https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack";
const SUONI_BASE = ["metal", "stone", "wood", "gravel", "sand", "grass"]; // quelli imitati se manca la rete

// ---------- utilità ----------
export const leggiJson = (file) => {
  try {
    // i file Bedrock possono avere commenti // e il BOM
    const testo = fs.readFileSync(file, "utf8").replace(/^﻿/, "").replace(/^\s*\/\/.*$/gm, "");
    return JSON.parse(testo);
  } catch {
    return null;
  }
};
const elencaJson = (dir) => {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return elencaJson(p);
    return e.name.endsWith(".json") ? [p] : [];
  });
};
const leggiLang = (file) => {
  const mappa = {};
  if (!fs.existsSync(file)) return mappa;
  for (const riga of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = riga.match(/^([^#=\s][^=]*)=(.*?)(\t*##.*)?$/);
    if (m) mappa[m[1].trim()] = m[2].trim();
  }
  return mappa;
};
const tra = (min, max) => (Array.isArray(min) ? min : [min ?? max, min ?? max]);

// ---------- rete (solo durante la costruzione, con copia locale in out/cache-sito) ----------
async function scarica(root, url, tipo = "json") {
  const cache = path.join(root, "out", "cache-sito", url.replace(/^https?:\/\//, "").replace(/[^\w.-]+/g, "_"));
  if (fs.existsSync(cache) && Date.now() - fs.statSync(cache).mtimeMs < 7 * 864e5) {
    const t = fs.readFileSync(cache, "utf8");
    return tipo === "json" ? JSON.parse(t) : t;
  }
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null;
    const t = await r.text();
    fs.mkdirSync(path.dirname(cache), { recursive: true });
    fs.writeFileSync(cache, t);
    return tipo === "json" ? JSON.parse(t.replace(/^﻿/, "").replace(/^\s*\/\/.*$/gm, "")) : t;
  } catch {
    return null;
  }
}

// Geometrie scritte nei due formati Bedrock -> { identificativo: geometria nel formato nuovo }
function geometrieDa(j) {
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

// ---------- Molang minimo: solo le espressioni di bone_visibility dei blocchi ----------
// Sostituisce q.block_state('x') con il valore dello stato e calcola il risultato.
// Accetta solo numeri, true/false e operatori: qualsiasi altra cosa vale "visibile".
export function visibile(espr, stati) {
  if (typeof espr === "boolean") return espr;
  if (typeof espr === "number") return espr !== 0;
  if (typeof espr !== "string") return true;
  const testo = espr.replace(/(?:q|query)\.block_state\(\s*'([^']+)'\s*\)/g, (_, s) => JSON.stringify(stati[s] ?? 0));
  if (!/^[\d\s.()=!<>&|+\-*/?:]*(?:(?:true|false)[\d\s.()=!<>&|+\-*/?:]*)*$/.test(testo)) return true;
  try {
    return !!Function(`"use strict"; return (${testo});`)();
  } catch {
    return true;
  }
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

// ---------- chi ha lavorato su cosa (da git) ----------
// Un solo "git log" per tutto addon/: per ogni file la lista dei commit (soprannome, data).
// Gli autori diventano soprannomi tramite team.json (login GitHub o nome uguale al soprannome);
// chi non è nel gruppo non compare (il repository è pubblico: mai nomi veri).
function storiaFile(root, addonRel, team) {
  const soprannome = (nome, email) => {
    const login = (String(email).match(/^\d+\+([^@]+)@users\.noreply\.github\.com$/i) || [])[1];
    const m = team.find((t) => (login && t.github && t.github.toLowerCase() === login.toLowerCase()) || [t.nome, t.github].some((x) => x && x.toLowerCase() === String(nome).toLowerCase()));
    return m?.nome || "";
  };
  const mappa = new Map();
  let testo = "";
  try {
    // execFileSync, non execSync: su Windows la shell scambierebbe i "|" del formato per comandi.
    testo = execFileSync("git", ["log", "--no-merges", "--format=@@%H|%an|%ae|%cI", "--name-only", "--", addonRel], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return mappa;
  }
  let commit = null;
  for (const riga of testo.split(/\r?\n/)) {
    if (riga.startsWith("@@")) {
      const [hash, nome, email, data] = riga.slice(2).split("|");
      commit = { hash, chi: soprannome(nome, email), data };
    } else if (riga.trim() && commit) {
      const f = riga.trim();
      if (!mappa.has(f)) mappa.set(f, []);
      mappa.get(f).push(commit);
    }
  }
  return mappa;
}

// ---------- suoni originali dei blocchi ----------
// Bedrock (bedrock-samples) dice quale suono usa ogni tipo di blocco, con volume e tono;
// i file audio li prende il browser dal server ufficiale Mojang (gli stessi del gioco Java).
async function suoniOriginali(root, tipi) {
  const [sj, defs, versioni] = await Promise.all([
    scarica(root, `${SAMPLES}/sounds.json`),
    scarica(root, `${SAMPLES}/sounds/sound_definitions.json`),
    scarica(root, "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json"),
  ]);
  if (!sj?.block_sounds || !defs?.sound_definitions || !versioni) return {};
  const ultima = versioni.versions?.find((v) => v.id === versioni.latest?.release);
  const pacchetto = ultima && (await scarica(root, ultima.url));
  const indice = pacchetto?.assetIndex?.url && (await scarica(root, pacchetto.assetIndex.url));
  const oggetti = indice?.objects;
  if (!oggetti) return {};
  const file = (nomeSuono) =>
    (defs.sound_definitions[nomeSuono]?.sounds || [])
      .map((s) => (typeof s === "string" ? s : s?.name))
      .map((s) => oggetti[`minecraft/${s}.ogg`]?.hash)
      .filter(Boolean)
      .map((h) => `https://resources.download.minecraft.net/${h.slice(0, 2)}/${h}`);
  const out = {};
  for (const tipo of tipi) {
    const ev = sj.block_sounds[tipo]?.events;
    if (!ev) continue;
    const voce = (e) => (e && typeof e === "object" ? { file: file(e.sound), tono: tra(e.pitch, 1), volume: e.volume ?? 1 } : null);
    const rompi = voce(ev.break);
    const colpo = voce(ev.hit);
    if (rompi?.file.length && colpo?.file.length) out[tipo] = { rompi, colpo };
  }
  return out;
}

// ---------- lettura ----------
export async function leggiContenuti(root, addon) {
  const team = leggiJson(path.join(root, "team.json"))?.membri || [];
  const config = leggiJson(path.join(root, "mods.json")) || { mods: [], anteprime: {} };
  const rel = (f) => path.relative(root, f).split(path.sep).join("/");
  const storia = storiaFile(root, rel(addon) || "addon", team);
  const mods = [];
  const contenuti = [];
  const vanillaGeo = new Set();
  const vanillaAnim = new Set();
  const tipiSuono = new Set();
  const blocchi = new Map(); // id -> dati grezzi, per gli oggetti che piazzano blocchi
  const entitaPer = new Map();

  for (const mod of config.mods) {
    const bp = path.join(addon, "behavior_packs", mod.behavior_pack);
    const rp = path.join(addon, "resource_packs", mod.resource_pack);
    if (!fs.existsSync(bp) || !fs.existsSync(rp)) continue;
    const rpNome = path.basename(rp);
    const it = leggiLang(path.join(rp, "texts", "it_IT.lang"));
    const en = leggiLang(path.join(rp, "texts", "en_US.lang"));
    const terrain = leggiJson(path.join(rp, "textures", "terrain_texture.json"))?.texture_data || {};
    const itemTex = leggiJson(path.join(rp, "textures", "item_texture.json"))?.texture_data || {};
    const blocksRp = leggiJson(path.join(rp, "blocks.json")) || {};
    const manifest = leggiJson(path.join(bp, "manifest.json"));
    const importata = (mod.importata || []).map((h) => h.toLowerCase());

    const geometrie = {};
    const fileGeo = {};
    for (const f of elencaJson(path.join(rp, "models"))) for (const [id, g] of Object.entries(geometrieDa(leggiJson(f)))) { geometrie[id] = g; fileGeo[id] = rel(f); }
    const animazioni = {};
    for (const f of elencaJson(path.join(rp, "animations"))) Object.assign(animazioni, leggiJson(f)?.animations || {});

    // percorso texture ("textures/blocks/x") -> file nel sito e nel repository
    const texturePng = (r) => {
      if (!r) return null;
      for (const est of [".png", ".tga"]) if (fs.existsSync(path.join(rp, r + est))) return { sito: `rp/${rpNome}/${r}${est}`, repo: rel(path.join(rp, r + est)) };
      return null;
    };
    const daAtlante = (atlante, nome) => {
      let t = atlante[nome]?.textures;
      if (Array.isArray(t)) t = t[0];
      if (t && typeof t === "object") t = t.path;
      return typeof t === "string" ? t : null;
    };
    // Chi ci ha lavorato e quando, dai file che formano il contenuto.
    const crediti = (files) => {
      const commit = files.filter(Boolean).flatMap((f) => storia.get(f) || []);
      const data = commit.map((c) => c.data).sort().pop() || "";
      const chi = new Set(mod.autori || []);
      for (const c of commit) if (c.chi && !importata.some((h) => c.hash.startsWith(h))) chi.add(c.chi);
      return { autori: [...chi], modificato: data };
    };
    const controllo = (nome, ok) => ({ nome, ok: !!ok });
    const base = { mod: mod.id };

    // ----- blocchi -----
    for (const f of elencaJson(path.join(bp, "blocks"))) {
      const b = leggiJson(f)?.["minecraft:block"];
      const id = b?.description?.identifier;
      if (!id) continue;
      const comp = b.components || {};
      const mining = comp["minecraft:destructible_by_mining"];
      const durezza = typeof mining === "number" ? mining : Number(mining?.seconds_to_destroy ?? mining?.value);
      const suono = blocksRp[id]?.sound || "stone";
      tipiSuono.add(suono);
      let forma = comp["minecraft:geometry"];
      const visibilita = (forma && typeof forma === "object" && forma.bone_visibility) || {};
      if (forma && typeof forma === "object") forma = forma.identifier;
      // texture per faccia, come material_instances (con "*" per le facce non indicate) o blocks.json
      const mi = comp["minecraft:material_instances"] || {};
      const facce = {};
      const fileTex = [];
      const metodo = (mi["*"] || Object.values(mi)[0] || {}).render_method || "opaque";
      for (const faccia of ["up", "down", "north", "south", "east", "west"]) {
        let nome = (mi[faccia] || mi[["north", "south", "east", "west"].includes(faccia) ? "side" : ""] || mi["*"] || {}).texture;
        if (typeof nome === "string" && mi[nome]?.texture) nome = mi[nome].texture; // istanza che rimanda a un'altra
        if (!nome) {
          const t = blocksRp[id]?.textures;
          nome = typeof t === "string" ? t : t?.[faccia] || (["north", "south", "east", "west"].includes(faccia) ? t?.side : null) || t?.side || t?.up;
        }
        const tex = texturePng(daAtlante(terrain, nome));
        if (tex) {
          facce[faccia] = tex.sito;
          fileTex.push(tex.repo);
        }
      }
      const texture = facce.north || facce.up || Object.values(facce)[0] || null;
      // Blocco tecnico invisibile nel gioco: forma di cubo e tutte le texture trasparenti.
      const invisibile = fileTex.length > 0 && (!forma || String(forma).startsWith("minecraft:")) && fileTex.every((t) => pngTuttoTrasparente(path.join(root, t)));
      // Texture per istanza di materiale ("*", "sopra"...): i modelli 3D le usano faccia per faccia, come il gioco.
      const istanze = {};
      for (const [k, v] of Object.entries(mi)) {
        let nome = v?.texture;
        if (typeof nome === "string" && mi[nome]?.texture) nome = mi[nome].texture;
        const tex = texturePng(daAtlante(terrain, nome));
        if (tex) istanze[k] = tex.sito;
      }
      const statiDefault = Object.fromEntries(Object.entries(b.description.states || {}).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v?.values?.min ?? 0]));
      const geoIntera = forma && !String(forma).startsWith("minecraft:") ? geometrie[forma] || null : null;
      const nascoste = (stati) => Object.entries(visibilita).filter(([, e]) => !visibile(e, stati)).map(([o]) => o);
      const geo = geoIntera ? filtraOssa(geoIntera, nascoste(statiDefault)) : null;
      const tags = (Array.isArray(comp["minecraft:tags"]) ? comp["minecraft:tags"] : Object.keys(comp).filter((k) => k.startsWith("tag:")).map((k) => k.slice(4)));
      const attrezzi = ["pickaxe", "axe", "shovel", "hoe"].filter((a) => tags.includes(`minecraft:is_${a}_item_destructible`));
      const voce = {
        ...base,
        tipo: "blocco",
        id,
        nome: it[`tile.${id}.name`] || "",
        nomeEn: en[`tile.${id}.name`] || "",
        texture,
        facce,
        trasparente: metodo !== "opaque",
        invisibile: invisibile || undefined,
        forma: forma || null,
        modello: geo ? { geo, animazioni: {} } : null,
        istanze: geo && Object.keys(istanze).length > 1 ? istanze : undefined,
        durezza: Number.isFinite(durezza) && durezza >= 0 ? durezza : 0,
        attrezzi,
        suono,
        luce: comp["minecraft:light_emission"] || 0,
        ...crediti([rel(f), ...fileTex, fileGeo[forma]]),
        controlli: [controllo("nome italiano", it[`tile.${id}.name`]), controllo("nome inglese", en[`tile.${id}.name`]), controllo("texture", texture), controllo("forma", forma && (String(forma).startsWith("minecraft:") || geo))],
      };
      contenuti.push(voce);
      blocchi.set(id, { voce, geoIntera, nascoste });
    }

    // ----- entità (prima degli oggetti: servono a chi le piazza) -----
    const bpEntita = new Map(elencaJson(path.join(bp, "entities")).map((x) => [leggiJson(x)?.["minecraft:entity"]?.description?.identifier, x]));
    for (const f of elencaJson(path.join(rp, "entity"))) {
      const d = leggiJson(f)?.["minecraft:client_entity"]?.description;
      const id = d?.identifier;
      if (!id) continue;
      const geoId = d.geometry?.default || Object.values(d.geometry || {})[0];
      const textures = Object.fromEntries(Object.entries(d.textures || {}).map(([k, v]) => [k, texturePng(v)]).filter(([, v]) => v));
      const texture = (textures.default || Object.values(textures)[0])?.sito || null;
      const sprite = geoId === "geometry.item_sprite";
      let geo = geometrie[geoId] || null;
      if (!geo && geoId && !sprite && !/vuoto|empty/i.test(geoId)) vanillaGeo.add(geoId);
      const anim = {};
      for (const [breve, completo] of Object.entries(d.animations || {})) if (animazioni[completo]) anim[breve] = animazioni[completo];
      // Animazioni che il gioco fa sempre (senza condizioni); le altre si scelgono a mano.
      const sempre = (d.scripts?.animate || []).filter((a) => typeof a === "string" && String(d.animations?.[a] || "").startsWith("animation."));
      for (const a of sempre) if (!anim[a]) vanillaAnim.add(d.animations[a]);
      const condizioni = Object.fromEntries((d.scripts?.animate || []).filter((a) => a && typeof a === "object").flatMap((o) => Object.entries(o)));
      const fileBp = bpEntita.get(id);
      const comportamento = fileBp ? leggiJson(fileBp)?.["minecraft:entity"] : null;
      const proiettile = !!comportamento?.components?.["minecraft:projectile"];
      const invisibile = /vuoto|empty/i.test(geoId || "") || (geo && !(geo.bones || []).some((o) => (o.cubes || []).length));
      const voce = {
        ...base,
        tipo: "entita",
        genere: invisibile ? "tecnica" : proiettile ? "proiettile" : "creatura",
        id,
        nome: it[`entity.${id}.name`] || "",
        nomeEn: en[`entity.${id}.name`] || "",
        texture,
        aspetti: Object.fromEntries(Object.entries(textures).map(([k, v]) => [k, v.sito])),
        sprite,
        invisibile,
        modello: geo || (geoId && !sprite && !invisibile) ? { geo: geo || null, animazioni: anim, sempre, condizioni, geoId, nomi: d.animations || {} } : null,
        ...crediti([rel(f), fileBp && rel(fileBp), ...Object.values(textures).map((t) => t.repo), fileGeo[geoId]]),
        controlli: [
          controllo("nome italiano", it[`entity.${id}.name`]),
          controllo("nome inglese", en[`entity.${id}.name`]),
          controllo("texture", texture || invisibile),
          controllo("modello 3D", geo || sprite || invisibile || (geoId && !geometrie[geoId])),
          controllo("comportamento", comportamento),
        ],
      };
      contenuti.push(voce);
      entitaPer.set(id, voce);
    }

    // ----- oggetti -----
    for (const f of elencaJson(path.join(bp, "items"))) {
      const i = leggiJson(f)?.["minecraft:item"];
      const id = i?.description?.identifier;
      if (!id) continue;
      const comp = i.components || {};
      let icona = comp["minecraft:icon"];
      if (icona && typeof icona === "object") icona = icona.texture || icona.textures?.default;
      const tex = texturePng(daAtlante(itemTex, icona));
      const dn = comp["minecraft:display_name"]?.value;
      // Il gioco mostra il nome di un oggetto solo tramite minecraft:display_name (che punta ai .lang).
      const nomeIt = (dn && (it[dn] || (/\s/.test(dn) ? dn : ""))) || "";
      const nomeEn = (dn && (en[dn] || (/\s/.test(dn) ? dn : ""))) || "";
      // Come si vede quando è posato: blocco che piazza, entità che piazza, o un pezzo di un blocco (mods.json).
      const piazza = comp["minecraft:block_placer"]?.block;
      const evoca = comp["minecraft:entity_placer"]?.entity;
      contenuti.push({
        ...base,
        tipo: "oggetto",
        id,
        nome: nomeIt,
        nomeEn,
        texture: tex?.sito || null,
        posato: piazza ? { blocco: typeof piazza === "string" ? piazza : piazza?.name } : evoca ? { entita: evoca } : config.anteprime?.[id] || null,
        lancia: comp["minecraft:projectile"]?.projectile_entity || null,
        modello: null,
        ...crediti([rel(f), tex?.repo, fs.existsSync(path.join(rp, "attachables", `${id.split(":")[1]}.json`)) ? rel(path.join(rp, "attachables", `${id.split(":")[1]}.json`)) : null]),
        controlli: [controllo("nome italiano", nomeIt), controllo("nome inglese", nomeEn), controllo("icona", tex)],
      });
    }

    mods.push({
      id: mod.id,
      nome: mod.nome,
      descrizione: mod.descrizione || "",
      autori: mod.autori || [],
      file: mod.file || "",
      versione: (manifest?.header?.version || []).join("."),
      rp: rpNome,
    });
  }

  // ----- oggetti posati: geometria pronta per il visore -----
  for (const c of contenuti) {
    if (c.tipo !== "oggetto" || !c.posato) continue;
    if (c.posato.blocco) {
      const b = blocchi.get(c.posato.blocco);
      if (!b) { c.posato = null; continue; }
      const tutti = { ...(c.posato.stati || {}) };
      if (b.geoIntera) {
        const sopra = filtraOssa(b.geoIntera, b.nascoste(tutti));
        c.posato = {
          tipo: "blocco",
          blocco: b.voce.id,
          nomeBlocco: b.voce.nome || b.voce.id,
          texture: b.voce.texture,
          geo: c.posato.ossa ? filtraOssa(b.geoIntera, b.nascoste(tutti), c.posato.ossa) : sopra,
          geoSulBlocco: c.posato.ossa ? sopra : null,
        };
      } else {
        c.posato = { tipo: "blocco", blocco: b.voce.id, nomeBlocco: b.voce.nome || b.voce.id, texture: b.voce.texture, facce: b.voce.facce, geo: null };
      }
    } else if (c.posato.entita) {
      const e = entitaPer.get(c.posato.entita);
      c.posato = e ? { tipo: "entita", entita: e.id } : null;
    }
  }

  // ----- proiettili: come in Minecraft, si vedono dentro l'oggetto che li lancia ("In volo"),
  // non come contenuti a parte (nel gioco l'entità in volo non compare in nessun menu) -----
  for (const c of contenuti) {
    if (c.tipo !== "oggetto") continue;
    const e = c.lancia && contenuti.find((x) => x.tipo === "entita" && x.id === c.lancia);
    if (e) { c.inVolo = e.id; e.dentro = c.id; }
    delete c.lancia;
  }

  // ----- modelli e animazioni del gioco base (es. il pipistrello usa quello di Minecraft) -----
  const geoVanilla = {};
  for (const geoId of vanillaGeo) {
    const j = await scarica(root, `${SAMPLES}/models/entity/${geoId.replace(/^geometry\./, "")}.geo.json`);
    const g = geometrieDa(j)[geoId];
    if (g) geoVanilla[geoId] = g;
  }
  const animVanilla = {};
  for (const nome of vanillaAnim) {
    const gruppo = nome.split(".")[1];
    const j = await scarica(root, `${SAMPLES}/animations/${gruppo}.animation.json`);
    if (j?.animations?.[nome]) animVanilla[nome] = j.animations[nome];
  }
  for (const c of contenuti) {
    if (c.tipo !== "entita" || !c.modello) continue;
    if (!c.modello.geo && geoVanilla[c.modello.geoId]) {
      c.modello.geo = geoVanilla[c.modello.geoId];
      c.modello.originale = true; // modello del gioco base
    }
    if (!c.modello.geo) {
      c.modello = null;
      continue;
    }
    // animazioni fatte sempre: dal gioco base se la mod non le ha
    for (const breve of c.modello.sempre) {
      const completo = c.modello.nomi[breve];
      if (!c.modello.animazioni[breve] && animVanilla[completo]) c.modello.animazioni[breve] = animVanilla[completo];
    }
    delete c.modello.nomi;
  }

  const suoni = await suoniOriginali(root, [...tipiSuono]);
  for (const c of contenuti) if (c.tipo === "blocco" && !suoni[c.suono] && !SUONI_BASE.includes(c.suono)) c.suono = "stone";
  return { mods, contenuti, suoni };
}
