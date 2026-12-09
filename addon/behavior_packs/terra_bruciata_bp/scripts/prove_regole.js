// Terra Bruciata: le prove delle regole pure di dati.js (scheda, "Prove automatiche").
import { prova, uguale } from "./prove.js";
import { asseDaSguardo, eMondoNuovo, ePorticina, ordineFile, origineDa, partiPortone } from "./dati.js";

prova("mondo_nuovo", () => {
  uguale([0, 1199, 1200, 50000, -1, undefined].map(eMondoNuovo), [true, true, false, false, false, false], "mondo nuovo");
});
prova("portone_parti", () => {
  const parti = partiPortone({ x: 10, y: 64, z: -3 }, 1);
  uguale(parti.length, 30, "parti del portone");
  uguale(new Set(parti.map((p) => `${p.x},${p.y},${p.z}`)).size, 30, "parti diverse");
  uguale(parti.filter((p) => ePorticina(p.c, p.r)).length, 2, "parti della porticina");
  uguale(parti.every((p) => p.x === 10), true, "asse 1: tutte con la stessa x");
  const p = parti.find((q) => q.c === 3 && q.r === 4);
  uguale(origineDa(p, 3, 4, 1), { x: 10, y: 64, z: -3 }, "angolo dalla parte 3,4");
});
prova("portone_file", () => {
  uguale(ordineFile(true), [0, 1, 2, 3, 4, 5], "apertura dal basso");
  uguale(ordineFile(false), [5, 4, 3, 2, 1, 0], "chiusura dall'alto");
  uguale([asseDaSguardo({ x: 1, z: 0.2 }), asseDaSguardo({ x: 0.1, z: -1 })], [1, 0], "asse dallo sguardo");
});
