# Scheda dello store

| Campo | Valore |
|---|---|
| File | `dist/Wink-5.3.0.pbw` |
| Nome | Wink for OpenBot |
| Categoria | Tools & Utilities |
| Sito | https://openbot.run/ |
| Codice sorgente | lasciare vuoto finché il repository è privato |
| Icone | `icon-80.png`, `icon-144.png` |
| Banner (emery) | `banner.png` |
| Schermate (emery) | i cinque file `emery_*` in ordine |
| Visibilità | Unlisted |
| Note di versione | First public version. |

## Descrizione (inglese)

Talk to your OpenBot agents from your wrist: pick a Bot, press SELECT, speak, and read the answer.

FOR OPENBOT.RUN ONLY
Wink works with OpenBot from https://openbot.run (github.com/openbot-hub/openbot), the desktop app with a team of AI agents. There is another project called OpenBot: Wink does not work with it.
Wink is an independent, unofficial app. It is not made or endorsed by the makers of OpenBot.

YOU NEED
- Your own OpenBot server, always on, and an OpenBot account
- Access to that server's files: setup is for people comfortable with a terminal
- Pebble Time 2

SETUP
1. In OpenBot's data folder (~/.config/OpenBot on Linux) open openbot-watch-relay-key-v1.json. Copy only the publicKey value: it starts with B.
2. OpenBot must keep its watch channel open. It already does if you use OpenBot on an Apple Watch or Wear OS. If not, on Linux run this command, then restart OpenBot:
printf '{"version":1,"wantedUntil":%s}' $(( ($(date +%s)+31536000)*1000 )) > ~/.config/OpenBot/openbot-watch-relay-v1.json
3. In the Pebble app open Wink's settings, paste the key and sign in with your OpenBot email and code.

CONTROLS
- SELECT: talk. Hold it for the list of Bots
- UP / DOWN: change Bot, or turn the pages of an answer
- BACK: go back
- Touch works too

PRIVACY
Your messages go from your phone to your own server, end-to-end encrypted, through OpenBot's servers. Speech becomes text with your Pebble's own dictation service. The developer of Wink receives nothing: no accounts, no analytics. Your sign-in is stored on your phone, not encrypted. If you lose the phone, remove "Pebble Time 2" from the linked devices in OpenBot.

English and Italian.

## Descrizione (italiano)

Parla con i tuoi agenti OpenBot dal polso: scegli un Bot, premi SELECT, parla e leggi la risposta.

SOLO PER OPENBOT.RUN
Wink funziona con OpenBot di https://openbot.run (github.com/openbot-hub/openbot), l'app desktop con una squadra di agenti AI. Esiste un altro progetto che si chiama OpenBot: con quello Wink non funziona.
Wink è un'app indipendente e non ufficiale, non realizzata né approvata da chi sviluppa OpenBot.

COSA SERVE
- Un tuo server OpenBot sempre acceso e un account OpenBot
- Accesso ai file del server: la configurazione è per chi sa usare un terminale
- Pebble Time 2

CONFIGURAZIONE
1. Nella cartella dati di OpenBot (~/.config/OpenBot su Linux) apri openbot-watch-relay-key-v1.json. Copia solo il valore di publicKey: inizia con B.
2. OpenBot deve tenere aperto il canale orologio. Lo fa già se usi OpenBot su Apple Watch o Wear OS. Altrimenti, su Linux, esegui il comando del punto 2 in inglese e riavvia OpenBot.
3. Nell'app Pebble apri le impostazioni di Wink, incolla la chiave ed entra con email e codice di OpenBot.

PRIVACY
I messaggi vanno dal telefono al tuo server, cifrati da capo a capo, passando dai server di OpenBot. La voce diventa testo con il servizio di dettatura del Pebble. Chi ha fatto Wink non riceve nulla. L'accesso resta sul telefono, non cifrato: se lo perdi, togli «Pebble Time 2» dai dispositivi collegati in OpenBot.
