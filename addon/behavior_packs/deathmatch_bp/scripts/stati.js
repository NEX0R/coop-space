// Logica pura del Deathmatch (nessuna API di Minecraft): si prova anche fuori dal gioco con scripts/prove-deathmatch.mjs.

export const STATO = Object.freeze({
  LOBBY: "LOBBY",
  MATCHMAKING: "MATCHMAKING",
  PREPARATION: "PREPARATION",
  ACTIVE_MATCH: "ACTIVE_MATCH",
  MATCH_END: "MATCH_END",
});

// Due modalità, come negli sparatutto: a squadre (Blu contro Rossi) o tutti contro tutti.
export const MODALITA = Object.freeze({
  squadre: { nome: "Deathmatch a squadre", breve: "Squadre" },
  tutti: { nome: "Tutti contro tutti", breve: "Tutti contro tutti" },
});
export const SQUADRE = Object.freeze({
  blu: { nome: "Blu", colore: "§9" },
  rossi: { nome: "Rossi", colore: "§c" },
});

// La partita parte quando almeno due giocatori sono in coda e tutti quelli nella hub sono in coda
// (oppure quando qualcuno preme "Avvia ora": allora basta avere almeno due giocatori in coda).
export function puoAvviare(codaIds, hubIds, matchAttiva = false, subito = false) {
  if (matchAttiva) return false;
  const coda = new Set(codaIds);
  if (coda.size < 2 || coda.size !== codaIds.length) return false;
  if (subito) return true;
  const hub = new Set(hubIds);
  return hub.size === coda.size && [...coda].every((id) => hub.has(id));
}

// Squadre equilibrate: a turno Blu, Rossi, Blu… (a squadre); a tutti contro tutti ognuno è la squadra di sé stesso.
// presente: false segna chi è uscito dal mondo a partita in corso (il punteggio resta, vedi dopoUscita).
export function assegnaSquadre(giocatori, modalita = "squadre") {
  return giocatori.map((g, i) => ({ ...g, presente: true, team: modalita === "tutti" ? `solo_${g.id}` : i % 2 === 0 ? "blu" : "rossi" }));
}

export function sonoAlleati(teamA, teamB) {
  return teamA !== undefined && teamA === teamB;
}

// Punteggi: a squadre la somma delle eliminazioni di ogni squadra; a tutti contro tutti quelle di ognuno.
export function punteggi(giocatori, modalita = "squadre") {
  const p = new Map();
  if (modalita === "squadre") for (const id of Object.keys(SQUADRE)) p.set(id, 0);
  for (const g of giocatori) p.set(g.team, (p.get(g.team) ?? 0) + (g.kills ?? 0));
  return p;
}

// Chi vince adesso: la squadra (o il giocatore) con più eliminazioni, "pareggio" se in testa sono più d'uno.
export function inTesta(giocatori, modalita = "squadre") {
  const p = [...punteggi(giocatori, modalita).entries()].sort((a, b) => b[1] - a[1]);
  if (!p.length || (p.length > 1 && p[0][1] === p[1][1])) return "pareggio";
  return p[0][0];
}

// Qualcuno ha raggiunto l'obiettivo? Dà la squadra vincente, oppure undefined.
export function obiettivoRaggiunto(giocatori, modalita, obiettivo) {
  for (const [team, punti] of punteggi(giocatori, modalita)) if (punti >= obiettivo) return team;
  return undefined;
}

// Obiettivo congelato: appena una squadra raggiunge l'obiettivo il vincitore è deciso e non cambia più,
// anche se un'altra eliminazione arriva prima che la partita si chiuda davvero.
export function vincitoreCongelato(giocatori, modalita, obiettivo, giaDeciso) {
  return giaDeciso ?? obiettivoRaggiunto(giocatori, modalita, obiettivo);
}

// La partita può continuare? A squadre servono tutte e due le squadre, a tutti contro tutti almeno due giocatori.
// Conta solo chi è presente nel mondo: chi è uscito resta in elenco con il suo punteggio, ma non tiene in piedi la partita.
export function squadreInGioco(giocatori, modalita = "squadre") {
  const team = new Set(giocatori.filter((g) => g.presente !== false).map((g) => g.team));
  return modalita === "squadre" ? team.has("blu") && team.has("rossi") : team.size >= 2;
}

