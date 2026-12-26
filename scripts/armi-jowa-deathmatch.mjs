// Porta nel Deathmatch le armi realistiche di Jowa (Dino Genesis): Fucile di precisione, Pistola semiautomatica, Fucile d'assalto
// e il Coltello da combattimento (con la sua combo di 3 colpi).
// Legge i file dal ramo del suo progetto personale e li scrive nei pack del Deathmatch cambiando i nomi
// (dino:fucile_dardi -> coop:dm_precisione, geometry.dino.* -> geometry.coop_dm.*, variable.dino_* -> variable.dm_*),
// così le due mod possono stare nello stesso mondo. La logica (script) NON si copia: è in deathmatch_bp/scripts/realistiche.js.
// Uso: node scripts/armi-jowa-deathmatch.mjs [versione armi da fuoco] [versione lame]   (prima: git fetch origin)
// Le due versioni sono fissate: le armi da fuoco dalla 1.0.19 (provate nel Deathmatch); il coltello dalla 1.0.20, dove Jowa
// ha cambiato anche le armi da fuoco, ma sono "rotte e in correzione" (Nexor, 13/12): di quella versione si prendono solo le lame.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
import { dirname, join } from "node:path";

const RAMO = process.argv[2] ?? "6572f53"; // Dino Genesis 1.0.19: armi da fuoco
const RAMO_LAME = process.argv[3] ?? "cc823d0"; // Dino Genesis 1.0.20: coltello (solo le parti delle lame)
const DA_RP = "addon/resource_packs/dino_genesis_rp/";
const DA_BP = "addon/behavior_packs/dino_genesis_bp/";
const RP = "addon/resource_packs/deathmatch_rp/";
const BP = "addon/behavior_packs/deathmatch_bp/";

// Nome di Jowa -> nome nel Deathmatch (prima i più lunghi: "pistola_mira" prima di "pistola").
const ARMI = [
  ["fucile_dardi", "precisione"],
  ["fucile_mira", "precisione_mira"],
  ["pistola_mira", "semiauto_mira"],
  ["pistola", "semiauto"],
  ["m16_mira", "assalto_mira"],
  ["m16", "assalto"],
];

const leggi = (p, ramo = RAMO) => execFileSync("git", ["show", `${ramo}:${p}`], { maxBuffer: 1 << 26 });
const testo = (p, ramo = RAMO) => leggi(p, ramo).toString("utf8");
function scrivi(p, dati) {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, dati);
}

