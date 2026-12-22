/* Phone side of changing Bot, with a fake watch and a fake OpenBot. Run: node test/select-test.js */
const Module = require("module"), path = require("path"), assert = require("assert");
const real = Module._load, sent = [], on = {}, store = {};
let refreshes = 0, sends = [], failWith = null;
const bots = ["a", "b", "c", "d"].map((id) => ({ id, name: "Bot " + id, state: "idle", reply: "vecchia " + id, updatedAt: 1 }));
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
global.XMLHttpRequest = function () {};
global.Pebble = { addEventListener: (n, f) => { on[n] = f; }, sendAppMessage: (m, ok) => {
  if (m.KEY && m.KEY !== "?") setTimeout(() => on.appmessage({ payload: { CMD: 4, KEY: m.KEY } }), 10);  /* a watch that stores the key */
  else sent.push(m); setTimeout(ok, 5);
}, openURL() {} };
Module._load = function (name, ...rest) {
  if (name === "./client") return { CREDS_KEY: "openbot.creds", createVault: real.call(this, "./vault", ...rest), createClient: () => ({
    creds: () => ({}), hostKey: () => "k", clear() {},
    refresh: (cb) => { refreshes++; setTimeout(() => (failWith ? cb(failWith) : cb(null, { state: "ready", agents: bots.map((b) => ({ ...b })) })), 30); },
    send: (id, text, mid, cb) => { sends.push(id); setTimeout(cb, 10); },
  }) };
  if (name === "./crypto") return Object.assign({}, real.call(this, name, ...rest), { uuid4: () => "u", addEntropy() {} });
  return real.call(this, name, ...rest);
};
const INDEX = path.join(__dirname, "../phone/src/index.js");
require(INDEX);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const watch = (p) => on.appmessage({ payload: p });
const reset = () => { sent.length = 0; refreshes = 0; sends = []; };
const ok = (n) => console.log("  ok   " + n);
(async () => {
  on.ready(); await wait(120); reset();
  for (const id of ["b", "c", "d", "a", "b", "c"]) { watch({ CMD: 3, TEXT: id }); await wait(100); }
  await wait(800);
  assert.equal(refreshes, 1); assert.deepEqual(sent, []); ok("six quick changes: one request, no message to the watch");
  reset(); bots[1].reply = "nuova"; bots[1].updatedAt = 2;
  watch({ CMD: 3, TEXT: "b" }); await wait(800);
  assert.equal(sent.length, 1); assert.equal(sent[0].STATE, 3); assert.equal(sent[0].ID, "b"); ok("a new answer still arrives, with its Bot's ID");
  reset(); watch({ CMD: 3, TEXT: "c" }); watch({ CMD: 2, TEXT: "ciao", ID: "d" }); await wait(300);
  assert.deepEqual(sends, ["d"]); ok("a message goes to the Bot it names, not to the last one selected");
  reset(); failWith = { code: "network" }; watch({ CMD: 3, TEXT: "a" }); await wait(800);
  assert.deepEqual(sent, []); ok("no internet while changing Bot: silence, no error screen"); failWith = null;
  reset(); bots[2].state = "working"; watch({ CMD: 3, TEXT: "c" }); await wait(800);
  assert.deepEqual(sent, []); ok("a Bot at work does not take over Home");
  reset(); watch({ CMD: 3, TEXT: "zzz" }); await wait(50);
  assert.equal(sent[0].STATE, 4); assert.ok(!("ID" in sent[0])); ok("a Bot that is gone is reported");
  assert.ok(!JSON.stringify(store).includes("nuova") && !JSON.stringify(store).includes("vecchia")); ok("no answer is stored on the phone, only fingerprints");
  store["openbot.seenReplies"] = JSON.stringify({ a: "1\nvecchia a" }); on.ready(); await wait(120);
  assert.ok(!store["openbot.seenReplies"].includes("vecchia")); ok("answers kept by older versions are removed");
  /* The session is locked: the key is asked first, and what the user does meanwhile is not lost. */
  await wait(900); reset(); store["openbot.creds"] = "v1.AAAA"; bots[2].state = "idle";
  delete require.cache[INDEX]; require(INDEX);  /* Wink opened again */
  on.ready(); await wait(60);
  assert.deepEqual(sent, [{ KEY: "?" }]); assert.equal(refreshes, 0); ok("a locked session: the watch is asked first, nothing else happens");
  watch({ CMD: 2, TEXT: "ciao", ID: "d" }); await wait(60); assert.deepEqual(sends, []);
  watch({ CMD: 4, KEY: "" }); await wait(400);
  assert.deepEqual(sends, ["d"]); ok("a message said meanwhile goes out once, when the watch has answered");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
