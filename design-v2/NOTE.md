# OpenBot · Time 2

Mockup con dati di esempio. Per Angelina ho scelto il bloub lilla del logo OpenBot. La forma del profilo reale non è stata verificata. In produzione usare i nomi dell’account. Nessun accesso all’account o test su orologio.

## Disegno

200×228 px. Testata y 0–24, area principale 25–189, fascia azioni 190–227. Lista a righe di 51 px. Risposta con 4 righe intere a passo 21 px, pagina e cursore. Testo indicativo Noto Sans Condensed Bold senza antialias. In C provare Gothic 18 Bold e 24 Bold, ricalcolare gli a capo sulla larghezza effettiva. Tavola con pixel duplicati 2×. I bloub riprendono openbot-social.png, openbot-demo.png e le forme di bloub-avatar.ts. Ciuffi a pixel interi, occhi neri, nessun accessorio.

Fondo #FFFFFF, testo e occhi #000000, selezione #0055AA, divisori #AAAAAA, ascolto #FFAA00. I nomi delle strisce restano compatibili con la versione precedente.

| Esempio | Prefisso | Forma | Luce, base, ombra, bordo |
|---|---|---|---|
| Angelina | assistente | Quadrato arrotondato | #FFAAFF #AAAAFF #AA55FF #5500AA |
| Knowledge | knowledge | Rombo | #FFFFAA #FFAA00 #FF5500 #AA5500 |
| Ricerca web | ricerca-web | Nuvola | #55FFFF #55FFAA #00AA55 #005555 |
| Notturno | notturno | Capsula | #AAFFFF #55AAFF #0055FF #0055AA |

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

- riposo · 4 fotogrammi, 1800/400/1700/100 ms, respiro e battito delle palpebre.
- ascolto · 3, 180 ms ciascuno, onde cicliche.
- ci-penso · 4, 350 ms ciascuno, sguardo in alto e puntini.
- fatto · 5, 120 ms ciascuno, occhi felici e un salto alla risposta o al pin.
- serve-una-mano · 2, 120 ms ciascuno, due cicli in errore.

Ridisegnare solo la zona della mascotte. Con movimento ridotto usare un fotogramma fisso, indice 2 per onde, attesa e salto, 0 negli altri casi.
