// Terra Bruciata, regola 24: la minimappa. Regole pure (senza @minecraft/server), provate da sole.
// 15x15 caselle, ogni casella 6 blocchi; nord in alto, est a destra; il giocatore al centro.
export const MAPPA = { lato: 15, raggio: 7, blocchi: 6 };
// Prefissi che l'HUD riconosce nel testo del titolo (ui/hud_screen.json): uno per il PC, uno per il telefono.
export const PREFISSO = { pc: "TBMAP1", telefono: "TBMAP2" };

// Quadratini del font nostro (font/glyph_E7.png): un carattere per tipo di casella o segno.
export const SEGNI = { terreno: 0, strada: 1, acqua: 2, costruzione: 3, ignoto: 4, bunker: 5, pickup: 6, compagno: 7, obiettivo: 8, freccia: 16 };
export const carattere = (n) => String.fromCharCode(0xe700 + n);

// Da un blocco (il più alto della casella) al tipo di casella.
const STRADA = /(gravel|grass_path|coarse_dirt|dirt_path|packed_mud)$/;
const ACQUA = /(water|ice|kelp|seagrass)$/;
const COSTRUZIONE = /(concrete|brick|planks|cobblestone|stone_bricks|_slab|_stairs|fence|glass|_log|iron_block|chest|wool|terracotta|smooth_stone|door|coop:)/;
export function tipoCasella(typeId) {
  if (!typeId) return "ignoto";
  if (STRADA.test(typeId)) return "strada";
  if (ACQUA.test(typeId)) return "acqua";
  if (COSTRUZIONE.test(typeId)) return "costruzione";
  return "terreno";
}

// La casella (colonna, riga) di un punto rispetto al giocatore: null se fuori dalla mappa.
export const cellaDi = (v) => Math.floor(v / MAPPA.blocchi);
export function casella(giocatore, punto) {
  const c = cellaDi(punto.x) - cellaDi(giocatore.x) + MAPPA.raggio;
  const r = cellaDi(punto.z) - cellaDi(giocatore.z) + MAPPA.raggio;
  return c >= 0 && c < MAPPA.lato && r >= 0 && r < MAPPA.lato ? { c, r } : null;
}
// Se l'obiettivo è fuori, sta sul bordo, nella sua direzione.
export function sulBordo(giocatore, punto) {
  const dc = cellaDi(punto.x) - cellaDi(giocatore.x);
  const dr = cellaDi(punto.z) - cellaDi(giocatore.z);
  const m = Math.max(Math.abs(dc), Math.abs(dr));
  const k = m > MAPPA.raggio ? MAPPA.raggio / m : 1;
  return { c: Math.round(dc * k) + MAPPA.raggio, r: Math.round(dr * k) + MAPPA.raggio };
}
// La freccia del giocatore: 0 nord, 1 nord-est, 2 est ... 7 nord-ovest (rotazione y del gioco: 0 = sud, -90 = est).
export const freccia = (yaw) => (((Math.round((yaw + 180) / 45) % 8) + 8) % 8);
export const distanza = (a, b) => Math.round(Math.hypot(a.x - b.x, a.z - b.z));

// Il testo della minimappa: `tipo(cx, cz)` dà il tipo della casella del mondo; `segni` sono [{ pos, segno }],
// disegnati in ordine (l'ultimo vince); la freccia del giocatore è sempre al centro.
// Dà { mappa, sotto }: la mappa va nel titolo, la riga dell'obiettivo nel sottotitolo (l'HUD la mostra più grande).
export function testoMappa(giocatore, yaw, tipo, segni, obiettivo) {
  const g = [];
  const gx = cellaDi(giocatore.x), gz = cellaDi(giocatore.z);
  for (let r = 0; r < MAPPA.lato; r++) {
    const riga = [];
    for (let c = 0; c < MAPPA.lato; c++) riga.push(SEGNI[tipo(gx + c - MAPPA.raggio, gz + r - MAPPA.raggio)] ?? SEGNI.ignoto);
    g.push(riga);
  }
  for (const s of segni) {
    const q = casella(giocatore, s.pos);
    if (q) g[q.r][q.c] = SEGNI[s.segno];
  }
  let sotto = "";
  if (obiettivo?.x !== undefined) {
    const q = casella(giocatore, obiettivo) ?? sulBordo(giocatore, obiettivo);
    g[q.r][q.c] = SEGNI.obiettivo;
    sotto = `§fObiettivo: ${obiettivo.nome} §7(${distanza(giocatore, obiettivo)} m)`;
  } else if (obiettivo) sotto = `§fObiettivo: ${obiettivo.nome}`;
  g[MAPPA.raggio][MAPPA.raggio] = SEGNI.freccia + freccia(yaw);
  return { mappa: g.map((riga) => riga.map(carattere).join("")).join("\n"), sotto };
}

// La Locator Bar (barra dei segnalini sopra la barra degli oggetti, API stabile): la direzione dei luoghi anche lontani.
// Dà i segnalini da mostrare: chiave, posizione, colore (0-1) e forma (nomi di WaypointTexture).
export function segnalini(bunker, obiettivo) {
  const s = [];
  if (bunker) s.push({ chiave: "bunker", pos: bunker, colore: { red: 0.3, green: 0.85, blue: 0.4 }, forma: "minecraft:square" });
  if (obiettivo?.x !== undefined) s.push({ chiave: "obiettivo", pos: { x: obiettivo.x, y: obiettivo.y ?? 64, z: obiettivo.z }, colore: { red: 1, green: 0.25, blue: 0.2 }, forma: "minecraft:small_star" });
  return s;
}
