/*
 * The settings page, shown by the Pebble app on the phone as a data: URL.
 *
 * On current Pebble apps it talks to PKJS while open (Pebble.sendMessage). On older ones it falls
 * back to the classic flow: close with data, reopen for the next step. In both cases it sends a
 * random seed from the WebView's CSPRNG, because PKJS on iOS has none of its own.
 */
/* Every text of the page, in this order. */
var ORDER = ["it", "en", "de", "fr", "es"];
var TEXT = {
  intro: ["Parla con i tuoi agenti OpenBot dal polso. App non ufficiale per <b>openbot.run</b>, non per altri progetti con lo stesso nome.",
    "Talk to your OpenBot agents from your wrist. Unofficial app for <b>openbot.run</b>, not for other projects with the same name.",
    "Sprich vom Handgelenk aus mit deinen OpenBot-Agenten. Inoffizielle App für <b>openbot.run</b>, nicht für andere Projekte mit demselben Namen.",
    "Parle à tes agents OpenBot depuis ton poignet. App non officielle pour <b>openbot.run</b>, pas pour d'autres projets du même nom.",
    "Habla con tus agentes de OpenBot desde la muñeca. App no oficial para <b>openbot.run</b>, no para otros proyectos con el mismo nombre."],
  keyTitle: ["Chiave del server", "Server key",
    "Serverschlüssel",
    "Clé du serveur",
    "Clave del servidor"],
  keyHelp: ["Di solito arriva da sola quando entri: per riprovare, esci e rientra con il server acceso. Altrimenti incolla questa richiesta in un tuo Bot e scrivi qui la risposta.",
    "It normally arrives by itself when you sign in: to retry, sign out and in again with the server on. Otherwise paste this request to one of your Bots and type its answer here.",
    "Er kommt normalerweise beim Anmelden von selbst. Um es nochmal zu versuchen, melde dich bei eingeschaltetem Server ab und wieder an. Sonst schick diese Bitte an einen deiner Bots und gib seine Antwort hier ein.",
    "Elle arrive normalement toute seule à la connexion : pour réessayer, déconnecte-toi et reconnecte-toi avec le serveur allumé. Sinon, colle cette demande dans un de tes Bots et saisis sa réponse ici.",
    "Normalmente llega sola al entrar: para reintentar, cierra la sesión y vuelve a entrar con el servidor encendido. Si no, pega esta petición en uno de tus Bots y escribe aquí su respuesta."],
  prompt: ["Nella cartella dati di OpenBot apri openbot-watch-relay-key-v1.json e scrivimi solo il valore di publicKey. Non mostrarmi nient'altro del file.",
    "In OpenBot's data folder open openbot-watch-relay-key-v1.json and tell me only the publicKey value. Show nothing else from the file.",
    "Öffne im Datenordner von OpenBot die Datei openbot-watch-relay-key-v1.json und nenne mir nur den Wert von publicKey. Zeig sonst nichts aus der Datei.",
    "Dans le dossier de données d'OpenBot, ouvre openbot-watch-relay-key-v1.json et donne-moi seulement la valeur de publicKey. Ne montre rien d'autre du fichier.",
    "En la carpeta de datos de OpenBot, abre openbot-watch-relay-key-v1.json y dime solo el valor de publicKey. No muestres nada más del archivo."],
  keyHint: ["Inizia con B, 87 caratteri", "Starts with B, 87 characters",
    "Beginnt mit B, 87 Zeichen",
    "Commence par B, 87 caractères",
    "Empieza por B, 87 caracteres"],
  keySave: ["Salva la chiave", "Save key",
    "Schlüssel speichern",
    "Enregistrer la clé",
    "Guardar la clave"],
  login: ["Accesso", "Sign in",
    "Anmelden",
    "Connexion",
    "Iniciar sesión"],
  loginHelp: ["Usa lo stesso account di OpenBot (openbot.run) e tieni acceso il tuo server. Ti arriva un codice per email.", "Use the same account as OpenBot (openbot.run) and keep your server on. You'll get a code by email.",
    "Nutze dasselbe Konto wie bei OpenBot (openbot.run) und lass deinen Server eingeschaltet. Du bekommst einen Code per E-Mail.",
    "Utilise le même compte qu'OpenBot (openbot.run) et laisse ton serveur allumé. Tu recevras un code par e-mail.",
    "Usa la misma cuenta que en OpenBot (openbot.run) y deja tu servidor encendido. Recibirás un código por correo."],
  email: ["La tua email", "Your email",
    "Deine E-Mail-Adresse",
    "Ton adresse e-mail",
    "Tu correo"],
  send: ["Mandami il codice", "Send me the code",
    "Code senden",
    "Envoie-moi le code",
    "Enviarme el código"],
  code: ["Codice ricevuto per email", "Code from the email",
    "Code aus der E-Mail",
    "Code reçu par e-mail",
    "Código recibido por correo"],
  enter: ["Entra", "Sign in",
    "Anmelden",
    "Connexion",
    "Iniciar sesión"],
  back: ["Ricomincia", "Start over",
    "Neu anfangen",
    "Recommencer",
    "Empezar de nuevo"],
  help: ["Tutto pronto: torna sull'orologio, premi SELECT e parla. Su e Giù cambiano Bot; tieni premuto SELECT per la lista. Nelle risposte Su e Giù girano le pagine, BACK torna indietro.",
    "All set: go back to the watch, press SELECT and talk. Up and Down change Bot; hold SELECT for the list. In answers, Up and Down turn pages and BACK goes back.",
    "Alles bereit: Drücke auf der Uhr SELECT und sprich. Hoch und Runter wechseln den Bot, SELECT gedrückt halten öffnet die Liste. In Antworten blättern Hoch und Runter, BACK geht zurück.",
    "Tout est prêt : reviens à la montre, appuie sur SELECT et parle. Haut et Bas changent de Bot ; garde SELECT appuyé pour la liste. Dans les réponses, Haut et Bas tournent les pages et BACK revient en arrière.",
    "Todo listo: vuelve al reloj, pulsa SELECT y habla. Arriba y Abajo cambian de Bot; mantén pulsado SELECT para ver la lista. En las respuestas, Arriba y Abajo pasan las páginas y BACK vuelve atrás."],
  style: ["Stile dei Bot",
    "Bot style",
    "Stil der Bots",
    "Style des Bots",
    "Estilo de los Bots"],
  styleHelp: ["Tocca quello che ti piace: cambia subito anche sull'orologio.",
    "Tap the one you like: the watch changes at once.",
    "Tippe auf deinen Favoriten: Die Uhr wechselt sofort.",
    "Touche celui qui te plaît : la montre change aussitôt.",
    "Toca el que te guste: el reloj cambia al momento."],
  s0: ["Origami",
    "Origami",
    "Origami",
    "Origami",
    "Origami"],
  s1: ["Iniziali",
    "Initials",
    "Initialen",
    "Initiales",
    "Iniciales"],
  s2: ["Ciclopi",
    "Cyclops",
    "Zyklopen",
    "Cyclopes",
    "Cíclopes"],
  s3: ["Sigilli",
    "Emblems",
    "Embleme",
    "Emblèmes",
    "Emblemas"],
  s4: ["Orbite",
    "Orbits",
    "Orbits",
    "Orbites",
    "Órbitas"],
  light: ["Luce", "Backlight",
    "Beleuchtung",
    "Éclairage",
    "Luz"],
  lightHelp: ["Mentre aspetti una risposta la luce resta accesa per un po'.", "While you wait for an answer the light stays on for a while.",
    "Während du auf eine Antwort wartest, bleibt das Licht eine Weile an.",
    "Pendant que tu attends une réponse, la lumière reste allumée un moment.",
    "Mientras esperas una respuesta, la luz se queda encendida un rato."],
  l0: ["Automatica: la gestisce l'orologio", "Automatic: the watch decides",
    "Automatisch: Die Uhr entscheidet",
    "Automatique : la montre décide",
    "Automática: decide el reloj"],
  l20: ["Accesa per 20 secondi", "On for 20 seconds",
    "20 Sekunden an",
    "Allumée 20 secondes",
    "Encendida 20 segundos"],
  l60: ["Accesa per 1 minuto", "On for 1 minute",
    "1 Minute an",
    "Allumée 1 minute",
    "Encendida 1 minuto"],
  l180: ["Accesa per 3 minuti", "On for 3 minutes",
    "3 Minuten an",
    "Allumée 3 minutes",
    "Encendida 3 minutos"],
  done: ["Fatto", "Done",
    "Fertig",
    "Terminé",
    "Listo"],
  logout: ["Esci", "Sign out",
    "Abmelden",
    "Se déconnecter",
    "Cerrar sesión"]
};
/* Texts used by the page's own script. */
var SCRIPT_TEXT = {
  again: ["Tocca ancora per uscire", "Tap again to sign out",
    "Zum Abmelden nochmal tippen",
    "Touche encore pour te déconnecter",
    "Toca otra vez para cerrar sesión"],
  as: ["Sei dentro come ", "Signed in as ",
    "Angemeldet als ",
    "Connecté en tant que ",
    "Has entrado como "],
  inside: ["Sei dentro.", "Signed in.",
    "Angemeldet.",
    "Connecté.",
    "Has entrado."],
  wait: ["Un attimo...", "One moment...",
    "Einen Moment ...",
    "Un instant...",
    "Un momento..."],
  waitKey: ["Entro e chiedo la chiave al tuo server...", "Signing in and asking your server for its key...",
    "Ich melde dich an und frage deinen Server nach dem Schlüssel ...",
    "Connexion et demande de la clé à ton serveur...",
    "Entrando y pidiendo la clave a tu servidor..."],
  noanswer: ["Nessuna risposta. Apri Wink sull'orologio e riprova.", "No answer. Open Wink on the watch and try again.",
    "Keine Antwort. Öffne Wink auf der Uhr und versuche es nochmal.",
    "Pas de réponse. Ouvre Wink sur la montre et réessaie.",
    "Sin respuesta. Abre Wink en el reloj e inténtalo de nuevo."],
  failed: ["Qualcosa non va. Riprova.", "Something went wrong. Try again.",
    "Etwas ist schiefgegangen. Versuche es nochmal.",
    "Quelque chose n'a pas marché. Réessaie.",
    "Algo ha ido mal. Inténtalo de nuevo."],
  needEmail: ["Scrivi la tua email.", "Type your email.",
    "Gib deine E-Mail-Adresse ein.",
    "Saisis ton adresse e-mail.",
    "Escribe tu correo."],
  needCode: ["Scrivi il codice.", "Type the code.",
    "Gib den Code ein.",
    "Saisis le code.",
    "Escribe el código."],
  needKey: ["Scrivi la chiave del server.", "Type the server key.",
    "Gib den Serverschlüssel ein.",
    "Saisis la clé du serveur.",
    "Escribe la clave del servidor."],
  badKey: ["Questa non è una chiave valida: inizia con B ed è lunga 87 caratteri.", "That isn't a valid key: it starts with B and is 87 characters long.",
    "Das ist kein gültiger Schlüssel: Er beginnt mit B und hat 87 Zeichen.",
    "Cette clé n'est pas valide : elle commence par B et compte 87 caractères.",
    "Esa clave no es válida: empieza por B y tiene 87 caracteres."],
  logout: ["Esci", "Sign out",
    "Abmelden",
    "Se déconnecter",
    "Cerrar sesión"]
};

