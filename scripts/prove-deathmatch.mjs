// Prove del Deathmatch fuori dal gioco (le lancia npm run verify): logica della partita, città in rovina simulata
// blocco per blocco, mappe fatte da voi (controllo, muri invisibili, punti di rinascita).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assegnaSquadre, puoAvviare, sonoAlleati, punteggi, inTesta, obiettivoRaggiunto, vincitoreCongelato, squadreInGioco, vincitorePerAbbandono, dopoUscita, dopoRientro, sceltaRinascita, tempo, dopoSparo, STATO, BOT, modoBot, REALISTICHE, COLPI_A_CLIC, prossimaRaffica } from "../addon/behavior_packs/deathmatch_bp/scripts/stati.js";
import { progettoCitta, LATO } from "../addon/behavior_packs/deathmatch_bp/scripts/citta.js";
import { areaDaAngoli, cambiaPunto, controllaMappa, dentro, facceMuri, mappaVuota, misure, normalizzaMappa, nuovoId, passabile, problemaArea, puntiRinascita, spezza, BLOCCHI_PER_RIEMPIMENTO } from "../addon/behavior_packs/deathmatch_bp/scripts/mappe.js";

// La città costruita in un mondo finto: una mappa x,y,z -> blocco, come farebbe fillBlocks.
function simulaCitta() {
  const p = progettoCitta(), mondo = new Map();
  const k = (x, y, z) => `${x},${y},${z}`;
  for (const o of p.ops)
    for (let x = o.da[0]; x <= o.a[0]; x++) for (let y = o.da[1]; y <= o.a[1]; y++) for (let z = o.da[2]; z <= o.a[2]; z++) mondo.set(k(x, y, z), o.blocco);
  return { p, tipo: (x, y, z) => mondo.get(k(x, y, z)) ?? "air" };
}
const citta = simulaCitta();

// Una mappa "costruita da voi" in un mondo finto: pavimento di pietra a y 0, un muro in mezzo.
function mondoFinto() {
  return (x, y, z) => {
    if (y < 0) return "minecraft:stone";
    if (y === 0) return x === 15 && z === 15 ? "minecraft:lava" : "minecraft:stone";
    if (x === 10 && y <= 3) return "minecraft:stone_bricks";
    return "minecraft:air";
  };
}
const mappaBuona = () => ({
  ...mappaVuota(),
  nome: "Prova",
  area: areaDaAngoli({ x: 0, y: 1, z: 0 }, { x: 20, y: 10, z: 20 }),
  rinascita: { blu: [{ x: 3, y: 1, z: 3 }, { x: 3, y: 1, z: 6 }], rossi: [{ x: 17, y: 1, z: 17 }, { x: 17, y: 1, z: 14 }], tutti: [] },
});