// Chi resta vince per abbandono: a squadre la squadra con giocatori presenti se l'altra è vuota,
// a tutti contro tutti l'ultimo giocatore presente. undefined se la partita può continuare (o non resta nessuno).
export function vincitorePerAbbandono(giocatori, modalita = "squadre") {
  const presenti = giocatori.filter((g) => g.presente !== false);
  if (modalita === "squadre") {
    const team = new Set(presenti.map((g) => g.team));
    if (team.size === 1) return [...team][0];
    return undefined;
  }
  return presenti.length === 1 ? presenti[0].team : undefined;
}

// Un giocatore esce dal mondo a partita in corso: resta in elenco con presente: false e il punteggio conservato.
// Dà il nuovo elenco, se la partita può continuare e l'eventuale vincitore per abbandono (deciso esplicitamente,
// mai ricalcolato dal punteggio: chi stava vincendo ed esce non regala la vittoria a chi resta ultimo in classifica).
export function dopoUscita(giocatori, id, modalita = "squadre") {
  const nuovi = giocatori.map((g) => (g.id === id ? { ...g, presente: false } : g));
  return { giocatori: nuovi, continua: squadreInGioco(nuovi, modalita), vincitore: vincitorePerAbbandono(nuovi, modalita) };
}

// Lo stesso giocatore rientra durante la partita: torna presente nella sua squadra, punteggio conservato.
export function dopoRientro(giocatori, id) {
  return giocatori.map((g) => (g.id === id ? { ...g, presente: true } : g));
}

// ---------- Bot della "Prova con un bot" (bot.js) ----------
// Tick: 20 = 1 secondo. danno di ogni colpo (20 = vita piena, prima dell'armatura); sparsa = gradi di errore della mira;
// portata = da dove comincia a sparare (intanto si avvicina); vicino = da dove smette di avanzare e si sposta di lato;
// pausa tra una raffica e l'altra [minimo, massimo]; caricatore = raffiche prima di ricaricare; reazione = attesa quando ti vede.
export const BOT = Object.freeze({ nome: "Bot", danno: 6, raffica: 3, ogni: 3, pausa: [24, 44], reazione: 12, sparsa: 3, portata: 30, vicino: 14, caricatore: 8, ricarica: 50, preparazione: 3 });
/** "combatti" (si sposta di lato) se vede il nemico da vicino, altrimenti "insegui" (avanza). Se lo vede a tiro spara in tutti e due i modi. */
export const modoBot = (vede, distanza) => (vede && distanza <= BOT.vicino ? "combatti" : "insegui");

// Punto di rinascita: tra i punti possibili quello più lontano dal nemico più vicino (come negli sparatutto).
// punti: [{x,y,z}], nemici: [{x,y,z}]. Senza nemici, il primo punto.
export function sceltaRinascita(punti, nemici) {
  if (!punti.length) return undefined;
  if (!nemici.length) return punti[0];
  let migliore = punti[0], distanzaMigliore = -1;
  for (const p of punti) {
    const vicino = Math.min(...nemici.map((n) => (p.x - n.x) ** 2 + (p.y - n.y) ** 2 + (p.z - n.z) ** 2));
    if (vicino > distanzaMigliore) {
      distanzaMigliore = vicino;
      migliore = p;
    }
  }
  return migliore;
}

// Tempo in minuti e secondi per la barra in basso.
export const tempo = (secondi) => `${Math.floor(secondi / 60)}:${String(secondi % 60).padStart(2, "0")}`;

// Caricatore: quanti colpi restano dopo uno sparo e se serve ricaricare.
export function dopoSparo(colpi, capienza) {
  const restano = Math.max(0, Math.min(colpi, capienza) - 1);
  return { colpi: restano, ricarica: restano === 0 };
}

// Nella hub ci si può colpire solo corpo a corpo (machete o pugni), tra giocatori che sono nella hub e non costruiscono.
// Chi ha il menu aperto è immortale. attaccante e vittima: { inHub, costruisce, nelMenu }; causa: quella di Minecraft.
export function colpoNellaHub(causa, attaccante, vittima) {
  if (!vittima?.inHub || vittima.costruisce || vittima.nelMenu) return false;
  return causa === "entityAttack" && !!attaccante?.inHub && !attaccante.costruisce;
}

