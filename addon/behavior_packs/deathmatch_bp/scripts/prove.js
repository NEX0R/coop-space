// Prove del Deathmatch dentro il gioco (le preme npm run prova-server con /scriptevent coop:autotest).
// Partono solo se nel mondo non c'è nessun giocatore: in un mondo vero non toccano niente.
import { system, world, ItemStack, ItemTypes } from "@minecraft/server";
import { CARATTERI } from "./carattere.js";
import { aggiornaCartello, costruisciCitta, cittaPronta, conZona, mappaCitta, muri, preparaTabellone, statoCitta } from "./arena.js";
import { progettoCitta } from "./citta.js";
import { areaDaAngoli, controllaMappa, facceMuri, mappaVuota } from "./mappe.js";
import { colpo } from "./armi.js";
import { armaRealistica, copiePulsanti, puntoForo, togliCopie } from "./realistiche.js";
import { scoppiaBomba } from "./granate.js";
import { scegliModo, segna, stato } from "./editor.js";
import { GRANATE, LANCIO, spintaLancio, granataDi, dannoBomba, durataFlash, lancioRapido, segnaleDestro, destroLasciato, RIPETE, MODI_MIRA, miraAttiva, MENU_VARIANTI, menuDi, calcioParte, dispersione, vitaDopo, curaBende, VELOCE, BENDE, RICARICA_VITA, armiDelKit, armaBianca, attesaDopoColpo, puntiVita, codiceVita, ATTESA, REALISTICHE, colpoNellaHub, dopoRientro, dopoUscita, punteggi, squadreInGioco, vincitoreCongelato } from "./stati.js";

const prove = [];
const prova = (nome, funzione) => prove.push({ nome: `deathmatch_${nome}`, funzione });
const uguale = (avuto, atteso, cosa) => {
  if (JSON.stringify(avuto) !== JSON.stringify(atteso)) throw new Error(`${cosa}: atteso ${JSON.stringify(atteso)}, avuto ${JSON.stringify(avuto)}`);
};
const tipo = (dim, p) => dim.getBlock(p)?.typeId?.replace("minecraft:", "");

// La città si costruisce davvero e tutti i blocchi di controllo ci sono (nel server di prova il terreno non è piatto:
// allora la costruiamo noi, in alto, lontano dal punto di partenza).
prova("citta", async () => {
  // Se la sta già costruendo l'avvio del mondo, si aspetta (al massimo 2 minuti).
  for (let i = 0; i < 120 && !cittaPronta(); i++) {
    try {
      await costruisciCitta(statoCitta()?.origine ?? { x: 1000, y: 150, z: 1000 });
    } catch (e) {
      if (!/già/.test(String(e?.message))) throw e;
      await new Promise((ok) => system.runTimeout(ok, 20));
    }
  }
  const m = mappaCitta();
  if (!m) throw new Error("la città non risulta pronta");
  const { controlli } = progettoCitta();
  const o = statoCitta().origine;
  const tutta = { min: { x: o.x - 1, y: o.y - 4, z: o.z - 1 }, max: { x: o.x + 64, y: o.y + 31, z: o.z + 81 } }; // con la hub
  return conZona("coop_dm_prova_citta", tutta, async (dim) => {
    for (const c of controlli) uguale(tipo(dim, { x: o.x + c.pos[0], y: o.y + c.pos[1], z: o.z + c.pos[2] }), c.blocco, `blocco di controllo a ${c.pos}`);
    const male = [...m.rinascita.blu, ...m.rinascita.rossi, ...m.rinascita.tutti].filter((p) => tipo(dim, p) !== "air" || tipo(dim, { ...p, y: p.y + 1 }) !== "air");
    uguale(male.length, 0, "punti di rinascita occupati");
    // Il tabellone 3D della hub: tre pannelli, 9 righe ferme ciascuno, nessun doppione, testo aggiornabile.
    uguale(preparaTabellone(), 3, "pannelli del tabellone pronti");
    preparaTabellone();
    uguale(dim.getEntities({ type: "coop:dm_tabellone" }).length, 3, "pannelli (senza doppioni)");
    uguale(dim.getEntities({ type: "coop:dm_riga" }).length, 27, "righe (senza doppioni)");
    for (const type of ["coop:dm_tabellone", "coop:dm_riga"]) uguale(dim.getEntities({ type }).every((e) => Boolean(e.getEffect("invisibility"))), true, `${type} senza ombra`);
    aggiornaCartello(0, "§l§ePROVA\n§cCittà 10");
    await new Promise((ok) => system.runTimeout(ok, 2)); // le proprietà cambiate si leggono dal tick dopo
    const riga = (k) => dim.getEntities({ type: "coop:dm_riga", tags: [`dm_riga_0_${k}`] })[0];
    const lettere = (e, n) => Array.from({ length: n }, (_, i) => CARATTERI[e.getProperty(`coop:c${i}`)]).join("");
    uguale(lettere(riga(0), 10), "     PROVA", "titolo centrato");
    uguale(riga(0).getProperty("coop:colore"), 1, "titolo giallo");
    uguale(lettere(riga(1), 9), "CITTA' 10", "riga in stampatello con l'accento");
    uguale(riga(1).getProperty("coop:colore"), 3, "riga rossa");
    uguale(tipo(dim, { x: o.x + 27, y: o.y + 1, z: o.z + 67 }), "air", "vecchio cartello tolto");
    return `${controlli.length} controlli, ${m.rinascita.tutti.length} punti tutti contro tutti, tabellone con 3 schermi e 27 righe`;
  });
});

