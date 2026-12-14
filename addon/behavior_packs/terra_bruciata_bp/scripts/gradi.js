// Terra Bruciata, regole 14-21: gradi delle stanze, ricette delle fabbriche, kit, pistole, serbatoio, estrattore.
// Regole pure (senza @minecraft/server), provate da sole. I nomi degli oggetti sono senza "coop:".

export const MAX_GRADO = 6; // regola 37 (10/12): 6 gradi per tutto
// Un valore per grado (1…6); fuori dai limiti vale il più vicino.
const perGrado = (valori) => (g) => valori[Math.max(1, Math.min(valori.length, g ?? 1)) - 1];
const G = [1, 2, 3, 4, 5, 6];

// Regola 38: i valori dei gradi 1-6.
export const rottamiPerPezzo = perGrado([3, 2, 2, 2, 1, 1]);
export const capienza = (g) => 200 * Math.max(1, Math.min(6, g ?? 1)); // serbatoio: 200 … 1200 litri
export const pezziRiparaPickup = perGrado([4, 2, 2, 2, 1, 1]);
export const proiettiliAlGiorno = perGrado([0, 6, 12, 18, 24, 32]);
export const pianteSerra = perGrado([0, 6, 10, 14, 18, 24]); // ogni 15 secondi crescono di un passo
export const galline = perGrado([2, 3, 3, 4, 5, 6]);
export const mucche = perGrado([1, 2, 2, 3, 3, 4]);
export const tanicheAlGiorno = perGrado([1 / 3, 1, 2, 3, 4, 6]); // estrattore
export const bariliAlGiorno = (g) => (g >= 3 ? 1 : 0); // estrattore, regola 39
// Regola 77 (11/12): l'infermiere cura ogni secondo: 1 cuore ai gradi 1-2, 1 e mezzo ai 3-4, 2 cuori ai 5-6.
export const curaInfermiere = (g) => 2 + Math.floor((Math.max(1, Math.min(6, g ?? 1)) - 1) / 2); // punti vita al secondo
export const infermiereTogliMali = (g) => g >= 4; // veleno, fame, debolezza, lentezza
// Accesso: cosa si ha in tasca rinascendo, e quanti secondi di Resistenza.
export const rinascita = (g) => ({
  bende: g >= 4 ? 4 : g >= 2 ? 2 : 0,
  cibo_scatola: g >= 3 ? 2 : 0,
  resistenza: g >= 6 ? 60 : g >= 5 ? 30 : 0,
});
export const garageRiparaDaSolo = (g) => g >= 4; // +5 salute ogni 10 secondi al pick-up nella sala
export const officinaRiparaGratis = (g) => g >= 5;
export const riparaFabbrica = (g) => (g >= 3 ? { rottami: 1 } : { rottami: 2 });
export const scontoRicette = (g) => g >= 4; // un quarto in meno, arrotondato per eccesso
export const proiettiliPerRicetta = (g) => (g >= 5 ? 12 : 6);
// Una ricetta della fabbrica al grado g: dal 4 costa un quarto in meno (per eccesso), dal 5 i Proiettili escono 12.
export function ricettaAlGrado(r, g) {
  const costo = scontoRicette(g) ? Object.fromEntries(Object.entries(r.costo).map(([k, n]) => [k, Math.ceil(n * 0.75)])) : r.costo;
  return { ...r, costo, quanti: r.id === "proiettili" ? proiettiliPerRicetta(g) : r.quanti };
}

const testoRinascita = (g) => {
  const r = rinascita(g), cosa = [r.bende && `${r.bende} Bende`, r.cibo_scatola && `${r.cibo_scatola} Cibo in scatola`].filter(Boolean);
  return `Si rinasce qui${cosa.length ? ` con ${cosa.join(" e ")}` : ""}${r.resistenza ? `, più Resistenza per ${r.resistenza} secondi` : ""}.`;
};
// Regola 45: al grado g la fabbrica potenzia fino al livello g (nomi delle linee più sotto: si leggono quando serve).
const testoFabbrica = (g, armi) =>
  [
    armi ? "Crea e ripara armi e proiettili" : "Crea e ripara le armature",
    g >= 2 && `Potenzia fino al livello ${g} (${armi ? `${NOMI[LINEE.mischia.livelli[g - 1]]}, ${NOMI[LINEE.pistole.livelli[g - 1]]}` : NOMI_MATERIALI[MATERIALI_ARMATURA[g - 1]]})`,
    g >= 3 && "riparare costa 1 Rottame",
    g >= 4 && "ricette un quarto in meno",
    g >= 5 && armi && "12 Proiettili per ricetta",
  ].filter(Boolean).join("; ") + ".";
