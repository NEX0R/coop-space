// Terra Bruciata: le prove delle regole pure di dati.js (scheda, "Prove automatiche").
import { prova, uguale } from "./prove.js";
import { BALCONATA, BUNKER, CAMPO, CORTILE, PARTENZA, PIAZZALE, PIAZZOLA, PORTONE_BUNKER, RAMPA, SCALA, SERBATOIO, SPIEGAZIONI, STANZE, STILI_ENTRATA, SUPERFICIE, aPezzi, arredi, mezziRampa, oggettoIn, oggetti, origineBunker, passaggioPickup, pezziBunker, postiStanza, protetto, sopraRampa, stanza, stanzaIn } from "./bunker_dati.js";
import { GRADI, KIT, POTENZIA, RICETTE, esitoMigliora, mancanti, mancantiAnimali, produzione, rastrelliera, siInceppa, tanicheVersabili } from "./gradi.js";
import { ANELLI, anello, bottino, entrataVerso, nelBunker, VEICOLI, bottinoAuto, sceltaAuto, postoAuto, postoInsediamento, puntiStrada, tipoZombie, zombiePerGiocatore, daRiempire, PEZZO_STRADA, pianoStrada, pilone, paletto, campioniZona, candidatiPosto, bloccoStrada, altezzaZona, sceltaPosto, cimaTerrapieno, gradiniStrada, LATO_STRADA } from "./luoghi_dati.js";
import { GUIDA, PICKUP, avanti, benzinaMax, consumo, dannoCaduta, costoRiparaPickup, dannoInvestimento, eUrto, nellaSagoma, passoGuida, pieno, puoAndare, saluteMax, siInveste, velMaxSecondo } from "./pickup_dati.js";
import { curaInfermiere, BENDE_CURA, capienza, costoGrado, maxGrado, pianteSerra, proiettiliAlGiorno, ricettaAlGrado, rinascita, rottamiPerPezzo } from "./gradi.js";
import { MAPPA, casella, freccia, segnalini, sulBordo, testoMappa, tipoCasella } from "./minimappa_dati.js";
import { asseDaSguardo, eMondoNuovo, ePorticina, ordineFile, origineDa, partiPortone } from "./dati.js";
import { TANICHE_PER_BARILE, bariliProdotti, caricaBarile, dovePosare, scaricaBarili } from "./barili_dati.js";
import { MONTAGGI, RUOTE, ZOMBIE_DA_INVESTIRE, dannoConParaurti, dannoUrto, esitoMonta, nellaZonaSpuntoni, perditaInvestendo, premioGuerra } from "./guerra_dati.js";
import { cassaLontana } from "./luoghi_dati.js";
import { nonTerreno } from "./luoghi.js";
import { CASA, DISTANZA_CAMPO, PORTA_CASA, POSTI_PREDONI, POSTO_SUPERSTITE, TENDE, FALO, pietraMuro, RAGGIO_CAMPO, pezziCampo, postoCampo, predoniFiniti, predoniPerGiocatori, puoSalireNelCassone } from "./campo_dati.js";
import { maxBarili } from "./barili_dati.js";
import { LINEE, NOMI, PISTOLE, conDispersione, esitoPotenzia, livelloDi, potenzaArma } from "./gradi.js";
import { MISSIONI, ORDINE_MISSIONI, PREMI, premioDi, missioneFinita, passiMissione, prossimaMissione, righeTabella, titoloTabella, larghezza, aCapo, MAX_RIGA } from "./missioni_dati.js";

