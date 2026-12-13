// Armeria del Deathmatch: copia dentro i pack del Deathmatch le armi da fuoco, il machete e l'armatura militare
// di Terra Bruciata (mod di Lepsy e Nexor), con nomi interni "coop:dm_…". Così il Deathmatch non rifà da zero armi
// già pronte ed equilibrate, e funziona anche da solo nel suo mondo (Terra Bruciata, entrando, porta nel bunker).
// Quando le armi di Terra Bruciata cambiano, si rilancia: npm run armeria-deathmatch [-- <ramo o commit>]
// Senza ramo legge addon/ se Terra Bruciata c'è già, altrimenti il ramo origin/terra-bruciata-prologo.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const radice = join(dirname(fileURLToPath(import.meta.url)), "..");
const BP_TB = "addon/behavior_packs/terra_bruciata_bp";
const RP_TB = "addon/resource_packs/terra_bruciata_rp";
const BP = join(radice, "addon/behavior_packs/deathmatch_bp");
const RP = join(radice, "addon/resource_packs/deathmatch_rp");

// Le armi che il Deathmatch usa (scelta di Nexor del 12/12: solo armi da fuoco, un'arma bianca e l'armatura militare).
export const ARMI_FUOCO = ["carabina", "fucile_caccia", "fucile_aurora", "pistola_revisionata", "revolver"];
export const ARMA_BIANCA = "machete";
export const ARMATURA = ["militare_elmo", "militare_corpetto", "militare_gambali", "militare_stivali"];
const TUTTI = [...ARMI_FUOCO, ARMA_BIANCA, ...ARMATURA];

const argomento = process.argv[2];
const daAddon = !argomento && existsSync(join(radice, BP_TB));
const ramo = argomento ?? "origin/terra-bruciata-prologo";
const leggi = (percorso) =>
  daAddon ? readFileSync(join(radice, percorso)) : execFileSync("git", ["show", `${ramo}:${percorso}`], { cwd: radice, maxBuffer: 64 << 20 });
const leggiTesto = (percorso) => leggi(percorso).toString("utf8").replace(/^﻿/, "");
const scrivi = (file, dati) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, dati);
};
const json = (d) => JSON.stringify(d, null, 2) + "\n";

// Da un nome di Terra Bruciata al nome del Deathmatch, in qualsiasi file.
function rinomina(testo) {
  for (const id of TUTTI) {
    testo = testo
      .replaceAll(`"coop:${id}"`, `"coop:dm_${id}"`)
      .replaceAll(`item.coop:${id}.name`, `item.coop:dm_${id}.name`)
      .replaceAll(`"coop_${id}"`, `"coop_dm_${id}"`)
      .replaceAll(`geometry.coop.${id}"`, `geometry.coop.dm_${id}"`)
      .replaceAll(`textures/items/${id}"`, `textures/items/dm_${id}"`);
  }
  return testo
    .replaceAll("animation.coop.arma", "animation.coop.dm_arma")
    .replaceAll("textures/entity/armi/", "textures/entity/dm_armi/")
    .replaceAll("textures/models/armor/militare_", "textures/models/armor/dm_militare_")
    .replaceAll('"coop:pistola"', '"coop:dm_arma"')
    .replaceAll('"coop:pistola_tb"', '"coop:dm_arma_fuoco"')
    .replaceAll('"coop:arma_tb"', '"coop:dm_arma_bianca"')
    .replaceAll('"coop:armatura_militare"', '"coop:dm_armatura"');
}

const prodotti = [];
const segna = (file) => prodotti.push(file.slice(radice.length + 1).replaceAll("\\", "/"));

// 1. Oggetti (logica): nel Deathmatch le armi non si consumano e non si incantano.
const cartellaOggetti = join(BP, "items/armeria");
rmSync(cartellaOggetti, { recursive: true, force: true });
for (const id of TUTTI) {
  const dati = JSON.parse(rinomina(leggiTesto(`${BP_TB}/items/${id}.json`)));
  const c = dati["minecraft:item"].components;
  delete c["minecraft:durability"];
  delete c["minecraft:enchantable"];
  dati["minecraft:item"].description.menu_category = { category: "equipment", group: "minecraft:itemGroup.name.sword" };
  if (id.startsWith("militare_")) delete dati["minecraft:item"].description.menu_category.group;
  const file = join(cartellaOggetti, `dm_${id}.json`);
  scrivi(file, json(dati));
  segna(file);
}

// 2. Grafica: icone, modelli in mano, armatura indossata, animazioni, suoni.
const texture = JSON.parse(readFileSync(join(RP, "textures/item_texture.json"), "utf8"));
const textureTb = JSON.parse(leggiTesto(`${RP_TB}/textures/item_texture.json`)).texture_data;
for (const k of Object.keys(texture.texture_data)) if (/^coop_dm_/.test(k)) delete texture.texture_data[k];
for (const id of TUTTI) {
  const voce = textureTb[`coop_${id}`];
  if (!voce) throw new Error(`Terra Bruciata non registra l'icona coop_${id}.`);
  texture.texture_data[`coop_dm_${id}`] = { textures: `textures/items/dm_${id}` };
  const png = join(RP, `textures/items/dm_${id}.png`);
  scrivi(png, leggi(`${RP_TB}/${voce.textures}.png`));
  segna(png);
}
scrivi(join(RP, "textures/item_texture.json"), json(texture));

