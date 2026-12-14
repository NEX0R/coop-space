// Terra Bruciata, regole 41-42: paraurti da guerra e spuntoni sulle ruote. Regole pure (senza @minecraft/server),
// provate in prove_regole.js. I progetti si trovano nell'insediamento, si imparano nell'Officina (una volta per
// mondo) e si montano con il pick-up nella sala Officina + Garage.
import { avanti } from "./pickup_dati.js";

export const MONTAGGI = {
  paraurti: { nome: "Paraurti da guerra", progetto: "progetto_paraurti", costo: { rottami: 12, pezzi_ricambio: 4 }, gradoOfficina: 2 },
  spuntoni: { nome: "Spuntoni sulle ruote", progetto: "progetto_spuntoni", costo: { rottami: 8, pezzi_ricambio: 4 }, gradoOfficina: 3 },
};

// Si può montare? `s`: { imparato, gradoOfficina, pickup (nella sala), montato }.
export function esitoMonta(tipo, s) {
  const m = MONTAGGI[tipo];
  if (!m) return { ok: false, perche: "sconosciuto" };
  if (!s.imparato) return { ok: false, perche: "progetto" };
  if ((s.gradoOfficina ?? 1) < m.gradoOfficina) return { ok: false, perche: "grado" };
  if (!s.pickup) return { ok: false, perche: "pickup" };
  if (s.montato) return { ok: false, perche: "montato" };
  return { ok: true };
}
export const PERCHE_MONTA = {
  progetto: "Prima trova il progetto nell'insediamento e portalo qui.",
  grado: "Serve l'Officina al grado più alto (Migliora).",
  pickup: "Porta il pick-up nella sala Officina + Garage.",
  montato: "Già montato.",
};

// Regola 42, paraurti: investire fa il doppio del danno, il pick-up non perde salute investendo, gli urti fanno metà.
export const dannoConParaurti = (danno, paraurti) => (paraurti ? danno * 2 : danno);
export const perditaInvestendo = (paraurti) => (paraurti ? 0 : 1);
export const dannoUrto = (danno, paraurti) => (paraurti ? Math.ceil(danno / 2) : danno);

// Regola 42, spuntoni: le 4 ruote (in blocchi dal centro: `lungo` avanti, `largo` di lato), dal modello scalato 1,6.
export const RUOTE = [
  { lungo: 1.7, largo: 1.9 },
  { lungo: 1.7, largo: -1.9 },
  { lungo: -1.4, largo: 1.9 },
  { lungo: -1.4, largo: -1.9 },
];
export const SPUNTONI = { larghezza: 2, mezzaLunghezza: 1, danno: 4, velMinima: 0.05 }; // velMinima in blocchi al tick (1 b/s)
// `d`: posizione del mob meno quella del pick-up. Dentro la zona di una ruota: di fianco, fino a 2 blocchi fuori.
export function nellaZonaSpuntoni(d, yaw) {
  const f = avanti(yaw);
  const lungo = d.x * f.x + d.z * f.z, largo = d.x * f.z - d.z * f.x;
  if (d.y <= -1 || d.y >= 2.5) return false;
  return RUOTE.some((r) => Math.abs(lungo - r.lungo) <= SPUNTONI.mezzaLunghezza && Math.sign(largo) === Math.sign(r.largo) && Math.abs(largo) >= Math.abs(r.largo) - 0.3 && Math.abs(largo) <= Math.abs(r.largo) + SPUNTONI.larghezza);
}

// Missione 5 (regola 47): il premio è il Progetto: spuntoni, ma se gli spuntoni sono già imparati (il progetto si
// trova anche nella baracca più lontana) il premio diventa il costo per montarli.
export const premioGuerra = (spuntoniImparati) => (spuntoniImparati ? { ...MONTAGGI.spuntoni.costo } : { progetto_spuntoni: 1 });
export const ZOMBIE_DA_INVESTIRE = 10;
