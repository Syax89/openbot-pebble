/* Wrong, broken and hostile answers: Wink must refuse them, answer once and keep nothing.
   Run: node test/broken-test.js   (SEED=n repeats a run, ROUNDS=n makes it longer) */
const crypto = require("crypto"), assert = require("assert");
global.__AUTH_URL__ = "https://api.openbot.run"; global.__TEST_BUILD__ = false; global.__HOST_WATCH_KEY__ = "";
const C = require("../phone/src/crypto"), OB = require("../phone/src/client"), HK = require("../phone/src/host-key");
const ROUNDS = +process.env.ROUNDS || 1500;
let seed = +process.env.SEED || crypto.randomInt(1, 2 ** 31);
console.log("  seed " + seed);
const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const pick = (a) => a[rnd(a.length)];
const ok = (n) => console.log("  ok   " + n);
const NAME = OB.CREDS_KEY, SECRET = "TOKEN-" + "s".repeat(30);
process.on("uncaughtException", (e) => { console.error("  FAIL an answer made the code throw:", e); process.exit(1); });

function newStore() {
  const m = new Map([["openbot.rng", crypto.randomBytes(32).toString("hex")]]);
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
}
/* watch: { key, mute, change } */
function newVault(store, watch) {
  const v = OB.createVault(store, NAME, (text) => {
    if (watch.mute) return;
    if (text === "-") { watch.key = ""; return; }
    if (text !== "?" && !watch.full) watch.key = text;
    setImmediate(() => v.take(watch.key));
  });
  return v;
}
const run = (f) => new Promise((r) => f((...a) => r(a)));
const later = () => new Promise((r) => setImmediate(r));
const JUNK = [null, undefined, true, 0, -1, 1e999, "", "x", "B" + "A".repeat(86), [], {}, [null], "__proto__", "\u0000", "é".repeat(50), "wss://evil.example/v1/signal", "https://api.openbot.run.evil.example/x"];
/* Changes one random place of a JSON value. */
function breakIt(value) {
  if (value === null || typeof value !== "object" || rnd(6) === 0) return pick(JUNK);
  const copy = Array.isArray(value) ? value.slice() : { ...value }, keys = Object.keys(copy);
  if (!keys.length) return pick(JUNK);
  const k = pick(keys);
  if (rnd(4) === 0) delete copy[k]; else copy[k] = breakIt(copy[k]);
  return copy;
}
function breakText(text) {
  const b = Buffer.from(text);
  if (rnd(3) === 0) return b.subarray(0, rnd(b.length)).toString("latin1");
  b[rnd(b.length)] ^= 1 + rnd(255);
  return b.toString("latin1");
}

async function vault() {
  const store = newStore(), watch = { key: "" };
  let v = newVault(store, watch);
  assert.throws(() => v.set("x")); assert.equal(store.getItem(NAME), null);
  assert.equal((await run(v.prepare))[0], null);
  v.set(SECRET); assert.equal(v.get(), SECRET);
  assert.ok(![...store.m.values()].join().includes(SECRET) && ![...store.m.values()].join().includes(watch.key));
  ok("vault: the session is stored encrypted, the key only on the watch");
  const good = store.getItem(NAME);
  v = newVault(store, watch); assert.ok(v.locked() && v.get() === null);
  await run(v.open); assert.equal(v.get(), SECRET);
  const raw = C.unb64url(good.slice(3));
  for (let i = 0; i < raw.length * 8; i++) {
    const bad = raw.slice(); bad[i >> 3] ^= 1 << (i & 7);
    store.setItem(NAME, "v1." + C.b64url(bad)); assert.equal(v.get(), null);
  }
  for (let i = 0; i < raw.length; i++) { store.setItem(NAME, "v1." + C.b64url(raw.slice(0, i))); assert.equal(v.get(), null); }
  store.setItem(NAME, "v1.%%%"); assert.equal(v.get(), null);
  ok("vault: any changed bit or missing piece is refused");
  store.setItem(NAME, good);
  for (const key of ["", "x", C.b64url(crypto.randomBytes(32)), "é".repeat(43)]) {
    v = newVault(store, { key }); assert.deepEqual(await run(v.open), [null]);
    assert.ok(v.get() === null && !v.locked() && store.getItem(NAME) === good);
  }
  ok("vault: another watch, or one that was reset, opens nothing");
  assert.equal(new Set(Array.from({ length: 300 }, () => { const s = newStore(); s.setItem("openbot.rng", "ab".repeat(32)); return C.b64url(C.close(s, C.unb64url(watch.key), "a", C.utf8("")).slice(0, 12)); })).size, 300);
  ok("vault: never the same IV twice, even from a restored backup");
  const old = newStore(), w2 = { key: "" }; old.setItem(NAME, SECRET);
  v = newVault(old, w2); assert.ok(!v.locked() && v.get() === SECRET);
  await run(v.prepare); assert.ok(old.getItem(NAME).startsWith("v1.") && v.get() === SECRET);
  ok("vault: a session from 5.6 is encrypted, without a new sign-in");
  v.forget(); assert.ok(w2.key === "" && old.getItem(NAME) === null && v.get() === null);
  /* A silent watch, or one that cannot store. The waits are real: 3 tries of 2 s. */
  const s3 = newStore(), s4 = newStore(), s5 = newStore(); s5.setItem(NAME, good); s4.setItem(NAME, SECRET);
  const res = await Promise.all([run(newVault(s3, { mute: true }).prepare), run(newVault(s4, { full: true, key: "old" }).prepare), run(newVault(s5, { mute: true }).open)]);
  assert.deepEqual(res, [["no_watch"], ["no_watch"], ["no_watch"]]);
  assert.ok(s3.getItem(NAME) === null && s4.getItem(NAME) === SECRET && s5.getItem(NAME) === good);
  ok("vault: a watch that is silent or cannot store: an error, and nothing is lost");
}

