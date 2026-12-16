// La barra in basso (barra d'azione) del Deathmatch è una sola e la usano tutti: il testo (tempo, punti, colpi), i codici
// invisibili dei pulsanti delle armi realistiche (solo da telefono) e quelli della barra della vita 0-100 (ui/hud_screen.json).
// Si riscrive solo quando cambia qualcosa: ogni riscrittura ricrea i pulsanti e un tocco in corso si perde (consiglio di Jowa).
// Qui anche fame (non cala e non si vede), cuori nascosti quando la vita è a barra e il nome dell'oggetto preso in mano:
// quello di Minecraft è nascosto perché sotto il nome delle armi bloccate aggiunge ogni volta "gli oggetti bloccati non possono…".
import { world, system, HudVisibility, HudElement, GameMode } from "@minecraft/server";
import { codiceVita, puntiVita } from "./stati.js";

const NASCOSTO = "§h§u§p"; // il testo non si vede: restano pulsanti e vita
const TIENI = 40; // un testo "fisso" (tempo e punti) si riscrive almeno ogni 2 secondi, così non sbiadisce
const sicuro = (f, d) => {
  try {
    return f();
  } catch {
    return d;
  }
};

let vitaABarra = false;
const ultimi = new Map(); // id -> { testo, tasti, tieni, da (quando è arrivato il testo), scritto, t, oggetto, nome, nomeFino }
const NOME_TICK = 40; // il nome dell'oggetto preso in mano resta 2 secondi

/** "cuori" o "barra" (Impostazioni → Vita) */
export function impostaVita(stile) {
  vitaABarra = stile === "barra";
  for (const p of world.getAllPlayers()) aggiornaVisibilita(p, true);
}

/** scrive nella barra in basso. testo "" = nessun testo; tasti = codici dei pulsanti; tieni = testo da tenere visibile */
export function barra(p, testo, tasti = "", tieni = false) {
  const u = ultimi.get(p.id) ?? {};
  if (u.testo !== testo) u.da = system.currentTick;
  Object.assign(u, { testo, tasti, tieni });
  ultimi.set(p.id, u);
  scrivi(p, u);
}

// Le armi "_mira" e le copie dei pulsanti "_tasto" sono la stessa arma: il nome non ricompare quando si mira o si tocca un pulsante.
const base = (id) => id?.replace(/(_mira)?(_tasto)?$/, "");
function scrivi(p, u, forza = false) {
  const ora = system.currentTick;
  const inMano = sicuro(() => p.getComponent("minecraft:inventory").container.getItem(p.selectedSlotIndex));
  if (base(inMano?.typeId) !== u.oggetto) {
    u.oggetto = base(inMano?.typeId);
    // Le nostre: la chiave del nome è quella di texts/*.lang (la versione "_mira" ha il nome dell'arma); le altre: quella del gioco.
    u.nome = !inMano ? "" : u.oggetto.startsWith("coop:") ? `item.${u.oggetto}.name` : sicuro(() => inMano.localizationKey, "");
    u.nomeFino = ora + NOME_TICK;
  }
  const nome = u.nome && ora < u.nomeFino ? u.nome : "";
  const vivo = u.testo && (u.tieni || ora - (u.da ?? 0) < 60);
  // In Creativa (Costruisci mappe) e da spettatore la barra non c'è, come i cuori di Minecraft.
  const senzaVita = [GameMode.Creative, GameMode.Spectator].includes(sicuro(() => p.getGameMode()));
  const vita = vitaABarra && !senzaVita ? codiceVita(puntiVita(sicuro(() => p.getComponent("minecraft:health"))?.currentValue ?? 20, 20)) : "";
  const resto = (vivo ? (nome ? "\n" : "") + u.testo : nome ? "" : NASCOSTO) + (u.tasti ?? "") + vita;
  const tutto = `${nome}|${resto}`;
  if (!forza && tutto === u.scritto && !(u.tieni && ora - (u.t ?? 0) >= TIENI) && ora - (u.t ?? 0) < 600) return;
  u.scritto = tutto;
  u.t = ora;
  sicuro(() => p.onScreenDisplay.setActionBar(nome ? { rawtext: [{ translate: nome }, { text: resto }] } : resto));
}

const nascosti = new Map(); // id -> vita a barra quando si sono nascosti i cuori
function aggiornaVisibilita(p, forza = false) {
  if (!forza && nascosti.get(p.id) === vitaABarra) return;
  nascosti.set(p.id, vitaABarra);
  sicuro(() => p.onScreenDisplay.setHudVisibility(HudVisibility.Reset, [HudElement.Health]));
  const via = [HudElement.Hunger, HudElement.ItemText];
  if (vitaABarra) via.push(HudElement.Health);
  sicuro(() => p.onScreenDisplay.setHudVisibility(HudVisibility.Hide, via));
}

// Ogni tick (per far comparire subito il nome dell'oggetto): la barra si riscrive solo se qualcosa cambia; la fame resta piena.
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    aggiornaVisibilita(p);
    if (!sicuro(() => p.getEffect("saturation"))) sicuro(() => p.addEffect("saturation", 20000000, { amplifier: 255, showParticles: false }));
    const u = ultimi.get(p.id) ?? { testo: "", tasti: "" };
    ultimi.set(p.id, u);
    scrivi(p, u);
  }
}, 1);

world.afterEvents.playerSpawn.subscribe(({ player }) => {
  nascosti.delete(player.id);
  const u = ultimi.get(player.id);
  if (u) scrivi(player, u, true); // dopo la rinascita il gioco può aver ricreato lo schermo
});
world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  ultimi.delete(playerId);
  nascosti.delete(playerId);
});
