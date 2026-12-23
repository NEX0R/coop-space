// Eclissi Viola: lo stato di Sangue e statistiche di un giocatore (regole 22-24), salvato sul giocatore.
import { statoPulito } from "./logica.js";

const STATO = "coop:ev_stato"; // sul giocatore: { sangue, punti, livelli: { vigore, forza, rapidita, concentrazione } }

export function leggiStato(player) {
  try {
    return statoPulito(JSON.parse(String(player.getDynamicProperty(STATO) ?? "{}")));
  } catch {
    return statoPulito({});
  }
}
export const salvaStato = (player, stato) => player.setDynamicProperty(STATO, JSON.stringify(statoPulito(stato)));
export const livello = (player, nome) => leggiStato(player).livelli[nome] ?? 0;
