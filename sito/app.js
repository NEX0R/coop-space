// Pagina del team: legge dati.json (creato da scripts/sito.mjs a ogni modifica su main)
// e chiede a GitHub, in diretta, le pull request aperte e le ultime modifiche.
import { preparaAdesivi, aggiungiPrototipi } from "./adesivi.js";
import { geometrieDa, preparaAttachable, geometriaArmaturaVanilla } from "./attachable.js";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Markdown minimo e sicuro: `codice`, **grassetto**, [testo](https://...)
const md = (s) =>
  esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

// "Ultima versione 0.320.996" o "Anteprima PR #23 (0.320.1000)" -> "0.320.996" / "0.320.1000"
const versioneDa = (nome) => (String(nome || "").match(/\d+\.\d+\.\d+/) || [""])[0];

const fa = (data) => {
  const sec = Math.round((Date.now() - new Date(data).getTime()) / 1000);
  if (!isFinite(sec)) return "";
  if (sec < 90) return "adesso";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min fa`;
  const ore = Math.round(min / 60);
  if (ore < 36) return `${ore} ${ore === 1 ? "ora" : "ore"} fa`;
  const giorni = Math.round(ore / 24);
  return `${giorni} ${giorni === 1 ? "giorno" : "giorni"} fa`;
};

// ---------- progressi ----------
function mostraCompiti(sezioni) {
  const tutti = (s) => s.gruppi.flatMap((g) => g.compiti);
  const trova = (nome) => sezioni.find((s) => s.titolo.toLowerCase().startsWith(nome));
  const pre = trova("preamboli");
  const numeri = [];
  if (pre) {
    const c = tutti(pre);
    const f = c.filter((x) => x.fatto).length;
    numeri.push(`<div class="numero"><b>${f}/${c.length}</b><span>preamboli fatti</span><div class="barra"><i style="width:${c.length ? Math.round((f / c.length) * 100) : 0}%"></i></div></div>`);
  }
  for (const [nome, etichetta] of [["da fare", "da fare"], ["in corso", "in corso"], ["fatto", "fatti"]]) {
    const s = trova(nome);
    if (s) numeri.push(`<div class="numero"><b>${tutti(s).length}</b><span>${etichetta}</span></div>`);
  }
  $("numeri").innerHTML = numeri.join("");

  $("compiti").innerHTML = sezioni
    .map((s) => {
      const n = tutti(s).length;
      const aperta = !/^fatto/i.test(s.titolo) ? " open" : "";
      const gruppi = s.gruppi
        .map(
          (g) =>
            (g.titolo ? `<div class="gruppo">${md(g.titolo)}</div>` : "") +
            g.compiti
              .map(
                (c) => `<div class="compito${c.fatto ? " fatto" : ""}">
                  <span class="spunta" aria-label="${c.fatto ? "fatto" : "da fare"}">${c.fatto ? "✓" : ""}</span>
                  <div><span class="testo">${md(c.testo)}</span>${
                    c.chi ? `<span class="chi">${esc(c.chi)}</span>` : c.fatto || /^fatto/i.test(s.titolo) ? "" : '<span class="chi libero">libero</span>'
                  }${c.note.length ? `<ul class="note">${c.note.map((x) => `<li>${md(x)}</li>`).join("")}</ul>` : ""}</div>
                </div>`
              )
              .join("")
        )
        .join("");
      return `<details class="sezione-compiti"${aperta}><summary>${esc(s.titolo)} (${n})</summary>${n ? gruppi : '<p class="nota">Niente, per ora.</p>'}</details>`;
    })
    .join("");
}

// ---------- GitHub in diretta (con 3 minuti di cache: GitHub concede 60 richieste l'ora) ----------
// fresco: salta la cache (lo usa l'aggiornamento in diretta); chiave: per legare la cache a un commit preciso.
const limite = { resta: null, reset: 0 }; // letture rimaste a questa connessione, e quando si azzerano
async function github(percorso, { fresco = false, chiave = "gh:" + percorso } = {}) {
  try {
    const c = JSON.parse(localStorage.getItem(chiave) || "null");
    if (!fresco && c && Date.now() - c.t < 180000) return c.d;
  } catch {}
  const r = await fetch("https://api.github.com/" + percorso, { headers: { Accept: "application/vnd.github+json" } });
  const resta = r.headers.get("x-ratelimit-remaining");
  if (resta !== null) Object.assign(limite, { resta: Number(resta), reset: Number(r.headers.get("x-ratelimit-reset")) * 1000 });
  if (!r.ok) throw new Error(r.status === 403 ? "troppe richieste a GitHub, riprova tra un po'" : "GitHub ha risposto " + r.status);
  const d = await r.json();
  try {
    localStorage.setItem(chiave, JSON.stringify({ t: Date.now(), d }));
  } catch {}
  return d;
}

const ETICHETTE = { accesso: "accesso", idea: "idea", problema: "problema", messaggio: "messaggio" };

async function mostraRichieste(repo) {
  try {
    const voci = (await github(`repos/${repo}/issues?state=open&per_page=15`)).filter((i) => !i.pull_request);
    $("richieste").innerHTML = voci.length
      ? voci
          .map(
            (i) => `<li><a href="${esc(i.html_url)}" target="_blank" rel="noopener">#${i.number} ${esc(i.title)}</a>${i.labels
              .filter((l) => ETICHETTE[l.name])
              .map((l) => `<span class="etichetta">${esc(l.name)}</span>`)
              .join("")}<div class="meta">di ${esc(i.user.login)} · ${fa(i.created_at)}${i.comments ? ` · ${i.comments} rispost${i.comments === 1 ? "a" : "e"}` : ""}</div></li>`
          )
          .join("")
      : '<li class="nota">Nessuna richiesta aperta.</li>';
  } catch (e) {
    $("richieste").innerHTML = `<li class="nota">Non disponibile: ${esc(e.message)}.</li>`;
  }
}

// File di ogni release (tag -> nomi dei file), per i pulsanti "Solo <mod>" delle anteprime.
const FILE_RELEASE = new Map();
const COMPLETO = "coop-space.mcaddon";

// Nome da mostrare per un .mcaddon: quello di mods.json; se la mod non c'è ancora in main
// (per esempio il progetto personale di qualcuno) si ricava dal file: katana.mcaddon -> "Katana".
function nomeDaFile(file) {
  const m = (DATI?.mods || []).find((x) => x.file === file);
  if (m) return m.nome;
  const s = file.replace(/.mcaddon$/, "").replace(/[-_]+/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Un pulsante "Solo <mod>" per ogni .mcaddon della release, tranne l'add-on completo.
// Uno per mod (npm run package ne crea uno per ogni mod di mods.json), mai uno per oggetto.
function pulsantiMod(base, file, classe) {
  const ordine = (DATI?.mods || []).map((m) => m.file);
  const pos = (f) => (ordine.includes(f) ? ordine.indexOf(f) : ordine.length);
  return file
    .filter((f) => f.endsWith(".mcaddon") && f !== COMPLETO)
    .sort((a, b) => pos(a) - pos(b) || a.localeCompare(b))
    .map((f) => `<a class="${classe}" href="${base}/${esc(f)}" title="Solo questa mod, per i tuoi mondi: poi attivala nei Pacchetti comportamento">Solo ${esc(nomeDaFile(f))}</a>`)
    .join(" ");
}

async function mostraGitHub(repo, fresco = false) {
  mostraRichieste(repo);
  try {
    const prs = await github(`repos/${repo}/pulls?state=open&per_page=30`, { fresco });
    // Fuori dall'if: serve anche ai prototipi più sotto (prima era dentro l'else e i prototipi davano errore).
    let anteprime = new Map();
    if (!prs.length) {
      $("pr").innerHTML = '<p class="nota">Nessuna proposta aperta.</p>';
    } else {
      let stati;
      [stati, anteprime] = await Promise.all([
        Promise.all(
          prs.slice(0, 6).map((p) =>
            github(`repos/${repo}/commits/${p.head.sha}/check-runs?per_page=20`)
              .then((r) => r.check_runs || [])
              .catch(() => null)
          )
        ),
        github(`repos/${repo}/releases?per_page=100`, { fresco })
          .then((r) => {
            for (const x of r) FILE_RELEASE.set(x.tag_name, (x.assets || []).map((a) => a.name));
            return new Map(r.map((x) => [x.tag_name, versioneDa(x.name)]));
          })
          .catch(() => new Map()),
      ]);
      $("pr").innerHTML =
        '<ul class="elenco">' +
        prs
          .map((p, i) => {
            const runs = stati[i];
            let stato = "";
            if (runs && runs.length) {
              const ko = runs.some((r) => ["failure", "timed_out", "cancelled"].includes(r.conclusion));
              const attesa = runs.some((r) => r.status !== "completed");
              stato = ko ? '<span class="stato ko">controllo fallito</span>' : attesa ? '<span class="stato attesa">controllo in corso</span>' : '<span class="stato ok">controllo passato</span>';
            }
            const prima = p.base.ref !== "main" ? prs.find((q) => q.head.ref === p.base.ref) : null;
            const anteprima = anteprime.has(`anteprima-pr-${p.number}`)
              ? ` <a class="stato ok" href="https://github.com/${repo}/releases/download/anteprima-pr-${p.number}/coop-space-mondo-prova.mcworld">mondo di prova ${esc(anteprime.get(`anteprima-pr-${p.number}`) || "")}</a> <a class="stato ok" href="https://github.com/${repo}/releases/download/anteprima-pr-${p.number}/coop-space.mcaddon">add-on</a>`
              : "";
            return `<li><a href="${esc(p.html_url)}" target="_blank" rel="noopener">#${p.number} ${esc(p.title)}</a>${personale(p) !== null ? ' <span class="etichetta">personale</span>' : ""} ${stato}${anteprima}
              <div class="meta">di ${esc(p.user.login)} · aperta ${fa(p.created_at)}${p.draft ? " · bozza" : ""}${prima ? ` · da fondere dopo la #${prima.number}` : ""}</div></li>`;
          })
          .join("") +
        "</ul>";
    }
    await mostraPrototipi(repo, prs, anteprime);
  } catch (e) {
    $("pr").innerHTML = `<p class="nota">Non riesco a leggere GitHub: ${esc(e.message)}.</p>`;
    $("prototipi").innerHTML = `<p class="nota">Non riesco a leggere GitHub: ${esc(e.message)}.</p>`;
    $("personali").innerHTML = `<p class="nota">Non riesco a leggere GitHub: ${esc(e.message)}.</p>`;
  }
  try {
    const commits = await github(`repos/${repo}/commits?sha=main&per_page=6`);
    $("commit").innerHTML = commits
      .map((c) => {
        const righe = c.commit.message.split("\n").filter(Boolean);
        const merge = righe[0].match(/^Merge pull request #(\d+)/);
        const titolo = merge && righe[1] ? `#${merge[1]} ${righe[1]}` : righe[0];
        return `<li><a href="${esc(c.html_url)}" target="_blank" rel="noopener">${esc(titolo)}</a><div class="meta">${esc(c.author?.login || c.commit.author.name)} · ${fa(c.commit.author.date)}</div></li>`;
      })
      .join("");
  } catch (e) {
    $("commit").innerHTML = `<li class="nota">Non disponibile: ${esc(e.message)}.</li>`;
  }
}