prova("mondo_nuovo", () => {
  uguale([0, 1199, 1200, 50000, -1, undefined].map(eMondoNuovo), [true, true, false, false, false, false], "mondo nuovo");
});
prova("portone_parti", () => {
  const parti = partiPortone({ x: 10, y: 64, z: -3 }, 1);
  uguale(parti.length, 20, "parti del portone");
  uguale(new Set(parti.map((p) => `${p.x},${p.y},${p.z}`)).size, 20, "parti diverse");
  uguale(parti.filter((p) => ePorticina(p.c, p.r)).length, 2, "parti della porticina");
  uguale(parti.every((p) => p.x === 10), true, "asse 1: tutte con la stessa x");
  const p = parti.find((q) => q.c === 3 && q.r === 2);
  uguale(origineDa(p, 3, 2, 1), { x: 10, y: 64, z: -3 }, "angolo dalla parte 3,2");
});
prova("portone_file", () => {
  uguale(ordineFile(true), [0, 1, 2, 3], "apertura dal basso");
  uguale(ordineFile(false), [3, 2, 1, 0], "chiusura dall'alto");
  uguale([asseDaSguardo({ x: 1, z: 0.2 }), asseDaSguardo({ x: 0.1, z: -1 })], [1, 0], "asse dallo sguardo");
});
prova("bunker_pianta", () => {
  const dentro = (s) => s.x1 >= 1 && s.x2 <= BUNKER.x2 - 1 && s.z1 >= 1 && s.z2 <= BUNKER.z2 - 1 && s.y1 >= 1 && s.y2 < BUNKER.tetto;
  uguale(STANZE.every(dentro), true, "stanze dentro il guscio");
  for (const a of STANZE)
    for (const b of STANZE)
      if (a !== b && a.x1 <= b.x2 && b.x1 <= a.x2 && a.z1 <= b.z2 && b.z1 <= a.z2 && a.y1 <= b.y2 && b.y1 <= a.y2) throw new Error(`${a.id} e ${b.id} si sovrappongono`);
  const nomi = ["accesso", "garage", "animali", "serra", "officina", "armeria", "fabbrica_armi", "fabbrica_armature", "infermeria"];
  uguale(nomi.every((n) => STANZE.some((s) => s.id === n && !s.futura && SPIEGAZIONI[n])), true, "le 9 stanze con la loro spiegazione");
  uguale(STANZE.filter((s) => s.futura).length >= 3, true, "stanze future (regola 91)");
  for (const s of STANZE) {
    const p = postiStanza(s).pannello;
    if (p && stanzaIn(p.x, p.y, p.z) !== s) throw new Error(`pannello fuori da ${s.id}`);
  }
  // Regola 87: due piani e altezze diverse; Camera, Armeria e Infermeria di sopra.
  uguale(["accesso", "armeria", "infermeria"].map((id) => stanza(id).y1), [6, 6, 6], "Camera, Armeria e Infermeria al piano di sopra");
  uguale(new Set(STANZE.filter((s) => !s.futura).map((s) => s.y2 - s.y1 + 1)).size >= 2, true, "stanze di altezze diverse");
  uguale(stanza("garage").y2 - stanza("garage").y1 + 1 >= 8 && stanza("serra").y2 - stanza("serra").y1 + 1 >= 8, true, "capannone e Serra alti almeno 8");
  uguale([stanzaIn(PARTENZA.x, PARTENZA.y, PARTENZA.z)?.id, stanzaIn(PARTENZA.x, 1, PARTENZA.z)?.id], ["accesso", undefined], "si rinasce nella Camera, di sopra");
  // La scala sale dal garage alla balconata a mezzi blocchi; la balconata tocca le porte del piano di sopra.
  uguale([SCALA.z1, BALCONATA.y + 1, Math.floor((SCALA.z2 - SCALA.z1 + 1) / 2)], [BALCONATA.z2 + 1, stanza("accesso").y1, BALCONATA.y], "scala dal garage alla balconata");
  uguale(STANZE.filter((s) => s.y1 === 6).every((s) => s.porta.z1 === BALCONATA.z1 - 1 && s.porta.x1 >= BALCONATA.x1 && s.porta.x2 <= BALCONATA.x2), true, "porte di sopra sulla balconata");
  // Regola 11 (entrata del 10/12, rampa allungata per il bunker più profondo): portone nel muro del garage.
  uguale([stanzaIn(RAMPA.x1, 1, BUNKER.z2 - 1)?.id, stanzaIn(RAMPA.x2, 1, BUNKER.z2 - 1)?.id], ["garage", "garage"], "la rampa parte dal garage");
  uguale(BUNKER.tetto < SUPERFICIE - 2, true, "terra sopra il tetto del bunker");
  const salite = [];
  for (let z = RAMPA.z1; z <= RAMPA.z2; z++) salite.push(sopraRampa(z) - (z === RAMPA.z1 ? 1 : sopraRampa(z - 1)));
  uguale([salite.every((s) => s === 0.5), sopraRampa(RAMPA.z2), mezziRampa(RAMPA.z1)], [true, SUPERFICIE + 1, 1], "rampa di mezzi blocchi dal pavimento all'erba");
  uguale([PORTONE_BUNKER.z, PORTONE_BUNKER.y, PORTONE_BUNKER.x >= RAMPA.x1 && PORTONE_BUNKER.x + 4 <= RAMPA.x2], [BUNKER.z2, 1, true], "portone nel muro del garage, dentro la corsia");
  uguale([PIAZZOLA.z1, RAMPA.z1, PIAZZALE.z1], [BUNKER.z2 + 1, PIAZZOLA.z2 + 1, RAMPA.z2 + 1], "piazzola, rampa e piazzale uno dopo l'altro");
  uguale(stanza("officina").x2 + 1, stanza("garage").x1, "Officina e Garage: una sala sola, senza muro in mezzo");
  // Correzione 2 del 10/12: il pick-up esce dal garage senza incastrarsi, in tutti gli stili dell'entrata.
  const passa = new Set(["minecraft:air", "minecraft:vine", "minecraft:web"]);
  for (const stile of Object.keys(STILI_ENTRATA)) {
    const mondo = new Map();
    for (const q of pezziBunker(stile))
      for (let x = Math.max(25, Math.min(q.da[0], q.a[0])); x <= Math.min(41, Math.max(q.da[0], q.a[0])); x++)
        for (let y = Math.max(-1, Math.min(q.da[1], q.a[1])); y <= Math.min(SUPERFICIE + 12, Math.max(q.da[1], q.a[1])); y++)
          for (let z = Math.max(36, Math.min(q.da[2], q.a[2])); z <= Math.min(PIAZZALE.z1 + 8, Math.max(q.da[2], q.a[2])); z++) mondo.set(`${x},${y},${z}`, q.blocco);
    for (const q of arredi()) if (mondo.has(`${q.pos.x},${q.pos.y},${q.pos.z}`)) mondo.set(`${q.pos.x},${q.pos.y},${q.pos.z}`, q.blocco);
    const solido = (x, y, z) => {
      const b = mondo.get(`${x},${y},${z}`);
      return !b || passa.has(b) ? undefined : b.endsWith("_slab") ? "lastra" : "pieno";
    };
    const problemi = passaggioPickup(solido);
    if (problemi.length) throw new Error(`entrata "${stile}": il pick-up si incastra (${problemi.join("; ")})`);
    // La prova se ne accorge davvero: un blocco a 3 sopra la rampa la deve far fallire.
    const z = RAMPA.z1 + 8, sopra = Math.floor(sopraRampa(z)) + 3;
    const conTrave = (x, y, zz) => (y === sopra && zz === z ? "pieno" : solido(x, y, zz));
    uguale(passaggioPickup(conTrave).length > 0, true, `entrata "${stile}": una trave bassa viene trovata`);
  }
  uguale(stanzaIn(CORTILE.x1, 1, CORTILE.z1), undefined, "sala dell'estrattore fuori dalle stanze");
  uguale(stanzaIn(14, 1, 25), undefined, "muro tra capannone e fabbriche");
  // Regole 88-90: gli oggetti principali, più grandi di un blocco, si toccano da qualsiasi pezzo.
  const ogg = Object.fromEntries(oggetti().map((o) => [o.id, o]));
  uguale(ogg.banco_officina.blocchi.filter((q) => q.pos.y === 1).length, 12, "banco dell'Officina 6x2");
  uguale(ogg.armadietti.blocchi.length, 4, "2 armadietti alti 2");
  uguale([ogg.cisterna.blocchi.length > 9, ogg.estrattore.blocchi.length > 9], [true, true], "cisterna ed estrattore più grandi di un blocco");
  uguale([oggettoIn(21, 1, 31)?.stanza, oggettoIn(SERBATOIO.x - 1, 3, SERBATOIO.z + 2)?.azione, oggettoIn(25, 1, 31)], ["officina", "serbatoio", undefined], "pezzi degli oggetti");
  const letti = arredi().filter((q) => q.blocco === "minecraft:bed");
  uguale([letti.length, letti.every((q) => stanzaIn(q.pos.x, q.pos.y, q.pos.z)?.id === "accesso")], [4, true], "2 letti (4 metà) nella Camera");
  // Regola 92: nel bunker non si rompe niente, tranne le piante della Serra e i blocchi posati dai giocatori.
  uguale([protetto(0, 5, 5, "minecraft:light_gray_concrete"), protetto(60, 3, 5, "minecraft:light_gray_concrete"), protetto(10, SUPERFICIE - 1, 10, "minecraft:dirt"), protetto(10, SUPERFICIE, 10, "minecraft:grass_block")], [true, true, true, false], "muri, stanza futura e terra sì; l'erba no");
  uguale([protetto(21, 1, 31, "minecraft:spruce_slab"), protetto(46, 3, 22, "minecraft:light_gray_concrete"), protetto(30, BALCONATA.y, 15, "minecraft:smooth_stone")], [true, true, true], "banco, scala e balconata");
  uguale([protetto(CAMPO.x1, 1, CAMPO.z1, "minecraft:wheat"), protetto(30, 2, 30, "minecraft:dirt"), protetto(60, 3, 5, "minecraft:dirt", ["libero_2"])], [false, false, false], "piante e blocchi posati nelle stanze (anche in una futura sbloccata)");
  uguale([protetto(33, 3, RAMPA.z1 + 3, "minecraft:smooth_stone_slab"), protetto(200, 3, 30, "minecraft:stone")], [true, false], "rampa sì, lontano no");
  const o = origineBunker({ x: 100.7, y: 64, z: -20.2 });
  uguale([Math.floor(o.x + PARTENZA.x), o.y + SUPERFICIE + 1, Math.floor(o.z + PARTENZA.z)], [100, 64, -21], "origine dalla posizione del giocatore (lui sull'erba sopra il bunker)");
  const pezzi = aPezzi({ da: [-3, 0, 5], a: [30, 2, 40], blocco: "x" });
  uguale([pezzi.length, pezzi.reduce((n, q) => n + (q.a[0] - q.da[0] + 1) * (q.a[2] - q.da[2] + 1), 0)], [9, 34 * 36], "pezzi da 16x16");
});
prova("gradi_e_ricette", () => {
  uguale(Object.keys(GRADI).length, 11, "9 stanze + estrattore + pick-up con i gradi");
  uguale(Object.values(GRADI).every((g) => g.effetti.length === 6 && Object.keys(g.costo).length > 0), true, "un effetto per grado e un costo");
  uguale(mancanti({ rottami: 5 }, { rottami: 8, pezzi_ricambio: 1 }), { rottami: 3, pezzi_ricambio: 1 }, "cosa manca");
  uguale(mancanti({ rottami: 9 }, { rottami: 8 }), {}, "basta");
  uguale(KIT.map((k) => k.quanti).reduce((a, b) => a + b), 18, "kit: tubo, pistola, 12 proiettili, 4 pezzi");
  uguale(Object.values(POTENZIA).every((p) => RICETTE[p.fabbrica]), true, "si potenzia in una fabbrica");
  uguale([siInceppa("pistola_arrugginita", 0.1), siInceppa("pistola_arrugginita", 0.2), siInceppa("pistola_revisionata", 0)], [true, false, false], "inceppamento 1 su 8");
  uguale([produzione(4, 10, 1), produzione(4, 6, 2)], [{ taniche: 2, ultimoGiorno: 10 }, { taniche: 2, ultimoGiorno: 6 }], "taniche dell'estrattore");
  uguale([tanicheVersabili(0, 3, 1), tanicheVersabili(180, 3, 1), tanicheVersabili(180, 3, 2)], [3, 1, 3], "serbatoio 200/400 litri");
});
prova("kit_animali_migliora", () => {
  // Kit una volta per giocatore (ognuno ha la sua proprietà, quindi vale per qualsiasi numero di giocatori).
  uguale([rastrelliera(false, 1, undefined, 3), rastrelliera(true, 1, 3, 4), rastrelliera(true, 2, 3, 4), rastrelliera(true, 2, 4, 4)], ["kit", "niente", "proiettili", "niente"], "rastrelliera");
  uguale(mancantiAnimali({ "minecraft:chicken": 1 }, 1), { "minecraft:chicken": 1, "minecraft:cow": 1 }, "animali che mancano al grado 1");
  uguale(mancantiAnimali({ "minecraft:chicken": 2, "minecraft:cow": 1 }, 2), { "minecraft:chicken": 1, "minecraft:cow": 1 }, "uno in più al grado 2");
  const costo = GRADI.officina.costo;
  uguale(esitoMigliora(1, { rottami: 8, crediti_aurora: 6 }, costo), { ok: true, nuovo: 2 }, "Migliora paga e sale");
  uguale(esitoMigliora(1, { rottami: 8 }, costo).manca, { crediti_aurora: 6 }, "Migliora senza materiali");
  uguale(esitoMigliora(6, { rottami: 99, crediti_aurora: 99 }, costo).perche, "massimo", "già al massimo (grado 6)");
});
prova("minimappa", () => {
  uguale([0, -90, 90, 180, -180, -45, 135].map(freccia), [4, 2, 6, 0, 0, 3, 7], "freccia: sud, est, ovest, nord, nord, sud-est, nord-ovest");
  const g = { x: 3, z: 3 }; // casella (0,0) del mondo
  uguale(casella(g, { x: 9, z: -3 }), { c: 8, r: 6 }, "una casella a est e una a nord");
  uguale(casella(g, { x: 3 + 6 * 8, z: 3 }), null, "fuori dalla mappa");
  uguale(sulBordo(g, { x: 3 + 6 * 100, z: 3 }), { c: 14, r: 7 }, "obiettivo lontano a est: bordo destro");
  uguale(sulBordo(g, { x: 3 - 6 * 50, z: 3 - 6 * 50 }), { c: 0, r: 0 }, "a nord-ovest: angolo in alto a sinistra");
  uguale(["minecraft:gravel", "minecraft:water", "minecraft:light_gray_concrete", "minecraft:grass_block", undefined].map(tipoCasella), ["strada", "acqua", "costruzione", "terreno", "ignoto"], "tipi di casella");
  const t = testoMappa(g, 0, () => "terreno", [], { nome: "Ruba la benzina", x: 403, z: 3 });
  const righe = t.mappa.split("\n");
  uguale([righe.length, [...righe[0]].length, righe[7][7], righe[7][14], t.sotto], [MAPPA.lato, MAPPA.lato, "\ue714", "\ue708", "§fObiettivo: Ruba la benzina §7(400 m)"], "testo della minimappa");
  uguale(segnalini({ x: 0, y: 60, z: 0 }, { nome: "Campo", x: 220, z: 5 }).map((v) => [v.chiave, v.pos.x, v.forma]), [["bunker", 0, "minecraft:square"], ["obiettivo", 220, "minecraft:small_star"]], "segnalini della Locator Bar");
  uguale(segnalini({ x: 0, y: 60, z: 0 }, { nome: "Parla col superstite" }).length, 1, "obiettivo senza posto: solo il bunker");
});
prova("pickup_regole", () => {
  uguale([consumo(60, 80), consumo(5, 80), consumo(60, 0)], [50, 0, 60], "benzina: 8 blocchi per litro, mai sotto 0");
  uguale(PICKUP.benzinaIniziale * PICKUP.blocchiPerLitro >= 450 && PICKUP.benzinaIniziale * PICKUP.blocchiPerLitro < 900, true, "basta per l'andata, non per il ritorno");
  uguale([pieno(60, 200), pieno(90, 5), pieno(100, 50)], [40, 5, 0], "pieno dal serbatoio");
  uguale([costoRiparaPickup(1), costoRiparaPickup(2)], [4, 2], "riparare costa la metà al grado 2 del garage");
  uguale([puoAndare(10, 60), puoAndare(0, 60), puoAndare(10, 1)], [true, false, false], "si ferma senza benzina o rotto");
  uguale([eUrto(0.3, 0.01), eUrto(0.1, 0), eUrto(0.3, 0.2)], [true, false, false], "urto forte");
  uguale([dannoCaduta(6), dannoCaduta(8.9), dannoCaduta(9), dannoCaduta(12)], [0, 0, 3, 12], "caduta: danni solo da 9 blocchi (regola 73)");
});
prova("luoghi_regole", () => {
  uguale([0, 299, 300, 799, 800, 1999, 2000, 5000].map(anello), [0, 0, 1, 1, 2, 2, 3, 3], "anelli di distanza");
  uguale([zombiePerGiocatore(false, 100), zombiePerGiocatore(true, 100), zombiePerGiocatore(false, 400), zombiePerGiocatore(true, 900)], [4, 14, 6, 26], "zombie: pochi di giorno, tanti di notte, di più lontano");
  uguale([tipoZombie(false, 500, 0), tipoZombie(true, 100, 0), tipoZombie(true, 200, 0.1), tipoZombie(true, 200, 0.9), tipoZombie(true, 200, 0.35), tipoZombie(true, 200, 0.45), tipoZombie(false, 900, 0.35)], ["coop:zombie_lento", "coop:zombie_lento", "coop:zombie_corridore", "coop:zombie_lento", "coop:scheletro_zombie", "coop:ragno_zombie", "coop:zombie_lento"], "corridori, scheletri e ragni solo di notte e oltre 150");
  uguale([nelBunker({ x: 36, y: 1, z: 26 }), nelBunker({ x: 23, y: 0, z: 72 }), nelBunker({ x: 120, y: 0, z: 20 })], [true, true, false], "niente zombie nel bunker e sul piazzale");
  const c = { x: 0, z: 0 };
  let auto = 0;
  for (let cx = -6; cx <= 5; cx++) for (let cz = -6; cz <= 5; cz++) {
    const p = postoAuto(cx, cz, c);
    if (!p) continue;
    auto++;
    const d = Math.hypot(p.x, p.z);
    if (d < 75 || d >= ANELLI[0]) throw new Error(`auto fuori dall'anello: ${d}`);
  }
  uguale(auto > 40 && auto < 80, true, `circa un'auto ogni 60 blocchi nell'anello 0-300 (${auto})`);
  // Regola 43: veicolo e colore a caso dall'elenco, sempre gli stessi per la stessa cella; dentro sempre del cibo.
  const scelte = [];
  for (let cx = -6; cx <= 5; cx++) for (let cz = -6; cz <= 5; cz++) scelte.push(sceltaAuto(cx, cz));
  uguale(new Set(scelte.map((a) => a.nome)).size, VEICOLI[0].colori.length, "escono tutti i 5 colori");
  uguale([sceltaAuto(2, 3), scelte.every((a) => a.tipo === "coop:auto_abbandonata" && a.rotazione >= -180 && a.rotazione <= 180)], [sceltaAuto(2, 3), true], "stessa cella, stessa auto");
  uguale([0.01, 0.99].map((k) => bottinoAuto(() => k).some((r) => r.id === "cibo_scatola")), [true, true], "nell'auto sempre del Cibo in scatola");
  let k = 0;
  const caso = () => [0.1, 0.5, 0.9][k++ % 3];
  const b = bottino("cassa", caso);
  uguale(b.every((r) => r.quanti >= 1) && b[0].id === "rottami", true, "bottino con i rottami");
  const s = postoInsediamento(c, 0.25, 0.5);
  uguale([s, Math.round(Math.hypot(s.x, s.z))], [{ x: 0, z: 400 }, 400], "insediamento a 350-450 blocchi");
  uguale([entrataVerso(s, c), entrataVerso({ x: -400, z: 10 }, c)], ["nord", "est"], "entrata verso il bunker");
  const strada = puntiStrada({ x: 0, z: 0 }, { x: 0, z: 100 });
  uguale([strada.length, strada[0].length, strada.at(-1).at(-1)], [Math.ceil(101 / PEZZO_STRADA), PEZZO_STRADA, { x: 0, z: 100 }], "strada a pezzi di 16");
  uguale([daRiempire(undefined, 0), daRiempire(4, 6), daRiempire(4, 7)], [true, false, true], "casse di nuovo piene dopo 3 giorni");
  // Missioni (regole 46-52).
  const st0 = { insediamento: false, tanichePrese: 0, tanicheVersate: 0, pezzi: 0, estrattore: false, stanzeGrado2: 0, gradoPickup: 1 };
  const fatti = (n, s, gia) => passiMissione(n, { ...st0, ...s }, gia).map((p) => p.fatto);
  uguale(fatti(1, {}), [false, false, false], "missione 1 all'inizio");
  uguale(fatti(1, { insediamento: true, tanichePrese: 2 }), [true, false, false], "insediamento spuntato, 2 taniche su 3");
  uguale(passiMissione(1, { ...st0, tanichePrese: 2 })[1].conto, [2, 3], "il conto delle taniche");
  uguale(fatti(1, { tanicheVersate: 3 }), [true, true, true], "versate: spunta anche i passi prima");
  uguale(fatti(2, { pezzi: 1 }, [true]), [true, false], "un passo spuntato resta spuntato");
  uguale(fatti(3, { gradoPickup: 2 }), [false, true], "missione 3: i passi non sono in fila");
  uguale(fatti(3, { stanzeGrado2: 5 }), [true, false], "3 stanze al grado 2");
  uguale([missioneFinita(1, passiMissione(1, { ...st0, tanicheVersate: 3 })), missioneFinita(6, [{ fatto: true }])], [true, false], "missione finita; Esplora non finisce mai");
  uguale(ORDINE_MISSIONI.map(prossimaMissione), [7, 2, 3, 4, 5, 6, 6], "ordine delle missioni (il superstite è la seconda)");
  uguale(Object.keys(PREMI).map(Number), [1, 2, 3, 4, 5, 7], "un premio per ogni missione tranne Esplora");
  uguale(fatti(4, { barileCaricato: true, litri: 250 }), [true, true, false, false], "missione 4: caricato vuol dire anche preso");
  uguale(fatti(4, { barilePreso: true, barileCaricato: true, gradoGarage: 2, litri: 400 }), [true, true, true, true], "missione 4 finita a 400 litri");
  uguale(passiMissione(4, { ...st0, litri: 120 })[3].conto, [120, 400], "il conto dei litri");
  uguale(PREMI[4], { crediti_aurora: 2 }, "premio della missione 4");
  // Barili (regole 39-40).
  uguale([caricaBarile(0), caricaBarile(5), caricaBarile(6)], [{ n: 1, ok: true }, { n: 6, ok: true }, { n: 6, ok: false }], "massimo 6 barili nel cassone");
  uguale([scaricaBarili(3, 0, 200), scaricaBarili(2, 50, 400), scaricaBarili(1, 150, 200)], [{ scaricati: 2, restano: 1, litri: 200 }, { scaricati: 2, restano: 0, litri: 250 }, { scaricati: 0, restano: 1, litri: 150 }], "scaricare: 100 litri l'uno, solo quelli che entrano");
  uguale([TANICHE_PER_BARILE, dovePosare({ x: 1, y: 2, z: 3 }, "Up"), dovePosare({ x: 1, y: 2, z: 3 }, "West")], [5, { x: 1, y: 3, z: 3 }, { x: 0, y: 2, z: 3 }], "un barile = 5 taniche; dove si posa");
  uguale([bariliProdotti(undefined, 7, 3), bariliProdotti(4, 6, 3), bariliProdotti(4, 6, 2)], [{ barili: 0, ultimoGiorno: 7 }, { barili: 2, ultimoGiorno: 6 }, { barili: 0, ultimoGiorno: 6 }], "estrattore: 1 barile al giorno dal grado 3");
  uguale([GRADI.estrattore.effetti[1].includes("Barile"), GRADI.estrattore.effetti[2].includes("1 Barile di petrolio")], [false, true], "testo dell'estrattore al grado 3");
  uguale(righeTabella(1, passiMissione(1, { ...st0, insediamento: true, tanichePrese: 2 }), "6 Rottami"), ["§a✔ Vai all'insediamento", "§f- Prendi le", "§f  taniche 2/3", "§f- Versale nel", "§f  serbatoio o nel", "§f  pick-up 0/3", "§7Premio: 6 Rottami"], "righe della tabella");
  // Regola 62: nessuna riga oltre la larghezza che il gioco mostra, in tutte le missioni e con il premio più lungo.
  for (const n of ORDINE_MISSIONI) {
    const righe = righeTabella(n, passiMissione(n, st0), "6 Bende, 2 Cibo in scatola, 12 Proiettili");
    for (const r of righe) uguale(larghezza(r.replace(/^§.(✔ |- |  )?/, "")) <= MAX_RIGA, true, `riga non troppo lunga: ${r}`);
    uguale(new Set(righe).size, righe.length, `righe diverse nella missione ${n}`);
  }
  uguale(aCapo("Raggiungi il campo dei predoni"), ["Raggiungi il campo", "dei predoni"], "a capo tra le parole");
  uguale([titoloTabella(3), titoloTabella(6), titoloTabella(7)], ["§6Missione 4: Rimetti in piedi il bunker", "§6Esplora", "§6Missione 2: Recluta il superstite"], "titoli della tabella");
});

