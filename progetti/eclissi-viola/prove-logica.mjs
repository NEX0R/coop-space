// Prove automatiche delle regole pure di Eclissi Viola (logica.js, discarica_dati.js), senza Minecraft.
// Uso: node progetti/eclissi-viola/prove-logica.mjs  (esce con 1 se una prova fallisce)
import assert from "node:assert/strict";
const L = await import("../../addon/behavior_packs/eclissi_viola_bp/scripts/logica.js");
const D = await import("../../addon/behavior_packs/eclissi_viola_bp/scripts/discarica_dati.js");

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

// Regola 20: il livello lungo il sentiero.
const pavimento = (x, z) => D.cima(x, z) - 1;
prova("livello: circa 350 blocchi di sentiero dalla radura all'arena, in cinque zone in ordine", () => {
  assert.ok(D.LUNGHEZZA > 330 && D.LUNGHEZZA < 420, `lunghezza ${D.LUNGHEZZA}`);
  const ordine = [];
  for (let s = 0; s <= D.LUNGHEZZA; s += 1) {
    const z = D.puntoA(s).zona;
    if (ordine.at(-1) !== z) ordine.push(z);
  }
  assert.deepEqual(ordine, ["vicolo", "fossa", "gola", "macello"]);
  assert.equal(D.zona(0, -10), "radura");
});
prova("livello: lungo il sentiero si cammina sempre, a gradini di un blocco al massimo", () => {
  let prima = null;
  for (let s = 0; s <= D.LUNGHEZZA; s += 0.5) {
    const p = D.puntoA(s);
    const x = Math.floor(p.x);
    const z = Math.floor(p.z);
    assert.ok(D.eAperta(x, z), `a s ${s} (${x}, ${z}) il sentiero non è aperto: ${D.zona(x, z)}`);
    const h = pavimento(x, z);
    if (prima !== null) assert.ok(Math.abs(h - prima) <= 1, `a s ${s} (${x}, ${z}) salto di ${h - prima} blocchi`);
    prima = h;
  }
});
prova("livello: dalla partenza al portale si arriva camminando (gradini di un blocco, niente salti nel vuoto)", () => {
  const chiave = (x, z) => `${x},${z}`;
  const visti = new Set([chiave(0, -10)]);
  const coda = [[0, -10]];
  const meta = chiave(D.PORTALE.x, D.PORTALE.z - 1);
  let trovato = false;
  while (coda.length && !trovato) {
    const [x, z] = coda.shift();
    const h = pavimento(x, z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const nz = z + dz;
      const k = chiave(nx, nz);
      if (visti.has(k) || nx < -40 || nx > 90 || nz < -20 || nz > 240) continue;
      if (!D.eAperta(nx, nz) || D.colonna(nx, nz).pezzi.length === 0) continue;
      if (Math.abs(pavimento(nx, nz) - h) > 1) continue;
      visti.add(k);
      if (k === meta) trovato = true;
      coda.push([nx, nz]);
    }
  }
  assert.ok(trovato, "il portale non si raggiunge a piedi");
  assert.ok(visti.has(chiave(Math.floor(D.PREMIO.x) + 1, Math.floor(D.PREMIO.z))), "l'angolo del premio non si raggiunge a piedi");
});
prova("livello: vicolo e gola larghi 5 blocchi con i muri ai lati; il ponte largo 3 sul vuoto", () => {
  for (let i = 0; i < D.SENTIERO.length - 1; i++) {
    const a = D.SENTIERO[i];
    const b = D.SENTIERO[i + 1];
    if (!["vicolo", "gola"].includes(a.zona) || i === 0) continue;
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const lato = (t) => [Math.round(m.x + ((b.z - a.z) / l) * t), Math.round(m.z - ((b.x - a.x) / l) * t)];
    for (const t of [-(a.w - 1), 0, a.w - 1]) assert.ok(D.eAperta(...lato(t)), `tratto ${i}: a ${t} dal centro doveva essere aperto (${lato(t)})`);
    for (const t of [-(a.w + 2), a.w + 2]) {
      const z = D.zona(...lato(t));
      // L'ultimo tratto del vicolo costeggia la rampa della fossa: lì di lato c'è la rampa, non il muro.
      const atteso = a.ponte ? ["vuoto"] : b.zona === "fossa" ? ["muro", "fossa"] : ["muro"];
      assert.ok(atteso.includes(z), `tratto ${i}: a ${t} dal centro (${lato(t)}) atteso ${atteso.join(" o ")}, è ${z}`);
    }
    if (a.ponte) {
      assert.equal(a.w, 1.5);
      const c = D.colonna(Math.floor(m.x), Math.floor(m.z));
      assert.deepEqual(c.pezzi, [{ da: D.FONDO, a: D.FONDO, blocco: D.OSSA }], "il ponte è un solo strato d'ossa");
    }
  }
});
prova("livello: 20 Mutati in 6 gruppi, tutti sul sentiero tra vicolo, fossa e gola", () => {
  assert.equal(L.GRUPPI.length, 6);
  assert.equal(L.GRUPPI.reduce((n, g) => n + g.mutati, 0), 20);
  const zone = new Set();
  for (const g of L.GRUPPI) {
    for (let k = 0; k < g.mutati; k++) {
      const m = D.postoMutato(g.s, k);
      const z = D.zona(Math.floor(m.x), Math.floor(m.z));
      assert.ok(["vicolo", "fossa", "gola"].includes(z), `gruppo ${g.s}, Mutato ${k}: ${z}`);
      assert.ok(!D.puntoA(g.s + 14).ponte, `gruppo ${g.s} sul ponte`);
      zone.add(z);
    }
  }
  assert.deepEqual([...zone].sort(), ["fossa", "gola", "vicolo"]);
  assert.equal(L.sRipresa(10), null);
  assert.equal(L.sRipresa(30), 30);
  assert.equal(L.sRipresa(270), 228);
  assert.ok(D.puntoA(250).ponte === false && D.puntoA(260).ponte === true, "il ponte comincia dopo il quinto gruppo");
});
prova("livello: costole sopra la gola, sbarre e cerchio crepato nell'arena, portale in fondo", () => {
  let costole = 0;
  for (let x = 20; x < 70; x++) for (let z = 110; z < 200; z++) if (D.colonna(x, z).singoli.some((q) => q.blocco === D.OSSA && q.y >= D.FONDO + 8)) costole++;
  assert.ok(costole >= 30, `costole: ${costole} colonne`);
  let sbarre = 0;
  let crepate = 0;
  for (let x = D.ARENA.x - 14; x <= D.ARENA.x + 14; x++) {
    for (let z = D.ARENA.z - 14; z <= D.ARENA.z + 14; z++) {
      const c = D.colonna(x, z);
      if (c.pezzi.some((q) => q.blocco === D.SBARRE)) sbarre++;
      if (c.pezzi.some((q) => q.blocco === D.PIETRA_CREPATA)) crepate++;
    }
  }
  assert.ok(sbarre >= 6, `pilastri di sbarre: ${sbarre}`);
  assert.ok(crepate >= 30, `cerchio crepato: ${crepate}`);
  assert.equal(D.zona(D.PORTALE.x, D.PORTALE.z), "macello");
  assert.ok(D.colonna(D.PORTALE.x + 2, D.PORTALE.z).pezzi.some((q) => q.blocco === D.CORNICE));
  assert.ok(D.nelPortale({ x: D.PORTALE.x + 0.5, y: D.FONDO + 1, z: D.PORTALE.z + 0.5 }));
  assert.ok(!D.nelPortale({ x: 0.5, y: D.FONDO + 1, z: D.PORTALE.z + 0.5 }));
  assert.ok(D.alPremio(D.PREMIO) && !D.alPremio({ x: D.PREMIO.x + 4, y: D.PREMIO.y, z: D.PREMIO.z }));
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
