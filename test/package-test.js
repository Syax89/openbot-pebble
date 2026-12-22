/* Texts in the five languages, the settings page in each of them, and the declared network permission. */
var fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
var STR = '"(?:[^"\\\\]|\\\\.)*"', failures = 0;
function check(ok, name) { console.log((ok ? "  ok   " : "  FAIL ") + name); if (!ok) failures++; }
function count(file, call) {
  var s = fs.readFileSync(path.join(root, file), "utf8").replace(/(function t|define T)\([^)]*\)/g, "");
  var all = (s.match(new RegExp("\\b" + call + "\\(\\s*\"", "g")) || []).length;
  var full = (s.match(new RegExp("\\b" + call + "\\(\\s*" + STR + "(?:,\\s*" + STR + "){4}\\s*\\)", "g")) || []).length;
  check(all > 0 && all === full, file + ": " + full + " of " + all + " texts have five languages");
  /* Pebble's fonts and watchText() stop at Latin-1. */
  if (call === "T") check(!/[^\x00-\xff]/.test((s.match(new RegExp(STR, "g")) || []).join("")), file + ": only letters the watch can draw");
}
count("watch/src/c/main.c", "T");
count("phone/src/index.js", "t");
var page = fs.readFileSync(path.join(root, "phone/src/config-page.js"), "utf8");
var rows = (page.match(/^  \w+: \[/gm) || []).length;
var full = (page.match(new RegExp("^  \\w+: \\[" + STR + "(?:,\\s*" + STR + "){4}\\]", "gm")) || []).length;
check(rows > 0 && rows === full, "settings page: " + full + " of " + rows + " texts have five languages");
var url = require("../phone/src/config-page.js"), seen = {};
["en", "it", "de", "fr", "es"].forEach(function (lang) {
  var html = decodeURIComponent(url({ lang: lang, step: "email", light: 60 }));
  new Function(html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>")));  /* throws if the page's script is broken */
  check(html.indexOf('lang="' + lang + '"') > 0 && html.indexOf("undefined") < 0, "settings page opens in " + lang);
  seen[html.replace(/lang="?:?"\w\w"/g, "")] = 1;
});
check(Object.keys(seen).length === 5, "the five pages differ");
/* The Pebble app blocks undeclared addresses, and the relay can be any subdomain. */
var domains = require("../watch/package.json").pebble.usesPermissions[0].parameters.domains;
check(["api", "signal", "signal1", "signal-us"].every(function (h) {
  return domains.some(function (d) { return ("." + h + ".openbot.run").slice(-d.length - 1) === "." + d; });
}), "the package may reach every OpenBot relay");
/* The code that ships must start where nothing but the language is there, like JavaScriptCore on iOS, and make keys. */
(function () {
  var vm = require("vm"), on = {}, sent = [], opened = "", saved = {};
  var bare = vm.createContext({
    setTimeout: function (f) { return 0; }, clearTimeout: function () {}, setInterval: function () { return 0; }, clearInterval: function () {},
    console: { log: function () {} }, navigator: { language: "de_DE" },
    localStorage: { getItem: function (k) { return k in saved ? saved[k] : null; }, setItem: function (k, v) { saved[k] = String(v); }, removeItem: function (k) { delete saved[k]; } },
    XMLHttpRequest: function () { this.open = this.setRequestHeader = this.abort = function () {}; this.send = function (b) { sent.push(b); }; },
    Pebble: { addEventListener: function (n, f) { on[n] = f; }, sendAppMessage: function () {}, openURL: function (u) { opened = u; } }
  });
  var error = "", style = [], bundle = fs.readFileSync(path.join(root, "watch/src/pkjs/index.js"), "utf8");
  try {
    vm.runInContext(bundle, bare);
    on.ready({});
    on.showConfiguration({});
    on.configmessage({ data: { action: "start", email: "a@b.c", seed: Array(97).join("5") }, respond: function () {} });
    on.configmessage({ data: { action: "settings", style: 3 }, respond: function (r) { style.push(r.state.style); } });
    on.configmessage({ data: { action: "settings", light: 20 }, respond: function (r) { style.push(r.state.style, r.state.light); } });
    on.configmessage({ data: { action: "settings", style: 9 }, respond: function (r) { style.push(r.state.style); } });
  } catch (e) { error = String(e); }
  check(style.join() === "3,3,20,3", "the style is kept, and a wrong one is ignored");
  check(bundle.indexOf(fs.readFileSync(path.join(root, "THIRD_PARTY.txt"), "utf8").trim()) > 0, "the bundle carries the libraries' notices");
  check(!error && opened.indexOf("Anmelden") > 0 && sent.length === 1, "the bundle starts in a bare context, in the phone's language" + (error && ": " + error));
})();
if (failures) process.exit(1);
