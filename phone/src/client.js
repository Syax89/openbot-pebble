/*
 * OpenBot client for the official watch relay (docs/architecture/watch-relay.md in openbot-hub/openbot).
 *
 * Sign in with email + code, keep only a watch session (limited token + signing key), then talk to
 * the user's server through Signal with end-to-end encrypted requests. The account token is used
 * once to create the watch session and is never stored.
 */
var C = require("./crypto");
var HK = require("./host-key");
var createVault = require("./vault");

/* Build-time constants (see build.sh). */
var AUTH_URL = __AUTH_URL__;
const TEST_BUILD = __TEST_BUILD__;
var BUILT_IN_KEY = __HOST_WATCH_KEY__;  /* empty in the public build */

var CREDS_KEY = "openbot.creds";
var DEVICE_KEY = "openbot.device";
var HOST_KEY = "openbot.hostKey";
var TICKET_MARGIN_MS = 60000;
var HTTP_TIMEOUT_MS = 25000;
var DAY_MS = 86400000;

function fail(code, status) {
  return { code: code, status: status || 0 };
}

/* vault keeps the session (vault.js). socketFactory(url) opens a WebSocket; without it the server key must be typed by hand. */
function createClient(store, vault, xhrFactory, language, socketFactory) {
  var tickets = {};

  /* Key of one server: the one it gave us at sign-in, else the one typed in the settings. */
  function hostKey(hostId) {
    var creds = loadCreds(), i;
    for (i = 0; creds && i < creds.hosts.length; i++) {
      if (creds.hosts[i].watchKey && (!hostId || creds.hosts[i].id === hostId)) return creds.hosts[i].watchKey;
    }
    return store.getItem(HOST_KEY) || BUILT_IN_KEY || "";
  }

  /* Public key of the user's own server, typed in the settings. Returns false when it is not a key. */
  function setHostKey(text) {
    var m = /(^|[^A-Za-z0-9_-])(B[A-Za-z0-9_-]{86})(?![A-Za-z0-9_-])/.exec(String(text));
    if (!m || !C.validPublicKey(m[2])) return false;
    store.setItem(HOST_KEY, m[2]);
    /* A key typed by hand wins over the ones we got; look again for the server that opens our requests. */
    var creds = loadCreds();
    if (creds) {
      for (var i = 0; i < creds.hosts.length; i++) delete creds.hosts[i].watchKey;
      if (creds.hosts.length > 1) creds.hostId = null;
      saveCreds(creds);
    }
    return true;
  }

  function http(method, url, bearer, body, cb) {
    var xhr = xhrFactory();
    var done = false;
    var timer = setTimeout(function () {
      finish(fail("network"));
      try { xhr.abort(); } catch (e) {}
    }, HTTP_TIMEOUT_MS);
    function finish(err, status, json) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      cb(err, status, json);
    }
    xhr.onload = function () {
      var json = null;
      try { json = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch (e) {}
      if (!xhr.status) return finish(fail("network"));
      finish(null, xhr.status, json);
    };
    xhr.onerror = function () { finish(fail("network")); };
    try {
      xhr.open(method, url, true);
      if (bearer) xhr.setRequestHeader("Authorization", "Bearer " + bearer);
      if (body !== null) xhr.setRequestHeader("Content-Type", "application/json");
      xhr.send(body === null ? null : JSON.stringify(body));
    } catch (e) {
      finish(fail("network"));
    }
  }

  function loadCreds() {
    try {
      var c = JSON.parse(vault.get() || "null");
      if (c && c.expiresAt && Date.now() > c.expiresAt + DAY_MS) { dropSession(); return null; }  /* a day of grace for a wrong clock */
      if (c && c.watchSessionId && c.token && c.privateKey && c.hosts && c.hosts.length) return c;
    } catch (e) {}
    return null;
  }

  function saveCreds(c) {
    vault.set(JSON.stringify(c));
  }

  /* An ended session is of no use to us, but its token and private key do not belong on the phone any more. */
  function dropSession() {
    vault.remove();
    tickets = {};
  }

  function clear() {
    vault.forget();
    store.removeItem(HOST_KEY);  /* the next account may use another server */
    tickets = {};
  }

  function apiError(status, json) {
    var code = json && json.error && json.error.code;
    return { code: typeof code === "string" ? code : "server", status: status };
  }

  function startEmail(email, cb) {
    http("POST", AUTH_URL + "/v1/auth/email/start", null, { email: email }, function (err, status, json) {
      if (err) return cb(err);
      if (status !== 200 || !json || typeof json.challengeId !== "string") return cb(apiError(status, json));
      cb(null, json.challengeId);
    });
  }

  function verifyCode(challengeId, code, cb) {
    var deviceId, pair;
    try {
      deviceId = store.getItem(DEVICE_KEY);
      if (!deviceId) {
        deviceId = C.uuid4(store);
        store.setItem(DEVICE_KEY, deviceId);
      }
      /* Made before the code is spent: if the generator cannot work, the code stays valid. */
      pair = C.newKeyPair(store);
    } catch (e) {
      return cb(fail("no_entropy"));
    }
    /* The key for the session comes first too: without the watch there is nowhere safe to put it. */
    vault.prepare(function (code2) {
      if (code2) return cb(fail(code2));
      verifyWith(deviceId, pair, challengeId, code, cb);
    });
  }

  function verifyWith(deviceId, pair, challengeId, code, cb) {
    var body = { challengeId: challengeId, code: code, deviceId: deviceId, deviceName: "Pebble Time 2", platform: "unknown" };
    http("POST", AUTH_URL + "/v1/mobile-auth/email/verify", null, body, function (err, status, json) {
      if (err) return cb(err);
      if (status !== 200 || !json || typeof json.sessionToken !== "string") return cb(apiError(status, json));
      var account = json.sessionToken;
      /* On any failure below, end the account session that was just opened. */
      function abandon(e) {
        http("DELETE", AUTH_URL + "/v1/mobile-auth/session", account, null, function () { cb(e); });
      }
      http("GET", AUTH_URL + "/v2/remote/hosts", account, null, function (err2, status2, list) {
        if (err2) return abandon(err2);
        if (status2 !== 200 || !list || !list.hosts) return abandon(apiError(status2, list));
        var hosts = [];
        for (var i = 0; i < list.hosts.length; i++) {
          var h = list.hosts[i];
          if (h && typeof h.hostId === "string") hosts.push({ id: h.hostId, name: String(h.name || ""), publicKey: typeof h.devicePublicKey === "string" ? h.devicePublicKey : "" });
        }
        if (!hosts.length) return abandon(fail("no_server"));
        http("POST", AUTH_URL + "/v2/remote/watch/sessions", account, { publicKey: pair.publicKey }, function (err3, status3, grant) {
          if (err3) return abandon(err3);
          if ((status3 !== 201 && status3 !== 200) || !grant || typeof grant.token !== "string" || typeof grant.watchSessionId !== "string") {
            return abandon(apiError(status3, grant));
          }
          tickets = {};
          saveCreds({
            watchSessionId: grant.watchSessionId,
            token: grant.token,
            expiresAt: grant.expiresAt,
            privateKey: pair.privateKey,
            hosts: hosts,
            hostId: hosts.length === 1 ? hosts[0].id : null
          });
          collectKeys(account, hosts, cb);
          account = null;
        });
      });
    });
  }

  /*
   * Ask every server for its watch key, all at once. The sign-in is already good: a server that does
   * not answer only means that its key has to be typed (cb gets the reason and the step when no server answered).
   */
  function collectKeys(account, hosts, cb) {
    var left = hosts.length, got = false, reason = null, where = null;
    function one(host) {
      askKey(account, host, function (code, key, step) {
        if (key) {
          got = true;
          var creds = loadCreds();
          for (var i = 0; creds && i < creds.hosts.length; i++) if (creds.hosts[i].id === host.id) creds.hosts[i].watchKey = key;
          if (creds) saveCreds(creds);
        } else if (code) { reason = code; where = step || "account"; }
        if (--left === 0) cb(null, got ? null : reason || "no_key", got ? null : where);
      });
    }
    hosts.forEach(one);
  }

  function askKey(account, host, cb) {
    if (!socketFactory || !host.publicKey) return cb("no_socket");
    var identity;
    try { identity = HK.newIdentity(store); } catch (e) { return cb("no_entropy"); }
    http("POST", AUTH_URL + "/v2/remote/sessions/", account, { hostId: host.id, clientPublicKey: identity.publicKeyPem }, function (err, status, json) {
      if (err) return cb(err.code);
      if ((status !== 201 && status !== 200) || !json || typeof json.sessionId !== "string") return cb(apiError(status, json).code);
      var session = AUTH_URL + "/v2/remote/sessions/" + encodeURIComponent(json.sessionId);
      function end(code, key, step) {
        http("POST", session + "/end", account, null, function () {});
        cb(code, key, step);
      }
      function connect(t) {
        var ok = t && typeof t.ticket === "string" && relayUrl(t.signalUrl) && /\/v1\/signal$/.test(t.signalUrl) && /^wss?:/.test(t.signalUrl);
        if (!ok) return end("invalid");
        HK.fetchHostKey({
          store: store, socket: socketFactory, host: host, identity: identity,
          sessionId: json.sessionId, ticket: t.ticket, signalUrl: t.signalUrl
        }, end);
      }
      if (json.sessionTicket) return connect(json.sessionTicket);
      http("POST", session + "/ticket", account, { clientPublicKey: identity.publicKeyPem }, function (err2, status2, ticket) {
        if (err2 || status2 !== 200) return end(err2 ? err2.code : apiError(status2, ticket).code);
        connect(ticket);
      });
    });
  }

  /* The relay address comes from the account service. Only OpenBot's own domain is accepted. */
  function relayUrl(signalUrl) {
    var m = /^(wss|https|ws|http):\/\/([a-z0-9.-]+)(:[0-9]+)?(\/|$)/.exec(String(signalUrl));
    if (!m) return null;
    var secure = m[1] === "wss" || m[1] === "https";
    var host = m[2];
    if (__TEST_BUILD__ && host === "127.0.0.1") return (secure ? "https://" : "http://") + host + (m[3] || "") + "/v1/watch/request";
    if (!secure || !/(^|\.)openbot\.run$/.test(host)) return null;
    return "https://" + host + (m[3] || "") + "/v1/watch/request";
  }

  function ticketId(jwt) {
    try {
      var parts = jwt.split(".");
      if (parts.length !== 3) return null;
      var jti = JSON.parse(C.fromUtf8(C.unb64url(parts[1]))).jti;
      return typeof jti === "string" && jti ? jti : null;
    } catch (e) {
      return null;
    }
  }

  function getTicket(creds, hostId, cb) {
    var cached = tickets[hostId];
    if (cached && cached.expiresAt - Date.now() > TICKET_MARGIN_MS) return cb(null, cached);
    var ts = Date.now();
    var body = {
      hostId: hostId,
      ts: ts,
      proof: C.sign(creds.privateKey, JSON.stringify(["openbot-watch-ticket-v1", creds.watchSessionId, hostId, ts]))
    };
    http("POST", AUTH_URL + "/v2/remote/watch/ticket", creds.token, body, function (err, status, json) {
      if (err) return cb(err);
      /* Any 401 here (ended, revoked, or a proof that no longer matches) means: sign in again. */
      if (status === 401) {
        var now = loadCreds();  /* the user may have signed in again meanwhile */
        if (apiError(status, json).code === "watch_session_ended" && now && now.watchSessionId === creds.watchSessionId) dropSession();
        return cb(fail("session_ended", 401));
      }
      if (status === 400 && json && json.error && json.error.code === "watch_clock_skew") return cb(fail("clock", 400));
      if (status === 429) return cb(fail("rate_limited", 429));
      if (status !== 200 || !json || typeof json.ticket !== "string") return cb(apiError(status, json));
      var jti = ticketId(json.ticket);
      var url = relayUrl(json.signalUrl);
      if (!jti || !url) return cb(fail("invalid"));
      var t = { jwt: json.ticket, jti: jti, url: url, expiresAt: Number(json.expiresAt) };
      tickets[hostId] = t;
      cb(null, t);
    });
  }

  function relayOnce(creds, hostId, command, cb) {
    getTicket(creds, hostId, function (err, ticket) {
      if (err) return cb(err);
      var id, responseKey, sealed, ts, proof;
      try {
        id = C.b64url(C.randomBytes(store, 16));
        responseKey = C.b64url(C.randomBytes(store, 32));
        ts = Date.now();
        var plaintext = { id: id, ts: ts, responseKey: responseKey, command: JSON.stringify(command) };
        sealed = C.seal(store, hostKey(hostId), "openbot-watch-request-v1", hostId + "\n" + ticket.jti, JSON.stringify(plaintext));
        var digest = C.b64url(C.sha256(C.utf8(sealed)));
        proof = C.sign(creds.privateKey, JSON.stringify(["openbot-watch-request-v1", hostId, ticket.jti, digest, ts]));
      } catch (e) {
        return cb(fail(e && e.message === "no_entropy" ? "no_entropy" : "invalid"));
      }
      http("POST", ticket.url, ticket.jwt, { v: 1, ts: ts, sealed: sealed, proof: proof }, function (err2, status, json) {
        if (err2) return cb(err2);
        if (status !== 200) {
          if (status === 401 || status === 403) delete tickets[hostId];
          if (status === 503) return cb(fail(json && json.error === "waking" ? "waking" : "host_offline", 503));
          if (status === 504) return cb(fail("timeout", 504));
          if (status === 429) return cb(fail("rate_limited", 429));
          if (status === 401) return cb(fail("unauthorized", 401));
          if (status === 403) return cb(fail("forbidden", 403));
          return cb(fail("relay", status));
        }
        var result;
        try {
          if (!json || json.v !== 1) throw new Error("invalid_reply");
          result = JSON.parse(C.openReply(responseKey, id, json.sealed));
        } catch (e) {
          return cb(fail("invalid"));
        }
        if (!result || result.ok !== true) {
          return cb({ code: "command", status: 200, reason: result && result.error, message: result && result.message ? String(result.message) : "" });
        }
        var snapshot = null;
        if (result.snapshot) {
          try { snapshot = JSON.parse(result.snapshot); } catch (e) { return cb(fail("invalid")); }
        }
        cb(null, snapshot);
      });
    });
  }

  function relay(creds, hostId, command, cb) {
    relayOnce(creds, hostId, command, function (err, snapshot) {
      /* A 401 is refused before the host runs the command, so one retry with a new ticket is safe. */
      if (err && err.code === "unauthorized") return relayOnce(creds, hostId, command, cb);
      cb(err, snapshot);
    });
  }

  function refresh(cb) {
    var creds = loadCreds();
    if (!creds) return cb(fail("signed_out"));
    if (!hostKey()) return cb(fail("no_key"));
    var command = { type: "refresh", language: language || "en" };
    if (creds.hostId) return relay(creds, creds.hostId, command, cb);
    /* Several servers on the account: the right one is the one that can open the request. */
    var i = 0, best = null;
    function next() {
      if (i >= creds.hosts.length) return cb(best || fail("no_server"));
      var id = creds.hosts[i++].id;
      relay(creds, id, command, function (err, snapshot) {
        if (!err) {
          creds.hostId = id;
          saveCreds(creds);
          return cb(null, snapshot);
        }
        if (err.code === "session_ended" || err.code === "network") return cb(err);
        if (!best || err.code === "host_offline" || err.code === "waking") best = err;
        next();
      });
    }
    next();
  }

  function send(agentId, text, messageId, cb) {
    var creds = loadCreds();
    if (!creds) return cb(fail("signed_out"));
    if (!hostKey()) return cb(fail("no_key"));
    if (!creds.hostId) return cb(fail("no_server"));
    relay(creds, creds.hostId, { type: "send", serverId: creds.hostId, agentId: agentId, text: text, messageId: messageId }, cb);
  }

  return {
    startEmail: startEmail,
    verifyCode: verifyCode,
    refresh: refresh,
    send: send,
    clear: clear,
    hostKey: hostKey,
    setHostKey: setHostKey,
    creds: loadCreds
  };
}

module.exports = { createClient: createClient, createVault: createVault, CREDS_KEY: CREDS_KEY, TEST_BUILD: TEST_BUILD };
