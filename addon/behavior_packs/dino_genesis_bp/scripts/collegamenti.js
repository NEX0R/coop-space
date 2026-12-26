// Dino Genesis - COLLEGAMENTI fra cavi e recinzioni: decide quali pezzi del modello si vedono in ogni blocco.
//
// CAVO: e' appoggiato a una faccia (stato minecraft:block_face). Nel piano d'appoggio ha 4 direzioni, ognuna puo' essere
//   0 niente | 1 braccio raso sulla superficie | 2 braccio all'altezza del centro del blocco (raccordo fra facce diverse)
//   Sono salvate a coppie: dino:b1 = prima + 3 * seconda, dino:b2 = terza + 3 * quarta.
//   dino:su = verso l'alto (lontano dall'appoggio): 0 niente | 1 palo al centro | 2..5 risalita lungo la parete di quel lato
// RECINTO: dino:c_* = sbarre/fili verso recinti e blocchi pieni; solo elettrico: dino:k_* = filo nero verso un cavo,
//   dino:alto = quel filo passa a mezza altezza (serve se accanto c'e' un cavo non appoggiato a terra).
import * as MC from '@minecraft/server';
import * as U from './util.js';
const { world, system } = MC;

export const CAVO = U.I('cavo');
export const RECINTO_T = U.I('recinto_titanio');
export const RECINTO_E = U.I('recinto_elettrico');
export const BLOCCO_T = U.I('blocco_titanio');
export const DIR = { n: [0, 0, -1], s: [0, 0, 1], e: [1, 0, 0], w: [-1, 0, 0], u: [0, 1, 0], d: [0, -1, 0] };
const OPP = { n: 's', s: 'n', e: 'w', w: 'e', u: 'd', d: 'u' };
const APPOGGIO = { up: 'd', down: 'u', north: 's', south: 'n', east: 'w', west: 'e' };
const ORIZZ = ['n', 's', 'e', 'w'], ORDINE = ['n', 's', 'e', 'w', 'u', 'd'];
/** le 4 direzioni lungo la superficie d'appoggio (stesso ordine di build/cavo.py) */
export const piano = (lato) => ORDINE.filter((k) => k !== lato && k !== OPP[lato]);

const CON_CAVO = new Set(['cavo', 'generatore', 'luce_lab', 'batteria', 'recinto_elettrico', 'estrattore', 'sequenziatore', 'sintetizzatore',
  'incubatrice', 'congelatore', 'terminale', 'sega_roccia'].map(U.I));
export const collegabile = (t) => CON_CAVO.has(t);
const recinto = (t) => t === RECINTO_T || t === RECINTO_E;

// blocchi che NON hanno una faccia piena: la recinzione non ci si attacca (come quelle di Minecraft)
const NON_PIENI = /(^minecraft:(air|light_block.*|grass|web|fire|soul_fire|scaffolding|bell|cake|hopper|cactus|bamboo|kelp|seagrass|brewing_stand|grindstone|lectern|anvil|stonecutter_block|enchanting_table|daylight_detector.*|reeds|chorus.*|frame|glow_frame|conduit|campfire|soul_campfire|turtle_egg|end_portal|end_gateway|portal|dragon_egg|waterlily|skull|snow_layer|barrier|structure_void)$)|water|lava|torch|_sign|rail|carpet|button|lever|pressure_plate|short_grass|tall_grass|fern|flower|tulip|dandelion|poppy|orchid|allium|bluet|daisy|rose|lilac|peony|petals|sapling|propagule|vine|lichen|roots|sprouts|_rod|banner|door|slab|stairs|chest|lantern|ladder|wire|tripwire|repeater|comparator|bush|pane|bars|fence|_wall$|_wall_|leaves|azalea|candle|chain|coral|pickle|mushroom$|fungus|wheat|carrots|potatoes|beetroot|stem|_head|pot|bed$|dripstone|bud|cluster|dripleaf|blossom|eggs|egg$|berr|crop|piston/;
const pieno = (t) => {
  if (!t) return false;
  if (t.startsWith('dino:')) return !collegabile(t) ? t !== U.I('mangiatoia') && !recinto(t) : [U.I('generatore'), U.I('batteria'), U.I('luce_lab')].includes(t);
  return !NON_PIENI.test(t);
};

const blocco = (dim, l, k) => U.prova(() => dim.getBlock({ x: l.x + DIR[k][0], y: l.y + DIR[k][1], z: l.z + DIR[k][2] }));
const appoggio = (b) => APPOGGIO[U.prova(() => b.permutation.getState('minecraft:block_face'), 'up') ?? 'up'] ?? 'd';

