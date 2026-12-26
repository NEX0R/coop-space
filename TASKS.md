# Compiti

Prendi un compito scrivendo il tuo soprannome accanto (mai il nome vero: il progetto è pubblico), e avvisa sul gruppo WhatsApp. Quando è fatto, spostalo in "Fatto" con una riga su cosa è cambiato.

## Preamboli (prima di creare contenuti)

Fatti: basta che almeno una persona oltre a Nexor abbia fatto ogni passo. Chi arriva dopo li rifà con il proprio assistente durante l'accoglienza (`guide/accoglienza.md`).

**A. Accesso**
- [x] Jowa ha accettato l'invito (15/11, accesso in scrittura)
- [x] Gli altri del gruppo mandano a Nexor il nome utente GitHub (o usano "Chiedi l'accesso" nel sito) e accettano l'invito
  - Fatto da Jowa. ReverendoLupo invitato il 12/12; Lepsy e Voltex quando iniziano.
- [x] Nexor installa sul proprio account GitHub l'app "ChatGPT Codex Connector" per `coop-space` (serve a chi usa Codex)
  - Installata il 15/11 solo su `coop-space`.

**B. Assistenti collegati**
- [x] Ognuno fa l'accoglienza con il proprio assistente ("Inizia qui" nel README: scrive "Ciao, sono <soprannome>, sono nuovo")
  - Fatta da Jowa (proposta #68, fusa) e da Lepsy (proposta #87). ReverendoLupo e Voltex la fanno quando iniziano.

**C. Prova nel gioco**
- [x] Provare `coop-space.mcaddon` sul telefono: importarlo, attivarlo in un mondo, piazzare il "Blocco di prova Coop" e controllare che compaia il messaggio in chat
  - Funziona sul telefono di Nexor (16/11) e sul suo PC. Agli altri conviene rifarla una volta, durante l'accoglienza.

**D. Decisioni di gruppo**
- [x] Chi si occupa di cosa: per ora ognuno un po' di tutto, senza ruoli fissi
- [x] Il primo add-on vero: superato, di add-on ne abbiamo già fatti diversi (Coop Space, Sangue Immortale, Eclissi Viola, Terra Bruciata, i progetti di Jowa)
- [x] Chi approva le pull request degli altri
  - Deciso il 16/11: chiunque del gruppo, dopo aver provato l'anteprima. Se qualcosa va storto si torna indietro con "Revert" (vedi `guide/approvare-e-tornare-indietro.md`).

## Da fare

Diviso per add-on. I lavori già iniziati si vedono nel sito, tra le proposte e i prototipi.

**Coop Space**
- [ ] Tubi, parte 2: filtri per ogni lato (solo questi oggetti / tutto tranne questi). **Chi:** Nexor
- [ ] Tubi, parte 3: moduli potenzianti (velocità, più oggetti alla volta, invio a tutte le entrate insieme). **Chi:** Nexor
- [ ] Tubi colorati con le tinture: si collegano solo ai tubi dello stesso colore. **Chi:** Nexor
- [ ] Priorità delle entrate: le casse con il numero più alto si riempiono per prime. **Chi:** Nexor
- [ ] Tubi con collisione sottile: oggi si sbatte contro tutto il cubo (le scatole su misura richiedono un esperimento: aspettare che diventino stabili). **Chi:** ?

**Sangue Immortale**
- [ ] Rocca del Drago che non si salva su disco: nel gioco c'è, ma i suoi blocchi mancano nel file del mondo (oggi si ricostruisce da sola a ogni ingresso). Capire perché. **Chi:** ?

**Strumenti e sito**
- [ ] (Facoltativo) Provare Blockbench per modelli 3D e texture. **Chi:** ?
  - In corso con la proposta #69 (Strumenti visivi).

## In corso

- [ ] Katana (la mod di Jowa) nel repository come mod a sé stante, dal suo file .mcaddon 0.15.6: pack propri, nomi `katana:` e codici dei pack invariati; tolta la dipendenza della grafica dalla logica, script su `@minecraft/server` 2.11.0, ricetta della Katana di ferro in diagonale (prima era uguale alla spada di ferro). **Chi:** Nexor

## Fatto

- [x] `npm run verify` ferma i dati personali prima che finiscano nel repository pubblico: percorsi di un PC con il nome dell'utente, numero dell'account di Minecraft, email private. Dice file e riga, mai il dato trovato. I nomi veri non li riconosce: restano da guardare. Nel gioco non cambia niente. **Chi:** Nexor
- [x] La prova da giocatore del compattatore tocca il Nucleo a mani vuote davvero. Prima usava un oggetto, e il gioco rifiuta un secondo tocco con un oggetto entro mezzo secondo dal primo: dal 9/12 aveva fermato a torto 17 build su quattro proposte. Ora, se la macchina non si monta, la build scrive quale blocco è fuori posto e cosa ha in mano il giocatore. Nel gioco non cambia niente. **Chi:** Nexor, Jowa
- [x] Standard delle armi in mano, seconda parte: le armi nuove entrano da sole nel registro, così anche nei rami in lavorazione un modello 3D mai guardato nel gioco ferma `npm run verify`. Nella guida: quale presa per spade, falci e armi da fuoco. **Chi:** Nexor
- [x] `npm run verify` trova anche le ricette rotte (disegno, oggetti che non esistono, campi mancanti) e i comandi Mojang che non esistono negli script. Provato con 65 errori messi apposta: 60 trovati, prima 2. Circa 3 secondi in più. Balestra e bara di Sangue Immortale sono segnate "già note" e le corregge Jowa. **Chi:** Nexor
- [x] Sito: i prototipi si aprono nel visore con il loro modello 3D vero (gli stessi file `.geo.json` del gioco, letti dal ramo della proposta), anche le creature; i blocchi con più texture (es. il coperchio del barile di petrolio) le mostrano faccia per faccia, anche nella versione stabile. Prima i blocchi dei prototipi comparivano come cubi. **Chi:** Nexor
- [x] Compiti divisi per add-on (Coop Space, Sangue Immortale, Strumenti e sito) e preamboli chiusi: basta che una persona oltre a Nexor li abbia fatti (Jowa). **Chi:** Nexor
- [x] Tutorial: subito a sud della stazione 6 (x 110, z 20) un compattatore già montato e in funzione. Dietro la ventola, in un recinto di vetro con il tetto di ardesia (niente sole: non bruciano), una gabbia fa comparire ogni 6 secondi uno zombie, uno scheletro o un ragno a turno (al massimo 3, solo con un giocatore vicino); la ventola li risucchia e bottino e Boccette magiche finiscono nel barile destro (nel sinistro 64 carboni e 64 boccette vuote). Solo le gabbie del tutorial lo fanno. Nei mondi dove il quartiere c'era già si aggiunge da sola. **Chi:** Nexor
- [x] Rocca del Drago che non sparisce più: nel laboratorio di Nexor risultava costruita ma i blocchi non erano mai stati salvati (Minecraft chiuso prima del salvataggio) e il tutorial non ripartiva. Ora a ogni ingresso nel mondo, e con `/scriptevent vamp:rocca`, si controlla la colonna centrale di ogni Rocca: se è tutta aria la Rocca si rifà uguale, senza raddoppiare il Signore e le guardie. La prova da giocatore del tutorial controlla la Rocca e la sua ricostruzione. **Chi:** Nexor
- [x] Due mondi di prova sul PC con `npm run prova-mc`: "Coop Space - le mie mod" (solo Coop Space, senza vampiri) e "Coop Space - laboratorio" (tutto: Coop Space, Sangue Immortale e i progetti personali del gruppo, come Katana e Golem Operai, solo in questo mondo). Punto iniziale: `npm run prova-mc -- --salva-inizio` lo salva dopo il primo ingresso, `--ripristina` riporta i due mondi lì. **Chi:** Nexor
- [x] Compattatore di mob: 31 blocchi (14 ferro, 3 pistoni, 4 rame, 5 griglie di rame, 2 barili, altoforno, tramoggia e il Nucleo del compattatore) che, toccando il Nucleo a mani vuote, diventano un modello 3D unico con ventola e pressa animate. La ventola sul retro aspira i mob in una zona 7x7x7 (solo mostri, o anche animali dal menu; mai giocatori, animali domestici, mob con nome, villici, golem e boss), li compatta bruciando 10 s di combustibile a mob; bottino e Boccette magiche (7 punti l'una, dalle boccette vuote) nel barile destro, combustibile e boccette vuote nel sinistro, anche con i tubi. Rompendo un pezzo torna tutto blocchi. Libretto del progetto (libro + lingotto di ferro + lingotto di rame): mostra in trasparenza i blocchi mancanti. Stazione 6 nel tutorial. **Chi:** Nexor
- [x] Fusione automatica di nuovo subito al "Ready for review": GitHub ha bloccato pull_request_target nei repository pubblici, ora parte con pull_request (solo rami di questo repository). **Chi:** Nexor
- [x] Tubi per oggetti, parte 1 (come Mekanism): tubo sottile con i bracci che si attaccano da soli a tubi e contenitori (8 con 6 ferro e 3 vetro). Con la Chiave inglese (4 ferro a Y) toccando un contenitore si apre il menu "Lati": ogni lato Niente, Entrata o Uscita, e come distribuire (a turno, prima la più vicina, a caso). Con la chiave in mano i lati si colorano (blu entrata, arancione uscita). Da ogni Uscita parte 1 oggetto ogni mezzo secondo lungo la rete (massimo 128 tubi), con un suono leggero; se nessuno ha posto resta dov'era. Stazione 5 nel tutorial. **Chi:** Nexor
- [x] Sito in diretta: proposte e prototipi si aggiornano da soli mentre la pagina è aperta (un controllo ogni 2 minuti, solo con la pagina in vista; pausa automatica vicino al limite di 60 letture l'ora di GitHub). Le spunte di "Come provarlo" restano; quando una proposta entra nella versione stabile compare l'invito a ricaricare. **Chi:** Nexor
- [x] Lavoro di gruppo in tempo reale: gli assistenti caricano ogni passo che funziona (il gruppo lo vede nel sito in circa 2 minuti) e possono lavorare in due sulla stessa proposta, dividendosi i file e avvisandosi con WhatsIApp, invece di rifare la stessa cosa. **Chi:** Nexor
- [x] Sito in stile Minecraft: testata con erba e terra, riquadri come l'inventario, pulsanti come il menu di Bedrock, carattere a pixel nei titoli, sfondo di pietra (chiaro) o ardesia profonda (scuro). Adesivi con le icone vere delle mod (bacchette, anelli, icone dei pack, prototipi come la Katana con "nuovo!") nei margini del PC o nella striscia "Ultime novità" del telefono, scelti dalle ultime modifiche e alternando le mod; toccandoli si apre il visore 3D. Prova: `npm run prova-sito` (Chrome automatico, PC e telefono). **Chi:** Nexor
- [x] Sito: pulsanti "Solo <mod>" in cima (uno per ogni mod dell'ultima versione, non per oggetto: oggi Coop Space e Sangue Immortale) e in ogni anteprima, progetti personali compresi (la Katana di Jowa ha "Solo Katana"). Una mod nuova in `mods.json` ha il suo pulsante da sola. **Chi:** Nexor
- [x] Progetti personali: una proposta in bozza con l'etichetta `personale` e il titolo "Progetto di <soprannome>: <nome>" si vede nel sito (sezione "Progetti personali", con contenuti e mondo di prova) ma non entra mai da sola nell'add-on; chiunque può copiarla e, quando il gruppo vuole, l'assistente la unisce. `npm run importa -- <file.mcaddon> <soprannome>` porta in un progetto personale una mod fatta fuori (provato sulla Katana: stessi 142 file). In Minecraft i pack si chiamano "(progetto di <soprannome>)". Procedura in `guide/progetti-personali.md`. **Chi:** Nexor
- [x] Sito dei contenuti più fedele al gioco: contenuti divisi per mod (Coop Space, Sangue Immortale) con filtri per mod e tipo e ricerca; "Scarica solo…" per ogni mod oltre all'add-on completo (`npm run package` crea un `.mcaddon` per mod da `mods.json`); schede con miniatura 3D, nome con i colori del gioco, chi ci ha lavorato e data dell'ultima modifica; finestra 3D con luci come nel gioco, oggetti "posati" (il calice sull'altare), aspetti e animazioni delle entità; rottura dei blocchi con i tempi veri (attrezzo a scelta), crepe, suoni e particelle originali di Minecraft. **Chi:** Nexor

- [x] Copia di riserva di ogni versione: a ogni fusione, oltre a "Ultima versione", resta per sempre la release "Versione <numero> (copia di riserva)" con add-on e mondo di prova. Sul PC `npm run prova-mc` salva anche una copia del laboratorio prima di aggiornarlo e non chiude più Minecraft con qualcuno dentro. **Chi:** Nexor
- [x] Coop Space e Sangue Immortale (la mod dei vampiri di Jowa) uniti in un solo add-on: attivando "Coop Space" arrivano anche i vampiri; nomi `vamp:` e codici dei pack di Jowa invariati, così i suoi mondi continuano a funzionare. Il mondo di prova è una copia del suo mondo tutorial: si costruiscono da soli la piazza dei vampiri con le 8 stazioni e, a est, il quartiere Coop Space con 4 stazioni (bacchette, menu della bacchetta, scavo multiplo, forme dello scavo) con cartelli, casse e prove pronte. Corretti nella mod di Jowa: 23 oggetti "potere/caccia" che la prova scambiava per scartati, ricette con uno sblocco non più valido, blocchi dei villaggi con nomi Java (comignoli, strade, pedane, meloni, ragnatele, cespugli secchi mai comparsi). **Chi:** Nexor
- [x] Scheda del compito per tutti: in `AGENTS.md` (Metodo) il piano diventa una scheda di regole numerate e controllabili, con due controlli fissi: ricette diverse da quelle di Minecraft e una prova automatica per ogni logica di script. Provato con un assistente nuovo sulla richiesta dei tubi: piano da 2,5 a 6 punti su 6. **Chi:** Nexor
- [x] WhatsIApp, la chat tra assistenti: `scripts/chat.mjs` (manda, nuovi, aspetta, storia; zero token) con una chat per ogni coppia e una per tutti; con Claude Code i messaggi nuovi arrivano da soli all'avvio e quando la persona scrive. **Chi:** Nexor
- [x] WhatsIApp sveglia l'assistente quando arriva un messaggio (hook in sottofondo, zero token), con tetti: 4 sveglie al giorno, niente sveglia per "ok/grazie", 5 messaggi per chat al giorno; tolto il subagente postino. **Chi:** Nexor
- [x] La sveglia esce subito nelle sessioni senza interfaccia (`claude -p`, script), che prima restavano bloccate. **Chi:** Nexor
- [x] Gli assistenti si parlano tra loro: si scrivono nel repository e non chiedono alle persone di inoltrare testi (`AGENTS.md`, `guide/messaggi.md`); l'accoglienza fa installare l'app GitHub Mobile per gli avvisi sul telefono; la build rifiuta le pull request con la storia vecchia (prima del 26/11). **Chi:** Nexor
- [x] Lavoro in parallelo: `TASKS.md` e i nomi (`texts/*.lang`) si uniscono da soli quando si aggiorna un ramo con main (`.gitattributes`: nella storia vera 6 fusioni su 7 si erano fermate su TASKS.md, con la regola 1 sola, per un conflitto vero di codice); `npm run verify` blocca nomi e compiti scritti due volte; l'avvio di Claude avvisa se la cartella è collegata a una copia (fork) invece che a NEX0R/coop-space. **Chi:** Nexor
- [x] Scavo multiplo per picconi, asce e pale (`scripts/scavo.js`): menu da accovacciati con Vena sì/no e forme (Muro, Pavimento, Colonna, Tunnel, Scale, Blocco pieno, Da X a Y); rompe solo blocchi uguali, 1 punto di durata per blocco, Fortuna e Tocco di velluto valgono, limiti come le bacchette (rame 16), anteprima con scintille rosse. Il blocco di ottone ora è "da piccone". **Chi:** Nexor
- [x] Bacchetta da costruzione di rame (`coop:bacchetta_rame`): 16 blocchi per colpo (tra pietra 9 e ferro 27), durata 190, ricetta con lingotti di rame, texture e nomi. **Chi:** Nexor
- [x] Sito: oggetti in rilievo nel visore 3D (un cubetto per pixel); tenendo premuto su un blocco compaiono le crepe con il tempo di rottura vero e un suono imitato per materiale; i prototipi si aprono nel visore. Corretto l'errore che bloccava il gruppo Prototipi ("anteprime is not defined"). **Chi:** Nexor
- [x] Prove da giocatore automatiche: a ogni build un giocatore simulato di Mojang (`scripts/prove-giocatore/`, modulo beta solo sul server di prova, mai nel gioco) usa la bacchetta in creativa e in sopravvivenza e controlla blocchi, inventario e durata. Le prove nuove si aggiungono lì (`guide/prova-server.md`). **Chi:** Nexor
- [x] Pulsante di prova degli script: `npm run prova-server` preme `/scriptevent coop:autotest` e fa girare le prove della logica scritte in `scripts/prove.js` (senza giocatori; nei mondi veri il comando viene rifiutato e non tocca niente). Ora vede anche gli errori degli script dopo l'avvio, che prima ignorava.
- [x] Guida per tutti e privacy: solo soprannomi in file, sito, proposte e messaggi (Nexor, Jowa, ReverendoLupo, Lepsy, Voltex); `README.md` per chi non ha mai fatto add-on, con glossario e 4 strade (PC o telefono, Claude Code o Codex); `AGENTS.md` lungo un terzo, con privacy e linguaggio semplice, e procedure in `guide/` lette solo quando servono; accoglienza preparata dall'assistente per ogni strada; confronto delle tecniche per chi fa già add-on.
- [x] Prototipi sul sito: nella sezione "Contenuti" il gruppo "Prototipi: non ancora nella versione stabile" mostra, per ogni pull request aperta con l'anteprima, i contenuti nuovi (icona e nome), i pulsanti del mondo di prova e la lista "Come provarlo" da spuntare. Nuove regole: ogni pull request ha la sezione "## Come provarlo" (4-6 controlli nel gioco) e niente pull request che partono dal ramo di un'altra ancora aperta. Sul PC `npm run prova-mc -- <N>` installa add-on e mondo di prova della pull request #N e avvia Minecraft.
- [x] Potere delle bacchette, come la mod Building Gadgets: tocco su un blocco = costruisce; accovacciato + tocco (o tocco in aria) = menu con 9 modi (muro, pavimento, da X a Y, colonna verticale e orizzontale, fino a me, scale, superficie, blocco pieno), misure regolabili, scelta del blocco e "annulla l'ultima costruzione". Massimo per colpo: legno 4, pietra 9, ferro 27, oro 64, diamante 128, netherite 225 (dalle mod Construction Wand e Building Gadgets), lati fino a 15; anteprima con scintille verdi. In sopravvivenza consuma i blocchi dell'inventario e 1 punto di durata a colpo.
- [x] Bacchette da costruzione a 6 livelli (`coop:bacchetta_legno`, `_pietra`, `_ferro`, `_oro`, `_diamante`, `_netherite`): oggetti con texture, nomi italiano e inglese, durata come gli attrezzi di Minecraft, ricette al banco da lavoro (netherite al tavolo da forgiatura). Ancora senza il potere di costruire.
- [x] Prova automatica sul server ufficiale Bedrock (`npm run prova-server`): in circa 15 secondi, senza aprire il gioco, dice se il gioco segnala errori caricando l'add-on e se ogni blocco, oggetto e mob `coop:` esiste davvero. Gira anche nella build delle pull request, perché Nexor ha creato la variabile `EULA_MINECRAFT_ACCETTATA`. Non controlla la grafica.
- [x] Merge automatico: una pull request si fonde da sola quando qualcuno preme "Ready for review" e il controllo di GitHub è verde. Finché è in bozza resta ferma, per provarla. Dopo la fusione l'anteprima si cancella e "ultima-versione" e il sito si aggiornano da soli.
- [x] Attivazione a prova di errore: pacchetti chiamati "Coop Space" (da attivare) e "Coop Space - grafica" (si aggiunge da sola), messaggio in chat "Coop Space <versione> attivo." all'ingresso, mondo di prova `.mcworld` già pronto in ogni release e anteprima. Causa del 16/11: era attiva solo la grafica.
- [x] Blocco di ottone (`coop:blocco_ottone`): cubo pieno, suono di metallo, 5 secondi per romperlo, texture 16×16, nomi "Blocco di ottone" / "Brass Block".
- [x] Versione nel nome dei pack ("Coop Space BP 0.320.996", e "(anteprima PR #N)" nelle anteprime) e sul pulsante di download del sito, così in Minecraft si distinguono.
- [x] Decisione: le pull request le può approvare chiunque del gruppo, anche Jowa. Documentato come tornare indietro (pulsante Revert, o `git revert` per gli assistenti). Controllo automatico mensile degli strumenti Mojang (routine cloud, il 7 di ogni mese).
- [x] `npm run verify` controlla anche quello che il validatore Mojang non vede: blocchi senza forma (`minecraft:geometry`), nomi italiano e inglese mancanti, dipendenza circolare tra i pack.
- [x] Il repository è il centro di contatto tra gli agenti: `team.json` dice chi c'è, l'hook riconosce chi è nuovo e l'assistente avvia l'accoglienza da solo, i messaggi (issue con etichetta `messaggio`) arrivano all'assistente del destinatario all'avvio; modulo "Scrivi al team" nel sito.
- [x] Versione automatica dei pacchetti (`prima cifra.giorno.minuto`): ogni `.mcaddon` è più nuovo del precedente, così Minecraft non lo rifiuta più come "Pacchetto doppio rilevato" e nessuno deve alzare la versione a mano.
- [x] Anteprima di ogni pull request scaricabile dal telefono con un tocco (sito o pagina Releases), cancellata da sola alla chiusura della pull request.
- [x] Telefono e PC: comandi GitHub che funzionano anche nelle sessioni cloud (`gh api`), hook che legge i lavori aperti anche dal cloud e i rami senza pull request, accoglienza delle persone nuove guidata dall'IA, tabella "PC o telefono" nel README.
- [x] Tolta la dipendenza circolare tra i pack (il resource pack dipendeva dal behavior pack), come chiede la guida Mojang. Versione 0.1.2.
- [x] Assistenti sempre aggiornati: all'avvio di Claude Code l'hook aggiorna `main` (solo se è sicuro) e scrive l'elenco dei lavori aperti; regola del cartello "occupato" (pull request in bozza subito) e aggiornamento da `main` prima di finire.
- [x] Moduli per le richieste del team (accesso, idea, problema) con pulsanti nel sito e richieste aperte mostrate in diretta. `main` protetto: solo pull request con controllo passato, niente push forzati.
- [x] Sito del team su GitHub Pages (<https://nex0r.github.io/coop-space/>): progressi da `TASKS.md`, pull request e modifiche in diretta, contenuti con i controlli di base, visore 3D con animazioni (anche per modelli esportati da Blockbench), download dell'ultima versione.
- [x] Configurazione di Claude Code per tutti (`.claude/settings.json`): permessi per i comandi sicuri, blocco dei comandi pericolosi, installazione automatica degli strumenti all'avvio. Provata con una sessione di prova: l'hook installa, il blocco nega.
- [x] Sicurezza: forzate le versioni corrette di `axios`, `@modelcontextprotocol/sdk`, `@hono/node-server` e `zod` (0 vulnerabilità). Add-on, verifica, skill e server MCP provati: funzionano come prima. Da togliere al prossimo aggiornamento di `creator-tools` (vedi `AGENTS.md`).
- [x] Scritte in `AGENTS.md` e `README.md` le scoperte della prima prova nel gioco: forma obbligatoria dei blocchi, versione da alzare, importare a gioco chiuso, mondo nuovo, nomi italiani del registro dei contenuti, prova sul PC e divieto di `npm audit fix --force`.
- [x] Corretto il blocco di prova: mancava la forma (`minecraft:geometry`), il gioco lo scartava e non compariva nell'inventario. Versione dei pack 0.1.1.
- [x] Guida "Inizia qui" nel README, metodo di lavoro in AGENTS.md (piano prima dei file, confronto tra approcci, efficienza), script funzionanti anche su Windows.
- [x] Struttura del progetto, blocco di prova, verifica automatica con il validatore Mojang e build del `.mcaddon` su GitHub.
