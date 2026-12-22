<p align="center"><img src="design/readme/hero.png" alt="Wink: i tuoi agenti OpenBot al polso. Per openbot.run, non ufficiale" width="100%"></p>

<p align="center"><a href="README.md">English</a> · <b>Italiano</b></p>

Scegli un Bot, premi un tasto, parla, leggi la risposta. Wink è un'app per **Pebble Time 2** che porta al polso gli agenti AI di [OpenBot](https://openbot.run/).

> [!IMPORTANT]
> Wink è per **[openbot.run](https://openbot.run/)** ([openbot-hub/openbot](https://github.com/openbot-hub/openbot)). Esiste un altro progetto che si chiama OpenBot: con quello Wink non funziona.
> È un'app indipendente, non realizzata né approvata da chi sviluppa OpenBot.

## <img src="design/readme/titles/it-see.svg" alt="Guardala muoversi" height="44">

Niente appare o sparisce di colpo: ogni forma, parola e numero si sposta verso il suo prossimo posto.

| Cambia Bot | Chiedi | Leggi |
|:-:|:-:|:-:|
| <img src="design/readme/change-bot.gif" alt="Il Bot successivo arriva dal lato dei tasti mentre il precedente esce" width="260"> | <img src="design/readme/ask.gif" alt="La domanda resta visibile durante l'attesa, poi diventa la barra di lettura" width="260"> | <img src="design/readme/read.gif" alt="Le pagine scorrono e la barra si riempie" width="260"> |
| SU e GIÙ | SELECT e parla | SU e GIÙ girano le pagine |

## <img src="design/readme/titles/it-styles.svg" alt="Scegli i tuoi Bot" height="44">

Cinque stili, nelle impostazioni di Wink sul telefono. Ne tocchi uno e l'orologio si trasforma.

<p align="center"><img src="design/readme/styles.png" alt="I cinque stili: Origami, Iniziali, Ciclopi, Sigilli, Orbite" width="100%"></p>
<p align="center"><img src="design/readme/styles.gif" alt="Il Bot si piega in un disco e si riapre nello stile successivo" width="260"></p>

## <img src="design/readme/titles/it-start.svg" alt="Per iniziare" height="44">

Servono un Pebble Time 2, un account OpenBot e il tuo server OpenBot acceso.

1. Apri [`dist/Wink-5.7.2.pbw`](dist/Wink-5.7.2.pbw) sul telefono con l'app Pebble.
2. Nelle impostazioni di Wink entra con la tua email di OpenBot e il codice che ricevi.
3. Premi SELECT e parla.

Wink parla italiano, inglese, tedesco, francese e spagnolo, secondo la lingua del telefono. Con tutte le altre usa l'inglese.

## <img src="design/readme/titles/it-key.svg" alt="Come arriva la chiave" height="44">

I messaggi sono cifrati solo per il tuo server, quindi a Wink serve la sua chiave pubblica. La riceve da sola quando entri: apre un canale cifrato con il server, ne verifica l'identità, prende la chiave e chiude. OpenBot trasporta i dati ma non può leggerli. Sul telefono la sessione è cifrata e la sua chiave resta sull'orologio. Un limite da conoscere: l'app Pebble scrive nel proprio registro i messaggi tra orologio e telefono. Dettagli e limiti in [docs/security.md](docs/security.md) (in inglese).

## <img src="design/readme/titles/it-design.svg" alt="Il design" height="44">

Fondo bianco, pastelli piatti, nero netto. Le richieste da cui è nato sono in [`design/brief.md`](design/brief.md), le regole in [`design/system.md`](design/system.md).

## <img src="design/readme/titles/it-licence.svg" alt="Licenza" height="44">

[PolyForm Noncommercial 1.0.0](LICENSE): puoi usarla, studiarla, modificarla e condividerla per qualsiasi scopo **non commerciale**. L'uso commerciale non è permesso. Il pacchetto contiene anche librerie open source, ognuna con la sua licenza: vedi [THIRD_PARTY.txt](THIRD_PARTY.txt).