// Mappa fatta da noi: Controlla, poi muri invisibili solo nell'aria, poi Togli muri.
prova("mappa_vostra", async () => {
  const da = { x: 700, y: 120, z: 700 }, a = { x: 715, y: 127, z: 715 };
  const area = areaDaAngoli(da, a);
  return conZona("coop_dm_prova_mappa", { min: { x: 699, y: 118, z: 699 }, max: { x: 716, y: 128, z: 716 } }, async (dim) => {
    dim.runCommand("fill 699 118 699 716 128 716 air");
    dim.runCommand("fill 700 119 700 715 119 715 stone");
    dim.runCommand("setblock 700 121 705 stone_bricks"); // una costruzione sul lato ovest: il muro non la deve toccare
    const m = { ...mappaVuota(), nome: "Prova", area, rinascita: { blu: [{ x: 703, y: 120, z: 703 }, { x: 703, y: 120, z: 706 }], rossi: [{ x: 712, y: 120, z: 712 }, { x: 712, y: 120, z: 709 }], tutti: [] } };
    const t = (x, y, z) => dim.getBlock({ x, y, z })?.typeId;
    uguale(controllaMappa(m, t).errori.map((e) => e.testo), [], "errori di Controlla su una mappa giusta");
    m.rinascita.rossi.push({ x: 712, y: 125, z: 712 }); // in aria
    uguale(controllaMappa(m, t).errori.length, 1, "Controlla trova il punto in aria");
    await muri(area);
    uguale(tipo(dim, { x: 700, y: 121, z: 705 }), "stone_bricks", "costruzione sul lato");
    let barriere = 0, caselle = 0;
    for (const f of facceMuri(area))
      for (let x = f.da[0]; x <= f.a[0]; x++) for (let y = f.da[1]; y <= f.a[1]; y++) for (let z = f.da[2]; z <= f.a[2]; z++) {
        caselle++;
        if (tipo(dim, { x, y, z }) === "barrier") barriere++;
      }
    uguale(barriere, caselle - 1, "barriera su tutte le caselle d'aria dei lati e del soffitto");
    uguale(tipo(dim, { x: 707, y: 122, z: 707 }), "air", "dentro l'area resta aria");
    await muri(area, true);
    let rimaste = 0;
    for (const f of facceMuri(area))
      for (let x = f.da[0]; x <= f.a[0]; x++) for (let y = f.da[1]; y <= f.a[1]; y++) for (let z = f.da[2]; z <= f.a[2]; z++) if (tipo(dim, { x, y, z }) === "barrier") rimaste++;
    uguale(rimaste, 0, "barriere rimaste dopo Togli muri");
    uguale(tipo(dim, { x: 700, y: 121, z: 705 }), "stone_bricks", "costruzione sul lato dopo Togli muri");
    dim.runCommand("fill 699 118 699 716 128 716 air");
    return `${barriere} barriere messe e tolte`;
  });
});

