/*
 * Primitives for the OpenBot watch relay (ECDSA/ECDH P-256, HKDF-SHA256, AES-256-GCM).
 * Pure JS: PebbleKit JS on iOS is a bare JavaScriptCore context, with no WebCrypto.
 */
var EC = require("elliptic").ec;
var AES = require("@stablelib/aes").AES;
var GCM = require("@stablelib/gcm").GCM;
var sha256lib = require("@stablelib/sha256");
var hmac = require("@stablelib/hmac").hmac;
var HKDF = require("@stablelib/hkdf").HKDF;

var SHA256 = sha256lib.SHA256;
var curve = new EC("p256");

function utf8(str) {
  var s = unescape(encodeURIComponent(str));
  var out = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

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
  var mix = "next|" + Date.now() + "|" + Math.random() + "|" + (sys ? hex(sys) : "");
  var next = hmac(SHA256, unhex(state), utf8(mix));
  store.setItem(RNG_KEY, hex(next));
  if (store.getItem(RNG_KEY) !== hex(next)) throw new Error("no_entropy");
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
    var key = curve.keyFromPrivate(hex(d), "hex");
    var priv = key.getPrivate();
    if (!priv.isZero() && priv.cmp(curve.n) < 0) {
      return { privateKey: hex(d), publicKey: b64url(new Uint8Array(key.getPublic(false, "array"))) };
    }
  }
}

/* ECDSA P-256 / SHA-256, IEEE P1363 (r||s, 64 bytes). The nonce is deterministic (RFC 6979). */
function sign(privateKeyHex, message) {
  var sig = curve.keyFromPrivate(privateKeyHex, "hex").sign(Array.prototype.slice.call(sha256(utf8(message))));
  return b64url(new Uint8Array(sig.r.toArray("be", 32).concat(sig.s.toArray("be", 32))));
}

/* The same envelope as OpenBot's sealHostGrant (packages/contracts/src/host-grant.ts). */
function seal(store, recipientKey, info, aad, plaintext) {
  var raw = unb64url(recipientKey);
  if (raw.length !== 65 || raw[0] !== 4) throw new Error("invalid_host_key");
  var recipient = curve.keyFromPublic(Array.prototype.slice.call(raw));
  if (!recipient.validate().result) throw new Error("invalid_host_key");
  var pair = newKeyPair(store);
  var ephemeral = curve.keyFromPrivate(pair.privateKey, "hex");
  var shared = new Uint8Array(ephemeral.derive(recipient.getPublic()).toArray("be", 32));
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

/* A server key is an uncompressed P-256 point that really lies on the curve. */
function validPublicKey(text) {
  try {
    var raw = unb64url(text);
    return raw.length === 65 && raw[0] === 4 && curve.keyFromPublic(Array.prototype.slice.call(raw)).validate().result === true;
  } catch (e) {
    return false;
  }
}

/* HKDF-SHA256 without salt. */
function hkdf(secret, info, length) {
  return new HKDF(SHA256, secret, undefined, info).expand(length);
}

module.exports = {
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
