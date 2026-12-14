// Scrive una .mcstructure del bunker (dai pezzi del codice) da guardare con lo strumento renderProjectContent
// di Minecraft Creator Tools (contentType "structure", save: false). Il visualizzatore non regge strutture
// grandi: un pezzo alla volta. Uso: node progetti/terra-bruciata/anteprima-bunker.mjs . out/anteprima-bunker
//   <tutto|pianta|sezione> <x1,y1,z1,x2,y2,z2 locali> <nome> [stile dell'entrata: dritti|gradoni|scarpata]
//   es. tutto 8,-1,24,38,16,74 entrata_gradoni gradoni; sezione 8,-3,10,38,26,76 sezione
import { pathToFileURL } from "node:url";
import fs from "node:fs"; import path from "node:path";
const [repo, out, taglio = "tutto", box = "-12,-3,-4,76,26,74", nomeFile = "bunker_" + taglio, stile, girato] = process.argv.slice(2); // girato: visto da sud (x e z rovesciati)
const [bx1, by1, bz1, bx2, by2, bz2] = box.split(",").map(Number);
const d = await import(pathToFileURL(path.join(repo, "addon/behavior_packs/terra_bruciata_bp/scripts/bunker_dati.js")) + "?" + Date.now());
const pezzi = d.pezziBunker(stile).map((q) => [...q.da, ...q.a, q.blocco]);
const sost = { "coop:rastrelliera": "minecraft:dark_oak_planks", "coop:serbatoio": "minecraft:iron_block", "coop:estrattore": "minecraft:black_concrete" };
for (const a of d.arredi()) if (!stile || stile === d.STILE_ENTRATA || a.blocco !== "minecraft:vine") pezzi.push([a.pos.x, a.pos.y, a.pos.z, a.pos.x, a.pos.y, a.pos.z, sost[a.blocco] ?? a.blocco]);
const g = d.PORTONE_BUNKER; pezzi.push([g.x, g.y, g.z, g.x + 4, g.y + 3, g.z, "minecraft:iron_block"]);
const O = { x: -bx1, y: -by1, z: -bz1 }, X = bx2 - bx1 + 1, Y = by2 - by1 + 1, Z = bz2 - bz1 + 1;
const ok = (x, y, z) => taglio === "tutto" || (taglio === "pianta" && y <= 4 + O.y) || (taglio === "sezione" && x <= 23 + O.x);
const cella = new Int32Array(X * Y * Z).fill(-1), pal = [], idx = new Map();
const id = (b) => { if (!idx.has(b)) { idx.set(b, pal.length); pal.push(b); } return idx.get(b); };
for (const [x1, y1, z1, x2, y2, z2, b] of pezzi)
  for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) {
    let sx = x + O.x, sy = y + O.y, sz = z + O.z;
    if (girato) { sx = X - 1 - sx; sz = Z - 1 - sz; }
    if (sx < 0 || sy < 0 || sz < 0 || sx >= X || sy >= Y || sz >= Z) continue;
    cella[(sx * Y + sy) * Z + sz] = ok(sx, sy, sz) ? id(b) : -1;
  }
// NBT little-endian
const parti = [];
const u8 = (v) => parti.push(Buffer.from([v])); const i16 = (v) => { const b = Buffer.alloc(2); b.writeInt16LE(v); parti.push(b); };
const i32 = (v) => { const b = Buffer.alloc(4); b.writeInt32LE(v); parti.push(b); };
const str = (s) => { const b = Buffer.from(s, "utf8"); i16(b.length); parti.push(b); };
const tag = (t, nome) => { u8(t); str(nome); };
const lista = (nome, t, n) => { tag(9, nome); u8(t); i32(n); };
tag(10, "");
tag(3, "format_version"); i32(1);
lista("size", 3, 3); i32(X); i32(Y); i32(Z);
tag(10, "structure");
lista("block_indices", 9, 2);
u8(3); i32(cella.length); for (const v of cella) i32(v);
u8(3); i32(cella.length); for (let k = 0; k < cella.length; k++) i32(-1);
lista("entities", 10, 0);
tag(10, "palette"); tag(10, "default");
lista("block_palette", 10, pal.length);
for (const b of pal) { const n = b.includes(":") ? b : "minecraft:" + b; tag(8, "name"); str(n); tag(10, "states"); u8(0); tag(3, "version"); i32(18168865); u8(0); }
tag(10, "block_position_data"); u8(0);
u8(0); u8(0); // fine default, palette
u8(0); // fine structure
lista("structure_world_origin", 3, 3); i32(0); i32(0); i32(0);
u8(0);
const f = path.join(out, "behavior_packs/bp/structures", `${nomeFile}.mcstructure`);
fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.concat(parti));
console.log("ok", f, pal.length, "blocchi diversi");
