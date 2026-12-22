// Controllo delle ricette, usato da scripts/verify.mjs (npm run verify). Niente IA: zero token.
// Il validatore Mojang lascia passare quasi tutte le ricette rotte (provato il 20/12/2026: 2 su 31 fermate,
// con questo controllo 30 su 31), e nel gioco una ricetta rotta semplicemente non compare.
// Non controlla se un "tag" esiste: non c'è un elenco completo.
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import * as datiMojang from "@minecraft/vanilla-data";

const elenca = (dir) =>
  !existsSync(dir) ? [] : readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? elenca(p) : p.endsWith(".json") ? [p] : [];
  });
const leggi = (file) => JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/^\s*\/\/.*$/gm, ""));

const BANCHI = new Set(["crafting_table", "stonecutter", "cartography_table", "furnace", "blast_furnace", "smoker",
  "campfire", "soul_campfire", "brewing_stand", "smithing_table", "deprecated"]);
const CAMPI = {
  "minecraft:recipe_shaped": ["pattern", "key", "result"],
  "minecraft:recipe_shapeless": ["ingredients", "result"],
  "minecraft:recipe_furnace": ["input", "output"],
  "minecraft:recipe_brewing_mix": ["input", "reagent", "output"],
  "minecraft:recipe_brewing_container": ["input", "reagent", "output"],
  "minecraft:recipe_smithing_transform": ["template", "base", "addition", "result"],
  "minecraft:recipe_smithing_trim": ["template", "base", "addition"],
};
// Campi di un altro tipo di ricetta: il gioco li ignora e la ricetta resta vuota o sbagliata.
const ESTRANEI = {
  "minecraft:recipe_shaped": ["ingredients"],
  "minecraft:recipe_shapeless": ["pattern", "key"],
};

// Nomi che mancano in @minecraft/vanilla-data ma che il gioco accetta: li usano le ricette ufficiali Mojang.
const VECCHI_NOMI = [
  "appleenchanted", "banner_pattern", "boat", "calcite_pillar", "calcite_slab", "calcite_stairs", "calcite_wall",
  "carpet", "carrotonastick", "chain", "chest_boat", "chiseled_packed_ice", "chorus_fruit_popped", "cooked_fish",
  "darkoak_sign", "dye", "emptymap", "fish", "horsearmorgold", "horsearmoriron", "horsearmorleather", "log", "log2",
  "melon", "muttonCooked", "muttonRaw", "netherstar", "packed_ice_brick_slab", "packed_ice_brick_stairs",
  "packed_ice_brick_wall", "packed_ice_bricks", "polished_calcite", "polished_calcite_brick_slab",
  "polished_calcite_brick_stairs", "polished_calcite_brick_wall", "polished_calcite_bricks", "polished_calcite_slab",
  "polished_calcite_stairs", "polished_calcite_wall", "record_5", "sealantern", "sign", "skull", "snow_brick_slab",
  "snow_brick_stairs", "snow_brick_wall", "snow_bricks", "speckled_melon", "turtle_shell_piece", "wood",
];

