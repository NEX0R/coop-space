# Terra Bruciata: documento di gioco

**Idea di Lepsy**, realizzata con Nexor. Lepsy ha pensato il gioco e lo prova in videochiamata; Nexor e il suo assistente lo costruiscono. Nei crediti (sito, `mods.json`, cartello nel bunker) Lepsy viene sempre per primo.

Decisioni prese il 09/12/2026 da Nexor e Lepsy. Scheda della fase 1 (il prologo): `piano-prologo.md`.

## In breve

Sopravvivenza zombie in coop (pensata per **2 giocatori**, funziona anche con 1 o con 3 e più) in un mondo apocalittico dai colori marroni e spenti. Si parte in un **bunker** che cresce: le stanze si migliorano (gradi) con quello che si porta dalle escursioni, e i **sopravvissuti** che si reclutano lavorano nelle stanze al posto nostro. Il gioco è prendere il meglio di quello che si trova.

Mod a parte (`"separata": true` in `mods.json`): pack suoi, `.mcaddon` suo, mondo di prova suo. Nomi `coop:`.

## La storia

- Il virus l'ha diffuso un'azienda, la **Aurora Biotech**. I contagiati sono diventati zombie.
- Gli umani rimasti sono sopravvissuti che hanno sviluppato una specie di **immunità**.
- Nei **laboratori** dell'azienda lavorano ancora i suoi **robot di rame**, armati, costruiti da una fabbrica che non si ferma mai.
- I **Crediti Aurora**, la vecchia moneta dell'azienda, sono diventati la valuta di chi è rimasto.
- La storia si scopre a pezzi: pannelli del bunker, fogli trovati negli insediamenti e nei laboratori.

## Regole che valgono sempre

1. **Coop senza limiti**: le possibilità non si esauriscono mai per chi gioca in più. Ogni giocatore ha il suo kit; i posti che danno veicoli o oggetti unici li danno a ciascuno (o ce ne sono altri più lontano). Il bunker, i gradi, le missioni e i sopravvissuti sono **condivisi**.
2. **Tutto parte dal grado 1** e si migliora giocando: stanze, armi, armature, veicoli, lavoratori.
3. **Il mondo cambia con la distanza dal bunker**: più lontano = più pericolo e bottino migliore. I posti compaiono da soli quando un giocatore si avvicina, per ogni giocatore anche se i due vanno in direzioni diverse.
4. **Patina dell'apocalisse**: nebbia marrone, erba e foglie spente, acqua torbida, cielo giallastro.
5. **Zombie anche di giorno**: di giorno pochi e lenti, di notte tanti e con i corridori.
6. **Minimappa** sempre visibile, con l'obiettivo segnato.

## Il bunker

Un piano solo, coperto di terra, con il **portone** che dà su un piazzale da cui escono i veicoli. Ogni stanza ha un **pannello**: dice a cosa serve, il suo grado e cosa serve per salire. La prima volta che si entra in una stanza compare una riga breve: è il tutorial, senza esserlo.

**Il portone** (blocco nuovo, 5 di larghezza e 4 di altezza; era 6, abbassato da Nexor il 09/12) ha una **porticina** (1×2) in basso al centro. Toccando la porticina si apre solo lei, come una porta; toccando il resto il portone si alza tutto come una serranda, una fila alla volta, e passano i veicoli.

| Stanza | Grado 1 | Si migliora con | Chi la automatizza |
|---|---|---|---|
| Accesso | portone, pannello dell'obiettivo, cartello dei crediti | — | guardia (torretta, stanza nuova) |
| Animali | 2 galline, 1 mucca, raccolta a mano | mangiatoie, più animali | allevatore |
| Serra | 4 vasi, crescita lenta | lampade, irrigazione | contadino (raccolto in una cassa) |
| Officina | ripara attrezzi, fa i pezzi di ricambio dai rottami | banchi migliori | meccanico |
| Estrattore petrolifero (dall'officina) | rotto, si ripara con i pezzi; poi poca benzina | più benzina, serbatoio più grande | petroliere |
| Armeria | rastrelliere, un kit per giocatore | più posti | custode (ricarica le munizioni) |
| Garage | pick-up malandato, rifornimento e riparazione | potenziamenti dei veicoli | meccanico d'auto |
| Fabbrica di armi | crea, ripara e potenzia le armi fino al suo grado | grado della fabbrica | armaiolo (munizioni) |
| Fabbrica di armature | crea, ripara e potenzia le armature fino al suo grado | grado della fabbrica | corazzaio |
| Infermeria | il **golem di rame** cura piano | lettini migliori | infermiere, poi medico, poi chirurgo |

**Stanze nuove** (spazi già previsti, chiusi da un muro "Spazio libero"): arrivano con i sopravvissuti che hanno un ruolo senza stanza. **Dormitori** con il primo sopravvissuto (il bunker era per 2), **mensa** (cuoco), **stanza radio** (il radiotecnico segna nuovi posti sulla minimappa), **torretta** all'ingresso (guardia).

## Sopravvissuti

- Si trovano negli insediamenti; ognuno ha un **ruolo** e un **grado da 1 a 5**, scritti sopra la testa (es. "Medico ★★★").
- Si portano al bunker e vanno da soli al loro posto.
- Ruolo con una stanza che c'è già: lavora lì e **automatizza**. Se c'è già qualcuno, lavora il migliore, l'altro resta di riserva.
- Ruolo nuovo: il bunker costruisce la stanza in uno spazio libero.

## Veicoli

- **Pick-up malandato** (si parte con questo): 4 posti (2 davanti, 2 nel cassone), cassone con inventario, **benzina** e **salute**. Parte con benzina appena per l'andata al primo insediamento. Investe gli zombie (e si rovina un po').
- **Moto**: 1 posto, più veloce, serbatoio piccolo. Si rubano nei **depositi moto**: il primo, tra 300 e 800 blocchi, ne ha 2; altri più lontano.
- Il garage ripara, rifornisce e potenzia (corazza, velocità, serbatoio).

