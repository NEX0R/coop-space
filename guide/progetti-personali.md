# Progetti personali

Guida per gli assistenti. Leggila quando la persona vuole lavorare a una cosa tutta sua, porta una mod fatta fuori dal repository (un `.mcaddon`), vuole copiare il progetto di un altro o unirne uno all'add-on.

## Cos'è

Un progetto personale è una pull request **in bozza** con l'etichetta `personale` e il titolo `Progetto di <soprannome>: <nome>`. Il proprietario è quello del titolo, anche se la pull request l'ha aperta l'assistente di un altro.

- **Tutti lo vedono**: il sito lo mostra in "Progetti personali" con contenuti, mondo di prova e add-on da scaricare; l'hook di avvio lo elenca a parte.
- **Non entra mai da solo nell'add-on**: il merge automatico salta le pull request con l'etichetta `personale` o con il titolo "Progetto di …", anche se qualcuno toglie la bozza.
- **Non occupa un lavoro**: se qualcuno vuole fare una cosa simile, non deve fermarsi. Gli proponi di copiare il progetto o di chiedere all'autore con WhatsIApp.
- **Non scade**: resta finché il proprietario non lo chiude o non lo unisce.
- Le regole di `AGENTS.md` valgono anche qui: `npm run verify` a 0 errori e 0 avvisi prima di ogni push, solo soprannomi, UUID dei manifest mai cambiati. Una mod che sta per conto suo va in pack propri (`addon/*/<nome>_bp`, `<nome>_rp`), con i suoi nomi (es. `katana:`), ed è in `mods.json`.

## Aprirne uno

1. Ramo nuovo da `main`: `git switch main && git pull && git switch -c personale-<soprannome>-<nome>`.
2. Il lavoro, oppure l'importazione di un `.mcaddon` (sotto). Primo commit e `git push -u origin <ramo>`.
3. Pull request in bozza con l'etichetta:
   `gh api repos/NEX0R/coop-space/pulls -f title="Progetto di <soprannome>: <nome>" -f head=<ramo> -f base=main -f body="<cosa fa, 2-3 righe>" -F draft=true`
   `gh api repos/NEX0R/coop-space/issues/<N>/labels -f "labels[]=personale"`
4. Nella descrizione, come per le proposte, la sezione `## Come provarlo`. Il mondo di prova arriva da solo pochi minuti dopo ogni push, se il progetto cambia `addon/`; in Minecraft i pack si chiamano "… (progetto di <soprannome>)".
5. In `TASKS.md` niente: i progetti personali li mostra il sito.

## Da un .mcaddon fatto fuori

Per chi fa mod per conto suo (con altri strumenti, o prima di entrare nel gruppo). La persona ti dà il file; tu:

1. Ramo nuovo come sopra, poi `npm run importa -- <file.mcaddon> <soprannome>`. Lo script estrae i pack (anche i `.mcpack` dentro il `.mcaddon`), li mette in `addon/behavior_packs/<nome>_bp` e `addon/resource_packs/<nome>_rp`, aggiunge la mod a `mods.json` e stampa cosa sistemare. Opzioni: `--nome <cartella>` se il nome ricavato non va bene; `--aggiorna` per una versione nuova della stessa mod.
2. Sistema quello che lo script segnala e quello che dice `npm run verify`. Di solito: dipendenza della grafica dalla logica da togliere, `@minecraft/server` da allineare a `package.json`, moduli beta, nomi veri negli autori dei manifest, ricette uguali a quelle di Minecraft. Gli **UUID non si toccano**: i mondi dell'autore devono continuare a funzionare. Un avviso Mojang voluto si accetta in `AVVISI_ACCETTATI` di `scripts/verify.mjs`, con il motivo. In `main` l'elenco non c'è: copia il pezzo dalla proposta #54 (`git fetch origin pull/54/head`, poi `git show FETCH_HEAD:scripts/verify.mjs`), che legge gli avvisi dal file `jsonFile` e non da `j.stdout`, vuoto dal 12/12.
3. Commit dell'importazione da solo ("<nome> di <soprannome> nel repository"), poi in `mods.json` `"importata": ["<commit>"]` e le correzioni in commit separati: così si vede cosa è dell'autore e cosa hai cambiato tu.
4. Apri la pull request come sopra e scrivi all'autore con WhatsIApp il link e cosa hai cambiato.

## Copiarne uno ("prendi il progetto #N")

Il progetto resta del suo autore; la persona ne ottiene una copia sua da cambiare.

1. Ramo nuovo da `main` (non dal ramo dell'altro), poi `git merge --squash origin/<ramo dell'altro>` e un commit "Copia del progetto #N di <soprannome>". È l'unica eccezione alla regola "mai partire dal ramo di un'altra pull request": la copia è un progetto separato e non si fonde insieme all'originale.
2. Pull request `Progetto di <persona>: <nome>` con l'etichetta e, nella descrizione, "Copia del progetto #N di <soprannome>".
3. Avvisa l'autore con WhatsIApp. Se le due copie cambiano gli stessi pack, non si possono unire tutte e due all'add-on: prima di unire se ne sceglie una, o si mettono insieme le modifiche.

## Unirlo all'add-on ("unisci il progetto #N")

Lo chiede il proprietario, o il gruppo con il suo ok.

1. Sul ramo del progetto: `git fetch origin && git merge origin/main`, conflitti risolti, `npm run verify` a 0/0 e, se puoi, `npm run prova-server`.
2. Se la mod deve attivarsi insieme a "Coop Space", aggiungi la dipendenza nel behavior pack di Coop Space (come per Sangue Immortale); altrimenti resta una mod a sé stante nel `.mcaddon` completo (come Katana). Chiedilo alla persona.
3. `TASKS.md`: una riga in "Fatto". Titolo normale (senza "Progetto di") e via l'etichetta:
   `gh api -X PATCH repos/NEX0R/coop-space/pulls/<N> -f title="<cosa entra nell'add-on>"`
   `gh api -X DELETE repos/NEX0R/coop-space/issues/<N>/labels/personale`
4. Da qui è una proposta normale: si prova e il proprietario preme Ready for review (`guide/approvare-e-tornare-indietro.md`).
