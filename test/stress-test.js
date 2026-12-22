/* Days of bad luck in a few seconds: the real phone code with a watch that loses messages, a network that
   drops and an OpenBot that answers anything. Time is simulated.
   Run: node test/stress-test.js   (SEED=n repeats a run, ROUNDS=n makes it longer) */
const Module = require("module"), path = require("path"), assert = require("assert"), crypto = require("crypto");
const INDEX = path.join(__dirname, "../phone/src/index.js"), ROUNDS = +process.env.ROUNDS || 400;
const first = +process.env.SEED || crypto.randomInt(1, 2 ** 30);
let seed; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; }, pick = (a) => a[rnd(a.length)];
const ok = (n) => console.log("  ok   " + n);

/* ---- simulated time ---- */
let now = 1.8e12, nextId = 1, timers = new Map();
Date.now = () => now;
global.setTimeout = (f, ms) => { timers.set(nextId, { at: now + (ms || 0), f }); return nextId++; };
global.clearTimeout = (id) => { timers.delete(id); };
function run(ms) {
  const end = now + ms;
  for (;;) {
    let id = 0, best = null;
    for (const [k, t] of timers) if (t.at <= end && (!best || t.at < best.at)) { best = t; id = k; }
    if (!best) break;
    timers.delete(id); now = Math.max(now, best.at); best.f();
  }
  now = end;
}

/* ---- the world ---- */
let picked, gaveUp = 0, on, store, world, screen, sends, handled, silent, brokenBy;
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
global.XMLHttpRequest = function () {};
global.Pebble = {
  openURL() {}, addEventListener: (n, f) => { on[n] = f; },
  sendAppMessage(m, yes, no) {
    const luck = world.watch === "good" ? 0 : rnd(10);
    if (luck === 9) return setTimeout(no, 10000);
    if (luck === 8) return setTimeout(no, 5);
    if (luck === 7) return;  /* the Pebble app never answers */
    setTimeout(() => {
      arrive(m); yes();
      if (luck === 6) yes();
    }, 50);
  },
};
function arrive(m) {
  assert.ok(Buffer.byteLength(JSON.stringify(m)) < 2560 + 200, "a message too long for the watch");
  if (m.AGENTS && picked && !m.AGENTS.split("\n").some((l) => l.split("\t")[1] === picked)) picked = "";
  if (m.STATE === undefined || (picked && m.ID && m.ID !== picked)) return;  /* as main.c does */
  screen = { state: m.STATE, text: m.TEXT, status: m.STATUS, at: now };
  if (m.STATE === 3 || m.STATE === 5) handled.push(m.TEXT);
}
const waits = [null, { kind: "approval" }, { kind: "phone", reason: "takeover", text: null }, { kind: "question", questions: [] }, { kind: "question", questions: [null] },
  { kind: "question", questions: [{ question: "Rosso o blu?", options: ["Rosso", "Blu"] }] }, "boh"];
function snapshot() {
  if (world.net === "good") return { state: "ready", agents: world.bots.map((b) => ({ ...b })) };
  switch (rnd(12)) {
    case 0: return null;
    case 1: return { state: "locked", text: {} };
    case 2: return { state: "signedOut" };
    case 3: return { state: "ready" };
    case 4: return { state: "ready", agents: [null, 7, {}, { id: "" }, { id: "x".repeat(150), name: "lungo" }, ...world.bots.map((b) => ({ ...b }))] };
    default: return { state: "ready", agents: world.bots.map((b) => ({ ...b })) };
  }
}
const CODES = ["network", "timeout", "host_offline", "waking", "relay", "rate_limited", "invalid", "server", "clock", "forbidden"];
const failure = () => (rnd(8) === 0 ? { code: "command", reason: pick(["timeout", "failed", "asleep", "inactive"]), message: "" } : { code: pick(CODES), status: pick([400, 500, 503]) });
const client = {
  creds: () => ({}), hostKey: () => "k", clear() {}, setHostKey: () => true,
  refresh(cb) { setTimeout(() => (world.net === "bad" && rnd(3) === 0 ? cb(failure()) : cb(null, snapshot())), world.net === "good" ? 300 : pick([50, 900, 25000])); },
  send(id, text, mid, cb) {
    sends.push({ id, text });
    setTimeout(() => {
      const lost = world.net === "bad" && rnd(3) === 0;
      const b = world.bots.find((x) => x.id === id);
      if (b && !lost) { b.state = "working"; b.due = now + pick([2000, 20000, 200000]); }
      cb(lost || (world.net === "bad" && rnd(6) === 0) ? failure() : null, null);
    }, 400);
  },
};
const load = Module._load;
Module._load = function (name, ...rest) {
  if (name === "./client") return { CREDS_KEY: "openbot.creds", createClient: () => client, createVault: () => ({ locked: () => false, open: (cb) => cb(null), prepare() {}, take() {} }) };
  if (name === "./crypto") return Object.assign({}, load.call(this, name, ...rest), { uuid4: () => "u" });
  return load.call(this, name, ...rest);
};
function openWink() { timers = new Map(); on = {}; delete require.cache[INDEX]; require(INDEX); screen = { state: 2, at: now }; picked = ""; on.ready(); }
/* What the watch does by itself: a Bot picked is on screen at once, and nothing can be said or picked while it waits. */
function command(p) {
  if (screen.state === 2) return false;
  if (p.CMD === 3) { picked = p.TEXT; screen = { state: 1, at: now }; } else { if (!picked) delete p.ID; screen = { state: 2, at: now }; }
  on.appmessage({ payload: p });
  return true;
}
let count = 0;
function live(ms) {  /* the Bots work while time goes by */
  for (const end = now + ms; now < end;) {
    run(500);
    for (const b of world.bots) if (b.state === "working" && now > b.due) {
      if (world.net === "bad" && rnd(4) === 0) { b.state = "waiting"; b.wait = pick(waits); b.due = now + 30000; }
      else { b.state = "idle"; b.reply = "risposta " + ++count; b.updatedAt = now; }
    } else if (b.state === "waiting" && now > b.due) { b.state = "working"; b.wait = null; b.due = now + 5000; }
    if (screen.state === 2) silent = Math.max(silent, now - screen.at);
    if (screen.state === 2 && now - screen.at > 110000) { gaveUp++; screen = { state: 4, at: now }; }  /* the watch's own limit */
  }
}
const newBots = () => ["a", "b", "c"].map((id) => ({ id, name: "Bot " + id, state: "idle", reply: "vecchia " + id, updatedAt: 1, wait: null }));

