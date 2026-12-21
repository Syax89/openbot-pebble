# OpenBot per Pebble Time 2

App per parlare con i propri agenti [OpenBot](https://github.com/openbot-hub/openbot) dal polso: scegli il Bot, detti il messaggio e leggi la risposta sull'orologio.

Progetto personale, non ufficiale. Funziona solo su Pebble Time 2 (piattaforma `emery`).

## Stato

- Ultima versione: **v5.2 «Forme»**, in `dist/OpenBot-Pebble-v5.2.pbw` (le versioni precedenti sono solo archivio).
- Provata con i test automatici e nell'emulatore.
- **Da provare sull'orologio vero:** touch, vibrazioni, retroilluminazione, resa grafica, fluidità e uscita dalle impostazioni sul telefono.

## Cosa fa

- Lista dei Bot (al massimo 20) e cambio rapido dalla Home.
- Dettatura vocale con invio automatico.
- Risposta a pagine.
- Errori con l'azione adatta, senza reinvii involontari.
- Luce accesa durante l'attesa, con durata a scelta.
- Tasti fisici e touch ([comandi e gesti](docs-COMANDI.md)).

## Come funziona

```
Orologio --Bluetooth--> app Pebble sul telefono --HTTPS--> api.openbot.run / signal.openbot.run --> il tuo server OpenBot
```

Usa lo stesso protocollo del client orologio di OpenBot, riscritto in JavaScript. Il testo viaggia cifrato fino al server.

## Cosa serve

1. Un server OpenBot con il «canale orologio» attivo. `enable-watch-relay.sh` lo attiva: modifica le impostazioni del server e richiede un riavvio, quindi leggilo prima di lanciarlo.
2. Un Pebble Time 2 e l'app Pebble sul telefono.

## Installazione

1. Apri `dist/OpenBot-Pebble-v5.2.pbw` sul telefono con l'app Pebble.
2. Nelle impostazioni dell'app entra con email e codice.

**Attenzione:** il pacchetto contiene la chiave pubblica di un server preciso. Per usarlo con un altro server va ricompilato.

## Compilare

Servono Node.js, Python 3 e il Pebble SDK 4.44. Gli strumenti non sono nel repository: lo script di build si aspetta `pebble` in `.tools/venv/bin` e l'SDK in `.tools/home`.

```bash
(cd js && npm ci)
js/build.sh
```

La build legge la chiave pubblica da `~/.config/OpenBot/openbot-watch-relay-key-v1.json`, oppure dal file indicato in `OPENBOT_KEY_FILE`.

## Test

I test del protocollo confrontano il codice con quello ufficiale di OpenBot, da scaricare a parte. Serve anche `gcc`.

```bash
git clone https://github.com/openbot-hub/openbot upstream/openbot
./test/run.sh
```

## Cartelle

| Cartella | Contenuto |
|---|---|
| `app/` | App dell'orologio (C) |
| `js/` | Parte sul telefono (JavaScript) |
| `test/` | Test |
| `tools/` | Generazione delle forme e dell'icona |
| `dist/` | Pacchetti `.pbw` e schermate |
| `design*/`, `mockup-simone/` | Proposte grafiche |
| `v1-archivio/` | Prima versione |

## Sicurezza e documenti

- [Sicurezza e limiti](docs-SICUREZZA.md): sul telefono i dati di accesso non sono cifrati. Se perdi il telefono, rimuovi «Pebble Time 2» dai dispositivi collegati in OpenBot.
- [API Pebble usate](docs-API.md)
- [Gestione della luce](docs-LUCE.md)
