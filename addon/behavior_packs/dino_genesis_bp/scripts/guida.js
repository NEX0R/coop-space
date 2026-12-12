// Dino Genesis - MANUALE DEL GENETISTA (libro) e SISTEMA DEL PARCO (terminale e tablet).
import { world, system, ItemStack } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import * as U from './util.js';
import { vaiIsola, tornaIndietro, statoIsola } from './isola.js';
import { menuComandi } from './dino.js';

const PAGINE = [
  ['Benvenuto a Dino Genesis', "Questa mod ti fa §eriportare in vita il Tirannosauro§r partendo dal DNA conservato nell'§6ambra§r, come nei laboratori dei film.\n\n" +
    "Il percorso completo:\n§61.§r scava §6ambra§r e §ffossili§r\n§b2.§r estrai e sequenzia il DNA\n§a3.§r crea l'uovo\n§64.§r incubalo e fallo schiudere\n§c5.§r cresci il cucciolo fino all'adulto\n\n" +
    "Per vedere tutto dal vivo visita l'§bIsola Genesis§r: ha un laboratorio nuovo di zecca con tutte le macchine, e un T-Rex in ogni eta'."],
  ['1. Minerali', "§6Ambra nella pietra§r (y 10..70) e §6ambra nell'arenaria§r (deserti, spiagge, mesa): danno §6Ambra§r normale.\n\n§6Roccia con ambra fossile§r (pietra, y 0..70): si rompe intera col piccone. Mettila nella §lSega da roccia§r: la lama la taglia a meta' e dentro trovi l'§eAmbra con zanzara§r, l'unica che contiene sangue di dinosauro!\n\n" +
    "§fFossile nella pietra§r (y -20..50) e §fnell'ardesia§r (y -60..0): danno §fFrammenti di fossile§r (DNA piu' rovinato) e ossa.\n\n" +
    "§bTitanio nell'ardesia§r (y -60..-8): §bTitanio grezzo§r -> fornace -> §bLingotto di titanio§r, che serve per costruire le macchine.\n\n§7I minerali compaiono nei chunk nuovi (zone mai esplorate)."],
  ['2. Estrazione', "§lEstrattore d'ambra§r (titanio, vetro, piccone di ferro, quarzo).\nToccalo: il trapano perfora l'ambra con la zanzara e ne estrae il §cSangue antico§r; dai fossili estrae il §6Midollo fossile§r.\n\n" +
    "Le macchine lavorano qualche secondo: lampeggiano, fanno scintille e alla fine i prodotti §eescono sopra la macchina§r."],
  ['3. Sequenziamento', "§lSequenziatore genetico§r: trasforma i campioni in §bFiale di DNA di T-Rex§r con una percentuale di genoma:\n• Sangue antico: 18-34%\n• Midollo fossile: 6-14%\n\n" +
    "Le fiale incomplete si §eUNISCONO§r nel sequenziatore (le percentuali si sommano fino al 100%).\n\n" +
    "Trucco: con la §fSiringa§r su un T-Rex gia' vivo prendi una fiala al §a100%§r (clonazione)."],
  ['4. Sintesi dell\'uovo', "§lSintetizzatore di embrioni§r: con una fiala dal §e50%§r in su crea un §eUovo di T-Rex§r.\n\n" +
    "Se la fiala non e' al 100% i buchi del genoma si riempiono con il §2DNA di rana§r: usa la §fSiringa§r su una §2rana§r (palude di mangrovie, paludi).\n\nServe anche 1 §fuovo di gallina§r come cellula ospite.\n\n" +
    "§lCongelatore criogenico§r: conserva fiale e uova (l'incubazione si ferma)."],
  ['5. Incubazione e nascita', "§lIncubatrice a vasca§r: toccala e metti l'uovo. L'embrione passa in un §bcilindro di vetro§r pieno di liquido amniotico: lo vedi §ecrescere§r raggomitolato, col battito del cuore, e ogni tanto scalcia. Dopo §e4 minuti§r la vasca si svuota ed esce il §ecucciolo§r.\n\n" +
    "Un uovo lasciato §fa terra§r impiega 12 minuti: §fdondola§r, si §fcrepa§r sempre di piu', poi salta la calotta.\n\nAppena nato il cucciolo e' raggomitolato, alza la testa, si scrolla e si alza in piedi.\n\n" +
    "§lImprinting:§r il cucciolo diventa tuo solo se sei §eentro 10 blocchi§r quando nasce (o lo sei stato nell'ultimo minuto). Ti seguira' ovunque.\n§cSe nessuno e' vicino§r nasce §cselvatico§r: cresce da solo e ti attacca, come tutti i T-Rex selvatici.\n\nPuoi riprendere un uovo toccandolo (conserva l'avanzamento)."],
  ['6. Crescita', "Il T-Rex cresce in modo continuo: §ecucciolo§r -> §egiovane§r (zampe lunghe, snello e veloce) -> §eadulto§r (12 blocchi di lunghezza).\n\n" +
    "Cresce da solo in circa §e1 ora di gioco§r; ogni pezzo di §ecarne§r data a lui lo fa crescere del 2,5% e lo cura.\n\n" +
    "Con la mole aumentano vita, forza e velocita'. I cuccioli scappano dai mostri; giovani e adulti difendono te e cacciano i mostri. Gli adulti fanno tremare il terreno."],
  ['7. Comandi e sella', "Tieni il §bTablet del parco§r e tocca il tuo T-Rex (oppure accovacciati e toccalo a mano vuota):\n• Seguimi\n• Resta qui (si sdraia a riposare)\n• Vai libero\n• Ruggisci: da giovane e da adulto fa un'onda d'urto con la polvere che sbalza via i mob vicini (non i giocatori ne' gli animali addomesticati)\n• Dagli un nome\n\n" +
    "Quando e' §ecompletamente cresciuto§r mettigli la §6Sella da T-Rex§r e §eCavalcalo§r (accovacciati per scendere). Solo il padrone puo' cavalcarlo.\n\n" +
    "Il tablet usato in aria apre il §bSistema del parco§r: i tuoi dinosauri, dove sono, richiamo."],
  ['8. Fucile a dardi stordenti', "Il §2Fucile a dardi stordenti§r e' un fucile da cecchino: §etocca/usa§r per sparare un §6Dardo stordente§r (si consuma, come le frecce; ricarica 1,5 s).\n\n" +
    "Colpisce il primo animale o mostro lungo lo sguardo, fino a §e96 blocchi§r. Il dardo §lnon fa danno§r: il colpito cade in §btorpore per 2 minuti§r (non si muove e non fa male; il T-Rex si sdraia e chiude gli occhi, Zzz). I giocatori non si addormentano.\n\n" +
    "§lMirino§r: §eaccovacciati col fucile in mano§r: la vista si avvicina e guardi dentro il cannocchiale del fucile; il §cpunto rosso§r al centro della croce e' dove arriva il colpo. §eTocca§r per sparare, §erialzati§r per chiudere il mirino.\n\n" +
    "§cProiettile pesante§r: fa §c20 danni§r (10 cuori) invece di addormentare. Il fucile carica la munizione che tieni nella §emano sinistra§r; se non ne hai, prima i dardi e poi i proiettili.\n\n" +
    "§2Fucile§r: _ cannocchiale _ / T T ferro / blocco di alghe balestra _\n§6Dardi§r (x4): pepita di ferro / bottiglia di miele / piuma\n§cProiettili§r (x8): titanio / polvere da sparo / rame (in colonna)"],
  ['9. Corrente elettrica', "Le §bLuci del laboratorio§r funzionano solo con la corrente: si accendono se entro §e48 blocchi§r c'e' un §6Generatore a carbone§r acceso.\n\n" +
    "Tocca il generatore con §fcarbone§r o §fcarbone di legna§r (+2 minuti ciascuno) o con un §fblocco di carbone§r (+18 minuti); accovacciati per metterne una pila intera (massimo 2 ore). A mano vuota apri il suo pannello: accendi, spegni, carburante.\n\n" +
    "Quando il carbone finisce: §c§lBLACKOUT§r, le luci si spengono una dopo l'altra. Rimetti carbone e si riaccendono a cascata.\n\n" +
    "Sull'Isola Genesis la §6Centrale elettrica§r (a est del laboratorio) ha tre generatori e un baule di carbone.\n\n" +
    "§lCavi elettrici§r: si attaccano a qualsiasi faccia (pavimento, soffitto, pareti) e si collegano da soli fra loro, al generatore e alle luci. Una fila di cavi porta la corrente §eanche oltre i 48 blocchi§r, senza limite. Le luci attaccate a una luce accesa dai cavi si accendono anche loro."],
  ['10. Recinzioni e batteria', "§lIl T-Rex adulto selvatico sfonda QUALSIASI blocco§r quando ha una preda vicina: legno, pietra, vetro, ferro... tranne il §bTITANIO§r.\n\n" +
    "§bRecinzione di titanio§r e §bBlocco di titanio§r: indistruttibili per il T-Rex. Fai i recinti alti almeno §e2 blocchi§r: un adulto scavalca 1 blocco e mezzo.\n\n" +
    "§eRecinzione elettrica§r: mettila §eprima§r del titanio. Con la corrente i fili si illuminano di azzurro e chi la tocca prende la §bscossa§r: il T-Rex viene respinto. §cSenza corrente il T-Rex la sfonda!§r\n\n" +
    "§6Batteria di accumulo§r: i moduli attaccati fra loro formano una batteria sola, fino a §e3x3 di base e 4 di altezza§r (36 moduli). Ogni modulo tiene 1 ora di un generatore. I generatori la caricano; quando si spengono, la batteria tiene accese luci e recinzioni. Toccala per vedere la carica.\n\n" +
    "Collega tutto con §bcavi§r, oppure mettendo i blocchi attaccati: generatore, batteria, recinzioni e luci passano la corrente.\n\nSull'isola il recinto del T-Rex ha mura di titanio, un anello elettrico e una batteria piena a sud."],
  ['11. Ricette', "§bLingotto di titanio§r: titanio grezzo in fornace.\n§fSiringa§r (x2): lingotto + bottiglia + pepita di ferro.\n§6Estrattore§r: TGT / T piccone T / QQQ\n§6Sega da roccia§r: T tagliapietre T / Q ferro Q / QQQ\n§bSequenziatore§r: Q comparatore Q / vetro-redstone-vetro / QTQ\n" +
    "§aSintetizzatore§r: T cannocchiale T / Q vetro Q / Q redstone Q\n§6Incubatrice a vasca§r: vetro x3 / vetro magma vetro / T Q T\n§bCongelatore§r: TQT / Q ghiaccio blu Q / TQT\n§6Generatore§r: T blocco di redstone T / T altoforno T / Q blocco di rame Q\n§lCavo elettrico§r x16: alga secca x3 / rame redstone rame / alga secca x3\n§lRecinzione di titanio§r x6: T sbarre T / T sbarre T\n§lRecinzione elettrica§r x6: T cavo T / T redstone T\n§lBatteria§r: T blocco redstone T / rame parafulmine rame / T blocco redstone T\n§fTerminale§r: Q lastra di vetro Q / Q redstone Q / TTT\n" +
    "§bTablet§r: T lastra di vetro T / T redstone T\n§6Sella§r: cuoio x3 / T sella T / T _ T\n\n§7T = lingotto di titanio, Q = blocco di quarzo"],
  ['Controllo del pacchetto', null],
];

