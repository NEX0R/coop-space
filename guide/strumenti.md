# Gli strumenti: chi fa cosa

Lo scopo è che ogni lavoro lo faccia chi lo fa costando meno. L'IA scrive file di testo, che per lei costano poco. Guardare immagini e mondi costa molti token all'IA e niente alla persona: quindi **guarda la persona**, e dice a parole cosa cambiare.

**L'IA non usa questi programmi e non li comanda guardando lo schermo**: crea tutto scrivendo i file. Blockbench, il visore del sito e l'Editor servono a controllare a occhio un lavoro fatto con il codice. Il giro è:

1. La persona descrive la cosa a voce o per scritto.
2. L'IA fa il **primo prototipo** il più fedele possibile alla descrizione, scrivendo i file. Prima di passarlo, lo confronta con la descrizione con una sola foto (`npm run anteprima -- <nome> --foto`).
3. La persona lo guarda in Blockbench, nel visore del sito o nell'Editor.
4. Le correzioni arrivano a parole, oppure la persona ritocca il modello in Blockbench e salva: il file salvato è il **riferimento dalla persona all'IA**, che lo rilegge come testo e continua da lì.

| Lavoro | Strumento | Chi | Come |
| --- | --- | --- | --- |
| Costruire e provare a mano nel mondo | **Minecraft Editor** (ambiente centrale) | persona | `npm run prova-mc -- --editor` |
| Modelli 3D, texture, animazioni | **Blockbench** | IA scrive, persona guarda e ritocca | `npm run anteprima -- <nome>` |
| Logica (cosa succede, quando) | **a parole → script** | persona descrive, IA scrive | prova automatica in `scripts/prove.js` |
| Strumenti nostri dentro l'Editor | **estensione dell'Editor** | IA | prototipo, solo con Minecraft Preview |
| Provare tutto | **mondo di prova** | persona (PC o telefono) + prove automatiche | `npm run prova-mc`, sito, `npm run prova-server` |

## Minecraft Editor

Modalità di Minecraft per costruire, modificare e provare mondi con tastiera e mouse. Funziona solo su **PC Windows**, anche sulla versione normale di Minecraft (documentazione Microsoft "Bedrock Editor", 11/2026). `npm run prova-mc -- --editor` installa l'add-on come al solito e apre l'Editor invece del gioco.

- Serve per il mondo: zone di prova, strutture, stazioni del tutorial. **Non** crea blocchi, oggetti, ricette o modelli: quelli restano file in `addon/`.
- Da verificare la prima volta: se il mondo di prova "Coop Space" compare nella lista dell'Editor o se serve un progetto nuovo con i pack attivi. Scrivi qui l'esito.

## Blockbench

Programma gratuito per modelli 3D nel formato di Bedrock (consigliato da Microsoft). Sul PC si installa con `winget install JannisX11.Blockbench`; senza installare c'è <https://web.blockbench.net>.

- `npm run anteprima` elenca i modelli; `npm run anteprima -- <nome>` apre il modello in Blockbench e stampa dove sono texture e animazioni (Animate → Import Animations).
- Se la persona lo ritocca e salva (Ctrl+S), il file nel progetto cambia: l'IA lo rilegge come testo, poi `npm run verify`.
- **L'IA che vuole vedere** usa `npm run anteprima -- <nome> --foto`: una sola immagine con 4 viste in `out/anteprima/<nome>.png` (circa 25 secondi, Creator Tools `render model`). Solo quando deve giudicare l'aspetto, non a ogni passo. Prima di guardare, controlla in modo testuale (`npm run verify`, prove, ContentLog).
- Dal telefono: il visore 3D del sito mostra modelli e animazioni dell'add-on, e quelli di una proposta circa 2 minuti dopo il push.

## Logica: perché a parole e non a blocchi

Si era pensato a Blockly o "Codely" (05/12/2026): Codely non risulta come strumento per Minecraft; Code Builder (MakeCode, a blocchi) esiste solo in Education Edition e lavora con comandi nel mondo, non crea add-on. Un editor a blocchi nostro costerebbe da costruire e mantenere più di quanto fa risparmiare, finché tutti lavorano con un'IA: descrivere a parole è già il modo più veloce. Si riconsidera se qualcuno vuole fare la logica senza IA.

## Estensione dell'Editor

Le estensioni aggiungono pannelli e strumenti dentro l'Editor (API `@minecraft/server-editor`, ancora in pre-release; starter kit ufficiale `Mojang/minecraft-editor-extension-starter-kit`, TypeScript). Per Mojang funzionano **solo in Minecraft Preview**, e le API cambiano con le versioni. Quindi:

- è un **prototipo** sul PC di Nexor, che ha Minecraft Preview;
- non va mai in `addon/` (arriverebbe nei mondi veri) e non lo devono installare gli altri;
- diventa uno strumento per tutti solo quando le API escono dalla pre-release.