// Effetti dei gradi (uno per grado) e costo per salire al grado 2 (dal 3 in su × MOLTIPLICATORI).
export const GRADI = {
  accesso: { effetti: G.map(testoRinascita), costo: { rottami: 6, crediti_aurora: 4 } },
  garage: {
    effetti: G.map((g) => `Serbatoio da ${capienza(g)} litri; riparare il pick-up costa ${pezziRiparaPickup(g)} Pezzi${garageRiparaDaSolo(g) ? "; il pick-up nella sala si ripara da solo" : ""}.`),
    costo: { rottami: 10, pezzi_ricambio: 2 },
  },
  officina: { effetti: G.map((g) => `${rottamiPerPezzo(g)} Rottami = 1 Pezzo di ricambio${g >= 3 ? "; monta paraurti e spuntoni (con i progetti)" : g >= 2 ? "; monta il paraurti (con il progetto)" : ""}${officinaRiparaGratis(g) ? "; ripara gli attrezzi gratis" : ""}.`), costo: { rottami: 8, crediti_aurora: 6 } },
  armeria: { effetti: G.map((g) => (g === 1 ? "Il kit, una volta a testa." : `Il kit, più ${proiettiliAlGiorno(g)} Proiettili al giorno a testa dalla rastrelliera.`)), costo: { rottami: 8, crediti_aurora: 8 } },
  fabbrica_armi: { effetti: [], costo: { rottami: 12, pezzi_ricambio: 3 } },
  fabbrica_armature: { effetti: [], costo: { rottami: 12, pezzi_ricambio: 3 } },
  infermeria: {
    effetti: G.map((g) => `L'infermiere cura ${curaInfermiere(g) / 2} ${curaInfermiere(g) === 2 ? "cuore" : "cuori"} al secondo${infermiereTogliMali(g) ? " e toglie veleno, fame, debolezza e lentezza" : ""}.`),
    costo: { bende: 4, pezzi_ricambio: 2, crediti_aurora: 6 },
  },
  serra: { effetti: G.map((g) => (g === 1 ? "Le piante crescono piano." : `${pianteSerra(g)} piante crescono di un passo ogni 15 secondi.`)), costo: { rottami: 6, crediti_aurora: 4 } },
  animali: { effetti: G.map((g) => `${galline(g)} galline e ${mucche(g)} ${mucche(g) === 1 ? "mucca" : "mucche"}.`), costo: { rottami: 6, cibo_scatola: 4 } },
  estrattore: {
    effetti: G.map((g) => (g === 1 ? "1 Tanica di benzina ogni 3 giorni." : `${tanicheAlGiorno(g)} ${tanicheAlGiorno(g) === 1 ? "Tanica" : "Taniche"} di benzina al giorno${bariliAlGiorno(g) ? `, più ${bariliAlGiorno(g)} Barile di petrolio accanto alla cassa` : ""}.`)),
    costo: { rottami: 8, pezzi_ricambio: 4 },
  },
};

// Costo per salire al grado g = costo base × 1, 2, 3, 5, 8 (g = 2…6).
export const MOLTIPLICATORI = { 2: 1, 3: 2, 4: 3, 5: 5, 6: 8 };
GRADI.pickup = {
  effetti: G.map((g) => `Velocità ${9 + 3 * g} blocchi/s, salute ${50 + 10 * g}, benzina ${80 + 20 * g} L.`),
  costo: { rottami: 10, pezzi_ricambio: 4 },
};
export const maxGrado = () => MAX_GRADO;
// Quanto costa salire al grado `nuovo`.
export function costoGrado(id, nuovo) {
  const m = MOLTIPLICATORI[nuovo] ?? 1;
  return Object.fromEntries(Object.entries(GRADI[id]?.costo ?? {}).map(([k, n]) => [k, n * m]));
}

