// Eclissi Viola: la riga sopra gli oggetti. I messaggi passano tutti da qui (avvisa): per qualche secondo hanno la
// precedenza, poi la riga torna a mostrare Sangue e Frenesia (frenesia.js).
import { system } from "@minecraft/server";

const occupata = new Map(); // id del giocatore → tick fino a cui c'è un messaggio
export function avvisa(player, messaggio, tick = 50) {
  occupata.set(player.id, system.currentTick + tick);
  player.onScreenDisplay.setActionBar(messaggio);
}
// Per qualche istante niente riga di Sangue e Frenesia, senza scrivere niente.
export const riposaBarra = (player, tick) => occupata.set(player.id, system.currentTick + tick);
export const barraLibera = (player) => system.currentTick >= (occupata.get(player.id) ?? 0);
