# Terra Bruciata, fase 1: il prologo (bunker → primo insediamento → estrattore)

Scheda del compito (AGENTS.md, Metodo 1). Storia e decisioni: `documento-di-gioco.md`. Ramo `terra-bruciata-prologo`, pull request in bozza "In corso: Terra Bruciata, il prologo".

**Idea di Lepsy, con Nexor. Piano approvato da Nexor il 09/12/2026.** Nexor prova dal PC; Lepsy prova dal **telefono** (in videochiamata con Nexor). Prima di scrivere contenuti leggi la skill Mojang adatta: `npx mct skills create-block`, `create-item`, `create-mob`, `design-model`.

Lo stato dei passi si scrive qui sotto, nei passi stessi ("**Fatto gg/mm**: …"), come per Eclissi Viola.

## Regole

**Pacchetti e crediti**
1. Mod "Terra Bruciata": `addon/behavior_packs/terra_bruciata_bp` e `addon/resource_packs/terra_bruciata_rp`, UUID nuovi (generati una volta, poi mai cambiati), il BP dipende dal suo RP e da nient'altro, `@minecraft/server` 2.11.0 (+ `@minecraft/server-ui` per i menu, stessa versione di `package.json`), `min_engine_version` 1.26.60, nomi `coop:` (se un nome esiste già in un'altra mod e `verify` lo blocca, aggiungere `_tb`).
2. `mods.json`: `"separata": true`, `"autori": ["Lepsy", "Nexor"]`, `"idea": "Lepsy"`, file `terra-bruciata.mcaddon`, mondo `terra-bruciata-mondo-prova.mcworld` (generazione normale, seme fisso), prove da giocatore in `scripts/prove-giocatore-terra`. Il sito mostra "Idea di Lepsy" (piccola aggiunta in `scripts/sito-contenuti.mjs` se non c'è). Nel bunker un cartello: "Terra Bruciata: un'idea di Lepsy, realizzata con Nexor".
3. **Prerequisito**: l'infrastruttura delle mod separate (`package.mjs`, `build.yml`, `prova-mc`, `prova-server --mod`) oggi è solo nella PR #70 (Eclissi Viola). Una funzione, una pull request: questo ramo **non** parte da quello della #70. Vedi passo 0.

**Il mondo**
4. **Mondo nuovo** (come Eclissi Viola: tempo assoluto sotto 1200 tick al primo caricamento, proprietà del mondo). Solo in un mondo nuovo si costruisce il bunker vicino al punto di partenza, e ogni giocatore che entra per la prima volta compare dentro il bunker, con il punto di rinascita lì. Nei mondi vecchi niente, tranne con i comandi della regola 30.
5. **Patina** (cambiata il 09/12 dopo la prova di Nexor: con `/fog` la nebbia non si vedeva e all'orizzonte restava l'azzurro): nebbia marrone (file in `fogs/`) messa nei file dei biomi del RP, **tutti i biomi del mondo normale**, insieme al cielo giallastro e all'acqua torbida; colori dell'erba e delle foglie spenti (`textures/colormap/grass.png` e `foliage.png`). Niente comandi. Solo funzioni stabili.
6. **Anelli di distanza** dal bunker (regola pura in uno script di dati, provata): 0-300, 300-800, 800-2000, oltre. Nella fase 1 si riempiono solo 0-300 (auto abbandonate con bottino, 1 ogni circa 60 blocchi) e il primo insediamento. I posti si costruiscono dal codice (pezzi descritti nel codice, come `discarica_dati.js` di Eclissi Viola), un chunk alla volta con `system.runJob`, quando un giocatore è a meno di 96 blocchi; si segnano come fatti in una proprietà del mondo, così non si rifanno.
7. **Strada rotta** (ghiaia, terra battuta, buche) dal piazzale del bunker al primo insediamento, all'altezza del terreno, costruita a pezzi quando un giocatore è vicino.

**Il portone del bunker**
8. `coop:portone` (Bunker Gate): 5 di larghezza, 6 di altezza, fatto da 30 blocchi con lo stato della posizione (colonna 0-4, riga 0-5) e degli stati aperto/chiuso, ognuno con `minecraft:geometry` e la sua parte della texture. Si piazza con l'oggetto "Portone del bunker" (se manca spazio, non si piazza e lo dice); rompendo una parte si toglie tutto e torna l'oggetto.
9. **Porticina** (colonna 2, righe 0-1): toccandola si apre o si chiude solo lei (suono della porta di ferro); aperta non ha collisione. Si apre da tutti e due i lati.
10. **Il resto del portone**: toccandolo si alza tutto come una serranda, **una fila alla volta dal basso** (circa 1,5 secondi in tutto), suono del pistone; aperto lascia libero il passaggio 5×6. Toccandolo di nuovo si richiude, una fila alla volta dall'alto. Se qualcosa è sotto, il portone si ferma lì sopra (non schiaccia).

**Il bunker**
11. Un piano solo, coperto di terra; il portone dà su un piazzale. Stanze: Accesso, Garage (subito dietro il portone, ci entra il pick-up), Animali, Serra, Officina con la porta verso l'Estrattore petrolifero, Armeria, Fabbrica di armi, Fabbrica di armature, Infermeria. **Almeno 6 spazi liberi** chiusi da un muro con il cartello "Spazio libero" (servono alla fase 2). Costruito dal codice, nomi dei blocchi Bedrock.
12. **Pannello** `coop:pannello` (Bunker Panel) in ogni stanza: toccandolo si apre un menu (server-ui) con a cosa serve la stanza, il suo grado, cosa serve per salire, e il pulsante **Migliora** (toglie i materiali dall'inventario e alza il grado). I gradi sono proprietà del mondo, condivisi.
13. **Prima volta in una stanza** (per giocatore): una riga breve sullo schermo che spiega la stanza.
14. **Gradi della fase 1**: ogni stanza esiste al grado 1 e al grado 2 (costi e effetti in uno script di dati, provati). I materiali per il grado 2 vengono dal primo insediamento e dalle auto abbandonate.

**Stanze e oggetti**
15. **Armeria**: ogni giocatore prende **una volta** il suo kit dalla rastrelliera (Tubo di ferro, Pistola arrugginita con 12 colpi, Armatura di fortuna completa). Funziona per qualsiasi numero di giocatori.
16. **Armi**: Tubo di ferro (grado 1, 5 di danno) → Tubo chiodato (grado 2, 7). Pistola arrugginita (grado 1, 6 di danno, si inceppa 1 volta su 8) → Pistola revisionata (grado 2, 8, non si inceppa). Munizioni: Proiettili. Tutto con `minecraft:display_name` e durabilità.
17. **Armature**: Armatura di fortuna (grado 1, protezione circa come il cuoio) → Armatura rinforzata (grado 2, circa come la cotta di maglia), 4 pezzi ciascuna.
18. **Fabbrica di armi / di armature**: menu con **Crea** (con i materiali), **Ripara** (rottami → durabilità piena) e **Potenzia** (grado 1 → 2, solo se la fabbrica è almeno al grado 2), mettendo l'oggetto in mano.
19. **Officina**: menu che trasforma i Rottami in Pezzi di ricambio e ripara gli attrezzi. Da qui si va all'**Estrattore petrolifero**: blocco rotto (fumo, nessun prodotto) finché non si usano 6 Pezzi di ricambio; riparato produce 1 Tanica di benzina ogni 3 giorni di Minecraft (grado 1) e ogni giorno (grado 2), in una sua cassa.
20. **Serra** (vasi con crescita lenta, grado 2 più veloce) e **Animali** (2 galline e 1 mucca nel recinto, grado 2 una mucca e una gallina in più): raccolta a mano.
21. **Garage**: Serbatoio del bunker `coop:serbatoio` (accetta Taniche di benzina, conta i litri) e posto del pick-up. Toccando il pick-up parcheggiato nel garage si fa il pieno dal serbatoio e lo si ripara con i Pezzi di ricambio.
22. **Infermeria**: `coop:golem_infermiere` (Copper Golem Nurse), entità nostra con l'aspetto del golem di rame di Minecraft e una croce rossa (non quella di Minecraft, che ossida e diventa statua). Resta nella stanza e cura chi è dentro: grado ★ = 1 cuore ogni 10 secondi. Nome sopra la testa "Infermiere ★". (Nella fase 2 i sopravvissuti infermieri lo sostituiscono se sono più bravi.)
23. **Crediti Aurora** (Aurora Credits), **Rottami** (Scrap), **Pezzi di ricambio** (Spare Parts), **Tanica di benzina** (Fuel Can), **Bende** (Bandages, curano 2 cuori), cibo in scatola: nel bottino. Ricette solo nelle stanze (menu), nessuna nel banco da lavoro.

**Minimappa**
24. Riquadro nell'HUD (modifica di `ui/hud_screen.json` nel RP): sul **PC in basso a sinistra**; sul **telefono** in basso a sinistra c'è il joystick, quindi sta **sopra il joystick** (da provare con Lepsy). 15×15 caselle, ogni casella 6 blocchi (raggio 45): terreno, strada, acqua, costruzioni; al centro la freccia del giocatore (8 direzioni); compagno, bunker, pick-up e **obiettivo**; se l'obiettivo è fuori, sta sul bordo con la distanza. Sotto: "Obiettivo: …". Disegnata con caratteri di un font nostro (quadratini colorati) mandati dallo script nel testo del titolo con un prefisso che l'HUD riconosce. Il terreno si legge una volta per casella e si tiene in memoria; aggiornamento ogni secondo. Se un titolo normale serve, la minimappa non lo copre.

**Pick-up**
25. `coop:pickup` (Battered Pickup): modello nostro, 4 posti (guida + passeggero + 2 nel cassone), `minecraft:input_ground_controlled`, sale i gradini di 1 blocco, velocità circa come un cavallo lento. **Cassone**: inventario da 18 posti (accovacciati e toccalo). **Benzina** (proprietà, max 100): si consuma solo se si muove con qualcuno alla guida; a 0 si ferma. **Salute** 60: perde vita negli urti forti e investendo; a 0 resta un rottame da riparare in garage (non sparisce). **Investire**: zombie davanti al pick-up in corsa prendono danno. All'inizio ha benzina appena per arrivare al primo insediamento.

**Zombie**
26. `coop:zombie_lento` (Walker, 20 di vita, lento) e `coop:zombie_corridore` (Runner, 16 di vita, veloce, solo di notte e oltre 150 blocchi): texture marroni nostre, **non bruciano al sole**. Comparsa dal codice vicino ai giocatori (fuori dalla vista, a 24-40 blocchi), mai dentro il bunker né sul piazzale: tetto per giocatore e totale, di giorno pochi, di notte tanti, crescono con la distanza (regola pura in uno script di dati, provata).

**Missioni**
27. **Missione 1: "Ruba la benzina"**. Il primo insediamento è a 350-450 blocchi dal bunker, in una direzione scelta a caso al primo avvio e salvata. Recinzione, 4-5 baracche, torre dell'acqua, **deposito con 3 Taniche di benzina per giocatore**, casse con bottino (Rottami, cibo, Bende, Proiettili, Crediti Aurora), 8-12 zombie già al loro posto. Finita quando nel Serbatoio del bunker ci sono almeno 3 taniche. Le casse si riempiono di nuovo dopo 3 giorni di Minecraft.
28. **Missione 2: "Ripara l'estrattore"**. Finita quando l'estrattore è riparato. Poi l'obiettivo diventa "Esplora" (resta per la fase 2).
29. Gli obiettivi sono condivisi; il nuovo compare a tutti con un titolo e sulla minimappa.

**Comandi di prova**
30. `/scriptevent coop:tb_bunker` (costruisce il bunker vicino a chi lo scrive, anche in un mondo vecchio), `/scriptevent coop:tb_insediamento` (porta all'insediamento), `/scriptevent coop:tb_missione <n>` (salta alla missione). Richiedono i trucchi: inerti per chi gioca normalmente.

**Nomi (it / en)**: Terra Bruciata / Scorched Land; Portone del bunker / Bunker Gate; Pannello del bunker / Bunker Panel; Serbatoio del bunker / Bunker Tank; Estrattore petrolifero / Oil Extractor; Pick-up malandato / Battered Pickup; Infermiere golem di rame / Copper Golem Nurse; Zombie lento / Walker; Zombie corridore / Runner; Tubo di ferro / Iron Pipe; Tubo chiodato / Spiked Pipe; Pistola arrugginita / Rusty Pistol; Pistola revisionata / Overhauled Pistol; Proiettili / Bullets; Armatura di fortuna / Scrap Armor; Armatura rinforzata / Reinforced Armor; Crediti Aurora / Aurora Credits; Rottami / Scrap; Pezzi di ricambio / Spare Parts; Tanica di benzina / Fuel Can; Bende / Bandages; Aurora Biotech (uguale).

**Ricette**: nessuna nel banco da lavoro (tutto nelle stanze). Se in futuro se ne aggiunge una, non deve avere lo schema di un oggetto di Minecraft.

**Prove automatiche**
- Regole pure (`prova(...)`): anelli di distanza; tetto e numero di zombie per giorno/notte/distanza; costi e effetti dei gradi; consumo di benzina; caselle della minimappa (posizione dell'obiettivo sul bordo, freccia per l'angolo); kit una volta per giocatore; ordine delle file del portone.
- Prova da giocatore (`scripts/prove-giocatore-terra`, `npm run prova-server -- --mod terra_bruciata`): mondo nuovo → bunker costruito e giocatore dentro; porticina apre solo 2 blocchi, il resto apre 30; kit preso una sola volta; pannello alza il grado e toglie i materiali; golem cura; pick-up consuma benzina e si ferma a 0; zombie non compaiono nel bunker; 3 taniche nel serbatoio = missione 2.

## Passi (commit e push a ogni passo con `npm run verify` a 0 errori e 0 avvisi)

0. **Prerequisito mod separate** (regola 3). Se la #70 è fusa: `git merge origin/main` e avanti. Se no, chiedi a Nexor (AskUserQuestion): (a, consigliato) provare e approvare prima la #70, che è completa; (b) estrarre l'infrastruttura delle mod separate in una pull request piccola a parte da `main` (non tocca `addon/`: la approva Claude a build verde), poi avanti qui. **Scelta di Nexor 09/12: (a)**, prima la #70. Sistemata la sua build (verify leggeva il JSON del validatore da un tubo, che su Linux si fermava a 64 KB: ora da un file). Si riprende da qui con `git merge origin/main` appena la #70 è fusa. **Stato 09/12 sera:** build della #70 verde (anche la prova da giocatore "discarica", ora con 400 tick per i Mutati), Minecraft pronto per la prova di Nexor. Nell'attesa si va avanti con i passi 1 e seguenti su questo ramo; la voce in `mods.json` e il mondo di prova si collegano dopo la fusione della #70. Al punto di stop del passo 1 si chiede a Nexor anche com'è andata la prova della #70.
1. **Pacchetti vuoti, mondo nuovo, patina** (regole 1, 2, 4, 5). Controllo: `npm run package` crea `terra-bruciata.mcaddon` e il suo mondo; `coop-space.mcaddon` non contiene Terra Bruciata. **PUNTO DI STOP**: `npm run prova-mc` per Nexor (e il mondo di prova per Lepsy dal sito): i colori vanno bene?
   **Fatto 09/12**, colori e nebbia approvati da Nexor nel laboratorio: pack `terra_bruciata_bp` (dati, script, `@minecraft/server` 2.11.0 + `server-ui` 2.3.0) e `terra_bruciata_rp`, UUID nuovi. Script: `main.js` (mondo nuovo nella proprietà `coop:tb_mondo`, messaggio "Terra Bruciata … attivo."), `dati.js` (regole pure), `prove.js` + `prove_regole.js` (prove `tb_*` su `/scriptevent coop:autotest`, solo senza giocatori; scrivono "COOP-TEST FINE" solo se Coop Space non c'è, se no lo scrive lui). Patina disegnata da `progetti/terra-bruciata/disegna-patina.mjs` (rilanciabile): colormap `grass.png` e `foliage.png` (paglia bruciata, oliva spento, grigio-verde), 81 biomi del mondo normale con cielo `#C9B07A`, acqua `#6B6440` e la nebbia `coop:nebbia_terra` (senza `grass_appearance`: anche le paludi usano le colormap spente), icone dei pack. **Scoperta 09/12**: con `/fog @s push` da script la nebbia non si vedeva (il `fog remove` prima falliva e nello stesso `try` saltava anche il `push`) e all'orizzonte restava l'azzurro della nebbia del bioma: la nebbia nei biomi è più sicura. **Scoperta 09/12**: il file della nebbia deve restare `"format_version": "1.16.100"` (come Eclissi Viola): con 1.26.60 (che toglieva un avviso "likely noise" del controllo) il gioco scarta la nebbia e con lei i biomi che la usano (cielo di nuovo azzurro). Prova della #70: Nexor dice che funziona, ma la bozza non l'ha ancora tolta ("l'anteprima di gruppo è utile per tutte le mod a parte"): non toccarla. Nebbia `fogs/nebbia_terra.json`: marrone `#8A6E48`, da 24 a 110 blocchi (pioggia 12-60). `npm run prova-server`: `tb_mondo_nuovo` OK. **Da collegare dopo la fusione della #70**: voce in `mods.json` (`separata`, `mondo`, `prove_giocatore`), così `terra-bruciata.mcaddon` e il suo mondo; fino ad allora Terra Bruciata è anche nel `.mcaddon` e nel mondo di prova del gruppo (solo anteprima in bozza).
2. **Portone** (regole 8-10), provato su una piattaforma davanti al punto di partenza. Prova da giocatore. **PUNTO DI STOP**: Nexor e Lepsy aprono porticina e portone (sensazione e grafica).
3. **Bunker** (regole 11-13, 22, cartello dei crediti), punto di rinascita, golem infermiere.
4. **Stanze, gradi e oggetti** (regole 12, 14-21, 23), comandi di prova (regola 30).
5. **Minimappa** (regola 24). **PUNTO DI STOP**: prova sul telefono di Lepsy (leggibile? copre il joystick? il gioco resta fluido?) e sul PC.
6. **Pick-up** (regola 25). **PUNTO DI STOP**: com'è guidarlo (velocità, gradini, telecamera).
7. **Zombie e anello 0-300** (regole 6, 26).
8. **Strada, insediamento, missioni** (regole 7, 27-29).
9. Chiusura: prove automatiche, `npm run verify`, `npm run prova-server -- --mod terra_bruciata`, unione con `origin/main`, `TASKS.md` in Fatto, descrizione della pull request con `## Come provarlo` (nomi e grafica compresi, crediti a Lepsy), `npm run prova-mc` per Nexor, link del mondo di prova per Lepsy.

## Dopo questa fase

Fase 2: moto e depositi moto, sopravvissuti, dormitori e stanze nuove, automazione, mercati neri. Fase 3: laboratori con i robot di rame, fiale e siringhe, zone lontane, gradi 3 e oltre.
