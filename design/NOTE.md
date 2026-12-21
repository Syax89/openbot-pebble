# Pebble OpenBot — note grafiche (per chi scrive il C)

Schermate: 6 PNG a 200x228 px (dimensione reale Pebble Time 2), più versione `@2x` (400x456) e tavola unica.

## File
- `1-lista-agenti.png` … `6-errore.png` — schermate reali 200x228
- `*@2x.png` — stesse schermate ingrandite 2x (solo anteprima)
- `tavola-anteprima-2x-reale.png` — tutte le schermate insieme, ingrandite 2x
- `icons/` — sprite/icone PNG separati (mic, errore, telefono, puntini, back/updown/select, avatar A/L/M/C)

## Palette (Pebble 64 colori)
Ogni canale solo `00`, `55`, `AA`, `FF` (niente antialiasing, niente gradienti).

| Nome | Hex | Uso |
|---|---|---|
| Black | `#000000` | sfondo |
| White | `#FFFFFF` | testo principale |
| Dark blue | `#000055` | barra titolo / pannelli / card |
| Blue | `#00AAFF` | accento, selezione, link azione |
| Blue dark | `#0055AA` | bordo selezione, dettagli |
| Cyan | `#00FFFF` | hint tasto azione |
| Gray | `#AAAAAA` | testo secondario / hint |
| Dark gray | `#555555` | separatori, offline |
| Green | `#00FF55` | stato online |
| Orange | `#FFAA00` | stato occupato / avviso login / avatar Angelina |
| Red | `#FF5555` | errore |
| Agent blue | `#00AAFF` | avatar Luca |
| Agent green | `#00AA55` | avatar Meteo |
| Agent purple | `#AA55FF` | avatar Casa |

## Font Pebble suggeriti
- Titoli / nomi: `GOTHIC_18_BOLD` (o `GOTHIC_24_BOLD` solo per titoli grandi, ma 200px è stretto)
- Testo corpo: `GOTHIC_14` o `GOTHIC_14_BOLD` per righe selezionate
- Testo piccolo / hint / stato: `GOTHIC_09` non consigliato al polso; preferire `GOTHIC_14`
- Nota: il font dei mockup è indicativo. Verificare GOTHIC_14 nell’emulatore, soprattutto larghezza del footer e ritorni a capo. I mockup usano un font pixel 5x7 disegnato a mano per chiarezza; in C usare i font di sistema Pebble sopra.

## Layout e misure (px, schermo 200x228)
- Barra titolo: `0,0 200x26`, sfondo `#000055`, linea sotto `#0055AA`, striscia accento sinistra 3px `#00AAFF`
- Margine contenuto: 6 px sinistra/destra
- Riga agente (lista): 40 px altezza, raggio 4, spazio tra righe 4
- Avatar lista: 28x28, cerchio pieno colore agente, iniziale nera #000000 come in attesa e risposta
- Avatar schermata attesa: 44x44
- Badge in lista e attesa in basso a destra, 14×14 con anello nero di 2 px (verde online, arancio occupato, grigio offline, blu in attesa)
- Card risposta: `6,32 178x150`, raggio 5, bordo `#0055AA`, sfondo `#000055`
- Scrollbar: `188,36 3x142`, traccia `#555555`, pollice `#00AAFF`
- Barra footer/hint: y 214, testo `#AAAAAA`, azione principale `#00FFFF`
- Area sicura testo: x 6..194, y 32..206

## Pulsanti fisici (mappa suggerita)
- **BACK** (sinistra): indietro / chiudi / annulla
- **UP** (destra alto): voce precedente / scroll su
- **SELECT** (destra centro): apri / invia / conferma / riprova
- **DOWN** (destra basso): voce successiva / scroll giù

Per schermata:
1. Lista: UP/DOWN seleziona, SELECT apre chat, BACK chiudi
2. Ascolto: SELECT invia, BACK annulla
3. Attesa: SELECT aggiorna/controlla, BACK indietro
4. Risposta: UP/DOWN scorre, SELECT azione (es. rispondi), BACK indietro
5. Login: SELECT ricontrolla l’accesso (“Ho fatto, ricontrolla”), BACK chiudi
6. Errore: SELECT riprova, BACK indietro

## Icone / sprite
- `icon-mic-24.png`: microfono (ascolto)
- `icon-error-24.png`: errore
- `icon-phone-24.png`: telefono/impostazioni (login)
- `icon-dots-24.png`: attesa
- `icon-back/updown/select-12.png`: hint pulsanti
- `avatar-*-28.png`: segnaposto avatar iniziale (A Angelina arancio, L Luca blu, M Meteo verde, C Casa viola)

## Note
- Nessun touch: ogni azione deve essere raggiungibile con i 4 pulsanti.
- Testi italiani, corti, leggibili al polso.
- "Dettatura non disponibile" è un caso esplicito (schermata 6) perché il microfono/telefono può non essere disponibile.
- Gli avatar colore sono coerenti con lo stile OpenBot (colore per agente); su Pebble usare cerchio pieno + iniziale.

## Dettagli per il rendering
- Lista con righe da x=4, larghezza 178 e prima y=34. Badge a x=30, y della riga +24. In attesa il badge parte da (110,84). Usare gli sprite badge-*-14 con trasparenza.
- Ascolto con icon-mic-24 a (88,80) nel disco di diametro 68 centrato in (100,92).
- Attesa con punti #00AAFF, attivo #00FFFF. Centri a x=86,100,114 e y=120.
- Risposta con avatar 18 in testata a (6,4). Area testo da (14,38), 162×138. Centrare 8 righe a passo 16 con 5 px sopra e sotto. Scorrere per righe intere.
- Lista e risposta mostrano esempi con altro contenuto. Barra come sopra, dimensionare il pollice in proporzione al contenuto visibile e spostarlo con la posizione. Mostrare v a (187,188) solo se resta contenuto sotto.
- Login con SEL ricontrolla in #00FFFF. Errore con pulsante a (30,178) da 140×24 e footer a y=214.