function rinomina(s) {
  for (const [da, a] of ARMI) s = s.replaceAll(`dino:${da}"`, `coop:dm_${a}"`).replaceAll(`dino:${da}'`, `coop:dm_${a}'`);
  s = s
    .replaceAll("dino:coltello", "coop:dm_coltello")
    .replaceAll("dino:pugnale", "coop:dm_pugnale_jowa") // nella lista delle lame del giocatore: oggetto che nel Deathmatch non c'è
    .replace(/"dino\.lama\./g, '"coop_dm.lama.')
    .replaceAll("sounds/dino/", "sounds/dm_realistiche/")
    .replaceAll("textures/entity/dino/", "textures/entity/dm_realistiche/")
    .replaceAll("textures/items/dino/", "textures/items/dm_realistiche/")
    .replaceAll("textures/ui/dino/", "textures/ui/dm_realistiche/")
    .replaceAll("dino:scia", "coop:dm_scia")
    .replaceAll("dino:foro_", "coop:dm_foro_")
    .replace(/\.dino\./g, ".coop_dm.")
    .replace(/\bdino_(?!genesis)/g, "dm_");
  const resto = s.match(/dino[:.][a-z_]+/g);
  if (resto) throw new Error(`nomi di Dino Genesis rimasti: ${[...new Set(resto)].join(", ")}`);
  return s;
}
const json = (s) => JSON.stringify(JSON.parse(s), null, 2) + "\n";

// ---------- resource pack ----------
const DURATA_CALCIO = { pistola: 0.5, fucile: 0.55 }; // secondi, come "animation_length" in animations/dm_calcio.animation.json
{
  // Mani (giocatore) e arma (oggetto in mano) devono girare con gli stessi numeri, se no le mani si staccano dall'arma.
  // Per vedere il colpo senza aprire Minecraft: python scripts/anteprima-calcio.py
  const an = JSON.parse(readFileSync(`${RP}animations/dm_calcio.animation.json`, "utf8")).animations;
  for (const [tipo, durata] of Object.entries(DURATA_CALCIO)) {
    const arma = an[`animation.coop_dm.calcio.${tipo}_arma`], mani = an[`animation.coop_dm.calcio.${tipo}_mani`];
    const coppie = [["rinculo", "mani_rinculo"], ...(tipo === "pistola" ? [["arma", "mani_dita_dx"]] : [])];
    for (const [a, m] of coppie)
      if (JSON.stringify(arma.bones[a]) !== JSON.stringify({ rotation: mani.bones[m].rotation, ...(mani.bones[m].position ? { position: mani.bones[m].position } : {}) }))
        throw new Error(`calcio ${tipo}: l'osso ${a} dell'arma e ${m} delle mani hanno numeri diversi`);
    if (arma.animation_length !== durata || mani.animation_length !== durata) throw new Error(`calcio ${tipo}: durata diversa da ${durata} s`);
  }
}
for (const [da, a] of ARMI) {
  let t = rinomina(testo(`${DA_RP}attachables/${da}.json`));
  // Il fucile normale mostra la lente quando chi lo tiene mira tenendo premuto (v.dm_mirato del giocatore, vedi sotto).
  if (a === "precisione") t = t.replaceAll("(0.0)", "(c.owning_entity->v.dm_mirato)");
  // Colpo col calcio in prima persona: l'arma gira attorno all'impugnatura (osso "rinculo"; la pistola anche nel polso, osso
  // "arma"). Il tempo dal colpo (v.dm_ct) lo calcola il giocatore, vedi sotto; animazioni nostre in animations/dm_calcio.animation.json.
  const att = JSON.parse(t);
  const ad = att["minecraft:attachable"].description;
  const calcio = a.startsWith("semiauto") ? "pistola" : "fucile";
  ad.animations.calcio = `animation.coop_dm.calcio.${calcio}_arma`;
  ad.scripts.pre_animation.push("variable.dm_ct = c.owning_entity->v.dm_ct;");
  ad.scripts.animate.push({ calcio: `c.is_first_person && variable.dm_ct < ${DURATA_CALCIO[calcio]}` });
  scrivi(`${RP}attachables/realistiche/dm_${a}.json`, JSON.stringify(att, null, 2) + "\n");
  // Copia per i pulsanti del telefono (idea di Jowa, Dino Genesis 1.0.21): vedi copiePulsanti in realistiche.js.
  ad.identifier = `coop:dm_${a}_tasto`;
  scrivi(`${RP}attachables/realistiche/dm_${a}_tasto.json`, JSON.stringify(att, null, 2) + "\n");
}
for (const m of ["fucile_dardi", "pistola", "m16", "dino_mani", "dino_mani_pistola"])
  scrivi(`${RP}models/entity/realistiche/${m.replace("dino_", "dm_")}.geo.json`, json(rinomina(testo(`${DA_RP}models/entity/${m}.geo.json`))));
for (const f of ["fucile", "armi"]) {
  scrivi(`${RP}animations/dm_realistiche_${f}.animation.json`, json(rinomina(testo(`${DA_RP}animations/${f}.animation.json`))));
  scrivi(`${RP}animation_controllers/dm_realistiche_${f}.ac.json`, json(rinomina(testo(`${DA_RP}animation_controllers/${f}.ac.json`))));
}
// Giocatore: con un'arma realistica in mano niente "pugno" (il braccio che colpisce) quando si spara col tasto sinistro o RT:
// si vede solo il rinculo dell'arma. Nella mod di Jowa si spara toccando lo schermo, per questo lì non serviva.
const giocatore = JSON.parse(rinomina(testo(`${DA_RP}entity/player.entity.json`)));
const tutte = ARMI.map(([, a]) => `'coop:dm_${a}'`).join(", ");
const desc = giocatore["minecraft:client_entity"].description;
// Mira "finché tieni premuto" (tasto destro, LT, o il dito tenuto sullo schermo): dopo 0,15 s di uso dell'arma si mira,
// senza scambiare l'oggetto (lo scambio interromperebbe l'uso). Un tocco veloce (sparo dal telefono) resta più corto.
const menu = (...nomi) => Array.from({ length: 9 }, (_, i) => `query.is_item_name_any('slot.hotbar', ${i}, ${nomi.map((n) => `'coop:dm_menu_${n}'`).join(", ")})`).join(" || ");
// Nell'inventario e nella pausa Minecraft disegna un pupazzetto del giocatore (variable.is_paperdoll) che non ha una mano né una
// barra: lì queste domande danno errore a ogni fotogramma e riempiono il registro. Valgono 0 senza chiedere, come nelle righe di Jowa.
const fuoriDaiMenu = (formula) => `variable.is_paperdoll ? 0.0 : (${formula})`;
desc.scripts.pre_animation.unshift(
  // Colpo col calcio (tasto sinistro con la mira a Shift): lo fa partire lo script mettendo per un attimo nella barra il Menù
  // "_calcio" (realistiche.js, calcio). Il movimento del braccio (variable.attack_time) NON si usa: è uguale anche per "Lascia
  // oggetto" (Q, la ricarica), e le animazioni non possono distinguerli; lo script invece sa perché il braccio si è mosso.
  `variable.dm_ccolpo = ${fuoriDaiMenu(menu("calcio", "calcio_mira"))};`,
  `variable.dm_carma = ${fuoriDaiMenu(`query.is_item_name_any('slot.weapon.mainhand', 0, ${tutte})`)};`,
  "variable.dm_cvista = variable.dm_carma ? query.life_time : variable.dm_cvista;",
  // Niente "pugno" con l'arma in mano, e nemmeno con la mano vuota per un attimo mentre si ricarica con Q.
  "variable.attack_time = (variable.dm_carma || (!query.is_item_equipped('main_hand') && query.life_time - variable.dm_cvista < 0.5)) ? 0.0 : variable.attack_time;",
  `variable.dm_uso = ${fuoriDaiMenu(`(query.is_using_item && query.is_item_name_any('slot.weapon.mainhand', 0, ${tutte})) ? variable.dm_uso + query.delta_time : 0.0`)};`,
  // Mira col destro su PC e controller: l'arma in mano non si cambia (cambiarla interrompe il destro tenuto premuto); lo script
  // segnala la mira cambiando il Menù della barra con "coop:dm_menu_mira", uguale da vedere (realistiche.js).
  `variable.dm_segnale = ${fuoriDaiMenu(menu("mira", "calcio_mira"))};`,
);
// Un colpo nuovo è il segnale che si accende (dm_ccolpo da 0 a 1); da lì v.dm_ct conta i secondi. Lo leggono anche le armi in
// mano. Se l'arma lascia la mano o parte la ricarica (dm_wrc, secondi dalla ricarica) il colpo si interrompe.
desc.scripts.pre_animation.push(
  "variable.dm_cinizio = (variable.dm_ccolpo && !variable.dm_cprima) ? query.life_time : variable.dm_cinizio;",
  "variable.dm_cinizio = (!variable.dm_carma || (variable.dm_warma && variable.dm_wrc < query.life_time - variable.dm_cinizio)) ? -10.0 : variable.dm_cinizio;",
  "variable.dm_cprima = variable.dm_ccolpo;",
  "variable.dm_ct = query.life_time - variable.dm_cinizio;",
);
desc.scripts.initialize.push("variable.dm_uso = 0.0;", "variable.dm_segnale = 0.0;", "variable.dm_ccolpo = 0.0;", "variable.dm_carma = 0.0;", "variable.dm_cvista = -10.0;", "variable.dm_cinizio = -10.0;", "variable.dm_cprima = 0.0;", "variable.dm_ct = 10.0;");
desc.scripts.variables["variable.dm_ct"] = "public";
// Animazioni nostre (animations/dm_calcio.animation.json): mani in prima persona e corpo in terza, una per la pistola e una per i fucili.
const PISTOLA = "variable.dm_warma == 1.0", FUCILI = "(variable.dm_warma == 2.0 || variable.dm_fucile)";
for (const [nome, arma, persona] of [["pistola_mani", PISTOLA, "variable.is_first_person"], ["fucile_mani", FUCILI, "variable.is_first_person"], ["pistola_tp", PISTOLA, "!variable.is_first_person"], ["fucile_tp", FUCILI, "!variable.is_first_person"]]) {
  desc.animations[`dm_calcio_${nome}`] = `animation.coop_dm.calcio.${nome}`;
  desc.scripts.animate.push({ [`dm_calcio_${nome}`]: `${persona} && ${arma} && variable.dm_ct < ${DURATA_CALCIO[nome.split("_")[0]]}` });
}
desc.scripts.variables["variable.dm_mirato"] = "public";
const pre = desc.scripts.pre_animation;
// Anche l'attesa della ricarica (riga di Jowa) si chiede solo fuori dai menu.
const iAttesa = pre.findIndex((r) => r.startsWith("variable.dm_attesa = "));
if (iAttesa < 0) throw new Error("manca variable.dm_attesa nel giocatore di Jowa");
pre[iAttesa] = pre[iAttesa].replace(/= (.*);$/, (_, formula) => `= ${fuoriDaiMenu(formula)};`);
for (const nome of ["variable.dm_mirato", "variable.dm_wmirato"]) {
  const i = pre.findIndex((r) => r.startsWith(`${nome} = `));
  if (i < 0) throw new Error(`manca ${nome} nel giocatore di Jowa`);
  pre[i] = pre[i].replace(/&& (query\.is_item_name_any\([^)]*\));$/, "&& ($1 || variable.dm_uso > 0.15 || variable.dm_segnale);");
  if (!pre[i].includes("dm_uso")) throw new Error(`${nome} ha cambiato forma: ${pre[i]}`);
}
// Coltello (dalla versione delle lame): solo le sue parti del giocatore, cioè variabili dm_p*, animazioni "pugnale",
// mani del pugnale e suoni della lama. Le righe delle armi da fuoco di quella versione NON si prendono.
const lame = JSON.parse(rinomina(testo(`${DA_RP}entity/player.entity.json`, RAMO_LAME)))["minecraft:client_entity"].description;
// "variable.dm_p…" e non solo "dm_p…": altrimenti passano anche le righe del fucile ('coop:dm_precisione') e ne riscrivono la mira.
const diLama = (x) => /variable\.dm_p[a-z0-9]|pugnale|attack_body_rot_y = variable\.dm_parma/.test(typeof x === "string" ? x : JSON.stringify(x));
desc.scripts.initialize.push(...lame.scripts.initialize.filter((r) => /^variable\.dm_p/.test(r)));
pre.push(...lame.scripts.pre_animation.filter(diLama));
desc.scripts.animate.push(...lame.scripts.animate.filter(diLama));
for (const [k, v] of Object.entries(lame.scripts.variables)) if (/^variable\.dm_p/.test(k)) desc.scripts.variables[k] = v;
for (const [k, v] of Object.entries(lame.animations)) if (/pugnale/.test(k)) desc.animations[k] = v;
desc.geometry.dm_mani_pugnale = lame.geometry.dm_mani_pugnale;
desc.render_controllers.push(...lame.render_controllers.filter((r) => /mani_pugnale/.test(JSON.stringify(r))));
desc.sound_effects = { ...desc.sound_effects, ...lame.sound_effects };
if (!pre.some((r) => r.startsWith("variable.dm_parma")) || !desc.geometry.dm_mani_pugnale) throw new Error("il coltello di Jowa ha cambiato forma");
for (const nome of ["variable.dm_fucile", "variable.dm_mirato", "variable.dm_warma", "variable.dm_wmirato"])
  if (pre.filter((r) => r.startsWith(`${nome} = `)).length !== 1) throw new Error(`${nome} calcolata più volte: la mira tenendo premuto non funzionerebbe`);
