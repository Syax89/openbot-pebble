/*
 * Primitives for the OpenBot watch relay (ECDSA/ECDH P-256, HKDF-SHA256, AES-256-GCM).
 * Pure JS: PebbleKit JS on iOS is a bare JavaScriptCore context, with no WebCrypto.
 */
function utf8(str) {
  var s = unescape(encodeURIComponent(str));
  var out = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/* The curves need a TextEncoder as soon as they load, and JavaScriptCore on iOS has none. No "var": it must be the global one. */
if (typeof TextEncoder === "undefined") {
  TextEncoder = function () {};
  TextEncoder.prototype.encode = utf8;
}
var p256 = require("@noble/curves/nist").p256;
var AES = require("@stablelib/aes").AES;
var GCM = require("@stablelib/gcm").GCM;
var sha256lib = require("@stablelib/sha256");
var hmac = require("@stablelib/hmac").hmac;
var HKDF = require("@stablelib/hkdf").HKDF;

var SHA256 = sha256lib.SHA256;

function fromUtf8(bytes) {
  var s = "";
  for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return decodeURIComponent(escape(s));
}

var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function b64url(bytes) {
  var out = "";
  for (var i = 0; i < bytes.length; i += 3) {
    var a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64.charAt(a >> 2) + B64.charAt(((a & 3) << 4) | (b >> 4));
    if (i + 1 < bytes.length) out += B64.charAt(((b & 15) << 2) | (c >> 6));
    if (i + 2 < bytes.length) out += B64.charAt(c & 63);
  }
  return out;
}

function unb64url(text) {
  if (typeof text !== "string" || !/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) {
    throw new Error("invalid base64url");
  }
  var out = new Uint8Array(Math.floor((text.length * 3) / 4));
  var bits = 0, value = 0, n = 0;
  for (var i = 0; i < text.length; i++) {
    value = ((value << 6) | B64.indexOf(text.charAt(i))) & 0xfff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[n++] = (value >> bits) & 255;
    }
  }
  return out;
}

function hex(bytes) {
  var s = "";
  for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
  return s;
}

function unhex(text) {
  var out = new Uint8Array(text.length / 2);
  for (var i = 0; i < out.length; i++) out[i] = parseInt(text.substr(i * 2, 2), 16);
  return out;
}