var FIGURES = require("./figures");
var INKS = [["#b48cff", "#ffe94f", "#5cf08a", "#62e6ff"], ["#8b45f0", "#ffab1a", "#12a866", "#1fa8f5"], ["#43318f", "#a85a00", "#0b5a38", "#0a559c"]];

/* One Bot as SVG, from the same figures the watch draws (tools/make-figures.py). */
function figure(style, bot) {
  var facets = FIGURES.styles[style][bot], out = "", moons = ["", ""], o = FIGURES.orbit, i;
  function color(c) { return c < 3 ? INKS[c][bot] : c === 3 ? "#000" : "#fff"; }
  function points(f) { return f.slice(2).join(" "); }
  for (i = 0; i < facets.length; i++) {
    if (facets[i][1] === 2) {
      var a = facets[i][2] / 60 * Math.PI, t = o.tilt / 180 * Math.PI, x = o.rx * Math.cos(a), y = o.ry * Math.sin(a);
      moons[y < 0 ? 0 : 1] += '<circle cx="' + Math.round(x * Math.cos(t) - y * Math.sin(t)) + '" cy="' + Math.round(x * Math.sin(t) + y * Math.cos(t)) + '" r="16" fill="#fff" stroke="#000" stroke-width="9"/>';
    } else out += '<polygon points="' + points(facets[i]) + '" fill="' + color(facets[i][0]) + '"/>';
  }
  out = '<polygon points="' + points(facets[0]) + '" transform="translate(9 12)"/>' + moons[0] + out + moons[1];
  if (style === 1) {
    var d = FIGURES.glyphs["NPRH".charAt(bot)].split(" ").map(function (stroke) {
      return "M" + stroke.match(/../g).map(function (p) { var gx = p.charAt(0) - 2, gy = p.charAt(1) - 3; return (gx * 21 - gy * 4) + " " + gy * 19; }).join("L");
    }).join("");
    out += '<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="#000"><path d="' + d + '" stroke-width="31" transform="translate(8 8)"/><path d="' + d + '" stroke-width="31"/><path d="' + d + '" stroke="#fff" stroke-width="19"/></g>';
  }
  return '<svg viewBox="-122 -122 250 250" aria-hidden="true">' + out + "</svg>";
}

