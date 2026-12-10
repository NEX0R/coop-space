// Terra Bruciata, regola 24: i quadratini della minimappa (font/glyph_E7.png, caratteri da U+E700) e l'HUD.
// Uso: node progetti/terra-bruciata/disegna-minimappa.mjs   (SCALA=4 per un'anteprima ingrandita in out/anteprima-tb)
// I numeri dei segni sono gli stessi di SEGNI in addon/behavior_packs/terra_bruciata_bp/scripts/minimappa_dati.js.
import { join } from "node:path";
import { png, hash, mix, json } from "./png.mjs";

const ANTEPRIMA = Number(process.env.SCALA || 1) > 1;
const RP = ANTEPRIMA ? "out/anteprima-tb" : "addon/resource_packs/terra_bruciata_rp";

const BORDO = [40, 32, 24];
const fondo = { 0: [[112, 96, 58], [128, 110, 66]], 1: [[120, 116, 108], [140, 136, 126]], 2: [[62, 74, 70], [74, 88, 82]], 3: [[110, 48, 36], [132, 62, 44]], 4: [[30, 26, 22], [38, 34, 28]] };
// Ogni casella: 16x16, con un filo scuro a destra e in basso così la griglia si legge. Colonna e riga 15 trasparenti:
// Bedrock toglie le colonne trasparenti a destra e aggiunge 1 pixel di spazio, così ogni glifo avanza di 16 pixel
// e la riga (line_padding 6) è alta 16: caselle quadrate (taratura del 10/12, schermo/taratura.py).
function casella(n, x, y) {
  if (x === 15 || y === 15) return [0, 0, 0, 0];
  if (x === 14 || y === 14) return [...BORDO, 255];
  const [a, b] = fondo[n] ?? fondo[4];
  return [...mix(a, b, hash(x, y, n)), 255];
}
// Segni sopra un fondo scuro: bunker (quadrato verde), pick-up (arancione), compagno (punto azzurro), obiettivo (X rossa).
function segno(n, x, y) {
  const base = casella(4, x, y);
  if (x >= 14 || y >= 14) return base;
  const dx = x - 7, dy = y - 7, r = Math.hypot(dx, dy);
  if (n === 5) return Math.abs(dx) <= 5 && Math.abs(dy) <= 5 ? (Math.abs(dx) >= 4 || Math.abs(dy) >= 4 ? [70, 200, 90, 255] : [20, 90, 40, 255]) : base;
  if (n === 6) return Math.abs(dx) <= 6 && dy >= -2 && dy <= 3 ? [240, 140, 40, 255] : (dy >= 4 && dy <= 5 && (Math.abs(dx + 3) <= 1 || Math.abs(dx - 3) <= 1) ? [20, 20, 20, 255] : base);
  if (n === 7) return r <= 4.5 ? [90, 220, 255, 255] : r <= 5.5 ? [255, 255, 255, 255] : base;
  if (n === 8) return (Math.abs(dx - dy) <= 1 || Math.abs(dx + dy) <= 1) && Math.abs(dx) <= 6 ? [255, 50, 40, 255] : r <= 7.2 && r >= 6.2 ? [255, 230, 80, 255] : base;
  return base;
}
// La freccia del giocatore in 8 direzioni (0 = nord, in senso orario), gialla con il contorno nero.
function freccia(d, x, y) {
  const base = casella(4, x, y);
  if (x >= 14 || y >= 14) return base;
  const a = (d * Math.PI) / 4;
  const dentro = (px, py) => {
    const u = (px - 7) * Math.cos(a) + (py - 7) * Math.sin(a); // ruotata indietro: punta verso l'alto
    const v = -(px - 7) * Math.sin(a) + (py - 7) * Math.cos(a);
    return v >= -6 && v <= 5 && Math.abs(u) <= ((v + 6) * 5.5) / 11 && !(v > 2 && Math.abs(u) < (v - 2) * 1.2);
  };
  if (dentro(x, y)) return [255, 220, 40, 255];
  for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (dentro(x + ox, y + oy)) return [0, 0, 0, 255];
  return base;
}

