# Forme · Pebble Time 2

Fondo bianco, pastelli piatti e nero netto: targhe inclinate, schegge a punte, ombre dure, tagli diagonali che
attraversano lo schermo. Energia da menu di gioco d'azione, disegni e forme originali. Tutta l'app è **una sola scena**
(`app/src/c/scene.c`): ogni elemento ha un posto in ogni schermata e ci si sposta.

| Elemento | Home | Lista | Attesa | Risposta | Errore / accesso |
|---|---|---|---|---|---|
| Forma del Bot | grande, su una scheggia | sulla riga nera | in alto, la scheggia gira | piccola in testata | diventa triangolo «!» / lucchetto |
| Bot vicini | accanto a SU e GIÙ | righe | oltre il bordo | diventano frecce pagina | frecce, se servono |
| Nome | targa nera | la targa diventa la riga scelta | targa nera | in testata | sale oltre il bordo |
| Scheda | «Parla» | filo sotto la riga | la domanda dettata | barra di lettura | azione |
| Tre segni | menu | menu | trattini che saltano | entrano nella barra | dietro la forma |
| Contatore | Bot 1/4 | Bot 1/4 | oltre il bordo | pagina 1/3 | pagina, se serve |
| Scheggia di SELECT | microfono | oltre il bordo | oltre il bordo | microfono | riprova / indietro / lista |

## Colori (tavolozza a 64 colori)

| Bot | Forma | Pastello | Scuro |
|---|---|---|---|
| 0 | quadrato | #AAAAFF | #5555AA |
| 1 | rombo | #FFFF55 | #AA5500 |
| 2 | cerchio | #55FFAA | #005500 |
| 3 | capsula | #AAFFFF | #0055AA |
| errore | triangolo | #FFAAAA | #AA0055 |

Testo nero, grigio #555555 o bianco su nero. Al cambio Bot il colore passa per il bianco. La scheggia ha il
colore del Bot successivo.

Dalla v5.1 i pastelli sono circa il 10% più intensi (il celeste di più). Lo schermo ha solo 4 livelli per canale,
quindi uno o due pixel ogni quattro prendono il colore più forte (`draw_ink` in `scene.c`).

## Movimento

- Gli elementi partono uno dopo l'altro, superano di poco il posto e scattano indietro.
- Cinque tagli diagonali passano **sotto** testo e forme: da destra andando avanti, da sinistra tornando.
- Cambio schermata 600 ms, Bot 420 ms, pagina 380 ms, parole nella scheda 420 ms. Se un comando arriva
  a metà, il movimento riparte da dove si trova.
- Le forme sono 48 raggi (`tools/make-shapes.py`), così ognuna può trasformarsi in un'altra.
- Il timer è fermo quando nulla si muove. In attesa ridisegna ogni 66 ms per trattini e scheggia: è più della v4
  (300 ms), quindi l'effetto sulla batteria va misurato al polso.

## Icona

Un orologio che parla: il cinturino in basso è la punta a fulmine di un fumetto e il quadrante fa l'occhiolino.
Il menu dell'orologio mostra le icone senza colore, quindi quella da 25×25 è disegnata a mano in bianco e nero
(`app/resources/images/menu-icon.png`). Le versioni a colori sono in `icona/`. Tutto da `tools/make-icon.py`.