// Le armi (copie di Terra Bruciata): la pistola prende il primo bersaglio, il Fucile Aurora ne attraversa tre.
prova("armi", async () => {
  return conZona("coop_dm_prova_armi", { min: { x: 760, y: 96, z: 0 }, max: { x: 775, y: 104, z: 15 } }, async (dim) => {
    dim.runCommand("fill 760 98 0 775 103 15 air");
    dim.runCommand("fill 760 98 0 775 98 15 stone");
    const bersagli = [4, 6, 8].map((dz) => dim.spawnEntity("minecraft:armor_stand", { x: 767.5, y: 99, z: 2.5 + dz }));
    try {
      await new Promise((ok) => system.runTimeout(ok, 2));
      const testa = { x: 767.5, y: 100.2, z: 2.5 }, avanti = { x: 0, y: 0, z: 1 };
      let k = 0;
      const caso = () => ((k = (k * 7 + 3) % 10) + 0.5) / 10;
      const pistola = colpo(dim, testa, avanti, "pistola_revisionata", undefined, caso);
      const aurora = colpo(dim, testa, avanti, "fucile_aurora", undefined, caso);
      uguale([pistola.length, pistola[0]?.entita.id === bersagli[0].id, pistola[0]?.danno], [1, true, 6], "la pistola prende il primo bersaglio");
      uguale(aurora.length, 3, "il Fucile Aurora attraversa tre bersagli");
      return `pistola 1, Aurora ${aurora.length}`;
    } finally {
      for (const b of bersagli) if (b.isValid) b.remove();
      dim.runCommand("fill 760 98 0 775 103 15 air");
    }
  });
});

// Nella hub: colpi corpo a corpo sì, ma non a chi ha il menu aperto, non da o verso chi costruisce, niente altri danni.
prova("hub_combattimento", async () => {
  const hub = { inHub: true, costruisce: false, nelMenu: false };
  uguale(colpoNellaHub("entityAttack", hub, hub), true, "machete tra due giocatori della hub");
  uguale(colpoNellaHub("entityAttack", hub, { ...hub, nelMenu: true }), false, "chi ha il menu aperto è immortale");
  uguale(colpoNellaHub("entityAttack", { ...hub, costruisce: true }, hub), false, "chi costruisce non colpisce");
  uguale(colpoNellaHub("entityAttack", hub, { ...hub, costruisce: true }), false, "chi costruisce non viene colpito");
  uguale(colpoNellaHub("entityAttack", { ...hub, inHub: false }, hub), false, "chi è in partita non colpisce la hub");
  uguale(colpoNellaHub("fall", undefined, hub), false, "niente danni da caduta nella hub");
  uguale(colpoNellaHub("entityAttack", false, hub), false, "un mob non fa male nella hub");
  return "7 casi";
});

