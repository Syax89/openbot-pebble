# OpenBot · Time 2

Mockup grafico, dati di esempio. Angelina veste da Assistente. In produzione usare i nomi restituiti dall’account, senza creare agenti fittizi. Knowledge, Ricerca web e Notturno illustrano gli altri tre costumi. Nessun accesso all’account o test su orologio.

## Disegno

200×228 px. Testata y 0–24, area principale 25–189, fascia azioni 190–227. Lista a righe di 51 px. Risposta con 4 righe intere a passo 21 px, pagina e cursore. Testo indicativo Noto Sans Condensed Bold senza antialias. In C provare Gothic 18 Bold e 24 Bold, ricalcolare gli a capo sulla larghezza effettiva. Tavola con pixel duplicati 2×. Le forme sono ricavate dagli SVG di Simone perché manca la cartella _runtime.

Fondo #FFFFFF, testo #000000, selezione #0055AA, divisori #AAAAAA. Assistente #AA55FF e visiera #0055AA, Knowledge #55AAFF e tocco #555555, Ricerca web #00AA55 e casco #FFAA55 con fascia #AA5500, Notturno #FFAA00 e cuffia #00AAAA. Accento tavola #FFAAFF.

## Touch e pulsanti

| Vista | Gesto | Pulsante e risultato |
|---|---|---|
| Home | Tocca Bot in alto | UP o DOWN apre la lista |
| Home o risposta | Tieni premuta la mascotte o la domanda | SELECT tenuto avvia la dettatura |
| Ascolto | Rilascia | Rilascia SELECT per inviare |
| Ascolto a mani libere | Tocca brevemente la mascotte, poi tocca per inviare | SELECT breve avvia, SELECT breve invia. In questa modalità mostra “Tocca per inviare” |
| Lista | Scorri verticalmente, tocca la riga | UP/DOWN sposta il cursore, SELECT apre |
| Attesa | Tocca la fascia in basso | BACK torna ai Bot senza ritirare la richiesta |
| Risposta | Scorri verso l’alto o il basso | DOWN pagina successiva, UP precedente |
| Risposta | Tocca Leggi o il testo | SELECT breve avvia o ferma la lettura ad alta voce |
| Risposta | Tocca Timeline | DOWN tenuto aggiunge il pin. Mostrare 08 solo dopo conferma |
| Errore o accesso | Tocca la fascia | SELECT riprova o ricontrolla la sessione dopo l’accesso dal telefono |
| Tutte | Scorri verso destra | BACK torna, annulla in ascolto, esce dalla Home |

Distinguere breve e lungo prima di attivare il comando. In ascolto dopo BACK ignorare il rilascio. Luce RGB nel colore del Bot alla selezione, arancio #FFAA00 in ascolto. Vibrazione breve all’invio, doppia alla risposta. Lettura solo su richiesta. [Hardware Emery](https://developer.repebble.com/guides/tools-and-resources/hardware-information/). Interazioni proposte, integrazione software da verificare.

## Sprite per C

sprites/{bot}-{stato}.png, strisce orizzontali RGBA con trasparenza binaria. Ritaglio (64 × indice, 0, 64, 64) da sinistra, indice iniziale 0. Caricare solo la striscia corrente. Home, ascolto e attesa a (36,26) in 128×128 senza interpolazione. Lista 44 px, errore e conferma 96 px, accesso 64 px.

- riposo · 4 fotogrammi, 1800/400/1700/100 ms, respiro e battito.
- ascolto · 3, 180 ms ciascuno, onde cicliche.
- ci-penso · 4, 350 ms ciascuno, cappello e puntini.
- fatto · 5, 120 ms ciascuno, salto una volta alla risposta o al pin.
- serve-una-mano · 2, 120 ms ciascuno, due cicli in errore.

Ridisegnare solo la zona della mascotte. Con movimento ridotto usare un fotogramma fisso, indice 2 per onde, attesa e salto, 0 negli altri casi.