function diagnosi() {
  const ogg = ['ambra', 'fiala_dna', 'uovo_trex', 'tablet', 'estrattore', 'incubatrice'];
  const mancano = ogg.filter((n) => !U.prova(() => new ItemStack(U.I(n), 1)));
  return (mancano.length ? `§c✘ Non caricati: ${mancano.join(', ')}§r\nAttiva sia il pacchetto Comportamento sia quello Risorse.` : '§a✔ Oggetti e macchine caricati.§r') +
         `\n\n§lIsola Genesis:§r ${statoIsola()}`;
}

export function apriGuida(p, i = 0) {
  const [titolo, testo] = PAGINE[i];
  const f = new ActionFormData().title(U.olo(`MANUALE DEL GENETISTA  ${i + 1}/${PAGINE.length}`)).body(`§l${titolo}§r\n\n${testo ?? diagnosi()}`);
  const az = [];
  if (i < PAGINE.length - 1) { f.button('Avanti ▶'); az.push(() => apriGuida(p, i + 1)); }
  if (i > 0) { f.button('◀ Indietro'); az.push(() => apriGuida(p, i - 1)); }
  if (i === 0) { f.button('§bVai all\'Isola Genesis'); az.push(() => vaiIsola(p)); }
  f.button('Chiudi'); az.push(() => {});
  f.show(p).then((r) => { if (!r.canceled && r.selection !== undefined) az[r.selection]?.(); }).catch(() => {});
}