// Armi realistiche di Jowa: kit dello stile giusto (mai mischiato) e codici dell'attesa che leggono le animazioni; vita a barra.
prova("armi_realistiche", async () => {
  const P = { carabina: "Carabina", fucile_caccia: "Fucile da caccia" }, S = { pistola_revisionata: "Pistola", revolver: "Revolver" };
  uguale(armiDelKit("classiche", { primaria: "fucile_caccia", secondaria: "revolver", primariaR: "precisione" }, P, S), ["fucile_caccia", "revolver"], "kit classico");
  uguale(armiDelKit("realistiche", { primaria: "fucile_caccia", secondaria: "revolver", primariaR: "precisione" }, P, S), ["precisione", "semiauto"], "kit realistico");
  uguale(armiDelKit("realistiche", {}, P, S), ["assalto", "semiauto"], "kit realistico senza scelta");
  uguale(armiDelKit("classiche", { primaria: "rotta" }, P, S), ["carabina", "pistola_revisionata"], "scelta rovinata");
  uguale([armaBianca("realistiche"), armaBianca("classiche")], ["coltello", "machete"], "arma corpo a corpo dello stile");
  uguale([attesaDopoColpo(5), attesaDopoColpo(0)], [ATTESA.SPARO, ATTESA.ULTIMO], "codici dell'attesa");
  // Le categorie dell'attesa devono essere le stesse degli oggetti di Jowa (items/realistiche): le leggono le animazioni.
  uguale(Object.values(REALISTICHE).map((a) => a.attesa), ["dm_fucile", "dm_pistola", "dm_m16"], "categorie dell'attesa");
  // Vita a barra: 20 di Minecraft = 100 HP; ancora vivo = mai 0; il codice ha sempre tre cifre (lo legge ui/hud_screen.json).
  uguale([puntiVita(20), puntiVita(13.4), puntiVita(0.1), puntiVita(0), puntiVita(25)], [100, 67, 1, 0, 100], "punti vita");
  uguale([codiceVita(100), codiceVita(67), codiceVita(5)], ["§h§v§1§0§0", "§h§v§0§6§7", "§h§v§0§0§5"], "codici della vita");
  // Ricarica da PC e controller: l'arma si lascia cadere (tasto "Lascia oggetto"), quindi nel kit non è bloccata, ma resta alla morte.
  const arma = armaRealistica("semiauto");
  uguale([arma.typeId, arma.lockMode, arma.keepOnDeath], ["coop:dm_semiauto", "none", true], "arma del kit ricaricabile col tasto Lascia oggetto");
  // Dispersione: mirando col fucile di precisione dritto; senza mirare mai oltre i gradi dell'arma, e non sempre dritto.
  const gradi = (x, y) => (Math.acos(Math.min(1, x.x * y.x + x.y * y.y + x.z * y.z)) * 180) / Math.PI;
  const avanti = { x: 0, y: 0, z: 1 }, su = { x: 0, y: 1, z: 0 };
  uguale(dispersione(avanti, REALISTICHE.precisione.sparsa[1], 0.7, 0.3), avanti, "precisione mirando: dritto");
  let massimo = 0;
  for (let i = 0; i <= 10; i++) for (const d of [avanti, su]) massimo = Math.max(massimo, gradi(d, dispersione(d, REALISTICHE.assalto.sparsa[0], i / 10, i / 7)));
  uguale([massimo > 4.9, massimo < 5.01], [true, true], `assalto senza mirare: entro ${REALISTICHE.assalto.sparsa[0]} gradi (massimo ${massimo.toFixed(2)})`);
  // Vita che si ricarica da sola: solo "veloce" la fa lo script, dopo l'attesa senza ferite, mai oltre il massimo, mai da morti.
  const t = VELOCE.ogni * 100;
  uguale(Object.keys(RICARICA_VITA), ["no", "lenta", "veloce"], "modi della ricarica");
  uguale([vitaDopo("no", 10, 20, 999, t), vitaDopo("lenta", 10, 20, 999, t)], [10, 10], "no e lenta: lo script non cura");
  uguale([vitaDopo("veloce", 10, 20, VELOCE.attesa - 1, t), vitaDopo("veloce", 10, 20, VELOCE.attesa, t), vitaDopo("veloce", 10, 20, 999, t + 1)], [10, 11, 10], "veloce: aspetta, poi cura a intervalli");
  uguale([vitaDopo("veloce", 20, 20, 999, t), vitaDopo("veloce", 19.5, 20, 999, t), vitaDopo("veloce", 0, 20, 999, t)], [20, 20, 0], "veloce: mai oltre il massimo, mai da morti");
  let v = 1, tick = 0;
  while (v < 20 && tick < 2000) v = vitaDopo("veloce", v, 20, VELOCE.attesa + tick, tick++);
  uguale(tick <= 4 * 20, true, `veloce: da quasi morto a piena in ${tick} tick (al massimo 4 secondi)`);
  uguale([curaBende(10, 20), curaBende(18, 20), curaBende(20, 20), curaBende(0, 20), BENDE.cura * 5], [16, 20, 20, 0, 30], "bende: +30 HP, mai oltre il massimo");
  // Mira col destro: tenuto premuto (il segnale si ripete) mira finché è premuto; clic singoli accendono e spengono.
  let r = segnaleDestro(undefined, 100, false);
  uguale(r.azione, "accendi", "destro: primo segnale accende la mira");
  r = segnaleDestro(r.u, 104, true);
  r = segnaleDestro(r.u, 108, true);
  uguale([r.azione, r.ripete], ["ripeti", true], "destro tenuto: il segnale si ripete, la mira resta");
  uguale([destroLasciato(r.u, true, 108 + RIPETE), destroLasciato(r.u, true, 109 + RIPETE)], [false, true], "destro lasciato: la mira si spegne");
  uguale(destroLasciato(segnaleDestro(undefined, 100, false).u, false, 500), false, "se il destro non ripete, la mira resta fino al clic dopo");
  uguale(segnaleDestro({ ultimo: 100, volte: 0 }, 200, true).azione, "spegni", "clic mentre si mira: spegne");
  // Modi della mira (Impostazioni): [destro acceso, Shift premuto] in ogni modo
  const casi = [[true, false], [false, true], [false, false], [true, true]];
  uguale(Object.keys(MODI_MIRA), ["shift", "entrambe", "destro"], "modi della mira (il primo è quello di base)");
  uguale(casi.map(([d, s]) => miraAttiva("entrambe", d, s)), [true, true, false, true], "mira entrambe: destro o Shift");
  uguale(casi.map(([d, s]) => miraAttiva("destro", d, s)), [true, false, false, true], "mira col destro: Shift non conta");
  uguale(casi.map(([d, s]) => miraAttiva("shift", d, s)), [false, true, false, true], "mira con Shift: il destro non conta");
  uguale([menuDi(false, false), menuDi(false, true), menuDi(true, false), menuDi(true, true)], MENU_VARIANTI, "Menù per le animazioni (mira, calcio)");
  uguale([calcioParte("Attack", 100), calcioParte("Mine", 100), calcioParte("DropItem", 100), calcioParte("Interact", 100)], [true, true, false, false], "il calcio parte solo attaccando, non lasciando l'arma (Q)");
  uguale([calcioParte("Attack", 100, 95), calcioParte("Attack", 100, 80), calcioParte("Attack", 100, undefined, 97)], [false, true, false], "calcio: uno alla volta, mai subito dopo Q");
  for (const id of MENU_VARIANTI) uguale(Boolean(ItemTypes.get(id)), true, `esiste ${id}`);
  return "4 kit, ricarica col tasto Lascia oggetto, dispersione dei colpi, mira col destro e con Shift, ricarica della vita e bende, codici delle animazioni e della vita";
});

