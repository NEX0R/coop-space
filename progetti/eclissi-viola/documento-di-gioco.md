# Eclissi Viola: documento di gioco

Mod di Nexor, **separata** da Coop Space (pacchetti suoi, `.mcaddon` suo, mondo di prova suo). Decisioni prese con Nexor il 05/12/2026. Questo file è il riferimento per tutti gli assistenti: se una decisione cambia, si cambia qui.

## Trama

- Secoli fa gli umani hanno perso la guerra contro i **demoni**. I demoni hanno eretto la loro **Capitale** (molto grande) nell'overworld vero e oscurato il sole con un'**eclissi viola eterna**, che aumenta il loro potere.
- Gli umani sono chiusi nella **Prigione**: una dimensione costruita dai demoni che sembra l'overworld ma **non è infinita**. Lì vengono allevati per il sangue (sedie del prelievo) o macellati.
- I demoni combattono anche altre creature, in altre dimensioni. Per avere soldati **trasformano gli umani** facendogli mangiare carne demoniaca. Chi viene trasformato diventa un **demone** mostruoso, spesso con le armi al posto degli arti (braccia-ascia, braccia-spada, gambe-falce). I nemici del gioco sono **tutti demoni**, di gradi diversi (Demone minore, Sentinella, Bruto, Boia…): mai chiamarli "Mutati" (precisato da Nexor il 25/12).
- Il protagonista, **lo Scarto**: la trasformazione con lui va storta. **Resta umano d'aspetto** e tiene la coscienza, ma assorbe il sangue dei demoni e ne diventa più forte. I demoni lo credono morto e lo buttano nella **Discarica degli Scarti**.
- Obiettivo della storia: liberare la Prigione, passare nell'overworld, distruggere la Capitale (fine dell'eclissi), poi la parte finale del gioco.

## Le dimensioni

| Dimensione | Com'è | Quando |
| --- | --- | --- |
| **Discarica** (`coop:discarica`) | infinita, montagne di demoni non riusciti, nebbia fitta | prologo; più avanti modalità infinita (ondate senza fine, record) |
| **Prigione** (`coop:prigione`) | finita, finto overworld; dentro c'è il **Rifugio** (la Crepa) e le 6 zone | la parte principale |
| Overworld vero | casuale come sempre, eclissi viola, avamposti, Capitale | dopo la Prigione |
| Dimensioni bonus | dei rivali dei demoni | parte finale, col portale ricalibrato |

Le dimensioni personalizzate sono nelle API stabili (`system.beforeEvents.startup` → `dimensionRegistry.registerCustomDimension`, `@minecraft/server` 2.11.0) e nascono **vuote**: tutto lo costruisce la mod.

## Il prologo (primo livello)

