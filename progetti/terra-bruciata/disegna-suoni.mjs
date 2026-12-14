// Terra Bruciata, regola 66 (11/12): i suoni delle armi da fuoco, fatti da codice (niente file presi da fuori).
// Ogni arma ha il suo: rumore bianco filtrato con un inviluppo (lo "sparo"), più un tonfo basso per le armi pesanti
// e un sibilo per il Fucile Aurora. WAV 16 bit mono 44100 Hz in sounds/tb/, e sounds/sound_definitions.json.
// Uso: node progetti/terra-bruciata/disegna-suoni.mjs   (rilanciabile: stessi file ogni volta)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RP = process.argv[2] || "addon/resource_packs/terra_bruciata_rp";
const HZ = 44100;
let seme = 12345;
const caso = () => ((seme = (seme * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;

function wav(nome, secondi, campione) {
  const n = Math.round(secondi * HZ), dati = Buffer.alloc(44 + n * 2);
  dati.write("RIFF", 0);
  dati.writeUInt32LE(36 + n * 2, 4);
  dati.write("WAVEfmt ", 8);
  dati.writeUInt32LE(16, 16);
  dati.writeUInt16LE(1, 20); // PCM
  dati.writeUInt16LE(1, 22); // mono
  dati.writeUInt32LE(HZ, 24);
  dati.writeUInt32LE(HZ * 2, 28);
  dati.writeUInt16LE(2, 32);
  dati.writeUInt16LE(16, 34);
  dati.write("data", 36);
  dati.writeUInt32LE(n * 2, 40);
  const v = [];
  for (let i = 0; i < n; i++) v.push(campione(i / HZ, i));
  const max = Math.max(...v.map(Math.abs)) || 1;
  v.forEach((x, i) => dati.writeInt16LE(Math.round((x / max) * 0.92 * 32767), 44 + i * 2));
  mkdirSync(join(RP, "sounds/tb"), { recursive: true });
  writeFileSync(join(RP, `sounds/tb/${nome}.wav`), dati);
  console.log(`${nome}: ${secondi} s, ${Math.round(dati.length / 1024)} KB`);
}
// Rumore passato in un filtro passa-basso a un polo (taglio = quanto resta del suono acuto, 0-1).
function rumore(taglio) {
  let y = 0;
  return () => (y += (caso() - y) * taglio);
}
const attacco = (t, a) => Math.min(1, t / a);

// Sparo: rumore con decadimento rapido + tonfo (seno che scende) + coda.
function sparo(nome, { durata, taglio, decad, tonfo = 0, freqTonfo = 90, coda = 0, decadCoda = 6 }) {
  const r = rumore(taglio), rc = rumore(taglio * 0.3);
  wav(nome, durata, (t) => {
    const colpo = r() * Math.exp(-t * decad) * attacco(t, 0.002);
    const basso = tonfo * Math.sin(2 * Math.PI * freqTonfo * t * (1 - t)) * Math.exp(-t * 14) * attacco(t, 0.004);
    const eco = coda * rc() * Math.exp(-t * decadCoda) * attacco(t, 0.03);
    return colpo + basso + eco;
  });
}
sparo("arrugginita", { durata: 0.3, taglio: 0.25, decad: 30, tonfo: 0.3, freqTonfo: 140, coda: 0.15 }); // sordo, scatoloso
sparo("pistola", { durata: 0.35, taglio: 0.6, decad: 38, tonfo: 0.25, freqTonfo: 160, coda: 0.25, decadCoda: 9 }); // secco
sparo("revolver", { durata: 0.8, taglio: 0.45, decad: 18, tonfo: 0.9, freqTonfo: 75, coda: 0.5, decadCoda: 5 }); // pesante con eco
sparo("carabina", { durata: 0.25, taglio: 0.8, decad: 45, tonfo: 0.2, freqTonfo: 200, coda: 0.15, decadCoda: 14 }); // corto e acuto
sparo("fucile", { durata: 1.0, taglio: 0.3, decad: 10, tonfo: 1.2, freqTonfo: 55, coda: 0.7, decadCoda: 4 }); // boato

// Fucile Aurora: sibilo elettrico che scende (onda quadra morbida) con un crepitio.
{
  const r = rumore(0.9);
  let fase = 0;
  wav("aurora", 0.55, (t) => {
    const f = 2400 * Math.exp(-t * 5) + 220;
    fase += (2 * Math.PI * f) / HZ;
    const tono = Math.tanh(3 * Math.sin(fase)) * Math.exp(-t * 4.5) * attacco(t, 0.005);
    const crepita = r() * (Math.sin(t * 2 * Math.PI * 45) > 0.6 ? 0.5 : 0.08) * Math.exp(-t * 6);
    return tono * 0.8 + crepita;
  });
}

const DEF = {};
for (const n of ["arrugginita", "pistola", "revolver", "carabina", "fucile", "aurora"])
  DEF[`coop.tb.${n}`] = { category: "player", min_distance: 4, max_distance: 48, sounds: [{ name: `sounds/tb/${n}`, volume: 1 }] };
writeFileSync(join(RP, "sounds/sound_definitions.json"), JSON.stringify({ format_version: "1.20.20", sound_definitions: DEF }, null, 2) + "\n");
console.log("sound_definitions.json scritto.");