// Regole 33-37 (10/12): guida dallo script, gradi del pick-up, investire.
prova("strada_ponti_zone", () => {
  // Un fosso di 5 punti (acqua o burrone) tra due rive a 70: ponte in piano a 70; una collina resta collina.
  uguale(pianoStrada([70, 70, 64, 60, 60, 63, 70, 71]), [70, 70, 70, 70, 70, 70, 70, 71], "fosso: ponte in piano");
  uguale(pianoStrada([60, 65, 70, 65, 60]), [60, 65, 70, 65, 60], "collina: la strada la segue");
  uguale([pilone(4, 70, 60, false), pilone(4, 70, 69, false), pilone(4, 70, 69, true), pilone(5, 70, 60, false)], [true, false, true, false], "piloni ogni 4 punti");
  uguale([paletto(6), paletto(18), paletto(7)], [1, -1, 0], "paletti alternati");
  uguale([campioniZona({ x: 0, z: 0 }, 10).length, campioniZona({ x: 0, z: 0 }, 10)[1]], [9, { x: 10, z: 0 }], "9 punti per controllare l'acqua");
  uguale([candidatiPosto({ x: 0, z: 0 }, 20).length, candidatiPosto({ x: 0, z: 0 }, 20)[9]], [25, { x: 40, z: 0 }], "posti asciutti da provare");
  // Regola 70: mai salti; un salto di 6 diventa una scala di mezze lastre, il piano resta piano, una salita di 1 a punto resta.
  const salti = (g) => Math.max(...g.slice(1).map((v, i) => Math.abs(v - g[i])));
  const scogliera = gradiniStrada([60, 60, 60, 60, 60, 60, 66, 66, 66, 66, 66, 66, 66]);
  uguale([salti(scogliera), scogliera.filter((v) => v % 2).length > 3, scogliera[0], scogliera.at(-1)], [2, true, 120, 132], "salto di 6: gradini di al massimo 1 blocco (2 mezzi) con mezze lastre, dal fondo alla cima");
  uguale([gradiniStrada([70, 70, 70, 70]), gradiniStrada([60, 61, 62, 63])], [[140, 140, 140, 140], [120, 122, 124, 126]], "piano e salita di 1 a punto restano");
  uguale(salti(gradiniStrada([60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 72, 72, 72, 72, 72, 72, 72, 72, 72, 72, 72, 72])) <= 2, true, "salto di 12: al massimo un blocco");
  uguale(LATO_STRADA * 2 + 1, 5, "strada larga 5 (regola 72)");
  uguale(["minecraft:bamboo", "minecraft:reeds", "minecraft:cactus", "minecraft:sweet_berry_bush", "minecraft:grass_block", "minecraft:stone"].map(nonTerreno), [true, true, true, true, false, false], "bambù, canne e cactus non sono terreno (regola 71)");
  uguale([0.01, 0.3, 0.7, 0.95].map(bloccoStrada), ["buca", "minecraft:gravel", "minecraft:grass_path", "minecraft:coarse_dirt"], "fondo della strada");
  // Regola 69: posto piano, altezza di mezzo, terrapieno e scarpata.
  uguale(altezzaZona([70, 64, 90, 71, 70, 69, 72, 70, 68]), 70, "altezza di mezzo (una cima a 90 non conta)");
  const v = [{ id: "collina", bagnato: false, salto: 14 }, { id: "lago", bagnato: true, salto: 0 }, { id: "piano", bagnato: false, salto: 3 }, { id: "poggio", bagnato: false, salto: 9 }];
  uguale([sceltaPosto(v).id, sceltaPosto([v[0], v[1], v[3]]).id, sceltaPosto([v[1]])], ["piano", "poggio", undefined], "il primo piano, se no il meno ripido, mai in acqua");
  uguale([0, 24, 25, 32, 33].map((d) => cimaTerrapieno(d, -3, 24, 70, 66)), [66, 66, 69, 62, undefined], "terrapieno sotto, scarpata che scende di 1 a blocco, poi niente");
});
prova("pickup_guida", () => {
  const vai = (st, mv, n, g = 1, acqua = false) => {
    for (let i = 0; i < n; i++) st = passoGuida(st.v, st.yaw, mv, g, acqua);
    return st;
  };
  uguale([1, 2, 3, 4, 5, 6].map(velMaxSecondo), [12, 15, 18, 21, 24, 27], "velocità massima per grado");
  uguale([saluteMax(1), saluteMax(6), benzinaMax(1), benzinaMax(6)], [60, 110, 100, 200], "salute e benzina per grado");
  let s = vai({ v: 0, yaw: 0 }, { x: 0, y: 1 }, 10);
  uguale(s.v > 0.05 && s.v < 0.2, true, "dopo mezzo secondo va piano (accelera)");
  s = vai(s, { x: 0, y: 1 }, 30);
  uguale(s.v, 0.6, "dopo 2 secondi è al massimo (12 blocchi/s)");
  uguale(vai(s, { x: 0, y: 1 }, 100, 6).v, 1.35, "al grado 6 arriva a 27 blocchi/s");
  uguale(vai(s, { x: 0, y: -1 }, 20).v, 0, "frena in 1 secondo");
  uguale(vai(s, { x: 0, y: 0 }, 60).v, 0, "senza tasti si ferma da solo");
  const r = vai({ v: 0, yaw: 0 }, { x: 0, y: -1 }, 200);
  uguale(Math.abs(r.v + 0.6 / 3) < 1e-4, true, "retromarcia al massimo a 1/3");
  uguale(vai({ v: 0, yaw: 30 }, { x: 1, y: 0 }, 20).yaw, 30, "fermo non sterza");
  uguale(vai(s, { x: 1, y: 1 }, 5).yaw < 0, true, "joystick a sinistra: gira a sinistra");
  uguale(vai(s, { x: -1, y: 1 }, 5).yaw > 0, true, "joystick a destra: gira a destra");
  uguale(vai(s, { x: 0.1, y: 1 }, 5).yaw, 0, "il joystick appena toccato non conta");
  uguale(vai(s, { x: 0, y: 1 }, 40, 1, true).v <= GUIDA.acquaMax + 1e-9, true, "in acqua va piano");
  uguale([avanti(0).z, Math.round(avanti(90).x)], [1, -1], "direzione del muso");
  uguale([nellaSagoma({ x: 0, y: 0.5, z: 3 }, 0), nellaSagoma({ x: 0, y: 0.5, z: -3.5 }, 0), nellaSagoma({ x: 2.1, y: 0, z: 0 }, 0), nellaSagoma({ x: 2.4, y: 0, z: 0 }, 0)], [true, false, true, false], "sagoma che investe");
  uguale([dannoInvestimento(0.2), dannoInvestimento(0.25), dannoInvestimento(0.5), dannoInvestimento(-0.3)], [0, 5, 10, 6], "danno per velocità, da 5 blocchi/s");
  uguale([siInveste("coop:zombie_lento"), siInveste("minecraft:cow"), siInveste("minecraft:player"), siInveste("minecraft:item")], [true, true, false, false], "mai i giocatori");
  uguale([maxGrado("pickup"), maxGrado("garage")], [6, 6], "6 gradi per tutto");
  uguale([capienza(1), capienza(6), rottamiPerPezzo(5), proiettiliAlGiorno(6), pianteSerra(3), costoRiparaPickup(6)], [200, 1200, 1, 32, 10, 1], "valori dei gradi 1-6");
  uguale([rinascita(1), rinascita(3), rinascita(6)], [{ bende: 0, cibo_scatola: 0, resistenza: 0 }, { bende: 2, cibo_scatola: 2, resistenza: 0 }, { bende: 4, cibo_scatola: 2, resistenza: 60 }], "Accesso: cosa si ha rinascendo");
  uguale([curaInfermiere(1), curaInfermiere(2), curaInfermiere(3), curaInfermiere(6), BENDE_CURA], [2, 2, 3, 4, 2], "infermiere: 1 cuore al secondo dal grado 1; bende 1 cuore (regole 76-77)");
  uguale([produzione(0, 3, 1), produzione(0, 2, 3), produzione(5, 6, 6)], [{ taniche: 1, ultimoGiorno: 3 }, { taniche: 4, ultimoGiorno: 2 }, { taniche: 6, ultimoGiorno: 6 }], "estrattore: taniche per grado");
  uguale([ricettaAlGrado({ id: "proiettili", quanti: 6, costo: { rottami: 2 } }, 5), ricettaAlGrado({ id: "tubo_ferro", quanti: 1, costo: { rottami: 4 } }, 3)], [{ id: "proiettili", quanti: 12, costo: { rottami: 2 } }, { id: "tubo_ferro", quanti: 1, costo: { rottami: 4 } }], "ricette: sconto dal 4, 12 proiettili dal 5");
  uguale([costoGrado("pickup", 2), costoGrado("pickup", 6)], [{ rottami: 10, pezzi_ricambio: 4 }, { rottami: 80, pezzi_ricambio: 32 }], "costo dei gradi × 1 … × 8");
  uguale(pieno(150, 500, benzinaMax(4)), 10, "pieno fino alla benzina del grado");
});