try {
  /* Every way of waiting reaches the watch as a question. */
  handled = [];
  for (const w of waits) {
    seed = 1; store = {}; sends = []; world = { watch: "good", net: "good", bots: newBots() };
    world.bots[0].state = "waiting"; world.bots[0].wait = w; world.bots[0].due = Infinity;
    openWink(); run(3000);
    assert.equal(screen.state, 5, "waiting: " + JSON.stringify(w)); assert.ok(screen.text.length > 10);
  }
  assert.ok(handled.some((x) => x.includes("Rosso") && x.includes("- Blu")));
  ok("a Bot that waits for you is shown, whatever it asks");

  /* An answer the watch never got is not lost. */
  store = {}; handled = []; sends = []; world = { watch: "good", net: "good", bots: newBots() };
  openWink(); live(3000);
  command({ CMD: 2, TEXT: "ciao", ID: picked }); live(1500);
  world.bots[0].due = now; const realSend = Pebble.sendAppMessage;
  Pebble.sendAppMessage = (m, yes, no) => setTimeout(no, 5); live(15000); Pebble.sendAppMessage = realSend;
  assert.ok(!handled.includes(world.bots[0].reply));
  openWink(); live(3000); assert.ok(handled.includes(world.bots[0].reply));
  openWink(); live(3000); assert.equal(screen.state, 1);
  ok("an answer that did not reach the watch is shown at the next start, once");

  /* The full list, with long names. */
  store = {}; world = { watch: "good", net: "good", bots: Array.from({ length: 30 }, (_, i) => ({ id: "agent-" + String(i).padStart(30, "0") + "-" + "x".repeat(40), name: "é".repeat(60), state: "idle", reply: null })) };
  let list; const before = Pebble.sendAppMessage;
  Pebble.sendAppMessage = (m, yes, no) => { if (m.AGENTS) list = m.AGENTS; before(m, yes, no); };
  openWink(); live(3000); Pebble.sendAppMessage = before;
  assert.equal(list.split("\n").length, 20); assert.ok(Buffer.byteLength(list) <= 2300, "list of " + Buffer.byteLength(list));
  ok("twenty Bots with long names fit in one message");

  /* Bad luck. */
  silent = 0;
  let asked = 0;
  for (let round = 0; round < ROUNDS; round++) {
    seed = brokenBy = first + round; store = {}; handled = []; sends = []; world = { watch: "bad", net: "bad", bots: newBots() };
    openWink();
    const said = [];
    for (let i = 0; i < 12; i++) {
      live(pick([200, 3000, 40000, 200000]));
      const id = pick(["a", "b", "c"]);
      switch (rnd(7)) {
        case 0: command({ CMD: 1, ID: id }); break;
        case 1: command({ CMD: 3, TEXT: id }); break;
        case 2: openWink(); break;
        case 3: world.bots = newBots().filter(() => rnd(3)); break;
        case 4: on.webviewclosed({ response: JSON.stringify({ action: "settings", light: pick([0, 20, 5]), style: pick([0, 4, 9]) }) }); break;
        default: { const text = "m" + ++asked; const to = picked; if (command({ CMD: 2, TEXT: text, ID: to })) said.push(text + "@" + to); }
      }
    }
    for (const s of sends) assert.ok(said.includes(s.text + "@" + s.id) || said.includes(s.text + "@"), "a message went to another Bot");
    assert.equal(new Set(sends.map((s) => s.text)).size, sends.length, "a message was sent twice");
    /* Things settle: Wink must settle too, without a press. */
    world.watch = world.net = "good"; if (!world.bots.length) world.bots = newBots();
    live(20 * 60000);
    assert.notEqual(screen.state, 2, "stuck on a waiting screen");
    /* And work again. */
    command({ CMD: 1, ID: picked }); live(300000); command({ CMD: 3, TEXT: world.bots[0].id }); live(300000);
    assert.ok(command({ CMD: 2, TEXT: "fine", ID: picked }), "cannot speak"); live(400000);
    assert.equal(sends.filter((s) => s.text === "fine").length, 1); assert.ok(handled.includes(world.bots[0].reply), "the answer after the storm");
  }
  ok(ROUNDS + " storms, " + asked + " messages: never sent twice, never to another Bot, never stuck");
  console.log("  longest time without a word while waiting: " + Math.round(silent / 1000) + " s, given up by the watch " + gaveUp + " times (seed " + first + ")");
} catch (e) { console.error("  FAIL seed " + brokenBy, e); process.exit(1); }
