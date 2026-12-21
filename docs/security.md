# Security

Wink speaks the same protocol as OpenBot's own watch apps ([watch-relay.md](https://github.com/openbot-hub/openbot/blob/main/docs/architecture/watch-relay.md)), written again in JavaScript. It has had no independent security review.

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
| Server key channel | X25519, Ed25519, ChaCha20-Poly1305 | @noble/curves (Ed25519), @stablelib |

PebbleKit JS on iOS has no secure random generator. The seed comes from the settings page, which has one. It is mixed with HMAC-SHA256 at every use, and the new state is saved before any byte is used.

## What stays on the phone

The watch session token, its signing key, the servers' public keys, a fingerprint of the last answer seen for each Bot (never the answer itself) and the settings. The Pebble app does **not** encrypt this storage.

**If you lose the phone,** remove "Pebble Time 2" from the linked devices in OpenBot. *Sign out* in Wink deletes the data on the phone, but the session stays valid on OpenBot's side until it expires or you remove the device.

When the session ends or expires, Wink deletes the token and the private key by itself. Signing in again on the same phone ends the old session on OpenBot's side.

## Report a problem

Do not open a public issue for a security problem. Use *Report a vulnerability* in the repository's Security tab, if it is on, or write to the owner on GitHub.
