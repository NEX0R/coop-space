// Terra Bruciata, regole 14-21: gradi delle stanze, ricette delle fabbriche, kit, pistole, serbatoio, estrattore.
// Regole pure (senza @minecraft/server), provate da sole. I nomi degli oggetti sono senza "coop:".

export const MAX_GRADO = 2; // fase 1: grado 1 e grado 2
// Effetti dei gradi (uno per grado) e costo per salire al grado 2.
export const GRADI = {
  accesso: { effetti: ["Si rinasce qui.", "Si rinasce con 2 Bende in tasca."], costo: { rottami: 6, crediti_aurora: 4 } },
  garage: { effetti: ["Serbatoio da 200 litri.", "Serbatoio da 400 litri; riparare il pick-up costa la metà."], costo: { rottami: 10, pezzi_ricambio: 2 } },
  officina: { effetti: ["3 Rottami = 1 Pezzo di ricambio.", "2 Rottami = 1 Pezzo di ricambio."], costo: { rottami: 8, crediti_aurora: 6 } },
  armeria: { effetti: ["Il kit, una volta a testa.", "In più 6 Proiettili al giorno a testa dalla rastrelliera."], costo: { rottami: 8, crediti_aurora: 8 } },
  fabbrica_armi: { effetti: ["Crea e ripara tubo, pistola e proiettili.", "Potenzia: Tubo chiodato e Pistola revisionata."], costo: { rottami: 12, pezzi_ricambio: 3 } },
  fabbrica_armature: { effetti: ["Crea e ripara l'Armatura di fortuna.", "Potenzia: Armatura rinforzata."], costo: { rottami: 12, pezzi_ricambio: 3 } },
  infermeria: { effetti: ["L'infermiere cura 1 cuore ogni 10 secondi.", "L'infermiere cura 2 cuori ogni 10 secondi."], costo: { bende: 4, pezzi_ricambio: 2, crediti_aurora: 6 } },
  serra: { effetti: ["Le piante crescono piano.", "Le piante crescono più in fretta."], costo: { rottami: 6, crediti_aurora: 4 } },
  animali: { effetti: ["2 galline e 1 mucca.", "3 galline e 2 mucche."], costo: { rottami: 6, cibo_scatola: 4 } },
  estrattore: { effetti: ["1 Tanica di benzina ogni 3 giorni.", "1 Tanica di benzina ogni giorno."], costo: { rottami: 8, pezzi_ricambio: 4 } },
};

// Regola 37 (10/12): il pick-up ha 6 gradi (le stanze per ora 2: Nexor ha chiesto prima solo il pick-up).
// Si migliora dal pannello del Garage. Costo per salire al grado g = costo base × 1, 2, 3, 5, 8 (g = 2…6).
export const MOLTIPLICATORI = { 2: 1, 3: 2, 4: 3, 5: 5, 6: 8 };
GRADI.pickup = {
  effetti: [1, 2, 3, 4, 5, 6].map((g) => `Velocità ${9 + 3 * g} blocchi/s, salute ${50 + 10 * g}, benzina ${80 + 20 * g} L.`),
  costo: { rottami: 10, pezzi_ricambio: 4 },
  max: 6,
};
export const maxGrado = (id) => GRADI[id]?.max ?? MAX_GRADO;
// Quanto costa salire al grado `nuovo`.
export function costoGrado(id, nuovo) {
  const m = MOLTIPLICATORI[nuovo] ?? 1;
  return Object.fromEntries(Object.entries(GRADI[id]?.costo ?? {}).map(([k, n]) => [k, n * m]));
}

