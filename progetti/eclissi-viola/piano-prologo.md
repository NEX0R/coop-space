# Eclissi Viola, fase 1: il prologo (Discarica → portale → Rifugio provvisorio)

Scheda del compito (AGENTS.md, Metodo 1). Storia e decisioni: `documento-di-gioco.md`. Ramo `eclissi-viola-prologo`, pull request in bozza "In corso: Eclissi Viola, il prologo".

**Regole approvate da Nexor il 05/12/2026** (prove nel gioco dal PC). Prima di scrivere contenuti leggi le skill Mojang: `npx mct skills create-mob`, `create-item`, `create-block`, `design-model`.

## Regole

**Pacchetti**
1. Mod nuova "Eclissi Viola": `addon/behavior_packs/eclissi_viola_bp` e `addon/resource_packs/eclissi_viola_rp`, UUID nuovi (generati una volta, poi mai cambiati), il BP dipende dal suo RP e da nient'altro, `@minecraft/server` 2.11.0, `min_engine_version` 1.26.60, nomi `coop:`.
2. In `mods.json` con `"separata": true` (autori: Nexor). `scripts/package.mjs`: i pack di una mod separata **non** entrano in `coop-space.mcaddon` né nel mondo di prova del gruppo; escono `eclissi-viola.mcaddon` e un mondo di prova suo, `eclissi-viola-mondo-prova.mcworld`, **nuovo** (generazione normale, non il tutorial di Jowa). `build.yml` carica anche `dist/*-mondo-prova.mcworld`; `prova-mc` sa aprire il mondo di Eclissi Viola. Il sito mostra la mod da `mods.json`.

**Dimensione e ingresso**
3. `coop:discarica` e `coop:prigione` registrate in `system.beforeEvents.startup`.
4. **Mondo nuovo** = al primo caricamento con la mod il tempo assoluto del mondo è sotto 1200 tick (1 minuto): si salva una proprietà del mondo. Solo in un mondo nuovo, ogni giocatore che entra per la prima volta (proprietà del giocatore `coop:ev_prologo` assente) va nella Discarica e parte il prologo. Nei mondi vecchi non succede niente, tranne con il comando della regola 15.
5. Nella Discarica il giocatore è in modalità **avventura** (non rompe blocchi); uscendo dal portale torna in sopravvivenza.

**La Discarica**
6. Sembra infinita: lo script costruisce intorno al giocatore pezzi di discarica (descritti nel codice, varianti casuali, come `rocca_dati.js` di Jowa) in un raggio di 3 chunk mentre cammina; oltre c'è una **nebbia** grigio-viola (visibilità circa 24 blocchi, file di nebbia nel RP acceso con `/fog`). Sotto c'è il vuoto: chi cade torna sul vicolo.
7. Blocchi nuovi (16×16, `minecraft:geometry`): Ammasso di carne / Flesh Heap, Mucchio d'ossa / Bone Heap, Cadavere mutato / Mutant Corpse (modello proprio, 2 varianti).
8. Il **vicolo**: un sentiero di circa 200 blocchi tra muri di cumuli, segnato da luci deboli e strisce di sangue, che porta dritto al portale.

