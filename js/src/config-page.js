/*
 * The settings page, shown by the Pebble app on the phone as a data: URL.
 *
 * On current Pebble apps it talks to PKJS while open (Pebble.sendMessage). On older ones it falls
 * back to the classic flow: close with data, reopen for the next step. In both cases it sends a
 * random seed from the WebView's CSPRNG, because PKJS on iOS has none of its own.
 */
function page(state) {
  var json = JSON.stringify(state).replace(/</g, "\\u003c");
  return (
    '<!DOCTYPE html><html lang="it"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>OpenBot</title><style>" +
    "body{margin:0;background:#101014;color:#f2f2f4;font:17px -apple-system,Helvetica,Arial,sans-serif}" +
    "main{max-width:420px;margin:0 auto;padding:28px 20px}" +
    "h1{font-size:28px;margin:0 0 6px}p{line-height:1.4;color:#b9b9c2}" +
    "input,select,button{box-sizing:border-box;width:100%;border-radius:12px;border:0;padding:14px;margin-top:12px;font-size:17px}" +
    "input,select{background:#1e1e25;color:#fff}" +
    "button{background:#ff5c00;color:#fff;font-weight:600}" +
    "button.q{background:#1e1e25;color:#b9b9c2;font-weight:400}" +
    "h2{font-size:20px;margin:24px 0 4px}.chk{display:flex;align-items:center;gap:10px;margin-top:14px;color:#b9b9c2}.chk input{width:auto;margin:0}button:disabled{opacity:.45}#msg{margin-top:16px;min-height:1.4em;color:#ffb27a}" +
    ".hide{display:none}" +
    "</style><main><h1>OpenBot</h1>" +
    '<div id="out"><p>Entra con lo stesso account che usi su OpenBot. Ti arriva un codice per email.</p>' +
    '<div id="s1"><input id="email" type="email" placeholder="La tua email" autocomplete="email" autocapitalize="off">' +
    '<button id="send">Mandami il codice</button></div>' +
    '<div id="s2" class="hide"><input id="code" placeholder="Codice ricevuto per email" autocomplete="one-time-code" autocapitalize="off" autocorrect="off">' +
    '<button id="enter">Entra</button><button id="back" class="q">Ricomincia</button></div></div>' +
    '<div id="in" class="hide"><p id="who"></p><p>Tutto pronto: torna sull\'orologio, tocca Parla o premi SELECT e parla. Su e Giù cambiano Bot; per sceglierlo dalla lista tocca «☰ Bot» in alto a sinistra (oppure tieni premuto SELECT dalla schermata del Bot). Nelle risposte lunghe Su e Giù scorrono le pagine; BACK o uno swipe a destra tornano indietro, e dalla schermata del Bot BACK esce.</p>' +
    '<h2>Luce</h2><p>Quando aspetti una risposta, la luce dell\'orologio resta accesa per un po\'. Poi torna automatica (meno batteria).</p>' +
    '<select id="light"><option value="0">Automatica: la gestisce l\'orologio</option><option value="20">Accesa per 20 secondi</option>' +
    '<option value="60">Accesa per 1 minuto</option><option value="180">Accesa per 3 minuti</option></select>' +
    '<button id="done">Fatto</button><button id="logout" class="q">Esci</button></div>' +
    '<div id="msg"></div></main><script>' +
    "var S=" + json + ";" +
    "var R=/[?&]return_to=([^&]+)/.exec(location.search),RET=R?decodeURIComponent(R[1]):'';if(!/^(pebblejs|pebble-js):\\/\\/[a-z]/.test(RET))RET='pebblejs://close#';" +
    "var live=!!(window.Pebble&&window.Pebble.sendMessage);" +
    "function $(i){return document.getElementById(i)}" +
    "function show(i,v){$(i).className=v?'':'hide'}" +
    "function seed(){var a=new Uint8Array(48),s='',i;window.crypto.getRandomValues(a);" +
    "for(i=0;i<a.length;i++)s+=(a[i]<16?'0':'')+a[i].toString(16);return s}" +
    "function say(t){$('msg').textContent=t||''}" +
    "function busy(b){var n=document.querySelectorAll('button');for(var i=0;i<n.length;i++)n[i].disabled=b}" +
    "var outArmed=false;" +
    "function render(){outArmed=false;$('logout').textContent='Esci';show('in',S.signedIn);show('out',!S.signedIn);show('s1',S.step!=='code');show('s2',S.step==='code');" +
    "$('light').value=String(S.light);$('who').textContent=S.email?'Sei dentro come '+S.email:'Sei dentro.';say(S.message)}" +
    "function act(m){m.seed=seed();" +
    "if(!live){location.href=RET+encodeURIComponent(JSON.stringify(m));return}" +
    "busy(true);say('Un attimo...');" +
    "var t=setTimeout(function(){busy(false);say('Nessuna risposta. Apri l\\'app OpenBot sull\\'orologio e riprova.')},40000);" +
    "Pebble.sendMessage('pkjs',m).then(function(r){clearTimeout(t);busy(false);" +
    "if(!r||r.error||!r.state){say('L\\'app sull\\'orologio non risponde. Aprila e riprova.');return}" +
    "S=r.state;render()},function(){clearTimeout(t);busy(false);say('Qualcosa non va. Riprova.')})}" +
    "$('send').onclick=function(){var e=$('email').value.trim();if(e.indexOf('@')<1){say('Scrivi la tua email.');return}act({action:'start',email:e})};" +
    "$('enter').onclick=function(){var c=$('code').value.trim();if(!c){say('Scrivi il codice.');return}act({action:'verify',code:c})};" +
    "$('back').onclick=function(){act({action:'reset'})};" +
    "$('light').onchange=function(){act({action:'settings',light:parseInt($('light').value,10)})};" +
    "$('logout').onclick=function(){if(!outArmed){outArmed=true;$('logout').textContent='Tocca ancora per uscire';return}act({action:'logout'})};" +
    "$('done').onclick=function(){location.href=RET+encodeURIComponent(JSON.stringify({action:'done'}))};" +
    "render();" +
    "</script></html>"
  );
}

module.exports = function configUrl(state) {
  return "data:text/html;charset=utf-8," + encodeURIComponent(page(state));
};