// Il colpo col calcio: esegue fotogramma per fotogramma le righe vere di player.entity.json (Molang -> JavaScript) che lo decidono.
// Ogni fotogramma: { mano: oggetto in mano ("" = vuota), braccio: attack_time dato dal gioco, attesa: secondi di cooldown,
// segnale: lo script dice che è un colpo (Menù "_calcio" nella barra) }.
// Dà per ogni fotogramma { calcio: l'animazione si vede, pugno: si vede il braccio che colpisce }.
const FILE_GIOCATORE = new URL("../addon/resource_packs/deathmatch_rp/entity/player.entity.json", import.meta.url);
const MENU_CALCIO = "coop:dm_menu_calcio";
function simulaCalcio(fotogrammi) {
  const { initialize, pre_animation } = JSON.parse(readFileSync(FILE_GIOCATORE, "utf8"))["minecraft:client_entity"].description.scripts;
  // solo le variabili che servono al colpo e alla ricarica (dm_c* e dm_w*), più attack_time
  const righe = (elenco) => elenco.filter((r) => /^variable\.(dm_c[a-z]+|dm_w[a-z]+\d?|dm_uso|dm_segnale|dm_fucile|dm_mirato|attack_time) = /.test(r) && !/math\.hermite/.test(r)).map((r) => r.replace(/\bvariable\./g, "v."));
  const v = {}, q = { life_time: 0, delta_time: 0.02, barra: "coop:dm_menu" };
  const query = {
    get life_time() { return q.life_time; },
    get delta_time() { return q.delta_time; },
    is_item_name_any: (posto, n, ...nomi) => (nomi.includes(posto === "slot.hotbar" ? (n === 8 ? q.barra : "") : q.mano) ? 1 : 0),
    is_item_equipped: () => (q.mano ? 1 : 0),
    cooldown_time_remaining: () => q.attesa,
  };
  const math = { clamp: (x, a, b) => Math.min(b, Math.max(a, x)), min: Math.min, max: Math.max, mod: (x, y) => x % y };
  const esegui = (elenco) => new Function("v", "query", "math", elenco.join("\n"))(v, query, math);
  esegui(righe(initialize));
  return fotogrammi.map(({ mano, braccio = 0, attesa = 0, segnale = false }) => {
    q.life_time += q.delta_time;
    Object.assign(q, { mano, attesa, barra: segnale ? MENU_CALCIO : "coop:dm_menu" });
    v.attack_time = braccio;
    esegui(righe(pre_animation));
    return { calcio: mano !== "" && v.dm_ct < 0.5, pugno: v.attack_time > 0, vista: v.dm_wvista, mirato: Boolean(v.dm_mirato) };
  });
}
// Il giocatore disegnato nei menu (inventario, pausa: variable.is_paperdoll). Lì chiedere che oggetto ha in mano o quanto manca
// alla ricarica dà errore, e Minecraft scrive nel registro circa 28 KB per ogni domanda, a ogni fotogramma (4 GB in mezz'ora il 20/12).
// Esegue tutte le formule del Deathmatch come nel menu e dà quelle che fanno una di queste domande.
function domandeNelMenu() {
  const { pre_animation } = JSON.parse(readFileSync(FILE_GIOCATORE, "utf8"))["minecraft:client_entity"].description.scripts;
  const colpevoli = new Set();
  let formula = "";
  // Ogni altra domanda vale 1, così si passa anche dove di solito ci si ferma prima (es. query.is_using_item && ...).
  const query = new Proxy({}, { get: (_, nome) => Object.assign(() => (/^(is_item_name_any|cooldown_time_remaining)$/.test(nome) ? (colpevoli.add(formula), 0) : 1), { valueOf: () => 1 }) });
  const math = new Proxy({}, { get: (_, nome) => (...a) => Math[nome]?.(...a) ?? 0 });
  const v = { is_paperdoll: 1 };
  for (const riga of pre_animation.filter((r) => /^variable\.dm_/.test(r))) {
    formula = riga.slice("variable.".length).split(" ")[0];
    new Function("v", "query", "math", riga.replace(/\bvariable\./g, "v."))(v, query, math);
  }
  return [...colpevoli];
}
// Il braccio di Minecraft: 0,3 secondi da 0 a 1 (15 fotogrammi a 50 al secondo), poi fermo.
const fotogrammi = (n, f) => Array.from({ length: n }, (_, i) => ({ mano: "coop:dm_assalto", braccio: i < 15 ? (i + 1) / 16 : 0, ...f(i) }));
const fermo = (mano, n = 20) => Array.from({ length: n }, () => ({ mano }));

