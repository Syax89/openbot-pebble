  /* Inserted by test/signal-key.sh into a copy of OpenBot's scripts/signal-security-e2e.ts: it uses that
     script's helpers and its REAL Signal server. Wink's client signs in and must come out with the key. */
  {
    const { readFileSync } = await import("node:fs");
    let failures = 0;
    const check = (ok: boolean, name: string) => { console.log(`WINK ${ok ? "  ok  " : " FAIL "} ${name}`); if (!ok) failures++; };
    const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const watchKey = Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url");
    /* A bare context, like JavaScriptCore on iOS: no crypto, no TextEncoder, no Buffer. */
    const OB = new Function("crypto", "TextEncoder", "TextDecoder", "btoa", "atob", "Buffer", "require", readFileSync(process.env.WINK_CLIENT!, "utf8") + "\nreturn OB;")();
    type Mode = "ok" | "wrongHost" | "changedBinding" | "otherHostId" | "noRelay" | "offline";

    const attempt = async (mode: Mode) => {
      const hostId = randomUUID(), sessionId = randomUUID();
      const identity = generateKeyPairSync("ed25519"), other = generateKeyPairSync("ed25519");
      const pem = (mode === "wrongHost" ? other : identity).publicKey.export({ format: "pem", type: "spki" }).toString();
      const host = mode === "offline" ? null : await teamRelayPeer(hostId, "host", mode !== "noRelay");
      let ticket = "", clientKey = "", ended = false;
      const account: Record<string, (body: any) => Promise<[number, any]>> = {
        "POST /v1/mobile-auth/email/verify": async () => [200, { sessionToken: "account" }],
        "GET /v2/remote/hosts": async () => [200, { hosts: [{ hostId, name: "Home", devicePublicKey: pem }] }],
        "POST /v2/remote/watch/sessions": async () => [201, { token: "watch", watchSessionId: "w1", expiresAt: 0 }],
        "POST /v2/remote/sessions/": async (body) => {
          clientKey = body.clientPublicKey;
          ticket = await remoteTicket({ hostId, sessionId, clientPublicKey: clientKey, role: "member", membershipId: `${hostId}-phone` });
          return [201, { sessionId, sessionTicket: { ticket, expiresAt: Date.now() + 60000, signalUrl: signalUrl } }];
        },
        [`POST /v2/remote/sessions/${sessionId}/end`]: async () => { ended = true; return [204, null]; },
      };
      class XHR {
        status = 0; responseText = ""; onload: any; onerror: any; #k = "";
        open(m: string, u: string) { this.#k = `${m} ${u.replace("http://account.test", "")}`; }
        setRequestHeader() {} abort() {}
        async send(body: string | null) {
          const [status, json] = await (account[this.#k] ?? (async () => [404, null] as [number, any]))(body ? JSON.parse(body) : null);
          this.status = status; this.responseText = json ? JSON.stringify(json) : ""; this.onload();
        }
      }
      const data = new Map<string, string>([["openbot.rng", randomBytes(32).toString("hex")]]);
      const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, String(v)), removeItem: (k: string) => void data.delete(k) };
      const vault = OB.createVault(store, "openbot.creds", (text: string) => { if (text !== "?" && text !== "-") setTimeout(() => vault.take(text), 1); });
      const client = OB.createClient(store, vault, () => new XHR(), "en", (url: string) => new WebSocket(url));
      const result = new Promise<{ err: any; reason: any }>((r) => client.verifyCode("c", "1", (err: any, reason: any) => r({ err, reason })));
      let asked = "";
      if (host && mode !== "noRelay") {
        const ready = decodeSignalServerMessage(JSON.parse(await host.next((f) => f.includes('"peer-ready"'), "phone peer")));
        if (ready?.type !== "peer-ready") throw new Error("no peer-ready");
        const grant = await teamRelayGrant(host, ready.connectionId);
        let binding: any, authenticated = false;
        const hostNonce = randomBytes(32).toString("base64url");
        const relay = new TeamRelay({
          role: "host", signalUrl, connectionId: ready.connectionId, grant, accept: () => true, connected(v) { binding = v; }, lost() {},
          data(channel, data) {
            if (channel !== "rpc" || typeof data !== "string") throw new Error("unexpected channel");
            const send = (f: any) => void relay.send("rpc", encodeTeamProtocolV2Frame(f)).catch(() => {});
            if (authenticated) {
              const request = decodeTeamProtocolV2RpcFrame(data) as any;
              asked = `${request.payload.method} ${request.payload.path}`;
              void relay.send("events", JSON.stringify({ noise: "e".repeat(60000) }));  // a real host talks a lot
              return send({ version: 2, type: "response", requestId: request.requestId, result: { status: 200, body: { hostId: mode === "otherHostId" ? "x" : hostId, watchKey } } });
            }
            const frame = decodeTeamProtocolV2AuthFrame(data);
            const t = { hostId, sessionId, ticket, clientPublicKey: clientKey, clientNonce: frame.clientNonce, hostFingerprint: binding.localFingerprint, clientFingerprint: binding.remoteFingerprint };
            if (frame.type === "auth-init") {
              expect(verify(null, Buffer.from(teamProtocolV2AuthenticationTranscript(t)), frame.clientPublicKey, Buffer.from(frame.signature, "base64url")), "client signature");
              const reply = teamProtocolV2AuthenticationTranscript({ ...t, hostNonce, ...(mode === "changedBinding" ? { hostFingerprint: binding.remoteFingerprint } : {}) });
              return send({ version: 2, type: "auth-ready", clientNonce: frame.clientNonce, hostNonce, signature: signBytes(null, Buffer.from(reply), identity.privateKey).toString("base64url") });
            }
            if (frame.type === "auth-complete") { authenticated = true; send({ version: 2, type: "auth-confirmed", clientNonce: frame.clientNonce, hostNonce }); }
          },
        });
      }
      const { err, reason } = await result;
      await new Promise((r) => setTimeout(r, 50));
      host?.socket.close();
      return { err, reason, key: client.hostKey(), signedIn: !!client.creds(), ended, asked, stored: [...data.values()].join("|") };
    };

    let r = await attempt("ok");
    check(!r.err && !r.reason && r.key === watchKey, "email and code are enough: the key arrives by itself");
    check(r.asked === "GET /v1/watch/setup", "the only thing asked to the server is the watch setup");
    check(r.ended, "the remote session is closed at once");
    check(!r.stored.includes('"account"'), "the account token is not stored");
    for (const [mode, reason, name] of [
      ["wrongHost", "host_identity", "a server with another identity is refused"],
      ["changedBinding", "host_identity", "a relay that swaps the channel keys is refused"],
      ["otherHostId", "server_refused", "an answer about another server is refused"],
      ["noRelay", "relay_unavailable", "a server without the relay is reported"],
      ["offline", "host_offline", "a server that is off is reported"],
    ] as const) {
      r = await attempt(mode);
      check(!r.err && r.signedIn && r.reason === reason && r.key === "", name);
    }
    console.log(failures ? `WINK ${failures} FAILED` : "WINK all green");
    child.kill(); process.exit(failures ? 1 : 0);
  }