// ---------- Armi realistiche (di Jowa, realistiche.js) ----------
// Numeri presi dalla sua mod Dino Genesis. attesa = categoria del cooldown dell'oggetto (la leggono le animazioni);
// ogni = tick tra un colpo e l'altro; inserito = tick in cui il caricatore pieno entra; suoni = [tick, suono, volume, tono].
export const REALISTICHE = Object.freeze({
  precisione: {
    nome: "Fucile di precisione", attesa: "dm_fucile", otturatore: true, colpi: 1, danno: 20, portata: 96, ogni: 40, fov: 20, sparsa: [7, 0], scossa: 0.4, raffica: false,
    sparo: [["firework.blast", 1.5, 0.6], ["random.explode", 0.35, 1.9]],
    suoni: [[9, "random.click", 0.5, 0.9], [13, "random.door_open", 0.3, 2], [24, "random.door_close", 0.4, 1.9], [30, "random.click", 0.6, 0.7]],
  },
  semiauto: {
    nome: "Pistola semiautomatica", attesa: "dm_pistola", colpi: 12, danno: 8, portata: 48, ogni: 4, fov: 50, sparsa: [3.5, 0.5], scossa: 0.2, raffica: false, ricarica: 48, inserito: 26,
    sparo: [["firework.blast", 1.2, 1.3], ["random.explode", 0.2, 2]],
    suoni: [[4, "random.door_open", 0.4, 2], [9, "random.click", 0.7, 1.2], [15, "random.anvil_land", 0.08, 2], [26, "random.click", 0.8, 0.8], [36, "random.door_close", 0.6, 2]],
  },
  assalto: {
    nome: "Fucile d'assalto", attesa: "dm_m16", colpi: 50, danno: 6, portata: 80, ogni: 2, fov: 45, sparsa: [5, 1], scossa: 0.1, raffica: true, ricarica: 60, inserito: 29,
    sparo: [["firework.blast", 1, 1], ["random.explode", 0.2, 2]],
    suoni: [[9, "random.click", 0.7, 1.1], [17, "random.anvil_land", 0.1, 1.7], [29, "random.click", 0.9, 0.7], [40, "random.door_open", 0.5, 1.8], [45, "random.door_close", 0.7, 1.8]],
  },
});
// Da PC e controller il Fucile d'assalto spara una raffica a ogni clic; i clic durante la raffica e nella pausa dopo non contano
// (altrimenti cliccando di continuo sparava come una mitragliatrice). Dà il tick da cui può partire la raffica dopo.
export const COLPI_A_CLIC = 3;
export const PAUSA_RAFFICA = 10; // tick tra l'ultimo colpo e la raffica dopo: mezzo secondo
export const prossimaRaffica = (ora, ogni) => ora + (COLPI_A_CLIC - 1) * ogni + PAUSA_RAFFICA;
// Dispersione dei colpi: sparsa = [gradi senza mirare, gradi mirando]. Il colpo parte in un cono attorno alla direzione dello
// sguardo, largo "gradi" (r1 e r2 sono due numeri a caso tra 0 e 1). Restituisce la direzione nuova, lunga 1.
export function dispersione(d, gradi, r1, r2) {
  if (!(gradi > 0)) return d;
  const a = (gradi * Math.PI) / 180 * Math.sqrt(r1), phi = 2 * Math.PI * r2;
  const su = Math.abs(d.y) < 0.99 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  let u = { x: d.y * su.z - d.z * su.y, y: d.z * su.x - d.x * su.z, z: d.x * su.y - d.y * su.x };
  const lu = Math.hypot(u.x, u.y, u.z);
  u = { x: u.x / lu, y: u.y / lu, z: u.z / lu };
  const v = { x: d.y * u.z - d.z * u.y, y: d.z * u.x - d.x * u.z, z: d.x * u.y - d.y * u.x };
  const c = Math.cos(a), s = Math.sin(a), cp = Math.cos(phi), sp = Math.sin(phi);
  const n = { x: d.x * c + (u.x * cp + v.x * sp) * s, y: d.y * c + (u.y * cp + v.y * sp) * s, z: d.z * c + (u.z * cp + v.z * sp) * s };
  const l = Math.hypot(n.x, n.y, n.z);
  return { x: n.x / l, y: n.y / l, z: n.z / l };
}
// Mira col tasto destro su PC e controller (realistiche.js). u = { ultimo, volte } dell'ultima pressione (o undefined).
// Segnali più vicini di RIPETE tick = tasto tenuto premuto ("ripeti"; dopo 2 ripetizioni si sa che il destro ripete).
// Altrimenti è un clic nuovo: accende la mira, o la spegne se si stava già mirando.
export const RIPETE = 8;
export function segnaleDestro(u, ora, mirata) {
  if (u && ora - u.ultimo <= RIPETE) {
    const volte = u.volte + 1;
    return { azione: "ripeti", u: { ultimo: ora, volte }, ripete: volte >= 2 };
  }
  if (mirata) return { azione: "spegni", u: undefined, ripete: false };
  return { azione: "accendi", u: { ultimo: ora, volte: 0 }, ripete: false };
}
/** vero se il destro, che ripete il segnale mentre è premuto, è stato lasciato */
export const destroLasciato = (u, ripete, ora) => Boolean(u && ripete && ora - u.ultimo > RIPETE);
// ---------- Granate (granate.js): Flashbang e Bomba a mano ----------
// casella: dove stanno nel kit (0 = prima). Tasto 7 / 8 della tastiera, o Q ed E se assegnati lì in Impostazioni.
export const GRANATE = Object.freeze({
  flashbang: { nome: "Flashbang", oggetto: "coop:dm_flashbang", entita: "coop:dm_flashbang_lanciata", casella: 6, miccia: 30, raggio: 10, secondi: 3 },
  bomba: { nome: "Bomba a mano", oggetto: "coop:dm_bomba", entita: "coop:dm_bomba_lanciata", casella: 7, miccia: 50, raggio: 5, danno: 16 },
});
// Lancio: spinta in avanti e in alto (con lo sguardo) più una piccola alzata fissa. L'aria frena molto, quindi la distanza cresce
// come la spinta in avanti: 2,95 invece di 0,9 = il triplo della distanza (misurata sul server, prova "granate_lancio"), con lo
// stesso arco e lo stesso tempo in volo.
export const LANCIO = Object.freeze({ avanti: 2.95, alto: 0.9, alzata: 0.25 });
export const spintaLancio = (d, avanti = LANCIO.avanti) => ({ x: d.x * avanti, y: d.y * LANCIO.alto + LANCIO.alzata, z: d.z * avanti });
export const granataDi = (id) => Object.keys(GRANATE).find((k) => GRANATE[k].oggetto === id);
/** danno della bomba a distanza d (16 = 80 HP al centro, 0 al bordo del raggio) */
export function dannoBomba(d) {
  const g = GRANATE.bomba;
  return d >= g.raggio ? 0 : Math.round(g.danno * (1 - d / g.raggio) * 10) / 10;
}
/** secondi di schermo bianco: 0 se non la vede (muro in mezzo) o è lontana; meno se è dietro le spalle (guarda = coseno) */
export function durataFlash(d, guarda, vede) {
  const g = GRANATE.flashbang;
  if (!vede || d >= g.raggio) return 0;
  const vicino = 1 - (d / g.raggio) * 0.5;
  return Math.round(g.secondi * vicino * (guarda > 0.3 ? 1 : 0.35) * 10) / 10;
}
/** cambio di casella che lancia subito la granata: un salto (tasto numerico), non la rotella che passa di casella in casella */
export const lancioRapido = (prima, ora) => prima !== undefined && prima !== ora && Math.abs(prima - ora) !== 1 && !((prima === 0 && ora === 8) || (prima === 8 && ora === 0));
// Durata dell'attesa = codice per le animazioni di Jowa: SPARO (colpo), ULTIMO (colpo che svuota), VUOTA (carrello indietro), oltre 1 s ricarica.
export const ATTESA = Object.freeze({ SPARO: 3, VUOTA: 11, ULTIMO: 16 });
export const attesaDopoColpo = (restano) => (restano > 0 ? ATTESA.SPARO : ATTESA.ULTIMO);

