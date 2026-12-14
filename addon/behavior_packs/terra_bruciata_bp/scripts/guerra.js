// Terra Bruciata, regole 41-42: paraurti da guerra e spuntoni sulle ruote. I progetti si imparano aprendo il pannello
// dell'Officina con il foglio in tasca (si consuma, vale per tutto il mondo); il menu dell'Officina li monta sul
// pick-up che sta nella sala Officina + Garage. Gli spuntoni feriscono i mob di fianco alle ruote (mai i giocatori).
import { EntityComponentTypes, system, world } from "@minecraft/server";
import { grado, stanzaDi } from "./bunker.js";
import { paga } from "./pannello.js";
import { guidaUnTick, velocita } from "./pickup.js";
import { testoCosto } from "./gradi.js";
import { siInveste } from "./pickup_dati.js";
import { MONTAGGI, PERCHE_MONTA, SPUNTONI, esitoMonta, nellaZonaSpuntoni } from "./guerra_dati.js";
import { prova, uguale, zonaDiProva } from "./prove.js";

const TIPO = "coop:pickup";
export const progettiImparati = () => JSON.parse(String(world.getDynamicProperty("coop:tb_progetti") ?? "{}"));
export const montato = (e, tipo) => e.getProperty(`coop:${tipo}`) === true;
const SALA = new Set(["garage", "officina"]);
export const pickupInSala = () => world.getDimension("overworld").getEntities({ type: TIPO }).find((e) => SALA.has(stanzaDi(e.location)?.id));

// Aprendo il pannello dell'Officina: i progetti in tasca si imparano (il foglio si consuma).
export function imparaProgetti(player) {
  const inv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!inv) return;
  const imparati = progettiImparati();
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    const tipo = Object.keys(MONTAGGI).find((t) => it?.typeId === `coop:${MONTAGGI[t].progetto}`);
    if (!tipo) continue;
    inv.setItem(i, undefined);
    if (imparati[tipo]) continue;
    imparati[tipo] = true;
    world.sendMessage(`§a${player.name} ha imparato il progetto: ${MONTAGGI[tipo].nome}. Si monta qui, con il pick-up nella sala (Officina grado ${MONTAGGI[tipo].gradoOfficina}).`);
    player.dimension.playSound("random.levelup", player.location);
  }
  world.setDynamicProperty("coop:tb_progetti", JSON.stringify(imparati));
}

// Le voci del menu dell'Officina per i progetti imparati.
export function azioniOfficina(player) {
  const imparati = progettiImparati(), e = pickupInSala();
  return Object.entries(MONTAGGI)
    .filter(([tipo]) => imparati[tipo] && !(e && montato(e, tipo)))
    .map(([tipo, m]) => [`Monta: ${m.nome}\n§8${testoCosto(m.costo)} · Officina ${m.gradoOfficina}`, () => monta(player, tipo)]);
}

export function monta(player, tipo, e = pickupInSala()) {
  const m = MONTAGGI[tipo];
  const esito = esitoMonta(tipo, { imparato: !!progettiImparati()[tipo], gradoOfficina: grado("officina"), pickup: !!e, montato: !!e && montato(e, tipo) });
  if (!esito.ok) return player?.onScreenDisplay.setActionBar(`§e${PERCHE_MONTA[esito.perche]}`), false;
  if (player && !paga(player, m.costo)) return false;
  e.setProperty(`coop:${tipo}`, true);
  world.setDynamicProperty(`coop:tb_montato_${tipo}`, true);
  world.sendMessage(`§a${player?.name ?? "Qualcuno"} ha montato sul pick-up: ${m.nome}.`);
  e.dimension.playSound("random.anvil_use", e.location);
  return true;
}

