// Prove automatiche delle regole pure di Eclissi Viola (logica.js, discarica_dati.js), senza Minecraft.
// Uso: node progetti/eclissi-viola/prove-logica.mjs  (esce con 1 se una prova fallisce)
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
const L = await import("../../addon/behavior_packs/eclissi_viola_bp/scripts/logica.js");
const D = await import("../../addon/behavior_packs/eclissi_viola_bp/scripts/discarica_dati.js");
const R = await import("../../addon/behavior_packs/eclissi_viola_bp/scripts/rifugio_dati.js");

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
prova("livello: circa 520 blocchi di sentiero dalla radura all'arena, zone in ordine, più le strade alternative", () => {
  assert.ok(D.LUNGHEZZA > 480 && D.LUNGHEZZA < 560, `lunghezza ${D.LUNGHEZZA}`);
  const vie = D.VARIANTI.map((_, i) => D.lunghezzaVia(i));
  assert.ok(vie[0] > 100 && vie[1] > 60, `strade alternative: ${vie}`);
  const ordine = [];
  for (let s = 0; s <= D.LUNGHEZZA; s += 1) {
    const z = D.puntoA(s).zona;
    if (ordine.at(-1) !== z) ordine.push(z);
  }
  assert.deepEqual(ordine, ["vicolo", "fossa", "gola", "cunicoli", "cimitero", "macello"]);
  assert.equal(D.zona(0, -10), "radura");
});
prova("livello: lungo il sentiero e le strade alternative si cammina sempre, a gradini di un blocco al massimo", () => {
  const strade = [[D.LUNGHEZZA, (s) => D.puntoA(s)], ...D.VARIANTI.map((_, i) => [D.lunghezzaVia(i), (s) => D.puntoSu(i, s)])];
  for (const [lunga, punto] of strade) {
  let prima = null;
  for (let s = 0; s <= lunga; s += 0.5) {
    const p = punto(s);
    const x = Math.floor(p.x);
    const z = Math.floor(p.z);
    assert.ok(D.eAperta(x, z), `a s ${s} (${x}, ${z}) il sentiero non è aperto: ${D.zona(x, z)}`);
    const h = pavimento(x, z);
    if (prima !== null) assert.ok(Math.abs(h - prima) <= 1, `a s ${s} (${x}, ${z}) salto di ${h - prima} blocchi`);
    prima = h;
    // Nei cunicoli il tetto lascia 3 blocchi d'aria (anche per il Bruto, alto 2,7).
    const tetto = D.colonna(x, z).pezzi.find((q) => q.tetto);
    if (tetto) assert.ok(tetto.da - (h + 1) >= 3, `a s ${s} (${x}, ${z}) il tetto è troppo basso`);
  }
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
      if (visti.has(k) || nx < -40 || nx > 110 || nz < -20 || nz > 400) continue;
      if (!D.eAperta(nx, nz) || D.colonna(nx, nz).pezzi.length === 0) continue;
      if (Math.abs(pavimento(nx, nz) - h) > 1) continue;
      visti.add(k);
      if (k === meta) trovato = true;
      coda.push([nx, nz]);
    }
  }
  assert.ok(trovato, "il portale non si raggiunge a piedi");
  assert.ok(visti.has(chiave(Math.floor(D.PREMIO.x) + 1, Math.floor(D.PREMIO.z))), "l'angolo del premio non si raggiunge a piedi");
  assert.ok(visti.has(chiave(Math.floor(D.SEGRETO.x) + 1, Math.floor(D.SEGRETO.z))), "l'angolo segreto non si raggiunge a piedi");
  assert.ok(visti.has(chiave(84, 256)), "la cima dell'altura non si raggiunge a piedi");
  for (const a of D.ALTARI) assert.ok(visti.has(chiave(a.x, a.z)), `l'altare a ${a.s} non si raggiunge`);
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
      // Dove una strada alternativa lascia o ritrova il sentiero, di lato c'è lei.
      const giunzione = D.VARIANTI.some((v) => [v[0], v.at(-1)].some((q) => (q.x === a.x && q.z === a.z) || (q.x === b.x && q.z === b.z)));
      const atteso = a.ponte ? ["vuoto"] : b.zona === "fossa" ? ["muro", "fossa"] : ["muro"];
      if (giunzione) atteso.push(a.zona, "altura");
      assert.ok(atteso.includes(z), `tratto ${i}: a ${t} dal centro (${lato(t)}) atteso ${atteso.join(" o ")}, è ${z}`);
    }
    if (a.ponte) {
      assert.equal(a.w, 1.5);
      const c = D.colonna(Math.floor(m.x), Math.floor(m.z));
      assert.deepEqual(c.pezzi, [{ da: D.FONDO, a: D.FONDO, blocco: D.OSSA }], "il ponte è un solo strato d'ossa");
    }
  }
});
prova("livello: 53 nemici in 13 gruppi; 3 gruppi fuori dal sentiero; 5 bruti, 3 sentinelle, 4 sputatori, 5 striscianti", () => {
  assert.equal(L.GRUPPI.length, 13);
  assert.equal(L.GRUPPI.reduce((n, g) => n + g.mutati, 0), 53);
  assert.equal(L.GRUPPI.filter((g) => g.via !== undefined).length, 3);
  const zone = new Set();
  const tipi = { mutato: 0, bruto: 0, sentinella: 0, sputatore: 0, strisciante: 0 };
  for (const g of L.GRUPPI) {
    for (let k = 0; k < g.mutati; k++) {
      const m = D.postoMutato(g.s, k, g.via);
      const z = D.zona(Math.floor(m.x), Math.floor(m.z));
      assert.ok(["vicolo", "fossa", "gola", "cunicoli", "cimitero", "altura"].includes(z), `gruppo ${g.s}, Mutato ${k}: ${z}`);
      if (g.via === undefined) assert.ok(!D.puntoA(g.s + 14).ponte, `gruppo ${g.s} sul ponte`);
      zone.add(z);
      tipi[L.tipoNelGruppo(g, k)]++;
    }
  }
  assert.deepEqual([...zone].sort(), ["altura", "cimitero", "cunicoli", "fossa", "gola", "vicolo"]);
  assert.deepEqual(tipi, { mutato: 36, bruto: 5, sentinella: 3, sputatore: 4, strisciante: 5 });
  assert.equal(L.sRipresa(10), null);
  assert.equal(L.sRipresa(30), 30);
  assert.equal(L.sRipresa(270), 228);
  assert.equal(L.sRipresa(500), 452);
  assert.ok(D.puntoA(250).ponte === false && D.puntoA(260).ponte === true, "il ponte comincia dopo il quinto gruppo");
});
prova("altari: uno per punto di ripresa, dentro il sentiero, mai sul ponte", () => {
  assert.equal(D.ALTARI.length, 10);
  for (const a of D.ALTARI) {
    assert.ok(D.eAperta(a.x, a.z), `altare a ${a.s}: ${D.zona(a.x, a.z)}`);
    assert.ok(!D.progresso(a.x, a.z).ponte);
    assert.ok(D.colonna(a.x, a.z).pezzi.some((q) => q.blocco === D.ALTARE), `altare a ${a.s} non costruito`);
  }
});
prova("Sangue e livelli: 5, 6, 7... punti liberi prima del Sangue, massimi", () => {
  assert.equal(L.costoLivello(0), 5);
  assert.equal(L.costoLivello(3), 8);
  let st = L.statoPulito({ sangue: 11 });
  st = L.compra(st, "rapidita");
  assert.equal(st.sangue, 6);
  st = L.compra(st, "forza");
  assert.equal(st.sangue, 0);
  assert.deepEqual(L.compra(st, "vigore"), { errore: "sangue" });
  st = L.compra({ ...st, punti: 1 }, "vigore");
  assert.equal(st.punti, 0);
  assert.equal(st.livelli.vigore, 1);
  assert.deepEqual(L.compra({ sangue: 999, livelli: { forza: 5 } }, "forza"), { errore: "massimo" });
  assert.deepEqual(L.compra(st, "volo"), { errore: "nome" });
  assert.equal(L.SANGUE_DA.bruto, 3);
});
prova("fame: assorbire sfama secondo il grado del demone, mai oltre il massimo", () => {
  assert.deepEqual(Object.keys(L.FAME_DA).sort(), Object.keys(L.SANGUE_DA).sort());
  const f = L.FAME_DA;
  assert.ok(f.cadavere <= f.mutato && f.mutato < f.sentinella && f.sentinella < f.bruto && f.bruto < f.boia);
  assert.deepEqual(L.sfama(10, 0, "mutato"), { fame: 12, sazieta: 1, presi: 2 });
  assert.deepEqual(L.sfama(19, 19, "bruto"), { fame: 20, sazieta: 20, presi: 1 });
  assert.deepEqual(L.sfama(20, 5, "strisciante"), { fame: 20, sazieta: 5.5, presi: 0 });
});
prova("nei testi del gioco i nemici sono demoni: niente Mutati né punti mutazione", () => {
  for (const f of ["it_IT", "en_US"]) {
    const testi = readFileSync(new URL(`../../addon/resource_packs/eclissi_viola_rp/texts/${f}.lang`, import.meta.url), "utf8");
    for (const r of testi.split(/\r?\n/)) assert.doesNotMatch(r.slice(r.indexOf("=") + 1), /mutat|mutant|mutazion/i);
  }
});
prova("statistiche: Rapidità fino a 4 volte, Concentrazione fino a −60%, Vigore +10 cuori, Forza +5", () => {
  assert.equal(L.fattoreVelocita(0), 1);
  assert.equal(L.fattoreVelocita(10), 4);
  assert.equal(L.fattoreVelocita(99), 4);
  assert.equal(L.ricaricaCon(100, 0), 100);
  assert.equal(L.ricaricaCon(100, 10), 40);
  assert.equal(L.ricaricaCon(100, 50), 40);
  assert.equal(L.amplificatoreVigore(0), -1);
  assert.equal(L.amplificatoreVigore(5), 4); // Salute aumentata V = +20 di vita = +10 cuori
  assert.equal(L.dannoForza(7), 5);
});
prova("macchia di sangue: morendo il Sangue resta a terra, a zero non lascia niente", () => {
  const { stato, macchia } = L.allaMorte({ sangue: 9, livelli: { forza: 2 } }, { x: 1, y: 61, z: 2 });
  assert.equal(stato.sangue, 0);
  assert.equal(stato.livelli.forza, 2);
  assert.deepEqual(macchia, { x: 1, y: 61, z: 2, q: 9 });
  assert.equal(L.allaMorte({ sangue: 0 }, { x: 0, y: 0, z: 0 }).macchia, null);
});
prova("Grumo di sangue: 3 Sangue = 3 cuori, non con la vita piena né senza Sangue", () => {
  const r = L.cura({ sangue: 4 }, 10, 20);
  assert.equal(r.vita, 16);
  assert.equal(r.stato.sangue, 1);
  assert.equal(L.cura({ sangue: 4 }, 18, 20).vita, 20);
  assert.deepEqual(L.cura({ sangue: 9 }, 20, 20), { errore: "pieno" });
  assert.deepEqual(L.cura({ sangue: 2 }, 5, 20), { errore: "poco" });
});
prova("stealth e Boia: accovacciati 4 blocchi, sentinelle 8, colpo silenzioso triplo; Boia 120 + 40 a giocatore", () => {
  assert.equal(L.distanzaSveglia(false), 10);
  assert.equal(L.distanzaSveglia(true), 4);
  assert.equal(L.distanzaSveglia(true, true), 8);
  assert.equal(L.MOLTIPLICATORE_SILENZIOSO, 3);
  assert.equal(L.vitaBoss(1), 120);
  assert.equal(L.vitaBoss(4), 240);
  assert.equal(L.vitaBoss(9), 240);
  assert.ok(L.arrabbiato(60, 120) && !L.arrabbiato(61, 120));
});
prova("livello: costole sopra la gola, sbarre e cerchio crepato nell'arena, portale in fondo", () => {
  let costole = 0;
  for (let x = 20; x < 70; x++) for (let z = 110; z < 215; z++) if (D.colonna(x, z).singoli.some((q) => q.blocco === D.OSSA && q.y >= D.FONDO + 8)) costole++;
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
  assert.ok(D.alSegreto(D.SEGRETO) && !D.alSegreto(D.PREMIO));
  let tetti = 0;
  let lapidi = 0;
  for (let x = 40; x < 70; x++) for (let z = 210; z < 300; z++) if (D.colonna(x, z).pezzi.some((q) => q.tetto)) tetti++;
  for (let x = D.CIMITERO.x - 15; x <= D.CIMITERO.x + 15; x++) for (let z = D.CIMITERO.z - 15; z <= D.CIMITERO.z + 15; z++) if (D.zona(x, z) === "cimitero" && D.colonna(x, z).pezzi.some((q) => q.blocco === D.OSSA && q.da === D.FONDO + 1)) lapidi++;
  assert.ok(tetti >= 200, `cunicoli coperti: ${tetti} colonne`);
  assert.ok(lapidi >= 20, `lapidi nel cimitero: ${lapidi}`);
});

