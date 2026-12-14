// Terra Bruciata: prove delle regole pure. `/scriptevent coop:autotest` le fa girare (npm run prova-server
// le preme da sole). SICUREZZA: come le prove di Coop Space, partono solo se nel mondo non c'è nessun giocatore,
// e queste non toccano blocchi. Ogni prova scrive "COOP-TEST tb_<nome> OK|FALLITO".
import { ItemStack, system, world } from "@minecraft/server";

const prove = [];
// Vero da quando sul server di prova partono le prove (11/12): il bunker automatico non nasce per il giocatore
// simulato delle prove "da giocatore", se no la sua zona caricata ruba il posto alle zone delle prove.
let partite = false;
export const proveInCorso = () => partite;
export function prova(nome, funzione) {
  prove.push({ nome: `tb_${nome}`, funzione });
}
export function uguale(trovato, atteso, cosa) {
  if (JSON.stringify(trovato) !== JSON.stringify(atteso)) throw new Error(`${cosa}: atteso ${JSON.stringify(atteso)}, trovato ${JSON.stringify(trovato)}`);
}

// Se c'è anche Coop Space (anteprima del gruppo, prima che Terra Bruciata sia una mod separata) la riga
// "COOP-TEST FINE" la scrive lui: qui no, se no prova-server smetterebbe di leggere troppo presto.
export function conCoopSpace() {
  try {
    new ItemStack("coop:blocco_ottone");
    return true;
  } catch {
    return false;
  }
}

// Zona tenuta caricata per una prova, con un tetto di tempo: se il gioco non la carica tutta entro `tick`
// (scoperto il 10/12: una zona con pezzi a z negativa non diventava mai "pronta" e bloccava tutte le prove dopo),
// la prova fallisce con un messaggio chiaro invece di restare ferma.
export async function zonaDiProva(id, from, to, tick = 200) {
  const dim = world.getDimension("overworld");
  let pronta = false;
  world.tickingAreaManager.createTickingArea(id, { dimension: dim, from, to }).then(() => (pronta = true), () => {});
  for (let t = 0; t < tick && !pronta; t += 5) await new Promise((r) => system.runTimeout(r, 5));
  if (!pronta) {
    try {
      world.tickingAreaManager.removeTickingArea(id);
    } catch {
      // già tolta
    }
    throw new Error(`la zona di prova ${id} non si è caricata entro ${tick} tick`);
  }
  return dim;
}

system.afterEvents.scriptEventReceive.subscribe(async (evento) => {
  if (evento.id !== "coop:autotest") return;
  if (world.getAllPlayers().length > 0) {
    if (!conCoopSpace()) evento.sourceEntity?.sendMessage?.("§eLe prove di Terra Bruciata partono solo sul server di prova (npm run prova-server).");
    return;
  }
  partite = true;
  for (const { nome, funzione } of prove) {
    if (evento.message && evento.message !== nome) continue;
    try {
      const dettaglio = await funzione();
      console.warn(`COOP-TEST ${nome} OK${dettaglio ? ` (${dettaglio})` : ""}`);
    } catch (errore) {
      console.error(`COOP-TEST ${nome} FALLITO: ${errore?.message ?? errore}`);
    }
  }
  if (!conCoopSpace()) console.warn(`COOP-TEST FINE (${prove.length} prove)`);
});
