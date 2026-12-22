/*
 * PebbleKit JS side of the OpenBot watch app: runs inside the Pebble app on the phone.
 * It never logs messages, emails, codes or tokens.
 */
var C = require("./crypto");
var OB = require("./client");
var configUrl = require("./config-page");

/* Keep in sync with the enums in src/c/main.c. */
var STATE = { SETUP: 0, READY: 1, BUSY: 2, REPLY: 3, ERROR: 4, ASKING: 5 };
var CMD = { HELLO: 1, SEND: 2, SELECT: 3, KEY: 4 };

var AGENT_KEY = "openbot.agent";
var LOGIN_KEY = "openbot.login";
var KEY_REASON = "openbot.keyReason";
var SEEN_KEY = "openbot.seenReplies";
var TEXT_BYTES_LIMIT = 1600;
var AGENT_LIST_LIMIT = 20;

/* Italian phone, Italian app; English for everyone else. STATUS words stay Italian on the wire: they are
   codes that main.c knows and translates (status_text). */
/* The phone's language if Wink speaks it, else English. The watch gets the position: same order as LANGS in main.c. */
var LANGS = ["en", "it", "de", "fr", "es"];
var LANG = Math.max(0, LANGS.indexOf(String(typeof navigator !== "undefined" && navigator.language || "").substr(0, 2).toLowerCase()));
function t(it, en, de, fr, es) { return [en, it, de, fr, es][LANG]; }

var store = localStorage;
var vault = OB.createVault(store, OB.CREDS_KEY, function (text) { toWatch({ KEY: text }); });
var client = OB.createClient(store, vault, function () { return new XMLHttpRequest(); }, LANGS[LANG],
  typeof WebSocket === "function" || typeof WebSocket === "object" ? function (url) { return new WebSocket(url); } : null);

var SETTINGS_KEY = "openbot.settings";
var LIGHT_CHOICES = [0, 20, 60, 180];
var STYLES = 5;  /* STYLE_* in watch/src/c/figures.h */

/* Light while waiting: seconds the backlight is held on (0 = leave it to the watch). The
   backlight is always neutral white; there is no per-Bot colour. */
function loadSettings() {
  var s = { light: 60, style: 0 };
  try {
    var r = JSON.parse(store.getItem(SETTINGS_KEY) || "null");
    if (r && LIGHT_CHOICES.indexOf(r.light) >= 0) s.light = r.light;
    if (r && r.style >= 0 && r.style < STYLES && r.style % 1 === 0) s.style = r.style;
  } catch (e) {}
  return s;
}

function sendSettings() {
  var s = loadSettings();
  toWatch({ LIGHT: s.light, LANG: LANG, STYLE: s.style });
}