// Nomi da mostrare nei menu.
export const NOMI = {
  tubo_ferro: "Tubo di ferro", tubo_chiodato: "Tubo chiodato", pistola_arrugginita: "Pistola arrugginita", pistola_revisionata: "Pistola revisionata",
  proiettili: "Proiettili", crediti_aurora: "Crediti Aurora", rottami: "Rottami", pezzi_ricambio: "Pezzi di ricambio", tanica_benzina: "Tanica di benzina",
  bende: "Bende", cibo_scatola: "Cibo in scatola", progetto_paraurti: "Progetto: paraurti", progetto_spuntoni: "Progetto: spuntoni",
  fortuna_elmo: "Elmo di fortuna", fortuna_corpetto: "Corpetto di fortuna", fortuna_gambali: "Gambali di fortuna", fortuna_stivali: "Stivali di fortuna",
  rinforzata_elmo: "Elmo rinforzato", rinforzata_corpetto: "Corpetto rinforzato", rinforzata_gambali: "Gambali rinforzati", rinforzata_stivali: "Stivali rinforzati",
  // Regola 45: i livelli 3-6.
  mazza: "Mazza da cantiere", machete: "Machete", ascia_pompiere: "Ascia da pompiere", lama_dentata: "Lama dentata",
  revolver: "Revolver", carabina: "Carabina", fucile_caccia: "Fucile da caccia", fucile_aurora: "Fucile Aurora",
};
export const PEZZI_ARMATURA = ["elmo", "corpetto", "gambali", "stivali"];
// Regola 45: sei livelli per ogni linea. Il livello n si ottiene con Potenzia dal livello n-1, con la fabbrica
// almeno al grado n.
export const MATERIALI_ARMATURA = ["fortuna", "rinforzata", "lamiera", "antisommossa", "militare", "aurora"];
export const NOMI_MATERIALI = {
  fortuna: "Armatura di fortuna", rinforzata: "Armatura rinforzata", lamiera: "Armatura di lamiera",
  antisommossa: "Armatura antisommossa", militare: "Armatura militare", aurora: "Armatura Aurora",
};
const SUFFISSI = { lamiera: ["di lamiera", "di lamiera", "di lamiera", "di lamiera"], antisommossa: ["antisommossa", "antisommossa", "antisommossa", "antisommossa"], militare: ["militare", "militare", "militari", "militari"], aurora: ["Aurora", "Aurora", "Aurora", "Aurora"] };
for (const [m, suf] of Object.entries(SUFFISSI)) PEZZI_ARMATURA.forEach((p, i) => (NOMI[`${m}_${p}`] = `${p[0].toUpperCase()}${p.slice(1)} ${suf[i]}`));
export const LINEE = {
  mischia: { fabbrica: "fabbrica_armi", livelli: ["tubo_ferro", "tubo_chiodato", "mazza", "machete", "ascia_pompiere", "lama_dentata"] },
  pistole: { fabbrica: "fabbrica_armi", livelli: ["pistola_arrugginita", "pistola_revisionata", "revolver", "carabina", "fucile_caccia", "fucile_aurora"] },
  ...Object.fromEntries(PEZZI_ARMATURA.map((p) => [`armatura_${p}`, { fabbrica: "fabbrica_armature", livelli: MATERIALI_ARMATURA.map((m) => `${m}_${p}`) }])),
};
GRADI.fabbrica_armi.effetti = G.map((g) => testoFabbrica(g, true));
GRADI.fabbrica_armature.effetti = G.map((g) => testoFabbrica(g, false));
// Danno delle armi da mischia per livello (la durata è nei file degli oggetti, disegna-oggetti.mjs).
export const DANNO_MISCHIA = [5, 7, 8, 9, 10, 12];
export const COSTO_POTENZIA = { rottami: 3, pezzi_ricambio: 1 };
// Linea e livello (1-6) di un oggetto, o undefined.
export function livelloDi(id) {
  for (const [linea, l] of Object.entries(LINEE)) {
    const i = l.livelli.indexOf(id);
    if (i >= 0) return { linea, livello: i + 1, fabbrica: l.fabbrica };
  }
  return undefined;
}

