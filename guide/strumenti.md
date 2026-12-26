# Gli strumenti: chi fa cosa

Lo scopo è che ogni lavoro lo faccia chi lo fa costando meno. L'IA scrive file di testo, che per lei costano poco. Guardare immagini e mondi costa molti token all'IA e niente alla persona: quindi **guarda la persona**, e dice a parole cosa cambiare.

**L'IA non usa questi programmi e non li comanda guardando lo schermo**: crea tutto scrivendo i file. Blockbench, il visore del sito e l'Editor servono a controllare a occhio un lavoro fatto con il codice. Il giro è:

1. La persona descrive la cosa a voce o per scritto.
2. L'IA fa il **primo prototipo** il più fedele possibile alla descrizione, scrivendo i file come sempre. Non guarda immagini e non carica skill per vederlo: i controlli suoi restano testuali (`npm run verify`, prove). **Unica eccezione: armi e attrezzi in mano**, che l'IA guarda sempre in foto nel gioco e mostra alla persona prima di dire "fatto" (`npm run foto-armi`, `guide/armi-in-mano.md`).
3. La persona lo guarda nel **sito in diretta** (`npm run guarda`), che si aggiorna da solo mentre l'IA salva i file. Blockbench e l'Editor si aprono solo per ritoccare o costruire.
4. Le correzioni arrivano a parole, oppure la persona ritocca il modello in Blockbench e salva: il file salvato è il **riferimento dalla persona all'IA**, che lo rilegge come testo e continua da lì.

| Lavoro | Strumento | Chi | Come |
| --- | --- | --- | --- |
| **Dare un'occhiata mentre l'IA crea** | **sito in diretta** nel browser | persona guarda, IA scrive | `npm run guarda` |
| Costruire e provare a mano nel mondo | **Minecraft Editor** (ambiente centrale) | persona | `npm run prova-mc -- --editor` |
| Modelli 3D, texture, animazioni | **Blockbench** | IA scrive, persona guarda e ritocca | `npm run anteprima -- <nome>` |
| Logica (cosa succede, quando) | **a parole → script** | persona descrive, IA scrive | prova automatica in `scripts/prove.js` |
| Strumenti nostri dentro l'Editor | **estensione dell'Editor** | IA | prototipo, solo con Minecraft Preview |
| Provare tutto | **mondo di prova** | persona (PC o telefono) + prove automatiche | `npm run prova-mc`, sito, `npm run prova-server` |

## Sito in diretta: lo sguardo senza aprire programmi

`npm run guarda` accende il sito del team sul PC (<http://localhost:8765>) e lo apre nel browser. A ogni file salvato in `addon/` rigenera il sito e la pagina si ricarica da sola, aprendo nel visore 3D la cosa appena cambiata: modello, texture e animazioni. Se il file non corrisponde a un contenuto, per esempio un nome nel file `.lang`, resta aperta la cosa che si stava guardando.

- **All'IA non costa niente**: scrive i file come sempre, e il resto lo fa lo script. Niente foto, niente Minecraft, niente Blockbench.
- **L'IA lo accende da sola in sottofondo** quando inizia a creare o modificare modelli, texture o blocchi. Se è già acceso, apre solo la pagina.
- Si ferma chiudendo la sessione, oppure con Ctrl+C nella finestra in cui è partito.

## Minecraft Editor

Modalità di Minecraft per costruire, modificare e provare mondi con tastiera e mouse. Funziona solo su **PC Windows**, anche sulla versione normale di Minecraft (documentazione Microsoft "Bedrock Editor", 11/2026). `npm run prova-mc -- --editor` installa l'add-on come al solito e apre l'Editor invece del gioco. Se Minecraft è già aperto (fuori da un mondo), aggiungi `--chiudi`.

- Serve per il mondo: zone di prova, strutture, stazioni del tutorial. **Non** crea blocchi, oggetti, ricette o modelli: quelli restano file in `addon/`.
- L'Editor mostra solo i mondi segnati come suoi nel `level.dat` (`isCreatedInEditor` e `editorWorldType`), non quelli normali. Per questo `--editor` prepara un terzo mondo, **"Coop Space - Editor"**: copia del laboratorio con quei segni, pack aggiornati a ogni lancio e costruzioni che restano. Provato il 05/12/2026: compare nella lista dell'Editor e si apre. I mondi per giocare non vengono toccati.

## Blockbench

Programma gratuito per modelli 3D nel formato di Bedrock (consigliato da Microsoft). Sul PC si installa con `winget install JannisX11.Blockbench`; senza installare c'è <https://web.blockbench.net>.

- `npm run anteprima` elenca i modelli; `npm run anteprima -- <nome>` apre il modello in Blockbench e stampa dove sono texture e animazioni (Animate → Import Animations).
- Se la persona lo ritocca e salva (Ctrl+S), il file nel progetto cambia: l'IA lo rilegge come testo, poi `npm run verify`.
- Dal telefono: il visore 3D del sito mostra modelli e animazioni dell'add-on, e quelli di una proposta circa 2 minuti dopo il push.

## Logica: perché a parole e non a blocchi

Si era pensato a Blockly o "Codely" (05/12/2026): Codely non risulta come strumento per Minecraft; Code Builder (MakeCode, a blocchi) esiste solo in Education Edition e lavora con comandi nel mondo, non crea add-on. Un editor a blocchi nostro costerebbe da costruire e mantenere più di quanto fa risparmiare, finché tutti lavorano con un'IA: descrivere a parole è già il modo più veloce. Si riconsidera se qualcuno vuole fare la logica senza IA.

## Estensione dell'Editor

Le estensioni aggiungono pannelli e strumenti dentro l'Editor (API `@minecraft/server-editor`, ancora in pre-release; starter kit ufficiale `Mojang/minecraft-editor-extension-starter-kit`, TypeScript). Per Mojang funzionano **solo in Minecraft Preview**, e le API cambiano con le versioni. Quindi:

- è un **prototipo** sul PC di Nexor, che ha Minecraft Preview;
- non va mai in `addon/` (arriverebbe nei mondi veri) e non lo devono installare gli altri;
- diventa uno strumento per tutti solo quando le API escono dalla pre-release.