// Mirando l'arma sta ferma: niente ondeggiamento della mano mentre si cammina (v.hand_bob, animazione di Minecraft
// first_person.walk). Il valore riparte da 0 e torna piano piano quando si smette di mirare.
pre.push("variable.hand_bob = (variable.dm_mirato || variable.dm_wmirato) ? 0.0 : variable.hand_bob;");
// Le copie dei pulsanti (_tasto) in mano valgono come l'arma: stanno in tutte le liste dei nomi in cui c'è l'arma.
const conCopie = (r) => r.replace(/'(coop:dm_(?:precisione|semiauto|assalto)(?:_mira)?)'/g, "'$1', '$1_tasto'");
desc.scripts.pre_animation = pre.map(conCopie);
if (/'coop:dm_(precisione|semiauto|assalto)/.test(JSON.stringify({ ...desc, scripts: { ...desc.scripts, pre_animation: [] } }))) throw new Error("nomi delle armi anche fuori da pre_animation: aggiungere le copie dei pulsanti");
scrivi(`${RP}entity/player.entity.json`, JSON.stringify(giocatore, null, 2) + "\n");

// Coltello: oggetto in mano, modelli, animazioni, mani, suoni.
scrivi(`${RP}attachables/realistiche/dm_coltello.json`, json(rinomina(testo(`${DA_RP}attachables/coltello.json`, RAMO_LAME))));
for (const m of ["coltello", "dino_mani_pugnale"])
  scrivi(`${RP}models/entity/realistiche/${m.replace("dino_", "dm_")}.geo.json`, json(rinomina(testo(`${DA_RP}models/entity/${m}.geo.json`, RAMO_LAME))));
scrivi(`${RP}animations/dm_realistiche_pugnali.animation.json`, json(rinomina(testo(`${DA_RP}animations/pugnali.animation.json`, RAMO_LAME))));
scrivi(`${RP}animation_controllers/dm_realistiche_pugnali.ac.json`, json(rinomina(testo(`${DA_RP}animation_controllers/pugnali.ac.json`, RAMO_LAME))));
scrivi(`${RP}textures/entity/dm_realistiche/coltello.png`, leggi(`${DA_RP}textures/entity/dino/coltello.png`, RAMO_LAME));
scrivi(`${RP}textures/items/dm_realistiche/coltello.png`, leggi(`${DA_RP}textures/items/dino/coltello.png`, RAMO_LAME));
const tuttiJowa = JSON.parse(testo(`${DA_RP}sounds/sound_definitions.json`, RAMO_LAME)).sound_definitions;
const suoniJowa = JSON.parse(rinomina(JSON.stringify(Object.fromEntries(Object.entries(tuttiJowa).filter(([k]) => k.startsWith("dino.lama."))))));
const suoni = JSON.parse(readFileSync(`${RP}sounds/sound_definitions.json`, "utf8"));
for (const k of Object.keys(suoniJowa)) if (k.startsWith("coop_dm.lama.")) suoni.sound_definitions[k] = suoniJowa[k];
scrivi(`${RP}sounds/sound_definitions.json`, JSON.stringify(suoni, null, 2) + "\n");
for (const n of [1, 2, 3]) scrivi(`${RP}sounds/dm_realistiche/lama${n}.ogg`, leggi(`${DA_RP}sounds/dino/lama${n}.ogg`, RAMO_LAME));

// Render controller: solo quelli delle armi e delle mani (gli altri sono dei dinosauri).
const rc = JSON.parse(testo(`${DA_RP}render_controllers/dino.render_controllers.json`));
rc.render_controllers = Object.fromEntries(Object.entries(rc.render_controllers).filter(([k]) => /fucile|mani|arma|mirino/.test(k)));
rc.render_controllers["controller.render.dino.mani_pugnale"] = JSON.parse(testo(`${DA_RP}render_controllers/dino.render_controllers.json`, RAMO_LAME)).render_controllers["controller.render.dino.mani_pugnale"];
scrivi(`${RP}render_controllers/dm_realistiche.render_controllers.json`, json(rinomina(JSON.stringify(rc))));

// Pulsanti sullo schermo (telefono): Mira, Spara, Ricarica. Tolti quelli del T-Rex in sella.
const hud = JSON.parse(rinomina(testo(`${DA_RP}ui/hud_screen.json`)));
hud.dm_tasti_gruppo.controls = hud.dm_tasti_gruppo.controls.filter((c) => !/sella/.test(Object.keys(c)[0]));

scrivi(`${RP}particles/dm_scia.particle.json`, json(rinomina(testo(`${DA_RP}particles/scia.particle.json`))));
// Foro del proiettile: il quadratino di Jowa (piatto sulla faccia) si vede da un lato solo, quindi su 3 facce su 6; anche
// orientandolo con una direzione restava così (provato il 13/12). Qui guarda sempre verso chi lo vede (lookat_xyz) e lo script
// lo mette 4 cm fuori dalla faccia: più del suo raggio (3,5 cm), così non entra mai nel blocco.
const foro = JSON.parse(rinomina(testo(`${DA_RP}particles/foro_xy.particle.json`)));
foro.particle_effect.description.identifier = "coop:dm_foro";
const quadro = foro.particle_effect.components["minecraft:particle_appearance_billboard"];
quadro.facing_camera_mode = "lookat_xyz";
scrivi(`${RP}particles/dm_foro.particle.json`, JSON.stringify(foro, null, 2) + "\n");
for (const t of ["foro", "fumo"]) scrivi(`${RP}textures/particle/dm_${t}.png`, leggi(`${DA_RP}textures/particle/dino_${t}.png`));

for (const t of ["fucile_dardi", "fucile_mirino", "pistola", "m16"]) scrivi(`${RP}textures/entity/dm_realistiche/${t}.png`, leggi(`${DA_RP}textures/entity/dino/${t}.png`));
for (const t of ["fucile_dardi", "pistola", "m16"]) scrivi(`${RP}textures/items/dm_realistiche/${t}.png`, leggi(`${DA_RP}textures/items/dino/${t}.png`));
const tasti = execFileSync("git", ["ls-tree", "--name-only", RAMO, `${DA_RP}textures/ui/dino/`]).toString().split("\n").filter((f) => /tasto_(mira|spara|ricarica)/.test(f));
for (const f of tasti) scrivi(`${RP}textures/ui/dm_realistiche/${f.split("/").pop()}`, leggi(f));

// ---------- barra della vita 0-100 (Impostazioni → Vita), nostra: usa lo stesso trucco dei pulsanti di Jowa ----------
// Lo script mette in coda alla barra d'azione il codice invisibile §h§v§<centinaia>§<decine>§<unità>; per ogni valore c'è
// un pannello (barra piena per quella parte + numero) che si vede solo se il codice c'è.
// png(larga, alta, colore) o png(larga, alta, [colore della riga 0, della riga 1, …]): l'ultimo colore vale per le righe dopo.
function png(larga, alta, colori) {
  const righe = typeof colori[0] === "number" ? [colori] : colori;
  const riga = (y) => Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: larga }, () => righe[Math.min(y, righe.length - 1)]).flat())]);
  const pezzo = (tipo, dati) => {
    const t = Buffer.concat([Buffer.from(tipo, "ascii"), dati]);
    const n = Buffer.alloc(4);
    n.writeUInt32BE(dati.length);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc32(t));
    return Buffer.concat([n, t, c]);
  };
  const testa = Buffer.alloc(13);
  testa.writeUInt32BE(larga, 0);
  testa.writeUInt32BE(alta, 4);
  testa.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzo("IHDR", testa), pezzo("IDAT", deflateSync(Buffer.concat(Array.from({ length: alta }, (_, y) => riga(y))))), pezzo("IEND", Buffer.alloc(0))]);
}
// Barra lunga quanto la barra degli oggetti (182), al posto dei cuori. Il colore dice quanta vita resta: verde, gialla, rossa.
// Le immagini sono piccole e si allungano: keep_ratio false, altrimenti il gioco le tiene quadrate (era il "quadratino").
scrivi(`${RP}textures/items/dm_realistiche/vuoto.png`, png(16, 16, [0, 0, 0, 0])); // icona delle copie dei pulsanti: non si vede
const COLORI_VITA = { verde: [[120, 230, 110, 255], [60, 180, 60, 255]], gialla: [[250, 225, 90, 255], [220, 175, 30, 255]], rossa: [[245, 90, 80, 255], [200, 35, 35, 255]] };
scrivi(`${RP}textures/ui/dm_realistiche/vita_vuota.png`, png(4, 4, [12, 12, 12, 200]));
for (const [nome, righe] of Object.entries(COLORI_VITA)) scrivi(`${RP}textures/ui/dm_realistiche/vita_${nome}.png`, png(4, 4, righe));
const LARGA = 182, ALTA = 9;
for (let v = 0; v <= 100; v++) {
  const codice = `§h§v§${Math.floor(v / 100)}§${Math.floor(v / 10) % 10}§${v % 10}`;
  const colore = v > 60 ? "verde" : v > 30 ? "gialla" : "rossa";
  const parti = [{ fondo: { type: "image", texture: "textures/ui/dm_realistiche/vita_vuota", size: [LARGA, ALTA], keep_ratio: false, layer: 0 } }];
  if (v > 0) parti.push({ piena: { type: "image", texture: `textures/ui/dm_realistiche/vita_${colore}`, size: [Math.max(1, Math.round(((LARGA - 2) * v) / 100)), ALTA - 2], keep_ratio: false, anchor_from: "left_middle", anchor_to: "left_middle", offset: [1, 0], layer: 1 } });
  parti.push({ numero: { type: "label", text: `${v} HP`, color: [1, 1, 1], shadow: true, font_scale_factor: 0.8, layer: 2, localize: false } });
  hud.dm_tasti_gruppo.controls.push({
    [`vita_${v}`]: { type: "panel", size: [LARGA, ALTA], anchor_from: "bottom_middle", anchor_to: "bottom_middle", offset: [0, -31], layer: 3, visible: `(not (($dm_t - '${codice}') = $dm_t))`, controls: parti },
  });
}
scrivi(`${RP}ui/hud_screen.json`, JSON.stringify(hud, null, 2) + "\n");