// Pulsanti del telefono: nelle caselle libere c'è la copia dell'arma in mano (così toccandoli la mira non si chiude), mai sopra gli oggetti del kit.
prova("pulsanti_telefono", async () => {
  return conZona("coop_dm_prova_pulsanti", { min: { x: 940, y: 138, z: 940 }, max: { x: 944, y: 144, z: 944 } }, async (dim) => {
    dim.getBlock({ x: 942, y: 140, z: 942 }).setType("minecraft:chest"); // un inventario qualsiasi al posto di quello del giocatore
    const inv = dim.getBlock({ x: 942, y: 140, z: 942 }).getComponent("minecraft:inventory").container;
    const kit = ["coop:dm_assalto_mira", "coop:dm_semiauto", "coop:dm_coltello", "coop:dm_bende", undefined, undefined, "coop:dm_flashbang", "coop:dm_bomba", "coop:dm_menu"];
    kit.forEach((id, i) => inv.setItem(i, id && new ItemStack(id, 1)));
    const ora = () => Array.from({ length: 9 }, (_, i) => inv.getItem(i)?.typeId);
    uguale(copiePulsanti(inv, 0, "coop:dm_assalto_mira").slice(0, 2), [5, 4], "Mira e Spara usano le caselle libere");
    uguale(ora(), kit.map((id, i) => (i === 4 || i === 5 ? "coop:dm_assalto_mira_tasto" : id)), "copie mirate, kit intatto");
    uguale(copiePulsanti(inv, 0, "coop:dm_assalto").slice(0, 2), [5, 4], "le caselle non cambiano");
    uguale([ora()[4], ora()[5]], ["coop:dm_assalto_tasto", "coop:dm_assalto_tasto"], "mira spenta: copie normali");
    togliCopie(inv);
    uguale(ora(), kit, "arma messa via: copie tolte, kit intatto");
    for (const k of Object.keys(REALISTICHE)) for (const m of ["", "_mira"]) uguale(Boolean(ItemTypes.get(`coop:dm_${k}${m}_tasto`)), true, `esiste la copia di ${k}${m}`);
    dim.getBlock({ x: 942, y: 140, z: 942 }).setType("minecraft:air");
    return "copie dell'arma nelle caselle libere, kit intatto";
  });
});