// Regole 41-42 e missione 5: paraurti da guerra e spuntoni.
prova("guerra_regole", () => {
  const base = { imparato: true, gradoOfficina: 3, pickup: true, montato: false };
  uguale(esitoMonta("paraurti", base), { ok: true }, "si monta con tutto");
  uguale(esitoMonta("paraurti", { ...base, imparato: false }).perche, "progetto", "senza progetto no");
  uguale([esitoMonta("paraurti", { ...base, gradoOfficina: 1 }).perche, esitoMonta("paraurti", { ...base, gradoOfficina: 2 }).ok], ["grado", true], "paraurti dall'Officina 2");
  uguale([esitoMonta("spuntoni", { ...base, gradoOfficina: 2 }).perche, esitoMonta("spuntoni", base).ok], ["grado", true], "spuntoni dall'Officina 3");
  uguale(esitoMonta("spuntoni", { ...base, pickup: false }).perche, "pickup", "serve il pick-up nella sala");
  uguale(esitoMonta("spuntoni", { ...base, montato: true }).perche, "montato", "una volta sola");
  uguale([MONTAGGI.paraurti.costo, MONTAGGI.spuntoni.costo], [{ rottami: 12, pezzi_ricambio: 4 }, { rottami: 8, pezzi_ricambio: 4 }], "costi della regola 41");
  uguale([dannoConParaurti(10, true), dannoConParaurti(10, false), perditaInvestendo(true), perditaInvestendo(false), dannoUrto(4, true), dannoUrto(4, false)], [20, 10, 0, 1, 2, 4], "paraurti: doppio danno, niente perdita, urti a metà");
  // Spuntoni (muso verso +z): 2 blocchi di fianco a ogni ruota, non davanti, non sotto il pick-up.
  for (const r of RUOTE) uguale(nellaZonaSpuntoni({ x: r.largo + Math.sign(r.largo) * 1.5, y: 0, z: r.lungo }, 0), true, `di fianco alla ruota ${r.lungo}/${r.largo}`);
  uguale(nellaZonaSpuntoni({ x: 1.9 + 2.5, y: 0, z: 1.7 }, 0), false, "oltre 2 blocchi no");
  uguale(nellaZonaSpuntoni({ x: 0, y: 0, z: 4 }, 0), false, "davanti no");
  uguale(nellaZonaSpuntoni({ x: 0, y: 0, z: 0 }, 0), false, "in mezzo no");
  uguale(nellaZonaSpuntoni({ x: 3.4, y: 0, z: 0.15 }, 0), false, "tra le ruote no");
  uguale(nellaZonaSpuntoni({ x: -1.7, y: 0, z: 3.4 }, 90), true, "girato di 90 gradi: il fianco è verso +z");
  // Missione 5.
  uguale(MISSIONI[5], "Pick-up da guerra", "nome della missione 5");
  const p = (s) => passiMissione(5, s).map((x) => x.fatto);
  uguale(p({}), [false, false, false], "missione 5 all'inizio");
  uguale(p({ paraurtiMontato: true }), [true, true, false], "montato: trovato anche il progetto");
  uguale(passiMissione(5, { progettoParaurti: true, paraurtiMontato: true, zombieInvestiti: 4 })[2].conto, [4, ZOMBIE_DA_INVESTIRE], "zombie investiti 4/10");
  uguale(missioneFinita(5, passiMissione(5, { progettoParaurti: true, paraurtiMontato: true, zombieInvestiti: 12 })), true, "10 zombie: missione finita");
  uguale([premioDi(5, {}), premioDi(5, { spuntoniImparati: true }), premioGuerra(false)], [{ progetto_spuntoni: 1 }, { rottami: 8, pezzi_ricambio: 4 }, { progetto_spuntoni: 1 }], "premio: il progetto, o il costo se già imparato");
  uguale(titoloTabella(5), "§6Missione 6: Pick-up da guerra", "titolo della missione 5 (sesta)");
  // La baracca più lontana dall'entrata a sud è a nord.
  const casse = [{ x: 0, z: 18, tipo: "cassa" }, { x: -14, z: -11, tipo: "cassa" }, { x: 0, z: -30, tipo: "deposito" }];
  uguale(cassaLontana(casse, "sud"), casse[1], "cassa più lontana dall'entrata (non il deposito)");
});

