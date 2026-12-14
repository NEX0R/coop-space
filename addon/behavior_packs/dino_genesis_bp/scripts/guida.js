// Dino Genesis - MANUALE DEL GENETISTA (libro) e SISTEMA DEL PARCO (terminale e tablet).
import { world, system, ItemStack } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import * as U from './util.js';
import { CREATURE } from './creature_dati.js';
import { vaiIsola, tornaIndietro, statoIsola, isolaVecchia, isolaInCielo, sullIsola } from './isola.js';
import { menuComandi } from './dino.js';

const PAGINE = [
  ['Benvenuto a Dino Genesis', "Questa mod ti fa §eriportare in vita il Tirannosauro§r partendo dal DNA conservato nell'§6ambra§r, come nei laboratori dei film.\n\n" +
    "Il percorso completo:\n§61.§r scava §6ambra§r e §ffossili§r\n§b2.§r estrai e sequenzia il DNA\n§a3.§r crea l'uovo\n§64.§r incubalo e fallo schiudere\n§c5.§r cresci il cucciolo fino all'adulto\n\n" +
    "Per vedere tutto dal vivo visita l'§bIsola Genesis§r: ha un laboratorio nuovo di zecca con tutte le macchine, e un T-Rex in ogni eta'.\n\nL'isola sta §esempre in cielo§r, sopra il punto dove sei entrato nel mondo: ha il suo mare attorno ed e' chiusa da una §bgrande cupola di vetro§r. Si sale e si scende con i pulsanti di questo manuale o del Tablet."],
  ['1. Minerali', "§6Ambra nella pietra§r (y 10..70) e §6ambra nell'arenaria§r (deserti, spiagge, mesa): danno §6Ambra§r normale.\n\n§6Roccia con ambra fossile§r (pietra, y 0..70): si rompe intera col piccone. Mettila nella §lSega da roccia§r: la lama la taglia a meta' e dentro trovi l'§eAmbra con zanzara§r, l'unica che contiene sangue di dinosauro!\n\n" +
    "§fFossile nella pietra§r (y -20..50) e §fnell'ardesia§r (y -60..0): danno §fFrammenti di fossile§r (DNA piu' rovinato) e ossa.\n\n" +
    "§bTitanio nell'ardesia§r (y -60..-8): §bTitanio grezzo§r -> fornace -> §bLingotto di titanio§r, che serve per costruire le macchine.\n\n§7I minerali compaiono nei chunk nuovi (zone mai esplorate)."],
  ['2. Estrazione', "§lEstrattore d'ambra§r (titanio, vetro, piccone di ferro, quarzo).\nToccalo: il trapano perfora l'ambra con la zanzara e ne estrae il §cSangue antico§r; dai fossili estrae il §6Midollo fossile§r.\n\n" +
    "§c§lServe la corrente:§r tutti i macchinari funzionano solo con un §6Generatore a carbone§r acceso (pagina §eCorrente elettrica§r).\n\n" +
    "Le macchine lavorano qualche secondo: lampeggiano, fanno scintille e alla fine i prodotti §eescono sopra la macchina§r."],
  ['3. Sequenziamento', "§lSequenziatore genetico§r: trasforma i campioni in §bFiale di DNA di T-Rex§r con una percentuale di genoma:\n• Sangue antico: 18-34%\n• Midollo fossile: 6-14%\n\n" +
    "Le fiale incomplete si §eUNISCONO§r nel sequenziatore (le percentuali si sommano fino al 100%).\n\n" +
    "Trucco: con la §fSiringa§r su un T-Rex gia' vivo prendi una fiala al §a100%§r (clonazione).\n\n" +
    "§lDNA delle altre creature:§r la siringa funziona su §eogni essere di Minecraft§r, anche sugli abitanti, §ctranne i non morti§r (zombi, scheletri, Wither...). Unica eccezione il §ePhantom§r: il suo DNA servira' per i rettili volanti preistorici. Guarda la creatura da vicino e usa la siringa, oppure colpiscila tenendola in mano: ricevi la §afialetta di quella specie§r (l'elenco e' nelle pagine dopo). Per ora si collezionano: serviranno per le fusioni."],
  ...['Animali', 'Creature dell\'acqua', 'Mostri vivi', 'Persone e golem'].map((g) => [`DNA: ${g}`, 'Creatura -> nome della sua fialetta\n\n' +
    [...new Map(Object.values(CREATURE).filter((c) => c.g === g).map((c) => [c.ogg, c])).values()].map((c) => `§f${c.nome}§r -> §a${c.dna}§r`).join('\n') +
    (g === 'Persone e golem' ? '\n\n§8§lNiente DNA dai non morti:§r zombi di ogni tipo, husk, drowned, zoglin, scheletri di ogni tipo, stray, bogged, parched, Wither, cavallo zombi, cavallo scheletro, nautilus zombi, camel husk.' : '') +
    '\n\n§7Ogni creatura puo\' dare il DNA una volta al minuto.']),
  ['4. Sintesi dell\'uovo', "§lSintetizzatore di embrioni§r: con una fiala dal §e50%§r in su crea un §eUovo di T-Rex§r.\n\n" +
    "Se la fiala non e' al 100% i buchi del genoma si riempiono con il §2DNA di sniffer§r, la creatura piu' vicina a un dinosauro: usa la §fSiringa§r su uno §2sniffer§r. Nasce da un uovo che si trova spazzolando la §fsabbia sospetta§r delle rovine oceaniche calde.\n\n§7Di riserva, se non hai uno sniffer: DNA di rana o di tartaruga.§r\n\nServe anche 1 §fuovo di gallina§r come cellula ospite.\n\n" +
    "§lCongelatore criogenico§r: conserva fiale e uova (l'incubazione si ferma)."],
  ['5. Incubazione e nascita', "§lIncubatrice a vasca§r: toccala e metti l'uovo. L'embrione passa in un §bcilindro di vetro§r pieno di liquido amniotico: lo vedi §ecrescere§r raggomitolato, col battito del cuore, e ogni tanto scalcia. Dopo §e4 minuti§r la vasca si svuota ed esce il §ecucciolo§r.\n\n" +
    "Un uovo lasciato §fa terra§r impiega 12 minuti: §fdondola§r, si §fcrepa§r sempre di piu', poi salta la calotta.\n\nAppena nato il cucciolo e' raggomitolato, alza la testa, si scrolla e si alza in piedi.\n\n" +
    "§lImprinting:§r il cucciolo diventa tuo solo se sei §eentro 10 blocchi§r quando nasce (o lo sei stato nell'ultimo minuto). Ti seguira' ovunque.\n§cSe nessuno e' vicino§r nasce §cselvatico§r: cresce da solo e ti attacca, come tutti i T-Rex selvatici.\n\nPuoi riprendere un uovo toccandolo (conserva l'avanzamento)."],
  ['6. Crescita', "Il T-Rex cresce in modo continuo: §ecucciolo§r -> §egiovane§r (zampe lunghe, snello e veloce) -> §eadulto§r (12 blocchi di lunghezza).\n\n" +
    "Cresce da solo in circa §e1 ora di gioco§r; ogni pezzo di §ecarne§r data a lui lo fa crescere del 2,5% e lo cura.\n\n" +
    "Con la mole aumentano vita, forza e velocita'. I cuccioli scappano dai mostri; giovani e adulti difendono te e cacciano i mostri. Gli adulti fanno tremare il terreno.\n\n§cQuando ha fame§r (sotto il 50%) un T-Rex giovane o adulto mangia §equalsiasi mob§r gli si avvicini, anche un altro T-Rex, e si sazia. Quello addestrato risparmia gli altri T-Rex e gli animali addomesticati."],
  ['7. Comandi e sella', "Tieni il §bTablet del parco§r e tocca il tuo T-Rex (oppure accovacciati e toccalo a mano vuota):\n• Seguimi\n• Resta qui (si sdraia e non fa un passo; si alza solo se lo chiami, lo cavalchi o lo attaccano)\n• §lPasseggiata§r: gira per conto suo, ma §enon si allontana piu' di 30 blocchi§r dal punto in cui glielo hai detto (se lo cavalchi, il punto nuovo e' dove scendi). I T-Rex selvatici non hanno limiti\n• Ruggisci: da giovane e da adulto fa un'onda d'urto con la polvere che sbalza via i mob vicini (non i giocatori ne' gli animali addomesticati)\n• Dagli un nome\n\n" +
    "Quando e' §ecompletamente cresciuto§r mettigli la §6Sella da T-Rex§r e §eCavalcalo§r (accovacciati per scendere). Solo il padrone puo' cavalcarlo.\n\n§lIn sella§r compaiono §e4 pulsanti§r sullo schermo (grigio scuro = in ricarica, oro = attivo). Usano le prime 4 caselle degli oggetti: se tocchi quelle fai lo stesso (gli oggetti non si consumano).\n§bMorso§r: 18 danni a chi hai davanti\n§bRuggito§r: sbalza via chi e' vicino\n§bCorsa§r: +20%, gia' accesa quando sali\n§bSfonda§r: per §e10 secondi§r, andando avanti, i blocchi cedono dopo 2 botte (3 se duri); poi 10 s di ricarica. Il titanio resiste.\n\n" +
    "Il tablet usato in aria apre il §bSistema del parco§r: i tuoi dinosauri, dove sono, richiamo."],
  ['8. Fucile a dardi stordenti', "Il §2Fucile a dardi stordenti§r e' un fucile da cecchino con un caricatore da §e5 colpi§r. Fra un colpo e l'altro passa §emezzo secondo§r (la mano muove l'otturatore); per cambiare il caricatore ci vogliono §e2 secondi§r, e dopo il quinto colpo §esi ricarica da solo§r. Dove colpisce un blocco resta un §lpuntino nero§r per 5 secondi.\n\n" +
    "Colpisce il primo animale o mostro lungo lo sguardo, fino a §e96 blocchi§r. Il dardo §lnon fa danno§r: il colpito cade in §btorpore per 2 minuti§r (non si muove e non fa male; il T-Rex si sdraia e chiude gli occhi, Zzz). I giocatori non si addormentano.\n\n" +
    "§lPulsanti§r: col fucile in mano ne compaiono tre §esopra quello del salto§r. §bMira§r (mirino): premi una volta e resti mirato §eanche in piedi§r, ripremi e torni normale. §bSpara§r (proiettile): un colpo, e il mirino §eresta aperto§r. §bRicarica§r: cambia il caricatore quando vuoi. Sono scuri mentre ricarica o senza munizioni. §eToccare o tenere premuto lo schermo non spara§r e non rompe blocchi. §ePulsanti sempre presenti§r, anche con la barra piena: finche' tieni l'arma in mano 3 caselle servono ai pulsanti e i loro oggetti aspettano nello zaino. Scegli un'altra casella e §etornano al loro posto§r.\n\n§lMirino§r: si apre e si chiude solo col pulsante Mira: la vista si avvicina e guardi dentro il cannocchiale del fucile; il §cpunto rosso§r al centro della croce e' dove arriva il colpo.\n\n" +
    "§cProiettile pesante§r: fa §c20 danni§r (10 cuori) invece di addormentare e §eattraversa tutti i mob in fila§r; si ferma solo contro un blocco. Per scegliere, tieni la munizione nella §emano sinistra§r e premi Ricarica: i colpi dell'altro tipo tornano nell'inventario.\n\n" +
    "§2Fucile§r: _ cannocchiale _ / T T ferro / blocco di alghe balestra _\n§6Dardi§r (x4): pepita di ferro / bottiglia di miele / piuma\n§cProiettili§r (x8): titanio / polvere da sparo / rame (in colonna)"],
  ['9. Pistola e M16', "Due armi con il §ecaricatore§r: la §fPistola§r tiene §e12 colpi§r (8 danni, fino a 48 blocchi), l'§fM16§r ne tiene §e50§r (6 danni, fino a 80 blocchi). A ogni colpo la testata si muove ed esce il bossolo vuoto.\n\n" +
    "§lPulsanti§r: con l'arma in mano ne compaiono tre, uno sopra l'altro.\n§bSpara§r: un colpo per tocco, anche veloce, con tutte e due.\n§bAUTO§r (solo M16, a sinistra di Spara): accende il §efuoco continuo§r e diventa dorato; ripremi AUTO, oppure Spara, per fermarlo.\n§bMira§r: guardi attraverso il mirino di ferro (niente cannocchiale); ripremi e torni normale.\n§bRicarica§r: cambia il caricatore quando vuoi. Finito l'ultimo colpo l'arma §esi ricarica da sola§r.\n\n§lJoystick§r (tutte le armi, anche il cecchino): §bgrilletto sinistro§r Mira, §bgrilletto destro§r Spara (la mira resta), §baccovacciati due volte veloce§r Ricarica. M16: tieni premuto accovacciati e premi il grilletto destro per l'AUTO. Col joystick i pulsanti sullo schermo spariscono.\n\n§eToccare o tenere premuto lo schermo non spara§r e non rompe blocchi: si usano solo i pulsanti. §ePulsanti sempre presenti§r, anche con la barra piena: finche' tieni l'arma in mano 3 caselle (4 con l'M16) servono ai pulsanti e i loro oggetti aspettano nello zaino. Scegli un'altra casella e §etornano al loro posto§r.\n\n" +
    "§lRicarica§r: il caricatore vuoto cade, entra quello pieno. Poi la Pistola chiude la testata (2,4 secondi) e l'M16 tira la leva d'armamento (3 secondi). Se cambi arma prima che il caricatore entri, non perdi munizioni.\n\n" +
    "§lMunizioni§r: §cProiettili leggeri§r (danno) o §6Dardi stordenti§r (il colpito dorme 2 minuti, nessun danno). Per scegliere, tieni quelli che vuoi nella §emano sinistra§r e premi Ricarica: i colpi dell'altro tipo tornano nell'inventario.\n\n" +
    "§fPistola§r: T T T / _ acciarino blocco di alghe secche\n§fM16§r: T T T / blocco di alghe secche acciarino ferro / _ ferro _\n§cProiettili leggeri§r (x16): pepita di ferro / polvere da sparo / rame (in colonna)"],
  ['10. Pugnali militari', "Due lame da corpo a corpo: il §fColtello da combattimento§r (sega sul dorso, manico verde) e il §8Pugnale da incursore§r (nero, a due tagli). Stessa forza: §e7 danni§r. Non si consumano.\n\n" +
    "Con la lama in mano il personaggio si mette §ein guardia§r: coltello avanti e mano sinistra davanti al petto.\n\n" +
    "§lCombo di 3 colpi§r: colpisci di seguito, §eentro 1,2 secondi§r dal colpo prima.\n§b1§r taglio da destra a sinistra\n§b2§r rovescio da sinistra a destra\n§c3§r §laffondo§r: se i primi due sono andati a segno fa circa il §cdoppio§r dei danni.\nSe aspetti troppo si riparte dal primo. Le mosse si vedono anche colpendo a vuoto.\n\n" +
    "Al banco da incantesimi prendono gli incantesimi delle spade.\n\n§fColtello§r: T / T / blocco di alghe secche\n§8Pugnale§r: T / T / bastone (in colonna, T = lingotto di titanio)"],
  ['11. Corrente elettrica', "I §bmacchinari§r e le §bLuci del laboratorio§r funzionano solo con la corrente: basta un §6Generatore a carbone§r acceso entro §e48 blocchi§r.\n\n" +
    "§lVogliono corrente:§r Estrattore, Sega da roccia, Sequenziatore, Sintetizzatore, Incubatrice, Congelatore, Terminale.\n\n" +
    "§lSe manca la corrente§r la macchina si ferma e il lavoro va in §epausa§r: non perdi niente e riprende da solo. L'embrione nella vasca smette di crescere ma non muore. Dal Congelatore puoi solo prelevare.\n\n" +
    "Tocca il generatore con §fcarbone§r o §fcarbone di legna§r (+2 minuti ciascuno) o con un §fblocco di carbone§r (+18 minuti); accovacciati per metterne una pila intera (massimo 2 ore). A mano vuota apri il suo pannello: accendi, spegni, carburante.\n\n" +
    "Quando il carbone finisce: §c§lBLACKOUT§r, i macchinari si fermano e le luci si spengono una dopo l'altra. Rimetti carbone e si riaccendono a cascata.\n\n" +
    "Sull'Isola Genesis la §6Centrale elettrica§r (a est del laboratorio) ha tre generatori e un baule di carbone.\n\n" +
    "§lCavi elettrici§r: si attaccano a qualsiasi faccia (pavimento, soffitto, pareti) e si collegano da soli fra loro, al generatore, ai macchinari e alle luci. Il filo dritto e' tutto nero; la §7placca di giunzione§r compare solo in fondo, negli angoli e nelle diramazioni. Una fila di cavi porta la corrente §eanche oltre i 48 blocchi§r, senza limite. Le luci attaccate a una luce accesa dai cavi si accendono anche loro."],
  ['12. Recinzioni e batteria', "§lIl T-Rex selvatico, giovane o adulto, sfonda QUALSIASI blocco§r quando ha fame e c'e' qualcuno entro 24 blocchi (anche in creativa): legno, pietra, cemento, vetro... tranne il §bTITANIO§r. Da §asazio§r (vedi Mangiatoia) resta tranquillo. I cuccioli e i T-Rex con un padrone non rompono niente.\n\n" +
    "§bRecinzione di titanio§r e §bBlocco di titanio§r: indistruttibili per il T-Rex. Anche il §bVetro smaltato rinforzato§r (x8: V T V / T V T / V T V, V = vetro, T = titanio): trasparente, resiste al T-Rex e alle esplosioni. Fai i recinti alti almeno §e2 blocchi§r: un adulto scavalca 1 blocco e mezzo.\n\n" +
    "§eRecinzione elettrica§r: mettila §eprima§r del titanio. Con la corrente i fili si illuminano di azzurro e chi la tocca prende la §bscossa§r: il T-Rex viene respinto. §cSenza corrente il T-Rex la sfonda!§r\n\n" +
    "§6Batteria di accumulo§r: i moduli attaccati fra loro formano una batteria sola, fino a §e3x3 di base e 4 di altezza§r (36 moduli). Ogni modulo tiene 1 ora di un generatore. I generatori la caricano; quando si spengono, la batteria tiene accesi macchinari, luci e recinzioni collegati. Una macchina che lavora consuma un quarto di un generatore. Toccala per vedere la carica.\n\n" +
    "Collega tutto con §bcavi§r, oppure mettendo i blocchi attaccati: generatore, batteria, macchinari, recinzioni e luci passano la corrente. I cavi si collegano anche da pavimento a parete e alla recinzione elettrica.\n\nSull'isola il recinto del T-Rex adulto ha mura di titanio, un anello elettrico e una batteria piena a sud. La gabbia del giovane e' di cemento e vetro, con una recinzione di titanio tutto intorno."],
  ['13. Mangiatoia', "La §6Mangiatoia del T-Rex§r e' una vasca bassa da mettere a terra. Toccala con §equalsiasi carne§r, cruda o cotta, anche pesce o carne marcia: ne tiene §e64 pezzi§r, uno stack intero (accovacciato ci metti tutto insieme). La montagnetta di carne cresce, e oltre i 32 pezzi sale una §fcapra§r dal fondo.\n\n" +
    "Un T-Rex con la fame sotto il §e50%§r ci va da solo, se e' entro 24 blocchi. §lOgni morso toglie 1 pezzo e lo sazia del 50%§r, lo cura e lo fa crescere. Finche' c'e' la capra il morso vale di piu': §acura completa e crescita doppia§r.\n\n" +
    "La sazieta' scende da 100 a 0 in 20 minuti. Un T-Rex selvatico sazio §anon caccia e non sfonda i blocchi§r: tieni piena la mangiatoia!\n\n§6Ricetta§r: T _ T / T pistone T / T T T"],
  ['14. Ricette', "§bLingotto di titanio§r: titanio grezzo in fornace.\n§fSiringa§r (x2): lingotto + bottiglia + pepita di ferro.\n§6Estrattore§r: TGT / T piccone T / QQQ\n§6Sega da roccia§r: T tagliapietre T / Q ferro Q / QQQ\n§bSequenziatore§r: Q comparatore Q / vetro-redstone-vetro / QTQ\n" +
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
  if (i === 0) {
    if (sullIsola(p)) { f.button('Torna a terra'); az.push(() => tornaIndietro(p)); }
    else { f.button('§bVai all\'Isola Genesis'); az.push(() => vaiIsola(p)); }
    if (isolaVecchia()) { f.button('§bCostruisci l\'isola in cielo, qui sopra'); az.push(() => isolaInCielo(p)); }
  }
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
  if (sullIsola(p) || U.prova(() => p.getDynamicProperty('dino:ritorno'))) { f.button('Torna dove eri'); az.push(() => tornaIndietro(p)); }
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
