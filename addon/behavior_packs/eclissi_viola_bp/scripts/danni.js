// Eclissi Viola: quanto fanno male i colpi dei giocatori (regola 31) e la Sete (regola 33).
// Tutto si somma nel colpo stesso (beforeEvents.entityHurt): un secondo danno dato subito dopo il primo il gioco lo
// può ignorare, perché chi è appena stato colpito per un attimo non prende altro danno.
import { EntityDamageCause, Player, system, world } from "@minecraft/server";
import { curaSete, dannoFinale, eBersaglio, TECNICHE } from "./logica.js";
import { leggiStato } from "./statistiche.js";
import { DEMONI, MUTATI } from "./demoni.js";
import { colpiDaTecnica } from "./tecniche.js";

const GRUPPO = "coop:ev_gruppo";
const SVEGLIO = "coop:ev_sveglio";

export const armaInMano = (player) => player.getComponent("minecraft:equippable")?.getEquipment("Mainhand")?.typeId;

// Regola 27: un colpo normale (non una tecnica) da accovacciati a uno del gruppo che dorme.
export function colpoSilenzioso(chi, vittima, causa) {
  if (!(chi instanceof Player) || !chi.isSneaking || causa !== EntityDamageCause.entityAttack) return false;
  if (!MUTATI.includes(vittima.typeId) || vittima.getDynamicProperty(GRUPPO) === undefined || vittima.getDynamicProperty(SVEGLIO) === true) return false;
  return (colpiDaTecnica.get(vittima.id) ?? -10) < system.currentTick - 1;
}

world.beforeEvents.entityHurt.subscribe((evento) => {
  const { hurtEntity: vittima, damageSource } = evento;
  const chi = damageSource.damagingEntity;
  if (evento.cancel || !(chi instanceof Player) || damageSource.cause !== EntityDamageCause.entityAttack || !eBersaglio(vittima.typeId)) return;
  const silenzioso = colpoSilenzioso(chi, vittima, damageSource.cause);
  const arma = armaInMano(chi);
  const nostra = !!arma && arma in TECNICHE;
  if (!nostra && !silenzioso) return;
  const { livelli, armi } = leggiStato(chi);
  evento.damage = dannoFinale(evento.damage, nostra ? livelli.forza : 0, nostra ? armi[arma] : 0, silenzioso);
});

// Sete: ogni colpo a un demone con le armi della mod ridà un po' di vita.
world.afterEvents.entityHurt.subscribe(
  ({ damageSource, damage }) => {
    const chi = damageSource.damagingEntity;
    if (damage <= 0 || !(chi instanceof Player) || damageSource.cause !== EntityDamageCause.entityAttack) return;
    if (!((armaInMano(chi) ?? "") in TECNICHE)) return;
    const quanto = curaSete(leggiStato(chi).livelli.sete);
    const vita = chi.getComponent("minecraft:health");
    if (quanto <= 0 || !vita || vita.currentValue <= 0) return;
    vita.setCurrentValue(Math.min(vita.effectiveMax, vita.currentValue + quanto));
  },
  { entityTypes: DEMONI },
);
