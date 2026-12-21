/*
 * Local fake of api.openbot.run + signal.openbot.run + the host, for tests.
 * Proof checks, request opening, command decoding and reply sealing are OpenBot's OWN code,
 * imported from the upstream clone (packages/contracts), so this checks byte compatibility.
 */
import { createServer } from "node:http";
import { writeFileSync } from "node:fs";
import { createStoredHostGrantKeyPair, importHostGrantPrivateKey } from "../upstream/openbot/packages/contracts/src/host-grant";
import {
  decodeWatchRelayHttpRequest, decodeWatchTicketRequest, openWatchRequest, sealWatchReply,
  verifyWatchProof, watchProofMessage, watchSealedDigest, watchTicketProofMessage,
} from "../upstream/openbot/packages/contracts/src/signal-protocol/watch-relay";

export async function startMock(port: number, options: { thinkMs?: number; keyFile?: string; pair?: { privateKey: string; publicKey: string } } = {}) {
  const pair = options.pair ?? (await createStoredHostGrantKeyPair());
  const privateKey = await importHostGrantPrivateKey(pair.privateKey);
  if (options.keyFile) writeFileSync(options.keyFile, pair.publicKey);
  const hostId = "host-test-1";
  const state = {
    publicKey: "" as string, watchToken: "watch-token-test", sessionId: "11111111-2222-4333-8444-555555555555",
    tickets: 0, accountToken: "account-token-test", log: [] as string[], commands: [] as any[],
    seen: new Set<string>(), failNext: null as null | { status: number; error: string }, loggedOut: false,
    ended: false, waiting: false, hostOffline: false, hidden: [] as string[],
  };
  const agents = [
    { id: "agent-revisore", name: "Revisore", reply: "Tutto ok.", state: "idle", updatedAt: 1000, wait: null as any },
    { id: "agent-angelina", name: "Angelina", reply: "Ciao Simone! Sono pronta.", state: "idle", updatedAt: 1000, wait: null as any },
    { id: "agent-it", name: "IT - Rete e casa", reply: "Rete a posto.", state: "idle", updatedAt: 1000, wait: null as any },
  ];
  const snapshot = () => JSON.stringify({
    version: 1, state: "ready", generatedAt: Date.now(), live: true, paused: false, accent: "#000", language: "it", text: {},
    servers: [{ id: hostId, name: "Test", online: true }],
    agents: agents.filter((a) => !state.hidden.includes(a.id)).map((a) => ({ serverId: hostId, id: a.id, name: a.name, server: "Test", color: "#000", pinned: false, unread: 0,
      state: a.state, detail: null, updated: null, updatedAt: a.updatedAt, turnId: a.state === "idle" ? null : "turn-1", reply: a.reply, wait: a.wait })),
  });
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      const raw = Buffer.concat(chunks).toString();
      const body = raw ? JSON.parse(raw) : null;
      const bearer = (req.headers.authorization ?? "").replace(/^Bearer /, "");
      const send = (status: number, value: unknown) => {
        state.log.push(`${req.method} ${req.url} ${status}${status === 400 ? " " + JSON.stringify(value) + " " + raw.slice(0, 4000) : ""}`);
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(value === null ? "" : JSON.stringify(value));
      };
      const err = (status: number, code: string) => send(status, { error: { code, message: code } });
      if (req.url === "/__ctl") { Object.assign(state, body); return send(200, { ok: true }); }
      switch (`${req.method} ${req.url}`) {
        case "POST /v1/auth/email/start":
          return send(200, { challengeId: "challenge-test", expiresAt: Date.now() + 600000, resendAt: Date.now() });
        case "POST /v1/mobile-auth/email/verify":
          if (body.challengeId !== "challenge-test" || body.code !== "123456") return err(401, "invalid_sign_in_code");
          if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(body.deviceId) || !["ios", "android", "unknown"].includes(body.platform)) return err(400, "invalid_mobile_device");
          return send(200, { sessionToken: state.accountToken, user: {} });
        case "DELETE /v1/mobile-auth/session":
          state.loggedOut = true;
          res.writeHead(204); return res.end();
        case "GET /v2/remote/hosts":
          if (bearer !== state.accountToken) return err(401, "unauthorized");
          return send(200, { hosts: [{ hostId, name: "Test" }], pendingIncomingTransfers: [] });
        case "POST /v2/remote/watch/sessions": {
          if (bearer !== state.accountToken) return err(401, "unauthorized");
          if (!/^B[A-Za-z0-9_-]{86}$/.test(body.publicKey)) return err(400, "invalid_remote_request");
          await crypto.subtle.importKey("raw", Buffer.from(body.publicKey, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
          state.publicKey = body.publicKey;
          state.ended = false;
          return send(201, { watchSessionId: state.sessionId, token: state.watchToken, expiresAt: Date.now() + 30 * 864e5 });
        }
        case "POST /v2/remote/watch/ticket": {
          if (bearer !== state.watchToken || state.ended) return err(401, "watch_session_ended");
          const t = decodeWatchTicketRequest(body);
          if (!t) return err(400, "invalid_remote_request");
          if (!(await verifyWatchProof(state.publicKey, watchTicketProofMessage(state.sessionId, t.hostId, t.ts), t.proof))) return err(401, "watch_proof_invalid");
          const jti = `jti-${++state.tickets}`;
          const jwt = ["e30", Buffer.from(JSON.stringify({ jti, hostId: t.hostId })).toString("base64url"), "sig"].join(".");
          return send(200, { ticket: jwt, expiresAt: Date.now() + 600000, signalUrl: `ws://127.0.0.1:${port}/v1/signal` });
        }
        case "POST /v1/watch/request": {
          if (state.failNext) { const f = state.failNext; state.failNext = null; return send(f.status, { error: f.error }); }
          if (state.hostOffline) return send(503, { error: "host_offline" });
          const claims = JSON.parse(Buffer.from(bearer.split(".")[1] ?? "", "base64url").toString());
          const r = decodeWatchRelayHttpRequest(body);
          if (!r) return send(400, { error: "invalid_request" });
          if (!(await verifyWatchProof(state.publicKey, watchProofMessage(claims.hostId, claims.jti, await watchSealedDigest(r.sealed), r.ts), r.proof))) return send(401, { error: "unauthorized" });
          let request;
          try { request = await openWatchRequest(privateKey, claims.hostId, claims.jti, r.sealed); } catch (e) { return send(400, { error: "open: " + String(e) + " " + JSON.stringify(claims) }); }
          if (state.seen.has(request.id)) return send(400, { error: "replay" });
          state.seen.add(request.id);
          state.commands.push(request.command);
          const command = request.command;
          if (command.type === "send") {
            const agent = agents.find((a) => a.id === command.agentId);
            if (!agent) return send(200, { v: 1, sealed: await sealWatchReply(request.responseKey, request.id, JSON.stringify({ ok: false, error: "inactive", message: "Agente non trovato" })) });
            agent.state = "working";
            setTimeout(() => {
              if (state.waiting) {
                agent.state = "waiting";
                agent.wait = { kind: "question", requestId: "q1", questions: [{ id: "a", header: "Luci", question: "Quali luci accendo?", options: ["Sala", "Cucina"], multiSelect: false }] };
              } else {
                agent.state = "idle";
                agent.reply = `Ricevuto: **${command.text}**. Ecco la risposta di prova, con accenti: perché, più, così 🎉`;
              }
              agent.updatedAt = Date.now();
            }, (state as any).thinkMs ?? options.thinkMs ?? 4000);
          }
          return send(200, { v: 1, sealed: await sealWatchReply(request.responseKey, request.id, JSON.stringify({ ok: true, snapshot: snapshot() })) });
        }
        default:
          return send(404, { error: "not_found" });
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", () => resolve()));
  return { server, state, agents, publicKey: pair.publicKey, pair, hostId };
}