var agents = [];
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
/* Only a fingerprint is kept: the phone's storage is not encrypted, and an answer may be private. */
function fingerprint(text) { return C.b64url(C.sha256(C.utf8(text))); }
function replyKey(reply, updatedAt) {
  return fingerprint(String(updatedAt || "") + "\n" + String(reply || ""));
}
function seenReplies() {
  try { return JSON.parse(store.getItem(SEEN_KEY) || "{}") || {}; } catch (e) { return {}; }
}
/* Up to 5.6.0 the whole answer was kept: turn what is left into fingerprints. */
function forgetOldReplies() {
  var m = seenReplies(), id, old = false;
  for (id in m) if (!/^[A-Za-z0-9_-]{43}$/.test(m[id])) { m[id] = fingerprint(String(m[id])); old = true; }
  if (old) try { store.setItem(SEEN_KEY, JSON.stringify(m)); } catch (e) { store.removeItem(SEEN_KEY); }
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

/* ---- messages to the watch: one in flight, in order ---- */

var outbox = [];
var sending = false;
var ACK_MS = 15000;

function pump() {
  if (sending || !outbox.length) return;
  sending = true;
  var item = outbox[0], over = false;
  function end(arrived) {
    if (over) return;
    over = true;
    clearTimeout(timer);
    sending = false;
    if (arrived || ++item.tries > 4) {
      outbox.shift();
      if (arrived && item.delivered) item.delivered();
      if (!arrived && item.msg.AGENTS) takeAgents.resend = true;
      return pump();
    }
    setTimeout(pump, 400);
  }
  /* The Pebble app gives up after 10 s. If it never says so, one lost message must not stop all the others. */
  var timer = setTimeout(function () { end(false); }, ACK_MS);
  Pebble.sendAppMessage(item.msg, function () { end(true); }, function () { end(false); });
}

function toWatch(msg, delivered) {
  /* A "working" screen still in the queue is out of date as soon as a newer state follows. */
  if (msg.STATE !== undefined) for (var i = outbox.length - 1; i > 0; i--) if (outbox[i].msg.STATE === STATE.BUSY) outbox.splice(i, 1);
  outbox.push({ msg: msg, tries: 0, delivered: delivered });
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
    if (bytes > TEXT_BYTES_LIMIT) return s.substr(0, i) + "...\n" + t("(continua su OpenBot)", "(more in OpenBot)",
    "(weiter in OpenBot)",
    "(la suite dans OpenBot)",
    "(sigue en OpenBot)");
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

function show(state, status, text, delivered) {
  var msg = { STATE: state, STATUS: status, AGENT: watchText(agent ? agent.name : "Wink").substr(0, 28), BOT: botOf(agent) };
  if (agent) msg.ID = agent.id;
  if (text !== undefined) msg.TEXT = text;
  toWatch(msg, delivered);
}

/* An answer counts as seen only when the watch has it: if it never arrives, it is shown at the next start. */
function showReply(a) {
  show(STATE.REPLY, "Premi per parlare", watchText(a.reply) || NO_TEXT, function () { markSeen(a, a.reply, a.updatedAt); });
}

var LOGIN_HELP = t("Apri le impostazioni di Wink nell'app Pebble, accedi e premi Ricontrolla.",
  "Open Wink's settings in the Pebble app, sign in, then press Check again.",
    "Öffne Wink in der App Pebble, geh in die Einstellungen, melde dich an und drücke Erneut prüfen.",
    "Ouvre les réglages de Wink dans l'app Pebble, connecte-toi, puis appuie sur Vérifier.",
    "Abre los ajustes de Wink en la app Pebble, inicia sesión y pulsa Comprobar.");
var KEY_HELP = t("Manca la chiave del server. Apri le impostazioni di Wink, poi premi Ricontrolla.",
  "Server key missing. Open Wink's settings, then press Check again.",
    "Der Serverschlüssel fehlt. Öffne die Einstellungen von Wink und drücke dann Erneut prüfen.",
    "Il manque la clé du serveur. Ouvre les réglages de Wink, puis appuie sur Vérifier.",
    "Falta la clave del servidor. Abre los ajustes de Wink y pulsa Comprobar.");
var ERRORS = {
  signed_out: LOGIN_HELP,
  session_ended: LOGIN_HELP,
  no_key: KEY_HELP,
  no_watch: t("L'orologio non risponde. Apri Wink sull'orologio e riprova.", "The watch isn't responding. Open Wink on the watch and try again.",
    "Die Uhr antwortet nicht. Öffne Wink auf der Uhr und versuche es nochmal.",
    "La montre ne répond pas. Ouvre Wink sur la montre et réessaie.",
    "El reloj no responde. Abre Wink en el reloj e inténtalo de nuevo."),
  network: t("Niente internet.", "No internet.",
    "Kein Internet.",
    "Pas d'internet.",
    "Sin internet."),
  host_offline: t("Server non risponde.", "Server not responding.",
    "Server antwortet nicht.",
    "Le serveur ne répond pas.",
    "El servidor no responde."),
  waking: t("Server in avvio.", "Server starting up.",
    "Server startet gerade.",
    "Le serveur démarre.",
    "El servidor se está iniciando."),
  timeout: t("OpenBot non risponde.", "OpenBot not responding.",
    "OpenBot antwortet nicht.",
    "OpenBot ne répond pas.",
    "OpenBot no responde."),
  rate_limited: t("Troppe richieste. Attendi.", "Too many requests. Wait a bit.",
    "Zu viele Anfragen. Warte kurz.",
    "Trop de demandes. Attends un peu.",
    "Demasiadas peticiones. Espera un poco."),
  clock: t("L'ora dell'orologio o del telefono non è giusta.", "The time on your phone is wrong.",
    "Die Uhrzeit auf deinem Telefon stimmt nicht.",
    "L'heure de ton téléphone n'est pas juste.",
    "La hora de tu teléfono no es correcta."),
  forbidden: t("Accesso non consentito.", "Access denied.",
    "Zugriff verweigert.",
    "Accès refusé.",
    "Acceso denegado."),
  no_server: t("Server non trovato.", "Server not found.",
    "Server nicht gefunden.",
    "Serveur introuvable.",
    "Servidor no encontrado."),
  no_entropy: LOGIN_HELP,
  /* The server answers 400 when it cannot open a request: nearly always the wrong key. */
  relay: t("Il server non accetta la richiesta. Controlla la chiave del server.", "The server refused the request. Check the server key.",
    "Der Server hat die Anfrage abgelehnt. Prüfe den Serverschlüssel.",
    "Le serveur a refusé la demande. Vérifie la clé du serveur.",
    "El servidor ha rechazado la petición. Revisa la clave del servidor."),
  not_ready: t("OpenBot non è pronto. Aprilo sul computer.", "OpenBot isn't ready. Open it on your computer.",
    "OpenBot ist nicht bereit. Öffne es auf dem Computer.",
    "OpenBot n'est pas prêt. Ouvre-le sur l'ordinateur.",
    "OpenBot no está listo. Ábrelo en el ordenador."),
  invalid: t("Risposta non valida.", "Invalid reply.",
    "Ungültige Antwort.",
    "Réponse non valide.",
    "Respuesta no válida.")
};
var NO_BOTS = t("Nessun Bot disponibile.\nApri OpenBot sul telefono, crea o collega un Bot, poi premi Ricontrolla.",
  "No Bots found.\nCreate one in OpenBot, then press Check again.",
    "Keine Bots gefunden.\nErstelle einen in OpenBot und drücke dann Erneut prüfen.",
    "Aucun Bot trouvé.\nCrées-en un dans OpenBot, puis appuie sur Vérifier.",
    "No hay ningún Bot.\nCrea uno en OpenBot y pulsa Comprobar.");
var BOT_GONE = t("Quel Bot non c'è più.\nScegline un altro dalla lista.", "That Bot is gone.\nPick another one from the list.",
    "Diesen Bot gibt es nicht mehr.\nWähle einen anderen aus der Liste.",
    "Ce Bot n'existe plus.\nChoisis-en un autre dans la liste.",
    "Ese Bot ya no está.\nElige otro de la lista.");
var NO_TEXT = t("(Risposta senza testo: guardala su OpenBot.)", "(Answer without text: see it in OpenBot.)",
    "(Antwort ohne Text: Sieh sie dir in OpenBot an.)",
    "(Réponse sans texte : regarde-la dans OpenBot.)",
    "(Respuesta sin texto: mírala en OpenBot.)");
var NOT_SENT = t("Non inviato.\n", "Not sent.\n",
    "Nicht gesendet.\n",
    "Non envoyé.\n",
    "No enviado.\n");

function errorText(err) {
  if (err.code === "command") return err.message || t("OpenBot ha rifiutato il messaggio.", "OpenBot refused the message.",
    "OpenBot hat die Nachricht abgelehnt.",
    "OpenBot a refusé le message.",
    "OpenBot ha rechazado el mensaje.");
  return ERRORS[err.code] || t("OpenBot ha risposto con un errore (", "OpenBot replied with an error (",
    "OpenBot meldet einen Fehler (",
    "OpenBot a répondu par une erreur (",
    "OpenBot ha respondido con un error (") + (err.status || err.code) + ").";
}

/* The watch holds the key to the session: nothing starts before it has answered. */
function withWatch(then) {
  if (!vault.locked()) return then();
  vault.open(function (code) {
    if (code) return showError({ code: code });
    then();
  });
}

/* Signed in and with a server key? If not, say what is missing. */
function ready() {
  if (!client.creds()) { showError({ code: "signed_out" }); return false; }
  if (!client.hostKey()) { showError({ code: "no_key" }); return false; }
  return true;
}

function showError(err) {
  if (err.code === "signed_out" || err.code === "session_ended" || err.code === "no_entropy" || err.code === "no_key") {
    return show(STATE.SETUP, "Serve l'accesso", errorText(err));
  }
  if (err.code === "command" && err.reason === "inactive") {
    if (agents.length > 0) return botGone();
    return show(STATE.ERROR, "Ricontrolla", NO_BOTS);
  }
  show(STATE.ERROR, "Ricontrolla", errorText(err));
}

/* ---- agents ---- */

/* Every look at OpenBot goes through here, so the rest can rely on a list of Bots that makes sense.
   If something in here breaks, the watch says so instead of waiting for nothing. */
function look(cb) {
  client.refresh(function (err, snapshot) {
    try {
      if (err) return cb(err);
      if (!snapshot || snapshot.state !== "ready" || !Array.isArray(snapshot.agents)) return cb({ code: "not_ready" });
      snapshot.agents = snapshot.agents.filter(function (a) {
        /* The watch has room for 95 bytes of id: without it, it could not say which Bot it means. */
        return a && typeof a.id === "string" && a.id && a.id.length < 96 && typeof a.name === "string";
      });
      cb(null, snapshot);
    } catch (e) {
      stopPolling();
      showError({ code: "internal" });
    }
  });
}

function takeAgents(snapshot) {
  var list = snapshot.agents.slice(0, AGENT_LIST_LIMIT), i;
  var current = null;
  if (agent) {
    for (i = 0; i < snapshot.agents.length; i++) if (snapshot.agents[i].id === agent.id) current = snapshot.agents[i];
    /* If the chosen agent is gone, null: never fall back to another one in silence. */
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
      names.push((watchText(agents[i].name).replace(/[\n\t]/g, " ").substr(0, 28) || "Bot") + "\t" + agents[i].id + "\t" + botOf(agents[i]));
      if (agent && agents[i].id === agent.id) index = i;
    }
    /* The watch's inbox holds 2560 bytes. Long names give way, never the list. */
    if (C.utf8(names.join("\n")).length > 2300) names = names.map(function (line) {
      var tab = line.indexOf("\t");
      return line.substr(0, Math.min(tab, 12)) + line.substr(tab);
    });
    toWatch({ AGENTS: names.join("\n"), INDEX: index });
  }
  return current;
}

function askingText(wait) {
  if (wait && wait.kind === "question" && wait.questions && wait.questions.length) {
    var q = wait.questions[0] || {}, asked = q.question || q.header || "";
    if (q.options && q.options.length) asked += "\n- " + q.options.join("\n- ");
    return watchText(asked + "\n\n" + t("(Rispondi da OpenBot sul telefono.)", "(Answer in OpenBot on your phone.)",
    "(Antworte in OpenBot auf dem Telefon.)",
    "(Réponds dans OpenBot sur ton téléphone.)",
    "(Responde en OpenBot en tu teléfono.)"));
  }
  if (wait && wait.kind === "approval") return t("Ti chiede un'approvazione. Aprila da OpenBot sul telefono.", "Needs your approval. Open OpenBot on your phone.",
    "Braucht deine Freigabe. Öffne OpenBot auf dem Telefon.",
    "A besoin de ton accord. Ouvre OpenBot sur ton téléphone.",
    "Necesita tu aprobación. Abre OpenBot en tu teléfono.");
  return t("Ha bisogno di te. Apri OpenBot sul telefono.", "Needs you. Open OpenBot on your phone.",
    "Braucht dich. Öffne OpenBot auf dem Telefon.",
    "A besoin de toi. Ouvre OpenBot sur ton téléphone.",
    "Te necesita. Abre OpenBot en tu teléfono.");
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
    if (agents.length > 0) return botGone();
    return show(STATE.ERROR, "Ricontrolla", NO_BOTS);
  }
  if (a.state === "waiting") return show(STATE.ASKING, "Aspetta te", askingText(a.wait));
  show(STATE.READY, "Premi per parlare", "");
}