## Il mondo, per distanza dal bunker

| Distanza | Cosa si trova |
|---|---|
| 0-300 | auto abbandonate e casolari con rottami; pochi zombie |
| 300-800 | il **primo insediamento** (missione della benzina), il primo **deposito moto**, mercati neri rari |
| 800-2000 | cittadine, sopravvissuti, il primo **laboratorio**, zombie più forti |
| oltre 2000 | zone militari, laboratori frequenti, bottino migliore |

Una **strada rotta** va dal bunker al primo insediamento.

## Zombie

Nostri, a gradi: **lento** (sempre), **corridore** (di notte e lontano), **corazzato** (lontano). Più lontano dal bunker = più numerosi e più forti. Non bruciano al sole.

## Laboratori dell'Aurora Biotech

- Edifici chiusi, con corridoi e stanze, dagli 800 blocchi in su.
- Nemici: **robot di rame armati**: con il taser (corpo a corpo), con la pistola, il pesante con lo scudo.
- Al centro c'è la **fabbrica dei robot**: quando il laboratorio è stato svuotato, dopo **1 giorno di Minecraft** (circa 20 minuti) rifà i robot e riempie le casse. Se la si distrugge, il laboratorio non si ricarica più.
- Bottino:
  - **fiale**, tante, con potenziamenti forti ma temporanei;
  - **siringa di potenziamento**, permanente (+1 cuore, forza, velocità…), **una per giocatore in ogni laboratorio**, solo la prima volta: con la ricarica tornano le fiale, non la siringa;
  - Crediti Aurora e materiali rari.

## Soldi e mercato nero

- **Crediti Aurora**: si trovano nel bottino (insediamenti, auto abbandonate, laboratori).
- **Mercati neri**: tanti, sparsi a caso. Ognuno ha la sua merce, che si **rinnova ogni giorno di Minecraft**. Ogni oggetto in vendita ha una qualità tirata a sorte; più è buona, più costa:

| Qualità | Probabilità | Esempi |
|---|---|---|
| Pessima | 35% | bende sporche, munizioni bagnate, cibo scaduto |
| Scarsa | 35% | rottami, pezzi di ricambio, una tanica |
| Buona | 22% | armi o armature di grado 2, fiale |
| Ottima | 8% | grado 3, rarissimo una siringa permanente |

- **Il mercante** è diverso a ogni mercato: preso a caso tra le persone del gioco (abitante del villaggio, mercante ambulante, strega, predone, vendicatore, evocatore, i sopravvissuti di Terra Bruciata). È un personaggio nostro che ne prende l'aspetto, così non scappa e non attacca. Si tocca e si apre il menu con merce e prezzi. Le persone delle altre mod del gruppo solo se quella mod è attiva nello stesso mondo.

## Fasi

1. **Prologo** (`piano-prologo.md`): mondo marrone, bunker con tutte le stanze al grado 1 (e il grado 2 di stanze, armi e armature per provare i miglioramenti), portone, infermeria con il golem, minimappa, pick-up, zombie, strada, primo insediamento con la missione della benzina, poi la riparazione dell'estrattore. I Crediti Aurora si trovano già nel bottino.
2. Moto e depositi moto, sopravvissuti, dormitori e stanze nuove, automazione delle stanze, mercati neri.
3. Laboratori con i robot di rame, fabbrica dei robot, fiale e siringhe, zone lontane, gradi 3 e oltre.

## Idee non ancora decise

- **Infezione**: il morso di uno zombie si cura solo in infermeria, meglio con un infermiere più bravo.
- **Giocatore a terra**: il compagno ha 30 secondi per rialzarlo.
- Mob ostili normali di Minecraft (creeper, scheletri…): per ora restano; si decide dopo le prime prove.
