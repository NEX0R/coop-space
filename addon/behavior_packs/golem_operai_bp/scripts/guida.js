// Guida dei Golem Operai: libro a pagine (si apre toccandolo).
import { system } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';

const CAPITOLI = [
  ['Come funziona', [
    'Il §6golem di rame§r normale continua a fare il suo lavoro: prende le cose dalle casse di rame e le mette nei bauli.',
    '',
    'Se gli dai un §eattrezzo§r diventa un §6golem operaio§r con un mestiere:',
    '§e• Ascia§r → Boscaiolo',
    '§e• Piccone§r → Minatore',
    '§e• Pala§r → Spalatore',
    '§e• Zappa§r → Contadino',
    '§e• Spada§r → Guardia',
    '',
    'Ogni operaio (tranne la guardia) lavora nel §echunk§r della sua cassa di rame: il quadrato di 16×16 blocchi del gioco che contiene la cassa.',
    'Quando un golem diventa operaio, i bordi del suo chunk si illuminano per un attimo. Con le coordinate: il chunk va da un multiplo di 16 al successivo (per esempio X da 32 a 47).']],
  ['Dare un attrezzo', [
    '1. Metti una §ecassa di rame§r vicino al golem (entro 16 blocchi).',
    '2. Prendi l\'attrezzo in mano.',
    '3. §eAccovacciati§r e tocca il golem: compare il pulsante "Dai l\'ascia" (o il piccone, la pala...).',
    '',
    'Il golem prende l\'attrezzo vero: conta la sua durabilità e i suoi incantesimi.',
    'Perché accovacciato? Perché senza accovacciarti l\'ascia, nel gioco normale, gratta via la ruggine o la cera dal golem: così le due cose non si confondono.',
    '',
    'Se non c\'è una cassa di rame libera vicino, il golem ti ridà l\'attrezzo e te lo dice.']],
  ['La cassa e il disegno', [
    'L\'operaio sceglie la cassa di rame libera più vicina: sul coperchio compare il §edisegno del suo attrezzo§r (ascia, piccone, pala, zappa o spada).',
    '',
    'Una cassa = un operaio. Per avere più operai metti più casse.',
    '',
    'Nella cassa l\'operaio:',
    '• svuota il suo inventario (§e20 posti§r) quando è pieno;',
    '• prende l\'§eattrezzo di ricambio§r quando il suo si rompe;',
    '• prende le §eimpalcature§r (boscaiolo) e i §esemi§r (contadino).',
    '',
    'Se rompi la cassa il disegno sparisce e l\'operaio cerca un\'altra cassa di rame entro 16 blocchi.',
    '',
    'Trucco: metti un §egolem di rame normale§r vicino alla cassa: lui la svuota nei bauli, così l\'operaio non la trova mai piena.']],
  ['Boscaiolo (ascia)', [
    'Cerca §etutti i tronchi§r del chunk (ogni tipo di legno, anche i gambi del Nether) e li abbatte, dal più vicino.',
    '',
    'Arriva da solo fino a circa 4 blocchi sopra i piedi. Per gli alberi più alti usa le §eimpalcature§r: mettile nella sua cassa (ne prende fino a 128). Costruisce una torretta accanto al tronco, sale, taglia e poi la smonta e se le riprende.',
    '',
    'Le foglie restano: senza tronco cadono da sole e lasciano alberelli.',
    '',
    'Quando ha finito torna alla cassa e ricontrolla ogni 30 secondi (se ripianti, ritaglia).']],
  ['Minatore (piccone)', [
    'Scava §etutto il chunk§r 16×16, uno strato alla volta, dall\'alto fino alla §ebedrock§r.',
    '',
    'Non rompe: la sua cassa e la colonna di blocchi sotto di essa (gli serve come scala per risalire), bauli, barili, generatori di mostri, portali, bedrock.',
    '',
    'Acqua e lava dentro la zona vengono tolte; se ai bordi c\'è un liquido, lo tappa con pietrisco.',
    '',
    'Si arrampica sulle pareti del buco per tornare alla cassa. Incantesimi: §eEfficienza§r = più veloce, §eFortuna§r = più minerali, §eTocco di velluto§r = blocchi interi.']],
  ['Spalatore (pala)', [
    'Toglie dal chunk, strato per strato: terra, erba, podzol, micelio, sabbia, ghiaia, argilla, fango, sabbia/terra delle anime, neve, cemento in polvere.',
    '',
    '§eDa solo§r si ferma quando arriva alla roccia.',
    '',
    '§eInsieme a un minatore§r (due casse nello stesso chunk, una col piccone e una con la pala) lavorano sullo stesso strato: lo spalatore toglie la terra, il minatore la pietra. Se il minatore trova della terra sotto la pietra, aspetta che lo spalatore arrivi a toglierla, poi continua. Si scende di strato solo quando quello attuale è pulito.']],
  ['Contadino (zappa)', [
    'Zappa la §eterra e l\'erba§r in superficie in tutto il chunk (toglie l\'erba alta sopra) e, se ha dei §esemi§r, li pianta subito.',
    '',
    'Semi che usa: grano, barbabietola, carota, patata, melone, zucca, fiore torcia, pianta-brocca. Mettili nella sua cassa: ne tiene fino a 4 mucchi.',
    '',
    'I sentieri non li zappa. Mettere l\'acqua vicino al campo lo tiene umido (come nel gioco normale).',
    '',
    'Quando ha finito ricontrolla ogni 20 secondi e ripianta dove hai raccolto.']],
  ['Guardia (spada)', [
    'Ti §esegue sempre§r e attacca i §emostri ostili§r entro 8 blocchi da te (un quadrato di 16×16 attorno a te).',
    '',
    'Danno: quello della spada (legno 4 … netherite 8) più gli incantesimi:',
    '• §eAffilatezza§r: +1,25 per livello;',
    '• §eAnatema/Flagello degli artropodi§r: bonus contro non morti / ragni;',
    '• §eAspetto di fuoco§r: incendia; §eContraccolpo§r: spinge lontano.',
    '',
    'Se resti a più di 24 blocchi (o cambi dimensione) ti raggiunge con un balzo. Quando la spada si rompe te lo dice: accovacciati e dagliene un\'altra.',
    'Non ha bisogno di una cassa.']],
  ['Attrezzi e inventario', [
    'Ogni colpo consuma l\'attrezzo (§eIndistruttibilità§r lo fa durare di più).',
    '',
    'Quando si rompe, l\'operaio torna alla cassa e prende l\'attrezzo dello stesso tipo §emigliore§r che trova nella cassa o nei bauli entro 8 blocchi. Se non c\'è, aspetta lì e ti avvisa.',
    '',
    'L\'inventario ha §e20 posti§r: quando sono tutti pieni torna alla cassa e la svuota. Se la cassa è piena aspetta e ti avvisa.',
    '',
    'Gli operai sono invincibili e non invecchiano (non si ossidano) mentre lavorano.']],
  ['Comandi rapidi', [
    '§eToccare§r un operaio: ti dice cosa sta facendo, quanto è consumato l\'attrezzo e quanto è pieno.',
    '',
    '§eAccovacciato + attrezzo§r: gli cambi attrezzo (e mestiere); ti ridà quello vecchio.',
    '',
    '§eAccovacciato + mano vuota§r: ti ridà l\'attrezzo, svuota l\'inventario nella cassa e torna un golem di rame normale.',
    '',
    'Gli operai lavorano solo quando sei abbastanza vicino da tenere caricato il loro chunk.',
    '',
    'Questo libro: libro + lingotto di rame sul banco da lavoro.']],
];

function indice(p) {
  const f = new ActionFormData().title('§l§6Guida dei Golem Operai').body('Scegli un capitolo.');
  for (const [t] of CAPITOLI) f.button(t);
  f.show(p).then((r) => {
    if (r.canceled) { if (r.cancelationReason === 'UserBusy') system.runTimeout(() => indice(p), 10); return; }
    capitolo(p, r.selection);
  }).catch(() => {});
}
function capitolo(p, i) {
  const [t, righe] = CAPITOLI[i];
  const f = new ActionFormData().title('§l' + t).body(righe.join('\n'));
  f.button('◀ Indice');
  if (i + 1 < CAPITOLI.length) f.button('Avanti: ' + CAPITOLI[i + 1][0]);
  f.show(p).then((r) => {
    if (r.canceled) return;
    if (r.selection === 0) indice(p); else capitolo(p, i + 1);
  }).catch(() => {});
}
export function apriGuida(p) { indice(p); }
export const N_CAPITOLI = CAPITOLI.length;