export const STILI_ARMI = Object.freeze({ classiche: "Classiche", realistiche: "Realistiche (di Jowa)" });
export const PRIMARIE_REALISTICHE = Object.freeze({ assalto: "Fucile d'assalto", precisione: "Fucile di precisione" });
export const SECONDARIE_REALISTICHE = Object.freeze({ semiauto: "Pistola semiautomatica" });
// L'arma corpo a corpo (kit e hub): con le realistiche il Coltello da combattimento di Jowa, altrimenti il Machete.
export const armaBianca = (stile) => (stile === "realistiche" ? "coltello" : "machete");
// Le due armi da fuoco del kit (id senza "coop:dm_"), dallo stile scelto nelle Impostazioni e dall'Equipaggiamento del giocatore.
// Con le realistiche si usano solo armi di Jowa, per non mischiare gli stili.
export function armiDelKit(stile, equip, primarie, secondarie) {
  if (stile === "realistiche") {
    const p = equip?.primariaR in PRIMARIE_REALISTICHE ? equip.primariaR : "assalto";
    return [p, "semiauto"];
  }
  return [equip?.primaria in primarie ? equip.primaria : Object.keys(primarie)[0], equip?.secondaria in secondarie ? equip.secondaria : Object.keys(secondarie)[0]];
}

