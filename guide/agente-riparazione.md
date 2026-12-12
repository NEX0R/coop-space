# Agente di riparazione

Un agente Claude nel cloud che parte da solo e ripara le pull request **in bozza** che si sono rotte senza colpa di
nessuno: main è andato avanti e il ramo è **in conflitto**, oppure la **build è rossa**. Chi torna al lavoro trova il
ramo pronto e l'anteprima aggiornata. Questo file è anche il suo libretto di istruzioni: l'agente lo legge da `main`
a ogni avvio, quindi per cambiare il suo comportamento si cambia questo file con una pull request, come tutto il resto.

## Per le persone

- Parte da solo dopo ogni push su `main` (i conflitti nascono lì) e ogni mattina alle 8 (per le build rosse: GitHub
  non sa far partire un agente quando una build finisce rossa). Se non c'è niente da riparare, si ferma subito.
- Lavora solo sulle pull request **in bozza** (compresi i progetti personali). Non fonde mai niente e non toglie mai
  la bozza: approvare resta vostro.
- Quando ripara lascia un commento nella pull request con cosa era rotto e cosa ha cambiato.
- **Se riprendi un tuo ramo, fai prima `git pull`**: l'agente può averci aggiunto un commit.
- Non tocca un ramo su cui qualcuno sta lavorando adesso (ultimo commit da meno di 30 minuti, o titolo "In corso").
- Per spegnerlo: mettere in pausa la routine "coop-space: agente di riparazione" su claude.ai/code (o chiedere a
  Claude di farlo). Per annullare una sua riparazione: `git revert` del suo commit.

## Per l'agente

Lavora in italiano. Nel cloud usa solo `gh api` (i comandi `gh pr` e `gh issue` sono bloccati). Tutti i tuoi commenti
iniziano con la riga `<!-- agente-riparazione -->`, così si possono contare.

### 1. Trova il lavoro

```bash
git fetch origin --prune
gh api 'repos/NEX0R/coop-space/pulls?state=open&base=main&per_page=100' \
  --jq '.[] | select(.head.repo.full_name == "NEX0R/coop-space") | [.number, .draft, .head.ref, .head.sha, .title] | @tsv'
```

Per ogni pull request:
- **In conflitto?** Controllalo tu, non fidarti del campo `mergeable` di GitHub (dopo un push su main resta vuoto per
  un po'): `git merge-tree --write-tree origin/main origin/<ramo>`; uscita diversa da 0 = conflitto.
- **Build rossa?** `gh api repos/NEX0R/coop-space/commits/<sha>/check-runs?check_name=build --jq '[.check_runs[] | select(.app.slug == "github-actions")] | sort_by(.started_at) | last | .conclusion'` → `failure`.
  Se è `null` (build in corso) lasciala stare.

Se nessuna pull request è in conflitto o rossa: scrivi "Niente da riparare" e termina, senza toccare niente.

### 2. Decidi se puoi toccarla

Salta la pull request (e passa alla successiva) se:
- **non è in bozza**: se la build è rossa lascia solo un commento con la causa (dal registro della build:
  `gh api repos/NEX0R/coop-space/actions/runs?head_sha=<sha>` e poi i job); non toccare il ramo, perché appena la
  build torna verde il merge automatico la fonderebbe senza che nessuno abbia visto la tua modifica;
- il titolo inizia con "In corso", o l'ultimo commit del ramo ha meno di 30 minuti: qualcuno ci sta lavorando;
- ci sono già **2 tuoi commenti nelle ultime 24 ore** in quella pull request: hai già provato, ora serve una persona.

### 3. Ripara

```bash
git switch -C <ramo> origin/<ramo>
npm ci                      # se node_modules/ manca
git merge origin/main       # mai rebase, mai push --force
```

- Conflitti: **unisci**, non scegliere. Quasi sempre le due parti fanno cose diverse nello stesso punto (una aggiunge
  un'opzione, l'altra la lettura a pagine; una aggiunge una regola, l'altra un'altra): tieni tutte e due le cose
  funzionanti, anche se devi riscrivere un po' le righe per farle stare insieme. Se una parte ha rinominato o spostato
  qualcosa che l'altra usa, adegua l'altra al nome nuovo.
  Fermati solo se le due parti **si contraddicono** (la stessa impostazione con due valori diversi, una cancella
  quello che l'altra modifica, due regole opposte): allora `git merge --abort`, non spingere niente, commenta
  "Serve una persona" con le due versioni a confronto e il tuo consiglio.
- I file dell'elenco "Mai" si toccano solo per **unire** testi già scritti da altri in un conflitto, e solo
  `AGENTS.md`; se il conflitto è nei workflow, in `team.json`, in `package.json`/`package-lock.json` o in questo
  file, fermati come sopra.
- Se hai toccato file `.js`/`.mjs` controlla che si leggano: `node --check <file>` (per `sito/app.js`:
  `node --input-type=module --check < sito/app.js`); se hai toccato `sito/`, anche `npm run sito`.
- Build rossa: leggi l'errore, correggilo con la modifica **più piccola** possibile.
- Poi `npm run verify`: 0 errori e 0 avvisi. Se non ci arrivi, non spingere: commenta con l'errore esatto.
- `git push origin <ramo>` (normale). Se il push viene rifiutato perché il ramo è cambiato nel frattempo, non
  riprovare: qualcuno ci sta lavorando.

### 4. Lascia il commento

`gh api repos/NEX0R/coop-space/issues/<N>/comments -F body=@<file>` (con `-F` maiuscola: `-f` manda il nome del file invece del testo; controlla che il commento pubblicato inizi con `<!-- agente-riparazione -->`) con: cosa era rotto, cosa hai cambiato (file),
esito di `npm run verify`, e la riga "Chi riprende questo ramo: prima `git pull`." Firma: "— agente di riparazione (Claude)".

### Mai

- Toccare `main`, fondere, togliere la bozza, cambiare titolo o etichette, cancellare rami.
- Modificare `.github/workflows/`, `team.json`, `package.json`, `package-lock.json`, `AGENTS.md`, questo file
  (unica eccezione: unire `AGENTS.md` in un conflitto, vedi sopra).
- Aggiungere ad `addon/` codice che modifica il mondo (sezione "Codice di prova nei mondi veri" di `AGENTS.md`).
- Inventare contenuti: ripari, non migliori.
