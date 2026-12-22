# Security

Wink speaks the same protocol as OpenBot's own watch apps ([watch-relay.md](https://github.com/openbot-hub/openbot/blob/main/docs/architecture/watch-relay.md)), written again in JavaScript. It has had no independent security review. Every change is tested against thousands of broken and hostile answers (`test/broken-test.js`) and checked by CodeQL.

## Who talks to whom

```
watch ──Bluetooth──▶ Pebble app on the phone ──▶ api.openbot.run      sign-in, tickets
                                             └─▶ signal.openbot.run ──▶ your server
```

Requests and answers are encrypted between the phone and your server. OpenBot's services see who connects, when and how much, not what is said. Your speech becomes text through the Pebble's own dictation service.

The relay has several addresses (`signal`, `signal1`, `signal-us` and others) and the account service picks one. That is why the package asks permission for `openbot.run`, which covers its subdomains: the Pebble app blocks any address that is not declared, and a WebSocket fails at once instead of waiting for the user's answer. Wink's own code accepts relay addresses under `openbot.run` only.

## Sign-in and server key

1. You sign in with email and code. The account token is used for the steps below and never stored.
2. Wink creates a watch session, which lasts 30 days.
3. For each of your servers, Wink opens a short remote session through OpenBot's relay: X25519 key exchange, ChaCha20-Poly1305 records.
4. The server signs the exchange with its Ed25519 identity, which the account service lists. If the signature is wrong, or the relay swapped a key, Wink stops.
5. Wink asks one thing, `GET /v1/watch/setup`. The answer is the server's public watch key. Asking also makes the server keep its watch channel open.
6. The remote session ends.

If a server does not answer, sign-in still works, and the key can be typed in the settings.

As with OpenBot's apps, trust in the server's identity comes from the account service.

## Cryptography

| Use | Algorithm | Library |
|---|---|---|
| Requests | ECDH P-256, HKDF-SHA256, AES-256-GCM | @noble/curves, @stablelib |
| Proofs | ECDSA P-256, deterministic nonce | @noble/curves |
| Answers | AES-256-GCM, a new key for each request | @stablelib |
| Session stored on the phone | AES-256-GCM, a new IV each time | @stablelib |
| Server key channel | X25519, Ed25519, ChaCha20-Poly1305 | @noble/curves (Ed25519), @stablelib |

PebbleKit JS on iOS has no secure random generator. The seed comes from the settings page, which has one. It is mixed with HMAC-SHA256 at every use, and the new state is saved before any byte is used. The saved state does not reveal the bytes already used, and the watch's key is mixed in too, so a copy of the storage does not predict the next ones.

## What stays on the phone

The Pebble app does **not** encrypt what a watch app stores on the phone, and on Android it can end up in a backup. So:

- The session (its token, its signing key, the list of your servers) is encrypted with AES-256-GCM. **The key is stored on the watch only** and sent to the phone each time Wink opens, where it is held in memory.
- In clear: the email you signed in with, the chosen Bot's name, a server key typed by hand (it is public), a fingerprint of the last answer seen for each Bot, the state of the random generator and the settings.

Wink makes the key at sign-in and stores the session only after the watch has confirmed it. If you change or reset the watch, or remove Wink from it, sign in again. A session stored in clear by version 5.6 is encrypted the first time 5.7 runs, but copies made before that stay readable: sign in again to end the old session.

**If you lose the phone,** remove "Pebble Time 2" from the linked devices in OpenBot. *Sign out* in Wink deletes the data on the phone and the key on the watch, but the session stays valid on OpenBot's side until it expires or you remove the device. When the session ends or expires, Wink deletes it by itself. Signing in again on the same phone ends the old session on OpenBot's side.

## The Pebble app's log

The Pebble app (read in the source of version 2.2.0.5) writes every message between a watch app and its phone part to its own log file on the phone. For Wink that means **what you say, the answers shown on the watch and the key above**. The log is limited in size, and it is attached to the bug reports you send from the Pebble app. Its latest lines may also go with a crash report. Wink cannot turn this off.

So the encryption above protects a copy of Wink's data, such as a backup. It does not protect from someone who can read all of the Pebble app's files, or from a phone that is under someone else's control while Wink is open.

## Report a problem

Do not open a public issue for a security problem. Use *Report a vulnerability* in the repository's Security tab, if it is on, or write to the owner on GitHub.
