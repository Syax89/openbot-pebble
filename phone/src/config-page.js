/*
 * The settings page, shown by the Pebble app on the phone as a data: URL.
 *
 * On current Pebble apps it talks to PKJS while open (Pebble.sendMessage). On older ones it falls
 * back to the classic flow: close with data, reopen for the next step. In both cases it sends a
 * random seed from the WebView's CSPRNG, because PKJS on iOS has none of its own.
 */
/* Every text of the page: [Italian, English]. */
var TEXT = {
  intro: ["Parla con i tuoi agenti OpenBot dal polso. App non ufficiale per <b>openbot.run</b>, non per altri progetti con lo stesso nome.",
    "Talk to your OpenBot agents from your wrist. Unofficial app for <b>openbot.run</b>, not for other projects with the same name."],
  keyTitle: ["Chiave del server", "Server key"],
  keyHelp: ["Di solito arriva da sola quando entri: per riprovare, esci e rientra con il server acceso. Altrimenti incolla questa richiesta in un tuo Bot e scrivi qui la risposta.",
    "It normally arrives by itself when you sign in: to retry, sign out and in again with the server on. Otherwise paste this request to one of your Bots and type its answer here."],
  prompt: ["Nella cartella dati di OpenBot apri openbot-watch-relay-key-v1.json e scrivimi solo il valore di publicKey. Non mostrarmi nient'altro del file.",
    "In OpenBot's data folder open openbot-watch-relay-key-v1.json and tell me only the publicKey value. Show nothing else from the file."],
  keyHint: ["Inizia con B, 87 caratteri", "Starts with B, 87 characters"],
  keySave: ["Salva la chiave", "Save key"],
  login: ["Accesso", "Sign in"],
  loginHelp: ["Usa lo stesso account di OpenBot (openbot.run) e tieni acceso il tuo server. Ti arriva un codice per email.", "Use the same account as OpenBot (openbot.run) and keep your server on. You'll get a code by email."],
  email: ["La tua email", "Your email"],
  send: ["Mandami il codice", "Send me the code"],
  code: ["Codice ricevuto per email", "Code from the email"],
  enter: ["Entra", "Sign in"],
  back: ["Ricomincia", "Start over"],
  help: ["Tutto pronto: torna sull'orologio, premi SELECT e parla. Su e Giù cambiano Bot; tieni premuto SELECT per la lista. Nelle risposte Su e Giù girano le pagine, BACK torna indietro.",
    "All set: go back to the watch, press SELECT and talk. Up and Down change Bot; hold SELECT for the list. In answers, Up and Down turn pages and BACK goes back."],
  light: ["Luce", "Backlight"],
  lightHelp: ["Mentre aspetti una risposta la luce resta accesa per un po'.", "While you wait for an answer the light stays on for a while."],
  l0: ["Automatica: la gestisce l'orologio", "Automatic: the watch decides"],
  l20: ["Accesa per 20 secondi", "On for 20 seconds"],
  l60: ["Accesa per 1 minuto", "On for 1 minute"],
  l180: ["Accesa per 3 minuti", "On for 3 minutes"],
  done: ["Fatto", "Done"],
  logout: ["Esci", "Sign out"]
};
/* Texts used by the page's own script. */
var SCRIPT_TEXT = {
  again: ["Tocca ancora per uscire", "Tap again to sign out"],
  as: ["Sei dentro come ", "Signed in as "],
  inside: ["Sei dentro.", "Signed in."],
  wait: ["Un attimo...", "One moment..."],
  waitKey: ["Entro e chiedo la chiave al tuo server...", "Signing in and asking your server for its key..."],
  noanswer: ["Nessuna risposta. Apri Wink sull'orologio e riprova.", "No answer. Open Wink on the watch and try again."],
  failed: ["Qualcosa non va. Riprova.", "Something went wrong. Try again."],
  needEmail: ["Scrivi la tua email.", "Type your email."],
  needCode: ["Scrivi il codice.", "Type the code."],
  needKey: ["Scrivi la chiave del server.", "Type the server key."],
  badKey: ["Questa non è una chiave valida: inizia con B ed è lunga 87 caratteri.", "That isn't a valid key: it starts with B and is 87 characters long."],
  logout: ["Esci", "Sign out"]
};