function styleCards(w) {
  var html = "", s, b;
  for (s = 0; s < FIGURES.styles.length; s++) {
    html += '<button class="st" role="radio" data-s="' + s + '"><b>' + w("s" + s) + "</b><span>";
    for (b = 0; b < 4; b++) html += figure(s, b);
    html += "</span></button>";
  }
  return '<div id="styles" role="radiogroup" aria-label="' + w("style") + '">' + html + "</div>";
}

function page(state) {
  var n = ORDER.indexOf(state.lang), words = {}, k;
  if (n < 0) n = 1;
  function w(id) { return TEXT[id][n]; }
  for (k in SCRIPT_TEXT) words[k] = SCRIPT_TEXT[k][n];
  function json(v) { return JSON.stringify(v).replace(/</g, "\\u003c"); }
  return (
    '<!DOCTYPE html><html lang="' + state.lang + '"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>Wink</title><style>" +
    "body{margin:0;background:#fff;color:#000;font:17px -apple-system,Roboto,Helvetica,Arial,sans-serif}" +
    "main{max-width:420px;margin:0 auto;padding:28px 20px 48px}" +
    "h1{display:inline-block;background:#000;color:#fff;font-size:30px;margin:0 0 10px;padding:4px 22px;transform:skewX(-10deg)}" +
    "h2{font-size:20px;margin:30px 0 4px}p{line-height:1.45;margin:8px 0}code{background:#ececff;padding:1px 4px;overflow-wrap:anywhere}" +
    "input,select,button{box-sizing:border-box;width:100%;border-radius:0;border:3px solid #000;padding:13px;margin-top:12px;font:inherit;background:#fff;color:#000}" +
    "button{background:#b48cff;font-weight:700;box-shadow:5px 5px 0 #000}" +
    "button.q{background:#fff;font-weight:400;box-shadow:none}" +
    ".st{display:block;text-align:left;background:#fff;box-shadow:none;padding:0 0 8px;transition:transform .15s}" +
    ".st b{display:inline-block;margin:-3px 0 4px -3px;padding:3px 16px;background:#fff;color:#000;border:3px solid #000;font-size:15px}" +
    ".st span{display:flex;padding:0 10px}.st svg{width:25%;height:auto}" +
    ".st[aria-checked=true]{box-shadow:6px 6px 0 #000;transform:translate(-3px,-3px)}.st[aria-checked=true] b{background:#000;color:#fff}" +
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
    "<h2>" + w("style") + "</h2><p>" + w("styleHelp") + "</p>" + styleCards(w) +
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
    "function each(f){var n=document.querySelectorAll('.st');for(var i=0;i<n.length;i++)f(n[i])}" +
    "function seed(){var a=new Uint8Array(48),s='',i;window.crypto.getRandomValues(a);" +
    "for(i=0;i<a.length;i++)s+=(a[i]<16?'0':'')+a[i].toString(16);return s}" +
    "function say(t){$('msg').textContent=t||''}" +
    "function busy(b){var n=document.querySelectorAll('button');for(var i=0;i<n.length;i++)n[i].disabled=b}" +
    "var outArmed=false;" +
    "function render(){outArmed=false;$('logout').textContent=W.logout;show('in',S.signedIn&&S.hasKey);show('out',!S.signedIn);show('s1',S.step!=='code');show('s2',S.step==='code');" +
    "show('key',S.signedIn&&!S.hasKey);$('logout2').textContent=W.logout;$('why').textContent=S.why||'';" +
    "$('light').value=String(S.light);each(function(b){b.setAttribute('aria-checked',String(+b.getAttribute('data-s')===S.style))});$('who').textContent=S.email?W.as+S.email:W.inside;say(S.message)}" +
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
    "each(function(b){b.onclick=function(){S.style=+b.getAttribute('data-s');render();act({action:'settings',style:S.style})}});" +
    "function out(e){if(!outArmed){outArmed=true;e.target.textContent=W.again;return}act({action:'logout'})}$('logout').onclick=$('logout2').onclick=out;" +
    "$('done').onclick=function(){location.href=RET+encodeURIComponent(JSON.stringify({action:'done'}))};" +
    "render();" +
    "</script></html>"
  );
}

module.exports = function configUrl(state) {
  return "data:text/html;charset=utf-8," + encodeURIComponent(page(state));
};