**Il prologo**
9. **Scena d'apertura** (non giocabile, circa 12 secondi; cambiata il 07/12): schermo nero, titolo *"Anno 412 dell'Eclissi"* con sottotitolo *"Discarica degli Scarti"*, inventario vuoto. Il giocatore è fermo (niente movimento né visuale: `inputPermissions`), la telecamera (`camera.setCamera`) mostra il **Boia degli Scarti** che arriva trascinandosi e lo colpisce: lampo rosso, schermo nero (il colpo non fa danno). Il Boia se ne va.
10. **Risveglio** tra circa 12 cadaveri di Mutati sparsi e girati a caso. Solo uno, scelto a caso ogni volta, ha le Braccia-spada: usandolo **o colpendolo** si ottiene il **Braccio-spada** e compare *"OBIETTIVO: uccidi tutti i demoni e scappa"*. Se dopo 30 secondi nessuno l'ha trovato, brilla appena. I cadaveri non si rompono e non spariscono.
11. **Braccio-spada** (`coop:braccio_spada`, Arm Blade): arma, 7 di danno (spada di ferro 6), **nessuna durabilità**, non si fabbrica (nessuna ricetta), `minecraft:display_name`. Prima versione con texture piatta; modello 3D più avanti.
12. **Mutato** (`coop:mutato`, Mutant): umano trasformato con braccia-lama, 14 di vita, 3 di danno, veloce. **Cambiata il 09/12** (prova di Nexor e Lepsy: "ne spawnano troppi, troppo ostico"): lungo il vicolo 6 gruppi **già al loro posto** (2, 3, 3, 4, 4, 4: 20 in tutto, prima 33), messi una sola volta quando la Discarica costruisce il loro pezzo di vicolo, oltre la nebbia: non si vedono comparire. **Dormono** finché un giocatore non arriva a 10 blocchi o li colpisce, poi si sveglia tutto il gruppo e insegue fino a 24 blocchi. Sono gli stessi per tutti: non spariscono da soli, non ricompaiono quando si muore. Il vicolo si rimette da capo solo quando qualcuno comincia il prologo e nessun altro è dentro. Un punto di ripresa ogni 30 blocchi di vicolo raggiunti.
13. **Si muore davvero** (cambiata il 07/12, prima la vita restava a 1): si riparte con il Braccio-spada (`keepOnDeath`: non cade mai) **accanto a un compagno vivo nel vicolo, se c'è** (09/12), se no dall'ultimo punto di ripresa. I Mutati restano quelli. La scena d'apertura non si ripete.
14. **Portale** a fine vicolo (cornice con particelle, accesa solo con il Boia morto, regola 16): entrandoci il giocatore va nel **Rifugio provvisorio** in `coop:prigione` (una stanza nella roccia con la scritta "Il Rifugio: in costruzione"), torna in sopravvivenza e `coop:ev_prologo` diventa `fatto`. Chi esce dal gioco a metà riprende dall'ultimo punto di ripresa.
15. Comandi di prova: `/scriptevent coop:ev_prologo` (ricomincia il prologo per chi lo scrive, anche in un mondo vecchio), `/scriptevent coop:ev_rifugio` (va dritto al Rifugio). Richiedono i trucchi, quindi sono inerti per chi gioca normalmente.

