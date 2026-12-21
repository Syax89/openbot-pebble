/*
 * Gets the server's watch key right after sign-in, the way OpenBot's own phone app does, so that
 * nobody has to copy it by hand:
 *
 *   account service  ->  short remote session and ticket for the server
 *   Signal           ->  pairs us with the server and hands out a one-time relay grant
 *   relay WebSocket  ->  X25519 + ChaCha20-Poly1305 records that Signal cannot read
 *   server           ->  proves its identity (Ed25519), then answers GET /v1/watch/setup
 *
 * Asking for the setup also makes the server keep its watch channel open.
 * Protocol: docs/architecture/team-api.md ("Encrypted WebSocket fallback") and remote/README.md
 * ("Team relay") in openbot-hub/openbot. Written from those documents, not copied.
 */
var C = require("./crypto");
var x25519 = require("@stablelib/x25519");
var ed25519 = require("@noble/curves/ed25519").ed25519;
var ChaCha = require("@stablelib/chacha20poly1305").ChaCha20Poly1305;

var TIMEOUT_MS = 25000;
var SPKI = [0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00];  /* Ed25519 public key header */
var RPC_TEXT = 128;                     /* record header: channel 0 (rpc) + text flag */
var ACK = 255, PING = 254, PONG = 253;
var ACK_BYTES = 16 * 1024;

function toBase64(bytes) {
  var s = C.b64url(bytes).replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return s;
}

function toPem(key) {
  return "-----BEGIN PUBLIC KEY-----\n" + toBase64(C.concat(new Uint8Array(SPKI), key)) + "\n-----END PUBLIC KEY-----";
}

