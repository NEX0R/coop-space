# Aggiornare gli strumenti

Guida per gli assistenti. Leggila quando aggiorni gli strumenti di Mojang, quando Minecraft cambia versione o quando arrivano avvisi di sicurezza di npm.

## Strumenti Mojang (`@minecraft/creator-tools`)

Le skill ufficiali arrivano con il pacchetto `@minecraft/creator-tools`. Per aggiornarle basta alzare la sua versione in `package.json` e in `.mcp.json` (controlla con `npm view @minecraft/creator-tools version`), poi `npm install` e `npm run verify`. Funziona anche da una sessione cloud, perché usa solo npm.

**Controllo automatico mensile**: il 7 di ogni mese alle 9 (ora italiana) una routine cloud dell'account di Nexor confronta la versione di `creator-tools`. Se ce n'è una nuova, prepara l'aggiornamento con la procedura qui sotto e apre una pull request "Aggiorna gli strumenti Mojang a <versione>"; se le prove falliscono, apre invece un messaggio per tutti. Quella pull request va provata e approvata come le altre. Gestione: <https://claude.ai/code/routines/trig_013BpMMcqkMkNY3MDbDx1Luf>.

**Versioni forzate (`overrides` in `package.json`).** `creator-tools` fissa librerie con falle note. Dal 07/12/2026, con `creator-tools` 0.23.0, il progetto impone `axios` 1.22.0, `@modelcontextprotocol/sdk` 1.32.2, `@hono/node-server` 2.1.11, `zod` 4.6.7 e `ws` 8.23.1 (`cross-spawn` non serve più: la 0.23.0 porta già la 7.1.2). Provate con: `npm install`, `npm audit` (0 vulnerabilità), `npm run verify`, `npm run package`, `mct skills`.
Quando aggiorni `creator-tools`: **togli tutta la sezione `overrides`**, poi `npm install` e `npm audit`. Rimetti solo le voci ancora necessarie, con l'ultima versione corretta, e rifai le stesse prove. Lasciate lì, le versioni forzate potrebbero imporre librerie più vecchie di quelle che la versione nuova si porta dietro.

**Avvisi di sicurezza npm** (Dependabot, `npm audit`): arrivano dalle dipendenze di `creator-tools`, non dall'add-on (nel `.mcaddon` finisce solo `addon/`). **Mai `npm audit fix --force`**: riporta `creator-tools` alla 0.15.6, senza skill, e rompe la verifica.

**TypeScript** (`typescript` in `package.json`) serve solo al controllo degli script di `npm run verify`. Resta alla 6: la 7 non si può usare da uno script (provata la 7.1.2 il 20/12/2026).

## Versione di Minecraft

Oggi `min_engine_version` è `1.26.60` e gli script usano `@minecraft/server` 2.11.0 (stabile). Se Minecraft si aggiorna, controlla le nuove versioni con `npm view @minecraft/server dist-tags` e `npm view @minecraft/vanilla-data dist-tags`, poi aggiorna insieme i due `manifest.json`, `package.json` (anche `@minecraft/vanilla-data`, l'elenco degli oggetti per il controllo delle ricette) e le regole tecniche di `AGENTS.md`. Uno script con una versione di modulo che il gioco non conosce viene disattivato **senza errori visibili**: dopo l'aggiornamento controlla che in chat compaia ancora "Coop Space <versione> attivo.".

Le **prove da giocatore** (`scripts/prove-giocatore/`) usano `@minecraft/server-gametest` beta, legato alla versione esatta del server di prova (oggi `1.0.0-beta.1.26.66-stable` per il server 1.26.66). Quando `npm run prova-server` scarica un server nuovo, aggiorna anche questo modulo in `package.json` (`npm view @minecraft/server-gametest versions`, scegli quello che finisce con la versione del server) e rilancia la prova.