// ---------- Vita a barra 0-100 (hud.js e ui/hud_screen.json) ----------
export const STILI_VITA = Object.freeze({ cuori: "Cuori", barra: "Barra 0-100 HP" });
// Vita che si ricarica da sola (Impostazioni), indipendente dalle bende: si possono avere tutte e due, una sola o nessuna.
// "lenta" = quella di Minecraft (com'era all'inizio); "veloce" = come in COD, dopo qualche secondo senza ferite.
// Come si mira con le armi realistiche da PC e controller (Impostazioni). Il destro arriva agli script come un solo segnale
// (non si sa quando viene lasciato): accende e spegne. Accovacciati invece si legge premuto e lasciato: mira finché è tenuto.
// "shift": il destro non serve a mirare, quindi spara; il sinistro colpisce col calcio dell'arma (minecraft:damage).
export const MODI_MIRA = Object.freeze({
  shift: "Shift tenuto premuto (destro spara, sinistro colpisce)",
  entrambe: "Clic destro (accendi/spegni) o Shift; sinistro spara",
  destro: "Clic destro (accendi/spegni); sinistro spara",
});
/** vero se il giocatore sta mirando: destroAcceso = mira accesa col destro, accovacciato = tiene premuto Accovacciati */
export const miraAttiva = (modo, destroAcceso, accovacciato) => Boolean((modo !== "shift" && destroAcceso) || (modo !== "destro" && accovacciato));
// Il Menù della barra dice alle animazioni come si mira (si cambia con copie uguali da vedere, l'arma in mano no):
// "_calcio" = acceso per un attimo: parte il colpo col calcio (animazione dm_calcio); "_mira" = sta mirando.
export const MENU_VARIANTI = Object.freeze(["coop:dm_menu", "coop:dm_menu_mira", "coop:dm_menu_calcio", "coop:dm_menu_calcio_mira"]);
// Colpo col calcio dell'arma: parte solo se il braccio si è mosso per un attacco (non per "Lascia oggetto", cioè Q) e se
// l'arma non è stata appena lasciata. sorgente = EntitySwingSource; tick dell'ultimo colpo e dell'ultima arma lasciata.
export const CALCIO = Object.freeze({ segnale: 4, ogni: 9, dopoLascia: 6 });
export const calcioParte = (sorgente, ora, ultimoCalcio = -99, ultimaLasciata = -99) =>
  (sorgente === "Attack" || sorgente === "Mine") && ora - ultimoCalcio >= CALCIO.ogni && ora - ultimaLasciata > CALCIO.dopoLascia;
export const menuDi = (calcio, mira) => `coop:dm_menu${calcio ? "_calcio" : ""}${mira ? "_mira" : ""}`;
export const RICARICA_VITA = Object.freeze({ no: "No", lenta: "Lenta (di Minecraft)", veloce: "Veloce (come in COD)" });
export const VELOCE = Object.freeze({ attesa: 80, ogni: 4, punti: 1 }); // dopo 4 s senza ferite +1 (5 HP) ogni 0,2 s: piena in 4 s
/** vita dopo questo tick con la ricarica veloce (vita e massimo come in Minecraft, 20 = 100 HP) */
export function vitaDopo(modo, vita, massimo, tickDallaFerita, tick) {
  if (modo !== "veloce" || !(vita > 0) || vita >= massimo || tickDallaFerita < VELOCE.attesa || tick % VELOCE.ogni) return vita;
  return Math.min(massimo, vita + VELOCE.punti);
}
// Bende (disegno delle Bende di Terra Bruciata, la mod di Lepsy): nel kit, tenute premute 1 secondo, +6 di vita = 30 HP.
export const BENDE = Object.freeze({ quante: 3, cura: 6 });
export const curaBende = (vita, massimo) => (vita > 0 && vita < massimo ? Math.min(massimo, vita + BENDE.cura) : vita);
/** punti vita da 0 a 100 dalla vita di Minecraft (20 = due cuori per punto); mai 0 se si è ancora vivi */
export function puntiVita(vita, massimo = 20) {
  if (!(vita > 0)) return 0;
  return Math.min(100, Math.max(1, Math.round((vita / massimo) * 100)));
}
/** codice invisibile che fa vedere la barra giusta: §h§v§<centinaia>§<decine>§<unità> */
export const codiceVita = (hp) => `§h§v§${Math.floor(hp / 100)}§${Math.floor(hp / 10) % 10}§${hp % 10}`;
