// Le mappe del Deathmatch: la città in rovina e quelle costruite da voi in Creativa con la Bacchetta della mappa.
// Solo dati e calcoli, nessuna API di Minecraft: si prova anche fuori dal gioco con scripts/prove-deathmatch.mjs.
//
// Una mappa è:
//   { id, nome, area: { min: {x,y,z}, max: {x,y,z} }, rinascita: { blu: [p], rossi: [p], tutti: [p] }, attesa: p | null }
// dove p = { x, y, z } è la casella dove stanno i piedi del giocatore. L'area è la scatola tra i due angoli toccati:
// sui suoi 4 lati e sul soffitto vanno i muri invisibili (blocchi barriera), il pavimento è quello costruito.

export const MAX_LATO = 128; // caselle, in larghezza e in profondità (le zone caricate del gioco hanno un limite)
export const MAX_ALTEZZA = 64;
export const MIN_LATO = 8;
export const MAX_MAPPE = 10;
export const MIN_RINASCITE = Object.freeze({ blu: 2, rossi: 2 });
export const BLOCCHI_PER_RIEMPIMENTO = 32768; // il gioco riempie al massimo tante caselle per volta
export const ID_CITTA = "citta";

const intero = (n) => Math.floor(Number(n));
const punto = (p) => ({ x: intero(p.x), y: intero(p.y), z: intero(p.z) });
const valido = (p) => p && [p.x, p.y, p.z].every((n) => Number.isFinite(Number(n)));

// La scatola tra due angoli toccati, in qualsiasi ordine.
export function areaDaAngoli(a, b) {
  return {
    min: { x: Math.min(intero(a.x), intero(b.x)), y: Math.min(intero(a.y), intero(b.y)), z: Math.min(intero(a.z), intero(b.z)) },
    max: { x: Math.max(intero(a.x), intero(b.x)), y: Math.max(intero(a.y), intero(b.y)), z: Math.max(intero(a.z), intero(b.z)) },
  };
}

export const misure = (area) => ({ x: area.max.x - area.min.x + 1, y: area.max.y - area.min.y + 1, z: area.max.z - area.min.z + 1 });

// Che cosa non va nell'area (testo per la chat), oppure undefined se va bene.
export function problemaArea(area) {
  if (!area) return "manca l'area di gioco: scegli \"Area di gioco da X a Y\" e tocca due angoli opposti";
  const m = misure(area);
  if (m.x > MAX_LATO || m.z > MAX_LATO) return `l'area è ${m.x}×${m.z}: al massimo ${MAX_LATO}×${MAX_LATO}`;
  if (m.y > MAX_ALTEZZA) return `l'area è alta ${m.y}: al massimo ${MAX_ALTEZZA}`;
  if (m.x < MIN_LATO || m.z < MIN_LATO) return `l'area è ${m.x}×${m.z}: almeno ${MIN_LATO}×${MIN_LATO}`;
  if (m.y < 4) return "l'area è troppo bassa: almeno 4 caselle tra il pavimento e il soffitto";
  return undefined;
}

// Dentro l'area, lontano dai muri: tra i 4 lati, e con la testa sotto il soffitto.
export const dentro = (area, p) =>
  p.x > area.min.x && p.x < area.max.x && p.z > area.min.z && p.z < area.max.z && p.y >= area.min.y && p.y + 1 < area.max.y;

// Dove vanno i muri invisibili: i 4 lati e il soffitto, come scatole { da: [x,y,z], a: [x,y,z] }.
export function facceMuri(area) {
  const { min: n, max: x } = area;
  return [
    { da: [n.x, n.y, n.z], a: [n.x, x.y, x.z] }, // ovest
    { da: [x.x, n.y, n.z], a: [x.x, x.y, x.z] }, // est
    { da: [n.x + 1, n.y, n.z], a: [x.x - 1, x.y, n.z] }, // nord
    { da: [n.x + 1, n.y, x.z], a: [x.x - 1, x.y, x.z] }, // sud
    { da: [n.x + 1, x.y, n.z + 1], a: [x.x - 1, x.y, x.z - 1] }, // soffitto
  ];
}