// Regole 53-58 (Lepsy, 10/12): campo dei predoni, superstite e missione "Recluta il superstite".
prova("campo_regole", () => {
  const b = { x: 100, z: 50 };
  const c = postoCampo(b, { x: 500, z: 50 });
  uguale(c, { x: 100, z: 50 + DISTANZA_CAMPO }, "campo a 220 blocchi, girato di 90 gradi dall'insediamento");
  const c2 = postoCampo(b, { x: 100 + 300, z: 50 + 300 });
  uguale(Math.abs(Math.hypot(c2.x - b.x, c2.z - b.z) - DISTANZA_CAMPO) < 1.5, true, "sempre a 220 blocchi (arrotondato al blocco)");
  uguale(Math.abs((c2.x - b.x) * 300 + (c2.z - b.z) * 300) < 300, true, "ad angolo retto con l'insediamento");
  uguale([predoniPerGiocatori(1), predoniPerGiocatori(3).length, predoniPerGiocatori(3).slice(5)], [["mischia", "mischia", "mischia", "tiratore", "tiratore"], 7, ["mischia", "tiratore"]], "3 di mischia + 2 tiratori, +1 per giocatore");
  uguale(POSTI_PREDONI.length >= 8, true, "posti per 4 giocatori");
  uguale([puoSalireNelCassone(0), puoSalireNelCassone(2), puoSalireNelCassone(3)], [true, true, false], "nel cassone con al massimo 2 barili");
  uguale([maxBarili(false), maxBarili(true)], [6, 2], "con il superstite al massimo 2 barili");
  uguale([predoniFiniti(4, 5), predoniFiniti(5, 5), predoniFiniti(0, 0)], [false, true, false], "predoni finiti");
  // I pezzi: dentro il campo, la casa con la porta verso il falò, le tende non toccano casa e falò (regola 67).
  const { pezzi, casse } = pezziCampo();
  uguale(pezzi.every((q) => [...q.da, ...q.a].every((v, i) => i % 3 === 1 || Math.abs(v) <= RAGGIO_CAMPO)), true, "tutto dentro il raggio");
  uguale(casse.length, TENDE.length + 1, "una cassa per tenda e una in cucina");
  const dentroTenda = (x, z) => TENDE.some((t) => x >= t.x && x <= t.x + 5 && z >= t.z && z <= t.z + 4);
  const vicinoCasa = (x, z, m = 0) => x >= CASA.x1 - m && x <= CASA.x2 + m && z >= CASA.z1 - m && z <= CASA.z2 + m;
  const angoliTende = TENDE.flatMap((t) => [[t.x, t.z], [t.x + 5, t.z + 4], [t.x, t.z + 4], [t.x + 5, t.z]]);
  uguale([dentroTenda(FALO.x, FALO.z), angoliTende.some(([x, z]) => vicinoCasa(x, z, 1)), POSTI_PREDONI.some((p) => dentroTenda(p.x, p.z) || vicinoCasa(p.x, p.z))], [false, false, false], "tende staccate dalla casa, predoni fuori da tende e casa");
  uguale(PORTA_CASA.every((p) => p.z === CASA.z2 && p.z < FALO.z - 2), true, "porta della casa verso il falò");
  uguale([vicinoCasa(POSTO_SUPERSTITE.x, POSTO_SUPERSTITE.z, -1), POSTO_SUPERSTITE.z < CASA.tramezzo], [true, true], "superstite dentro la casa, nella camera");
  uguale(new Set([...Array(40).keys()].map((k) => pietraMuro(k, k % 4, -k))).size, 4, "muri di 4 pietre diverse");
  // Missione 7.
  const p = (s, gia) => passiMissione(7, s, gia).map((x) => x.fatto);
  uguale(p({}), [false, false, false, false], "missione 7 all'inizio");
  uguale(passiMissione(7, { campoRaggiunto: true, predoniMorti: 2, predoniTotali: 6 })[1].conto, [2, 6], "predoni 2/6");
  uguale(p({ reclutato: true }), [true, true, true, false], "reclutato: i passi prima sono fatti");
  uguale(missioneFinita(7, passiMissione(7, { superstiteNelBunker: true })), true, "portato al bunker: finita");
  uguale(PREMI[7], { bende: 6, cibo_scatola: 2 }, "premio: 6 Bende e 2 Cibo in scatola");
  uguale(MISSIONI[7], "Recluta il superstite", "nome della missione 7");
});

