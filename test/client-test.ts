/* End-to-end: PKJS client (the code that ships) against OpenBot's official crypto and decoders. */
import { startMock } from "./mock-server";
import { build } from "../phone/node_modules/esbuild/lib/main.js";
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";

const PORT = 18932;
const mock = await startMock(PORT, { thinkMs: 500 });
const dir = mkdtempSync(join(tmpdir(), "pebble-openbot-test-"));
const out = join(dir, "client.cjs");
await build({
  entryPoints: ["../phone/src/client.js"], bundle: true, platform: "browser", format: "iife", globalName: "OB", outfile: out,
  define: { __AUTH_URL__: JSON.stringify(`http://127.0.0.1:${PORT}`), __TEST_BUILD__: "true", __HOST_WATCH_KEY__: '""' },
  logLevel: "error", target: "es2015", minify: true, banner: { js: readFileSync("../phone/src/start.js", "utf8") },  // as in phone/build.sh
});

class XHR {
  status = 0; responseText = ""; onload: any = null; onerror: any = null;
  #m = ""; #u = ""; #h: Record<string, string> = {};
  open(m: string, u: string) { this.#m = m; this.#u = u; }
  setRequestHeader(k: string, v: string) { this.#h[k] = v; }
  abort() {}
  send(b: string | null) {
    fetch(this.#u, { method: this.#m, headers: this.#h, body: b ?? undefined })
      .then(async (r) => { this.status = r.status; this.responseText = await r.text(); this.onload?.(); })
      .catch(() => this.onerror?.());
  }
}
/* A bare context like JavaScriptCore on iOS: no crypto, no TextEncoder, no btoa. */
const OB = new Function("crypto", "TextEncoder", "TextDecoder", "btoa", "atob", "Buffer", "fetch", readFileSync(out, "utf8") + "\nreturn OB;")();
const data = new Map<string, string>();
const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, String(v)), removeItem: (k: string) => void data.delete(k) };
/* A watch that keeps the key, as main.c does. */
const watch = { key: "" };
const newVault = () => {
  const v = OB.createVault(store, "openbot.creds", (text: string) => {
    if (text === "-") { watch.key = ""; return; }
    if (text !== "?") watch.key = text;
    setTimeout(() => v.take(watch.key), 1);
  });
  return v;
};
let vault = newVault();
const client = OB.createClient(store, vault, () => new XHR());
const call = <T>(f: (cb: (e: any, v?: T) => void) => void) => new Promise<{ err: any; v: T | undefined }>((r) => f((err, v) => r({ err, v })));
let failures = 0;
const check = (ok: boolean, name: string) => { console.log(`${ok ? "  ok  " : " FAIL "} ${name}`); if (!ok) failures++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

check(!client.setHostKey("ciao") && !client.setHostKey("B" + "A".repeat(86)) && client.hostKey() === "", "build pubblica: nessuna chiave dentro, chiavi non valide rifiutate");
let r: any = await call((cb) => client.verifyCode("challenge-test", "123456", cb));
check(r.err?.code === "no_entropy", "senza entropia non genera chiavi (e non consuma il codice)");
data.set("openbot.rng", Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex"));

r = await call((cb) => client.startEmail("prova@example.com", cb));
check(!r.err && r.v === "challenge-test", "avvio accesso con email");
r = await call((cb) => client.verifyCode("challenge-test", "000000", cb));
check(r.err?.code === "invalid_sign_in_code" && !client.creds(), "codice sbagliato rifiutato, nulla salvato");
r = await call((cb) => client.verifyCode("challenge-test", "123456", cb));
check(!r.err && !!client.creds(), "codice giusto: sessione orologio creata");
check(![...data.values()].join("|").includes(client.creds().token) && ![...data.values()].join("|").includes(client.creds().privateKey) && !!watch.key && ![...data.values()].join("|").includes(watch.key), "sul telefono non restano in chiaro token, chiave privata né chiave dell'orologio");
check(![...data.values()].join("|").includes("account-token-test"), "il token dell'account NON viene salvato");
check(!mock.state.loggedOut, "la sessione madre resta attiva dopo il successo");

check(client.creds().hosts.length > 0, "accesso riuscito anche se il server non dà la chiave");
r = await call((cb) => client.refresh(cb));
check(r.err?.code === "no_key", "senza chiave del server non invia nulla");
check(client.setHostKey('{"publicKey":"' + mock.publicKey + '","privateKey":"x"}') && client.hostKey() === mock.publicKey, "chiave riconosciuta anche incollando tutto il file");
r = await call((cb) => client.refresh(cb));
check(!r.err && r.v.agents.length === 3, "refresh cifrato: il codice ufficiale apre la richiesta, noi apriamo la risposta");
check(mock.state.tickets === 1, "un ticket emesso (firma verificata dal codice ufficiale)");
r = await call((cb) => client.refresh(cb));
check(!r.err && mock.state.tickets === 1, "il ticket viene riusato");

r = await call((cb) => client.send("agent-angelina", "ciao, è una prova", "1b4e28ba-2fa1-4d3b-9f0e-6a5d7c8e9f10", cb));
check(!r.err && r.v.agents.find((a: any) => a.id === "agent-angelina").state === "working", "messaggio inviato all'agente, stato: working");
const sent: any = mock.state.commands.at(-1);
check(sent.type === "send" && sent.text === "ciao, è una prova" && sent.messageId === "1b4e28ba-2fa1-4d3b-9f0e-6a5d7c8e9f10", "comando decodificato dal decoder ufficiale, accenti intatti");
await sleep(800);
r = await call((cb) => client.refresh(cb));
check(!r.err && r.v.agents.find((a: any) => a.id === "agent-angelina").reply.includes("ciao, è una prova"), "risposta dell'agente letta e decifrata");

mock.state.failNext = { status: 401, error: "unauthorized" };
r = await call((cb) => client.refresh(cb));
check(!r.err && mock.state.tickets === 2, "ticket scaduto: ne chiede uno nuovo e riprova da solo");
mock.state.failNext = { status: 503, error: "host_offline" };
r = await call((cb) => client.refresh(cb));
check(r.err?.code === "host_offline", "server spento: errore host_offline");
mock.state.failNext = { status: 503, error: "waking" };
r = await call((cb) => client.refresh(cb));
check(r.err?.code === "waking", "server che si sveglia: errore waking");
mock.state.failNext = { status: 504, error: "timeout" };
r = await call((cb) => client.refresh(cb));
check(r.err?.code === "timeout", "nessuna risposta: errore timeout");
r = await call((cb) => client.send("agent-inesistente", "x", "1b4e28ba-2fa1-4d3b-9f0e-6a5d7c8e9f11", cb));
check(r.err?.code === "command" && r.err.message === "Agente non trovato", "errore del server mostrato com'è");

mock.state.ended = true;
const again = newVault();
const fresh = OB.createClient(store, again, () => new XHR());
check(!fresh.creds(), "riaperta: senza la chiave dell'orologio la sessione non si legge");
await call((cb) => again.open(cb));
check(!!fresh.creds(), "con la chiave dell'orologio la sessione torna leggibile");
r = await call((cb) => fresh.refresh(cb));
check(r.err?.code === "session_ended", "sessione revocata: l'app chiede di rientrare");
check(!fresh.creds() && !data.has("openbot.creds"), "sessione finita: token e chiave privata tolti dal telefono");
r = await call((cb) => client.verifyCode("challenge-test", "123456", cb));
const expired = JSON.parse(vault.get());
vault.set(JSON.stringify({ ...expired, expiresAt: Date.now() - 2 * 864e5 }));
check(!client.creds() && !data.has("openbot.creds"), "sessione scaduta: tolta anche senza rete");
client.clear();
check(!client.creds() && !data.has("openbot.creds") && watch.key === "", "Esci cancella token e chiave dal telefono, e la chiave dall'orologio");

/* 300 sealed requests: no repeated ephemeral key or IV. */
mock.state.ended = false;
data.set("openbot.rng", "ab".repeat(32));
client.setHostKey(mock.publicKey);
r = await call((cb) => client.verifyCode("challenge-test", "123456", cb));
const seen = new Set<string>();
const realFetch = globalThis.fetch;
(globalThis as any).fetch = (u: any, init: any) => {
  if (String(u).endsWith("/v1/watch/request")) {
    const env = JSON.parse(Buffer.from(JSON.parse(init.body).sealed, "base64url").toString());
    seen.add(env.epk); seen.add(env.iv);
  }
  return realFetch(u, init);
};
let bad = 0;
for (let i = 0; i < 300; i++) { r = await call((cb) => client.refresh(cb)); if (r.err) bad++; }
check(bad === 0, "300 richieste cifrate di fila accettate dal codice ufficiale (ECDH, HKDF, AES-GCM, ECDSA)");
check(seen.size === 600, "nessuna chiave effimera né IV ripetuti");

mock.server.close();
console.log(failures ? `\n${failures} FALLITI` : "\nTutto verde");
process.exit(failures ? 1 : 0);
