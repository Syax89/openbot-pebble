/* Writes THIRD_PARTY.txt: the copyright notices of every library inside the package. Run: node tools/make-notices.js
   It asks esbuild which files really end up in the bundle, so nothing is missing and nothing is extra. */
var fs = require("fs"), path = require("path"), phone = path.join(__dirname, "../phone");
var result = require(path.join(phone, "node_modules/esbuild")).buildSync({
  entryPoints: [path.join(phone, "src/index.js")], bundle: true, write: false, metafile: true, platform: "browser", absWorkingDir: phone,
  define: { __AUTH_URL__: '""', __TEST_BUILD__: "false", __HOST_WATCH_KEY__: '""' }
});
var out = result.metafile.outputs[Object.keys(result.metafile.outputs)[0]].inputs, texts = {}, names = {};
Object.keys(out).forEach(function (file) {
  var m = /node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(file);
  if (m && out[file].bytesInOutput) names[m[1]] = 1;
});
Object.keys(names).sort().forEach(function (name) {
  var dir = path.join(phone, "node_modules", name), file = fs.readdirSync(dir).filter(function (f) { return /^licen[cs]e/i.test(f); })[0];
  if (!file) throw new Error("no licence file: " + name);
  var text = fs.readFileSync(path.join(dir, file), "utf8").replace(/\r/g, "").replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'").trim();
  (texts[text] = texts[text] || []).push(name + " " + JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version);
});
var body = "Wink includes these open source libraries.\n" + Object.keys(texts).map(function (t) { return "\n" + texts[t].join("\n") + "\n\n" + t + "\n"; }).join("\n--------\n");
if (/\*\/|\x60|[^\x00-\x7f]/.test(body)) throw new Error("a notice has characters that cannot go in the bundle");
fs.writeFileSync(path.join(__dirname, "../THIRD_PARTY.txt"), body);
console.log(Object.keys(names).length + " libraries, " + Object.keys(texts).length + " notices");
