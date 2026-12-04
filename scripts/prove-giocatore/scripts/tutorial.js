// Prova da giocatore del mondo tutorial: Sangue Immortale e Coop Space devono costruirsi da soli, uno dopo
// l'altro, quando un giocatore entra in un mondo con il segno del tutorial (bedrock, ardesia profonda, terra
// sotto 0,0). Gira per ultima: il tutorial di Jowa sposta il giocatore e costruisce piazza e villaggi.
import { GameMode } from "@minecraft/server";
import { prova, pos, aspettaFinche, creaGiocatore } from "./aiuti.js";

const tipo = (dim, x, y, z) => {
  try {
    return dim.getBlock({ x, y, z })?.typeId;
  } catch {
    return undefined; // zona non caricata
  }
};

prova("tutorial_mondo", async ({ dim }) => {
  dim.runCommand("setblock 0 -64 0 bedrock");
  dim.runCommand("setblock 0 -63 0 deepslate");
  dim.runCommand("setblock 0 -62 0 dirt");
  const giocatore = creaGiocatore(dim, pos(8, 1, 8), "Prova tutorial", GameMode.Survival);
  try {
    const controlli = {
      "piazza di Sangue Immortale (cemento rosso al centro)": () => tipo(dim, 0, -60, 0) === "minecraft:red_concrete",
      "quartiere Coop Space (cemento verde al centro, x 110)": () => tipo(dim, 110, -60, 0) === "minecraft:lime_concrete",
      "strada di ghiaia verso il quartiere": () => tipo(dim, 60, -60, 0) === "minecraft:gravel",
      "cartello Coop Space nella piazza di Jowa": () => tipo(dim, 4, -59, 0) === "minecraft:standing_sign",
      "cassa della stazione 1 (bacchette)": () => tipo(dim, 110 - 14 + 4, -59, -14 + 4) === "minecraft:chest",
    };
    // Sangue Immortale costruisce dopo 6 s, Coop Space dopo 15 s: si aspetta al massimo 40 s.
    await aspettaFinche(() => Object.values(controlli).every((c) => c()), 800);
    const mancano = Object.entries(controlli).filter(([, c]) => !c()).map(([nome]) => nome);
    if (mancano.length) throw new Error(`dopo 40 secondi mancano: ${mancano.join("; ")}`);
    // La Rocca del Drago (isola sospesa di Jowa, centro a -130, -130, pavimento a 50 blocchi da terra) si costruisce
    // per ultima e a pezzi: si aspetta al massimo 90 s. Una piccola area caricata tiene leggibile il punto da controllare
    // anche quando la Rocca, finita, toglie la sua.
    dim.runCommand("tickingarea add -131 -10 -131 -129 -10 -129 coop_prova_rocca true");
    try {
      const rocca = () => tipo(dim, -130, -10, -130) === "minecraft:polished_blackstone";
      await aspettaFinche(rocca, 1800);
      if (!rocca()) throw new Error(`dopo 90 secondi manca la Rocca del Drago (a -130 -10 -130 c'è ${tipo(dim, -130, -10, -130) ?? "una zona non caricata"})`);
      // Rocca persa (com'era nel laboratorio di Nexor: costruita ma mai salvata): via la colonna centrale, poi
      // /scriptevent vamp:rocca la deve rifare. Senza raddoppiare il Signore Originale.
      // prima si aspetta che la costruzione sia finita davvero: cima del mastio (y 35) e 10 s per i ritocchi
      await aspettaFinche(() => tipo(dim, -130, 35, -130) === "minecraft:polished_blackstone", 600);
      await aspettaFinche(() => false, 200);
      dim.runCommand("fill -130 -10 -130 -130 35 -130 air");
      if (rocca()) throw new Error("la colonna centrale della Rocca non si è svuotata");
      dim.runCommand("scriptevent vamp:rocca");
      await aspettaFinche(rocca, 1800);
      if (!rocca()) throw new Error("Rocca persa: dopo /scriptevent vamp:rocca non è stata ricostruita in 90 secondi");
      await aspettaFinche(() => false, 100); // il tempo di far comparire (o no) le creature
      const signori = dim.getEntities({ type: "vamp:originale", location: { x: -130, y: -9, z: -130 }, maxDistance: 90 }).length;
      if (signori > 1) throw new Error(`dopo la ricostruzione ci sono ${signori} Signori Originali invece di 1`);
    } finally {
      try {
        dim.runCommand("tickingarea remove coop_prova_rocca");
      } catch {}
    }
    return "piazza di Jowa, strada, quartiere Coop Space e Rocca del Drago costruiti da soli; Rocca persa ricostruita";
  } finally {
    giocatore.remove();
  }
});
