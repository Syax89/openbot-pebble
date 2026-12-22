/*
 * Keeps the session encrypted on the phone. The key lives on the watch, which hands it over each time
 * Wink opens; here it is held in memory only. A copy of the phone's storage (a backup, another phone)
 * is useless without the watch. docs/security.md says what this does not cover.
 *
 * send(text) sends one KEY message to the watch: "?" asks for the key, 43 characters store a new one,
 * "-" forgets it. To the first two the watch answers with the key it now holds, or with nothing in it.
 */
var C = require("./crypto");

var MARK = "v1.";
var AAD = C.utf8("wink-vault-v1");
var KEY = /^[A-Za-z0-9_-]{43}$/;
var WAIT_MS = 2000;
var TRIES = 3;

function createVault(store, name, send) {
  var key = null;       /* 32 bytes, once the watch has given them */
  var refused = false;  /* the watch answered, but its key does not open what is stored */
  var seen = null, plain = null;  /* the last stored text that was opened */
  var waiting = [];
  var jobs = [], tries = 0, timer = null;

  /* ---- one question to the watch at a time ---- */

  function talk(text, cb) {
    jobs.push({ text: text, cb: cb });
    if (jobs.length === 1) { tries = 0; again(); }
  }
  function again() {
    if (++tries > TRIES) return end(null);
    timer = setTimeout(again, WAIT_MS);
    send(jobs[0].text);
  }
  function end(answer) {
    clearTimeout(timer);
    var job = jobs.shift();
    if (jobs.length) { tries = 0; again(); }
    job.cb(answer);
  }
  /* The watch's answer. While a new key is being stored, only that same key counts. */
  function take(answer) {
    if (jobs.length && (jobs[0].text === "?" || jobs[0].text === answer)) end(String(answer));
  }

  /* ---- what is stored ---- */

  function sealed(text) { return text !== null && text.substr(0, MARK.length) === MARK; }

  function unseal(withKey, text) {
    if (text === seen) return plain;
    try {
      var out = C.open(withKey, C.unb64url(text.substr(MARK.length)), AAD);
      if (out !== null) { seen = text; plain = out; }
      return out;
    } catch (e) { return null; }
  }

  /* Up to 5.6.1 the session was stored as it is: still read, until prepare() has a key for it. */
  function get() {
    var text = store.getItem(name);
    if (!sealed(text)) return text;
    return key ? unseal(key, text) : null;
  }

  function set(text) {
    if (key) return store.setItem(name, MARK + C.b64url(C.close(store, key, text, AAD)));
    /* Never write a new session in clear; only keep an old one up to date. */
    var old = store.getItem(name);
    if (old === null || sealed(old)) throw new Error("locked");
    store.setItem(name, text);
  }

  function remove() {
    store.removeItem(name);
    seen = plain = null;
  }

  /* Something is stored and the watch has not been heard yet. */
  function locked() { return !key && !refused && sealed(store.getItem(name)); }

  /* Everything that waits for the key shares one question. */
  function open(cb) {
    if (!locked()) return cb(null);
    waiting.push(cb);
    if (waiting.length > 1) return;
    talk("?", function (answer) {
      var code = null, k = answer !== null && KEY.test(answer) ? C.unb64url(answer) : null;
      if (key) code = null;  /* a sign-in came first */
      else if (answer === null) code = "no_watch";
      else if (k && unseal(k, store.getItem(name) || "") !== null) { key = k; C.mixIn(k); }
      else refused = true;
      var all = waiting;
      waiting = [];
      all.forEach(function (f) { f(code); });
    });
  }

  /* Makes sure there is a key that the watch has really stored, and encrypts an older session with it. */
  function prepare(cb) {
    if (key) return cb(null);
    var fresh;
    try { fresh = C.randomBytes(store, 32); } catch (e) { return cb("no_entropy"); }
    talk(C.b64url(fresh), function (answer) {
      if (answer === null) return cb("no_watch");
      var text = get();
      key = fresh;
      C.mixIn(fresh);
      if (text !== null) set(text);
      cb(null);
    });
  }

  function forget() {
    clearTimeout(timer);
    jobs = [];
    waiting = [];
    key = null;
    refused = false;
    remove();
    send("-");
  }

  return { take: take, get: get, set: set, remove: remove, locked: locked, open: open, prepare: prepare, forget: forget };
}

module.exports = createVault;
