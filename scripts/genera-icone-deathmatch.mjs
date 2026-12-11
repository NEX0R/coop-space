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

  if (oggetto === "mitra") {
    rettangolo(1, 4, 5, 9, "k"); rettangolo(4, 4, 12, 9, "k"); rettangolo(11, 5, 15, 8, "k");
    rettangolo(5, 8, 8, 14, "k"); rettangolo(8, 8, 11, 13, "k"); rettangolo(8, 3, 10, 5, "k");
    rettangolo(2, 5, 4, 8, "g"); rettangolo(5, 5, 11, 8, "a"); rettangolo(12, 6, 14, 7, "b");
    rettangolo(5, 9, 7, 12, "d"); rettangolo(8, 9, 10, 12, "c"); rettangolo(8, 4, 9, 4, "b");
    rettangolo(6, 6, 10, 6, "b"); rettangolo(2, 6, 2, 6, "a");
  } else if (oggetto === "pistola") {
    rettangolo(3, 5, 11, 9, "k"); rettangolo(10, 6, 15, 8, "k"); rettangolo(5, 8, 8, 14, "k");
    rettangolo(4, 6, 10, 8, "a"); rettangolo(11, 7, 14, 7, "b"); rettangolo(5, 9, 7, 12, "d");
    rettangolo(7, 5, 9, 5, "b"); rettangolo(9, 9, 10, 9, "o");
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

for (const nome of ["mitra", "pistola", "menu"]) {
  writeFileSync(join(cartella, `dm_${nome}.png`), disegna(nome));
  console.log(`Icona 16x16 creata: dm_${nome}.png`);
}