/** il recinto elettrico in quel punto ha accanto un cavo non appoggiato a terra? */
function recintoAlto(dim, l) {
  return ORIZZ.some((k) => { const v = blocco(dim, l, k); return v?.typeId === CAVO && appoggio(v) !== 'd'; });
}

function imposta(b, stati) {
  let perm = b.permutation, cambia = false;
  for (const [k, v] of Object.entries(stati)) if (U.prova(() => perm.getState(k)) !== v) { perm = perm.withState(k, v); cambia = true; }
  if (cambia) U.prova(() => b.setPermutation(perm));
  return cambia;
}

/** calcola e imposta i bracci di un cavo */
export function aggiornaCavo(b) {
  if (b?.typeId !== CAVO) return false;
  const dim = b.dimension, l = b.location, mio = appoggio(b), P = piano(mio), a = [0, 0, 0, 0];
  P.forEach((k, i) => {
    const v = blocco(dim, l, k), t = v?.typeId;
    if (!collegabile(t)) return;
    if (t === CAVO) { const suo = appoggio(v); a[i] = suo === mio || suo === k ? 1 : 2; }        // stessa superficie, o la sua risalita scende qui
    else if (t === RECINTO_E) a[i] = mio === 'd' && !recintoAlto(dim, v.location) ? 1 : 2;
    else a[i] = 1;
  });
  let su = 0;
  const n = OPP[mio], v = blocco(dim, l, n), t = v?.typeId;
  if (collegabile(t)) {
    su = 1;
    if (t === CAVO) { const i = P.indexOf(appoggio(v)); if (i >= 0) su = 2 + i; }                // cavo sulla parete: risale lungo quella parete
  }
  return imposta(b, { 'dino:b1': a[0] + 3 * a[1], 'dino:b2': a[2] + 3 * a[3], 'dino:su': su });
}

/** calcola e imposta i lati di un palo di recinzione */
export function aggiornaRecinto(b) {
  const t = b?.typeId;
  if (!recinto(t)) return false;
  const stati = {};
  for (const k of ORIZZ) {
    const v = blocco(b.dimension, b.location, k)?.typeId;
    stati[`dino:c_${k}`] = recinto(v) || pieno(v);
    if (t === RECINTO_E) stati[`dino:k_${k}`] = v === CAVO;
  }
  if (t === RECINTO_E) stati['dino:alto'] = recintoAlto(b.dimension, b.location);
  return imposta(b, stati);
}

export const aggiorna = (b) => aggiornaCavo(b) || aggiornaRecinto(b);

/** dopo ogni cambiamento in un punto: si ricalcolano il punto e i vicini (2 passi: un cavo cambia il recinto, che cambia un altro cavo) */
export function aggiornaIntorno(dim, l) {
  aggiorna(U.prova(() => dim.getBlock(l)));
  for (const k of ORDINE) {
    const v = blocco(dim, l, k); const t = v?.typeId;
    if (t === CAVO || recinto(t)) aggiorna(v);
    if (t === RECINTO_E) for (const j of ORIZZ) aggiornaCavo(blocco(dim, v.location, j));
  }
}

world.afterEvents.playerPlaceBlock.subscribe(({ block }) => { if (block) aggiornaIntorno(block.dimension, block.location); });
world.afterEvents.playerBreakBlock.subscribe(({ block }) => { if (block) aggiornaIntorno(block.dimension, block.location); });

// ---------------------------------------------------------------- ripasso continuo attorno ai giocatori
// Esplosioni, pistoni, comandi e mondi salvati con le versioni vecchie non passano dagli eventi qui sopra:
// un lavoro a piccoli pezzi ricontrolla ogni 3 secondi i cavi e i recinti vicini.
const TIPI = [CAVO, RECINTO_T, RECINTO_E];
let inCorso = false;
function* ripassa() {
  try {
    for (const p of U.giocatori()) {
      const dim = p.dimension, l = p.location, x = Math.floor(l.x), y = Math.floor(l.y), z = Math.floor(l.z);
      for (const [x0, z0] of [[-24, -24], [0, -24], [-24, 0], [0, 0]]) {
        const trovati = U.prova(() => [...dim.getBlocks(new MC.BlockVolume({ x: x + x0, y: y - 8, z: z + z0 }, { x: x + x0 + 23, y: y + 12, z: z + z0 + 23 }),
          { includeTypes: TIPI }, true).getBlockLocationIterator()], []);
        yield;
        for (const q of trovati) { U.prova(() => aggiorna(dim.getBlock(q))); yield; }
      }
    }
  } finally { inCorso = false; }
}
system.runInterval(() => { if (!inCorso) { inCorso = true; system.runJob(ripassa()); } }, 60);