export function sistemaParco(p) {
  const miei = (U.leggi('dino:registro', [])).filter((d) => d.p === p.id);
  const f = new ActionFormData().title(U.olo('SISTEMA DEL PARCO'))
    .body(`Benvenuto, §e${p.name}§r.\nI tuoi dinosauri: §e${miei.length}§r\n\n§7Dino Genesis - laboratorio di genetica`);
  const az = [];
  f.button(`I miei dinosauri (${miei.length})`); az.push(() => elenco(p, miei));
  f.button('Manuale del genetista'); az.push(() => apriGuida(p));
  f.button('§bVai all\'Isola Genesis'); az.push(() => vaiIsola(p));
  if (U.prova(() => p.getDynamicProperty('dino:ritorno'))) { f.button('Torna dove eri'); az.push(() => tornaIndietro(p)); }
  f.button('Chiudi'); az.push(() => {});
  f.show(p).then((r) => { if (!r.canceled && r.selection !== undefined) az[r.selection]?.(); }).catch(() => {});
}

function elenco(p, miei) {
  if (!miei.length) { U.barra(p, '§eNon hai ancora dinosauri: fai schiudere un uovo stando vicino.'); return; }
  const f = new ActionFormData().title(U.olo('I MIEI DINOSAURI')).body('Tocca un dinosauro per vederlo o richiamarlo.');
  for (const d of miei) f.button(`${d.n} - ${d.c < 35 ? 'cucciolo' : d.c < 75 ? 'giovane' : 'adulto'} ${d.c}%\n§7${d.d.replace('minecraft:', '')} ${d.x} ${d.y} ${d.z}${d.s ? ' (riposa)' : ''}`);
  f.button('Indietro');
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    const d = miei[r.selection]; if (!d) { sistemaParco(p); return; }
    const e = U.prova(() => world.getEntity(d.id));
    const g = new ActionFormData().title(U.olo(d.n)).body(`Crescita ${d.c}%\nPosizione: ${d.x} ${d.y} ${d.z} (${d.d.replace('minecraft:', '')})` + (e ? '' : '\n\n§7E\' in una zona non caricata: avvicinati per richiamarlo.'));
    const az = [];
    if (e) { g.button('Richiamalo qui'); az.push(() => { U.prova(() => e.teleport(p.location, { dimension: p.dimension })); U.barra(p, `§a${d.n} e' arrivato.`); }); }
    if (e) { g.button('Comandi'); az.push(() => menuComandi(p, e)); }
    g.button('Indietro'); az.push(() => elenco(p, miei));
    g.show(p).then((r2) => { if (!r2.canceled && r2.selection !== undefined) az[r2.selection]?.(); }).catch(() => {});
  }).catch(() => {});
}

world.afterEvents.itemUse.subscribe(({ source: p, itemStack: it }) => {
  if (it?.typeId === U.I('guida')) system.run(() => apriGuida(p));
  // se il tablet ha appena toccato un dinosauro si apre gia' il suo menu: niente doppio pannello
  if (it?.typeId === U.I('tablet')) system.runTimeout(() => { if (U.ora() - (U.toccoRecente.get(p.id) ?? 0) > 400) sistemaParco(p); }, 2);
});
