// "Unlock": toglie i limiti della bacchetta e dello scavo multiplo, solo in creativa (deciso da Nexor l'11/12).
// Un solo interruttore per giocatore, uguale nel menu della bacchetta e in quello di picconi, asce e pale.
// Con Unlock acceso le misure si scrivono: casella vuota = infinito, 0 = zero. Anche i blocchi per colpo.
// "Infinito" nel gioco ha un tetto pratico: si lavora solo dove il mondo è caricato e un colpo non deve
// bloccare il gioco. Per questo infinito vale INFINITO_LATO per lato e INFINITO_BLOCCHI per colpo.
// Solo API stabili: @minecraft/server 2.11.0 e @minecraft/server-ui 2.3.0.
import { GameMode } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";

export const INFINITO_LATO = 256;
// Bedrock e blocchi protetti: in sopravvivenza né attrezzi né bacchetta li toccano; in creativa sì.
export const BLOCCHI_PROTETTI = new Set([
  "minecraft:bedrock", "minecraft:barrier", "minecraft:command_block", "minecraft:chain_command_block",
  "minecraft:repeating_command_block", "minecraft:structure_block", "minecraft:jigsaw", "minecraft:end_portal_frame",
  "minecraft:end_portal", "minecraft:portal", "minecraft:reinforced_deepslate", "minecraft:light_block",
  "minecraft:allow", "minecraft:deny", "minecraft:border_block",
]);
export const INFINITO_BLOCCHI = 250000;
const PROP_UNLOCK = "coop:unlock";

/** { attivo, blocchi } — blocchi: numero, oppure null = infinito */
export function leggiUnlock(player) {
  try {
    const testo = player.getDynamicProperty(PROP_UNLOCK);
    if (typeof testo === "string") return { attivo: false, blocchi: null, ...JSON.parse(testo) };
  } catch {}
  return { attivo: false, blocchi: null };
}

export function salvaUnlock(player, unlock) {
  player.setDynamicProperty(PROP_UNLOCK, JSON.stringify(unlock));
}

/**
 * I limiti da usare adesso: con Unlock acceso e in creativa quelli "infiniti", altrimenti quelli normali.
 * @returns {{ sbloccato: boolean, massimo: number, lato: number }}
 */
export function limiti(player, massimoNormale, latoNormale = 15) {
  const unlock = leggiUnlock(player);
  if (unlock.attivo && player.getGameMode() === GameMode.Creative) {
    return { sbloccato: true, massimo: unlock.blocchi ?? INFINITO_BLOCCHI, lato: INFINITO_LATO };
  }
  return { sbloccato: false, massimo: massimoNormale, lato: latoNormale };
}

/** Testo scritto -> numero (0 compreso), null = infinito (casella vuota), undefined = non valido. */
export function leggiNumero(testo) {
  const t = String(testo ?? "").trim().replace(/[∞]/g, "");
  if (t === "") return null;
  const n = Number(t.replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.floor(n);
}

export const scriviNumero = (v) => (v === null || v === undefined ? "∞" : String(v));

/** Misura da usare: null = infinito (il lato massimo), poi tra minimo e lato. */
export function misura(v, lato, minimo = 1) {
  if (v === null) return lato;
  return Math.max(minimo, Math.min(lato, Math.floor(Number(v ?? 1))));
}

/**
 * Il modulo con le misure scritte a mano (Unlock acceso). Restituisce i valori nuovi (null = infinito) o
 * undefined se il giocatore chiude il modulo. Un numero scritto male lascia il valore di prima.
 */
export async function chiediMisure(mostra, player, titolo, misure, nomi, valori, nota) {
  const form = new ModalFormData().title(titolo).label(nota);
  for (const m of misure) {
    const v = valori[m];
    form.textField(`${nomi[m]} (vuoto = infinito)`, "vuoto = infinito", { defaultValue: v === null ? "" : String(v ?? 1) });
  }
  form.submitButton("Fatto");
  const risposta = await mostra(form, player);
  if (risposta.canceled || !risposta.formValues) return undefined;
  const testi = risposta.formValues.filter((v) => typeof v === "string");
  const nuovi = {};
  misure.forEach((m, i) => {
    const n = leggiNumero(testi[i]);
    nuovi[m] = n === undefined ? valori[m] : n;
  });
  return nuovi;
}

/** Il modulo di Unlock (interruttore e blocchi per colpo). Si apre dai due menu. */
export async function menuUnlock(mostra, player) {
  const unlock = leggiUnlock(player);
  const creativa = player.getGameMode() === GameMode.Creative;
  const form = new ModalFormData()
    .title("Unlock")
    .label(
      creativa
        ? `Toglie i limiti di bacchette e attrezzi: misure e blocchi per colpo da 0 a infinito.\nInfinito = fino a ${INFINITO_LATO} blocchi per lato e ${INFINITO_BLOCCHI} per colpo, dove il mondo è caricato.`
        : "§eUnlock funziona solo in creativa: in sopravvivenza restano i limiti di ogni materiale."
    )
    .toggle("Unlock acceso", { defaultValue: unlock.attivo })
    .textField("Blocchi per colpo (vuoto = infinito)", "vuoto = infinito", { defaultValue: unlock.blocchi === null ? "" : String(unlock.blocchi) })
    .submitButton("Fatto");
  const risposta = await mostra(form, player);
  if (risposta.canceled || !risposta.formValues) return;
  const attivo = risposta.formValues.find((v) => typeof v === "boolean") ?? unlock.attivo;
  const n = leggiNumero(risposta.formValues.find((v) => typeof v === "string"));
  const nuovo = { attivo, blocchi: n === undefined ? unlock.blocchi : n };
  salvaUnlock(player, nuovo);
  player.onScreenDisplay.setActionBar(
    !attivo ? "§aUnlock spento: limiti normali." : `§aUnlock acceso: ${scriviNumero(nuovo.blocchi)} blocchi per colpo${creativa ? "" : " §e(solo in creativa)"}`
  );
}
