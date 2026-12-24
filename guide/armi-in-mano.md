# Armi e attrezzi in mano

Guida per gli assistenti. Leggila prima di creare o cambiare un'arma, un attrezzo o il suo modello in mano.

## Perché esiste

Il 13/12 e il 23/12 un aggiornamento ha rovinato armi che nel gioco si vedevano bene: girate di lato, dentro il busto, davanti agli occhi. La causa è sempre la stessa: un **modello 3D in mano** (attachable) ha posizioni scritte da noi, e quelle posizioni **non si possono verificare senza guardare il gioco**. I calcoli e le immagini del solo modello hanno sbagliato ogni volta.

## Le due prese

**1. Presa di Minecraft (`gioco`): quella normale.** L'arma è il suo disegno, e la mette in mano il gioco come fa con le sue spade, in prima e in terza persona. Non c'è nessun numero nostro, quindi nessun aggiornamento la può spostare.

- Nell'oggetto: `"minecraft:hand_equipped": { "value": true }`.
- Nessun file in `attachables/` con lo stesso identificativo.
- Disegno 16×16 **in diagonale**: impugnatura (o il pezzo di braccio) nell'angolo in basso a sinistra, punta nell'angolo in alto a destra. Minecraft lo ruota partendo dalla diagonale: un disegno dritto in mano sta storto di 45 gradi.

**2. Modello 3D (`modello`): solo su richiesta della persona**, e in questo ordine:

1. si lavora su una copia dell'arma con un altro nome, o su un ramo a parte: quella che funziona resta com'è;
2. la persona la guarda nel gioco in prima persona, con F5 davanti e dietro, ferma e mentre colpisce;
3. solo se dice che va bene: `npm run armi -- --conferma <id> <soprannome>`. Il registro ne salva l'**impronta** (modello, animazioni, posizioni; non i colori).

## Il controllo automatico

`npm run verify` (e quindi la build) si ferma se:

- un'arma con la presa di Minecraft riceve un modello 3D mai confermato;
- cambia anche un solo numero della presa di un'arma con modello confermato;
- sparisce il modello di un'arma confermata;
- un'arma non ha `hand_equipped`, o il suo disegno non è in diagonale (minimo 0,60; quelle che si vedono bene stanno tra 0,80 e 0,99).

Un modello 3D nuovo e non ancora confermato dà solo una **nota**: non blocca chi ci sta lavorando, ma va detto alla persona che è da guardare.

- Elenco delle armi con la loro presa: `npm run armi`.
- Registro: `scripts/armi-in-mano.json`. **Non si modifica a mano** e non si conferma un'arma al posto della persona: la conferma vuol dire "l'ho vista nel gioco".
- Il controllo riguarda gli oggetti con `minecraft:hand_equipped` o `minecraft:damage`. Non vede i colori, i suoni e se un'arma è bella: quello lo giudica la persona.
