/* ---------- boot: load the day file, then start the app ---------- */
var PN_PACK="fn_daypack", PN_BUILD=46;
var PN_OFFLINE=location.hostname.endsWith(".github.io")||location.hostname==="localhost"||location.hostname==="127.0.0.1";
(function(){
  function lsj(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}}
  function start(p){window.DD=p;var e=document.getElementById("nopack");if(e)e.hidden=true;
    var s=document.createElement("script");s.src="app.js";document.body.appendChild(s)}
  window.PN_start=start;
  if(PN_OFFLINE&&"serviceWorker" in navigator){navigator.serviceWorker.register("sw.js").catch(function(){})}
  if(navigator.storage&&navigator.storage.persist){navigator.storage.persist().catch(function(){})}
  var p=lsj(PN_PACK);
  if(p&&p.legs){start(p);return}
  var sd=document.getElementById("seed");if(sd){try{var q0=JSON.parse(sd.textContent);if(q0&&q0.legs){try{localStorage.setItem(PN_PACK,JSON.stringify(q0))}catch(e){}start(q0);return}}catch(e){}}
  document.getElementById("nopack").hidden=false;
  // Artifact: fetch the day file Claude saved to the account.
  var tries=0;(function wait(){
    if(window.claude&&window.claude.use){
      Promise.all([window.claude.use("db"),window.claude.use("user")]).then(function(r){
        if(!r[0]||!r[1])return;return r[1].id().then(function(id){if(!id)return;
          return r[0].collection("data/users/"+id).doc("daypack").get().then(function(d){
            if(!d.exists)return;var v=JSON.parse(JSON.stringify(d.data()));var q=v.pack?JSON.parse(v.pack):null;
            if(q&&q.legs){try{localStorage.setItem(PN_PACK,JSON.stringify(q))}catch(e){}start(q)}})})}).catch(function(){})
    }else if(++tries<40)setTimeout(wait,250)})();
})();

/* ---------- transfer file: artifact <-> offline app ---------- */
function pnExport(say){if(window.flushNow)try{flushNow()}catch(_){}
  var p=null;try{p=JSON.parse(localStorage.getItem(PN_PACK)||"null")}catch(_){}
  var z=new Date().toISOString().slice(11,16).replace(":","");
  var name="Plannotes_"+(p?p.day:"empty")+"_"+(PN_OFFLINE?"from-iPad":"to-iPad")+"_"+z+"Z.json";
  return pnSaveText(name,JSON.stringify(pnBundle())).then(function(r){say(r==="declined"?"Not saved.":"Transfer file ready: "+name)})}
window.pnExport=pnExport;window.PN_OFFLINE=PN_OFFLINE;
function pnStore(){var o={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);
  if(k===PN_PACK||k==="fn_pending")continue;try{o[k]=JSON.parse(localStorage.getItem(k))}catch(e){}}return o}
function pnBundle(){var p=null;try{p=JSON.parse(localStorage.getItem(PN_PACK)||"null")}catch(e){}
  return {kind:"plannotes-bundle",v:1,made:Date.now(),from:PN_OFFLINE?"offline":"artifact",pack:p,store:pnStore()}}
function pnMerge(store){var changed=[];
  Object.keys(store||{}).forEach(function(k){var inc=store[k],loc=null;try{loc=JSON.parse(localStorage.getItem(k)||"null")}catch(e){}
    var out=null;
    if(loc==null)out=inc;
    else if(k==="fn_logbook"&&inc&&inc.entries){out=Object.assign({},loc);out.entries=Object.assign({},inc.entries,loc.entries||{});
}
    else if(k==="fn_days"&&Array.isArray(inc)){var m={};inc.concat(loc||[]).forEach(function(d){if(d&&d.day&&!m[d.day])m[d.day]=d});out=Object.keys(m).map(function(x){return m[x]})}
    else if(inc&&typeof inc==="object"&&typeof inc.updated==="number"&&(typeof loc!=="object"||(inc.updated>(loc.updated||0))))out=inc;
    if(out!=null&&JSON.stringify(out)!==JSON.stringify(loc)){try{localStorage.setItem(k,JSON.stringify(out));changed.push(k)}catch(e){}}});
  return changed}
function pnImportText(txt){var b;try{b=JSON.parse(txt)}catch(e){return {err:"That file isn't a Plannotes file."}}
  var pack=null,changed=[];
  if(b&&b.kind==="plannotes-day")pack=b;
  else if(b&&b.kind==="plannotes-bundle"){pack=b.pack;changed=pnMerge(b.store)}
  else return {err:"That file isn't a Plannotes file."};
  var cur=null;try{cur=JSON.parse(localStorage.getItem(PN_PACK)||"null")}catch(e){}
  var newDay=false;
  if(pack&&pack.legs&&(!cur||pack.day!==cur.day||(pack.updated||0)>(cur.updated||0))){localStorage.setItem(PN_PACK,JSON.stringify(pack));newDay=true}
  if(changed.length){var pend=[];try{pend=JSON.parse(localStorage.getItem("fn_pending")||"[]")}catch(e){}
    changed.forEach(function(k){var m=/^fn_((leg|ink)_.+)$/.exec(k);if(m&&pend.indexOf(m[1])<0)pend.push(m[1])});
    localStorage.setItem("fn_pending",JSON.stringify(pend))}
  return {pack:pack,newDay:newDay,changed:changed}}
async function pnSaveText(name,txt){var blob=new Blob([txt],{type:"application/json"});
  if(window.claude&&window.claude.use){try{var dl=await window.claude.use("downloads");if(dl){await dl.save({filename:name,data:blob});return "saved"}}catch(e){if(e&&e.code==="declined")return "declined"}}
  try{var f=new File([blob],name,{type:"application/json"});if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f]});return "shared"}}catch(e){if(e&&e.name==="AbortError")return "declined"}
  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},4000);return "downloaded"}
function pnSheet(open){var sh=document.getElementById("xsheet");if(!open){sh.hidden=true;return}
  var p=null;try{p=JSON.parse(localStorage.getItem(PN_PACK)||"null")}catch(e){}
  document.getElementById("x-day").textContent=p?(p.daytxt||p.day)+" · day file from "+new Date(p.updated||0).toUTCString().slice(5,22)+"Z":"No day loaded";
  document.getElementById("x-where").textContent=PN_OFFLINE?"This is the offline app. It works with no signal. Before the flight, import the transfer file from Claude. After it, export and send the file back to Claude.":"This is the Claude version. Export a transfer file before you fly, then import it in the offline app on the iPad.";
  document.getElementById("x-ver").textContent="build "+PN_BUILD;document.getElementById("x-msg").textContent="";sh.hidden=false}
function pnMsg(t){document.getElementById("x-msg").textContent=t}
document.addEventListener("click",function(e){var t=e.target.closest&&e.target.closest("[data-x]");if(!t)return;var a=t.dataset.x;
  if(a==="open")pnSheet(true);else if(a==="close")pnSheet(false);
  else if(a==="export")pnExport(pnMsg);
  else if(a==="import")document.getElementById("x-file").click()});
document.addEventListener("change",function(e){if(e.target.id!=="x-file"||!e.target.files[0])return;var f=e.target.files[0];
  f.text().then(function(txt){var r=pnImportText(txt);e.target.value="";
    if(r.err){pnMsg(r.err);return}
    var n=r.changed.length;
    pnMsg((r.newDay?"Day loaded: "+(r.pack.daytxt||r.pack.day)+". ":"")+(n?n+" saved item"+(n>1?"s":"")+" merged. ":"Nothing new to merge. ")+"Reopening…");
    setTimeout(function(){location.reload()},900)})});