// Regola 45: armi e armature a 6 livelli; Potenzia fino al livello del grado della fabbrica.
prova("armi_livelli", () => {
  uguale(Object.values(LINEE).every((l) => l.livelli.length === 6 && l.livelli.every((id) => NOMI[id])), true, "6 livelli con il nome per ogni linea");
  uguale(Object.keys(LINEE).length, 6, "mischia, pistole e 4 pezzi di armatura");
  uguale([livelloDi("machete"), livelloDi("militare_gambali")?.livello, livelloDi("rottami")], [{ linea: "mischia", livello: 4, fabbrica: "fabbrica_armi" }, 5, undefined], "linea e livello");
  uguale([esitoPotenzia("tubo_ferro", "fabbrica_armi", 1).perche, esitoPotenzia("tubo_ferro", "fabbrica_armi", 2).p.in], ["grado", "tubo_chiodato"], "il livello 2 con la fabbrica al grado 2");
  uguale([esitoPotenzia("ascia_pompiere", "fabbrica_armi", 5).perche, esitoPotenzia("ascia_pompiere", "fabbrica_armi", 6).p.costo], ["grado", { rottami: 24, pezzi_ricambio: 8 }], "livello 6: fabbrica al grado 6, costo × 8");
  uguale([esitoPotenzia("lama_dentata", "fabbrica_armi", 6).perche, esitoPotenzia("fortuna_elmo", "fabbrica_armi", 6).perche], ["massimo", "oggetto"], "oltre il 6 no; armature solo nella loro fabbrica");
  uguale(esitoPotenzia("antisommossa_corpetto", "fabbrica_armature", 5).p.in, "militare_corpetto", "armatura antisommossa → militare");
  // Regola 66: ogni arma da fuoco spara a modo suo, e la potenza al secondo non cala salendo di livello.
  const firma = (id) => ["cadenza", "pallini", "raffica", "dispersione", "attraversa", "suono"].map((k) => PISTOLE[id][k]).join();
  uguale(new Set(LINEE.pistole.livelli.map(firma)).size, 6, "6 armi da fuoco tutte diverse");
  uguale(new Set(LINEE.pistole.livelli.map((id) => PISTOLE[id].suono)).size, 6, "6 suoni diversi");
  const pot = LINEE.pistole.livelli.map(potenzaArma);
  uguale(pot.every((p, i) => i === 0 || p >= pot[i - 1] * 0.9) && pot[5] > pot[0] * 2, true, `potenza al secondo che cresce (${pot.map((p) => p.toFixed(1)).join(", ")})`);
  const cono = [0, 0.5, 1].map((c) => conDispersione({ x: 0, y: 0, z: 2 }, 7, c, 0.3));
  uguale(cono.every((d) => Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9 && (Math.acos(d.z) * 180) / Math.PI <= 7.01), true, "pallini dentro il cono di 7 gradi");
  uguale(conDispersione({ x: 1, y: 0, z: 0 }, 0, 0.5, 0.5), { x: 1, y: 0, z: 0 }, "senza dispersione: dritto");
  uguale(GRADI.fabbrica_armi.effetti[2].includes("Potenzia fino al livello 3 (Mazza da cantiere, Revolver)"), true, "testo della fabbrica di armi al grado 3");
});