const attaccati = join(RP, "attachables/armeria");
rmSync(attaccati, { recursive: true, force: true });
const textureUsate = new Set();
for (const id of [...ARMI_FUOCO, ...ARMATURA]) {
  const testo = rinomina(leggiTesto(`${RP_TB}/attachables/${id}.json`));
  const file = join(attaccati, `dm_${id}.json`);
  scrivi(file, testo);
  segna(file);
  for (const t of Object.values(JSON.parse(testo)["minecraft:attachable"].description.textures)) {
    if (t.startsWith("textures/entity/dm_armi/") || t.startsWith("textures/models/armor/dm_militare_")) textureUsate.add(t);
  }
}
for (const t of textureUsate) {
  const originale = t.replace("dm_armi/", "armi/").replace("armor/dm_militare_", "armor/militare_");
  const file = join(RP, `${t}.png`);
  scrivi(file, leggi(`${RP_TB}/${originale}.png`));
  segna(file);
}
for (const id of ARMI_FUOCO) {
  const file = join(RP, `models/entity/dm_armi/dm_${id}.geo.json`);
  scrivi(file, rinomina(leggiTesto(`${RP_TB}/models/entity/armi/${id}.geo.json`)));
  segna(file);
}
const animazioni = join(RP, "animations/dm_armi.animation.json");
scrivi(animazioni, rinomina(leggiTesto(`${RP_TB}/animations/armi.animation.json`)));
segna(animazioni);

// 3. Dati delle armi e suoni: la tabella PISTOLE di Terra Bruciata (danno, cadenza, raffica…), senza inceppamenti.
const temp = join(radice, "out", "armeria-deathmatch");
mkdirSync(temp, { recursive: true });
const gradiFile = join(temp, "gradi.mjs");
writeFileSync(gradiFile, leggiTesto(`${BP_TB}/scripts/gradi.js`));
const gradi = await import(pathToFileURL(gradiFile).href + `?v=${Date.now()}`);
const armi = {};
const suoni = { format_version: "1.20.20", sound_definitions: {} };
const definizioniTb = JSON.parse(leggiTesto(`${RP_TB}/sounds/sound_definitions.json`)).sound_definitions;
for (const id of ARMI_FUOCO) {
  const a = gradi.PISTOLE[id];
  if (!a) throw new Error(`Terra Bruciata non ha i dati di ${id}.`);
  const suono = a.suono.replace("coop.tb.", "coop.dm.");
  armi[id] = { ...a, inceppa: 0, suono };
  const def = structuredClone(definizioniTb[a.suono]);
  for (const s of def.sounds) {
    const wav = join(RP, `${s.name.replace("sounds/tb/", "sounds/dm/")}.wav`);
    scrivi(wav, leggi(`${RP_TB}/${s.name}.wav`));
    segna(wav);
    s.name = s.name.replace("sounds/tb/", "sounds/dm/");
  }
  suoni.sound_definitions[suono] = def;
}
scrivi(join(RP, "sounds/sound_definitions.json"), json(suoni));
const datiJs = join(BP, "scripts/armeria_dati.js");
scrivi(
  datiJs,
  `// Creato da scripts/armeria-deathmatch.mjs con i dati di Terra Bruciata (${daAddon ? "addon/" : ramo}): non modificarlo a mano.\n` +
    `export const ARMI = ${JSON.stringify(armi, null, 2)};\n` +
    `export const TICK_RAFFICA = ${gradi.TICK_RAFFICA};\n` +
    `export ${gradi.conDispersione.toString()}\n`,
);
segna(datiJs);

// 4. Nomi: gli stessi di Terra Bruciata, tra due righe di commento (il resto del file resta com'è).
for (const lingua of ["it_IT", "en_US"]) {
  const righe = leggiTesto(`${RP_TB}/texts/${lingua}.lang`).split(/\r?\n/);
  const nomi = TUTTI.map((id) => {
    const r = righe.find((x) => x.startsWith(`item.coop:${id}.name=`));
    if (!r) throw new Error(`Manca il nome ${lingua} di ${id} in Terra Bruciata.`);
    return rinomina(r);
  });
  const file = join(RP, `texts/${lingua}.lang`);
  const vecchio = readFileSync(file, "utf8").replace(/## armeria[\s\S]*## fine armeria\r?\n?/, "").trimEnd();
  writeFileSync(file, `${vecchio}\n## armeria (da Terra Bruciata, scripts/armeria-deathmatch.mjs)\n${nomi.join("\n")}\n## fine armeria\n`);
}

console.log(`Armeria del Deathmatch aggiornata da ${daAddon ? "addon/" : ramo}: ${TUTTI.length} oggetti, ${prodotti.length} file.`);