// Regola 18: cosa si crea nelle fabbriche (sempre al grado 1 degli oggetti).
export const RICETTE = {
  fabbrica_armi: [
    { id: "tubo_ferro", quanti: 1, costo: { rottami: 4 } },
    { id: "pistola_arrugginita", quanti: 1, costo: { rottami: 6, pezzi_ricambio: 2 } },
    { id: "proiettili", quanti: 6, costo: { rottami: 2 } },
  ],
  fabbrica_armature: [
    { id: "fortuna_elmo", quanti: 1, costo: { rottami: 3 } },
    { id: "fortuna_corpetto", quanti: 1, costo: { rottami: 5 } },
    { id: "fortuna_gambali", quanti: 1, costo: { rottami: 4 } },
    { id: "fortuna_stivali", quanti: 1, costo: { rottami: 2 } },
  ],
};
// Potenzia: id -> { fabbrica, in, livello, costo } (costo (3 Rottami + 1 Pezzo) × 1, 2, 3, 5, 8 per i livelli 2-6).
export const POTENZIA = Object.fromEntries(
  Object.values(LINEE).flatMap((l) =>
    l.livelli.slice(0, -1).map((id, i) => [id, { fabbrica: l.fabbrica, in: l.livelli[i + 1], livello: i + 2, costo: Object.fromEntries(Object.entries(COSTO_POTENZIA).map(([k, n]) => [k, n * MOLTIPLICATORI[i + 2]])) }]),
  ),
);
// Si può potenziare l'oggetto `id` in questa fabbrica, con la fabbrica al grado `g`? { ok, perche, p }.
export function esitoPotenzia(id, fabbrica, g) {
  const l = livelloDi(id);
  if (!l || l.fabbrica !== fabbrica) return { ok: false, perche: "oggetto" };
  const p = POTENZIA[id];
  if (!p) return { ok: false, perche: "massimo" };
  if (g < p.livello) return { ok: false, perche: "grado", p };
  return { ok: true, p };
}
// Ripara: rottami per tornare a durata piena. Cosa ripara ogni fabbrica.
export const COSTO_RIPARA = { rottami: 2 };
export const riparaQui = (fabbrica, id) => livelloDi(id)?.fabbrica === fabbrica;

// Regola 15: il kit dell'Armeria.
export const KIT = [
  { id: "tubo_ferro", quanti: 1 },
  { id: "pistola_arrugginita", quanti: 1 },
  { id: "proiettili", quanti: 12 },
  ...PEZZI_ARMATURA.map((p) => ({ id: `fortuna_${p}`, quanti: 1 })),
];