// Spuntoni: ogni mezzo secondo, se il pick-up si muove, ferisce i mob di fianco alle ruote.
export function colpiSpuntoni(e) {
  if (!montato(e, "spuntoni") || Math.abs(velocita(e)) < SPUNTONI.velMinima) return 0;
  const c = e.location, yaw = e.getRotation().y;
  const sopra = new Set((e.getComponent(EntityComponentTypes.Rideable)?.getRiders() ?? []).map((r) => r.id));
  let n = 0;
  for (const m of e.dimension.getEntities({ location: c, maxDistance: 5.5 })) {
    if (m.id === e.id || sopra.has(m.id) || !(siInveste(m.typeId) || m.hasTag("coop:tb_bersaglio")) || !m.getComponent(EntityComponentTypes.Health)) continue;
    if (!nellaZonaSpuntoni({ x: m.location.x - c.x, y: m.location.y - c.y, z: m.location.z - c.z }, yaw)) continue;
    const autista = e.getComponent(EntityComponentTypes.Rideable)?.getRiders()?.[0];
    m.applyDamage(SPUNTONI.danno, autista?.typeId === "minecraft:player" ? { damagingEntity: autista, cause: "entityAttack" } : { cause: "entityAttack" });
    n++;
  }
  return n;
}
system.runInterval(() => {
  for (const e of world.getDimension("overworld").getEntities({ type: TIPO })) colpiSpuntoni(e);
}, 10);

// Prova sul server: monta paraurti e spuntoni su un pick-up di prova (senza sala: la sala la vuole solo il menu),
// e un bersaglio fermo di fianco a una ruota prende danno dagli spuntoni solo se il pick-up si muove.
prova("paraurti_spuntoni", async () => {
  const dim = await zonaDiProva("tb_prova_guerra", { x: 440, y: 96, z: 0 }, { x: 455, y: 104, z: 15 });
  dim.runCommand("fill 440 99 0 455 103 15 air");
  dim.runCommand("fill 440 98 0 455 98 15 stone");
  const tick = (n = 1) => new Promise((r) => system.runTimeout(r, n));
  const e = dim.spawnEntity(TIPO, { x: 447.5, y: 99, z: 7.5 });
  e.addTag("coop:tb_prova");
  e.setRotation({ x: 0, y: 0 });
  const prima = world.getDynamicProperty("coop:tb_progetti");
  const gradoPrima = world.getDynamicProperty("coop:tb_grado_officina");
  let bersaglio;
  try {
    await tick(5);
    uguale(monta(undefined, "paraurti", e), false, "senza progetto non si monta");
    world.setDynamicProperty("coop:tb_progetti", JSON.stringify({ paraurti: true, spuntoni: true }));
    world.setDynamicProperty("coop:tb_grado_officina", 2);
    uguale([monta(undefined, "paraurti", e), monta(undefined, "spuntoni", e)], [true, false], "Officina 2: paraurti sì, spuntoni no (serve il grado 3)");
    world.setDynamicProperty("coop:tb_grado_officina", 3);
    uguale(monta(undefined, "spuntoni", e), true, "Officina 3: spuntoni montati");
    await tick(2);
    uguale([montato(e, "paraurti"), montato(e, "spuntoni")], [true, true], "proprietà del modello accese");
    // Bersaglio a 3 blocchi di fianco alla ruota davanti a sinistra (+x con il muso verso +z).
    bersaglio = dim.spawnEntity("minecraft:armor_stand", { x: 447.5 + 3, y: 99, z: 7.5 + 1.7 });
    bersaglio.addTag("coop:tb_bersaglio");
    await tick(2);
    uguale(colpiSpuntoni(e), 0, "pick-up fermo: gli spuntoni non feriscono");
    e.setDynamicProperty("coop:benzina", 100);
    for (let i = 0; i < 5; i++) {
      guidaUnTick(e, { x: 0, y: 1 });
      await tick();
    }
    const colpi = colpiSpuntoni(e);
    uguale(colpi >= 1, true, `in moto (v ${velocita(e).toFixed(3)}): il bersaglio di fianco alla ruota viene ferito`);
    return `paraurti con Officina 2, spuntoni con Officina 3, fermo non ferisce, in moto ${colpi} colpo`;
  } finally {
    if (bersaglio?.isValid) bersaglio.remove();
    if (e.isValid) e.remove();
    world.setDynamicProperty("coop:tb_progetti", prima);
    world.setDynamicProperty("coop:tb_grado_officina", gradoPrima);
    for (const t of ["paraurti", "spuntoni"]) world.setDynamicProperty(`coop:tb_montato_${t}`, undefined);
    dim.runCommand("fill 440 98 0 455 103 15 air");
    world.tickingAreaManager.removeTickingArea("tb_prova_guerra");
  }
});
