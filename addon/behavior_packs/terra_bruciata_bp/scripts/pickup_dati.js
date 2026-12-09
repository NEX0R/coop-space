// Terra Bruciata, regola 25: il pick-up. Regole pure (senza @minecraft/server), provate da sole.
export const PICKUP = {
  benzinaMax: 100, // litri
  benzinaIniziale: 60, // basta per circa 480 blocchi: il primo insediamento (350-450) sì, il ritorno no
  blocchiPerLitro: 8,
  saluteMax: 60,
  velocitaInveste: 0.15, // blocchi al tick (circa 3 al secondo)
  dannoInveste: 8,
  urtoForte: 0.28, // da questa velocità a quasi fermo in mezzo secondo = urto
  dannoUrto: 4,
};
// Benzina dopo aver fatto `blocchi` con qualcuno alla guida (mai sotto 0).
export const consumo = (benzina, blocchi) => Math.max(0, +(benzina - blocchi / PICKUP.blocchiPerLitro).toFixed(2));
// Il pieno dal serbatoio del bunker: quanti litri passano.
export const pieno = (benzina, litriSerbatoio) => Math.max(0, Math.min(PICKUP.benzinaMax - benzina, litriSerbatoio));
// Riparare il pick-up: Pezzi di ricambio (al grado 2 del garage costa la metà).
export const costoRiparaPickup = (gradoGarage) => (gradoGarage >= 2 ? 2 : 4);
// Si muove? Si ferma senza benzina e quando è rotto (salute 1, non sparisce).
export const puoAndare = (benzina, salute) => benzina > 0 && salute > 1;
// Un urto forte: andava veloce e adesso è quasi fermo.
export const eUrto = (primaVel, oraVel) => primaVel >= PICKUP.urtoForte && oraVel < 0.05;