// Regola 16: pistole. Danno, e se si inceppa (caso in [0, 1)).
// Regola 45: Revolver 10, Carabina 12 (portata 40), Fucile da caccia 14 (48), Fucile Aurora 16 (64).
// Regola 66 (11/12, Nexor: "non devono sparare tutte allo stesso modo"): ogni arma ha cadenza (tick tra due spari),
// danno per colpo, pallini per sparo, raffica, dispersione (gradi), portata, quanti nemici attraversa e il suo suono.
// La potenza al secondo cresce con il livello (prova "armi_da_fuoco"). Valori scelti da Claude, da confermare.
export const PISTOLE = {
  pistola_arrugginita: { danno: 5, cadenza: 14, pallini: 1, raffica: 1, dispersione: 3, portata: 24, attraversa: 1, inceppa: 1 / 8, suono: "coop.tb.arrugginita" },
  pistola_revisionata: { danno: 6, cadenza: 10, pallini: 1, raffica: 1, dispersione: 1.5, portata: 32, attraversa: 1, inceppa: 0, suono: "coop.tb.pistola" },
  revolver: { danno: 14, cadenza: 20, pallini: 1, raffica: 1, dispersione: 0.5, portata: 36, attraversa: 1, inceppa: 0, suono: "coop.tb.revolver" },
  carabina: { danno: 6, cadenza: 24, pallini: 1, raffica: 3, dispersione: 2, portata: 48, attraversa: 1, inceppa: 0, suono: "coop.tb.carabina" },
  fucile_caccia: { danno: 3, cadenza: 24, pallini: 8, raffica: 1, dispersione: 7, portata: 20, attraversa: 1, inceppa: 0, suono: "coop.tb.fucile" },
  fucile_aurora: { danno: 26, cadenza: 28, pallini: 1, raffica: 1, dispersione: 0, portata: 80, attraversa: 3, inceppa: 0, suono: "coop.tb.aurora" },
};
export const TICK_RAFFICA = 3; // tra i colpi di una raffica
// Danno al secondo (con tutti i pallini a segno).
export const potenzaArma = (id) => {
  const a = PISTOLE[id];
  return (a.danno * a.pallini * a.raffica * 20) / a.cadenza;
};
// Una direzione dentro il cono della dispersione (caso1, caso2 tra 0 e 1).
export function conDispersione(dir, gradi, caso1, caso2) {
  if (!gradi) return dir;
  const l = Math.hypot(dir.x, dir.y, dir.z) || 1, d = { x: dir.x / l, y: dir.y / l, z: dir.z / l };
  // Due direzioni perpendicolari a d.
  const a = Math.abs(d.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  let u = { x: a.y * d.z - a.z * d.y, y: a.z * d.x - a.x * d.z, z: a.x * d.y - a.y * d.x };
  const lu = Math.hypot(u.x, u.y, u.z);
  u = { x: u.x / lu, y: u.y / lu, z: u.z / lu };
  const v = { x: d.y * u.z - d.z * u.y, y: d.z * u.x - d.x * u.z, z: d.x * u.y - d.y * u.x };
  const ang = Math.tan((gradi * Math.PI) / 180) * Math.sqrt(caso1), giro = caso2 * 2 * Math.PI;
  const r = { x: d.x + (u.x * Math.cos(giro) + v.x * Math.sin(giro)) * ang, y: d.y + (u.y * Math.cos(giro) + v.y * Math.sin(giro)) * ang, z: d.z + (u.z * Math.cos(giro) + v.z * Math.sin(giro)) * ang };
  const lr = Math.hypot(r.x, r.y, r.z);
  return { x: r.x / lr, y: r.y / lr, z: r.z / lr };
}
export const siInceppa = (id, caso) => caso < (PISTOLE[id]?.inceppa ?? 0);
export const PORTATA_PISTOLA = 32;
export const BENDE_CURA = 2; // 1 cuore (regola 76, 11/12)

// Regola 19: officina ed estrattore.
export const PEZZI_PER_ESTRATTORE = 6;
// Quante taniche ha fatto l'estrattore dall'ultima volta, e da che giorno ricominciare a contare.
export function produzione(ultimoGiorno, oggi, grado) {
  const giorni = Math.max(0, oggi - ultimoGiorno), alGiorno = tanicheAlGiorno(grado);
  if (alGiorno < 1) {
    const n = Math.floor(giorni * alGiorno);
    return { taniche: n, ultimoGiorno: ultimoGiorno + Math.round(n / alGiorno) };
  }
  return { taniche: giorni * alGiorno, ultimoGiorno: ultimoGiorno + giorni };
}

// Regola 21: serbatoio del garage.
export const LITRI_TANICA = 20;
// Quante taniche si possono versare (tutte quelle in mano, finché c'è posto).
export const tanicheVersabili = (litri, inMano, grado) => Math.max(0, Math.min(inMano, Math.floor((capienza(grado) - litri) / LITRI_TANICA)));

// Regola 20: animali e serra.
export const animali = (grado) => ({ "minecraft:chicken": galline(grado), "minecraft:cow": mucche(grado) });

// Pagare: `inventario` è { id: quanti }. Restituisce cosa manca ({} se basta tutto).
export function mancanti(inventario, costo) {
  const m = {};
  for (const [id, n] of Object.entries(costo)) if ((inventario[id] ?? 0) < n) m[id] = n - (inventario[id] ?? 0);
  return m;
}
export const testoCosto = (costo) => Object.entries(costo).map(([id, n]) => `${n} ${NOMI[id] ?? id}`).join(", ");

// Regola 20: quanti animali mancano nel recinto ({ tipo: quanti }, {} se ci sono tutti).
export function mancantiAnimali(ci, grado) {
  const m = {};
  for (const [tipo, n] of Object.entries(animali(grado))) if ((ci[tipo] ?? 0) < n) m[tipo] = n - (ci[tipo] ?? 0);
  return m;
}

// Regola 15: cosa dà la rastrelliera. "kit" la prima volta; al grado 2 "proiettili" una volta al giorno; se no "niente".
export function rastrelliera(kitPreso, gradoArmeria, giornoProiettili, oggi) {
  if (!kitPreso) return "kit";
  if (gradoArmeria >= 2 && giornoProiettili !== oggi) return "proiettili";
  return "niente";
}

// Regola 12: il pulsante Migliora. Paga e sale di un grado solo se non è già al massimo e ci sono tutti i materiali.
export function esitoMigliora(g, inventario, costo, max = MAX_GRADO) {
  if (g >= max) return { ok: false, perche: "massimo" };
  const manca = mancanti(inventario, costo);
  if (Object.keys(manca).length) return { ok: false, perche: "materiali", manca };
  return { ok: true, nuovo: g + 1 };
}
