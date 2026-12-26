// Creato da scripts/armeria-deathmatch.mjs con i dati di Terra Bruciata (origin/terra-bruciata-prologo): non modificarlo a mano.
export const ARMI = {
  "carabina": {
    "danno": 6,
    "cadenza": 24,
    "pallini": 1,
    "raffica": 3,
    "dispersione": 2,
    "portata": 48,
    "attraversa": 1,
    "inceppa": 0,
    "suono": "coop.dm.carabina"
  },
  "fucile_caccia": {
    "danno": 3,
    "cadenza": 24,
    "pallini": 8,
    "raffica": 1,
    "dispersione": 7,
    "portata": 20,
    "attraversa": 1,
    "inceppa": 0,
    "suono": "coop.dm.fucile"
  },
  "fucile_aurora": {
    "danno": 26,
    "cadenza": 28,
    "pallini": 1,
    "raffica": 1,
    "dispersione": 0,
    "portata": 80,
    "attraversa": 3,
    "inceppa": 0,
    "suono": "coop.dm.aurora"
  },
  "pistola_revisionata": {
    "danno": 6,
    "cadenza": 10,
    "pallini": 1,
    "raffica": 1,
    "dispersione": 1.5,
    "portata": 32,
    "attraversa": 1,
    "inceppa": 0,
    "suono": "coop.dm.pistola"
  },
  "revolver": {
    "danno": 14,
    "cadenza": 20,
    "pallini": 1,
    "raffica": 1,
    "dispersione": 0.5,
    "portata": 36,
    "attraversa": 1,
    "inceppa": 0,
    "suono": "coop.dm.revolver"
  }
};
export const TICK_RAFFICA = 3;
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