png(join(RP, "font/glyph_E7.png"), 256, 256, (x, y) => {
  const n = Math.floor(y / 16) * 16 + Math.floor(x / 16), gx = x % 16, gy = y % 16;
  if (n <= 4) return casella(n, gx, gy);
  if (n <= 8) return segno(n, gx, gy);
  if (n >= 16 && n < 24) return freccia(n - 16, gx, gy);
  return [0, 0, 0, 0];
});

// L'HUD: due riquadri (PC in basso a sinistra, telefono sopra il joystick) che mostrano il testo del titolo
// quando comincia con il loro prefisso; il titolo normale in quel caso si nasconde.
// Taratura del 11/12 (schermo/taratura.py, foto misurata a 2560x1494): un glifo è 16·f unità per lato, una riga
// f·(10 + line_padding) unità; con line_padding 6 le caselle sono quadrate a qualsiasi scala. Con f = 0.3 una casella
// è 4,8 unità (24 px su quello schermo): 15 caselle = 72 unità.
const F = 0.3, LATO = Math.ceil(16 * F * 15);
const etichetta = (binding, prefisso, extra) => ({
  type: "label",
  anchor_from: "top_left",
  anchor_to: "top_left",
  layer: 1,
  color: [1, 1, 1],
  shadow: false,
  text: "#testo",
  bindings: [
    { binding_name: binding },
    { binding_type: "view", source_property_name: `(${binding} - '${prefisso}')`, target_property_name: "#testo" },
  ],
  ...extra,
});
// La mappa sta nel titolo, la riga "Obiettivo" nel sottotitolo (con lo stesso prefisso), più grande.
const riquadro = (prefisso, ancora, offset) => ({
  type: "panel",
  anchor_from: ancora,
  anchor_to: ancora,
  size: [LATO + 8, LATO + 26],
  offset,
  layer: 5,
  controls: [
    {
      sfondo: { type: "image", texture: "textures/ui/Black", alpha: 0.45, size: ["100%", "100%"], layer: 0 },
    },
    { disegno: etichetta("#hud_title_text_string", prefisso, { offset: [4, 4], size: [LATO + 4, "default"], font_scale_factor: F, line_padding: 6 }) },
    { obiettivo: etichetta("#hud_subtitle_text_string", prefisso, { offset: [4, LATO + 6], size: ["100% - 8px", "default"], font_scale_factor: 0.5 }) },
  ],
  bindings: [
    { binding_name: "#hud_title_text_string" },
    { binding_type: "view", source_property_name: `(not ((#hud_title_text_string - '${prefisso}') = #hud_title_text_string))`, target_property_name: "#visible" },
  ],
});
json(join(RP, "ui/hud_screen.json"), {
  namespace: "hud",
  tb_minimappa_pc: riquadro("TBMAP1", "bottom_left", [4, -36]),
  tb_minimappa_telefono: riquadro("TBMAP2", "left_middle", [4, -24]),
  root_panel: {
    modifications: [
      { array_name: "controls", operation: "insert_back", value: [{ "tb_minimappa_pc@hud.tb_minimappa_pc": {} }, { "tb_minimappa_telefono@hud.tb_minimappa_telefono": {} }] },
    ],
  },
  hud_title_text: {
    modifications: [
      {
        array_name: "bindings",
        operation: "insert_back",
        value: [
          { binding_name: "#hud_title_text_string" },
          { binding_type: "view", source_property_name: "(((#hud_title_text_string - 'TBMAP1') - 'TBMAP2') = #hud_title_text_string)", target_property_name: "#visible" },
        ],
      },
    ],
  },
});
console.log("Minimappa: font/glyph_E7.png e ui/hud_screen.json scritti.");
