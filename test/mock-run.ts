/* Keeps the mock server running for the emulator test. Usage: node mock-run.mjs <port> <keyfile> */
import { startMock } from "./mock-server";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const [port, keyFile] = process.argv.slice(2);
const pairFile = keyFile + ".pair.json";
const pair = existsSync(pairFile) ? JSON.parse(readFileSync(pairFile, "utf8")) : undefined;
const mock = await startMock(Number(port), { thinkMs: 7000, keyFile, pair });
writeFileSync(pairFile, JSON.stringify(mock.pair));
setInterval(() => { while (mock.state.log.length) console.log(String(mock.state.log.shift()).replace(/[\r\n]+/g, " ")); }, 500);
console.log("mock ready");