function concat(a, b) {
  var out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function sha256(bytes) {
  return sha256lib.hash(bytes);
}

/*
 * Random generator. JavaScriptCore in the Pebble app has no crypto.getRandomValues, so the state
 * is seeded with bytes from the settings page (a WKWebView, which has a real CSPRNG) and
 * ratcheted with HMAC. The new state is stored before any output is used, so a crash cannot
 * make the same key or IV come out twice.
 */
var RNG_KEY = "openbot.rng";

var secret = "";

/* The phone's storage can be copied, and the state with it: also mix in something that is never stored there. */
function mixIn(bytes) { secret = hex(bytes); }

function systemRandom() {
  try {
    var c = typeof crypto !== "undefined" ? crypto : null;
    if (c && c.getRandomValues) return c.getRandomValues(new Uint8Array(32));
  } catch (e) {}
  return null;
}

function addEntropy(store, seedHex) {
  if (typeof seedHex !== "string" || !/^[0-9a-f]{64,256}$/.test(seedHex)) return false;
  var prev = store.getItem(RNG_KEY) || "";
  store.setItem(RNG_KEY, hex(sha256(utf8("openbot-pebble-seed|" + prev + "|" + seedHex + "|" + Date.now()))));
  return true;
}

function randomBytes(store, n) {
  var state = store.getItem(RNG_KEY);
  var sys = systemRandom();
  if (!state || !/^[0-9a-f]{64}$/.test(state)) {
    if (!sys) throw new Error("no_entropy");
    state = hex(sys);
  }
  var mix = "next|" + Date.now() + "|" + Math.random() + "|" + (sys ? hex(sys) : "") + "|" + secret;
  var next = hmac(SHA256, unhex(state), utf8(mix));
  /* What is stored does not tell what comes out below. */
  var kept = hex(hmac(SHA256, next, utf8("state")));
  store.setItem(RNG_KEY, kept);
  if (store.getItem(RNG_KEY) !== kept) throw new Error("no_entropy");
  var out = new Uint8Array(n);
  for (var off = 0, block = 0; off < n; off += 32, block++) {
    var chunk = hmac(SHA256, next, utf8("out|" + block));
    out.set(chunk.subarray(0, Math.min(32, n - off)), off);
  }
  return out;
}

function uuid4(store) {
  var b = randomBytes(store, 16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  var h = hex(b);
  return h.substr(0, 8) + "-" + h.substr(8, 4) + "-" + h.substr(12, 4) + "-" + h.substr(16, 4) + "-" + h.substr(20);
}

function newKeyPair(store) {
  for (;;) {
    var d = randomBytes(store, 32);
    if (p256.utils.isValidPrivateKey(d)) return { privateKey: hex(d), publicKey: b64url(p256.getPublicKey(d, false)) };
  }
}

/* ECDSA P-256 / SHA-256, IEEE P1363 (r||s, 64 bytes). The nonce is deterministic (RFC 6979). */
function sign(privateKeyHex, message) {
  return b64url(p256.sign(sha256(utf8(message)), unhex(privateKeyHex), { lowS: false }).toCompactRawBytes());
}

/* The same envelope as OpenBot's sealHostGrant (packages/contracts/src/host-grant.ts). */
function seal(store, recipientKey, info, aad, plaintext) {
  var raw = unb64url(recipientKey);
  if (raw.length !== 65 || raw[0] !== 4) throw new Error("invalid_host_key");
  if (!validPublicKey(recipientKey)) throw new Error("invalid_host_key");
  var pair = newKeyPair(store);
  var shared = p256.getSharedSecret(unhex(pair.privateKey), raw, true).slice(1);  /* the x coordinate */
  var epk = unb64url(pair.publicKey);
  var key = new HKDF(SHA256, shared, epk, utf8(info)).expand(32);
  var iv = randomBytes(store, 12);
  var ct = new GCM(new AES(key)).seal(iv, utf8(plaintext), utf8(aad));
  return b64url(utf8(JSON.stringify({ v: 1, epk: pair.publicKey, iv: b64url(iv), ct: b64url(ct) })));
}

function openReply(responseKey, requestId, sealed) {
  var bytes = unb64url(sealed);
  if (bytes.length <= 28) throw new Error("invalid_reply");
  var plain = new GCM(new AES(unb64url(responseKey))).open(bytes.subarray(0, 12), bytes.subarray(12), utf8(requestId));
  if (!plain) throw new Error("invalid_reply");
  return fromUtf8(plain);
}

/* AES-256-GCM under a key we keep: a new IV, then the encrypted text. open() gives null if anything was changed. */
function close(store, key, plaintext, aad) {
  var iv = randomBytes(store, 12);
  return concat(iv, new GCM(new AES(key)).seal(iv, utf8(plaintext), aad));
}

function open(key, bytes, aad) {
  if (bytes.length < 28) return null;
  var plain = new GCM(new AES(key)).open(bytes.subarray(0, 12), bytes.subarray(12), aad);
  return plain ? fromUtf8(plain) : null;
}

/* A server key is an uncompressed P-256 point that really lies on the curve. */
function validPublicKey(text) {
  try {
    var raw = unb64url(text);
    if (raw.length !== 65 || raw[0] !== 4) return false;
    p256.ProjectivePoint.fromHex(raw).assertValidity();
    return true;
  } catch (e) {
    return false;
  }
}

/* HKDF-SHA256 without salt. */
function hkdf(secret, info, length) {
  return new HKDF(SHA256, secret, undefined, info).expand(length);
}

module.exports = {
  mixIn: mixIn,
  close: close,
  open: open,
  concat: concat,
  hkdf: hkdf,
  validPublicKey: validPublicKey,
  utf8: utf8,
  fromUtf8: fromUtf8,
  b64url: b64url,
  unb64url: unb64url,
  sha256: sha256,
  addEntropy: addEntropy,
  randomBytes: randomBytes,
  uuid4: uuid4,
  newKeyPair: newKeyPair,
  sign: sign,
  seal: seal,
  openReply: openReply
};