/** Torna [{file, testo}]. `vanilla` e `nostri` sono insiemi di id. */
export function controllaRicette(cartella, { vanilla, nostri }) {
  const errori = [];
  const viste = new Map();
  const file = elenca(cartella).filter((f) => /[\\/]recipes[\\/]/.test(f));
  for (const f of file) {
    const rel = relative(cartella, f);
    const err = (testo) => errori.push({ file: rel, testo });
    let j;
    try { j = leggi(f); } catch (e) { err(`JSON non leggibile: ${e.message}`); continue; }
    const tipi = Object.keys(j).filter((k) => k !== "format_version" && k !== "$schema");
    if (!j.format_version) err(`manca "format_version".`);
    if (tipi.length !== 1) { err(`ci deve essere una sola ricetta per file, trovate ${tipi.length}.`); continue; }
    const tipo = tipi[0], r = j[tipo];
    if (!CAMPI[tipo]) { err(`tipo di ricetta sconosciuto "${tipo}".`); continue; }
    const id = r.description?.identifier;
    if (!id) err(`manca description.identifier.`);
    else if (viste.has(id)) err(`l'id ${id} è già usato in ${viste.get(id)}.`);
    else viste.set(id, rel);
    if (!Array.isArray(r.tags) || !r.tags.length) err(`manca "tags": la ricetta non compare in nessun banco.`);
    else for (const t of r.tags) if (!BANCHI.has(t)) err(`banco sconosciuto "${t}" in tags.`);
    for (const c of CAMPI[tipo]) if (r[c] === undefined) err(`manca "${c}".`);
    for (const c of ESTRANEI[tipo] ?? []) if (r[c] !== undefined) err(`"${c}" non vale per ${tipo}.`);

    const oggetto = (v, dove) => {
      if (v === undefined) return;
      if (typeof v === "string") v = { item: v };
      if (Array.isArray(v)) { if (!v.length) err(`${dove} è vuoto.`); v.forEach((x) => oggetto(x, dove)); return; }
      if (v === null || typeof v !== "object") { err(`${dove} non è un oggetto valido.`); return; }
      if (v.tag !== undefined) return; // i tag non hanno un elenco completo: non si controllano
      if (typeof v.item !== "string" || !v.item) { err(`${dove} non dice quale oggetto ("item" o "tag").`); return; }
      if (v.count !== undefined && (!Number.isInteger(v.count) || v.count < 1 || v.count > 64)) err(`${dove}: "count" deve essere un numero intero da 1 a 64.`);
      const parti = v.item.split(":");
      const nome = parti.length === 1 ? `minecraft:${v.item}` : parti.slice(0, 2).join(":"); // "minecraft:dye:4" = vecchia forma con il dato
      const spazio = nome.split(":")[0];
      if (spazio === "minecraft" ? !vanilla.has(nome) : !nostri.has(nome)) err(`${dove}: l'oggetto "${v.item}" non esiste.`);
    };
    for (const c of ["result", "input", "output", "reagent", "template", "base", "addition"]) if (!(tipo.includes("brewing") && /^minecraft:potion_type:/.test(r[c]))) oggetto(r[c], `"${c}"`);
    if (Array.isArray(r.unlock)) r.unlock.forEach((u) => { if (!u?.context) oggetto(u, `"unlock"`); });

    if (tipo === "minecraft:recipe_shaped" && r.pattern !== undefined) {
      const p = r.pattern, key = r.key ?? {};
      if (!Array.isArray(p) || !p.length || p.length > 3 || p.some((x) => typeof x !== "string" || !x.length || x.length > 3)) err(`"pattern" deve avere da 1 a 3 righe, ognuna da 1 a 3 caratteri.`);
      else {
        // Righe di lunghezza diversa: NON è un errore, le usa anche Mojang (55 ricette ufficiali).
        const usati = new Set(p.join("").replace(/ /g, ""));
        if (!usati.size) err(`"pattern" è vuoto.`);
        for (const c of usati) if (!(c in key)) err(`"pattern" usa "${c}" ma in "key" non c'è.`);
        for (const c of Object.keys(key)) if (c.length !== 1) err(`la chiave "${c}" deve essere un solo carattere.`); else if (!usati.has(c)) err(`"key" definisce "${c}" ma "pattern" non lo usa.`);
      }
      for (const [c, v] of Object.entries(key)) oggetto(v, `"key" ${c}`);
    }
    if (tipo === "minecraft:recipe_shapeless" && r.ingredients !== undefined) {
      if (!Array.isArray(r.ingredients) || !r.ingredients.length) err(`"ingredients" deve essere un elenco non vuoto.`);
      else {
        r.ingredients.forEach((v, n) => oggetto(v, `ingrediente ${n + 1}`));
        if (r.ingredients.reduce((s, v) => s + (v?.count ?? 1), 0) > 9) err(`più di 9 ingredienti: non entrano nel banco.`);
      }
    }
  }
  return { errori, controllate: file.length };
}

/** Id Mojang (oggetti e blocchi) dal pacchetto vanilla-data, più gli id definiti nei nostri pack. */
export function idNoti(cartella) {
  const d = datiMojang.default ?? datiMojang;
  const vanilla = new Set([...VECCHI_NOMI.map((n) => `minecraft:${n}`), ...Object.values(d.MinecraftItemTypes), ...Object.values(d.MinecraftBlockTypes)]);
  const nostri = new Set();
  for (const f of elenca(cartella).filter((x) => /[\\/](items|blocks)[\\/]/.test(x))) {
    try {
      const j = leggi(f);
      const id = (j["minecraft:item"] ?? j["minecraft:block"])?.description?.identifier;
      if (id) nostri.add(id);
    } catch { /* lo segnala già il controllo del JSON */ }
  }
  return { vanilla, nostri };
}