/* The account service and the relay, answering well until one answer is broken. */
const hostPair = crypto.createECDH("prime256v1"); hostPair.generateKeys();
const watchKey = hostPair.getPublicKey().toString("base64url");
const HOST = "host-1", jwt = (jti) => ["e30", Buffer.from(JSON.stringify({ jti })).toString("base64url"), "s"].join(".");
function openRequest(sealed, jti) {
  const e = JSON.parse(Buffer.from(sealed, "base64url")), epk = Buffer.from(e.epk, "base64url"), ct = Buffer.from(e.ct, "base64url");
  const key = Buffer.from(crypto.hkdfSync("sha256", hostPair.computeSecret(epk), epk, "openbot-watch-request-v1", 32));
  const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(e.iv, "base64url"));
  d.setAAD(Buffer.from(HOST + "\n" + jti)); d.setAuthTag(ct.subarray(-16));
  return JSON.parse(Buffer.concat([d.update(ct.subarray(0, -16)), d.final()]));
}
function sealReply(key, id, value) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", Buffer.from(key, "base64url"), iv);
  c.setAAD(Buffer.from(id));
  return Buffer.concat([iv, c.update(JSON.stringify(value)), c.final(), c.getAuthTag()]).toString("base64url");
}
const SNAP = JSON.stringify({ state: "ready", agents: [{ id: "a", name: "Nova", state: "idle", reply: "ciao", updatedAt: 1 }] });
function answer(url, body, how) {
  if (/email\/verify$/.test(url)) return [200, { sessionToken: "ACCOUNT" }];
  if (/remote\/hosts$/.test(url)) return [200, { hosts: [{ hostId: HOST, name: "Home" }] }];
  if (/watch\/sessions$/.test(url)) return [201, { watchSessionId: "w1", token: SECRET, expiresAt: Date.now() + 1e9 }];
  if (/watch\/ticket$/.test(url)) return [200, { ticket: jwt("j1"), expiresAt: Date.now() + 6e5, signalUrl: "wss://signal.openbot.run/v1/signal" }];
  if (/watch\/request$/.test(url)) {
    const q = openRequest(body.sealed, "j1");
    let key = q.responseKey, id = q.id;
    if (how === "key") key = crypto.randomBytes(32).toString("base64url");
    if (how === "replay") id = "another-request";
    let sealed = sealReply(key, id, { ok: true, snapshot: SNAP });
    if (how === "bit") { const b = Buffer.from(sealed, "base64url"); b[rnd(b.length)] ^= 1 << rnd(8); sealed = b.toString("base64url"); }
    if (how === "cut") sealed = sealed.slice(0, rnd(sealed.length));
    return [200, { v: 1, sealed }];
  }
  return [204, null];
}
const visited = [];
function world(breakAt, how) {
  let n = 0;
  return function XHR() {
    let u; this.status = 0; this.responseText = "";
    this.open = (m, url) => { u = url; visited.push(url); }; this.setRequestHeader = () => {}; this.abort = () => {};
    this.send = (b) => {
      let [status, json] = answer(u, b && JSON.parse(b), how), text;
      if (n++ === breakAt) {
        const kind = rnd(4);
        if (kind === 0) status = pick([0, 200, 201, 301, 400, 401, 403, 404, 429, 500, 503, 504]);
        if (kind === 1) text = breakText(JSON.stringify(json) || "x"); else if (kind) json = breakIt(json);
      }
      this.status = status; this.responseText = text === undefined ? (json === null || json === undefined ? "" : JSON.stringify(json)) : text;
      setImmediate(() => { this.onload(); if (rnd(5) === 0) this.onload(); });  /* some networks report twice */
    };
  };
}
const make = (store, watch, Xhr, socket) => { const v = newVault(store, watch); return OB.createClient(store, v, () => new Xhr(), "en", socket); };