function hello() {
  stopPolling();
  var mine = generation;
  sendSettings();
  if (!ready()) return;
  show(STATE.BUSY, "Mi collego");
  takeAgents.resend = true;
  look(function (err, snapshot) {
    if (mine !== generation) return;
    if (err) return showError(err);
    var a = takeAgents(snapshot);
    if (a && a.state === "working") return watchReply(mine, { reply: a.reply, updatedAt: a.updatedAt }, Date.now(), true, "");
    if (a && a.state !== "waiting" && a.reply && hasUnseenReply(agent, a.reply, a.updatedAt)) {
      return showReply(a);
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
  toWatch({ STATE: STATE.ERROR, STATUS: "Scegli Bot", TEXT: BOT_GONE });
}

/* A Bot was picked on the watch, which already shows it. Look in silence for a question or a new
   answer: one request when the scrolling stops, and no message at all if there is nothing new. */
function peek() {
  stopPolling();
  var mine = generation;
  peekTimer = setTimeout(function () {
    peekTimer = null;
    if (!ready()) return;
    look(function (err, snapshot) {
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
        showReply(a);
      }
    });
  }, PEEK_DELAY);
}

/* Refused before OpenBot could act on the message. Anything else may have gone through. */
var SURELY_NOT_SENT = ["no_key", "no_server", "clock", "rate_limited", "unauthorized", "forbidden", "host_offline", "waking"];

function say(text) {
  stopPolling();
  var mine = generation;
  var said = t("Tu: ", "You: ",
    "Du: ",
    "Toi : ",
    "Tú: ") + watchText(text);
  if (!ready()) return;
  show(STATE.BUSY, "Invio", said);
  look(function (err, before) {
    if (mine !== generation) return;
    if (err) {
      if (err.code === "signed_out" || err.code === "session_ended" || err.code === "no_entropy") return showError(err);
      return show(STATE.ERROR, "Riprova", NOT_SENT + errorText(err));
    }
    var base = takeAgents(before);
    if (!base || !agent) {
      if (agents.length > 0) return botGone();
      return show(STATE.ERROR, "Ricontrolla", NO_BOTS);
    }
    var target = agent.id, messageId;
    try { messageId = C.uuid4(store); } catch (e) { return showError({ code: "no_entropy" }); }
    client.send(target, text, messageId, function (err2) {
      if (mine !== generation) return;
      if (err2) {
        if (err2.code === "signed_out" || err2.code === "session_ended" || err2.code === "no_entropy") return showError(err2);
        /* No automatic retry: after a timeout the server may have got the message already, and
           sending it twice could repeat an action. The user decides. */
        var unsure = err2.code === "command" ? err2.reason === "timeout" : SURELY_NOT_SENT.indexOf(err2.code) < 0 && !(err2.code === "relay" && err2.status < 500);
        if (unsure) return show(STATE.ERROR, "Torna al Bot", t("Forse non inviato.\nControlla su OpenBot prima di riprovare.\n\n", "Maybe not sent.\nCheck in OpenBot before trying again.\n\n",
    "Vielleicht nicht gesendet.\nSieh in OpenBot nach, bevor du es nochmal versuchst.\n\n",
    "Peut-être pas envoyé.\nVérifie dans OpenBot avant de réessayer.\n\n",
    "Puede que no se haya enviado.\nMira en OpenBot antes de reintentar.\n\n") + errorText(err2));
        return show(STATE.ERROR, "Riprova", NOT_SENT + errorText(err2));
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
    var wait = elapsed < 30000 ? 2500 : elapsed < 120000 ? 4500 : elapsed < 300000 ? 9000 : 15000;
    /* After an answer, only a second message may follow: look less and less often. */
    if (settledAt) wait = Math.max(3000, Math.min((Date.now() - settledAt) / 2, 20000));
    if (errors) wait = Math.max(wait, Math.min(errors * 3000, 15000));  /* a tunnel, a lift: give it time */
    pollTimer = setTimeout(tick, wait);
  }
  function tick() {
    look(function (err, snapshot) {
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
        if (agents.length > 0) return botGone();
        return show(STATE.ERROR, "Ricontrolla", NO_BOTS);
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
          showReply(a);
        } else if (shownReply !== null) {
          if (!settledAt) settledAt = now;
          if (shownStatus) { shownStatus = ""; show(STATE.READY, "Premi per parlare"); }
        }
      }
      /* Keep listening a little after a reply: agents often send a second message. */
      if (settledAt && now - settledAt > 90000) return;
      if (now - since > 15 * 60000) {
        if (shownReply === null && !quiet) show(STATE.READY, "Premi per parlare", t("Ci sta mettendo un po'. Riapri l'app più tardi: trovi qui la risposta.", "This is taking a while. Open the app later: the answer will be here.",
    "Das dauert etwas. Öffne die App später: Die Antwort steht dann hier.",
    "Ça prend du temps. Rouvre l'app plus tard : la réponse sera ici.",
    "Está tardando. Abre la app más tarde: la respuesta estará aquí."));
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
  var hasKey = !!client.hostKey();
  return { lang: LANGS[LANG], why: signedIn && !hasKey ? keyReason() : "", signedIn: signedIn, hasKey: hasKey, light: st.light, style: st.style, email: login.email || "", step: !signedIn && login.challengeId ? "code" : "email", message: notice };
}

var LOGIN_ERRORS = {
  invalid_email: t("Questa email non sembra giusta.", "That email doesn't look right.",
    "Diese E-Mail-Adresse sieht nicht richtig aus.",
    "Cette adresse e-mail ne semble pas correcte.",
    "Ese correo no parece correcto."),
  invalid_sign_in_code: t("Codice sbagliato. Riprova.", "Wrong code. Try again.",
    "Falscher Code. Versuche es nochmal.",
    "Code incorrect. Réessaie.",
    "Código incorrecto. Inténtalo de nuevo."),
  sign_in_code_expired: t("Il codice è scaduto. Ricomincia.", "The code expired. Start over.",
    "Der Code ist abgelaufen. Fang neu an.",
    "Le code a expiré. Recommence.",
    "El código ha caducado. Empieza de nuevo."),
  too_many_code_attempts: t("Troppi tentativi. Ricomincia tra qualche minuto.", "Too many attempts. Start over in a few minutes.",
    "Zu viele Versuche. Fang in ein paar Minuten neu an.",
    "Trop de tentatives. Recommence dans quelques minutes.",
    "Demasiados intentos. Empieza de nuevo en unos minutos."),
  code_recently_sent: t("Ti ho appena mandato un codice. Aspetta un minuto.", "A code was just sent. Wait a minute.",
    "Gerade wurde ein Code gesendet. Warte eine Minute.",
    "Un code vient d'être envoyé. Attends une minute.",
    "Se acaba de enviar un código. Espera un minuto."),
  company_sign_in_required: t("Questa email entra con l'accesso aziendale, che qui non è supportato.", "This email uses company sign-in, which isn't supported here.",
    "Diese E-Mail-Adresse nutzt die Firmenanmeldung. Die wird hier nicht unterstützt.",
    "Cette adresse utilise la connexion d'entreprise, qui n'est pas prise en charge ici.",
    "Este correo usa el acceso de empresa, que aquí no es compatible."),
  rate_limited: t("Troppi tentativi. Aspetta qualche minuto.", "Too many attempts. Wait a few minutes.",
    "Zu viele Versuche. Warte ein paar Minuten.",
    "Trop de tentatives. Attends quelques minutes.",
    "Demasiados intentos. Espera unos minutos.")
};
/* Signed in, but no server gave us its key. */
var KEY_REASONS = {
  host_offline: t("Accesso fatto, ma il tuo server OpenBot è spento. Accendilo, poi esci e rientra.", "Signed in, but your OpenBot server is off. Turn it on, then sign out and in again.",
    "Angemeldet, aber dein OpenBot-Server ist aus. Schalte ihn ein, melde dich ab und wieder an.",
    "Connexion réussie, mais ton serveur OpenBot est éteint. Allume-le, puis déconnecte-toi et reconnecte-toi.",
    "Sesión iniciada, pero tu servidor OpenBot está apagado. Enciéndelo, cierra la sesión y vuelve a entrar."),
  timeout: t("Accesso fatto, ma il server non ha risposto in tempo. Esci e rientra per riprovare.", "Signed in, but the server took too long. Sign out and in again to retry.",
    "Angemeldet, aber der Server hat zu lange gebraucht. Melde dich ab und wieder an, um es nochmal zu versuchen.",
    "Connexion réussie, mais le serveur a mis trop de temps. Déconnecte-toi et reconnecte-toi pour réessayer.",
    "Sesión iniciada, pero el servidor ha tardado demasiado. Cierra la sesión y vuelve a entrar para reintentar."),
  network: t("Accesso fatto, ma il collegamento è caduto. Esci e rientra per riprovare.", "Signed in, but the connection dropped. Sign out and in again to retry.",
    "Angemeldet, aber die Verbindung ist abgebrochen. Melde dich ab und wieder an, um es nochmal zu versuchen.",
    "Connexion réussie, mais la liaison a été coupée. Déconnecte-toi et reconnecte-toi pour réessayer.",
    "Sesión iniciada, pero se ha cortado la conexión. Cierra la sesión y vuelve a entrar para reintentar."),
  relay_unavailable: t("Accesso fatto, ma questo server non accetta il collegamento automatico. Aggiorna OpenBot o scrivi la chiave a mano.", "Signed in, but this server doesn't accept the automatic connection. Update OpenBot or type the key.",
    "Angemeldet, aber dieser Server nimmt die automatische Verbindung nicht an. Aktualisiere OpenBot oder gib den Schlüssel ein.",
    "Connexion réussie, mais ce serveur n'accepte pas la liaison automatique. Mets OpenBot à jour ou saisis la clé.",
    "Sesión iniciada, pero este servidor no acepta la conexión automática. Actualiza OpenBot o escribe la clave."),
  server_too_old: t("Accesso fatto, ma la tua versione di OpenBot non supporta gli orologi. Aggiornala.", "Signed in, but your OpenBot version doesn't support watches. Update it.",
    "Angemeldet, aber deine OpenBot-Version unterstützt keine Uhren. Aktualisiere sie.",
    "Connexion réussie, mais ta version d'OpenBot ne prend pas en charge les montres. Mets-la à jour.",
    "Sesión iniciada, pero tu versión de OpenBot no es compatible con relojes. Actualízala."),
  host_identity: t("Accesso fatto, ma non sono riuscito a verificare l'identità del server: mi sono fermato.", "Signed in, but the server's identity could not be verified, so I stopped.",
    "Angemeldet, aber die Identität des Servers ließ sich nicht prüfen. Deshalb habe ich abgebrochen.",
    "Connexion réussie, mais je n'ai pas pu vérifier l'identité du serveur : je me suis arrêté.",
    "Sesión iniciada, pero no he podido verificar la identidad del servidor y me he detenido.")
};
/* Kept until the key arrives, so the reason is still there when the page is opened again. */
function keyReason() {
  var parts = (store.getItem(KEY_REASON) || "").split("|"), code = parts[0];
  if (!code) return "";
  return (KEY_REASONS[code] || t("Accesso fatto, ma la chiave del server non è arrivata.", "Signed in, but the server key didn't arrive.",
    "Angemeldet, aber der Serverschlüssel ist nicht angekommen.",
    "Connexion réussie, mais la clé du serveur n'est pas arrivée.",
    "Sesión iniciada, pero la clave del servidor no ha llegado.")) +
    " [" + code + (parts[1] ? " / " + parts[1] : "") + "]";
}
var BAD_KEY = t("Questa non è una chiave valida. Copiala tutta: inizia con B ed è lunga 87 caratteri.",
  "That isn't a valid key. Copy all of it: it starts with B and is 87 characters long.",
    "Das ist kein gültiger Schlüssel. Kopiere ihn ganz: Er beginnt mit B und hat 87 Zeichen.",
    "Cette clé n'est pas valide. Copie-la en entier : elle commence par B et compte 87 caractères.",
    "Esa clave no es válida. Cópiala entera: empieza por B y tiene 87 caracteres.");

function loginError(err) {
  return LOGIN_ERRORS[err.code] || errorText(err);
}

function configAction(m, done) {
  notice = "";
  if (!m || typeof m !== "object") return done();
  if (m.seed) C.addEntropy(store, m.seed);
  var login = loginState();
  if (typeof m.key === "string" && m.key && !client.setHostKey(m.key)) {
    notice = BAD_KEY;
    return done();
  }
  if (m.action === "key") {
    if (client.creds()) hello();
    notice = t("Chiave salvata.", "Key saved.",
    "Schlüssel gespeichert.",
    "Clé enregistrée.",
    "Clave guardada.");
    return done();
  }
  if (m.action === "start" && typeof m.email === "string") {
    var email = m.email.replace(/^\s+|\s+$/g, "");
    return client.startEmail(email, function (err, challengeId) {
      if (err) notice = loginError(err);
      else {
        store.setItem(LOGIN_KEY, JSON.stringify({ email: email, challengeId: challengeId }));
        notice = t("Codice inviato: guarda la posta.", "Code sent: check your mail.",
    "Code gesendet: Sieh in deine E-Mails.",
    "Code envoyé : regarde tes e-mails.",
    "Código enviado: mira tu correo.");
      }
      done();
    });
  }
  if (m.action === "verify" && typeof m.code === "string" && login.challengeId) {
    return client.verifyCode(login.challengeId, m.code.replace(/\s+/g, ""), function (err, noKey, step) {
      if (err) notice = loginError(err);
      else {
        store.setItem(LOGIN_KEY, JSON.stringify({ email: login.email }));
        if (noKey) store.setItem(KEY_REASON, noKey + "|" + (step || ""));
        else store.removeItem(KEY_REASON);
        hello();
      }
      done();
    });
  }
  if (m.action === "settings") {
    var cur = loadSettings();
    if (LIGHT_CHOICES.indexOf(m.light) >= 0) cur.light = m.light;
    if (m.style >= 0 && m.style < STYLES && m.style % 1 === 0) cur.style = m.style;
    store.setItem(SETTINGS_KEY, JSON.stringify(cur));
    sendSettings();
    notice = t("Salvato.", "Saved.",
    "Gespeichert.",
    "Enregistré.",
    "Guardado.");
    return done();
  }
  if (m.action === "reset" || m.action === "logout") {
    stopPolling();
    if (m.action === "logout") {
      client.clear();
      store.removeItem(KEY_REASON);
      store.removeItem(SEEN_KEY);
      agents = [];
      agent = null;
      store.removeItem(AGENT_KEY);
      showError({ code: "signed_out" });
      notice = t("Sei uscito da questo orologio. L'accesso resta valido sui server OpenBot finché non fai un nuovo accesso da qui o togli «Pebble Time 2» dai dispositivi collegati in OpenBot.", "Signed out on this watch. The session stays valid on OpenBot's servers until you sign in here again or remove \"Pebble Time 2\" from the linked devices in OpenBot.",
    "Auf dieser Uhr abgemeldet. Bei OpenBot bleibt die Sitzung gültig, bis du dich hier wieder anmeldest oder „Pebble Time 2“ in OpenBot aus den verknüpften Geräten entfernst.",
    "Déconnecté sur cette montre. La session reste valide sur les serveurs d'OpenBot jusqu'à ta prochaine connexion ici, ou jusqu'à ce que tu retires « Pebble Time 2 » des appareils associés dans OpenBot.",
    "Sesión cerrada en este reloj. En los servidores de OpenBot sigue siendo válida hasta que vuelvas a entrar aquí o quites «Pebble Time 2» de los dispositivos vinculados en OpenBot.");
    }
    store.removeItem(LOGIN_KEY);
  }
  done();
}

/* ---- events ---- */

Pebble.addEventListener("ready", function () {
  forgetOldReplies();
  withWatch(hello);
  /* A session stored in clear by an older version: encrypt it now. If the watch does not answer, next time. */
  if (!vault.locked() && client.creds()) vault.prepare(function () {});
});

Pebble.addEventListener("appmessage", function (e) {
  var p = e.payload || {};
  if (p.CMD === CMD.KEY) return vault.take(String(p.KEY || ""));
  withWatch(function () { command(p); });
});

function command(p) {
  if (p.CMD === CMD.SELECT) return follow(String(p.TEXT || "")) ? peek() : botGone();
  var known = follow(p.ID ? String(p.ID) : "");
  if (p.CMD === CMD.HELLO) return hello();  /* also when the Bot is unknown: this is what brings a new list */
  if (!known) return botGone();
  if (p.CMD === CMD.SEND && p.TEXT) return say(String(p.TEXT));
}

Pebble.addEventListener("configmessage", function (e) {
  /* If the watch does not answer, the page says so and changes nothing. */
  vault.open(function (code) {
    if (code) notice = ERRORS[code];
    if (code) return e.respond({ state: pageState() });
    configAction(e.data, function () {
      e.respond({ state: pageState() });
    });
  });
});

Pebble.addEventListener("showConfiguration", function () {
  vault.open(function (code) {
    if (code) notice = ERRORS[code];
    Pebble.openURL(configUrl(pageState()));
    if (code) notice = "";
  });
});

Pebble.addEventListener("webviewclosed", function (e) {
  var raw = e && e.response;
  if (!raw || raw === "CANCELLED") return;
  var m = null;
  try { m = JSON.parse(raw); } catch (x) {
    try { m = JSON.parse(decodeURIComponent(raw)); } catch (y) { return; }
  }
  if (!m || m.action === "done") return;
  withWatch(function () { configAction(m, function () {
    /* Classic flow: the page is closed, so the outcome is told on the watch. */
    if (client.creds()) {
      if (notice && m.key) show(STATE.SETUP, "Serve l'accesso", notice);
      else if (m.action === "verify" && !client.hostKey()) show(STATE.SETUP, "Serve l'accesso", keyReason());
      return;
    }
    var login = loginState();
    show(STATE.SETUP, "Serve l'accesso", login.challengeId
      ? (notice || t("Codice inviato.", "Code sent.",
    "Code gesendet.",
    "Code envoyé.",
    "Código enviado.")) + t("\nRiapri le impostazioni e scrivi il codice.", "\nOpen the settings again and type the code.",
    "\nÖffne die Einstellungen wieder und gib den Code ein.",
    "\nRouvre les réglages et saisis le code.",
    "\nVuelve a abrir los ajustes y escribe el código.")
      : notice || ERRORS.signed_out);
  }); });
});