// ---------------------------------------------------------------- 24/12 (regole 31-41)
prova("Ricordi: 8, raggiungibili accanto al sentiero, mai su un altare né sul ponte, uno alla volta", () => {
  assert.equal(D.RICORDI.length, L.NUM_RICORDI);
  assert.equal(new Set(D.RICORDI.map((q) => `${q.x},${q.z}`)).size, 8);
  D.RICORDI.forEach((q, n) => {
    assert.ok(D.eAperta(q.x, q.z), `ricordo ${n + 1}: ${D.zona(q.x, q.z)}`);
    assert.ok(D.colonna(q.x, q.z).pezzi.some((p) => p.blocco === D.RICORDO), `ricordo ${n + 1} non costruito`);
    assert.ok(!D.ALTARI.some((a) => Math.hypot(a.x - q.x, a.z - q.z) < 3), `ricordo ${n + 1} attaccato a un altare`);
    // Dal centro della strada si arriva abbastanza vicino da prenderlo, e il numero è quello giusto.
    const c = q.via === undefined ? D.puntoA(q.s) : D.puntoSu(q.via, q.s);
    const passi = Array.from({ length: 11 }, (_, k) => ({ x: c.x + ((q.x + 0.5 - c.x) * k) / 10, z: c.z + ((q.z + 0.5 - c.z) * k) / 10 }));
    assert.ok(passi.some((p) => !(Math.floor(p.x) === q.x && Math.floor(p.z) === q.z) && D.alRicordo({ ...p, y: D.cima(p.x, p.z) }) === n), `ricordo ${n + 1} non si prende dalla strada`);
  });
  let st = L.statoPulito({});
  for (let n = 0; n < 8; n++) {
    const t = L.trovaRicordo(st, n);
    assert.equal(t.tutti, n === 7);
    st = t.stato;
  }
  assert.equal(st.sangue, 16);
  assert.equal(st.punti, 3);
  assert.equal(L.trovaRicordo(st, 3), null);
  assert.equal(L.trovaRicordo({}, 8), null);
});
prova("danni: arma + Forza + livello dell'arma nel colpo stesso, il triplo se silenzioso", () => {
  assert.equal(L.dannoFinale(7, 0, 0, false), 7);
  assert.equal(L.dannoFinale(7, 2, 3, false), 12);
  assert.equal(L.dannoFinale(7, 2, 3, true), 36);
  assert.equal(L.dannoFinale(9, 99, 99, false), 19);
});
prova("Fucina: 10, 15, 20, 25, 30 Sangue fino a +5; il livello resta comprando altro, morendo e curandosi", () => {
  let st = L.statoPulito({ sangue: 100 });
  for (let l = 0; l < 5; l++) st = L.potenzia(st, "coop:braccio_spada");
  assert.equal(st.sangue, 0);
  assert.equal(st.armi["coop:braccio_spada"], 5);
  assert.deepEqual(L.potenzia({ ...st, sangue: 99 }, "coop:braccio_spada"), { errore: "massimo" });
  assert.deepEqual(L.potenzia({ sangue: 9 }, "coop:mannaia_boia"), { errore: "sangue" });
  assert.deepEqual(L.potenzia({ sangue: 99 }, "minecraft:iron_sword"), { errore: "arma" });
  const dopo = L.allaMorte(L.compra({ ...st, sangue: 50, ricordi: [2], resto: 0.4 }, "sete"), { x: 0, y: 0, z: 0 }).stato;
  assert.equal(dopo.armi["coop:braccio_spada"], 5);
  assert.deepEqual(dopo.ricordi, [2]);
  assert.equal(dopo.resto, 0.4);
  assert.deepEqual(L.statoPulito(JSON.parse(JSON.stringify(dopo))), dopo);
});
prova("Sete e Avidità: mezzo punto di vita a colpo; +20% a livello con i decimi conservati; Frenesia raddoppia", () => {
  assert.equal(L.curaSete(0), 0);
  assert.equal(L.curaSete(5), 2.5);
  let resto = 0;
  let tot = 0;
  for (let k = 0; k < 5; k++) {
    const b = L.bottino(1, 1, resto);
    tot += b.quanto;
    resto = b.resto;
  }
  assert.equal(tot, 6); // cinque corpi da 1 con +20% = 6, senza perdere niente
  assert.equal(resto, 0);
  assert.deepEqual(L.bottino(3, 5, 0, true), { quanto: 12, resto: 0 });
  assert.deepEqual(L.bottino(1, 0, 0), { quanto: 1, resto: 0 });
});
prova("Frenesia: cinque Mutati la riempiono, dura 10 secondi, le uccisioni la allungano, da fermi si svuota", () => {
  let f;
  for (let k = 0; k < 4; k++) f = L.dopoUccisione(f, "mutato", 100 + k);
  assert.ok(!L.attiva(f, 104) && f.q === 80);
  f = L.dopoUccisione(f, "mutato", 110);
  assert.ok(L.attiva(f, 111) && L.attiva(f, 309) && !L.attiva(f, 310));
  assert.equal(L.dopoUccisione(f, "bruto", 300).finoA, 330);
  assert.equal(L.dopoUccisione(f, "bruto", 111).finoA, 311); // mai più di 10 secondi avanti
  const g = { q: 10, ultima: 0, finoA: 0 };
  assert.equal(L.colTempo(g, 100).q, 10);
  assert.equal(L.colTempo(g, 101).q, 6);
  assert.equal(L.colTempo({ ...g, q: 2 }, 101).q, 0);
  assert.ok(L.attiva(L.dopoUccisione(undefined, "boia", 5), 6));
});
prova("Discarica senza fine: 4 nemici alla prima, +1 a ondata fino a 12 (14 in più giocatori), Boia ogni 5", () => {
  assert.deepEqual(L.ondata(1), ["mutato", "mutato", "mutato", "mutato"]);
  for (let n = 1; n <= 40; n++) for (let g = 1; g <= 4; g++) {
    const o = L.ondata(n, g);
    assert.ok(o.length <= (g > 1 ? 14 : 12), `ondata ${n} in ${g}: ${o.length}`);
    assert.equal(o.filter((t) => t === "boia").length, n % 5 === 0 ? 1 : 0);
  }
  assert.equal(L.ondata(9).length, 12);
  for (const t of ["bruto", "strisciante", "sputatore", "mutato"]) assert.ok(L.ondata(9).includes(t), t);
  assert.equal(L.ondata(1, 2).length, 6);
});
prova("arena delle ondate: lontana dal sentiero, chiusa dai muri, nemici in piedi su terra libera, varco raggiungibile", () => {
  assert.equal(D.zona(D.ONDE.x, D.ONDE.z), "onde");
  assert.ok(D.progresso(D.ONDE.x, D.ONDE.z).d > 100);
  for (let g = 0; g < 72; g++) {
    const a = (g / 72) * Math.PI * 2;
    const q = [Math.round(D.ONDE.x + (D.ONDE.r + 2) * Math.cos(a)), Math.round(D.ONDE.z + (D.ONDE.r + 2) * Math.sin(a))];
    assert.equal(D.zona(...q), "muro");
    assert.ok(pavimento(...q) >= D.FONDO + 7);
  }
  for (let quanti = 4; quanti <= 14; quanti++) for (let k = 0; k < quanti; k++) for (const giro of [0, 0.3, 0.7]) {
    const p = D.postoOnda(k, quanti, giro);
    assert.equal(pavimento(p.x, p.z), D.FONDO, `posto ${k} di ${quanti} occupato`);
  }
  assert.ok(D.nelPortale({ x: D.PORTA_ONDE.x + 0.5, y: D.FONDO + 1, z: D.PORTA_ONDE.z + 0.5 }, D.PORTA_ONDE));
  assert.ok(!D.nelPortale(D.CENTRO_ONDE, D.PORTA_ONDE));
  for (let z = D.ONDE.z; z <= D.PORTA_ONDE.z; z++) assert.equal(pavimento(D.ONDE.x, z), D.FONDO);
});
prova("scena d'apertura: il Boia nasce dove la telecamera non lo vede e arriva a piedi dal vicolo", () => {
  const c = D.CAMERA_SCENA;
  for (const s of [D.S_BOIA_SCENA, D.S_BOIA_SCENA - 18]) {
    const b = D.stradaBoia(s);
    assert.ok(Math.hypot(b.x - c.x, b.z - c.z) > 26, `a ${s} è dentro la nebbia (24 blocchi)`);
  }
  // Dal punto di partenza vero, un muro copre la vista della testa e dei piedi.
  const b = D.stradaBoia(D.S_BOIA_SCENA);
  for (const alto of [0.2, 2.8]) {
    let coperto = false;
    for (let f = 0; f < 1; f += 0.005) if (D.cima(c.x + (b.x - c.x) * f, c.z + (b.z - c.z) * f) > c.y + (b.y + alto - c.y) * f) coperto = true;
    assert.ok(coperto, `la telecamera lo vede a ${alto} blocchi da terra`);
  }
  // Cammina senza salti, sempre sul sentiero, fino all'imbocco; in tutto la scena resta corta.
  let s = D.S_BOIA_SCENA;
  let prima = D.stradaBoia(s);
  let tick = 0;
  while (s > 0) {
    s = Math.max(0, s - D.passoBoiaScena(s));
    const q = D.stradaBoia(s);
    const passo = Math.hypot(q.x - prima.x, q.z - prima.z);
    assert.ok(passo < 0.6 && Math.abs(q.y - prima.y) <= 1, `salto a ${s}`);
    // Corre solo dove la nebbia (24 blocchi) lo nasconde.
    if (passo > 0.13) assert.ok(Math.hypot(prima.x - c.x, prima.z - c.z) > 26, `corre a ${s}, dove si vede`);
    assert.ok(D.eAperta(Math.floor(q.x), Math.floor(q.z)), `fuori dal sentiero a ${s}`);
    prima = q;
    tick++;
  }
  assert.ok(tick < 130, `${tick} tick nel vicolo`);
  assert.ok(Math.abs(prima.x - 0.5) < 0.01 && Math.abs(prima.z - 6.5) < 0.01);
  // Il colpo si guarda di lato: la telecamera sta nella radura, vicina, e niente copre il giocatore o il Boia.
  const t = D.CAMERA_COLPO;
  assert.ok(D.eAperta(Math.floor(t.x), Math.floor(t.z)) && t.y > D.cima(t.x, t.z) + 1, "la telecamera del colpo è dentro un blocco");
  for (const chi of [D.PARTENZA, { x: 0.5, y: D.cima(0.5, D.PARTENZA.z + 2), z: D.PARTENZA.z + 2 }]) {
    const dove = { x: chi.x, y: chi.y + 1, z: chi.z };
    assert.ok(Math.hypot(dove.x - t.x, dove.z - t.z) < 6, "troppo lontana dal colpo");
    for (let f = 0; f < 1; f += 0.01) assert.ok(D.cima(t.x + (dove.x - t.x) * f, t.z + (dove.z - t.z) * f) < t.y + (dove.y - t.y) * f, "qualcosa copre il colpo");
  }
  // Da lì i due stanno uno accanto all'altro, non uno dietro l'altro.
  const verso = (z) => Math.atan2(z - t.z, 0.5 - t.x);
  assert.ok(Math.abs(verso(D.PARTENZA.z) - verso(D.PARTENZA.z + 2)) > 0.3, "uno copre l'altro");
});
prova("Rifugio: si arriva a piedi a Custode, altare, Fucina, varco, manichini e cancello; il guscio è chiuso", () => {
  const visti = new Set(["0,-13"]);
  const coda = [[0, -13]];
  assert.ok(R.libera(Math.floor(R.ARRIVO.x), Math.floor(R.ARRIVO.z)));
  while (coda.length) {
    const [x, z] = coda.shift();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${x + dx},${z + dz}`;
      if (visti.has(k) || !R.libera(x + dx, z + dz)) continue;
      visti.add(k);
      coda.push([x + dx, z + dz]);
    }
  }
  const accanto = (x, z) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => visti.has(`${x + a},${z + b}`));
  const f = Math.floor;
  for (const [n, p] of Object.entries({ custode: R.POSTO_CUSTODE, altare: R.ALTARE, fucina: R.FUCINA, manichino1: R.POSTI_MANICHINI[0], manichino2: R.POSTI_MANICHINI[1], cartello: R.CARTELLO })) assert.ok(accanto(f(p.x), f(p.z)), `${n} non raggiungibile`);
  assert.ok(visti.has(`${R.VARCO.x},0`), "il varco non si raggiunge");
  assert.ok(accanto(0, R.CANCELLO.z), "il cancello non si raggiunge");
  assert.ok(R.nelVarcoOnde({ x: R.VARCO.x + 0.5, y: R.PIANO + 1, z: 0.5 }) && !R.nelVarcoOnde(R.ARRIVO));
  for (const k of visti) assert.ok(Math.hypot(...k.split(",").map(Number)) <= R.RAGGIO, `si esce dal guscio a ${k}`);
  for (const p of [R.POSTO_CUSTODE, ...R.POSTI_MANICHINI]) assert.ok(R.libera(f(p.x), f(p.z)));
  for (let x = -R.GUSCIO; x <= R.GUSCIO; x++) for (let z = -R.GUSCIO; z <= R.GUSCIO; z++) for (const p of R.colonnaRifugio(x, z)?.pezzi ?? []) assert.ok(p.da <= p.a, `pezzo rovesciato a ${x},${z}`);
});

// Regola 47: i corpi si colpiscono dove si vedono. Le rotazioni sono quelle del gioco (x e y negate).
const PACK = new URL("../../addon/", import.meta.url);
const leggi = (f) => JSON.parse(readFileSync(new URL(f, PACK), "utf8"));
function ruota([x, y, z], [px, py, pz], [gx, gy, gz]) {
  const [a, b, c] = [-gx, -gy, gz].map((g) => (g * Math.PI) / 180);
  [x, y, z] = [x - px, y - py, z - pz];
  [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
  [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
  return [x + px, y + py, z + pz];
}
// I centri dei cubi di un osso (in blocchi), con tutte le rotazioni fino alla radice.
function centri(file, id, osso) {
  const ossa = Object.fromEntries(leggi(file)["minecraft:geometry"].find((g) => g.description.identifier === id).bones.map((b) => [b.name, b]));
  return ossa[osso].cubes.map(({ origin, size }) => {
    let p = origin.map((o, i) => o + size[i] / 2);
    for (let b = ossa[osso]; b; b = ossa[b.parent]) p = ruota(p, b.pivot, b.rotation ?? [0, 0, 0]);
    return p.map((v) => (v / 16) * 1.1);
  });
}
prova("corpi a terra: petto, testa e gambe stanno dentro la zona che si colpisce", () => {
  const M = "resource_packs/eclissi_viola_rp/models/entity/";
  const corpi = [["cadavere_braccio", "scarto_0"], ["cadavere_braccio", "scarto_1"], ["cadavere_braccio", "scarto_2"], ["corpo_mutato", "mutato_corpo", "mutato"], ["corpo_mutato", "sputatore_corpo", "sputatore"], ["corpo_mutato", "strisciante_corpo", "strisciante"]];
  for (const [entita, id, file = id] of corpi) {
    const [zona] = leggi(`behavior_packs/eclissi_viola_bp/entities/${entita}.json`)["minecraft:entity"].components["minecraft:custom_hit_test"].hitboxes;
    for (const osso of ["body", "head", ...(id.startsWith("strisciante") ? [] : ["rightLeg", "leftLeg"])]) {
      const [x, y, z] = centri(`${M}${file}.geo.json`, `geometry.coop.${id}`, osso)[0];
      assert.ok(Math.abs(x) <= zona.width / 2 && Math.abs(z) <= zona.width / 2, `${id}: ${osso} a ${x.toFixed(2)}, ${z.toFixed(2)} dal centro, la zona arriva a ${zona.width / 2}`);
      assert.ok(y >= -0.1 && y <= zona.height, `${id}: ${osso} alto ${y.toFixed(2)}`);
    }
  }
});
prova("nessuno compare in una nuvola di fumo: il Boia boss è già al suo posto, nascosto dalla nebbia", () => {
  const S = new URL("behavior_packs/eclissi_viola_bp/scripts/", PACK);
  for (const f of readdirSync(S)) assert.ok(!readFileSync(new URL(f, S), "utf8").includes("huge_explosion"), `${f} usa ancora la nuvola`);
  assert.ok(D.PREPARA_BOIA > 24 + 6, "si mette al suo posto dove lo si vede (nebbia a 24 blocchi)");
  assert.ok(D.ARRIVO_ARENA <= 24 && D.ARRIVO_ARENA > D.ARENA.r, "si sveglia prima che si entri nell'arena, quando si comincia a vederlo");
});
prova("Rifugio: si vede tutto (luce) e i varchi accesi hanno il velo", () => {
  // La luce di un punto cala di 1 a blocco (contati lungo gli assi). Qui basta la più vicina, senza ostacoli.
  const f = Math.floor;
  const luce = (x, z) => Math.max(...R.LUCI.map(([lx, lz]) => 14 - Math.abs(lx - f(x)) - Math.abs(lz - f(z)) - 2));
  for (const [n, p] of Object.entries({ arrivo: R.ARRIVO, custode: R.POSTO_CUSTODE, altare: R.ALTARE, fucina: R.FUCINA, varco: R.VARCO, cancello: { x: 0, z: R.CANCELLO.z }, manichino1: R.POSTI_MANICHINI[0], manichino2: R.POSTI_MANICHINI[1], memoria: { x: 8, z: -8 } })) {
    assert.ok(luce(p.x, p.z) >= 8, `${n}: luce ${luce(p.x, p.z)}`);
  }
  for (const [x, z] of R.LUCI) assert.ok(R.colonnaRifugio(x, z).pezzi.every((p) => p.blocco === "minecraft:air" || p.a < R.PIANO + 4 || p.da > R.PIANO + 4), `la luce a ${x},${z} è dentro un blocco`);
  const veli = (c) => c.singoli.filter((s) => s.blocco === R.VELO).map((s) => s.y);
  for (const z of [-1, 0, 1]) assert.deepEqual(veli(R.colonnaRifugio(R.VARCO.x, z)), [1, 2, 3, 4, 5].map((k) => R.PIANO + k));
  for (const x of [-1, 0, 1]) assert.deepEqual(veli(D.colonna(D.PORTA_ONDE.x + x, D.PORTA_ONDE.z)), [1, 2, 3, 4, 5].map((k) => D.FONDO + k));
  assert.deepEqual(veli(D.colonna(D.PORTALE.x, D.PORTALE.z)), [], "il portale del Boia nasce spento");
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
