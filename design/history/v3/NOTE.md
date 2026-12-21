# OpenBot · Time 2 · v3

Proposta grafica, dati di esempio. Nessun test al polso. Rispetto alla v2 il Bot resta al centro durante il dialogo, scompaiono le istruzioni sui pulsanti e la risposta occupa sei righe intere. La schermata 08 è un passaggio automatico fra 03 e 04.

## Geometria

200×228. Rettangoli in x,y,w,h dal bordo superiore sinistro. Testo centrato sull’inchiostro salvo allineamento a sinistra indicato con ←. Usare FONT_KEY_GOTHIC_18_BOLD per testata e contatore, FONT_KEY_GOTHIC_24_BOLD per il resto. Le anteprime disegnano i glifi bitmap di Emery. In C compensare le metriche verticali, verificare gli accenti e misurare le parole prima di paginare. Nessun font da includere.

- Testata 0,0,200,30. Titolo ← 12,0,132,30, ora 146,0,50,30. Azione 12,178,176,44 raggio 22, tocco 0,172,200,56.
- 01 Menu 12,8,17,15 e Bot ← 37,0,60,30, tocco 0,0,88,44. Mascotte 36,22,128,128 (tocco 36,44,128,100). Nome 8,140,184,30. Microfono 62,189,16,23 e Parla 80,178,68,44.
- 02 Stessa mascotte e didascalia di 01. Onde incluse. Invia solo con dettatura attiva.
- 03 Mascotte 36,34,128,128 e Ci penso 8,161,184,30.
- 04 Bot 4,0,44,44, nome ← 51,0,94,44, pagina 145,0,48,44. Testo ← 12,47,176,144 passo 24. Segmenti 74+18i,209,14,5 per tre pagine. Oltre cinque usare solo il numero. Freccia 169,206,15,9 solo se segue una pagina. Per una pagina sola nascondere tutti gli indicatori. Nessun taglio di parole salvo stringhe più larghe della colonna.
- 05 Quattro righe y=32+48i, selezione 4,y,192,48 raggio 13, Bot 6,y+2,44,44, nome ← 54,y,118,48, freccia 177,y+17,9,15. Nomi lunghi con puntini, scorrimento orizzontale singolo dopo 800 ms sul selezionato. Lista più lunga a finestra mobile.
- 06 Bot 52,32,96,96, messaggio 6,133,188,30. Se manca il supporto permanente sostituire Riprova con Indietro.
- 07 Bot 68,30,64,64, istruzioni 8,92,184,72 passo 24. Accesso sul telefono.
- 08 Bot 36,36,128,128, esito 8,160,184,30.

## Comandi proposti

Ovunque swipe a destra = BACK. Dalla home esce, dalla lista torna senza cambiare, in ascolto annulla, in attesa lascia la vista senza ritirare la richiesta, da risposta/errore torna alla home, dal login esce, da 08 salta alla risposta.

| Vista | Tocco | Tasti |
|---|---|---|
|01|Bot o Parla avvia. Menu o swipe verticale apre lista|SELECT avvia, UP/DOWN lista|
|02|Invia o Bot termina e invia|SELECT|
|03|Swipe a destra torna alla home|BACK|
|04|Swipe su/giù pagina avanti/indietro. Bot avvia nuova domanda. Tocco lungo sul testo avvia o ferma la lettura se disponibile|DOWN/UP, SELECT breve parla, SELECT lungo legge|
|05|Swipe su/giù seleziona successivo/precedente. Tocca riga per aprire|DOWN/UP poi SELECT|
|06|Riprova riapre dettatura|SELECT|
|07|Ricontrolla verifica accesso|SELECT|
|08|Tocco salta alla risposta|SELECT|

Soglie iniziali 24 px sull’asse prevalente e 500 ms per la pressione lunga. Consumare il rilascio dopo gesto lungo o swipe. Nessun doppio tap necessario. Vibrazione singola all’invio, doppia alla risposta. Se la dettatura nativa controlla il display, prevalgono la sua vista e i suoi comandi. Lettura e luce ambra opzionali, da verificare nell’app.

## Movimento e risorse

AppTimer per fotogrammi discreti. In sprites/ prefissi assistente, knowledge, ricerca-web, notturno seguiti da trattino e stato. Ritaglio 64i,0,64,64 RGBA con alfa 0/255. Scala a pixel interi senza filtro, anche a 96 px con campionamento del vicino più prossimo. Lista e testata usano il singolo file suffisso lista da 44×44.

| Stato | Durate successive in ms | Uso |
|---|---|---|
|riposo|1700/400/1800/100|respiro e battito ciclici|
|ascolto|160/160/160|onde cicliche|
|ci-penso|270/270/270/270|sguardo e punti ciclici|
|fatto|70/80/110/90/90|un salto, poi 04|
|serve-una-mano|55/55/55/95|una scossa poi fermo|
|entrata|40/40/55/55/80|pop una volta alla scelta|
|uscita|50/45/45/40|una volta al cambio Bot|

- Home → lista, PropertyAnimation sul livello in entrata. A 0/45/90/135/180 ms x=200/112/48/12/0, ritorno inverso. Al cambio Bot fare uscita prima di aprire il nuovo Bot, poi entrata con rimbalzo. Se invariato saltare entrambe.
- Home → ascolto → attesa, cambiare posa sul posto e dissolvere solo la fascia con retino 2×2 su nero. A 0/40/80/120/160 ms lasciare 4/3/2/1/0 pixel per cella, invertire per farla apparire. Nessun livello alfa intermedio.
- Attesa → 08 → risposta, salto di 440 ms poi testo da y relativo +24/+10/+3/0 ogni 40 ms. Cambio pagina nella sola colonna a 0/45/90/135/180 ms, offset della nuova pagina +144/+81/+36/+9/0, vecchia a offset meno 144. Invertire i segni per tornare. Ridisegnare solo righe visibili. Errori e login immediati.
- Annullare i timer all’uscita. Con movimento ridotto passare subito alla destinazione, posa 0, onde 2, errore 3, saltare 08.

Fondo e occhi #000000, testo e selezione #FFFFFF, ora #AAAAAA, segmenti spenti #555555, azione #AAAAFF, ascolto e avviso #FFAA00, esito #55FFAA. Per ogni Bot, luce, base, ombra e bordo sono:

| Bot | Luce | Base | Ombra | Bordo |
|---|---|---|---|---|
|Angelina · quadrato|#FFAAFF|#AAAAFF|#AA55FF|#5500AA|
|Knowledge · rombo|#FFFFAA|#FFAA00|#FF5500|#AA5500|
|Ricerca web · nuvola|#55FFFF|#55FFAA|#00AA55|#005555|
|Notturno · capsula|#AAFFFF|#55AAFF|#0055FF|#0055AA|

Da design-v3 eseguire `../.tools/venv/bin/python -B genera.py`. Usa Pillow e la copia locale SDK 4.44 di Emery in sola lettura per i glifi. Gli offset dipendono da questa versione. Rigenera e verifica PNG, strisce e tavola. Solo sprites/ è destinata all’app, 42 789 byte PNG (41,8 KiB), esclusi codice e conversione SDK. Non equivale alla RAM. Una striscia di 5 frame decodificata RGBA richiede 80 KiB. Convertire a palette indicizzata, caricare un solo stato e disegnare per righe senza creare una seconda immagine 128². Misurare il pacchetto compilato prima del rilascio.