// Fori dei proiettili: un raggio verso ognuna delle 6 facce di un blocco; il foro deve stare fuori dal blocco, a 4 cm dalla faccia giusta.
prova("fori_sei_facce", async () => {
  const c = { x: 905, y: 140, z: 905 };
  return conZona("coop_dm_prova_fori", { min: { x: 900, y: 135, z: 900 }, max: { x: 910, y: 145, z: 910 } }, async (dim) => {
    dim.getBlock(c).setType("minecraft:stone");
    const da = { Up: [0, 3, 0], Down: [0, -3, 0], North: [0, 0, -3], South: [0, 0, 3], West: [-3, 0, 0], East: [3, 0, 0] };
    const visti = [];
    for (const [faccia, [dx, dy, dz]] of Object.entries(da)) {
      const o = { x: c.x + 0.5 + dx, y: c.y + 0.5 + dy, z: c.z + 0.5 + dz }, dir = { x: -Math.sign(dx) * 1, y: -Math.sign(dy), z: -Math.sign(dz) };
      const storto = { x: dir.x + 0.13, y: dir.y + 0.07, z: dir.z - 0.11 }; // non al centro della faccia
      const bh = dim.getBlockFromRay(o, storto, { maxDistance: 10 });
      uguale(bh?.face, faccia, `faccia colpita da ${faccia}`);
      const f = bh.faceLocation, p = puntoForo(bh);
      visti.push(`${faccia} ${f.x.toFixed(2)},${f.y.toFixed(2)},${f.z.toFixed(2)}`);
      uguale(tipo(dim, { x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) }), "air", `foro ${faccia} fuori dal blocco (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
      const dist = [Math.abs(p.x - c.x - (dx > 0 ? 1 : 0)), Math.abs(p.y - c.y - (dy > 0 ? 1 : 0)), Math.abs(p.z - c.z - (dz > 0 ? 1 : 0))][dx ? 0 : dy ? 1 : 2];
      uguale(Math.abs(dist - 0.04) < 0.005, true, `foro ${faccia} a 4 cm dalla faccia (${dist.toFixed(3)})`);
    }
    return `6 facce, punti dati da Minecraft: ${visti.join(" · ")}`;
  });
});

// Granate: numeri (danno, schermo bianco, tasto della casella) e una bomba vera tra due bersagli, uno vicino e uno lontano.
prova("granate", async () => {
  uguale([dannoBomba(0), dannoBomba(GRANATE.bomba.raggio / 2), dannoBomba(GRANATE.bomba.raggio), dannoBomba(9)], [16, 8, 0, 0], "danno della bomba: 80 HP al centro, poi cala");
  uguale([durataFlash(2, 1, true) > 2, durataFlash(2, -1, true) < durataFlash(2, 1, true), durataFlash(2, 1, false), durataFlash(GRANATE.flashbang.raggio, 1, true)], [true, true, 0, 0], "flashbang: più forte se la guardi, niente dietro un muro o lontano");
  uguale([lancioRapido(0, 6), lancioRapido(5, 6), lancioRapido(7, 6), lancioRapido(undefined, 6), lancioRapido(8, 0)], [true, false, false, false, false], "lancio col tasto sì, con la rotella no");
  uguale([granataDi("coop:dm_bomba"), granataDi("coop:dm_flashbang"), granataDi("coop:dm_semiauto")], ["bomba", "flashbang", undefined], "oggetti delle granate");
  return conZona("coop_dm_prova_granate", { min: { x: 820, y: 96, z: 0 }, max: { x: 840, y: 104, z: 20 } }, async (dim) => {
    dim.runCommand("fill 820 98 0 840 103 20 air");
    dim.runCommand("fill 820 98 0 840 98 20 stone");
    const vicino = dim.spawnEntity("minecraft:pig", { x: 830.5, y: 99, z: 11.5 }), lontano = dim.spawnEntity("minecraft:pig", { x: 830.5, y: 99, z: 18.5 });
    const lanciata = dim.spawnEntity("coop:dm_bomba_lanciata", { x: 830.5, y: 99, z: 10.5 });
    try {
      await new Promise((ok) => system.runTimeout(ok, 2));
      uguale(lanciata.isValid, true, "la bomba lanciata esiste (entità del pack)");
      // vola: una spinta in avanti (come il lancio di granate.js) la sposta di qualche blocco
      const volo = dim.spawnEntity("coop:dm_flashbang_lanciata", { x: 825.5, y: 100, z: 2.5 });
      volo.applyImpulse({ x: 0, y: 0.25, z: 0.9 });
      await new Promise((ok) => system.runTimeout(ok, 20));
      const z = volo.location.z;
      volo.remove();
      uguale(z > 4.5, true, `la granata lanciata vola in avanti (da 2,5 a ${z.toFixed(1)})`);
      const v0 = vicino.getComponent("minecraft:health").currentValue, l0 = lontano.getComponent("minecraft:health").currentValue;
      const colpiti = scoppiaBomba(dim, { x: 830.5, y: 99.2, z: 10.5 }, undefined);
      await new Promise((ok) => system.runTimeout(ok, 2));
      const vita = (e) => (e.isValid ? e.getComponent("minecraft:health").currentValue : 0);
      uguale([vita(vicino) < v0, vita(lontano) === l0, colpiti.some((c) => c.e.id === lanciata.id)], [true, true, false], "la bomba ferisce il vicino, non il lontano né sé stessa");
      return `danni, flashbang, tasti, volo; bomba vera: vicino ${v0} -> ${vita(vicino)}, lontano intatto`;
    } finally {
      for (const e of [vicino, lontano, lanciata]) if (e.isValid) e.remove();
      dim.runCommand("fill 820 98 0 840 103 20 air");
    }
  });
});

// Lancio: il triplo della distanza di prima (spinta 0,9), guardando dritto o in alto, e la granata arriva intera allo scoppio
// (prima una caduta da più di 3 blocchi la distruggeva senza farla scoppiare).
prova("granate_lancio", async () => {
  return conZona("coop_dm_prova_lancio", { min: { x: 820, y: 96, z: 40 }, max: { x: 840, y: 112, z: 80 } }, async (dim) => {
    dim.runCommand("fill 820 98 40 840 112 80 air");
    dim.runCommand("fill 820 98 40 840 98 80 stone");
    const lanci = [0, 20, 45].flatMap((gradi, i) => {
      const r = (gradi * Math.PI) / 180, d = { x: 0, y: Math.sin(r), z: Math.cos(r) };
      return [0.9, LANCIO.avanti].map((avanti, j) => {
        const e = dim.spawnEntity("coop:dm_bomba_lanciata", { x: 823.5 + i * 6 + j * 3, y: 100.42 + d.y * 0.6, z: 42 + d.z * 0.6 });
        e.applyImpulse(spintaLancio(d, avanti));
        return { gradi, e };
      });
    });
    try {
      await new Promise((ok) => system.runTimeout(ok, GRANATE.bomba.miccia));
      const lontano = lanci.map(({ gradi, e }) => {
        uguale(e.isValid && e.getComponent("minecraft:health").currentValue > 0, true, `bomba lanciata a ${gradi} gradi intera allo scoppio`);
        return e.location.z - 42;
      });
      const testi = [0, 20, 45].map((gradi, i) => {
        const volte = lontano[i * 2 + 1] / lontano[i * 2];
        uguale(volte > 2.7 && volte < 3.3, true, `a ${gradi} gradi la distanza è il triplo (${volte.toFixed(2)} volte)`);
        return `${gradi} gradi ${lontano[i * 2].toFixed(1)} -> ${lontano[i * 2 + 1].toFixed(1)} blocchi`;
      });
      return testi.join(", ");
    } finally {
      for (const { e } of lanci) if (e.isValid) e.remove();
      dim.runCommand("fill 820 98 40 840 112 80 air");
    }
  });
});

// Bacchetta della mappa: segnata l'area si passa da soli alla Rinascita Blu; se l'area è sbagliata si resta sull'area.
prova("bacchetta_passa_al_blu", async () => {
  const detti = [], p = { id: "prova_bacchetta", sendMessage: (t) => detti.push(t), getDynamicProperty: () => undefined, setDynamicProperty: () => {} };
  const s = stato(p);
  scegliModo(p, "area");
  segna(p, { x: 0, y: 0, z: 0 }, true);
  uguale(s.modo, "area", "dopo il primo angolo si resta sull'area");
  segna(p, { x: 1, y: 1, z: 1 }, true);
  uguale([s.modo, s.bozza.area ?? null], ["area", null], "area troppo piccola: si resta sull'area");
  segna(p, { x: 0, y: 0, z: 0 }, true);
  segna(p, { x: 30, y: 12, z: 30 }, true);
  uguale([s.modo, Boolean(s.bozza.area)], ["blu", true], "area segnata: si passa alla Rinascita Blu");
  segna(p, { x: 5, y: 1, z: 5 }, true);
  uguale(s.bozza.rinascita.blu, [{ x: 5, y: 1, z: 5 }], "il tocco dopo segna un punto Blu");
  return detti.at(-1);
});

// Uscite, rientri e obiettivo congelato (logica pura, come colpoNellaHub).
prova("uscita_obiettivo", async () => {
  // Blu vince 10-0 ed escono tutti: vincono i Rossi per abbandono, tabella sempre 10-0.
  let g = [
    { id: "a", team: "blu", kills: 6, presente: true },
    { id: "b", team: "blu", kills: 4, presente: true },
    { id: "c", team: "rossi", kills: 0, presente: true },
  ];
  let esito = dopoUscita(g, "a", "squadre");
  uguale([esito.continua, punteggi(esito.giocatori, "squadre").get("blu")], [true, 10], "un Blu uscito: partita continua, punteggio conservato");
  esito = dopoUscita(esito.giocatori, "b", "squadre");
  uguale([esito.continua, esito.vincitore, punteggi(esito.giocatori, "squadre").get("blu")], [false, "rossi", 10], "Blu usciti tutti: vincono i Rossi, tabella 10-0");
  g = dopoRientro(esito.giocatori, "a");
  uguale([g[0].presente, g[0].kills, squadreInGioco(g, "squadre")], [true, 6, true], "rientro con lo stesso id: presente, punteggio conservato");
  // Obiettivo 20: Blu arriva primo (20-19), i Rossi pareggiano subito dopo ma il vincitore è congelato.
  const punti = [
    { id: "a", team: "blu", kills: 20 },
    { id: "c", team: "rossi", kills: 19 },
  ];
  const deciso = vincitoreCongelato(punti, "squadre", 20, undefined);
  punti[1].kills = 20;
  uguale([deciso, vincitoreCongelato(punti, "squadre", 20, deciso)], ["blu", "blu"], "obiettivo congelato: niente pareggio dopo");
  return "uscita, rientro e obiettivo congelato";
});

system.afterEvents.scriptEventReceive.subscribe(async (evento) => {
  if (evento.id !== "coop:autotest" || world.getAllPlayers().length > 0) return;
  for (const { nome, funzione } of prove) {
    if (evento.message && evento.message !== nome) continue;
    try {
      const dettaglio = await funzione();
      console.warn(`COOP-TEST ${nome} OK${dettaglio ? ` (${dettaglio})` : ""}`);
    } catch (errore) {
      console.error(`COOP-TEST ${nome} FALLITO: ${errore?.message ?? errore}`);
    }
  }
  console.warn(`COOP-TEST FINE (${prove.length} prove Deathmatch)`);
});
