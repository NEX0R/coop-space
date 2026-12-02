// Adesivi delle mod: icone vere (bacchette, anelli, katana, icone dei pack) attaccate ai margini della pagina.
// Sul PC stanno nei margini ai lati; quando i margini sono stretti (telefono) vanno nella striscia "Ultime novità".
// Si scelgono da soli: prima i prototipi e i progetti personali (le cose più nuove), poi i contenuti
// modificati più di recente, alternando le mod. Lo stesso giorno l'ordine resta uguale, il giorno dopo cambia.
// scegliAdesivi() non tocca la pagina: la prova automatica (scripts/prova-sito.mjs) la usa anche fuori dal browser.

// Numeri casuali ripetibili: stesso seme, stessa sequenza.
export function casuale(seme) {
  let a = seme >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const semeDelGiorno = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

// Voce di un adesivo: { chiave, tipo: "pack" | "contenuto" | "prototipo", nome, texture, mod, data, voce }
export function scegliAdesivi({ mods = [], contenuti = [], prototipi = [], seme = 1, massimo = 40 } = {}) {
  const rnd = casuale(seme);
  const mescola = (lista) => lista.map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  const adatto = (c) => c && c.texture && (c.tipo === "oggetto" || c.tipo === "blocco") && !c.dentro;
  const visti = new Set();
  const nuovo = (chiave) => !visti.has(chiave) && visti.add(chiave);

  // 1. prototipi e progetti personali: dal più aggiornato
  const proto = prototipi
    .filter(adatto)
    .sort((a, b) => String(b.aggiornato || "").localeCompare(String(a.aggiornato || "")))
    .filter((c) => nuovo(c.id))
    .map((c) => ({ chiave: c.id, tipo: "prototipo", nome: c.nome || c.nomeEn || c.id, texture: c.texture, mod: "", data: c.aggiornato || "", voce: c }));

  // 2. per ogni mod: l'icona del pack, poi i contenuti dal più recente (a parità di data, a sorte)
  const perMod = mods.map((m) => {
    const suoi = contenuti.filter((c) => c.mod === m.id && adatto(c));
    const perData = new Map();
    for (const c of suoi) {
      const k = String(c.modificato || "");
      if (!perData.has(k)) perData.set(k, []);
      perData.get(k).push(c);
    }
    const ordinati = [...perData.keys()].sort().reverse().flatMap((k) => mescola(perData.get(k)));
    const lista = ordinati
      .filter((c) => nuovo(c.id))
      .map((c) => ({ chiave: c.id, tipo: "contenuto", nome: c.nome || c.nomeEn || c.id, texture: c.texture, mod: m.id, data: c.modificato || "", voce: c }));
    if (m.rp && nuovo(`pack:${m.id}`)) lista.unshift({ chiave: `pack:${m.id}`, tipo: "pack", nome: m.nome, texture: `rp/${m.rp}/pack_icon.png`, mod: m.id, data: "", voce: m });
    return lista;
  });

  // 3. le mod si alternano, così ce n'è per tutti
  const alternati = [];
  for (let i = 0; perMod.some((l) => i < l.length); i++) for (const l of perMod) if (i < l.length) alternati.push(l[i]);
  return [...proto, ...alternati].slice(0, massimo);
}

// ---------- nella pagina ----------
const MAIN_LARGO = 960; // come main { max-width } in stile.css
const MARGINE_MINIMO = 110; // sotto questa larghezza dei margini si usa la striscia
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const giorno = (iso) => (iso ? new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" }) : "");

let stato = { dati: null, prototipi: [], apri: () => {}, scelti: [] };

function etichetta(a) {
  if (a.tipo === "pack") return `Mod ${a.nome}`;
  if (a.tipo === "prototipo") return `${a.nome} · prototipo, da provare`;
  return `${a.nome}${a.data ? ` · modificato il ${giorno(a.data)}` : ""}`;
}

function adesivo(a, i, rnd, extra = "") {
  const giro = ((rnd() * 2 - 1) * 12).toFixed(1);
  const ritardo = (rnd() * -6).toFixed(2);
  return `<button type="button" class="adesivo${a.tipo === "pack" ? " pack" : ""}" data-adesivo="${i}" title="${esc(etichetta(a))}"
    style="--giro:${giro}deg;--ritardo:${ritardo}s;${extra}"><img src="${esc(a.texture)}" alt="${esc(a.nome)}" loading="lazy" decoding="async">${
    a.tipo === "prototipo" ? '<span class="nuovo">nuovo!</span>' : ""
  }</button>`;
}

function disegna() {
  const { dati } = stato;
  if (!dati) return;
  const seme = semeDelGiorno();
  stato.scelti = scegliAdesivi({ mods: dati.mods, contenuti: dati.contenuti, prototipi: stato.prototipi, seme });
  const scelti = stato.scelti;
  const larghezza = document.documentElement.clientWidth;
  const margine = (larghezza - MAIN_LARGO) / 2;
  const strato = document.getElementById("adesivi");
  const striscia = document.getElementById("striscia");
  const rnd = casuale(seme + 1);

  // Striscia (telefono e finestre strette): i primi 16, in fila.
  striscia.querySelector(".fila").innerHTML = scelti.slice(0, 16).map((a, i) => adesivo(a, i, rnd)).join("");
  striscia.hidden = margine >= MARGINE_MINIMO || !scelti.length;

  if (margine < MARGINE_MINIMO) {
    strato.innerHTML = "";
    document.body.classList.remove("con-margini");
    return;
  }
  document.body.classList.add("con-margini");
  // Margini: dall'altezza della testata fino in fondo alla pagina, un adesivo ogni 200-300 px, lati alterni.
  const main = document.querySelector("main");
  const inizio = main.offsetTop + 8;
  const fine = main.offsetTop + main.offsetHeight - 80;
  const lato = Math.min(104, Math.max(56, Math.round(margine * 0.42)));
  const html = [];
  let y = [inizio, inizio + 130];
  for (let i = 0; i < scelti.length; i++) {
    const s = i % 2; // 0 sinistra, 1 destra
    if (y[s] > fine) {
      if (y[1 - s] > fine) break;
      continue;
    }
    const spazio = margine - lato - 24;
    const x = 12 + Math.round(rnd() * Math.max(0, spazio - 12));
    const left = s === 0 ? x : larghezza - margine + 12 + (spazio - x);
    html.push(adesivo(scelti[i], i, rnd, `left:${left}px;top:${Math.round(y[s])}px;--lato:${lato}px;`));
    y[s] += 200 + rnd() * 110;
  }
  strato.innerHTML = html.join("");
}

let attesa = 0;
const ridisegna = () => {
  cancelAnimationFrame(attesa);
  attesa = requestAnimationFrame(disegna);
};

export function preparaAdesivi(dati, apri) {
  stato.dati = dati;
  stato.apri = apri;
  const clic = (e) => {
    const b = e.target.closest("[data-adesivo]");
    const a = b && stato.scelti[Number(b.dataset.adesivo)];
    if (a) stato.apri(a);
  };
  document.getElementById("adesivi").onclick = clic;
  document.getElementById("striscia").onclick = clic;
  disegna();
  // La pagina si allunga quando arrivano proposte e prototipi: gli adesivi seguono.
  new ResizeObserver(ridisegna).observe(document.querySelector("main"));
  addEventListener("resize", ridisegna);
}

// Contenuti dei prototipi e dei progetti personali (arrivano dopo, da GitHub).
export function aggiungiPrototipi(lista) {
  stato.prototipi = lista;
  ridisegna();
}