function fromPem(pem) {
  var m = /^\s*-----BEGIN PUBLIC KEY-----([A-Za-z0-9+\/=\s]+)-----END PUBLIC KEY-----\s*$/.exec(String(pem));
  if (!m) throw new Error("host_identity");
  var der = C.unb64url(m[1].replace(/[\s=]/g, "").replace(/\+/g, "-").replace(/\//g, "_"));
  if (der.length !== 44) throw new Error("host_identity");
  for (var i = 0; i < SPKI.length; i++) if (der[i] !== SPKI[i]) throw new Error("host_identity");
  return der.subarray(12);
}


/* One direction of the encrypted channel: the record number is the nonce. */
function direction(key) {
  var box = new ChaCha(key), n = 0;
  function nonce() {
    var out = new Uint8Array(12), v = n++;
    out[8] = v >>> 24; out[9] = v >>> 16; out[10] = v >>> 8; out[11] = v;
    return out;
  }
  return {
    seal: function (bytes) { return box.seal(nonce(), bytes); },
    open: function (bytes) {
      var plain = box.open(nonce(), bytes);
      if (!plain) throw new Error("relay_record");
      return plain;
    }
  };
}

/*
 * options: store, socket(url) -> WebSocket, host { id, publicKey }, identity (from newIdentity),
 *          sessionId, ticket, signalUrl (checked by the caller)
 * cb(errorCode, watchKey, step): step says how far it got, for the message to the user
 */
function fetchHostKey(options, cb) {
  var signal = null, relay = null, done = false, connectionId = null, stage = "signal";
  var step = "signal";
  var timer = setTimeout(function () { finish(stage === "signal" ? "host_offline" : "timeout"); }, TIMEOUT_MS);

  function finish(err, key) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    [relay, signal].forEach(function (s) { try { if (s) s.close(); } catch (e) {} });
    cb(err || null, key, step);
  }
  /* Any exception in a socket callback ends the attempt instead of being lost. */
  function guard(f) {
    return function (event) {
      if (done) return;
      try { f(event); } catch (e) { finish(e && e.message === "no_entropy" ? "no_entropy" : "invalid"); }
    };
  }

  function startSignal() {
    signal = options.socket(options.signalUrl);
    signal.onopen = guard(function () {
      step = "hello";
      signal.send(JSON.stringify({ type: "hello", version: 1, peer: "client", token: options.ticket, teamRelay: true }));
    });
    signal.onerror = signal.onclose = function () { finish("network"); };
    signal.onmessage = guard(function (event) {
      if (typeof event.data !== "string") return;
      var m = JSON.parse(event.data);
      if (m.type === "ready" && m.connectionId && !connectionId) {
        connectionId = m.connectionId;
        step = "ready";
        if (!m.capabilities || m.capabilities.indexOf("team-relay-v1") < 0) return finish("relay_unavailable");
        signal.send(JSON.stringify({ type: "team-relay-request", version: 1, connectionId: connectionId }));
      } else if (m.type === "team-relay-grant" && m.connectionId === connectionId && !relay) {
        startRelay(m.grant);
      } else if (m.type === "team-relay-unavailable" && m.connectionId === connectionId) {
        finish("relay_unavailable");
      } else if (m.type === "error") {
        finish(m.code === "host_unavailable" ? "host_offline" : m.code === "rate_limited" ? "rate_limited" : "signal_refused");
      }
    });
  }

  function startRelay(grant) {
    stage = step = "relay";
    var pair = null, tx = null, rx = null, clientBinding, hostBinding, unacknowledged = 0;
    var clientNonce = C.b64url(C.randomBytes(options.store, 32)), hostNonce = null, confirmed = false;
    var requestId = C.uuid4(options.store);

    function write(record) { relay.send(tx.seal(record).slice().buffer); }
    function rpc(frame) {
      write(C.concat(new Uint8Array([RPC_TEXT]), C.utf8(JSON.stringify(frame))));
    }
    /* Both sides sign who they are together with the keys of this very channel. */
    function transcript(nonce) {
      return C.utf8(JSON.stringify(["openbot-team-v2-auth", options.host.id, options.sessionId, options.ticket,
        options.identity.publicKeyPem, clientNonce, nonce, clientBinding, hostBinding]));
    }

    function onRpc(frame) {
      if (!confirmed) {
        if (frame.clientNonce !== clientNonce) return finish("host_identity");
        if (frame.type === "auth-ready" && !hostNonce) {
          if (!ed25519.verify(C.unb64url(frame.signature), transcript(frame.hostNonce), fromPem(options.host.publicKey), { zip215: false })) {
            return finish("host_identity");
          }
          hostNonce = frame.hostNonce;
          return rpc({ version: 2, type: "auth-complete", clientNonce: clientNonce, hostNonce: hostNonce });
        }
        if (frame.type !== "auth-confirmed" || !hostNonce || frame.hostNonce !== hostNonce) return finish("host_identity");
        confirmed = true;
        step = "setup";
        return rpc({
          version: 2, type: "request", requestId: requestId, operation: "http.request",
          payload: { method: "GET", path: "/v1/watch/setup", body: null, capabilities: ["long-capability-lists-v1"] }
        });
      }
      if (frame.type !== "response" || frame.requestId !== requestId) return;
      var result = frame.result, body = result && result.body;
      if (result && result.status === 404) return finish("server_too_old");
      if (!result || result.status !== 200 || !body || body.hostId !== options.host.id || !C.validPublicKey(body.watchKey)) {
        return finish("server_refused");
      }
      finish(null, body.watchKey);
    }

    relay = options.socket(options.signalUrl.replace(/\/v1\/signal.*$/, "/v1/team-relay"));
    relay.binaryType = "arraybuffer";
    relay.onopen = guard(function () { relay.send(grant); });
    relay.onerror = relay.onclose = function () { finish("network"); };
    relay.onmessage = guard(function (event) {
      if (typeof event.data === "string") {
        if (event.data !== "ready" || pair) return finish("invalid");
        step = "keys";
        pair = x25519.generateKeyPairFromSeed(C.randomBytes(options.store, 32));
        return relay.send(pair.publicKey.slice().buffer);
      }
      var data = event.data;
      if (!data || typeof data.byteLength !== "number") return finish("no_binary");  /* a phone app without binary WebSockets */
      data = new Uint8Array(data.buffer || data, data.byteOffset || 0, data.byteLength);
      if (!tx) {
        if (!pair || data.length !== 32) return finish("invalid");
        clientBinding = "team-relay-v1:" + C.b64url(pair.publicKey);
        hostBinding = "team-relay-v1:" + C.b64url(data);
        var shared = x25519.sharedKey(pair.secretKey, data, true);
        var keys = C.hkdf(shared, C.utf8(JSON.stringify(["openbot-team-relay-v1", connectionId, clientBinding, hostBinding])), 64);
        tx = direction(keys.subarray(0, 32));
        rx = direction(keys.subarray(32));
        step = "identity";
        return rpc({
          version: 2, type: "auth-init", ticket: options.ticket, clientPublicKey: options.identity.publicKeyPem,
          clientNonce: clientNonce, signature: C.b64url(ed25519.sign(transcript(""), options.identity.secretKey))
        });
      }
      var record = rx.open(data), header = record[0];
      if (header === PING) return write(new Uint8Array([PONG]));
      if (header === PONG || header === ACK) return;
      unacknowledged += record.length;
      if (unacknowledged >= ACK_BYTES) {
        var u = unacknowledged;
        unacknowledged = 0;
        write(new Uint8Array([ACK, u >>> 24, u >>> 16, u >>> 8, u]));
      }
      /* Events and other channels are not for us; our answers are far too short to be split. */
      if (header === RPC_TEXT) onRpc(JSON.parse(C.fromUtf8(record.subarray(1))));
    });
  }

  try { startSignal(); } catch (e) { finish("no_socket"); }
}

function newIdentity(store) {
  var secret = C.randomBytes(store, 32);
  return { secretKey: secret, publicKeyPem: toPem(ed25519.getPublicKey(secret)) };
}

module.exports = { fetchHostKey: fetchHostKey, newIdentity: newIdentity };