// ---------- prototipi: le pull request aperte che cambiano l'add-on ----------
// Non sono ancora nella versione stabile: si provano con il loro mondo di prova.
// Per ogni proposta: i contenuti nuovi (nome dai .lang della proposta, icona dal suo ramo)
// e la lista "## Come provarlo" scritta nella descrizione. Una richiesta a GitHub per proposta;
// i file si leggono da raw.githubusercontent.com, che non conta nel limite di 60 richieste l'ora.
const CARTELLE = { blocks: "blocco", items: "oggetto", entities: "entita" };
const RP_PREDEFINITO = "addon/resource_packs/coop_space_rp";
const crudo = (repo, sha, percorso) => `https://raw.githubusercontent.com/${repo}/${sha}/${percorso}`;
const leggiCrudo = (url) =>
  fetch(url)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
const SAMPLES = "https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack";
// Percorsi dei file in main (una lettura, in cache): servono a trovare attachable, geometrie e
// animazioni che la proposta riusa senza toccarli. I file si leggono dal ramo della proposta;
// se lì non ci sono (ramo vecchio), si ripiega su main.
let percorsiMain = null;
const leggiPercorsiMain = (repo) =>
  (percorsiMain ??= github(`repos/${repo}/git/trees/main?recursive=1`)
    .then((r) => (r.tree || []).map((x) => x.path))
    .catch(() => []));

