// Prove da giocatore di Terra Bruciata: il superstite reclutato salta nel cassone del pick-up quando chi l'ha
// reclutato sale a bordo, e scende accanto al pick-up quando lui scende (regole 57 e 67).
import { GameMode } from "@minecraft/server";
import { prova, pos, aspettaFinche, attesa, creaGiocatore } from "./aiuti.js";

prova("tb_superstite_nel_cassone", async ({ dim }) => {
  dim.runCommand(`fill ${pos(0, 0, 0).x} ${pos(0, 0, 0).y} ${pos(0, 0, 0).z} ${pos(15, 0, 15).x} ${pos(15, 0, 15).y} ${pos(15, 0, 15).z} stone`);
  const giocatore = creaGiocatore(dim, pos(4, 1, 8), "Prova superstite", GameMode.Survival);
  const pickup = dim.spawnEntity("coop:pickup", pos(10, 1, 8));
  try {
    await attesa(5);
    giocatore.runCommand("scriptevent coop:tb_superstite_qui");
    await aspettaFinche(() => dim.getEntities({ type: "coop:superstite", location: giocatore.location, maxDistance: 4 }).length > 0, 20);
    if (!dim.getEntities({ type: "coop:superstite", location: giocatore.location, maxDistance: 4 }).length) throw new Error("il superstite reclutato non è comparso accanto al giocatore");
    pickup.getComponent("minecraft:rideable").addRider(giocatore);
    await aspettaFinche(() => pickup.getProperty("coop:superstite") === true, 60);
    if (pickup.getProperty("coop:superstite") !== true) throw new Error("salito il giocatore sul pick-up, il superstite non è salito nel cassone");
    const sedili = pickup.getComponent("minecraft:rideable");
    sedili.ejectRider(giocatore);
    await attesa(2);
    if (sedili.getRiders().length) giocatore.runCommand("ride @s stop_riding"); // se ejectRider non è bastato
    await aspettaFinche(() => pickup.getProperty("coop:superstite") === false, 80);
    if (pickup.getProperty("coop:superstite") !== false) throw new Error(`sceso il giocatore, il superstite è rimasto nel cassone (passeggeri: ${sedili.getRiders().length})`);
    if (!dim.getEntities({ type: "coop:superstite", location: pickup.location, maxDistance: 6 }).length) throw new Error("sceso dal cassone, il superstite non è accanto al pick-up");
  } finally {
    giocatore.remove();
    for (const e of dim.getEntities({ location: pos(8, 1, 8), maxDistance: 20 })) if (e.typeId === "coop:superstite" || e.typeId === "coop:pickup") e.remove();
  }
});