// Una scatola troppo grande si divide in pezzi da riempire uno alla volta.
export function spezza(scatola, massimo = BLOCCHI_PER_RIEMPIMENTO) {
  const [x1, y1, z1] = scatola.da, [x2, y2, z2] = scatola.a;
  const dx = x2 - x1 + 1, dy = y2 - y1 + 1, dz = z2 - z1 + 1;
  if (dx * dy * dz <= massimo) return [scatola];
  // Taglia a metà il lato più lungo.
  if (dx >= dy && dx >= dz) {
    const m = x1 + Math.floor(dx / 2) - 1;
    return [...spezza({ ...scatola, da: [x1, y1, z1], a: [m, y2, z2] }, massimo), ...spezza({ ...scatola, da: [m + 1, y1, z1], a: [x2, y2, z2] }, massimo)];
  }
  if (dz >= dy) {
    const m = z1 + Math.floor(dz / 2) - 1;
    return [...spezza({ ...scatola, da: [x1, y1, z1], a: [x2, y2, m] }, massimo), ...spezza({ ...scatola, da: [x1, y1, m + 1], a: [x2, y2, z2] }, massimo)];
  }
  const m = y1 + Math.floor(dy / 2) - 1;
  return [...spezza({ ...scatola, da: [x1, y1, z1], a: [x2, m, z2] }, massimo), ...spezza({ ...scatola, da: [x1, m + 1, z1], a: [x2, y2, z2] }, massimo)];
}

// Il punto toccato con la bacchetta: se ce n'è già uno lì vicino (stessa colonna, un passo sopra o sotto) si toglie,
// altrimenti si aggiunge. Dà { lista, aggiunto }.
export function cambiaPunto(lista, p) {
  const q = punto(p);
  const vicino = lista.findIndex((v) => Math.abs(v.x - q.x) <= 1 && Math.abs(v.z - q.z) <= 1 && Math.abs(v.y - q.y) <= 1);
  if (vicino >= 0) return { lista: lista.filter((_, i) => i !== vicino), aggiunto: false };
  return { lista: [...lista, q], aggiunto: true };
}

// Dove si può rinascere in una partita.
// A squadre: i punti della squadra. Tutti contro tutti: i punti "tutti"; se sono meno di 4, tutti i punti insieme.
export function puntiRinascita(mappa, modalita, team) {
  const r = mappa.rinascita;
  if (modalita === "squadre") return r[team] ?? [];
  return r.tutti.length >= 4 ? r.tutti : [...r.tutti, ...r.blu, ...r.rossi];
}

// Caselle dove si passa attraverso (piedi e testa del giocatore possono starci).
export function passabile(tipo) {
  const t = String(tipo ?? "").replace("minecraft:", "");
  return /^(air|light_block.*|structure_void|short_grass|tall_grass|fern|large_fern|deadbush|vine|.*_carpet|snow_layer|.*torch|.*_sign|.*_flower|dandelion|poppy|.*tulip|.*_sapling|.*button|lever|tripwire.*|.*rail|.*pressure_plate|redstone_wire)$/.test(t);
}
const pericoloso = (tipo) => /(lava|magma|fire|campfire|cactus|sweet_berry|powder_snow|water)$/.test(String(tipo ?? ""));