// Righe "- [ ] ...", "- ..." o "1. ..." sotto il titolo "## Come provarlo", fino al titolo dopo.
function comeProvarlo(corpo) {
  const righe = String(corpo || "").split(/\r?\n/);
  const inizio = righe.findIndex((r) => /^#{2,3}\s*come provarlo/i.test(r.trim()));
  if (inizio < 0) return [];
  const voci = [];
  for (const r of righe.slice(inizio + 1)) {
    if (/^#{1,3}\s/.test(r.trim())) break;
    const m = r.match(/^\s*(?:[-*]\s+(?:\[[ xX]\]\s*)?|\d+[.)]\s+)(.+)/);
    if (m) voci.push(m[1].trim());
  }
  return voci;
}

// Le righe "chiave=valore" aggiunte a un file .lang, lette dalla differenza della proposta.
function righeLang(file) {
  const mappa = {};
  for (const r of String(file?.patch || "").split("\n")) {
    const m = r.match(/^\+([^#=+][^=]*)=(.*)$/);
    if (m) mappa[m[1].trim()] = m[2].trim();
  }
  return mappa;
}

async function contenutiDellaProposta(repo, p) {
  // Una mod importata può avere più di 100 file (Katana 146): si leggono fino a 3 pagine.
  const files = [];
  for (let pagina = 1; pagina <= 3; pagina++) {
    const parte = await github(`repos/${repo}/pulls/${p.number}/files?per_page=100&page=${pagina}`, { chiave: `gh:files:${p.head.sha}:${pagina}` });
    files.push(...parte);
    if (parte.length < 100) break;
  }
  // Contenuti nuovi, più gli oggetti modificati: un'arma cambiata in una proposta deve
  // mostrare le sue viste in mano anche se l'oggetto esisteva già in main.
  const nuovi = files.filter(
    (f) =>
      (f.status === "added" && /^addon\/behavior_packs\/[^/]+\/(blocks|items|entities)\/.+\.json$/.test(f.filename)) ||
      (f.status === "modified" && /^addon\/behavior_packs\/[^/]+\/items\/.+\.json$/.test(f.filename)),
  );
  if (!nuovi.length) return [];
  const lang = (nome) => righeLang(files.find((f) => f.filename.endsWith(`/texts/${nome}.lang`)));
  const it = lang("it_IT");
  const en = lang("en_US");
  // Ogni behavior pack ha il suo resource pack (terra_bruciata_bp -> terra_bruciata_rp): una proposta può toccarne più d'uno.
  const rpToccati = [...new Set(files.map((f) => f.filename.match(/^addon\/resource_packs\/[^/]+/)?.[0]).filter(Boolean))];
  const rpDi = (bpFile) => {
    const gemello = bpFile.replace(/^addon\/behavior_packs\/([^/]+?)(_bp)?\/.*$/, "addon/resource_packs/$1_rp");
    // Se la proposta non tocca nessun resource pack (es. oggetto modificato da solo),
    // il gemello è comunque quello giusto: sta già in main e si legge dal ramo.
    return rpToccati.includes(gemello) || !rpToccati.length ? gemello : rpToccati[0] || RP_PREDEFINITO;
  };
  // Nomi dai .lang interi del ramo: per un contenuto modificato il nome non sta nella differenza.
  const langInteri = {};
  const nomeDaLang = async (rp, file, chiave) => {
    if (!chiave) return "";
    langInteri[`${rp}/${file}`] ??= (async () => {
      const testo = await fetch(crudo(repo, p.head.sha, `${rp}/texts/${file}.lang`)).then((r) => (r.ok ? r.text() : "")).catch(() => "");
      const mappa = {};
      for (const riga of testo.split(/\r?\n/)) {
        const m = riga.match(/^([^#=\s][^=]*)=(.*?)(\t*##.*)?$/);
        if (m) mappa[m[1].trim()] = m[2].trim();
      }
      return mappa;
    })();
    return (await langInteri[`${rp}/${file}`])[chiave] || "";
  };
  const perRp = {};
  const daRp = (rp) => {
    if (perRp[rp]) return perRp[rp];
    const atlanti = {};
    const atlante = (nome) => (atlanti[nome] ??= leggiCrudo(crudo(repo, p.head.sha, `${rp}/textures/${nome}.json`)).then((j) => j?.texture_data || {}));
    const png = async (nomeAtlante, chiave) => {
      if (!chiave) return "";
      let t = (await atlante(nomeAtlante))[chiave]?.textures;
      if (Array.isArray(t)) t = t[0];
      if (t && typeof t === "object") t = t.path;
      return t ? crudo(repo, p.head.sha, `${rp}/${t}.png`) : "";
    };
    return (perRp[rp] = { png, blocks: leggiCrudo(crudo(repo, p.head.sha, `${rp}/blocks.json`)) });
  };
  // File di un resource pack: prima quelli toccati dalla proposta, poi quelli che stanno già
  // in main (una proposta può riusare attachable, geometria o animazioni senza toccarli).
  // I contenuti si leggono dal ramo; se un file lì manca, si ripiega su main.
  const leggiDalRamo = async (percorso) =>
    (await leggiCrudo(crudo(repo, p.head.sha, percorso))) ?? (await leggiCrudo(crudo(repo, "main", percorso)));
  const candidati = async (rp, cartella) => {
    const dentro = (nome) => nome.startsWith(`${rp}/${cartella}/`) && nome.endsWith(".json");
    const dallaProposta = files.filter((f) => f.status !== "removed" && dentro(f.filename)).map((f) => f.filename);
    const daMain = (await leggiPercorsiMain(repo)).filter((nome) => dentro(nome) && !dallaProposta.includes(nome));
    return [...dallaProposta, ...daMain];
  };
  // Modelli 3D: gli stessi file .geo.json che usa il gioco, letti dal ramo solo quando si apre il visore.
  const fileGeo = files.filter((f) => f.status !== "removed" && /^addon\/resource_packs\/.+\.geo\.json$/.test(f.filename)).map((f) => f.filename);
  const giaLetti = {};
  const geometria = async (id, rp) => {
    if (/^geometry\.(humanoid|player)\.armor\./.test(id || ""))
      return geometriaArmaturaVanilla(await leggiCrudo(`${SAMPLES}/models/entity/player_armor.json`), id);
    const breve = String(id).split(".").pop();
    const daMain = rp ? (await candidati(rp, "models")).filter((nome) => nome.endsWith(".geo.json")) : [];
    const ordine = [...new Set([...fileGeo, ...daMain])].sort((a, b) => Number(b.includes(breve)) - Number(a.includes(breve)));
    for (const nome of ordine) {
      const g = geometrieDa(await (giaLetti[nome] ??= leggiDalRamo(nome)))[id];
      if (g) return g;
    }
    // Geometria del gioco base (es. quella di un mob di Minecraft).
    return geometrieDa(await leggiCrudo(`${SAMPLES}/models/entity/${String(id).replace(/^geometry\./, "")}.geo.json`))[id] || null;
  };
  // Attachable, animazioni e render controller di un pack, letti una volta sola quando servono.
  const perPack = {};
  const datiPack = (rp) => {
    if (perPack[rp]) return perPack[rp];
    const attachables = (async () => {
      const mappa = new Map();
      for (const nome of await candidati(rp, "attachables")) {
        const d = (await leggiDalRamo(nome))?.["minecraft:attachable"]?.description;
        if (d?.identifier && !mappa.has(d.identifier)) mappa.set(d.identifier, d);
      }
      return mappa;
    })();
    const animazioni = (async () => {
      const mappa = {};
      for (const nome of await candidati(rp, "animations")) Object.assign(mappa, (await leggiDalRamo(nome))?.animations || {});
      return mappa;
    })();
    const controllers = (async () => {
      const mappa = {};
      for (const nome of await candidati(rp, "render_controllers"))
        for (const [chiave, rc] of Object.entries((await leggiDalRamo(nome))?.render_controllers || {})) mappa[chiave] = { ...rc, __nome: chiave };
      return mappa;
    })();
    return (perPack[rp] = { attachables, animazioni, controllers });
  };
  const fileEntita = files.filter((f) => f.status !== "removed" && /^addon\/resource_packs\/[^/]+\/entity\/.+\.json$/.test(f.filename)).map((f) => f.filename);
  const clientEntita = async (id) => {
    for (const nome of fileEntita) {
      const d = (await leggiCrudo(crudo(repo, p.head.sha, nome)))?.["minecraft:client_entity"]?.description;
      if (d?.identifier === id) return { d, rp: nome.match(/^addon\/resource_packs\/[^/]+/)[0] };
    }
    return null;
  };
  return Promise.all(
    nuovi.map(async (f) => {
      const { png, blocks: blocksPromise } = daRp(rpDi(f.filename));
      const tipo = CARTELLE[f.filename.split("/")[3]];
      const j = (await leggiCrudo(crudo(repo, p.head.sha, f.filename))) || {};
      const radice = j["minecraft:block"] || j["minecraft:item"] || j["minecraft:entity"] || {};
      const id = radice.description?.identifier || f.filename.split("/").pop().replace(/\.json$/, "");
      const comp = radice.components || {};
      let chiave = `entity.${id}.name`;
      let texture = "";
      let caricaModello = null;
      if (tipo === "oggetto") {
        chiave = comp["minecraft:display_name"]?.value || "";
        let icona = comp["minecraft:icon"];
        if (icona && typeof icona === "object") icona = icona.texture || icona.textures?.default;
        texture = await png("item_texture", icona);
        // In mano o indossato: l'attachable con lo stesso identifier, nel ramo della proposta
        // o già in main. Le viste sono le stesse della versione stabile (sito/attachable.js).
        caricaModello = async () => {
          const rp = rpDi(f.filename);
          let descrizione = null;
          let rpAttachable = rp;
          for (const candidato of [...new Set([rp, ...rpToccati])]) {
            descrizione = (await datiPack(candidato).attachables).get(id) || null;
            if (descrizione) { rpAttachable = candidato; break; }
          }
          if (!descrizione) return null;
          const geoId = descrizione.geometry?.default || Object.values(descrizione.geometry || {})[0];
          const [geo, animPack, controllers] = await Promise.all([
            geometria(geoId, rpAttachable),
            datiPack(rpAttachable).animazioni,
            datiPack(rpAttachable).controllers,
          ]);
          const animazioni = {};
          for (const [breve, completo] of Object.entries(descrizione.animations || {})) {
            let dati = animPack[completo] || null;
            if (!dati && String(completo).startsWith("animation."))
              dati = (await leggiCrudo(`${SAMPLES}/animations/${completo.split(".")[1]}.animation.json`))?.animations?.[completo] || null;
            animazioni[breve] = { completo, dati };
          }
          const percorsoTex = descrizione.textures?.default || Object.values(descrizione.textures || {})[0];
          let textureAttachable = null;
          if (percorsoTex) {
            const file = `${rpAttachable}/${percorsoTex}.png`;
            const nelRepo = files.some((x) => x.filename === file && x.status !== "removed") || (await leggiPercorsiMain(repo)).includes(file);
            textureAttachable = nelRepo ? crudo(repo, p.head.sha, file) : `${SAMPLES}/${percorsoTex}.png`;
          }
          const slot = { "slot.armor.head": "head", "slot.armor.chest": "chest", "slot.armor.legs": "legs", "slot.armor.feet": "feet" }[comp["minecraft:wearable"]?.slot] || null;
          const attachable = preparaAttachable({
            descrizione,
            geo,
            texture: textureAttachable,
            animazioni,
            renderControllers: [].concat(descrizione.render_controllers || [])
              .map((n) => controllers[typeof n === "string" ? n : Object.keys(n || {})[0]])
              .filter(Boolean),
            slotIndossato: slot,
          });
          return { attachable, parziale: attachable.parziale };
        };
      } else if (tipo === "blocco") {
        chiave = `tile.${id}.name`;
        const mi = comp["minecraft:material_instances"] || {};
        texture = await png("terrain_texture", (mi["*"] || Object.values(mi)[0] || {}).texture);
        let forma = comp["minecraft:geometry"];
        if (forma && typeof forma === "object") forma = forma.identifier;
        if (forma && !String(forma).startsWith("minecraft:")) caricaModello = async () => {
          const geo = await geometria(forma, rpDi(f.filename));
          if (!geo) return null;
          const istanze = Object.fromEntries((await Promise.all(Object.entries(mi).map(async ([k, v]) => [k, await png("terrain_texture", mi[v?.texture]?.texture || v?.texture)]))).filter(([, u]) => u));
          return { modello: { geo, animazioni: {} }, istanze: Object.keys(istanze).length > 1 ? istanze : undefined };
        };
      } else if (tipo === "entita") {
        caricaModello = async () => {
          const c = await clientEntita(id);
          if (!c) return null;
          const geoId = c.d.geometry?.default || Object.values(c.d.geometry || {})[0];
          let t = c.d.textures?.default || Object.values(c.d.textures || {})[0];
          const tex = t ? crudo(repo, p.head.sha, `${c.rp}/${t}.png`) : "";
          if (geoId === "geometry.item_sprite") return { sprite: true, texture: tex };
          const geo = await geometria(geoId, c.rp);
          return geo && tex ? { texture: tex, genere: "creatura", modello: { geo, animazioni: {}, sempre: [] } } : null;
        };
      }
      const blocksRp = await blocksPromise || {};
      const mining = comp["minecraft:destructible_by_mining"];
      const seconds = typeof mining === "number" ? mining : Number(mining?.seconds_to_destroy);
      const suono = blocksRp[id]?.sound || "stone";
      return { tipo, id, nome: it[chiave] || (await nomeDaLang(rpDi(f.filename), "it_IT", chiave)), nomeEn: en[chiave] || (await nomeDaLang(rpDi(f.filename), "en_US", chiave)), texture, caricaModello,
        durezza: tipo === "blocco" && Number.isFinite(seconds) && seconds >= 0 ? seconds : 1.5,
        suono: ["metal", "stone", "wood", "gravel", "sand", "grass"].includes(suono) ? suono : "stone" };
    })
  );
}

// Progetto personale (guide/progetti-personali.md): etichetta "personale" o titolo "Progetto di <soprannome>: …".
// Restituisce il soprannome ("" se il titolo non lo dice), oppure null se è una proposta normale.
function personale(p) {
  const m = String(p.title || "").match(/^progetto di ([^\s:]+)/i);
  if (m) return m[1];
  return (p.labels || []).some((l) => l.name === "personale") ? "" : null;
}

async function mostraPrototipi(repo, prs, anteprime) {
  const ordina = (a, b) => b.number - a.number;
  const proposte = prs.filter((p) => personale(p) === null && anteprime.has(`anteprima-pr-${p.number}`)).sort(ordina);
  const personali = prs.filter((p) => personale(p) !== null).sort(ordina);
  const modelliPrototipo = [];
  const apri = (e) => {
    const scheda = e.target.closest("[data-prototipo]");
    if (!scheda) return;
    const c = modelliPrototipo[Number(scheda.dataset.prototipo)];
    apriPrototipo(modelliPrototipo[Number(scheda.dataset.prototipo)]);
  };
  $("prototipi").onclick = apri;
  $("personali").onclick = apri;
  await Promise.all([
    disegnaProposte($("prototipi"), repo, proposte, anteprime, modelliPrototipo, "Nessun prototipo da provare, per ora."),
    disegnaProposte($("personali"), repo, personali, anteprime, modelliPrototipo, "Nessun progetto personale, per ora."),
  ]);
  aggiungiPrototipi(modelliPrototipo);
}
// Il prototipo si apre con il suo modello vero (lo stesso .geo.json del gioco), letto dal ramo la prima volta.
async function apriPrototipo(c) {
  if (!c || !["blocco", "oggetto", "entita"].includes(c.tipo)) return;
  const extra = c.caricaModello ? await (c.modelloLetto ??= c.caricaModello().catch(() => null)) : null;
  const voce = { ...c, ...(extra || {}), prototipo: true, attrezzi: [], controlli: [] };
  if (!voce.texture || (voce.tipo === "entita" && !voce.modello && !voce.sprite)) return; // niente da mostrare
  voce.facce = { "*": voce.texture };
  apriContenuto(voce);
}

async function disegnaProposte(dove, repo, proposte, anteprime, modelliPrototipo, vuoto) {
  if (!proposte.length) {
    dove.innerHTML = `<p class="nota">${vuoto}</p>`;
    return;
  }
  const contenuti = await Promise.all(proposte.map((p) => contenutiDellaProposta(repo, p).catch(() => null)));
  // Le spunte già messe in "Come provarlo" restano anche quando la sezione si aggiorna in diretta.
  const voce = (i) => i.closest("[data-pr]").dataset.pr + "|" + i.parentElement.textContent.trim();
  const spuntate = new Set([...document.querySelectorAll("#prototipi [data-pr] input:checked")].map(voce));
  const visti = new Set(); // se due proposte portano lo stesso contenuto, si mostra nella più recente
  dove.innerHTML = proposte
    .map((p, i) => {
      const tutti = contenuti[i] || [];
      const doppi = tutti.filter((c) => visti.has(c.id));
      const lista = tutti.filter((c) => !visti.has(c.id) && visti.add(c.id));
      const dove = doppi.length ? proposte.find((q, k) => k < i && (contenuti[k] || []).some((c) => c.id === doppi[0].id)) : null;
      const prove = comeProvarlo(p.body);
      const base = `https://github.com/${repo}/releases/download/anteprima-pr-${p.number}`;
      const inCorso = /^in corso/i.test(p.title);
      const autore = personale(p);
      const pronta = anteprime.has(`anteprima-pr-${p.number}`);
      return `<article class="prototipo" data-pr="${p.number}">
        <div><a href="${esc(p.html_url)}" target="_blank" rel="noopener"><strong>#${p.number} ${esc(p.title)}</strong></a>
          <span class="stato attesa">${autore !== null ? "progetto personale" : inCorso ? "in lavorazione" : "da provare"}</span></div>
        <div class="meta">di ${esc(autore || p.user.login)} · aggiornato ${fa(p.updated_at)}${pronta ? ` · versione ${esc(anteprime.get(`anteprima-pr-${p.number}`) || "?")}` : ""}</div>
        ${
          pronta
            ? `<p class="azioni"><a class="stato ok" href="${base}/coop-space-mondo-prova.mcworld">Mondo di prova</a> <a class="stato ok" href="${base}/coop-space.mcaddon">Add-on completo</a> ${pulsantiMod(base, FILE_RELEASE.get(`anteprima-pr-${p.number}`) || [], "stato ok")}</p>`
            : '<p class="nota">Mondo di prova non ancora pronto: arriva pochi minuti dopo l\'ultimo caricamento, se il progetto cambia l\'add-on.</p>'
        }
        ${
          contenuti[i] === null
            ? '<p class="nota">Non riesco a leggere i contenuti di questa proposta.</p>'
            : lista.length
              ? `<div class="griglia">${lista
                  .map(
                    (c) => {
                      const indice = modelliPrototipo.push(Object.assign(c, { aggiornato: p.updated_at })) - 1;
                      return `<button class="scheda" type="button" data-prototipo="${indice}">
                ${c.texture ? `<img src="${esc(c.texture)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'vuoto'}))">` : '<span class="vuoto"></span>'}
                <span><span class="tipo">${TIPI[c.tipo] || c.tipo} · prototipo</span><br><strong>${esc(c.nome || c.nomeEn || c.id)}</strong>
                <span class="id">${esc(c.id)}</span>${c.tipo === "blocco" ? `<span class="id">Rottura a mano: ${secondi(tickRottura(c.durezza, 1))}</span>` : ""}</span></button>`;
                    })
                  .join("")}</div>`
              : dove
                ? `<p class="nota">I suoi contenuti sono mostrati nella #${dove.number}, che li contiene già.</p>`
                : '<p class="nota">Nessun contenuto nuovo: cambia come funzionano le cose che ci sono già.</p>'
        }
        ${
          prove.length
            ? `<details open><summary>Come provarlo (${prove.length})</summary><ul class="prova">${prove
                .map((v) => `<li><label><input type="checkbox"> <span>${md(v)}</span></label></li>`)
                .join("")}</ul></details>`
            : '<p class="nota">La descrizione non ha ancora la lista "Come provarlo".</p>'
        }
      </article>`;
    })
    .join("");
  for (const i of document.querySelectorAll("#prototipi [data-pr] input")) i.checked = spuntate.has(voce(i));
}

// ---------- contenuti, divisi per mod ----------
const TIPI = { blocco: "Blocco", oggetto: "Oggetto", entita: "Entità" };
const FILTRI_TIPO = [["", "Tutti"], ["blocco", "Blocchi"], ["oggetto", "Oggetti"], ["entita", "Entità"]];
const GENERI = { creatura: "Creatura", proiettile: "Proiettile", tecnica: "Entità tecnica" };
let DATI = null;
const filtro = { mod: "", tipo: "", testo: "" };

// Codici colore di Minecraft (§0-§f) nei nomi: diventano testo colorato; §l, §o, §r e simili si tolgono.
const COLORI_MC = { 0: "#000000", 1: "#0000AA", 2: "#00AA00", 3: "#00AAAA", 4: "#AA0000", 5: "#AA00AA", 6: "#FFAA00", 7: "#AAAAAA", 8: "#555555", 9: "#5555FF", a: "#55FF55", b: "#55FFFF", c: "#FF5555", d: "#FF55FF", e: "#FFFF55", f: "#FFFFFF" };
const senzaCodici = (s) => String(s ?? "").replace(/§./g, "");
function nomeMc(s) {
  const testo = String(s ?? "");
  if (!/§[0-9a-f]/i.test(testo)) return esc(senzaCodici(testo));
  let html = "", colore = null, primo = null;
  for (const pezzo of testo.split(/(§.)/)) {
    const m = pezzo.match(/^§(.)$/);
    if (m) { const k = m[1].toLowerCase(); if (COLORI_MC[k]) primo ??= colore = COLORI_MC[k]; else if (k === "r") colore = null; continue; }
    if (pezzo) html += colore ? `<span style="color:${colore}">${esc(pezzo)}</span>` : esc(pezzo);
  }
  const [r, g, b] = (primo || "#FFFFFF").slice(1).match(/../g).map((x) => parseInt(x, 16) / 255);
  const chiaro = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.35;
  return `<span class="nome-mc${chiaro ? "" : " su-chiaro"}">${html}</span>`;
}
const nomeDi = (c) => c.nome || c.nomeEn || c.id;
const data = (iso) => (iso ? new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
const tickRottura = (durezza, velocita = 1) => (durezza > 0 ? Math.ceil((30 * durezza) / Math.max(1, velocita)) : 0);
const secondi = (tick) => (tick ? `${(tick / 20).toLocaleString("it-IT", { maximumFractionDigits: 2 })} s` : "subito");

// Attrezzi: velocità di Minecraft. Contano solo se il blocco ha l'etichetta dell'attrezzo.
const ATTREZZI = { pickaxe: "Piccone", axe: "Ascia", shovel: "Pala", hoe: "Zappa" };
const LIVELLI = [["di legno", 2], ["di pietra", 4], ["di rame", 5], ["di ferro", 6], ["di diamante", 8], ["di netherite", 9], ["d'oro", 12]];
function sceltaAttrezzi(c) {
  const voci = [{ nome: "Mano", velocita: 1 }];
  for (const a of c.attrezzi || []) for (const [di, v] of LIVELLI) voci.push({ nome: `${ATTREZZI[a] || a} ${di}`, velocita: v });
  return voci;
}

function cartellino(c, i) {
  const problemi = (c.controlli || []).filter((k) => !k.ok).map((k) => k.nome);
  const genere = c.tipo === "entita" && c.genere !== "creatura" ? ` · ${GENERI[c.genere] || c.genere}` : "";
  const mini3d = (c.tipo === "blocco" || (c.tipo === "entita" && c.modello && !c.invisibile && !c.sprite)) ? " data-mini" : "";
  const icona = c.tipo === "entita" && !c.sprite ? "" : c.texture ? `<img src="${esc(c.texture)}" alt="">` : "";
  return `<button class="scheda" type="button" data-indice="${i}">
    <span class="mini"${mini3d}>${icona}${c.invisibile ? '<span class="fantasma" title="Invisibile nel gioco">?</span>' : ""}</span>
    <span class="corpo"><span class="tipo">${TIPI[c.tipo] || c.tipo}${genere}</span>
      <strong>${nomeMc(nomeDi(c))}</strong>
      <span class="meta">${c.autori?.length ? `di ${esc(c.autori.join(", "))}` : ""}${c.modificato ? ` · modificato ${data(c.modificato)}` : ""}</span>
      ${problemi.length ? `<span class="problemi">✗ manca: ${esc(problemi.join(", "))}</span>` : ""}</span>
  </button>`;
}

function mostraContenuti(dati) {
  DATI = dati;
  const { mods, contenuti } = dati;
  if (!contenuti.length) {
    $("contenuti").innerHTML = '<p class="nota">Ancora nessun contenuto.</p>';
    return;
  }
  const chip = (gruppo, valore, testo) => `<button type="button" class="chip" data-gruppo="${gruppo}" data-valore="${esc(valore)}" aria-pressed="${filtro[gruppo] === valore}">${esc(testo)}</button>`;
  $("filtro-mod").innerHTML = chip("mod", "", "Tutte le mod") + mods.map((m) => chip("mod", m.id, m.nome)).join("");
  $("filtro-tipo").innerHTML = FILTRI_TIPO.map(([v, t]) => chip("tipo", v, t)).join("");
  $("contenuti").innerHTML = mods
    .map((m) => {
      const suoi = contenuti.map((c, i) => [c, i]).filter(([c]) => c.mod === m.id && !c.dentro); // i proiettili stanno nel loro oggetto
      return `<section class="mod" data-mod="${esc(m.id)}" aria-labelledby="mod-${esc(m.id)}">
        <div class="mod-testa">
          <div><h3 id="mod-${esc(m.id)}">${esc(m.nome)}</h3>
            <p class="meta">di ${esc((m.autori || []).join(", ") || "?")} · ${suoi.length} contenuti · versione ${esc(m.versione || "?")}</p>
            <p class="nota">${esc(m.descrizione || "")}</p></div>
          <a class="bottone secondario piccolo" data-file="${esc(m.file || "")}" href="https://github.com/${dati.repo}/releases/download/ultima-versione/${esc(m.file || "")}" hidden>Scarica solo ${esc(m.nome)}</a>
        </div>
        <div class="griglia">${suoi.map(([c, i]) => cartellino(c, i)).join("")}</div>
        <p class="nota vuota" hidden>Nessun contenuto con questi filtri.</p>
      </section>`;
    })
    .join("");
  document.querySelector(".filtri").onclick = (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    filtro[b.dataset.gruppo] = b.dataset.valore;
    applicaFiltri();
  };
  $("cerca").oninput = () => { filtro.testo = $("cerca").value.trim().toLowerCase(); applicaFiltri(); };
  $("contenuti").onclick = (e) => {
    const b = e.target.closest("[data-indice]");
    if (b) apriContenuto(contenuti[Number(b.dataset.indice)]);
  };
  $("contenuti").addEventListener("pointerover", precaricaVisore);
  $("contenuti").addEventListener("focusin", precaricaVisore);
  applicaFiltri();
  preparaMiniature();
}

function applicaFiltri() {
  for (const b of document.querySelectorAll(".filtri .chip")) b.setAttribute("aria-pressed", String(filtro[b.dataset.gruppo] === b.dataset.valore));
  for (const sez of document.querySelectorAll("#contenuti .mod")) {
    const fuori = filtro.mod && sez.dataset.mod !== filtro.mod;
    sez.hidden = fuori;
    let visibili = 0;
    for (const b of sez.querySelectorAll("[data-indice]")) {
      const c = DATI.contenuti[Number(b.dataset.indice)];
      const testo = `${senzaCodici(c.nome)} ${senzaCodici(c.nomeEn)} ${c.id}`.toLowerCase();
      const ok = (!filtro.tipo || c.tipo === filtro.tipo) && (!filtro.testo || testo.includes(filtro.testo));
      b.hidden = !ok;
      if (ok) visibili++;
    }
    sez.querySelector(".vuota").hidden = visibili > 0;
  }
}

// Modello con più istanze di materiale (es. "*" per i lati e "sopra" per il coperchio): le texture
// si impilano in un'unica immagine e ogni faccia punta alla sua, come fa il gioco con material_instances.
async function conIstanze(geo, istanze) {
  const nomi = Object.keys(istanze || {});
  if (nomi.length < 2) return null;
  const W = geo.description?.texture_width || 16;
  const H = geo.description?.texture_height || 16;
  const carica = (url) => new Promise((ok, no) => Object.assign(new Image(), { crossOrigin: "anonymous", onload() { ok(this); }, onerror: no, src: url }));
  const immagini = await Promise.all(nomi.map((n) => carica(istanze[n]))).catch(() => null);
  if (!immagini) return null;
  const tela = Object.assign(document.createElement("canvas"), { width: W, height: H * nomi.length });
  const ctx = tela.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  immagini.forEach((im, k) => ctx.drawImage(im, 0, k * H, W, H));
  const base = Math.max(0, nomi.indexOf("*"));
  const nuova = structuredClone(geo);
  nuova.description = { ...nuova.description, texture_height: H * nomi.length };
  for (const osso of nuova.bones || [])
    for (const cubo of osso.cubes || []) {
      if (Array.isArray(cubo.uv)) cubo.uv = [cubo.uv[0], cubo.uv[1] + base * H];
      else
        for (const faccia of Object.values(cubo.uv || {})) {
          const k = nomi.indexOf(faccia.material_instance);
          if (Array.isArray(faccia.uv)) faccia.uv = [faccia.uv[0], faccia.uv[1] + (k < 0 ? base : k) * H];
        }
    }
  return { geo: nuova, texture: tela.toDataURL() };
}

// Miniature 3D di blocchi ed entità, disegnate una alla volta quando la scheda arriva sullo schermo.
function preparaMiniature() {
  const oss = new IntersectionObserver(
    (voci) => {
      for (const v of voci) {
        if (!v.isIntersecting) continue;
        oss.unobserve(v.target);
        const c = DATI.contenuti[Number(v.target.closest("[data-indice]").dataset.indice)];
        scenaDi(c)
          .then(async ({ scena }) => (await apriVisore()).miniatura(scena))
          .then((url) => { v.target.innerHTML = `<img src="${url}" alt="">`; v.target.classList.add("tre-d"); })
          .catch((e) => console.warn("miniatura", c.id, e));
      }
    },
    { rootMargin: "200px" },
  );
  for (const el of document.querySelectorAll("#contenuti [data-mini]")) oss.observe(el);
}

let visore = null;
let visoreInCaricamento = null;
async function apriVisore() {
  if (visore) return visore;
  // Le librerie 3D arrivano da una CDN: alla prima apertura possono metterci un po'.
  // Chi chiama mostra "Caricamento… (librerie 3D)"; qui un tetto di tempo, così un
  // caricamento appeso diventa un errore chiaro invece di un'attesa infinita.
  visoreInCaricamento ??= import("./visore.js").then((v) => (visore = v));
  return Promise.race([
    visoreInCaricamento,
    new Promise((_, ko) => setTimeout(() => ko(new Error("le librerie 3D non arrivano (rete lenta?): riprova")), 30000)),
  ]);
}
// Precarica il visore quando il puntatore (o il fuoco da tastiera) arriva su una scheda:
// così la prima apertura non aspetta le librerie 3D.
function precaricaVisore() {
  if (visore || visoreInCaricamento) return;
  apriVisore().catch(() => { visoreInCaricamento = null; });
}
const stato = (testo) => ($("visore-stato").textContent = testo);
const trova = (id, tipo) => DATI?.contenuti.find((x) => x.id === id && (!tipo || x.tipo === tipo));

// Le viste di un oggetto: inventario (icona piatta), in mano o indossato (attachable),
// posato, in volo. Senza attachable resta l'icona a rilievo di prima, chiamata col suo nome.
function visteDi(c) {
  const voci = [];
  const att = c.attachable;
  if (att) {
    voci.push(["inventario", "Inventario"]);
    if (att.invisibile) voci.push(["mano", "In mano"]);
    if (att.viste?.prima) voci.push(["prima", "In mano · prima persona"]);
    if (att.viste?.terza) voci.push(["terza", "In mano · terza persona"]);
    if (att.viste?.indossato) voci.push(["indossato", "Indossato"]);
  }
  if (c.posato) voci.push(["posato", c.posato.tipo === "entita" ? "Posato (com'è nel mondo)" : c.posato.geoSulBlocco ? "Posato (solo l'oggetto)" : "Posato"]);
  if (c.posato?.geoSulBlocco) voci.push(["altare", /altare/i.test(c.posato.nomeBlocco || "") ? "Sull'altare" : "Sul blocco"]);
  if (!att) voci.push(["icona", "Icona (inventario)"]);
  if (c.inVolo) voci.push(["volo", "In volo (quando lo lanci)"]);
  return voci;
}
function vistaPredefinita(c) {
  const att = c.attachable;
  if (att?.viste?.prima) return "prima";
  if (att?.viste?.indossato) return "indossato";
  if (att?.viste?.terza) return "terza";
  if (att) return "inventario";
  return c.posato ? "posato" : "icona";
}

// Cosa mostrare nel visore per un contenuto, secondo le scelte (vista, aspetto, animazione).
async function scenaDi(c, scelte = {}) {
  const v = await apriVisore();
  if (c.tipo === "blocco") {
    const base = c.modello ? (await conIstanze(c.modello.geo, c.istanze)) || { geo: c.modello.geo, texture: c.texture } : await v.geoBlocco(c.facce || { "*": c.texture });
    return { scena: { ...base, tipo: "blocco", durezza: c.durezza ?? 1.5, materiale: c.suono, suoni: DATI?.suoni?.[c.suono], particelle: c.texture } };
  }
  if (c.tipo === "entita") {
    if (c.invisibile) return { scena: null, messaggio: "Nel gioco è invisibile: è un'entità tecnica che serve al funzionamento della mod (per esempio per sedersi)." };
    if (c.sprite || !c.modello) return { scena: { geo: await v.geoOggetto(c.texture), texture: c.texture }, messaggio: "In volo si vede come la sua icona, sempre girata verso chi guarda." };
    const texture = c.aspetti?.[scelte.aspetto] || c.texture;
    const avvia = [...(c.modello.sempre || []), ...(scelte.animazione ? [scelte.animazione] : [])];
    return { scena: { geo: c.modello.geo, texture, animazioni: c.modello.animazioni || {}, avvia } };
  }
  // oggetto
  const p = c.posato;
  const att = c.attachable;
  const vista = scelte.vista || vistaPredefinita(c);
  if (vista === "volo" && trova(c.inVolo, "entita")) return scenaDi(trova(c.inVolo, "entita"));
  if (att?.invisibile && vista === "mano")
    return { scena: null, messaggio: "In mano è invisibile: nel gioco non si vede niente, l'icona sta solo nell'inventario." };
  if (att && ["prima", "terza", "indossato"].includes(vista) && att.viste?.[vista]) {
    const vv = att.viste[vista];
    const messaggi = {
      prima: "In mano in prima persona: camera fissa negli occhi del giocatore, mirino al centro, schermo 16:9 come nel gioco. Il braccio non è disegnato.",
      terza: "In mano in terza persona, come ti vedono gli altri. Trascina per girarlo.",
      indossato: "Indossato, con il modello dell'attachable. Trascina per girarlo.",
    };
    return { scena: { geo: vv.geo, texture: att.texture, animazioni: vv.animazioni || {}, avvia: vv.avvia || [], primaPersona: !!vv.primaPersona }, messaggio: messaggi[vista] };
  }
  if (vista === "inventario")
    return { scena: { geo: await v.geoIconaPiatta(c.texture), texture: c.texture }, messaggio: "Icona piatta, come nell'inventario." };
  if (p && vista === "altare" && p.geoSulBlocco) return { scena: { geo: p.geoSulBlocco, texture: p.texture } };
  if (p && vista === "posato") {
    if (p.tipo === "entita" && trova(p.entita, "entita")) return scenaDi(trova(p.entita, "entita"), scelte);
    if (p.geo) return { scena: { geo: p.geo, texture: p.texture } };
    if (trova(p.blocco, "blocco")) return scenaDi(trova(p.blocco, "blocco"), scelte);
  }
  return { scena: { geo: await v.geoOggetto(c.texture), texture: c.texture } };
}

function selettore(id, etichetta, voci, valore) {
  return `<label>${esc(etichetta)}<select id="${id}">${voci.map(([v, t]) => `<option value="${esc(v)}"${v === valore ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
}

let aperto = null;
async function apriContenuto(c, scelte = {}) {
  const dialogo = $("finestra");
  if (!dialogo.open) dialogo.showModal();
  const mio = (aperto = { c, scelte }); // se nel frattempo si apre altro, questa apertura si ferma
  $("f-titolo").innerHTML = nomeMc(nomeDi(c));
  const mod = DATI?.mods.find((m) => m.id === c.mod);
  // Scelte possibili per questo contenuto.
  const html = [];
  if (c.tipo === "oggetto") {
    const voci = visteDi(c);
    if (voci.length > 1) html.push(selettore("scelta-vista", "Vista", voci, scelte.vista || vistaPredefinita(c)));
  }
  if (c.tipo === "entita" && c.aspetti && Object.keys(c.aspetti).length > 1)
    html.push(selettore("scelta-aspetto", "Aspetto", Object.keys(c.aspetti).map((k) => [k, k.replace(/_/g, " ")]), scelte.aspetto || Object.keys(c.aspetti)[0]));
  const anim = c.tipo === "entita" && c.modello && !c.sprite ? Object.keys(c.modello.animazioni || {}).filter((a) => !(c.modello.sempre || []).includes(a)) : [];
  if (anim.length) html.push(selettore("scelta-animazione", "Animazione", [["", "Nessuna (posa normale)"], ...anim.map((a) => [a, a.replace(/_/g, " ")])], scelte.animazione || ""));
  const blocco = c.tipo === "blocco" || (c.tipo === "oggetto" && (scelte.vista || vistaPredefinita(c)) === "posato" && c.posato?.tipo === "blocco" && !c.posato.geo && trova(c.posato.blocco, "blocco"));
  const bloccoDati = c.tipo === "blocco" ? c : blocco ? trova(c.posato.blocco, "blocco") : null;
  if (bloccoDati) {
    const voci = sceltaAttrezzi(bloccoDati);
    html.push(selettore("scelta-attrezzo", "Attrezzo", voci.map((a) => [String(a.velocita), a.nome]), String(scelte.velocita || 1)));
  }
  $("f-scelte").innerHTML = html.join("");
  for (const [id, chiave] of [["scelta-vista", "vista"], ["scelta-aspetto", "aspetto"], ["scelta-animazione", "animazione"]])
    if ($(id)) $(id).onchange = (e) => apriContenuto(c, { ...mio.scelte, [chiave]: e.target.value });
  if ($("scelta-attrezzo")) $("scelta-attrezzo").onchange = (e) => { mio.scelte.velocita = Number(e.target.value); aggiornaTempo(bloccoDati); };

  // Dettagli.
  const righe = [];
  if (c.nome) righe.push(["Nome", nomeMc(c.nome)]);
  if (c.nomeEn) righe.push(["In inglese", nomeMc(c.nomeEn)]);
  righe.push(["Id", `<code>${esc(c.id)}</code>`]);
  if (mod) righe.push(["Mod", esc(mod.nome)]);
  if (c.prototipo) righe.push(["Stato", "prototipo: non ancora nella versione stabile"]);
  if (c.autori?.length) righe.push(["Fatto da", esc(c.autori.join(", "))]);
  if (c.modificato) righe.push(["Ultima modifica", data(c.modificato)]);
  if (c.tipo === "entita") righe.push(["Genere", esc(GENERI[c.genere] || c.genere || "")]);
  if (c.inVolo) righe.push(["Si lancia", "sì: in volo diventa un proiettile (vista \"In volo\")"]);
  if (c.posato) righe.push(["Si posa", c.posato.tipo === "entita" ? "come entità nel mondo" : `su ${esc(c.posato.nomeBlocco || c.posato.blocco)}`]);
  if (bloccoDati) {
    righe.push(["Rottura", '<span id="f-tempo"></span>']);
    righe.push(["Più veloce con", bloccoDati.attrezzi?.length ? esc(bloccoDati.attrezzi.map((a) => ATTREZZI[a] || a).join(", ").toLowerCase()) : "nessun attrezzo: sempre a mano"]);
    if (bloccoDati.luce) righe.push(["Luce", esc(bloccoDati.luce)]);
  }
  const problemi = (c.controlli || []).filter((k) => !k.ok);
  if (c.controlli?.length) righe.push(["Controlli", problemi.length ? `<span class="problemi">✗ manca: ${esc(problemi.map((k) => k.nome).join(", "))}</span>` : "tutti a posto ✓"]);
  if (c.parziale?.length) righe.push(["Anteprima parziale", esc(c.parziale.join("; "))]);
  $("f-dettagli").innerHTML = righe.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("");
  if (bloccoDati) aggiornaTempo(bloccoDati);

  stato(visore ? "Caricamento… (modello)" : "Caricamento… (librerie 3D, prima apertura)");
  try {
    const { scena, messaggio } = await scenaDi(c, scelte);
    if (aperto !== mio) return;
    const v = await apriVisore();
    if (aperto !== mio) return;
    if (!scena) {
      $("tela").hidden = true;
      $("mirino").hidden = true;
      $("tela-box").classList.remove("prima-persona");
      stato(messaggio);
      return;
    }
    $("tela").hidden = false;
    v.impostaAttrezzo(mio.scelte.velocita || 1);
    scena.onStato = (testo) => { if (aperto === mio) stato(testo); };
    if (!(await v.mostra($("tela"), scena)) || aperto !== mio) return;
    stato(messaggio || (scena.tipo === "blocco" ? "Tieni premuto sul blocco per romperlo. Trascina fuori dal blocco per girarlo." : "Trascina per girarlo, due dita o rotella per lo zoom."));
  } catch (e) {
    if (aperto === mio) stato("Non riesco a mostrare il modello: " + (e?.message || e));
    console.error(e);
  }
}

function aggiornaTempo(b) {
  const vel = aperto?.scelte.velocita || 1;
  const usa = vel > 1 && b.attrezzi?.length ? vel : 1;
  const t = tickRottura(b.durezza ?? 1.5, usa);
  const mano = tickRottura(b.durezza ?? 1.5, 1);
  if ($("f-tempo")) $("f-tempo").textContent = usa > 1 ? `${secondi(t)} con questo attrezzo (${secondi(mano)} a mano)` : `${secondi(mano)} a mano`;
  apriVisore().then((v) => v.impostaAttrezzo(usa));
}

// Modelli propri (da Blockbench) e il robottino di esempio: si aprono nella stessa finestra.
function primaGeometria(j) {
  const g = j?.["minecraft:geometry"]?.[0];
  if (g) return g;
  const vecchia = Object.entries(j || {}).find(([k]) => k.startsWith("geometry."));
  if (vecchia) return { description: { identifier: vecchia[0], texture_width: vecchia[1].texturewidth, texture_height: vecchia[1].textureheight }, bones: vecchia[1].bones || [] };
  throw new Error("nel file non trovo nessun modello Bedrock");
}
async function mostraLibero(titolo, scena, animazioni) {
  const dialogo = $("finestra");
  if (!dialogo.open) dialogo.showModal();
  aperto = { c: null, scelte: {} };
  $("f-titolo").textContent = titolo;
  const nomi = Object.keys(animazioni || {});
  $("f-scelte").innerHTML = nomi.length ? selettore("scelta-animazione", "Animazione", [["", "Nessuna"], ...nomi.map((n) => [n, n.replace(/^animation\./, "")])], nomi[0]) : "";
  $("f-dettagli").innerHTML = "";
  $("tela").hidden = false;
  const v = await apriVisore();
  await v.mostra($("tela"), { ...scena, animazioni, avvia: nomi.slice(0, 1) });
  if ($("scelta-animazione")) $("scelta-animazione").onchange = (e) => v.animazioni(e.target.value ? [e.target.value] : []);
  stato("Trascina per girarlo, due dita o rotella per lo zoom.");
}

function preparaVisore() {
  $("chiudi").onclick = () => $("finestra").close();
  $("finestra").addEventListener("click", (e) => { if (e.target === $("finestra")) $("finestra").close(); });
  $("finestra").addEventListener("close", () => { aperto = null; if (location.hash.startsWith("#contenuto=")) history.replaceState(null, "", location.pathname + location.search); });
  $("suono-visore").onclick = async () => {
    const attivo = $("suono-visore").getAttribute("aria-pressed") !== "true";
    $("suono-visore").setAttribute("aria-pressed", String(attivo));
    $("suono-visore").textContent = attivo ? "Suono sì" : "Suono no";
    (await apriVisore()).impostaAudio(attivo);
  };
  $("esempio").onclick = async () => {
    try {
      const [geo, anim] = await Promise.all(["esempi/robottino.geo.json", "esempi/robottino.animation.json"].map((u) => fetch(u).then((r) => r.json())));
      await mostraLibero("Esempio: robottino animato", { geo: primaGeometria(geo), texture: "esempi/robottino.png" }, anim.animations);
    } catch (e) { stato("Esempio non disponibile: " + e.message); }
  };
  $("carica-miei").onclick = async () => {
    const [fg, fp, fa_] = [$("file-geo"), $("file-png"), $("file-anim")].map((i) => i.files?.[0] || null);
    if (!fg || !fp) { $("miei-stato").textContent = "Scegli almeno il modello (.geo.json) e la texture (.png)."; return; }
    try {
      const geo = primaGeometria(JSON.parse(await fg.text()));
      const animazioni = fa_ ? JSON.parse(await fa_.text()).animations || {} : {};
      $("miei-stato").textContent = "";
      await mostraLibero(fg.name, { geo, texture: URL.createObjectURL(fp) }, animazioni);
    } catch (e) {
      $("miei-stato").textContent = "File non valido: " + e.message;
    }
  };
  // Link diretto a un contenuto: ...#contenuto=vamp:vino_rito
  const daLink = decodeURIComponent(location.hash.match(/^#contenuto=(.+)$/)?.[1] || "");
  const daAprire = DATI?.contenuti.find((x) => x.id === daLink && !x.dentro);
  if (daAprire) apriContenuto(daAprire);
}

// ---------- avvio ----------
async function avvio() {
  let dati;
  try {
    dati = await fetch("dati.json", { cache: "no-store" }).then((r) => r.json());
  } catch {
    $("compiti").innerHTML = '<p class="nota">Non trovo i dati del sito.</p>';
    return;
  }
  mostraContenuti(dati);
  // Adesivi: un contenuto apre il visore 3D, l'icona di una mod porta ai suoi contenuti.
  preparaAdesivi(dati, (a) => {
    if (a.tipo === "prototipo") return apriPrototipo(a.voce);
    if (a.tipo === "contenuto") return apriContenuto(a.voce);
    filtro.mod = a.mod;
    applicaFiltri();
    $("t-contenuti").scrollIntoView({ behavior: "smooth" });
  });
  $("scarica").href = dati.download;
  $("scarica").textContent = "Add-on completo";
  $("mondo").href = dati.download.replace("coop-space.mcaddon", "coop-space-mondo-prova.mcworld");
  // La versione vera la sa solo la release (la crea la build, dopo il sito): la chiediamo a GitHub.
  github(`repos/${dati.repo}/releases/tags/ultima-versione`)
    .then((r) => {
      const v = versioneDa(r.name);
      if (v) {
        $("scarica").textContent = `Add-on completo ${v}`;
        $("mondo").textContent = `Mondo di prova ${v}`;
      }
      // Le release vecchie non hanno il mondo di prova: in quel caso il pulsante non si mostra.
      const file = new Set((r.assets || []).map((a) => a.name));
      if (!file.has("coop-space-mondo-prova.mcworld")) $("mondo").hidden = true;
      // I file delle singole mod ci sono solo nelle versioni nuove: il pulsante compare se il file esiste.
      const perMod = [...document.querySelectorAll("#contenuti [data-file]")];
      for (const a of perMod) a.hidden = !a.dataset.file || !file.has(a.dataset.file);
      $("avviso-file").hidden = !perMod.some((a) => !a.hidden);
      // In cima: un pulsante per ogni mod dell'ultima versione (anche quelle appena unite, come la Katana).
      const solo = pulsantiMod(`https://github.com/${dati.repo}/releases/download/ultima-versione`, [...file], "bottone secondario piccolo");
      if (solo) {
        $("solo-mod").innerHTML = '<span class="nota">Una mod sola:</span> ' + solo;
        $("solo-mod").hidden = false;
      }
    })
    .catch(() => {});
  $("piede").textContent = `Aggiornato dal commit ${dati.commit || "?"}${dati.dataCommit ? ", " + fa(dati.dataCommit) : ""}. Si aggiorna da solo a ogni modifica su main.`;
  if (dati.team?.length)
    $("team").innerHTML =
      "Il gruppo: " +
      dati.team
        .map((m) => `<strong>${esc(m.nome || m.github)}</strong>${m.assistente ? ` (${esc(m.assistente)})` : ""}${m.accoglienza === "fatta" ? "" : ' <span class="chi libero">accoglienza da fare</span>'}`)
        .join(" · ");
  mostraCompiti(dati.compiti);
  preparaVisore();
  await mostraGitHub(dati.repo);
  diretta(dati.repo);
}

// ---------- in diretta ----------
// Ogni 2 minuti, se la pagina è in vista, una sola lettura: gli ultimi lavori di GitHub Actions. Quando uno
// finisce (anteprima pubblicata, proposta aperta o cambiata, fusione) si rileggono proposte e prototipi.
// Così chi carica un passo lo vede il gruppo in 2-4 minuti, restando nelle 60 letture l'ora di GitHub.
const OGNI = 120000;
function diretta(repo) {
  const aperta = Date.now();
  let firma = null;
  let ultimo = 0;
  const ora = (t) => new Date(t).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  const scrivi = (testo) => document.querySelectorAll(".diretta").forEach((e) => (e.textContent = testo));
  async function controlla() {
    if (document.visibilityState !== "visible") return;
    if (limite.resta !== null && limite.resta < 15 && Date.now() < limite.reset)
      return scrivi(`Aggiornamento in diretta in pausa fino alle ${ora(limite.reset)}: GitHub concede 60 letture l'ora.`);
    ultimo = Date.now();
    try {
      const r = await github(`repos/${repo}/actions/runs?per_page=10`, { fresco: true });
      const finiti = (r.workflow_runs || []).filter((w) => w.status === "completed");
      const recente = finiti.reduce((a, w) => (!a || w.updated_at > a.updated_at ? w : a), null);
      const nuova = recente ? `${recente.id}:${recente.updated_at}` : "";
      if (firma !== null && nuova !== firma) {
        await mostraGitHub(repo, true);
        // Il sito stesso è stato ripubblicato (una proposta è entrata nella versione stabile): serve ricaricare.
        if (finiti.some((w) => w.name === "Sito del team" && w.head_branch === "main" && w.event !== "pull_request" && Date.parse(w.updated_at) > aperta))
          $("ricarica").hidden = false;
      }
      firma = nuova;
      scrivi(`In diretta: controllo ogni 2 minuti, ultimo alle ${ora(ultimo)}.`);
    } catch (e) {
      scrivi(`Aggiornamento in diretta non riuscito alle ${ora(ultimo)} (${e.message}): riprovo tra 2 minuti.`);
    }
  }
  controlla();
  setInterval(controlla, OGNI);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - ultimo > OGNI) controlla();
  });
}
avvio();
