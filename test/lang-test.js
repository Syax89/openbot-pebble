/* Every text must exist in the five languages, and the page must open in each of them. */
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
  new Function(/<script>([\s\S]*)<\/script>/.exec(html)[1]);  /* throws if the page's script is broken */
  check(html.indexOf('lang="' + lang + '"') > 0 && html.indexOf("undefined") < 0, "settings page opens in " + lang);
  seen[html.replace(/lang="?:?"\w\w"/g, "")] = 1;
});
check(Object.keys(seen).length === 5, "the five pages differ");
if (failures) process.exit(1);
