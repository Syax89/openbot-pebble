// A fake phone for the emulator: no account, no server, no network. Installed by tools/demo/run.sh.
// Say anything to get an answer in three pages; a sentence with "lab" fails, one with "calendar" asks to sign in,
// one with "style" goes through the five styles.
var A=[["Nova",0],["Planner",1],["Research",2],["Home lab",3]],cur=0,gen=0;
var S={SETUP:0,READY:1,BUSY:2,REPLY:3,ERROR:4};
var q=[],on=false;function pump(){if(on||!q.length)return;on=true;Pebble.sendAppMessage(q[0],function(){q.shift();on=false;pump();},function(){on=false;setTimeout(pump,300);});}
function send(m){q.push(m);pump();}
function show(s,st,t){var m={STATE:s,STATUS:st,AGENT:A[cur][0],BOT:A[cur][1],ID:"id"+cur};if(t!==undefined)m.TEXT=t;send(m);}
function later(ms,f){var g=gen;setTimeout(function(){if(g===gen)f();},ms);}
function hello(first){gen++;show(S.BUSY,"Mi collego");later(first?1500:900,function(){send({AGENTS:A.map(function(a,i){return a[0]+"\tid"+i+"\t"+a[1];}).join("\n"),INDEX:cur});show(S.READY,"Premi per parlare","");});}
Pebble.addEventListener("ready",function(){send({LIGHT:60,LANG:0/*lang*/,STYLE:0/*style*/});hello(true);});
Pebble.addEventListener("appmessage",function(e){var p=e.payload;
 if(p.CMD===1)return hello();
 if(p.ID)cur=+String(p.ID).slice(2);
 if(p.CMD===3){cur=+String(p.TEXT).slice(2);return;}
 if(p.CMD===2&&/style/i.test(p.TEXT)){gen++;show(S.READY,"Premi per parlare","");[1,2,3,4,0].forEach(function(st,i){later(1800+i*1500,function(){send({LIGHT:60,STYLE:st});});});return;}
 if(p.CMD===2){gen++;show(S.BUSY,"Invio");
  if(/lab/i.test(p.TEXT))return later(1500,function(){show(S.ERROR,"Riprova","Not sent.\nNo internet.");});
  if(/calendar/i.test(p.TEXT))return later(1500,function(){show(S.SETUP,"Serve","Open Wink's settings in the Pebble app, sign in, then press Check again.");});
  later(1800,function(){show(S.BUSY,"Sta pensando");});later(4300,function(){show(S.BUSY,"Sta lavorando");});
  later(6800,function(){show(S.REPLY,"Premi per parlare","Take the 9:15 train: it gets to Bologna at 10:40 with no changes.\n\nFrom the station the museum is a 20 minute walk. Your visit starts at 11:30, so there is time for a coffee.\n\nTrains back leave every hour until 21:10.");});}
});