16. **Boss** (aggiunta il 07/12, cambiata il 09/12): il Boia degli Scarti aspetta davanti al portale. Compare quando un giocatore arriva in fondo al vicolo: 60 di vita **più 30 per ogni altro giocatore nel prologo** (al massimo 150), 5 di danno, lento, barra del boss. Uno solo per tutti. Torna a vita piena **solo se muoiono tutti** quelli del prologo. Morendo lascia a terra una **Mannaia del Boia** (`coop:mannaia_boia`, Executioner's Cleaver: 9 di danno, non si consuma, non cade alla morte) per ogni giocatore nel vicolo. Il portale si accende solo quando il Boia è morto; prima dice *"Il portale è spento: il Boia lo sorveglia"*.

**Aggiunte del 23/12** (chieste da Nexor il 20/12, approvate il 23/12: le armi sono arti, non attrezzi):

17. **Boia con il braccio-mannaia**: nel modello del Boia l'avambraccio destro *diventa* la mannaia (osso e tendini che si allargano in una lama, niente manico). Morendo lascia il **Braccio-mannaia**: stesso identificativo `coop:mannaia_boia` (così non si rompe niente in chi l'ha già), nomi nuovi *Braccio-mannaia / Cleaver Arm*, icona nuova (avambraccio strappato con la lama).
18. **Armi attaccate al corpo**: Braccio-spada e Braccio-mannaia hanno un modello 3D in mano (attachable legato all'osso `rightitem`): una guaina di carne copre mano e avambraccio e la lama esce dalle nocche, in prima e in terza persona. Cambiando casella torna la mano normale. Il modello del giocatore non si tocca (niente `player.entity`), così va d'accordo con le altre mod.
19. **Tecniche** (tasto Usa: tasto destro sul PC, tenere premuto sul telefono; con Shift = accovacciato). Solo i Mutati e i demoni prendono danno, mai i giocatori né i cadaveri. Ogni tecnica ha una ricarica che si vede sull'oggetto.
    - Braccio-spada, **Affondo**: scatto in avanti di circa 5 blocchi; 7 di danno a chi incontra. Ricarica 3 s.
    - Braccio-spada + Shift, **Turbine**: 5 di danno e una spinta a tutti nel raggio di 3,5 blocchi. Ricarica 6 s.
    - Braccio-mannaia, **Schianto**: onda a terra lunga 7 blocchi davanti: 6 di danno, lancia in alto e indietro. Ricarica 5 s.
    - Braccio-mannaia + Shift, **Esecuzione**: carica di mezzo secondo (si rallenta), poi un colpo al nemico davanti entro 4 blocchi: 12 di danno, il triplo se ha meno di un terzo della vita. Ricarica 8 s.
    Prove automatiche: regole pure in `logica.js` (danno dell'Esecuzione, chi è un bersaglio, ricariche) in `scripts/prove.js`; prova da giocatore: l'Affondo sposta il giocatore e ferisce un Mutato, il Turbine non ferisce un altro giocatore.
20. **Livello più lungo** (circa 400 blocchi invece di 200), un sentiero che gira e sale e scende, in cinque zone:
    1. **Radura del risveglio** (come ora).
    2. **Vicolo delle ossa**: stretto e tortuoso, poi sale sui cumuli.
    3. **Fossa di scarico**: una fossa rotonda; si scende lungo una rampa a spirale sulla parete fino al fondo.
    4. **Gola delle costole**: le costole di un demone gigante fanno da archi sopra il sentiero; un tratto è un ponte d'ossa sul vuoto (chi cade torna al punto di ripresa); un **bivio** porta a un angolo nascosto con un premio (2 mele d'oro, una volta per giocatore).
    5. **Macello del Boia**: arena rotonda con pilastri di sbarre, cerchio di pietra crepata e il portale in fondo.
    Il sentiero è una linea di punti (`SENTIERO` in `discarica_dati.js`): pavimento, muri, punti di ripresa e gruppi di Mutati si calcolano dalla distanza lungo il sentiero, non più dalla z. Mutati: sempre 20, in 6 gruppi distribuiti sulle zone 2-4; un punto di ripresa per gruppo.

**Nomi (it / en)**: Discarica degli Scarti / Dump of the Discarded; Boia degli Scarti / Executioner of the Discarded; Mutato / Mutant; Braccio-spada / Arm Blade; Braccio-mannaia / Cleaver Arm (prima Mannaia del Boia); Ammasso di carne / Flesh Heap; Mucchio d'ossa / Bone Heap; Cadavere mutato / Mutant Corpse; Portale della Discarica / Dump Portal; Rifugio / Refuge.

**Ricette**: nessuna in questa fase.

**Prove automatiche**
- `scripts/prove.js` (o prove del pack): mondo nuovo sì/no dal tempo assoluto; danno ridotto per restare a 1; numero di Mutati per ondata e tetto di 12.
- Prova da giocatore (`guide/prova-server.md`): un giocatore che entra in un mondo nuovo finisce nella Discarica; scena (fermo, poi libero, il colpo del Boia non toglie vita); 12 cadaveri e uno solo con le braccia; colpire il cadavere dà il Braccio-spada e il cadavere resta; morte = ripresa con il Braccio-spada; Boia dopo le ondate; portale spento con il Boia vivo e acceso dopo; arrivato al portale è nel Rifugio, in sopravvivenza.

## Passi (commit e push a ogni passo con `npm run verify` a 0 errori e 0 avvisi)

1. **Pacchetti vuoti** + `mods.json` + `package.mjs`/`build.yml`/`prova-mc` (regole 1-2). Controllo: `npm run package` crea `eclissi-viola.mcaddon` e il suo mondo; `coop-space.mcaddon` non contiene Eclissi Viola.
2. **Prova tecnica, PUNTO DI STOP**: dimensioni registrate, ingresso nel mondo nuovo (regole 3-5), una piattaforma di prova nella Discarica con qualche blocco messo dal codice. Prova su PC (`npm run prova-mc`, mondo "Eclissi Viola - prova"; Nexor prova dal PC, non dal telefono): si entra nella dimensione? Il cielo com'è? Uscendo e rientrando i blocchi ci sono ancora (problema della Rocca)? Se la dimensione non funziona, fermarsi e proporre a Nexor un ripiego (per esempio la Discarica in una zona lontanissima dell'overworld) prima di andare avanti. **Esito 05/12 (PC): superata.** Si entra nella Discarica, i blocchi non si rompono, rientrando la piattaforma c'è (scritta verde). Il cielo è quello normale dell'overworld: lo coprirà la nebbia del passo 3.
3. Blocchi della Discarica, pezzi generati intorno al giocatore, nebbia, vicolo (regole 6-8). **Fatto 07/12**: `scripts/discarica_dati.js` (colonne pure, seme 412) e `discarica.js` (un chunk alla volta con `system.runJob`, segno di bedrock sotto il pavimento); nebbia `fogs/nebbia_discarica.json`. Prova da giocatore `scripts/prove-giocatore-eclissi` (`npm run prova-server -- --mod eclissi_viola`, anche nella build): ingresso da solo nel mondo nuovo, vicolo libero, cumuli intorno, ritorno dal vuoto. (`npm run guarda` non esiste ancora: forse con la PR #69.)
4. Braccio-spada, Boia, titoli (regole 9-11). **Fatto 07/12** (con la regola 13 anticipata, perché il Boia colpisce già): `scripts/prologo.js`; modello e texture del Boia e icona del Braccio-spada da `progetti/eclissi-viola/disegna-mob.mjs`. Il cadavere del Braccio-spada è a (4, 61, -12), il Boia compare a (0.5, 61, 4.5). Nota: in `world.beforeEvents.entityHurt` la vita del giocatore è **già scalata** del colpo (vita di prima = vita + danno), sia con `applyDamage` sia con i colpi dei mob. La prova da giocatore controlla inventario svuotato, un solo Boia da 40, Braccio-spada usando il cadavere in avventura, vita minima 1 anche contro i colpi veri del Boia.
   **Correzioni 07/12 dopo la prova di Nexor sul PC** ("il cielo non è viola, il cadavere è troppo piccolo, il braccio sul cadavere non sembra la spada che si raccoglie"): il cadavere del Braccio-spada ora è un'entità, `coop:cadavere_braccio`, cioè il modello del Mutato (passo 5) sdraiato e a grandezza piena, con le due Braccia-spada dritte in su. Ogni giocatore ne stacca una, che sparisce (proprietà `coop:braccia`). Braccia del Mutato e icona usano la stessa tavolozza (`disegna-mob.mjs`). Cielo: colore viola del bioma `ocean` (quello delle dimensioni vuote: `biomes/ocean.client_biome.json`), tempo fermo a mezzogiorno, sole sostituito da un anello viola, nebbia più viola. Nota tecnica: usando un'entità non scatta `playerInteractWithEntity`, scatta l'azione `coop:usato` del componente `minecraft:interact` (`dataDrivenEntityTrigger`).
5. Mutati, ondate, vita minima, punti di ripresa (regole 12-13). **Fatto 07/12**: `scripts/ondate.js` (ondate a z 30, 60 … 180 da 3 a 8 Mutati, comparsi 14 blocchi avanti nel vicolo; tetto di 12 vivi in tutta la Discarica; ogni giocatore ha le sue; superata = punto di ripresa, usato per chi cade nel vuoto e per chi rientra nel gioco, che rifà l'ondata a metà). Regole pure in `logica.js` (`ONDATE`, `ondataDaFarPartire`, `mutatiDaFare`, `zRipresa`). Mutato `coop:mutato` (14 vita, 3 danno, veloce, scala 1.1) da `disegna-mob.mjs`. Prova da giocatore: prima ondata da 3, tetto di 12 con 10 Mutati già vivi, ritorno dal vuoto al punto di ripresa. Nota: le proprietà dinamiche sono separate per pack, il pack di prova non legge quelle della mod.
6. Portale, Rifugio provvisorio, comandi di prova (regole 14-15). Parte 1 fatta 07/12: cornice del portale.
   **Cambio di storia del 07/12** (prova di Nexor sul PC: "colpendo il cadavere è sparito senza dare l'arma, e non si muore"; poi: "la prima scena deve essere che il Boia uccide il protagonista, come un'animazione; poi ti svegli tra tanti cadaveri e solo uno ha la spada; il Boia diventa il boss finale della prima zona"): regole 9, 10, 13 riscritte e regola 16 nuova, approvate. Prima scena, cadaveri e morte (6b), poi boss, portale e Rifugio (6c).
7. Prove automatiche, `npm run verify`, `npm run prova-server`, unione con `origin/main`, `TASKS.md`, descrizione della pull request con `## Come provarlo` (nomi e grafica compresi), `npm run prova-mc` per Nexor.

## Dopo questa fase

Fase 2: il Rifugio vero (Custode, sangue, statistiche, Frenesia). Fase 3: I Recinti (Sorvegliante, Braccio-ascia, fucina).