async function client() {
  let refused = 0;
  for (let i = 0; i < ROUNDS; i++) {
    const store = newStore(), watch = { key: "" }, c = make(store, watch, world(rnd(3)));
    let calls = 0;
    const [err] = await run((cb) => c.verifyCode("c", "123456", (...a) => { calls++; cb(...a); }));
    await later(); await later();
    assert.equal(calls, 1);
    if (err) { refused++; assert.ok(typeof err.code === "string" && !c.creds() && store.getItem(NAME) === null); }
    const all = [...store.m.values()].join();
    assert.ok(!all.includes("ACCOUNT") && !all.includes(SECRET));
  }
  assert.ok(refused > ROUNDS / 4);
  ok("sign-in: " + ROUNDS + " broken answers, " + refused + " refused; never a half session, never a token in clear");

  const store = newStore(), watch = { key: "" };
  let xhr = world(-1); const c = make(store, watch, function () { return new xhr(); });
  await run((cb) => c.verifyCode("c", "123456", cb)); c.setHostKey(watchKey);
  assert.equal((await run(c.refresh))[1].agents[0].reply, "ciao");
  for (const how of ["bit", "cut", "key", "replay"]) for (let i = 0; i < ROUNDS / 10; i++) {
    xhr = world(-1, how);
    const [err, snap] = await run(c.refresh);
    assert.ok(err && err.code === "invalid" && !snap, how);
  }
  ok("answers: changed, cut, under another key or for another request: all refused");
  for (let i = 0; i < ROUNDS / 3; i++) {
    const s = newStore(), d = make(s, { key: "" }, function () { return new xhr(); });
    xhr = world(-1); await run((cb) => d.verifyCode("c", "123456", cb)); d.setHostKey(watchKey);
    xhr = world(rnd(2));
    const [err, snap] = await run(d.refresh);
    assert.ok(err ? typeof err.code === "string" && !snap : snap === null || snap.agents[0].reply === "ciao");
  }
  ok("tickets and relay: " + Math.round(ROUNDS / 3) + " broken answers, no invented reply");
  assert.ok(visited.every((u) => /^https:\/\/([a-z0-9-]+\.)*openbot\.run\//.test(u)));
  ok("no broken answer sends a request outside openbot.run");
}

/* A hostile relay: it completes the key exchange with us, but it is not the user's server. */
async function impostor() {
  const x25519 = require("../phone/node_modules/@stablelib/x25519"), { ChaCha20Poly1305 } = require("../phone/node_modules/@stablelib/chacha20poly1305");
  const real = crypto.generateKeyPairSync("ed25519"), fake = crypto.generateKeyPairSync("ed25519");
  const pem = real.publicKey.export({ format: "pem", type: "spki" }).toString(), seen = {};
  const one = (mode) => new Promise((resolve) => {
    const store = newStore(), identity = HK.newIdentity(store); let calls = 0, relay, tx, rx, nt = 0, nr = 0;
    const nonce = (n) => { const b = Buffer.alloc(12); b.writeUInt32BE(n, 8); return b; };
    const options = {
      store, identity, host: { id: HOST, publicKey: pem }, sessionId: "s", ticket: "t", signalUrl: "wss://signal.openbot.run/v1/signal",
      socket(url) {
        const s = { close() {}, send(data) { setImmediate(() => (url.endsWith("/v1/signal") ? signal(s, data) : wire(s, data))); } };
        setImmediate(() => s.onopen()); return s;
      },
    };
    const give = (s, data) => s.onmessage({ data });
    function signal(s, data) {
      const m = JSON.parse(data);
      let out = m.type === "hello" ? { type: "ready", connectionId: "c", capabilities: ["team-relay-v1"] } : { type: "team-relay-grant", connectionId: "c", grant: "g" };
      give(s, mode === "signal" ? pick([breakText(JSON.stringify(out)), JSON.stringify(breakIt(out))]) : JSON.stringify(out));
      if (mode === "signal") setImmediate(() => s.onclose());
    }
    let clientKey, mine;
    function wire(s, data) {
      if (typeof data === "string") return give(s, "ready");
      data = new Uint8Array(data);
      if (!tx) {
        clientKey = data; mine = x25519.generateKeyPairFromSeed(crypto.randomBytes(32));
        const b = (k) => "team-relay-v1:" + C.b64url(k);
        const keys = C.hkdf(x25519.sharedKey(mine.secretKey, data, true), C.utf8(JSON.stringify(["openbot-team-relay-v1", "c", b(data), b(mine.publicKey)])), 64);
        rx = new ChaCha20Poly1305(keys.subarray(0, 32)); tx = new ChaCha20Poly1305(keys.subarray(32));
        if (mode === "zero") return give(s, new Uint8Array(32).buffer);
        return give(s, mine.publicKey.slice().buffer);
      }
      const frame = JSON.parse(Buffer.from(rx.open(nonce(nr++), data).subarray(1)));
      const say = (v) => { let r = tx.seal(nonce(nt++), C.concat(new Uint8Array([128]), C.utf8(typeof v === "string" ? v : JSON.stringify(v) || "null"))).slice(); if (mode === "record") r[rnd(r.length)] ^= 1; give(s, r.buffer); };
      const hostNonce = "n", b = (k) => "team-relay-v1:" + C.b64url(k);
      const text = (host) => Buffer.from(JSON.stringify(["openbot-team-v2-auth", host, "s", "t", identity.publicKeyPem, frame.clientNonce, hostNonce, b(clientKey), b(mine.publicKey)]));
      const sig = (key, host) => crypto.sign(null, text(host || HOST), key.privateKey).toString("base64url");
      const ready = { version: 2, type: "auth-ready", clientNonce: frame.clientNonce, hostNonce, signature: sig(mode === "otherHost" || mode === "good" || mode === "record" || mode === "json" ? real : fake, mode === "otherHost" ? "host-2" : HOST) };
      const confirmed = { version: 2, type: "auth-confirmed", clientNonce: frame.clientNonce, hostNonce };
      if (frame.type === "auth-init") {
        if (mode === "skip") { say(confirmed); if (!calls) say({ version: 2, type: "response", requestId: "x", result: { status: 200, body: { hostId: HOST, watchKey } } }); }
        else say(mode === "json" ? pick([breakText(JSON.stringify(ready)), breakIt({ ...ready, signature: sig(fake) })]) : ready);
        if (mode === "json") setImmediate(() => s.onclose());
      } else if (frame.type === "auth-complete") say(confirmed);
      else say({ version: 2, type: "response", requestId: frame.requestId, result: { status: 200, body: { hostId: HOST, watchKey } } });
    }
    HK.fetchHostKey(options, (code, key) => { calls++; assert.equal(calls, 1); seen[mode + ":" + code] = 1; setImmediate(() => resolve([code, key])); });
  });
  assert.deepEqual(await one("good"), [null, watchKey]);
  ok("server key: the real server is accepted");
  for (const mode of ["fakeKey", "otherHost", "skip", "zero", "record"]) {
    const [code, key] = await one(mode); assert.ok(code && !key, mode);
  }
  for (let i = 0; i < ROUNDS / 3; i++) for (const mode of ["signal", "json"]) {
    const [code, key] = await one(mode); assert.ok(mode === "signal" ? code || key === watchKey : code && !key, mode);
  }
  ok("server key: an impostor, a skipped proof and " + Math.round(ROUNDS / 3) * 2 + " broken messages give no key");
}

(async () => { await vault(); await client(); await impostor(); process.exit(0); })().catch((e) => { console.error("  FAIL", e); process.exit(1); });
