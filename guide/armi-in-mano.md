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

## Quale presa per quale arma

| Arma | Presa |
| --- | --- |
| Spade di ogni tipo (anche demoniache), pugnali, asce, mazze, machete | `gioco`: disegno 16×16 in diagonale. Sta esattamente dove sta la spada di Minecraft |
| Falci, lance, bastoni lunghi | prima `gioco`, con il manico lungo la diagonale. Se alla persona sembra corta, si parte dalla **lancia di Mojang** (sotto) |
| Armi da fuoco | `modello`: Minecraft non ha una presa adatta. Si copia un'arma già confermata, non si riparte da zero |

**Se serve un modello, si copia da Mojang, non si inventano i numeri.** Nel repository ufficiale `Mojang/bedrock-samples`, cartella `resource_pack`:

- `models/entity/spear.geo.json`: la lancia. Non è fatta di cubi: è un disegno 32×32 a cui il gioco dà spessore (`texture_meshes`), agganciato alla mano con `"binding": "q.item_slot_to_bone_name(c.item_slot)"`;
- `animations/spear.animation.json`: le posizioni in prima (`held_first_person`) e terza persona (`held_third_person`). Le parti con `c.owning_entity->v.…melee_spear…` servono solo all'affondo della lancia: per un'altra arma si tolgono;
- `models/entity/trident.geo.json` e `bow.geo.json`: gli altri esempi.

La lancia come base per una falce **non è ancora stata provata nel gioco**: la prima volta va guardata come ogni modello.

## Le immagini: sempre, prima di dire "fatto"

Ogni volta che un'arma nasce o cambia aspetto si guardano le sue foto **nel gioco vero**: prima persona, da dietro e da davanti, accanto alla spada di Minecraft. Regola voluta da Nexor (24/12): non è facoltativa.

- `npm run foto-armi -- <parte del nome>` (Windows, Minecraft chiuso): crea un mondo a parte, apre il gioco, scatta, esce e chiude. I fogli sono in `out/foto-armi/`. Per le armi di un'altra cartella di lavoro: `--da <cartella>`.
- Guarda il foglio: l'impugnatura sta nella mano? La punta va dove va quella della spada? In prima persona copre la visuale? L'arma entra nel corpo?
- Mostra il foglio alla persona **insieme** al lavoro. Le foto non sostituiscono la conferma: quella la dà lei.
- Se le foto non si possono fare (telefono, cloud, Minecraft aperto), scrivilo in chiaro: "non l'ho visto nel gioco".
- Le foto sono con l'arma ferma: il colpo e la mira vanno ancora guardati giocando.

## Il controllo automatico

`npm run verify` (e quindi la build) si ferma se:

- un'arma con la presa di Minecraft riceve un modello 3D mai confermato (le armi nuove entrano nel registro da sole al primo `npm run verify` sul PC: carica anche `scripts/armi-in-mano.json`);
- cambia anche un solo numero della presa di un'arma con modello confermato;
- sparisce il modello di un'arma confermata;
- un'arma non ha `hand_equipped`, o il suo disegno non è in diagonale (minimo 0,60; quelle che si vedono bene stanno tra 0,80 e 0,99).

Un modello 3D nuovo e non ancora confermato dà solo una **nota**: non blocca chi ci sta lavorando, ma va detto alla persona che è da guardare.

- Elenco delle armi con la loro presa: `npm run armi`.
- Registro: `scripts/armi-in-mano.json`. **Non si modifica a mano** e non si conferma un'arma al posto della persona: la conferma vuol dire "l'ho vista nel gioco".
- Il controllo riguarda gli oggetti con `minecraft:hand_equipped` o `minecraft:damage`. Non vede i colori, i suoni e se un'arma è bella: quello lo giudica la persona.
