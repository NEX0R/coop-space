// Terra Bruciata: le prove delle regole pure di dati.js (scheda, "Prove automatiche").
import { prova, uguale } from "./prove.js";
import { BUNKER, CORTILE, PARTENZA, PORTONE_BUNKER, SPIEGAZIONI, STANZE, aPezzi, origineBunker, postiStanza, stanzaIn } from "./bunker_dati.js";
import { GRADI, KIT, POTENZIA, RICETTE, esitoMigliora, mancanti, mancantiAnimali, produzione, rastrelliera, siInceppa, tanicheVersabili } from "./gradi.js";
import { MAPPA, casella, freccia, sulBordo, testoMappa, tipoCasella } from "./minimappa_dati.js";
import { asseDaSguardo, eMondoNuovo, ePorticina, ordineFile, origineDa, partiPortone } from "./dati.js";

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
  const dentro = (s) => s.x1 >= 1 && s.x2 <= BUNKER.x2 - 1 && s.z1 >= 1 && s.z2 <= BUNKER.z2 - 1;
  uguale(STANZE.every(dentro), true, "stanze dentro i muri");
  for (const a of STANZE)
    for (const b of STANZE)
      if (a !== b && a.x1 <= b.x2 && b.x1 <= a.x2 && a.z1 <= b.z2 && b.z1 <= a.z2) throw new Error(`${a.id} e ${b.id} si sovrappongono`);
  uguale(STANZE.filter((s) => s.libera).length >= 6, true, "almeno 6 spazi liberi");
  const nomi = ["accesso", "garage", "animali", "serra", "officina", "armeria", "fabbrica_armi", "fabbrica_armature", "infermeria"];
  uguale(nomi.every((n) => STANZE.some((s) => s.id === n && SPIEGAZIONI[n])), true, "le 9 stanze con la loro spiegazione");
  for (const s of STANZE) {
    const p = postiStanza(s).pannello;
    if (stanzaIn(p.x, p.y, p.z) !== s) throw new Error(`pannello fuori da ${s.id}`);
  }
  uguale(stanzaIn(PARTENZA.x, PARTENZA.y, PARTENZA.z)?.id, "accesso", "si rinasce nell'Accesso");
  const g = stanzaIn(PORTONE_BUNKER.x + 2, 1, PORTONE_BUNKER.z - 1)?.id;
  uguale([g, stanzaIn(PORTONE_BUNKER.x + 2, 1, PORTONE_BUNKER.z - 1) === stanzaIn(PORTONE_BUNKER.x + 6, 1, PORTONE_BUNKER.z - 1)], ["garage", true], "portone nel muro del garage");
  uguale(stanzaIn(CORTILE.x1, 1, CORTILE.z1), undefined, "cortile fuori dalle stanze");
  uguale(stanzaIn(10, 1, 14), undefined, "corridoio");
  const o = origineBunker({ x: 100.7, y: 64, z: -20.2 });
  uguale([Math.floor(o.x + PARTENZA.x), o.y + 1, Math.floor(o.z + PARTENZA.z)], [100, 64, -21], "origine dalla posizione del giocatore");
  const pezzi = aPezzi({ da: [-3, 0, 5], a: [30, 2, 40], blocco: "x" });
  uguale([pezzi.length, pezzi.reduce((n, q) => n + (q.a[0] - q.da[0] + 1) * (q.a[2] - q.da[2] + 1), 0)], [9, 34 * 36], "pezzi da 16x16");
});
prova("gradi_e_ricette", () => {
  uguale(Object.keys(GRADI).length, 10, "9 stanze + estrattore con i gradi");
  uguale(Object.values(GRADI).every((g) => g.effetti.length === 2 && Object.keys(g.costo).length > 0), true, "grado 1 e 2 con costo");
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
  uguale(esitoMigliora(2, { rottami: 99, crediti_aurora: 99 }, costo).perche, "massimo", "già al massimo");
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
  const righe = t.split("\n");
  uguale([righe.length, [...righe[0]].length, righe[7][7], righe[7][14], righe[15]], [MAPPA.lato + 1, MAPPA.lato, "", "", "§fObiettivo: Ruba la benzina §7(400 m)"], "testo della minimappa");
});
