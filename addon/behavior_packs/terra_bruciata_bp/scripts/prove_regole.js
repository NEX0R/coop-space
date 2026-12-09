// Terra Bruciata: le prove delle regole pure di dati.js (scheda, "Prove automatiche").
import { prova, uguale } from "./prove.js";
import { eMondoNuovo } from "./dati.js";

prova("mondo_nuovo", () => {
  uguale([0, 1199, 1200, 50000, -1, undefined].map(eMondoNuovo), [true, true, false, false, false, false], "mondo nuovo");
});
