/*
 * PebbleKit JS side of the OpenBot watch app: runs inside the Pebble app on the phone.
 * It never logs messages, emails, codes or tokens.
 */
var C = require("./crypto");
var OB = require("./client");
var configUrl = require("./config-page");

/* Keep in sync with the enums in src/c/main.c. */
var STATE = { SETUP: 0, READY: 1, BUSY: 2, REPLY: 3, ERROR: 4, ASKING: 5 };
var CMD = { HELLO: 1, SEND: 2, SELECT: 3 };

var AGENT_KEY = "openbot.agent";
var LOGIN_KEY = "openbot.login";
var SEEN_KEY = "openbot.seenReplies";
var TEXT_BYTES_LIMIT = 1600;
var AGENT_LIST_LIMIT = 20;

var store = localStorage;
var client = OB.createClient(store, function () { return new XMLHttpRequest(); });

var SETTINGS_KEY = "openbot.settings";
var LIGHT_CHOICES = [0, 20, 60, 180];

/* Light while waiting: seconds the backlight is held on (0 = leave it to the watch). The
   backlight is always neutral white; there is no per-Bot colour. */
function loadSettings() {
  var s = { light: 60 };
  try {
    var r = JSON.parse(store.getItem(SETTINGS_KEY) || "null");
    if (r && LIGHT_CHOICES.indexOf(r.light) >= 0) s.light = r.light;
  } catch (e) {}
  return s;
}

function sendSettings() {
  var s = loadSettings();
  toWatch({ LIGHT: s.light });
}

var agents = [];
var missingAgent = false;
var agent = loadAgent();
var generation = 0;
var pollTimer = null;
var peekTimer = null;
var PEEK_DELAY = 600;

function loadAgent() {
  try {
    var a = JSON.parse(store.getItem(AGENT_KEY) || "null");
    if (a && a.id && a.name) return a;
  } catch (e) {}
  return null;
}

function saveAgent(a) {
  agent = { id: a.id, name: a.name };
  store.setItem(AGENT_KEY, JSON.stringify(agent));
}

/* Last reply already shown on the watch, per Bot: a reply that arrived while the app was
   closed is shown on the next open (the 15-minute message promises exactly that). */
function replyKey(reply, updatedAt) {
  return String(updatedAt || "") + "\n" + String(reply || "");
}
function seenReplies() {
  try { return JSON.parse(store.getItem(SEEN_KEY) || "{}") || {}; } catch (e) { return {}; }
}
function markSeen(a, reply, updatedAt) {
  if (!a || !reply) return;
  try { var m = seenReplies(); m[a.id] = replyKey(reply, updatedAt); store.setItem(SEEN_KEY, JSON.stringify(m)); } catch (e) {}
}
function hasUnseenReply(a, reply, updatedAt) {
  if (!a || !reply) return false;
  try {
    var m = seenReplies();
    return !Object.prototype.hasOwnProperty.call(m, a.id) || m[a.id] !== replyKey(reply, updatedAt);
  } catch (e) { return false; }
}

/* ---- messages to the watch: one in flight, newest state wins ---- */

var outbox = [];
var sending = false;

function pump() {
  if (sending || !outbox.length) return;
  sending = true;
  var item = outbox[0];
  Pebble.sendAppMessage(item.msg, function () {
    outbox.shift();
    sending = false;
    pump();
  }, function () {
    sending = false;
    if (++item.tries > 4) outbox.shift();
    setTimeout(pump, 400);
  });
}

function toWatch(msg) {
  outbox.push({ msg: msg, tries: 0 });
  pump();
}