const controlli = [
  ["stati", () => STATO.LOBBY === "LOBBY" && STATO.ACTIVE_MATCH === "ACTIVE_MATCH" && !("CLASS_SELECTION" in STATO)],
  ["coda: almeno 2, tutti nella hub, Avvia ora", () =>
    puoAvviare(["a", "b"], ["a", "b"]) && !puoAvviare(["a"], ["a"]) && !puoAvviare(["a", "b"], ["a", "b", "c"]) && puoAvviare(["a", "b"], ["a", "b", "c"], false, true) && !puoAvviare(["a", "a"], ["a"]) && !puoAvviare(["a", "b"], ["a", "b"], true)],
  ["squadre equilibrate e tutti contro tutti", () => {
    const sq = assegnaSquadre([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }, { id: "e" }]).map((g) => g.team);
    const tu = assegnaSquadre([{ id: "a" }, { id: "b" }], "tutti").map((g) => g.team);
    return sq.join() === "blu,rossi,blu,rossi,blu" && tu.join() === "solo_a,solo_b" && sonoAlleati("blu", "blu") && !sonoAlleati("solo_a", "solo_b") && !sonoAlleati(undefined, undefined);
  }],
  ["punteggi, chi è in testa, obiettivo", () => {
    const g = [{ team: "blu", kills: 4 }, { team: "blu", kills: 3 }, { team: "rossi", kills: 6 }];
    return punteggi(g).get("blu") === 7 && inTesta(g) === "blu" && obiettivoRaggiunto(g, "squadre", 7) === "blu" && obiettivoRaggiunto(g, "squadre", 8) === undefined && inTesta([{ team: "blu", kills: 1 }, { team: "rossi", kills: 1 }]) === "pareggio" && punteggi([], "squadre").get("rossi") === 0;
  }],
  ["la partita continua solo con avversari", () =>
    squadreInGioco([{ team: "blu" }, { team: "rossi" }]) && !squadreInGioco([{ team: "blu" }, { team: "blu" }]) && squadreInGioco([{ team: "solo_a" }, { team: "solo_b" }], "tutti") && !squadreInGioco([{ team: "solo_a" }], "tutti")],
  ["uscita: punteggio conservato, chi resta vince per abbandono, rientro in squadra", () => {
    // Blu vince 10-0, poi tutti i Blu escono: restano solo Rossi, che vincono per abbandono
    // ma la tabella resta 10-0 (niente vittoria ricalcolata dal punteggio dei rimasti).
    let g = [
      { id: "a", team: "blu", kills: 6, presente: true },
      { id: "b", team: "blu", kills: 4, presente: true },
      { id: "c", team: "rossi", kills: 0, presente: true },
    ];
    let esito = dopoUscita(g, "a", "squadre");
    assert.equal(esito.continua, true, "con un Blu presente la partita continua");
    assert.equal(punteggi(esito.giocatori, "squadre").get("blu"), 10, "le eliminazioni di chi esce restano nel punteggio");
    esito = dopoUscita(esito.giocatori, "b", "squadre");
    assert.equal(esito.continua, false);
    assert.equal(esito.vincitore, "rossi", "vince chi resta, deciso esplicitamente");
    assert.equal(punteggi(esito.giocatori, "squadre").get("blu"), 10, "tabella vera anche a fine per abbandono");
    // Rientro con lo stesso id: torna presente nella sua squadra, punteggio conservato.
    g = dopoRientro(esito.giocatori, "a");
    assert.equal(g.find((x) => x.id === "a").presente, true);
    assert.equal(g.find((x) => x.id === "a").kills, 6);
    assert.equal(squadreInGioco(g, "squadre"), true);
    // Tutti contro tutti: esce il primo in classifica, resta uno solo e vince lui per abbandono.
    const tu = dopoUscita(
      [
        { id: "a", team: "solo_a", kills: 9, presente: true },
        { id: "b", team: "solo_b", kills: 1, presente: true },
      ],
      "a",
      "tutti",
    );
    assert.equal(tu.continua, false);
    assert.equal(tu.vincitore, "solo_b");
    assert.equal(punteggi(tu.giocatori, "tutti").get("solo_a"), 9, "punteggio di chi è uscito conservato anche a tutti contro tutti");
    assert.equal(vincitorePerAbbandono([{ team: "blu", presente: false }, { team: "rossi", presente: false }], "squadre"), undefined, "se non resta nessuno non vince nessuno");
    return true;
  }],
  ["obiettivo congelato: le eliminazioni dopo non cambiano il vincitore", () => {
    // Obiettivo 20, punteggio 19-19: un Blu elimina un Rosso (20-19) e il vincitore si congela;
    // un Rosso elimina subito dopo (20-20) ma il vincitore resta Blu, niente pareggio.
    const g = [
      { id: "a", team: "blu", kills: 20 },
      { id: "b", team: "rossi", kills: 19 },
    ];
    const deciso = vincitoreCongelato(g, "squadre", 20, undefined);
    assert.equal(deciso, "blu");
    g[1].kills = 21;
    assert.equal(vincitoreCongelato(g, "squadre", 20, deciso), "blu", "il vincitore deciso non cambia");
    assert.equal(vincitoreCongelato([{ team: "blu", kills: 3 }, { team: "rossi", kills: 3 }], "squadre", 20, undefined), undefined, "sotto obiettivo nessun vincitore");
    return true;
  }],
  ["rinascita lontano dai nemici", () => {
    const punti = [{ x: 0, y: 0, z: 0 }, { x: 50, y: 0, z: 0 }];
    return sceltaRinascita(punti, [{ x: 5, y: 0, z: 0 }]) === punti[1] && sceltaRinascita(punti, []) === punti[0] && sceltaRinascita([], []) === undefined;
  }],
  ["colpo col calcio: parte col segnale dello script (sinistro), mai dal braccio che si muove (Q)", () => {
    for (const arma of ["coop:dm_assalto", "coop:dm_semiauto", "coop:dm_precisione"]) {
      const conta = (f, cosa = "calcio") => simulaCalcio([...fermo(arma), ...f]).filter((x) => x[cosa]).length;
      const colpo = fotogrammi(40, (i) => ({ mano: arma, segnale: i >= 5 && i < 15 })); // il segnale arriva un po' dopo il clic
      assert.ok(conta(colpo) >= 24, `${arma}: il sinistro colpisce`);
      assert.ok(conta([...colpo, ...colpo]) >= 48, `${arma}: due colpi di fila`);
      // Q: il braccio si muove come in un colpo. La mano può restare piena (vuota: 0) o svuotarsi; la ricarica può partire o no
      // (caricatore pieno, fucile di precisione). In nessun caso si deve vedere il colpo.
      for (const vuota of [0, 1, 5, 14, 20])
        for (const ricarica of [0, 2.4]) {
          const q = fotogrammi(60, (i) => ({ mano: i < vuota ? "" : arma, attesa: !ricarica || i < vuota + 3 ? 0 : ricarica - i * 0.02 }));
          assert.equal(conta(q), 0, `${arma}: Q non è un colpo (mano vuota per ${vuota} fotogrammi, ricarica ${ricarica})`);
          assert.equal(conta(q, "pugno"), 0, `${arma}: Q non fa vedere il pugno (mano vuota per ${vuota} fotogrammi)`);
        }
    }
    // Il pugno a mano vuota resta, se non si aveva appena un'arma.
    assert.ok(simulaCalcio(fotogrammi(20, () => ({ mano: "" }))).some((x) => x.pugno), "pugno a mano vuota");
    return true;
  }],
  ["pulsanti del telefono: toccando Spara il mirino resta aperto", () => {
    for (const arma of ["assalto", "semiauto", "precisione"]) {
      const tocco = (inMano) => simulaCalcio([...fermo(`coop:dm_${arma}_mira`, 40), ...fermo(inMano, 5), ...fermo(`coop:dm_${arma}_mira`, 5)]).slice(40);
      const aperto = (f) => (arma === "precisione" ? f.every((x) => x.mirato) : f.every((x) => x.vista === 1));
      assert.ok(aperto(tocco(`coop:dm_${arma}_mira_tasto`)), `${arma}: con la copia la mira resta`);
      assert.ok(!aperto(tocco("")), `${arma}: con la casella vuota la mira si chiudeva (il difetto di prima)`);
    }
    return true;
  }],
  ["giocatore disegnato nei menu: nessuna domanda sugli oggetti in mano (riempirebbe il registro di errori)", () => {
    assert.deepEqual(domandeNelMenu(), [], "formule da proteggere con variable.is_paperdoll");
    return true;
  }],
  ["bot: avanza finché è lontano o non vede, da vicino si sposta; la forza di ogni colpo è quella delle armi", () =>
    modoBot(false, 5) === "insegui" && modoBot(true, 25) === "insegui" && modoBot(true, 10) === "combatti" && BOT.vicino < BOT.portata && BOT.danno === REALISTICHE.assalto.danno],
  ["Fucile d'assalto: cliccando di continuo, mezzo secondo tra una raffica e l'altra", () => {
    const { ogni } = REALISTICHE.assalto, inizi = [];
    for (let ora = 0, pausa = 0; ora < 100; ora++) if (ora >= pausa) inizi.push(ora), (pausa = prossimaRaffica(ora, ogni));
    return inizi.length > 3 && inizi.slice(1).every((t, i) => t - (inizi[i] + (COLPI_A_CLIC - 1) * ogni) === 10);
  }],
  ["tempo e caricatore", () => tempo(65) === "1:05" && dopoSparo(2, 6).colpi === 1 && !dopoSparo(2, 6).ricarica && dopoSparo(1, 6).ricarica],
  ["città: tutti i punti di rinascita liberi e sul pavimento", () => {
    const { p, tipo } = citta, male = [];
    for (const [team, punti] of Object.entries(p.rinascita))
      for (const [x, y, z] of punti) if (!passabile(tipo(x, y, z)) || !passabile(tipo(x, y + 1, z)) || passabile(tipo(x, y - 1, z))) male.push(`${team} ${x},${y},${z}`);
    assert.deepEqual(male, []);
    return p.rinascita.blu.length >= 2 && p.rinascita.rossi.length >= 2 && p.rinascita.tutti.length >= 4;
  }],
  ["città: blocchi di controllo, soffitto e mura invisibili", () => {
    const { p, tipo } = citta;
    for (const c of p.controlli) assert.equal(tipo(...c.pos), c.blocco, `controllo a ${c.pos}`);
    for (let i = 0; i < LATO; i += 9) assert.equal(tipo(i, 27, 40), "barrier", `soffitto a ${i},27,40`);
    return tipo(0, 20, 30) === "barrier" && tipo(LATO - 1, 20, 30) === "barrier";
  }],
  ["città: le due metà sono uguali girate (nessuna squadra avvantaggiata)", () => {
    const { tipo } = citta, M = LATO - 1;
    let diverse = 0;
    for (let x = 0; x < LATO; x++) for (let z = 0; z < LATO; z++) for (const y of [1, 2, 6, 11]) if (tipo(x, y, z) !== tipo(M - x, y, M - z)) diverse++;
    assert.equal(diverse, 0, `${diverse} caselle non simmetriche (il pavimento, con le strisce delle strade, non conta)`);
    return true;
  }],
  ["mappe vostre: area da due angoli e limiti", () => {
    const a = areaDaAngoli({ x: 10, y: 5, z: -3 }, { x: -2, y: 1, z: 7 });
    return a.min.x === -2 && a.max.z === 7 && misure(a).x === 13 && !problemaArea(a) && /massimo 128/.test(problemaArea(areaDaAngoli({ x: 0, y: 0, z: 0 }, { x: 200, y: 10, z: 10 }))) && /almeno/.test(problemaArea(areaDaAngoli({ x: 0, y: 0, z: 0 }, { x: 3, y: 10, z: 3 }))) && Boolean(problemaArea(null));
  }],
  ["mappe vostre: toccare un punto lo aggiunge, ritoccarlo lo toglie", () => {
    const uno = cambiaPunto([], { x: 1.7, y: 2, z: 3 });
    const due = cambiaPunto(uno.lista, { x: 2, y: 2, z: 3 });
    return uno.aggiunto && uno.lista[0].x === 1 && !due.aggiunto && due.lista.length === 0;
  }],
  ["mappe vostre: Controlla trova gli errori", () => {
    const tipo = mondoFinto();
    assert.deepEqual(controllaMappa(mappaBuona(), tipo).errori, []);
    const m = mappaBuona();
    m.nome = "";
    m.rinascita.blu = [{ x: 3, y: 1, z: 3 }, { x: 30, y: 1, z: 3 }]; // il secondo è fuori dall'area
    m.rinascita.rossi = [{ x: 10, y: 1, z: 12 }]; // dentro il muro, e ne manca uno
    m.rinascita.tutti = [{ x: 15, y: 1, z: 15 }, { x: 5, y: 4, z: 5 }]; // sulla lava; in aria
    const e = controllaMappa(m, tipo).errori.map((x) => x.testo).join("\n");
    for (const atteso of ["manca il nome", "almeno 2 punti di rinascita Rossi", "fuori dall'area", "dentro un blocco", "fa male", "non c'è il pavimento"]) assert.match(e, new RegExp(atteso), `manca l'errore "${atteso}" in:\n${e}`);
    return true;
  }],
  ["mappe vostre: tutti contro tutti usa anche i punti delle squadre se sono pochi", () => {
    const m = mappaBuona();
    return puntiRinascita(m, "tutti").length === 4 && puntiRinascita(m, "squadre", "rossi").length === 2;
  }],
  ["mappe vostre: muri invisibili su 4 lati e soffitto, senza sovrapposizioni, e mai dentro l'area", () => {
    const area = areaDaAngoli({ x: 0, y: 1, z: 0 }, { x: 20, y: 10, z: 30 }), viste = new Set();
    for (const f of facceMuri(area))
      for (let x = f.da[0]; x <= f.a[0]; x++) for (let y = f.da[1]; y <= f.a[1]; y++) for (let z = f.da[2]; z <= f.a[2]; z++) {
        const k = `${x},${y},${z}`;
        assert.ok(!viste.has(k), `muro doppio a ${k}`);
        viste.add(k);
        assert.ok(!dentro(area, { x, y: y - 1, z }) || y === area.max.y, `muro dentro l'area a ${k}`);
      }
    const m = misure(area);
    const attese = 2 * m.y * m.z + 2 * m.y * (m.x - 2) + (m.x - 2) * (m.z - 2);
    return viste.size === attese;
  }],
  ["riempimenti a pezzi non troppo grandi", () => {
    const pezzi = spezza({ da: [0, 0, 0], a: [127, 63, 127], blocco: "air" });
    let totale = 0;
    for (const p of pezzi) {
      const v = (p.a[0] - p.da[0] + 1) * (p.a[1] - p.da[1] + 1) * (p.a[2] - p.da[2] + 1);
      assert.ok(v <= BLOCCHI_PER_RIEMPIMENTO);
      totale += v;
    }
    return totale === 128 * 64 * 128 && pezzi.every((p) => p.blocco === "air");
  }],
  ["mappe vostre: dati rovinati non bloccano", () => {
    const n = normalizzaMappa({ nome: 5, area: { min: { x: 1, y: 2, z: 3 }, max: { x: "a" } }, rinascita: { blu: [{ x: 1, y: 1, z: 1 }, null] } });
    return n.nome === "5" && n.area === null && n.rinascita.blu.length === 1 && n.rinascita.rossi.length === 0 && normalizzaMappa(null) === undefined && nuovoId(["m1", "m3"]) === "m2";
  }],
];

let errori = 0;
for (const [nome, controlla] of controlli) {
  try {
    assert.equal(controlla(), true);
    console.log(`PASS ${nome}`);
  } catch (errore) {
    errori++;
    console.error(`FAIL ${nome}: ${errore.message}`);
  }
}
if (errori) process.exitCode = 1;
