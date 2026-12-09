// Terra Bruciata: le prove delle regole pure di dati.js (scheda, "Prove automatiche").
import { prova, uguale } from "./prove.js";
import { BUNKER, CORTILE, PARTENZA, PORTONE_BUNKER, SPIEGAZIONI, STANZE, aPezzi, origineBunker, postiStanza, stanzaIn } from "./bunker_dati.js";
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
