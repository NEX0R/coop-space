// Terra Bruciata: regole pure (senza @minecraft/server), così le prove automatiche le controllano da sole.
// Storia: progetti/terra-bruciata/documento-di-gioco.md. Regole numerate: progetti/terra-bruciata/piano-prologo.md.

// Regola 4: un mondo è "nuovo" se, la prima volta che la mod lo vede, il tempo assoluto è sotto 1 minuto.
export const TICK_MONDO_NUOVO = 1200;
export function eMondoNuovo(tempoAssoluto) {
  return typeof tempoAssoluto === "number" && tempoAssoluto >= 0 && tempoAssoluto < TICK_MONDO_NUOVO;
}

// Regole 8-10: il portone del bunker. 5 colonne (0-4) e 6 righe (0-5, dal basso); la porticina è la colonna 2,
// righe 0-1. Asse 0: le colonne vanno lungo x; asse 1: lungo z.
export const PORTONE = { largo: 5, alto: 4, portaCol: 2, portaRighe: 2, tickPerFila: 5 };
export const ePorticina = (c, r) => c === PORTONE.portaCol && r < PORTONE.portaRighe;
// Le 20 posizioni a partire dall'angolo in basso (colonna 0, riga 0).
export function partiPortone(origine, asse) {
  const parti = [];
  for (let r = 0; r < PORTONE.alto; r++)
    for (let c = 0; c < PORTONE.largo; c++)
      parti.push({ c, r, x: origine.x + (asse === 0 ? c : 0), y: origine.y + r, z: origine.z + (asse === 1 ? c : 0) });
  return parti;
}
// Dall'una qualsiasi delle parti all'angolo in basso.
export const origineDa = (pos, c, r, asse) => ({ x: pos.x - (asse === 0 ? c : 0), y: pos.y - r, z: pos.z - (asse === 1 ? c : 0) });
// Regola 10: si apre una fila alla volta dal basso, si chiude dall'alto.
export function ordineFile(apri) {
  const file = [...Array(PORTONE.alto).keys()];
  return apri ? file : file.reverse();
}
// Chi guarda lungo x (est-ovest) ha davanti un portone con le colonne lungo z, e viceversa.
export const asseDaSguardo = (dir) => (Math.abs(dir.x) > Math.abs(dir.z) ? 1 : 0);
