import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const cartella = join(root, "addon/resource_packs/deathmatch_rp/textures/items");
mkdirSync(cartella, { recursive: true });
const tavolozza = {
  " ": [0, 0, 0, 0],
  k: [22, 27, 31, 255],
  g: [64, 77, 85, 255],
  a: [121, 142, 151, 255],
  b: [176, 191, 190, 255],
  c: [89, 113, 120, 255],
  d: [102, 69, 49, 255],
  o: [225, 146, 44, 255],
  w: [231, 231, 216, 255],
  v: [84, 196, 92, 255],
  u: [64, 120, 230, 255],
  r: [214, 58, 52, 255],
};

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pezzo(tipo, dati) {
  const nome = Buffer.from(tipo, "ascii");
  const lunghezza = Buffer.alloc(4);
  lunghezza.writeUInt32BE(dati.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([nome, dati])));
  return Buffer.concat([lunghezza, nome, dati, crc]);
}

function disegna(oggetto) {
  const pixel = Array.from({ length: 16 }, () => Array.from({ length: 16 }, () => " "));
  const rettangolo = (x1, y1, x2, y2, colore) => {
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) pixel[y][x] = colore;
  };

  if (oggetto === "bacchetta_mappa") {
    // Bacchetta di legno in diagonale con in cima una bandierina: blu e rossa come le due squadre.
    for (let i = 0; i < 10; i++) {
      pixel[14 - i][1 + i] = "k";
      pixel[13 - i][1 + i] = "d";
    }
    rettangolo(10, 1, 14, 3, "u");
    rettangolo(10, 4, 14, 5, "r");
    rettangolo(10, 1, 10, 5, "w");
    pixel[14][1] = "v";
  } else {
    rettangolo(2, 2, 13, 13, "k");
    rettangolo(3, 3, 12, 12, "g");
    rettangolo(4, 4, 11, 11, " ");
    rettangolo(7, 3, 8, 12, "o");
    rettangolo(3, 7, 12, 8, "o");
    rettangolo(7, 6, 8, 9, "w");
  }

  const righe = [];
  for (const riga of pixel) {
    righe.push(0);
    for (const carattere of riga) righe.push(...tavolozza[carattere]);
  }
  const intestazione = Buffer.alloc(13);
  intestazione.writeUInt32BE(16, 0);
  intestazione.writeUInt32BE(16, 4);
  intestazione[8] = 8;
  intestazione[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pezzo("IHDR", intestazione),
    pezzo("IDAT", deflateSync(Buffer.from(righe))),
    pezzo("IEND", Buffer.alloc(0)),
  ]);
}

// Le armi vengono da Terra Bruciata (scripts/armeria-deathmatch.mjs): qui restano l'icona del menu e quella della Bacchetta della mappa.
for (const nome of ["menu", "bacchetta_mappa"]) {
  writeFileSync(join(cartella, `dm_${nome}.png`), disegna(nome));
  console.log(`Icona 16x16 creata: dm_${nome}.png`);
}