function page(state) {
  var n = state.it ? 0 : 1, words = {}, k;
  function w(id) { return TEXT[id][n]; }
  for (k in SCRIPT_TEXT) words[k] = SCRIPT_TEXT[k][n];
  function json(v) { return JSON.stringify(v).replace(/</g, "\\u003c"); }
  return (
    '<!DOCTYPE html><html lang="' + (state.it ? "it" : "en") + '"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>Wink</title><style>" +
    "body{margin:0;background:#fff;color:#000;font:17px -apple-system,Roboto,Helvetica,Arial,sans-serif}" +
    "main{max-width:420px;margin:0 auto;padding:28px 20px 48px}" +
    "h1{display:inline-block;background:#000;color:#fff;font-size:30px;margin:0 0 10px;padding:4px 22px;transform:skewX(-10deg)}" +
    "h2{font-size:20px;margin:30px 0 4px}p{line-height:1.45;margin:8px 0}code{background:#ececff;padding:1px 4px;overflow-wrap:anywhere}" +
    "input,select,button{box-sizing:border-box;width:100%;border-radius:0;border:3px solid #000;padding:13px;margin-top:12px;font:inherit;background:#fff;color:#000}" +
    "button{background:#a9a6ff;font-weight:700;box-shadow:5px 5px 0 #000}" +
    "button.q{background:#fff;font-weight:400;box-shadow:none}" +
    "button:disabled{opacity:.45}#msg{margin-top:20px;min-height:1.4em;font-weight:700;color:#a4003f}" +
    "#why{font-weight:700;color:#a4003f}" +
    ".hide{display:none}" +
    "</style><main><h1>Wink</h1><p>" + w("intro") + "</p>" +
    '<div id="out"><h2>' + w("login") + "</h2><p>" + w("loginHelp") + "</p>" +
    '<div id="s1"><input id="email" type="email" placeholder="' + w("email") + '" autocomplete="email" autocapitalize="off">' +
    '<button id="send">' + w("send") + "</button></div>" +
    '<div id="s2" class="hide"><input id="code" placeholder="' + w("code") + '" autocomplete="one-time-code" autocapitalize="off" autocorrect="off">' +
    '<button id="enter">' + w("enter") + '</button><button id="back" class="q">' + w("back") + "</button></div></div>" +
    '<div id="in" class="hide"><p id="who"></p><p>' + w("help") + "</p>" +
    "<h2>" + w("light") + "</h2><p>" + w("lightHelp") + "</p>" +
    '<select id="light"><option value="0">' + w("l0") + '</option><option value="20">' + w("l20") + "</option>" +
    '<option value="60">' + w("l60") + '</option><option value="180">' + w("l180") + "</option></select>" +
    '<button id="done">' + w("done") + '</button><button id="logout" class="q">' + w("logout") + "</button></div>" +
    '<div id="key"><h2>' + w("keyTitle") + '</h2><p id="why"></p><p>' + w("keyHelp") + "</p><p><code>" + w("prompt") + "</code></p>" +
    '<input id="hostkey" placeholder="' + w("keyHint") + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">' +
    '<button id="savekey" class="q">' + w("keySave") + '</button><button id="logout2" class="q">' + w("logout") + "</button></div>" +
    '<div id="msg" role="status"></div></main><script>' +
    "var S=" + json(state) + ",W=" + json(words) + ";" +
    "var R=/[?&]return_to=([^&]+)/.exec(location.search),RET=R?decodeURIComponent(R[1]):'';if(!/^(pebblejs|pebble-js):\\/\\/[a-z]/.test(RET))RET='pebblejs://close#';" +
    "var live=!!(window.Pebble&&window.Pebble.sendMessage);" +
    "function $(i){return document.getElementById(i)}" +
    "function show(i,v){$(i).className=v?'':'hide'}" +
    "function seed(){var a=new Uint8Array(48),s='',i;window.crypto.getRandomValues(a);" +
    "for(i=0;i<a.length;i++)s+=(a[i]<16?'0':'')+a[i].toString(16);return s}" +
    "function say(t){$('msg').textContent=t||''}" +
    "function busy(b){var n=document.querySelectorAll('button');for(var i=0;i<n.length;i++)n[i].disabled=b}" +
    "var outArmed=false;" +
    "function render(){outArmed=false;$('logout').textContent=W.logout;show('in',S.signedIn&&S.hasKey);show('out',!S.signedIn);show('s1',S.step!=='code');show('s2',S.step==='code');" +
    "show('key',S.signedIn&&!S.hasKey);$('logout2').textContent=W.logout;$('why').textContent=S.why||'';" +
    "$('light').value=String(S.light);$('who').textContent=S.email?W.as+S.email:W.inside;say(S.message)}" +
    /* Only the key leaves the page, even if the whole file was pasted. null = not a key. */
    "function key(){var v=$('hostkey').value,m;if(!v.trim())return '';m=/(^|[^A-Za-z0-9_-])(B[A-Za-z0-9_-]{86})(?![A-Za-z0-9_-])/.exec(v);if(!m){say(W.badKey);return null}return m[2]}" +
    "function act(m){m.seed=seed();" +
    "if(!live){location.href=RET+encodeURIComponent(JSON.stringify(m));return}" +
    "busy(true);say(m.action==='verify'?W.waitKey:W.wait);" +
    "var t=setTimeout(function(){busy(false);say(W.noanswer)},60000);" +
    "Pebble.sendMessage('pkjs',m).then(function(r){clearTimeout(t);busy(false);" +
    "if(!r||r.error||!r.state){say(W.noanswer);return}" +
    "S=r.state;if(S.hasKey)$('hostkey').value='';render()},function(){clearTimeout(t);busy(false);say(W.failed)})}" +
    "$('savekey').onclick=function(){var k=key();if(k===null)return;if(!k){say(W.needKey);return}act({action:'key',key:k})};" +
    "$('send').onclick=function(){" +
    "var e=$('email').value.trim();if(e.indexOf('@')<1){say(W.needEmail);return}act({action:'start',email:e})};" +
    "$('enter').onclick=function(){var c=$('code').value.trim();if(!c){say(W.needCode);return}act({action:'verify',code:c})};" +
    "$('back').onclick=function(){act({action:'reset'})};" +
    "$('light').onchange=function(){act({action:'settings',light:parseInt($('light').value,10)})};" +
    "function out(e){if(!outArmed){outArmed=true;e.target.textContent=W.again;return}act({action:'logout'})}$('logout').onclick=$('logout2').onclick=out;" +
    "$('done').onclick=function(){location.href=RET+encodeURIComponent(JSON.stringify({action:'done'}))};" +
    "render();" +
    "</script></html>"
  );
}

module.exports = function configUrl(state) {
  return "data:text/html;charset=utf-8," + encodeURIComponent(page(state));
};