// Nomi da mostrare nei menu.
export const NOMI = {
  tubo_ferro: "Tubo di ferro", tubo_chiodato: "Tubo chiodato", pistola_arrugginita: "Pistola arrugginita", pistola_revisionata: "Pistola revisionata",
  proiettili: "Proiettili", crediti_aurora: "Crediti Aurora", rottami: "Rottami", pezzi_ricambio: "Pezzi di ricambio", tanica_benzina: "Tanica di benzina",
  bende: "Bende", cibo_scatola: "Cibo in scatola",
  fortuna_elmo: "Elmo di fortuna", fortuna_corpetto: "Corpetto di fortuna", fortuna_gambali: "Gambali di fortuna", fortuna_stivali: "Stivali di fortuna",
  rinforzata_elmo: "Elmo rinforzato", rinforzata_corpetto: "Corpetto rinforzato", rinforzata_gambali: "Gambali rinforzati", rinforzata_stivali: "Stivali rinforzati",
};
export const PEZZI_ARMATURA = ["elmo", "corpetto", "gambali", "stivali"];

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
// Potenzia (grado 1 -> 2 dell'oggetto), solo con la fabbrica almeno al grado 2.
export const POTENZIA = {
  tubo_ferro: { fabbrica: "fabbrica_armi", in: "tubo_chiodato", costo: { rottami: 3, pezzi_ricambio: 1 } },
  pistola_arrugginita: { fabbrica: "fabbrica_armi", in: "pistola_revisionata", costo: { pezzi_ricambio: 2 } },
  ...Object.fromEntries(PEZZI_ARMATURA.map((p) => [`fortuna_${p}`, { fabbrica: "fabbrica_armature", in: `rinforzata_${p}`, costo: { rottami: 3, pezzi_ricambio: 1 } }])),
};
// Ripara: rottami per tornare a durata piena. Cosa ripara ogni fabbrica.
export const COSTO_RIPARA = { rottami: 2 };
export function riparaQui(fabbrica, id) {
  if (fabbrica === "fabbrica_armi") return ["tubo_ferro", "tubo_chiodato", "pistola_arrugginita", "pistola_revisionata"].includes(id);
  if (fabbrica === "fabbrica_armature") return /^(fortuna|rinforzata)_/.test(id);
  return false;
}

// Regola 15: il kit dell'Armeria.
export const KIT = [
  { id: "tubo_ferro", quanti: 1 },
  { id: "pistola_arrugginita", quanti: 1 },
  { id: "proiettili", quanti: 12 },
  ...PEZZI_ARMATURA.map((p) => ({ id: `fortuna_${p}`, quanti: 1 })),
];
export const PROIETTILI_AL_GIORNO = 6;

// Regola 16: pistole. Danno, e se si inceppa (caso in [0, 1)).
export const PISTOLE = { pistola_arrugginita: { danno: 6, inceppa: 1 / 8 }, pistola_revisionata: { danno: 8, inceppa: 0 } };
export const siInceppa = (id, caso) => caso < (PISTOLE[id]?.inceppa ?? 0);
export const PORTATA_PISTOLA = 32;
export const BENDE_CURA = 4; // 2 cuori

// Regola 19: officina ed estrattore.
export const rottamiPerPezzo = (grado) => (grado >= 2 ? 2 : 3);
export const PEZZI_PER_ESTRATTORE = 6;
export const giorniPerTanica = (grado) => (grado >= 2 ? 1 : 3);
// Quante taniche ha fatto l'estrattore dall'ultima volta, e da che giorno ricominciare a contare.
export function produzione(ultimoGiorno, oggi, grado) {
  const n = Math.max(0, Math.floor((oggi - ultimoGiorno) / giorniPerTanica(grado)));
  return { taniche: n, ultimoGiorno: ultimoGiorno + n * giorniPerTanica(grado) };
}

// Regola 21: serbatoio del garage.
export const LITRI_TANICA = 20;
export const capienza = (grado) => (grado >= 2 ? 400 : 200);
// Quante taniche si possono versare (tutte quelle in mano, finché c'è posto).
export const tanicheVersabili = (litri, inMano, grado) => Math.max(0, Math.min(inMano, Math.floor((capienza(grado) - litri) / LITRI_TANICA)));

// Regola 20: animali e serra.
export const animali = (grado) => ({ "minecraft:chicken": grado >= 2 ? 3 : 2, "minecraft:cow": grado >= 2 ? 2 : 1 });
export const curaInfermiere = (grado) => 2 * grado; // punti vita ogni 10 secondi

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
export const BENDE_RINASCITA = 2; // Accesso al grado 2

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
