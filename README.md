<p align="center"><img src="design/readme/hero.png" alt="Wink: your OpenBot agents, on your wrist. For openbot.run, unofficial" width="100%"></p>

<p align="center"><b>English</b> · <a href="README.it.md">Italiano</a></p>

Pick a Bot, press a button, speak, read the answer. Wink is a **Pebble Time 2** app for the AI agents of [OpenBot](https://openbot.run/).

> [!IMPORTANT]
> Wink is for **[openbot.run](https://openbot.run/)** ([openbot-hub/openbot](https://github.com/openbot-hub/openbot)). There is another project called OpenBot: Wink does not work with it.
> It is an independent app, not made or endorsed by the makers of OpenBot.

## <img src="design/readme/titles/see-it.svg" alt="See it move" height="44">

Nothing blinks in or out: every shape, word and number travels to its next place.

| Change Bot | Ask | Read |
|:-:|:-:|:-:|
| <img src="design/readme/change-bot.gif" alt="The next Bot slides in from the button side while the previous one leaves" width="260"> | <img src="design/readme/ask.gif" alt="The question stays on screen while the Bot works, then shrinks into the reading bar" width="260"> | <img src="design/readme/read.gif" alt="Pages scroll and the bar fills" width="260"> |
| UP and DOWN | SELECT, then speak | UP and DOWN turn pages |

| The list | Something went wrong | Sign in |
|:-:|:-:|:-:|
| <img src="design/readme/list.gif" alt="The Bots line up and the name plate becomes the highlighted row" width="260"> | <img src="design/readme/error.gif" alt="The Bot folds into a warning triangle" width="260"> | <img src="design/readme/sign-in.gif" alt="The Bot folds into a padlock" width="260"> |
| Hold SELECT | The Bot tells you | Once, from your phone |

## <img src="design/readme/titles/styles.svg" alt="Pick your Bots" height="44">

Five styles, in Wink's settings on the phone. Tap one and the watch folds into it.

<p align="center"><img src="design/readme/styles.png" alt="The five styles: Origami, Initials, Cyclops, Emblems, Orbits" width="100%"></p>
<p align="center"><img src="design/readme/styles.gif" alt="The Bot folds into a disc and opens again as the next style" width="260"></p>

## <img src="design/readme/titles/start.svg" alt="Get started" height="44">

You need a Pebble Time 2, an OpenBot account and your own OpenBot server, switched on.

1. Open [`dist/Wink-5.7.3.pbw`](dist/Wink-5.7.3.pbw) on your phone with the Pebble app.
2. Open Wink's settings and sign in with your OpenBot email and the code you receive.
3. Press SELECT and talk.

Wink speaks English, Italian, German, French and Spanish, following your phone. With any other language it uses English.

<details><summary><b>Build it yourself</b></summary>

You need Node.js and the [Pebble SDK](https://developer.repebble.com/) 4.44 or later.

```bash
(cd phone && npm ci)
phone/build.sh          # writes dist/Wink-<version>.pbw
tools/demo/run.sh       # or: try it in the emulator, with a fake phone and no account
```

</details>

## <img src="design/readme/titles/key.svg" alt="How the key arrives" height="44">

Your messages are encrypted for your server alone, so Wink needs that server's public key. You never see it:

```
sign in ─▶ OpenBot says which servers are yours
        ─▶ Wink opens an encrypted channel to your server
        ─▶ the server proves who it is, then hands over the key
        ─▶ Wink closes the channel and forgets the account token
```

OpenBot's relay carries the traffic but cannot read it. On your phone the session is stored encrypted, and its key stays on the watch. One limit to know: the Pebble app itself writes the messages between watch and phone to its own log. Details: [docs/security.md](docs/security.md).

## <img src="design/readme/titles/design.svg" alt="The design" height="44">

White ground, flat pastels, hard black. Geometric Bots in five styles, slanted plates, diagonal slashes. 64 colours, 200 × 228 pixels.

- [`design/brief.md`](design/brief.md): what was asked, in the owner's words
- [`design/system.md`](design/system.md): colours, shapes, type, layout and motion, with numbers
- [`design/history`](design/history): notes of the four versions before this one

## <img src="design/readme/titles/repo.svg" alt="What is where" height="44">

| Folder | What it holds |
|---|---|
| [`watch/`](watch) | The app on the wrist, in C. `scene.c` draws and moves everything |
| [`phone/`](phone) | The part on the phone, in JavaScript: sign-in, encryption, settings |
| [`design/`](design) | Brief, design system, icon, screens, history |
| [`docs/`](docs) | [Controls](docs/controls.md), [security](docs/security.md), [backlight](docs/backlight.md), [battery](docs/battery.md) |
| [`test/`](test) | Tests, some of them against OpenBot's real code |
| [`tools/`](tools) | Emulator demo, shapes, icon and GIFs |
| [`store/`](store) | Texts and images for the Pebble appstore |
| [`dist/`](dist) | The package to install |

## <img src="design/readme/titles/contribute.svg" alt="Contribute" height="44">

People start from [CONTRIBUTING.md](CONTRIBUTING.md), AI agents from [AGENTS.md](AGENTS.md).

## <img src="design/readme/titles/licence.svg" alt="Licence" height="44">

[PolyForm Noncommercial 1.0.0](LICENSE). Use it, study it, change it and share it for any **noncommercial** purpose. Commercial use is not allowed. Wink's package also contains open source libraries, each with its own licence: see [THIRD_PARTY.txt](THIRD_PARTY.txt).