/* Pebble's system fonts cover Latin text only, and no markdown. */
function watchText(text) {
  var s = String(text || "");
  s = s.replace(/\x60\x60\x60[a-z]*\n?/g, "").replace(/\x60/g, "");
  s = s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1");
  s = s.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/__([^_]+)__/g, "$1");
  s = s.replace(/^#{1,6}\s+/gm, "").replace(/^\s*[*]\s+/gm, "- ");
  s = s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
  s = s.replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/[\u2022\u25cf]/g, "-");
  s = s.replace(/\u2192/g, "->").replace(/\u2713|\u2705/g, "ok").replace(/\u20ac/g, "EUR");
  s = s.replace(/[^\n\x20-\x7e\u00a0-\u00ff]/g, "");
  s = s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/^\s+|\s+$/g, "");
  var bytes = 0, i = 0;
  for (; i < s.length; i++) {
    bytes += s.charCodeAt(i) < 0x80 ? 1 : 2;
    if (bytes > TEXT_BYTES_LIMIT) return s.substr(0, i) + "...\n(continua su OpenBot)";
  }
  return s;
}

/* A Bot look (0-3) that stays the same for an agent: Angelina is the lilac square, the others come from the id. */
function botOf(a) {
  if (!a) return 0;
  if (String(a.name).toLowerCase() === "angelina") return 0;
  var h = 0x811c9dc5, id = String(a.id), i;
  for (i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h % 4;
}

function show(state, status, text) {
  var msg = { STATE: state, STATUS: status, AGENT: watchText(agent ? agent.name : "OpenBot").substr(0, 28), BOT: botOf(agent) };
  if (agent) msg.ID = agent.id;
  if (text !== undefined) msg.TEXT = text;
  toWatch(msg);
}

var LOGIN_HELP = "Apri le impostazioni di OpenBot nell'app Pebble, accedi e premi Ricontrolla.";
var ERRORS = {
  signed_out: LOGIN_HELP,
  session_ended: LOGIN_HELP,
  network: "Niente internet.",
  host_offline: "Server non risponde.",
  waking: "Server in avvio.",
  timeout: "OpenBot non risponde.",
  rate_limited: "Troppe richieste. Attendi.",
  clock: "L'ora dell'orologio o del telefono non è giusta.",
  forbidden: "Accesso non consentito.",
  no_server: "Server non trovato.",
  no_entropy: LOGIN_HELP,
  invalid: "Risposta non valida."
};

function errorText(err) {
  if (err.code === "command") return err.message || "OpenBot ha rifiutato il messaggio.";
  return ERRORS[err.code] || "OpenBot ha risposto con un errore (" + (err.status || err.code) + ").";
}

function showError(err) {
  if (err.code === "signed_out" || err.code === "session_ended" || err.code === "no_entropy") {
    return show(STATE.SETUP, "Serve l'accesso", errorText(err));
  }
  if (err.code === "command" && /non c'è più/.test(err.message || "")) {
    if (agents.length > 0) return show(STATE.ERROR, "Scegli Bot", "Il Bot scelto non c'è più.\nScegline un altro dalla lista.");
    return show(STATE.ERROR, "Ricontrolla", "Nessun Bot disponibile.\nApri OpenBot sul telefono, crea o collega un Bot, poi premi Ricontrolla.");
  }
  show(STATE.ERROR, "Ricontrolla", errorText(err));
}

/* ---- agents ---- */

function takeAgents(snapshot) {
  if (!snapshot || snapshot.state !== "ready" || !snapshot.agents) return null;
  var list = [], i;
  for (i = 0; i < snapshot.agents.length; i++) {
    var a = snapshot.agents[i];
    if (a && typeof a.id === "string" && typeof a.name === "string") list.push(a);
  }
  list = list.slice(0, AGENT_LIST_LIMIT);
  var current = null;
  missingAgent = false;
  if (agent) {
    for (i = 0; i < snapshot.agents.length; i++) if (snapshot.agents[i].id === agent.id) current = snapshot.agents[i];
    /* The chosen agent is gone: never fall back to another one in silence. */
    if (!current) missingAgent = true;
  } else {
    for (i = 0; i < snapshot.agents.length; i++) {
      if (String(snapshot.agents[i].name).toLowerCase() === "angelina") { current = snapshot.agents[i]; break; }
    }
    if (!current) current = list[0] || null;
    if (current) saveAgent(current);
  }
  if (current && current.name !== agent.name) saveAgent(current);
  /* The watch list is short: keep the agent in use in it even when it would be cut. */
  if (current) {
    var inList = false;
    for (i = 0; i < list.length; i++) if (list[i].id === current.id) inList = true;
    if (!inList) list[list.length - 1] = current;
  }
  var changed = list.length !== agents.length;
  for (i = 0; !changed && i < list.length; i++) changed = list[i].id !== agents[i].id || list[i].name !== agents[i].name;
  agents = [];
  for (i = 0; i < list.length; i++) agents.push({ id: list[i].id, name: list[i].name });
  /* First run after login/install: the agent's old last reply is history, not a new reply.
     Store it as already seen so it is not shown with a vibration on the very first open. */
  if (store.getItem(SEEN_KEY) === null) {
    var seen = {};
    for (i = 0; i < snapshot.agents.length; i++) {
      var sa = snapshot.agents[i];
      if (sa && typeof sa.id === "string" && sa.reply) seen[sa.id] = replyKey(sa.reply, sa.updatedAt);
    }
    try { store.setItem(SEEN_KEY, JSON.stringify(seen)); } catch (e) {}
  }
  if (changed || takeAgents.resend) {
    takeAgents.resend = false;
    var names = [], index = 0;
    for (i = 0; i < agents.length; i++) {
      names.push((watchText(agents[i].name).replace(/[\n\t]/g, " ").substr(0, 28) || "Agente") + "\t" + agents[i].id + "\t" + botOf(agents[i]));
      if (agent && agents[i].id === agent.id) index = i;
    }
    toWatch({ AGENTS: names.join("\n"), INDEX: index });
  }
  return current;
}

function askingText(wait) {
  if (wait && wait.kind === "question" && wait.questions && wait.questions.length) {
    var q = wait.questions[0], t = q.question || q.header || "";
    if (q.options && q.options.length) t += "\n- " + q.options.join("\n- ");
    return watchText(t + "\n\n(Rispondi da OpenBot sul telefono.)");
  }
  if (wait && wait.kind === "approval") return "Ti chiede un'approvazione. Aprila da OpenBot sul telefono.";
  return "Ha bisogno di te. Apri OpenBot sul telefono.";
}

/* ---- conversation ---- */

function stopPolling() {
  generation++;
  if (peekTimer !== null) clearTimeout(peekTimer);
  peekTimer = null;
  if (pollTimer !== null) clearTimeout(pollTimer);
  pollTimer = null;
}

function showIdle(a) {
  if (!a) {
    if (agents.length > 0) return show(STATE.ERROR, "Scegli Bot", "Il Bot scelto non c'è più.\nScegline un altro dalla lista.");
    return show(STATE.ERROR, "Ricontrolla", "Nessun Bot disponibile.\nApri OpenBot sul telefono, crea o collega un Bot, poi premi Ricontrolla.");
  }
  if (a.state === "waiting") return show(STATE.ASKING, "Aspetta te", askingText(a.wait));
  show(STATE.READY, "Premi per parlare", "");
}

function hello() {
  stopPolling();
  var mine = generation;
  if (!client.creds()) return showError({ code: "signed_out" });
  sendSettings();
  show(STATE.BUSY, "Mi collego");
  takeAgents.resend = true;
  client.refresh(function (err, snapshot) {
    if (mine !== generation) return;
    if (err) return showError(err);
    var a = takeAgents(snapshot);
    if (a && a.state === "working") return watchReply(mine, { reply: a.reply, updatedAt: a.updatedAt }, Date.now(), true, "");
    if (a && a.state !== "waiting" && a.reply && hasUnseenReply(agent, a.reply, a.updatedAt)) {
      markSeen(agent, a.reply, a.updatedAt);
      return show(STATE.REPLY, "Premi per parlare", watchText(a.reply) || "(Risposta senza testo: guardala su OpenBot.)");
    }
    showIdle(a);
  });
}

/* The watch names the Bot of every command: follow it before doing anything else.
   Returns false when that Bot is no longer there. */
function follow(id) {
  if (!id || (agent && agent.id === id)) return true;
  for (var i = 0; i < agents.length; i++) if (agents[i].id === id) { saveAgent(agents[i]); return true; }
  if (agents.length > 0) return false;
  saveAgent({ id: id, name: agent ? agent.name : "OpenBot" });  /* list not loaded yet: the next refresh checks it */
  return true;
}

function botGone() {
  /* No ID here: the watch must show this whatever Bot it is on. */
  toWatch({ STATE: STATE.ERROR, STATUS: "Scegli Bot", TEXT: "Quel Bot non c'è più.\nScegline un altro dalla lista." });
}

/* A Bot was picked on the watch, which already shows it. Look in silence for a question or a new
   answer: one request when the scrolling stops, and no message at all if there is nothing new. */
function peek() {
  stopPolling();
  var mine = generation;
  peekTimer = setTimeout(function () {
    peekTimer = null;
    if (!client.creds()) return showError({ code: "signed_out" });
    client.refresh(function (err, snapshot) {
      if (mine !== generation) return;
      if (err) {
        if (err.code === "signed_out" || err.code === "session_ended") showError(err);
        return;  /* anything else shows up when the user speaks */
      }
      var a = takeAgents(snapshot);
      if (!a) return showIdle(a);
      if (a.state === "waiting") return showIdle(a);
      if (a.state === "working") return watchReply(mine, { reply: a.reply, updatedAt: a.updatedAt }, Date.now(), true, "", true);
      if (a.reply && hasUnseenReply(agent, a.reply, a.updatedAt)) {
        markSeen(agent, a.reply, a.updatedAt);
        show(STATE.REPLY, "Premi per parlare", watchText(a.reply) || "(Risposta senza testo: guardala su OpenBot.)");
      }
    });
  }, PEEK_DELAY);
}

function say(text) {
  stopPolling();
  var mine = generation;
  var said = "Tu: " + watchText(text);
  if (!client.creds()) return showError({ code: "signed_out" });
  show(STATE.BUSY, "Invio", said);
  client.refresh(function (err, before) {
    if (mine !== generation) return;
    if (err) {
      if (err.code === "signed_out" || err.code === "session_ended" || err.code === "no_entropy") return showError(err);
      return show(STATE.ERROR, "Riprova", "Non inviato.\n" + errorText(err));
    }
    var base = takeAgents(before);
    if (!base || !agent) {
      if (agents.length > 0) return show(STATE.ERROR, "Scegli Bot", "Il Bot scelto non c'è più.\nScegline un altro dalla lista.");
      return show(STATE.ERROR, "Ricontrolla", "Nessun Bot disponibile.\nApri OpenBot sul telefono, crea o collega un Bot, poi premi Ricontrolla.");
    }
    var target = agent.id, messageId;
    try { messageId = C.uuid4(store); } catch (e) { return showError({ code: "no_entropy" }); }
    client.send(target, text, messageId, function (err2) {
      if (mine !== generation) return;
      if (err2) {
        if (err2.code === "signed_out" || err2.code === "session_ended" || err2.code === "no_entropy") return showError(err2);
        /* No automatic retry: after a timeout the server may have got the message already, and
           sending it twice could repeat an action. The user decides. */
        var unsure = err2.code === "network" || err2.code === "timeout";
        if (unsure) return show(STATE.ERROR, "Torna al Bot", "Forse non inviato.\nControlla su OpenBot prima di riprovare.\n\n" + errorText(err2));
        return show(STATE.ERROR, "Riprova", "Non inviato.\n" + errorText(err2));
      }
      watchReply(mine, { reply: base.reply, updatedAt: base.updatedAt }, Date.now(), false, said);
    });
  });
}

/* quiet: the user is on Home, so only a question or an answer may change the screen. */
function watchReply(mine, base, since, sawWork, said, quiet) {
  var shownReply = null, shownStatus = "", settledAt = 0, errors = 0, lastBeat = Date.now();
  function status(text) {
    if (quiet || text === shownStatus) return;
    shownStatus = text;
    if (said) { show(STATE.BUSY, text, said); said = ""; } else show(STATE.BUSY, text);
  }
  status("Sta pensando");
  function later() {
    var elapsed = Date.now() - since;
    var wait = elapsed < 30000 ? 2500 : elapsed < 120000 ? 4500 : 9000;
    pollTimer = setTimeout(tick, wait);
  }
  function tick() {
    client.refresh(function (err, snapshot) {
      if (mine !== generation) return;
      /* The watch gives up on a silent phone after 90 s, so say "still here" while working. */
      if (shownStatus && Date.now() - lastBeat > 30000) {
        lastBeat = Date.now();
        toWatch({ STATE: STATE.BUSY, STATUS: shownStatus, BOT: botOf(agent) });
      }
      if (err) {
        if (err.code === "session_ended" || err.code === "signed_out" || (++errors >= 6 && !quiet)) return showError(err);
        if (errors >= 6) return;
        return later();
      }
      errors = 0;
      takeAgents(snapshot);
      var a = null;
      for (var i = 0; i < snapshot.agents.length; i++) if (agent && snapshot.agents[i].id === agent.id) a = snapshot.agents[i];
      if (!a) {
        if (agents.length > 0) return show(STATE.ERROR, "Scegli Bot", "Il Bot scelto non c'è più.\nScegline un altro dalla lista.");
        return show(STATE.ERROR, "Ricontrolla", "Nessun Bot disponibile.\nApri OpenBot sul telefono, crea o collega un Bot, poi premi Ricontrolla.");
      }
      var now = Date.now();
      if (a.state === "waiting") {
        var q = askingText(a.wait);
        if (q !== shownReply) { shownReply = q; shownStatus = ""; show(STATE.ASKING, "Aspetta te", q); }
        settledAt = 0;
      } else if (a.state === "working") {
        sawWork = true;
        settledAt = 0;
        if (shownReply === null) status("Sta lavorando"); else status("Continua a lavorare");
      } else {
        var fresh = a.reply && (a.reply !== base.reply || (sawWork && a.updatedAt !== base.updatedAt));
        if (fresh && a.reply !== shownReply) {
          shownReply = a.reply;
          shownStatus = "";
          settledAt = now;
          markSeen(agent, a.reply, a.updatedAt);
          show(STATE.REPLY, "Premi per parlare", watchText(a.reply) || "(Risposta senza testo: guardala su OpenBot.)");
        } else if (shownReply !== null) {
          if (!settledAt) settledAt = now;
          if (shownStatus) { shownStatus = ""; show(STATE.READY, "Premi per parlare"); }
        }
      }
      /* Keep listening a little after a reply: agents often send a second message. */
      if (settledAt && now - settledAt > 90000) return;
      if (now - since > 15 * 60000) {
        if (shownReply === null && !quiet) show(STATE.READY, "Premi per parlare", "Ci sta mettendo un po'. Riapri l'app più tardi: trovi qui la risposta.");
        return;
      }
      later();
    });
  }
  later();
}

/* ---- settings page ---- */

var notice = "";

function loginState() {
  try { return JSON.parse(store.getItem(LOGIN_KEY) || "null") || {}; } catch (e) { return {}; }
}

function pageState() {
  var login = loginState();
  var signedIn = !!client.creds();
  var st = loadSettings();
  return { signedIn: signedIn, light: st.light, email: login.email || "", step: !signedIn && login.challengeId ? "code" : "email", message: notice };
}

var LOGIN_ERRORS = {
  invalid_email: "Questa email non sembra giusta.",
  invalid_sign_in_code: "Codice sbagliato. Riprova.",
  sign_in_code_expired: "Il codice è scaduto. Ricomincia.",
  too_many_code_attempts: "Troppi tentativi. Ricomincia tra qualche minuto.",
  code_recently_sent: "Ti ho appena mandato un codice. Aspetta un minuto.",
  company_sign_in_required: "Questa email entra con l'accesso aziendale, che qui non è supportato.",
  rate_limited: "Troppi tentativi. Aspetta qualche minuto."
};

function loginError(err) {
  return LOGIN_ERRORS[err.code] || errorText(err);
}

function configAction(m, done) {
  notice = "";
  if (!m || typeof m !== "object") return done();
  if (m.seed) C.addEntropy(store, m.seed);
  var login = loginState();
  if (m.action === "start" && typeof m.email === "string") {
    var email = m.email.replace(/^\s+|\s+$/g, "");
    return client.startEmail(email, function (err, challengeId) {
      if (err) notice = loginError(err);
      else {
        store.setItem(LOGIN_KEY, JSON.stringify({ email: email, challengeId: challengeId }));
        notice = "Codice inviato: guarda la posta.";
      }
      done();
    });
  }
  if (m.action === "verify" && typeof m.code === "string" && login.challengeId) {
    return client.verifyCode(login.challengeId, m.code.replace(/\s+/g, ""), function (err) {
      if (err) notice = loginError(err);
      else {
        store.setItem(LOGIN_KEY, JSON.stringify({ email: login.email }));
        notice = "";
        hello();
      }
      done();
    });
  }
  if (m.action === "settings") {
    var cur = loadSettings();
    if (LIGHT_CHOICES.indexOf(m.light) >= 0) cur.light = m.light;
    store.setItem(SETTINGS_KEY, JSON.stringify(cur));
    sendSettings();
    notice = "Salvato.";
    return done();
  }
  if (m.action === "reset" || m.action === "logout") {
    stopPolling();
    if (m.action === "logout") {
      client.clear();
      store.removeItem(SEEN_KEY);
      agents = [];
      agent = null;
      store.removeItem(AGENT_KEY);
      showError({ code: "signed_out" });
      notice = "Sei uscito da questo orologio. L'accesso resta valido sui server OpenBot finché non fai un nuovo accesso da qui o togli «Pebble Time 2» dai dispositivi collegati in OpenBot.";
    }
    store.removeItem(LOGIN_KEY);
  }
  done();
}

/* ---- events ---- */

Pebble.addEventListener("ready", function () {
  hello();
});

Pebble.addEventListener("appmessage", function (e) {
  var p = e.payload || {};
  if (p.CMD === CMD.SELECT) return follow(String(p.TEXT || "")) ? peek() : botGone();
  if (!follow(p.ID ? String(p.ID) : "")) return botGone();
  if (p.CMD === CMD.HELLO) return hello();
  if (p.CMD === CMD.SEND && p.TEXT) return say(String(p.TEXT));
});

Pebble.addEventListener("configmessage", function (e) {
  configAction(e.data, function () {
    e.respond({ state: pageState() });
  });
});

Pebble.addEventListener("showConfiguration", function () {
  Pebble.openURL(configUrl(pageState()));
});

Pebble.addEventListener("webviewclosed", function (e) {
  var raw = e && e.response;
  if (!raw || raw === "CANCELLED") return;
  var m = null;
  try { m = JSON.parse(raw); } catch (x) {
    try { m = JSON.parse(decodeURIComponent(raw)); } catch (y) { return; }
  }
  if (!m || m.action === "done") return;
  configAction(m, function () {
    /* Classic flow: the page is closed, so the outcome is told on the watch. */
    if (client.creds()) return;
    var login = loginState();
    show(STATE.SETUP, "Serve l'accesso", login.challengeId
      ? (notice || "Codice inviato.") + "\nRiapri le impostazioni e scrivi il codice."
      : notice || ERRORS.signed_out);
  });
});
