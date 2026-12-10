// Pick-up con 4 giocatori seduti (manichini a misura vera), per controllare le proporzioni.
// Uso (dalla cartella del progetto): node progetti/terra-bruciata/anteprima-pickup.mjs . out/anteprima-pickup 0.9 0.9
// poi lo strumento renderProjectContent di Minecraft Creator Tools (contentType "model", geometry.prova_pickup,
// projectPath = out/anteprima-pickup). I posti davanti e del cassone sono le y da provare; lo scarto (-0.4)
// è quanto il gioco abbassa chi è seduto, stimato dai posti del cavallo e della barca di Minecraft.
import fs from "node:fs"; import path from "node:path";
const require = (await import("node:module")).createRequire(process.argv[2] + "/package.json");
const { PNG } = require("pngjs");
const [repo, out, yDav, yCas, scarto = "-0.4"] = process.argv.slice(2);
const rp = path.join(repo, "addon/resource_packs/terra_bruciata_rp");
const geo = JSON.parse(fs.readFileSync(path.join(rp, "models/entity/pickup.geo.json")));
const g = geo["minecraft:geometry"][0];
const W = g.description.texture_width, H = g.description.texture_height;
// texture: quella del pick-up + una riga di colori in fondo
const src = PNG.sync.read(fs.readFileSync(path.join(rp, "textures/entity/pickup.png")));
const H2 = H + 8; const t = new PNG({ width: W, height: H2 });
src.data.copy(t.data, 0, 0, src.data.length);
const colori = { pelle: [214, 160, 120], maglia: [40, 170, 190], pantaloni: [50, 60, 160], capelli: [70, 45, 25] };
const posto = {}; let i = 0;
for (const [k, c] of Object.entries(colori)) { for (let y = H; y < H2; y++) for (let x = i * 8; x < i * 8 + 8; x++) { const o = (y * W + x) * 4; t.data[o] = c[0]; t.data[o + 1] = c[1]; t.data[o + 2] = c[2]; t.data[o + 3] = 255; } posto[k] = [i * 8 + 2, H + 2]; i++; }
const facce = (k) => Object.fromEntries(["north", "south", "east", "west", "up", "down"].map((f) => [f, { uv: posto[k], uv_size: [2, 2] }]));
// Giocatore: 1.8 blocchi = 32 px del modello * 0.9375. Il modello del pick-up ha la scala del suo entity.json, quindi qui tutto / scala.
const scala = Number(JSON.parse(fs.readFileSync(path.join(rp, "entity/pickup.entity.json")))["minecraft:client_entity"].description.scripts.scale);
const s = 0.9375 / scala, U = 16 / scala; // px del giocatore -> unità del modello; blocchi -> unità
const cubi = [];
const seduto = (sx, sy, sz) => {
  // posto (spazio dell'entità, avanti = +z) -> modello (girato di 180°: avanti = -z)
  const x = -sx * U, z = -sz * U, anca = (sy + Number(scarto)) * U + 12 * s;
  const c = (o, d, k) => cubi.push({ origin: o, size: d, uv: facce(k) });
  c([x - 4 * s, anca, z - 2 * s], [8 * s, 12 * s, 4 * s], "maglia"); // corpo
  c([x - 4 * s, anca + 12 * s, z - 4 * s], [8 * s, 8 * s, 8 * s], "pelle"); // testa
  c([x - 4 * s, anca + 19 * s, z - 4 * s], [8 * s, 1 * s, 8 * s], "capelli");
  c([x - 4 * s, anca - 4 * s, z - 2 * s - 12 * s], [4 * s, 4 * s, 12 * s], "pantaloni"); // gambe in avanti
  c([x, anca - 4 * s, z - 2 * s - 12 * s], [4 * s, 4 * s, 12 * s], "pantaloni");
  c([x - 8 * s, anca + 8 * s, z - 12 * s], [4 * s, 4 * s, 12 * s], "maglia"); // braccia in avanti
  c([x + 4 * s, anca + 8 * s, z - 12 * s], [4 * s, 4 * s, 12 * s], "maglia");
};
const beh = JSON.parse(fs.readFileSync(path.join(repo, "addon/behavior_packs/terra_bruciata_bp/entities/pickup.json")));
const seats = beh["minecraft:entity"].components["minecraft:rideable"].seats;
seats.forEach((p, n) => seduto(p.position[0], n < 2 ? Number(yDav) : Number(yCas), p.position[2]));
g.description.identifier = "geometry.prova_pickup"; g.description.texture_height = H2;
g.description.visible_bounds_width = 8; g.description.visible_bounds_height = 6;
g.bones.push({ name: "giocatori", pivot: [0, 0, 0], cubes: cubi });
const rpo = path.join(out, "resource_packs/rp");
fs.mkdirSync(path.join(rpo, "models/entity"), { recursive: true }); fs.mkdirSync(path.join(rpo, "textures/entity"), { recursive: true });
fs.writeFileSync(path.join(rpo, "models/entity/prova_pickup.geo.json"), JSON.stringify(geo, null, 1));
fs.writeFileSync(path.join(rpo, "textures/entity/prova_pickup.png"), PNG.sync.write(t));
console.log("ok", seats.map((p) => p.position.join(",")).join(" | "));