// ---------- behavior pack: gli oggetti (la logica è in realistiche.js) ----------
for (const [da, a] of ARMI) {
  const it = JSON.parse(rinomina(testo(`${DA_BP}items/${da}.json`)));
  const d = it["minecraft:item"];
  d.description.identifier = `coop:dm_${a}`;
  const base = a.replace("_mira", "");
  d.components["minecraft:icon"] = `coop_dm_${base}`;
  d.components["minecraft:display_name"] = { value: `item.coop:dm_${base}.name` };
  d.components["minecraft:tags"] = { tags: ["coop:dm_arma_fuoco", "coop:dm_realistica"] };
  // L'attesa la fa partire lo script a ogni colpo (startItemCooldown). Quella automatica di Minecraft parte quando si comincia
  // a usare l'oggetto (tasto destro per mirare) e le animazioni la leggevano come un colpo: durata 0, resta solo la categoria.
  if (!d.components["minecraft:cooldown"]) throw new Error(`${a}: manca l'attesa (cooldown) che leggono le animazioni`);
  d.components["minecraft:cooldown"].duration = 0;
  // Il tasto destro non deve "usare" l'arma (come tendere un arco): mentre si usa un oggetto Minecraft ignora il sinistro e
  // mirando non si poteva sparare. Senza use_modifiers il destro arriva allo script (itemUse) e la mira la fa realistiche.js.
  delete d.components["minecraft:use_modifiers"];
  // Colpo col calcio dell'arma (tasto sinistro): con la mira a Shift il sinistro non spara, colpisce.
  d.components["minecraft:damage"] = 5;
  it.format_version = "1.26.60";
  scrivi(`${BP}items/realistiche/dm_${a}.json`, JSON.stringify(it, null, 2) + "\n");
  d.description.identifier = `coop:dm_${a}_tasto`;
  d.components["minecraft:icon"] = "coop_dm_vuoto";
  scrivi(`${BP}items/realistiche/dm_${a}_tasto.json`, JSON.stringify(it, null, 2) + "\n");
}
{
  const it = JSON.parse(rinomina(testo(`${DA_BP}items/coltello.json`, RAMO_LAME)));
  const c = it["minecraft:item"].components;
  c["minecraft:icon"] = "coop_dm_coltello";
  c["minecraft:display_name"] = { value: "item.coop:dm_coltello.name" };
  c["minecraft:tags"] = { tags: [...(c["minecraft:tags"]?.tags ?? []), "coop:dm_realistica"] };
  it.format_version = "1.26.60";
  scrivi(`${BP}items/realistiche/dm_coltello.json`, JSON.stringify(it, null, 2) + "\n");
}
console.log(`Armi di Jowa copiate: armi da fuoco da ${RAMO}, coltello da ${RAMO_LAME}.`);