// Controllo prima di salvare. tipoBlocco(x, y, z) dà il nome del blocco (o undefined se la zona non è caricata).
// Dà { errori: [{ testo, punto? }], avvisi: [testo] }: la mappa si salva solo senza errori.
export function controllaMappa(mappa, tipoBlocco) {
  const errori = [], avvisi = [];
  if (!String(mappa.nome ?? "").trim()) errori.push({ testo: "manca il nome della mappa" });
  const pa = problemaArea(mappa.area);
  if (pa) errori.push({ testo: pa });
  const nomi = { blu: "Blu", rossi: "Rossi", tutti: "Tutti contro tutti" };
  for (const [team, minimo] of Object.entries(MIN_RINASCITE)) {
    const n = mappa.rinascita[team].length;
    if (n < minimo) errori.push({ testo: `servono almeno ${minimo} punti di rinascita ${nomi[team]} (ora ${n})` });
  }
  if (mappa.rinascita.tutti.length < 4) avvisi.push("pochi punti Tutti contro tutti: in quella modalità si useranno anche quelli Blu e Rossi");
  const punti = [
    ...["blu", "rossi", "tutti"].flatMap((team) => mappa.rinascita[team].map((p) => ({ p, nome: `rinascita ${nomi[team]}` }))),
    ...(mappa.attesa ? [{ p: mappa.attesa, nome: "punto di attesa" }] : []),
  ];
  for (const { p, nome } of punti) {
    const dove = `${nome} a ${p.x} ${p.y} ${p.z}`;
    if (!pa && !dentro(mappa.area, p)) {
      errori.push({ testo: `${dove}: è fuori dall'area di gioco (o attaccato ai muri)`, punto: p });
      continue;
    }
    const piedi = tipoBlocco(p.x, p.y, p.z), testa = tipoBlocco(p.x, p.y + 1, p.z), sotto = tipoBlocco(p.x, p.y - 1, p.z);
    if (piedi === undefined || testa === undefined || sotto === undefined) {
      errori.push({ testo: `${dove}: la zona non è caricata, avvicinati e riprova`, punto: p });
      continue;
    }
    if (!passabile(piedi) || !passabile(testa)) errori.push({ testo: `${dove}: è dentro un blocco, servono 2 caselle libere`, punto: p });
    else if (passabile(sotto)) errori.push({ testo: `${dove}: sotto non c'è il pavimento`, punto: p });
    else if (pericoloso(sotto) || pericoloso(piedi)) errori.push({ testo: `${dove}: è su un blocco che fa male`, punto: p });
  }
  return { errori, avvisi };
}

// Una mappa letta dal mondo: si tengono solo i campi giusti (un dato rovinato non deve bloccare il gioco).
export function normalizzaMappa(grezza) {
  if (!grezza || typeof grezza !== "object") return undefined;
  const lista = (l) => (Array.isArray(l) ? l.filter(valido).map(punto) : []);
  const area = grezza.area && valido(grezza.area.min) && valido(grezza.area.max) ? areaDaAngoli(grezza.area.min, grezza.area.max) : null;
  return {
    id: String(grezza.id ?? ""),
    nome: String(grezza.nome ?? "").slice(0, 30),
    area,
    rinascita: { blu: lista(grezza.rinascita?.blu), rossi: lista(grezza.rinascita?.rossi), tutti: lista(grezza.rinascita?.tutti) },
    attesa: valido(grezza.attesa) ? punto(grezza.attesa) : null,
    muri: grezza.muri === true,
  };
}

export const mappaVuota = () => ({ id: "", nome: "", area: null, rinascita: { blu: [], rossi: [], tutti: [] }, attesa: null, muri: false });

// Un identificativo nuovo, corto, che non c'è già.
export function nuovoId(esistenti) {
  for (let i = 1; ; i++) if (!esistenti.includes(`m${i}`)) return `m${i}`;
}

// Gli spigoli dell'area (per le particelle che la mostrano): punti ogni `passo` caselle, al massimo `massimo`.
export function puntiSpigoli(area, passo = 2, massimo = 240) {
  const { min: n, max: x } = area, punti = [];
  const lati = [
    [n.x, n.y, n.z, 1, 0, 0, x.x - n.x], [n.x, n.y, x.z + 1, 1, 0, 0, x.x - n.x], [n.x, x.y + 1, n.z, 1, 0, 0, x.x - n.x], [n.x, x.y + 1, x.z + 1, 1, 0, 0, x.x - n.x],
    [n.x, n.y, n.z, 0, 0, 1, x.z - n.z], [x.x + 1, n.y, n.z, 0, 0, 1, x.z - n.z], [n.x, x.y + 1, n.z, 0, 0, 1, x.z - n.z], [x.x + 1, x.y + 1, n.z, 0, 0, 1, x.z - n.z],
    [n.x, n.y, n.z, 0, 1, 0, x.y - n.y], [x.x + 1, n.y, n.z, 0, 1, 0, x.y - n.y], [n.x, n.y, x.z + 1, 0, 1, 0, x.y - n.y], [x.x + 1, n.y, x.z + 1, 0, 1, 0, x.y - n.y],
  ];
  const totale = lati.reduce((s, l) => s + l[6] + 1, 0);
  const p = Math.max(passo, Math.ceil(totale / massimo));
  for (const [sx, sy, sz, dx, dy, dz, lung] of lati) for (let t = 0; t <= lung + 1; t += p) punti.push({ x: sx + dx * t, y: sy + dy * t, z: sz + dz * t });
  return punti;
}
