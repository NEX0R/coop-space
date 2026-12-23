// Prove automatiche delle regole pure di Eclissi Viola (logica.js, discarica_dati.js), senza Minecraft.
// Uso: node progetti/eclissi-viola/prove-logica.mjs  (esce con 1 se una prova fallisce)
import assert from "node:assert/strict";
const L = await import("../../addon/behavior_packs/eclissi_viola_bp/scripts/logica.js");

const prove = [];
const prova = (nome, f) => prove.push([nome, f]);

prova("tecniche: tasto Usa e Shift danno due tecniche diverse per arma", () => {
  assert.equal(L.tecnicaPer("coop:braccio_spada", false).nome, "affondo");
  assert.equal(L.tecnicaPer("coop:braccio_spada", true).nome, "turbine");
  assert.equal(L.tecnicaPer("coop:mannaia_boia", false).nome, "schianto");
  assert.equal(L.tecnicaPer("coop:mannaia_boia", true).nome, "esecuzione");
  assert.equal(L.tecnicaPer("minecraft:iron_sword", false), undefined);
});
prova("tecniche: ricariche di 3, 6, 5 e 8 secondi", () => {
  assert.deepEqual(["affondo", "turbine", "schianto", "esecuzione"].map((n) => Object.values(L.TECNICHE).flatMap((t) => [t.normale, t.shift]).find((t) => t.nome === n).ricarica), [60, 120, 100, 160]);
  assert.equal(L.categoriaRicarica("coop:braccio_spada"), "coop_braccio_spada");
});
prova("tecniche: mai i giocatori né i cadaveri", () => {
  for (const t of ["minecraft:player", "coop:cadavere_braccio", "minecraft:item"]) assert.equal(L.eBersaglio(t), false, t);
  for (const t of ["coop:mutato", "coop:boia_scarti", "minecraft:zombie"]) assert.equal(L.eBersaglio(t), true, t);
});
prova("Esecuzione: 12 di danno, il triplo sotto un terzo della vita", () => {
  assert.equal(L.dannoEsecuzione(14, 14), 12);
  assert.equal(L.dannoEsecuzione(4.6, 14), 36);
  assert.equal(L.dannoEsecuzione(5, 15), 12); // esattamente un terzo: non vale
  assert.equal(L.dannoEsecuzione(0, 0), 12);
});

let falliti = 0;
for (const [nome, f] of prove) {
  try {
    await f();
    console.log(`OK      ${nome}`);
  } catch (e) {
    falliti++;
    console.log(`FALLITO ${nome}\n        ${e.message}`);
  }
}
console.log(falliti ? `${falliti} prove fallite su ${prove.length}` : `Tutte le ${prove.length} prove superate.`);
process.exit(falliti ? 1 : 0);