1. Schermo nero: *"Anno 412 dell'Eclissi."*
2. Lo Scarto si sveglia nella **Discarica** tra gli altri Scarti morti: umani trasformati solo a metà, quelli che erano in fila con lui. Lui è l'esperimento fallito: non si è trasformato per niente e l'hanno buttato (i Ricordi sparsi nel livello sono suoi).
3. Arriva il **Boia degli Scarti**, il demone che finisce i sopravvissuti.
4. Da uno dei cadaveri lo Scarto strappa un **braccio-spada**: è la sua prima arma (non c'è nessuna spada spezzata). Scritta: *"OBIETTIVO: uccidi tutti i demoni e scappa"*.
5. Un **vicolo** tra i cumuli, con gruppi di demoni che dormono finché non ti avvicini, porta al **portale** verso il Rifugio (la prima volta si arriva così, a piedi). Davanti al portale c'è il **Boia** come boss: il suo avambraccio è una mannaia, e morendo lascia il **Braccio-mannaia**. Il vicolo è lungo circa 400 blocchi in cinque zone (Radura, Vicolo delle ossa, Fossa di scarico, Gola delle costole, Macello del Boia: `piano-prologo.md`, regola 20).
6. Si muore davvero: si riparte accanto al compagno vivo o dall'ultimo punto di ripresa (cambiato il 07/12 e il 09/12, dettagli in `piano-prologo.md`).
7. Dall'altra parte, la **Custode** (anziana umana) e il **Rifugio** nella Crepa, un buco della Prigione che i demoni non vedono.

## Il giro di gioco

Rifugio → scegli una zona → la combatti → torni col sangue → ti potenzi → zona successiva. Deve essere **frenetico**.

- **Sangue**: a ogni uccisione vola da solo dal demone al giocatore (niente da raccogliere); il totale si vede sopra la barra degli oggetti.
- **Fame**: assorbire un demone sfama, di più se il suo grado è alto (Nexor, 25/12).
- **Frenesia**: uccisioni rapide caricano una barra; piena = 10 secondi più veloce e più forte, sangue doppio, schermo rosso. Se smetti di uccidere si svuota.
- **Zone liberate**: gli umani liberati vanno nel Rifugio e aprono servizi (fabbro, guaritrice, allenatore).
- **Statistiche** (si comprano col sangue, costo crescente): Vigore (cuori), Forza (danno), Rapidità (velocità), Sete (ti curi colpendo), Scatto (scatto in avanti tenendo premuto con l'arma), Avidità (più sangue).
- **In più giocatori**: le statistiche sono di ogni giocatore, le zone liberate valgono per tutto il mondo; chi entra dopo fa il suo prologo.

## Le armi

Le armi sono **arti strappati ai demoni e ai capi**: solo lo Scarto, "mezzo demone", riesce a usarli. Ogni capo lascia il suo arto, la **fucina** del Rifugio lo trasforma in arma col sangue, ogni arma si migliora da +1 a +5. **Nessuna arma si consuma.** In mano l'arma si vede attaccata al braccio dello Scarto. Ogni arma ha due **tecniche**: tasto Usa, e Shift + tasto Usa (deciso il 20/12: un'arma per casella della barra, niente oggetto unico che le contiene tutte).

| Zona della Prigione | Capo | Arma |
| --- | --- | --- |
| Prologo (Discarica) | Boia degli Scarti | Braccio-spada (trovato in un cadavere) e Braccio-mannaia (strappato al Boia) |
| 1. I Recinti | il Sorvegliante | Braccio-ascia: lenta, colpisce tutt'intorno |
| 2. Il Mattatoio | il Macellaio | Gambe-falce: velocissime, fanno sanguinare |
| 3. I Pozzi del Prelievo (sedia del prelievo di Jowa, copiata con credito) | la Sanguisuga Madre | Lancia-siringa: ruba sangue a distanza |
| 4. I Laboratori della Carne | il Plasmatore | Lama viva: più forte a ogni uccisione |
| 5. Le Mura del Confine (si vede il vuoto) | il Guardiano | Spadone: si carica tenendo premuto |
| 6. La Torre del Portale | l'Arconte | apre il portale verso l'overworld |

Dopo: overworld sotto l'eclissi, avamposti, **Capitale**, il **Signore dell'Eclissi**. Battuto lui torna il sole e si ricalibra il portale per le dimensioni bonus.

## I rivali dei demoni

- **Lucenti**: esseri di cristallo e luce (bianco e oro), vogliono "purificare" gli umani facendone statue obbedienti. Si incontrano **raramente** e soprattutto nella parte finale del gioco (dimensione **Cielo di Vetro**); prima solo in apparizioni rare e ben scelte nella storia.
- **Sciame**: insetti e funghi, mente unica; dimensione **Alveare**.
- **Annegati**: creature degli abissi che usano gli umani come gusci; dimensione **Abisso**.

## Limiti tecnici noti

- La mod non può cambiare le opzioni di creazione del mondo: in un **mondo nuovo** porta il giocatore nella Discarica al primo ingresso; l'overworld resta casuale.
- **Eclissi**: sole sostituito da un anello viola, cielo viola, tempo fermo a mezzogiorno, nebbia viola accesa e spenta con un comando (07/12: prima era "luna ad anello e notte", cambiato perché Nexor vuole il cielo viola). L'anello resta anche dopo la liberazione ("cicatrice").
- **Costruzioni grandi** (Capitale): la Rocca di Jowa ha mostrato che blocchi messi dal codice a volte non finiscono nel file del mondo. Provare presto e in piccolo.
- **Telefono**: al massimo 12-15 nemici vivi insieme.
