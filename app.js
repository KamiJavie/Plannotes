// Day data comes from the day file (window.DD): Claude writes it to the account, and the offline app imports it.
const DD=window.DD;
const DAY=DD.day, LIM=DD.lim, DAYCREW=DD.crew, LEGS=DD.legs, COMMON=DD.common, PREV=DD.prev||null, FO=DD.fo||{name:"",id:""};
document.querySelector(".daytxt").textContent=DD.daytxt||"";
document.querySelector(".tail").textContent=DD.tail||"";
let prevDone=false;
async function archivePrev(){if(prevDone||!PREV||!PREV.legs)return;prevDone=true;
  try{if(DAYS.some(d=>d.day===PREV.day))return;
  let tb=0,tf=0;const legs=[];
  for(const l of PREV.legs){const k=`leg_${PREV.day}_${l.id}`;let v=lsGet("fn_"+k);
    if(db&&uid){try{const s=await db.collection("data/users/"+uid).doc(k).get();if(s.exists){const d=JSON.parse(JSON.stringify(s.data()));if(!v||(d.updated||0)>=(v.updated||0))v=d}}catch(e){}}
    const t=(v&&v.t)||{},r=(v&&v.r)||{},b=diff(t.out,t.in),f=diff(t.off,t.on);if(b!=null)tb+=b;if(f!=null)tf+=f;
    legs.push({id:l.id,sec:`${l.depi}-${l.arri}`,out:t.out||"",in:t.in||"",blk:hm(b),flt:hm(f)});
    const fn=l.id.slice(3),ldz=l.dz||PREV.dz,lk=`2P${fn}-${ldz}`;
    if(!LOGBOOK.entries[lk]&&["out","off","on","in"].every(x=>toMin(t[x])!=null))
      LOGBOOK.entries[lk]={day:ldz,date:ldz,fn,dep:l.dep,arr:l.arr,sec:`${l.depi}-${l.arri}`,tail:PREV.tail,ac:r.ac||PREV.ac,capt:(r.cpn||"").trim()||PREV.capt,out:t.out,off:t.off,on:t.on,in:t.in,to:r.to||r.pf||"",lb:r.lb||r.pf||""}}
  const rec={day:PREV.day,label:PREV.label,tail:PREV.tail,legs,tb:hm(tb),tf:hm(tf),auto:true};
  DAYS=[rec,...DAYS.filter(d=>d.day!==PREV.day)].slice(0,60);await syncDays();
  const cl={closed:Date.now(),at:nowZ(),...rec};lsSet("fn_closed_"+PREV.day,cl);
  if(db&&uid&&navigator.onLine){try{await db.collection("data/users/"+uid).doc("closed_"+PREV.day).set(cl)}catch(e){}}
  syncLog()}catch(e){}
}

const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const toMin=h=>{if(!/^\d{4}$/.test(h||""))return null;const H=+h.slice(0,2),M=+h.slice(2);if(H>23||M>59)return null;return H*60+M};
const hm=m=>m==null?"—":`${Math.floor(m/60)}:${String(m%60).padStart(2,"0")}`;
const hmToMin=s=>{const [a,b]=s.split(":");return +a*60+ +b};
const diff=(a,b)=>{const x=toMin(a),y=toMin(b);if(x==null||y==null)return null;return (y-x+1440)%1440};
const sdelta=(plan,act)=>{const p=toMin(plan),a=toMin(act);if(p==null||a==null)return null;let d=a-p;if(d>720)d-=1440;if(d<-720)d+=1440;return d};
const fmtD=d=>d==null?"":(d===0?"on time":(d>0?"+"+d:"−"+(-d))+" min");
const nowZ=()=>{const d=new Date();return String(d.getUTCHours()).padStart(2,"0")+String(d.getUTCMinutes()).padStart(2,"0")};
const plusPHT=z=>{const m=toMin(z);return m==null?"":hm((m+480)%1440).padStart(5,"0").replace(":","")+"L"};
const n=v=>{const x=parseInt(String(v||"").replace(/[^\d-]/g,""),10);return isNaN(x)?null:x};

/* ---------- state + storage ---------- */
const state={};   // legId -> {t:{},f:{},w:{},atc:{},wx:{}}
const ink={};     // legId -> {padKey:[strokes]}
LEGS.forEach(l=>{state[l.id]={t:{},f:{},w:{},atc:{},wx:{}};ink[l.id]={}});
let db=null, uid=null, mode="none";
const saveEl=$("#save"), saveTxt=$("#savetxt");
function setSave(cls,txt){saveEl.className="save "+cls;saveTxt.textContent=txt;saveEl.title=txt;saveEl.setAttribute("aria-label",txt)}
const timers={};
function lsGet(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function key(kind,id){return `${kind}_${DAY}_${id}`}
function queue(kind,id){
  const k=key(kind,id); clearTimeout(timers[k]);
  setSave("busy","Saving…");
  timers[k]=setTimeout(()=>{delete timers[k];persist(kind,id)},900);
  if(kind==="leg")queueLog();
}
function markPending(k,on){const p=new Set(lsGet("fn_pending")||[]);on?p.add(k):p.delete(k);lsSet("fn_pending",[...p])}
const pendingList=()=>lsGet("fn_pending")||[];
async function persist(kind,id,retry){
  const k=key(kind,id), body={...(kind==="leg"?state[id]:{pads:ink[id]}),updated:Date.now()};
  lsSet("fn_"+k,body); markPending(k,true);
  if(!navigator.onLine){setSave("local","Offline · saved on this device, syncs when back online");return}
  if(db&&uid){
    try{await db.collection("data/users/"+uid).doc(k).set(body);markPending(k,false);
      const p=pendingList().length;setSave(p?"busy":"ok",p?"Syncing…":"Saved to your account")}
    catch(e){
      if(e&&e.code==="unavailable"&&!retry){setTimeout(()=>persist(kind,id,true),1200+Math.random()*800)}
      else setSave("local","Saved on this device, syncs when back online")
    }
  } else setSave("local","Saved on this device only");
}
function flush(){for(const k of pendingList()){const [kind,,id]=k.split("_");if(state[id])persist(kind,id)}}
window.addEventListener("online",flush);
// iPadOS can kill a page in the background without warning: write anything still waiting the moment it is hidden.
function flushNow(){for(const k of Object.keys(timers)){clearTimeout(timers[k]);delete timers[k];const p=k.split("_");persist(p[0],p.slice(2).join("_"))}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")flushNow()});
window.addEventListener("pagehide",flushNow);
window.addEventListener("offline",()=>setSave("local","Offline · saving on this device"));
async function loadAll(){
  // local first, so the page is usable immediately
  LEGS.forEach(l=>{
    const a=lsGet("fn_"+key("leg",l.id)); if(a) state[l.id]=Object.assign(state[l.id],a);
    const b=lsGet("fn_"+key("ink",l.id)); if(b&&b.pads) ink[l.id]=b.pads;
  });
  render();
  setSave("local","Saved on this device only");
  try{
    if(!window.claude||!window.claude.use){archivePrev();return}
    const [d,u]=await Promise.all([window.claude.use("db"),window.claude.use("user")]);
    if(!d||!u){archivePrev();return}
    const id=await u.id(); if(!id){archivePrev();return}
    db=d; uid=id;
    const t=setTimeout(()=>setSave("local","Saved on this device only"),10000);
    for(const l of LEGS){
      for(const kind of ["leg","ink"]){
        const snap=await db.collection("data/users/"+uid).doc(key(kind,l.id)).get();
        if(snap.exists){
          // Account snapshots come back frozen (read-only). Copy them, or every later edit and erase is silently ignored.
          const v=JSON.parse(JSON.stringify(snap.data()));
          const loc=lsGet("fn_"+key(kind,l.id));
          if(!loc||(v.updated||0)>=(loc.updated||0)){
            if(kind==="leg"){const {updated,...rest}=v;state[l.id]=Object.assign({t:{},f:{},w:{},atc:{},wx:{}},rest)}
            else ink[l.id]=v.pads||{};
          }
        }
      }
    }
    clearTimeout(t); metaFlush();
    try{const ls=await db.collection("data/users/"+uid).doc("lib").get();
      if(ls.exists){const v=JSON.parse(JSON.stringify(ls.data()));
        if((v.updated||0)>=(LIB.updated||0)){LIB=Object.assign({},v);LIB.lists=LIB.lists||{};LIB.last=LIB.last||{};lsSet("fn_lib",LIB)} else saveLib()}
      else if(LIB.updated) saveLib()}catch(e){}
    try{const lg=await db.collection("data/users/"+uid).doc("logbook").get();
      if(lg.exists){const v=JSON.parse(JSON.stringify(lg.data()));LOGBOOK={entries:Object.assign({},LOGBOOK.entries,v.entries||{})}}}catch(e){}
    logLoaded=true; syncLog();
    await loadDayState();
    try{const dp=await db.collection("data/users/"+uid).doc("daypack").get();
      {const v=dp.exists?JSON.parse(JSON.stringify(dp.data())):{};const p=v.pack?JSON.parse(v.pack):null;
        if(!p||(p.updated||0)<(DD.updated||0))await db.collection("data/users/"+uid).doc("daypack").set({pack:JSON.stringify(DD),updated:DD.updated||0});
        else if((p.updated||0)>(DD.updated||0)){lsSet(PN_PACK,p);
          nudge(`<span>New day file from Claude: ${esc(p.daytxt||p.day)}</span><button type="button" class="now" data-nb="load">Load it</button>`,{load:()=>location.reload()})}}}catch(e){}
    await archivePrev();
    setSave("ok","Saved to your account");
    render();
    flush();
  }catch(e){setSave("local","Saved on this device only");archivePrev()}
}

/* ---------- ink ---------- */
let penColor="ink", erasing=false, fingerInk=false;
const pads=[];
function cssVar(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim()}
const COL={ink:"--ink",cy:"--cy",or:"--or",rd:"--rd"};
let colCache={};
function colOf(c){return colCache[c]||(colCache[c]=cssVar(COL[c]||"--ink"))}
function encode(pts){return pts.map(p=>p.join(",")).join(";")}
function decode(s){return s?s.split(";").map(p=>p.split(",").map(Number)):[]}
// Decoded points are cached per stroke, so redraws and the eraser don't re-parse every stroke on every move.
const DEC=new WeakMap();function ptsOf(st){let v=DEC.get(st);if(!v){v=decode(st.p);DEC.set(st,v)}return v}
// Drop points that sit within 1 unit (of 1000) of the line through their neighbours: invisible on screen, ~half the storage.
function simplify(p,eps){if(p.length<3)return p;const keep=new Uint8Array(p.length);keep[0]=keep[p.length-1]=1;const st=[[0,p.length-1]];
  while(st.length){const [a,b]=st.pop();let m=-1,dm=eps;
    for(let i=a+1;i<b;i++){const d=ptSeg(p[i],p[a],p[b]);if(d>dm){dm=d;m=i}}
    if(m>0){keep[m]=1;st.push([a,m],[m,b])}}
  return p.filter((_,i)=>keep[i])}
class Pad{
  constructor(wrap,legId,k,ratio){
    this.wrap=wrap;this.leg=legId;this.k=k;this.ratio=ratio;
    this.c=wrap.querySelector("canvas");this.ctx=this.c.getContext("2d");
    this.cur=null;this.lastScrollY=null;
    this.c.style.aspectRatio=String(ratio);
    ["pointerdown","pointermove","pointerup","pointercancel","pointerleave"].forEach(e=>this.c.addEventListener(e,ev=>this[e](ev)));
    // iOS holds Pencil input for ~1s after each lift while it waits for tap / double-tap / scribble gestures.
    // Cancelling the underlying touch events for the stylus turns those recognisers off on the pad.
    const stop=e=>{for(const t of e.changedTouches){if(t.touchType==="stylus"||fingerInk||erasing){e.preventDefault();return}}};
    ["touchstart","touchmove","touchend","touchcancel"].forEach(ev=>this.c.addEventListener(ev,stop,{passive:false}));
    this.c.addEventListener("contextmenu",e=>e.preventDefault());
    this.c.addEventListener("selectstart",e=>e.preventDefault());
    this.resize(); pads.push(this);
  }
  get strokes(){return (ink[this.leg][this.k] ||= [])}
  resize(){const r=this.c.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
    this.w=r.width;this.h=r.width/this.ratio;this.c.width=Math.round(this.w*dpr);this.c.height=Math.round(this.h*dpr);
    this.ctx.setTransform(dpr,0,0,dpr,0,0);this.redraw()}
  pt(e){const r=this.c.getBoundingClientRect();const s=1000/r.width;
    return [Math.round((e.clientX-r.left)*s),Math.round((e.clientY-r.top)*s),Math.round((e.pointerType==="pen"?(e.pressure||.5):.5)*100)]}
  // In eraser mode a finger erases too (most people rub out with a finger), whatever the finger toggle says.
  allowed(e){return e.pointerType==="pen"||e.pointerType==="mouse"||fingerInk||erasing}
  ring(e,show){
    const r=this.wrap.querySelector(".ering"); if(!r)return;
    if(!show||!erasing){r.style.display="none";return}
    const b=this.c.getBoundingClientRect(), d=2*26*b.width/1000;
    r.style.width=r.style.height=d+"px"; r.style.left=(e.clientX-b.left)+"px"; r.style.top=(e.clientY-b.top)+"px"; r.style.display="block";
  }
  pointerdown(e){
    if(!this.allowed(e)){this.lastScrollY=e.clientY;return}
    e.preventDefault();try{this.c.setPointerCapture(e.pointerId)}catch(_){}
    if(erasing){const p=this.pt(e);this.cur={erase:true,last:p,removed:[]};this.ring(e,true);this.erase(p,p);return}
    this.cur={c:penColor,p:[this.pt(e)]};
  }
  pointermove(e){
    if(this.lastScrollY!=null&&e.pointerType==="touch"&&!fingerInk){window.scrollBy(0,this.lastScrollY-e.clientY);this.lastScrollY=e.clientY;return}
    if(erasing&&(this.cur||e.pointerType==="pen"))this.ring(e,true);
    if(!this.cur)return; e.preventDefault();
    const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];
    for(const ev of (evs.length?evs:[e])){
      const p=this.pt(ev);
      if(this.cur.erase){this.erase(this.cur.last,p);this.cur.last=p;continue}
      const q=this.cur.p[this.cur.p.length-1];
      if(Math.abs(p[0]-q[0])+Math.abs(p[1]-q[1])<3)continue;
      this.cur.p.push(p);this.seg(this.cur.c,this.cur.p,this.cur.p.length-1);
    }
  }
  pointerup(e){
    this.lastScrollY=null;
    if(e.pointerType!=="pen"||e.type!=="pointerup")this.ring(e,false);
    if(!this.cur)return;
    if(!this.cur.erase&&this.cur.p.length){
      if(this.cur.p.length===1){this.cur.p.push([this.cur.p[0][0]+1,this.cur.p[0][1],this.cur.p[0][2]]);this.redraw()}
      const st={c:this.cur.c,p:encode(simplify(this.cur.p,1))};
      this.strokes.push(st);hist.push({leg:this.leg,k:this.k,add:st});
      queue("ink",this.leg);notesGrow(this,st);
    }
    if(this.cur.erase&&this.cur.removed.length){hist.push({leg:this.leg,k:this.k,removed:this.cur.removed});queue("ink",this.leg)}
    this.cur=null;this.mark();
  }
  pointercancel(e){this.pointerup(e)} pointerleave(e){this.ring(e,false)}
  // Stroke eraser: removes any stroke the eraser path touches. Tests the eraser's path segment against every
  // stroke segment, so fast Pencil movement and sparse stroke points can't slip past it.
  erase(a,b){
    const R=26, keep=[], gone=[];
    for(const s of this.strokes){
      const pts=ptsOf(s); let hit=false;
      for(let i=0;i<pts.length&&!hit;i++){
        const q=pts[i], r=pts[i-1]||q;
        if(segDist(a,b,r,q)<R)hit=true;
      }
      (hit?gone:keep).push(s);
    }
    if(gone.length){ink[this.leg][this.k]=keep;if(this.cur&&this.cur.removed)this.cur.removed.push(...gone);this.redraw()}
  }
  seg(c,pts,i){
    const s=this.w/1000,ctx=this.ctx,a=pts[i-1],b=pts[i];
    ctx.strokeStyle=colOf(c);ctx.lineCap="round";ctx.lineJoin="round";
    ctx.lineWidth=Math.max(1,(1.1+ (b[2]/100)*1.9)*s*1000/600);
    ctx.beginPath();ctx.moveTo(a[0]*s,a[1]*s);ctx.lineTo(b[0]*s,b[1]*s);ctx.stroke();
  }
  redraw(){
    this.ctx.clearRect(0,0,this.w,this.h);
    for(const st of this.strokes){const p=ptsOf(st);for(let i=1;i<p.length;i++)this.seg(st.c,p,i)}
    this.mark();
  }
  mark(){this.wrap.classList.toggle("has",this.strokes.length>0)}
}
let lastPad=null;
const hist=[];
function ptSeg(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy;let t=L?((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));return Math.hypot(p[0]-(a[0]+t*dx),p[1]-(a[1]+t*dy))}
function cross(o,a,b){return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])}
function segDist(a,b,c,d){
  const d1=cross(c,d,a),d2=cross(c,d,b),d3=cross(a,b,c),d4=cross(a,b,d);
  if(((d1>0&&d2<0)||(d1<0&&d2>0))&&((d3>0&&d4<0)||(d3<0&&d4>0)))return 0; // the two segments cross
  return Math.min(ptSeg(a,c,d),ptSeg(b,c,d),ptSeg(c,a,b),ptSeg(d,a,b))}
/* ---------- clearance pad: OFP routing printed under the ink ---------- */
const CLR_R=1.5;
function clrLayout(l){const H=1000/CLR_R,fs=36,lh=92,gap=34,cw=fs*0.7,x0=30,toks=RTOK(l),it=[];
  it.push({t:`CLEARED TO ${pinfo(l).aa} VIA`,x:x0,y:52,fs:24,c:"mu"});
  let x=x0,y=140;
  toks.forEach(t=>{const w=t.length*cw;if(x>x0&&x+w>1000-x0){x=x0;y+=lh}
    it.push({t,x,y,fs,c:(t.includes("/")||isProc(t))?"cy":/^[A-Z]{1,2}\d{1,3}[A-Z]?$/.test(t)?"gd":"tx"});x+=w+gap});
  const fy=H-40;[["RWY ______",x0],["INIT ALT ________",230],["SQK ________",520],["DEP FREQ ________",740]].forEach(([t,fx])=>it.push({t,x:fx,y:fy,fs:24,c:"mu"}));
  return it}
function clrBG(l){return `<div class="padbg" aria-hidden="true">${clrLayout(l).map(i=>`<span class="pb ${i.c}" style="left:${i.x/10}cqw;top:${(i.y-i.fs*0.82)/10}cqw;font-size:${i.fs/10}cqw">${esc(i.t)}</span>`).join("")}</div>`}
// My notes: tall pages that keep coming. Writing near the bottom of the last page adds the next one.
// Separate pages, not one huge canvas: iPad Safari stops drawing on canvases past its size limit.
const NOTES_R=0.7, NOTES_MAX=8;
const notesPages=id=>1+Math.min(NOTES_MAX-1,+((state[id].ui||{}).np)||0);
function addNotesPage(leg,auto){const n=notesPages(leg);if(n>=NOTES_MAX){if(!auto)toast("That's the last page ("+NOTES_MAX+")");return}
  const s=state[leg];s.ui=s.ui||{};s.ui.np=n;queue("leg",leg);const k="notes"+(n+1),btn=document.getElementById("notesmore");if(!btn)return;
  btn.insertAdjacentHTML("beforebegin",`<div class="pgsep">Page ${n+1}</div>`+padHTML(k,"",NOTES_R,true));
  new Pad(btn.previousElementSibling,leg,k,NOTES_R);toast(`Page ${n+1} added below`)}
function notesGrow(pad,st){if(!/^notes\d*$/.test(pad.k))return;const n=notesPages(pad.leg);if(pad.k!==(n>1?"notes"+n:"notes"))return;
  if(Math.max(...ptsOf(st).map(p=>p[1]))>(1000/pad.ratio)*0.8)addNotesPage(pad.leg,true)}
function padHTML(k,ph,ratio,lined,bg){return `<div class="pad${lined?" lines":""}${bg?" hasbg":""}" data-pad="${k}" data-ratio="${ratio}">${bg||""}<canvas></canvas><span class="ph">${esc(ph)}</span><span class="ering" aria-hidden="true"></span></div>`}

/* ---------- clearance helpers ---------- */
// Manila FIR transition altitude 11000 ft: at or below shows feet, above shows a flight level.
const fmtAlt=ft=>ft<=11000?`${ft}<small>ft</small>`:`FL${String(ft/100).padStart(3,"0")}`;
let sqLeg=null,sqBuf="",sqDone=null;
// Seven-segment readout like the ATC panel window. Unlit segments show faintly, as on the real display.
const SEGS={"0":"abcdef","1":"bc","2":"abdeg","3":"abcdg","4":"bcfg","5":"acdfg","6":"acdefg","7":"abc","-":"g"," ":""};
const SEGR={a:[7,2,26,6],g:[7,33,26,6],d:[7,64,26,6],f:[1,8,6,25],b:[33,8,6,25],e:[1,39,6,25],c:[33,39,6,25]};
function segSVG(code,emg){
  const on=emg?"#ff5a52":"#e9d796", off="#1c1a14";
  let g="";
  for(let i=0;i<4;i++){
    const ch=code[i]??" ", lit=SEGS[ch]||"";
    g+=`<g transform="translate(${8+i*48},0) skewX(-7)">`+Object.entries(SEGR).map(([s,[x,y,w,h]])=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="${lit.includes(s)?on:off}"/>`).join("")+"</g>";
  }
  return `<svg viewBox="0 0 200 72" role="img" aria-label="Squawk ${code.trim()||"not set"}">${g}</svg>`;
}
function paintSq(){$("#sqd").innerHTML=segSVG(sqBuf.padEnd(4," "),["7500","7600","7700"].includes(sqBuf))}
function openSq(id,cb){sqLeg=id;sqDone=cb;sqBuf=state[id].atc.sq||"";paintSq();$("#sqsheet").hidden=false}
function closeSq(save){
  if(save&&sqLeg){if(sqBuf.length===4||sqBuf===""){state[sqLeg].atc.sq=sqBuf;queue("leg",sqLeg)}}
  $("#sqsheet").hidden=true; if(sqDone)sqDone();
}
$("#sqsheet").addEventListener("click",e=>{
  if(e.target.id==="sqsheet"){closeSq(false);return}
  const b=e.target.closest("[data-k]"); if(!b)return; const k=b.dataset.k;
  if(/^[0-7]$/.test(k)&&sqBuf.length<4){sqBuf+=k;paintSq();if(sqBuf.length===4)setTimeout(()=>closeSq(true),180)}
  else if(k==="clr"){if(!clrHeld){sqBuf=sqBuf.slice(0,-1);paintSq()}clrHeld=false}
  else if(k==="ok")closeSq(true);
});
document.addEventListener("keydown",e=>{if(!$("#sqsheet").hidden&&e.key==="Escape")closeSq(false)});
// CLR: tap removes the last digit, hold clears the whole code
let clrHeld=false,clrT;
document.addEventListener("pointerdown",e=>{if(e.target.closest&&e.target.closest(".atcp-keys .clr")){clrHeld=false;clrT=setTimeout(()=>{clrHeld=true;sqBuf="";paintSq()},550)}});
["pointerup","pointercancel"].forEach(ev=>document.addEventListener(ev,()=>clearTimeout(clrT)));

/* ---------- render ---------- */
let current=0; // legs 0..n-1, n = day
/* ---------- sunrise / sunset (NOAA solar formula, computed on the device) ---------- */
function sunTimes(iso,lat,lon,zen=90.833){const d=new Date(iso+"T00:00:00Z"),N=Math.round((d-Date.UTC(d.getUTCFullYear(),0,1))/864e5)+1,R=Math.PI/180;
  const g=2*Math.PI/365*(N-1),eq=229.18*(0.000075+0.001868*Math.cos(g)-0.032077*Math.sin(g)-0.014615*Math.cos(2*g)-0.040849*Math.sin(2*g)),
  de=0.006918-0.399912*Math.cos(g)+0.070257*Math.sin(g)-0.006758*Math.cos(2*g)+0.000907*Math.sin(2*g)-0.002697*Math.cos(3*g)+0.00148*Math.sin(3*g),
  ha=Math.acos(Math.cos(zen*R)/(Math.cos(lat*R)*Math.cos(de))-Math.tan(lat*R)*Math.tan(de))/R;
  return {rise:720-4*(lon+ha)-eq,set:720-4*(lon-ha)-eq}}
const m4=m=>{m=((Math.round(m)%1440)+1440)%1440;return String(Math.floor(m/60)).padStart(2,"0")+String(m%60).padStart(2,"0")};
function sunAt(icao){const a=APT[icao];if(!a)return null;const s=sunTimes(DATEISO,a[1],a[2]);
  return {srZ:m4(s.rise),ssZ:m4(s.set),srL:m4(s.rise+480),ssL:m4(s.set+480),riseL:((Math.round(s.rise+480)%1440)+1440)%1440,setL:((Math.round(s.set+480)%1440)+1440)%1440}}
// Night = end of evening civil twilight to start of morning civil twilight (sun 6° below the horizon), matching LogTen.
function isNight(icao,hhmmZ){const a=APT[icao];if(!a)return false;const c=sunTimes(DATEISO,a[1],a[2],96);
  const t=((+hhmmZ.slice(0,2))*60+(+hhmmZ.slice(2)))%1440,dusk=((Math.round(c.set)%1440)+1440)%1440,dawn=((Math.round(c.rise)%1440)+1440)%1440;
  return dusk<dawn?(t>=dusk&&t<dawn):(t>=dusk||t<dawn)}
/* ---------- always-visible key info under the tabs ---------- */
function paintProg(){const p=$("#prog");if(!p)return;
  if(CLOSED||current>=LEGS.length){p.hidden=true;return}
  const t=state[LEGS[current].id].t,st=!t.out?0:!t.off?1:!t.on?2:!t.in?3:4;
  const L=["Preflight","Taxi","Cruise","Arrival","Parked"];
  p.hidden=false;p.innerHTML=L.map((x,i)=>`<div class="pg ${i<st?"done":i===st?"on":""}"><i></i><span>${x}</span></div>`).join("")}
function paintKey(){const k=$("#keybar");paintProg();
  if(CLOSED||current>=LEGS.length){k.innerHTML="";k.hidden=true;return}
  const l=LEGS[current],A=state[l.id].atc,C=cur(l),crz=A.crz,W=state[l.id].w||{},F=state[l.id].f||{};
  const fl=crz!=null?(crz<=11000?crz+" ft":"FL"+String(crz/100).padStart(3,"0")):l.fl, flc=crz!=null&&("FL"+String(crz/100).padStart(3,"0"))!==l.fl?"am":"";
  const clb=A.alt?(A.alt<=11000?A.alt+" ft":"FL"+String(A.alt/100).padStart(3,"0")):"—";
  let it;
  if(phase==="setup")it=[["FLT",l.id,""],["RWY · SID",(C.dr||"—")+" · "+(C.ds||"—"),"cy"],["CRZ",fl,flc||"cy"],["CI",l.ci.replace("CI ",""),"gd"],["ZFW",W.zfw||String(l.zfw),W.zfw?"":"am"],["BLOCK",F.blk||String(l.block),F.blk?"gr":"am"],["PF",(COMMON.pf.match(/FMS ([+\-\d.]+)/)||[])[1]||"—","gd"]];
  else if(phase==="flight")it=[[`STD · ${l.stdl}L`,l.std+"Z","or"],[`STA · ${l.stal}L`,l.sta+"Z","te"],["CRZ",fl,flc],["ALTN",l.altn.split("/")[0],"cy"],["EFR",String(l.efr),"te"],["AVG W/C",l.wc,"gd"]];
  else it=[[`STD · ${l.stdl}L`,l.std+"Z","or"],[`STA · ${l.stal}L`,l.sta+"Z","te"],["OP BLK",l.opb,"cy"],["FL",fl,flc],["TROP","FL"+l.tp.replace(/\D/g,""),""],["ALTN",l.altn.split("/")[0]+(l.altn2?" · "+l.altn2:""),"cy"],["OFP ZFW",String(l.zfw),""],["BLOCK",String(l.block),"gr"],["AVG W/C",l.wc,"gd"]];
  {const t=state[l.id].t;if(t.out&&!t.in){const o=toMin(t.out),n0=toMin(nowZ());if(o!=null)it.unshift(["BLOCK TIME ▶",hm((n0-o+1440)%1440),"gr"])}
   else if(t.out&&t.in)it.unshift(["BLOCK",hm(diff(t.out,t.in)),""])}
  k.hidden=false;k.innerHTML=it.map(([a,b,c])=>`<div class="kb"><small>${a}</small><b class="${c}">${esc(b)}</b></div>`).join("");
  document.documentElement.style.setProperty("--hdr",$(".bar").getBoundingClientRect().height+"px")}
function goTo(i){if(i<0||i>LEGS.length+1)return;current=i;render();window.scrollTo({top:0})}
function tabs(){
  const t=$("#tabs");
  paintKey();
  if(CLOSED){t.innerHTML="";return}
  const n=LEGS.length, isLeg=current<n, l=LEGS[current];
  const lab=isLeg?`${l.id.slice(3)} ${l.depi}–${l.arri}${state[l.id].t.in?" ✓":""}`:(current===n?"Day totals":"Month logbook");
  const sub=isLeg?`Leg ${current+1} of ${n} · ${l.std}Z · ${l.stdl.slice(0,2)}:${l.stdl.slice(2)} PHT`:(current===n?"All legs today":"Logbook and currency");
  const opts=LEGS.map((x,i)=>`<option value="${i}"${i===current?" selected":""}>${x.id.slice(3)} ${x.depi}–${x.arri} · ${x.std}Z${state[x.id].t.in?" ✓":""}</option>`).join("")
    +`<option value="${n}"${current===n?" selected":""}>Day totals</option><option value="${n+1}"${current===n+1?" selected":""}>Month logbook</option>`;
  const dim=document.documentElement.classList.contains("dim");
  $("#hd-leg").innerHTML=isLeg?`${esc(l.id.slice(3))} <span class="c-mu">${esc(l.depi)}</span> <span class="c-cy">→</span> <span class="c-mu">${esc(l.arri)}</span>`:esc(lab);
  $("#hd-leg").title=sub;
  t.innerHTML=`<div class="legnav">
    ${LEGS.map((x,i)=>`<button type="button" class="lc${i===current?" on":""}${state[x.id].t.in?" done":""}" data-go="${i}" aria-current="${i===current}" aria-label="Leg ${x.id.slice(3)} ${x.depi} to ${x.arri}${state[x.id].t.in?", blocked in":""}">${i+1}</button>`).join("")}
    <button type="button" class="lc ic${current===n?" on":""}" data-go="${n}" aria-label="Day totals" title="Day totals"><svg viewBox="0 0 24 24"><path d="M17 5H7l6 7-6 7h10"/></svg></button>
    <button type="button" class="lc ic${current===n+1?" on":""}" data-go="${n+1}" aria-label="Month logbook" title="Month logbook"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg></button>
    <button class="lc ic dimbtn" id="dimbtn" type="button" aria-pressed="${dim}" aria-label="Dim the screen" title="Dim">☾</button>
    <button class="lc ic bigbtn" id="bigbtn" type="button" aria-pressed="${document.documentElement.classList.contains("big")}" aria-label="Large text" title="Large text">A+</button></div>`;
  t.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>goTo(+b.dataset.go));
  $("#bigbtn").onclick=()=>{const on=document.documentElement.classList.toggle("big");lsSet("fn_big",on);$("#bigbtn").setAttribute("aria-pressed",String(on));requestAnimationFrame(()=>pads.forEach(p=>p.resize()))};
  $("#dimbtn").onclick=()=>{const on=document.documentElement.classList.toggle("dim");lsSet("fn_dim",on);$("#dimbtn").setAttribute("aria-pressed",String(on))};
}
const RTS=["","ok","x"], RTL={"":"not marked","ok":"cleared","x":"not in clearance"};
function routeHTML(r,st,f){st=st||[];return r.split(" ").map((t,i)=>{
  const cls=(t.includes("/")||/^[A-Z]{3,5}\d[A-Z]$/.test(t))?"rw":(/^[A-Z]{1,2}\d{1,3}[A-Z]?$/.test(t)?"aw":"");
  const s=st[i]||"";
  return `<button type="button" class="rt ${cls} ${s}${f&&f[i]!==t?" chg":""}" data-ri="${i}" aria-label="${esc(t)}, ${RTL[s]}">${esc(t)}</button>`}).join("")}

/* ---------- departure / arrival in use ---------- */
const isProc=x=>/^[A-Z]{3,5}\d[A-Z]$/.test(x||"");
const RTOK=l=>l.route.split(" ");
function pinfo(l){const t=RTOK(l),n=t.length,[da,dr]=t[0].split("/"),[aa,ar]=t[n-1].split("/");
  return {da,dr,dsid:isProc(t[1])?t[1]:null,aa,ar,star:isProc(t[n-2])?t[n-2]:null}}
const pre=x=>(x||"").replace(/\d.*$/,"");
function recip(r){const m=/^(\d{2})([LRC]?)$/.exec(r);if(!m)return r;return String(((+m[1]+17)%36)+1).padStart(2,"0")+({L:"R",R:"L",C:"C"}[m[2]]||"")}
// Starting lists. Anything added, renamed or removed in the picker is saved per pilot and replaces these.
const EXTRA={"rw|RPLL":["06","24","13","31"],"rw|RPVM":["04R","22L","04L","22R"],"sid|RPVM|04L":["MULOP1Q"]};
let LIB=lsGet("fn_lib")||{}; LIB.lists=LIB.lists||{}; LIB.last=LIB.last||{};
function saveLib(){LIB.updated=Date.now();lsSet("fn_lib",LIB);
  if(db&&uid&&navigator.onLine)db.collection("data/users/"+uid).doc("lib").set(JSON.parse(JSON.stringify(LIB))).catch(()=>{})}
function seedList(key){const [kind,apt,rwy]=key.split("|"),s=new Set();
  LEGS.forEach(l=>{const P=pinfo(l);
    if(kind==="rw"){[[P.da,P.dr],[P.aa,P.ar]].forEach(([a,r])=>{if(a===apt){s.add(r);s.add(recip(r))}})}
    else if(kind==="sid"){if(P.da===apt&&P.dr===rwy&&P.dsid)s.add(P.dsid)}
    else if(P.aa===apt&&P.ar===rwy&&P.star)s.add(P.star)});
  (EXTRA[key]||[]).forEach(x=>s.add(x));return [...s]}
const getList=k=>(LIB.lists[k]||seedList(k)).slice();
function setList(k,a){LIB.lists[k]=[...new Set(a.filter(Boolean))];saveLib()}
function cur(l){const P=pinfo(l),A=state[l.id].atc;return {dr:A.drwy||P.dr,ds:A.dsid||P.dsid,ar:A.arwy||P.ar,st:A.star||P.star}}
function eff(l){const P=pinfo(l),A=state[l.id].atc,t=RTOK(l),n=t.length;
  if(A.drwy)t[0]=P.da+"/"+A.drwy; if(A.dsid&&P.dsid)t[1]=A.dsid==="?"?"SID?":A.dsid;
  if(A.arwy)t[n-1]=P.aa+"/"+A.arwy; if(A.star&&P.star)t[n-2]=A.star==="?"?"STAR?":A.star; return t}
function rememberLast(l,side){const P=pinfo(l),C=cur(l),A=state[l.id].atc;
  if(side==="dep"&&(A.drwy||A.dsid)&&C.ds&&C.ds!=="?")LIB.last["dep|"+P.da+"|"+pre(P.dsid)]={rwy:C.dr,proc:C.ds};
  if(side==="arr"&&(A.arwy||A.star)&&C.st&&C.st!=="?")LIB.last["arr|"+P.aa+"|"+pre(P.star)]={rwy:C.ar,proc:C.st};
  saveLib()}
// Returns the picker to open next when a runway change leaves the SID or STAR unresolved.
function applyPick(l,which,v){const P=pinfo(l),A=state[l.id].atc;
  if(which==="drwy"){
    if(v===P.dr){A.drwy=null;A.dsid=null;return null}
    A.drwy=v; if(!P.dsid)return null;
    const c=getList("sid|"+P.da+"|"+v).filter(x=>x.startsWith(pre(P.dsid)));
    if(c.length===1){A.dsid=c[0];rememberLast(l,"dep");return null} A.dsid="?";return "dsid"}
  if(which==="arwy"){
    if(v===P.ar){A.arwy=null;A.star=null;return null}
    A.arwy=v; if(!P.star)return null;
    const c=getList("star|"+P.aa+"|"+v).filter(x=>x.startsWith(pre(P.star)));
    if(c.length===1){A.star=c[0];rememberLast(l,"arr");return null} A.star="?";return "star"}
  if(which==="dsid"){A.dsid=(v===P.dsid&&!A.drwy)?null:v;rememberLast(l,"dep");return null}
  if(which==="star"){A.star=(v===P.star&&!A.arwy)?null:v;rememberLast(l,"arr");return null}}
function procHTML(l){const P=pinfo(l),A=state[l.id].atc,C=cur(l);
  const chip=(k,lab,v,chg)=>`<button type="button" class="pchip ${v==="?"?"pend":chg?"chg":""}" data-pk="${k}">${lab} <b>${esc(v)}</b> ▾</button>`;
  const grp=(side)=>{const dep=side==="dep",apt=dep?P.da:P.aa,proc=dep?P.dsid:P.star;
    const rc=!!(dep?A.drwy:A.arwy),pc=!!(dep?A.dsid:A.star),chg=rc||pc;
    const L=LIB.last[side+"|"+apt+"|"+pre(proc)],cr=dep?C.dr:C.ar,cp=dep?C.ds:C.st;
    const showLast=L&&!(L.rwy===cr&&L.proc===cp);
    return `<div class="pgrp"><span class="lab">${dep?"Departure":"Arrival"} in use · ${apt}</span>
      ${chip(dep?"drwy":"arwy","RWY",cr,rc)}${proc?chip(dep?"dsid":"star",dep?"SID":"STAR",cp,pc):""}
      <span class="ptag ${chg?"chg":"ok"}">${chg?"≠ OFP":"As filed"}</span>
      <span class="acts">${showLast?`<button type="button" class="now" data-last="${side}">Use last: ${esc(L.rwy)} ${esc(L.proc)}</button>`:""}${chg?`<button type="button" class="now" data-preset="${side}">Reset to OFP</button>`:""}</span></div>`};
  const r=[];
  if(A.drwy||A.dsid)r.push("<b>Departure changed:</b> re-do T/O performance · update FMS RWY and SID · re-brief the departure · check taxi route and taxi fuel.");
  if(A.arwy||A.star)r.push("<b>Arrival changed:</b> update the FMS arrival · check landing performance · re-brief the approach.");
  return grp("dep")+grp("arr")+r.map(x=>`<div class="premind">${x}</div>`).join("")}
let PK=null;
const pnorm=v=>String(v||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
function pickCtx(){const {l,which}=PK,P=pinfo(l),C=cur(l);
  return ({drwy:[`Departure runway · ${P.da}`,"rw|"+P.da,P.dr,C.dr,"e.g. 04L"],
    dsid:[`SID · ${P.da} RWY ${C.dr}`,"sid|"+P.da+"|"+C.dr,C.dr===P.dr?P.dsid:null,C.ds,"e.g. MULOP1Q"],
    arwy:[`Arrival runway · ${P.aa}`,"rw|"+P.aa,P.ar,C.ar,"e.g. 06"],
    star:[`STAR · ${P.aa} RWY ${C.ar}`,"star|"+P.aa+"|"+C.ar,C.ar===P.ar?P.star:null,C.st,"e.g. CONDE7P"]})[which]}
function openPick(l,which,done){PK={l,which,done,edit:false};paintPick();$("#psheet").hidden=false}
function closePick(){$("#psheet").hidden=true;$("#ps-new").value="";if(PK&&PK.done)PK.done()}
function paintPick(){const [title,key,filed,cv,ph]=pickCtx();let list=getList(key);if(filed&&!list.includes(filed))list.unshift(filed);
  const proc=PK.which==="dsid"||PK.which==="star",fx=proc?pre(PK.which==="dsid"?pinfo(PK.l).dsid:pinfo(PK.l).star):"";
  if(proc&&fx)list.sort((a,b)=>(b.startsWith(fx))-(a.startsWith(fx)));
  $("#ps-title").textContent=title; $("#ps-edit").textContent=PK.edit?"Finish editing":"Edit list";
  $("#ps-new").placeholder="Type a new one, "+ph;
  const o=$("#ps-opts"); o.style.gridTemplateColumns=PK.edit?"1fr":"";
  o.innerHTML=list.length?list.map(v=>PK.edit
    ?(v===filed?`<div class="ps-ed"><input class="s" value="${esc(v)}" disabled><span class="small">OFP · locked</span></div>`
      :`<div class="ps-ed"><input class="s" data-old="${esc(v)}" value="${esc(v)}" autocapitalize="characters" spellcheck="false" aria-label="Rename ${esc(v)}"><button type="button" class="xbtn" data-del="${esc(v)}" aria-label="Delete ${esc(v)}">✕</button></div>`)
    :`<button type="button" class="popt${v===cv?" sel":""}" data-v="${esc(v)}">${esc(v)}${v===filed?"<small>OFP</small>":""}</button>`).join("")
    :`<p class="small" style="grid-column:1/-1">Nothing saved here yet. Type it below.</p>`;
  $("#ps-hint").textContent=PK.edit?"Type over a name to rename it; it saves when you leave the field. ✕ removes it. The OFP entry stays.":""}
function pickVal(v){const {l,which,done}=PK;const next=applyPick(l,which,v);queue("leg",l.id);$("#psheet").hidden=true;$("#ps-new").value="";done();if(next)openPick(l,next,done)}
$("#ps-opts").addEventListener("click",e=>{const b=e.target.closest("[data-v]");if(b&&!PK.edit){pickVal(b.dataset.v);return}
  const d=e.target.closest("[data-del]");if(d){const k=pickCtx()[1],dv=d.dataset.del,isP=PK.which==="dsid"||PK.which==="star";
    for(const [lk,L] of Object.entries(LIB.last))if(isP?L.proc===dv:L.rwy===dv)delete LIB.last[lk];
    setList(k,getList(k).filter(x=>x!==dv));paintPick();PK.done()}});
$("#ps-opts").addEventListener("change",e=>{const i=e.target.closest("input[data-old]");if(!i)return;
  const k=pickCtx()[1],ov=i.dataset.old,nv=pnorm(i.value);if(!nv||nv===ov){i.value=ov;return}
  setList(k,getList(k).map(x=>x===ov?nv:x));
  const isP=PK.which==="dsid"||PK.which==="star";
  Object.values(LIB.last).forEach(L=>{if(isP?L.proc===ov:L.rwy===ov){if(isP)L.proc=nv;else L.rwy=nv}}); saveLib();
  const A=state[PK.l.id].atc,f={drwy:"drwy",arwy:"arwy",dsid:"dsid",star:"star"}[PK.which];
  if(A[f]===ov){A[f]=nv;queue("leg",PK.l.id)} paintPick(); PK.done()});
$("#ps-addbtn").onclick=()=>{const v=pnorm($("#ps-new").value);if(!v)return;const k=pickCtx()[1],L=getList(k);if(!L.includes(v)){L.push(v);setList(k,L)}pickVal(v)};
$("#ps-new").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();$("#ps-addbtn").click()}});
$("#ps-edit").onclick=()=>{PK.edit=!PK.edit;paintPick()};
$("#ps-close").onclick=closePick;
$("#psheet").addEventListener("click",e=>{if(e.target.id==="psheet")closePick()});
document.addEventListener("keydown",e=>{if(!$("#psheet").hidden&&e.key==="Escape")closePick()});

const APT={EPKT:["KTW",50.4743,19.08],OEMA:["MED",24.5534,39.7051],VAAH:["AMD",23.0772,72.6347],VTBD:["DMK",13.9126,100.6068],OEGS:["ELQ",26.3028,43.7744],VABB:["BOM",19.0887,72.8679],VTBU:["UTP",12.6799,101.005],RPLL:["MNL",14.5086,121.0198],RPMY:["CGY",8.6122,124.4566],RPVI:["ILO",10.833,122.493],RPVM:["CEB",10.3075,123.9794],RPLC:["CRK",15.186,120.5603],RPVB:["BCD",10.7764,123.015],RPLK:["DRP",13.11,123.677],RPSP:["TAG",9.5664,123.7716]};Object.assign(APT,DD.apt||{});
function wxLinks(l){
  const st=[[l.dep,"Dep"],[l.arr,"Arr"],[l.altn.split("/")[0],"Altn"]].concat(l.altn2?[[l.altn2,"2nd altn"]]:[]);
  const ids=st.map(x=>x[0]).join(",");
  const awc=i=>`https://aviationweather.gov/data/metar/?ids=${i}&taf=1`;
  const windy=i=>{const a=APT[i];return a?`https://www.windy.com/?${a[1]},${a[2]},9`:`https://www.windy.com/`};
  return `<section class="panel s12 wxl" aria-labelledby="h-wxl">
    <h2 id="h-wxl" class="c-cy">Live weather <span class="r">opens in your browser · needs signal</span></h2>
    <a class="wxall" href="${awc(ids)}" target="_blank" rel="noopener">METAR + TAF for all stations · ${ids.replace(/,/g," · ")}</a>
    <div class="wxrow">${st.map(([i,r])=>{const s=sunAt(i);return `<div class="wxs"><b>${i}</b><i>${r}${APT[i]?" · "+APT[i][0]:""}</i>${s?`<span class="sun">Sunrise ${s.srL} · sunset ${s.ssL} PHT<br>${s.srZ}Z · ${s.ssZ}Z</span>`:""}
      <a href="${awc(i)}" target="_blank" rel="noopener">METAR/TAF</a><a href="${windy(i)}" target="_blank" rel="noopener">Windy</a></div>`}).join("")}</div>
  </section>`}
/* ---------- cabin crew briefing, filled from the day's legs ---------- */
const CITY={EPKT:"Katowice",OEMA:"Medina",VAAH:"Ahmedabad",VTBD:"Bangkok Don Mueang",OEGS:"Gassim",VABB:"Mumbai",VTBU:"U-Tapao",RPLL:"Manila",RPLK:"Daraga (Bicol)",RPSP:"Bohol (Panglao)",RPLC:"Clark",RPVI:"Iloilo",RPVM:"Cebu",RPMY:"Cagayan de Oro",RPVB:"Bacolod",RPMD:"Davao",RPME:"Butuan",RPVP:"Puerto Princesa",RPVD:"Dumaguete",RPVR:"Roxas",RPMZ:"Zamboanga",RPVK:"Kalibo",RPVE:"Caticlan",RPLB:"Subic",RPLI:"Laoag",RPUT:"Tuguegarao",RPVA:"Tacloban",RPMR:"General Santos",RPMG:"Dipolog"};Object.assign(CITY,DD.city||{});
const ORD=n=>n+(["th","st","nd","rd"][(n%100>10&&n%100<14)?0:n%10]||"th");
const NUMW=["zero","one","two","three","four","five","six","seven","eight"];
function joinAnd(a){return a.length<2?a.join(""):a.slice(0,-1).join(", ")+" and "+a[a.length-1]}
function spokenTime(ft){const [h,m]=ft.split(":").map(Number);const p=[];
  if(h)p.push(h+(h>1?" hours":" hour"));if(m||!h)p.push(m+(m===1?" minute":" minutes"));return p.join(" ")}
const CCB_KEY="fn_ccb_"+DAY;
function ccbOpt(){const o=lsGet(CCB_KEY)||{};return {door:o.door||"closed",call:o.call||"service",pa:o.pa||"ack"}}
const CCB_TXT={
  door:{closed:"Doors closed while boarding.",ajar:"Doors ajar while boarding."},
  call:{service:"Finish service first before calling us.",fl100:"Call us after passing 10,000 feet."},
  pa:{ack:"Kindly acknowledge all PAs.",noack:"No need to acknowledge PAs unless the information is wrong or garbled."}};
const CCB_SHORT={door:{closed:"Doors: closed while boarding",ajar:"Doors: ajar while boarding"},
  call:{service:"Calls: after service",fl100:"Calls: after 10,000 ft"},
  pa:{ack:"PAs: acknowledge all",noack:"PAs: acknowledge only if wrong or garbled"}};
function ccbToggles(o){const row=(k,lab,opts)=>`<div class="ccb-row"><span>${lab}</span><div class="seg2">${opts.map(([v,t])=>`<button type="button" class="opt" data-ccb="${k}" data-v="${v}" aria-pressed="${o[k]===v}">${t}</button>`).join("")}</div></div>`;
  return `<div class="ccb-tog">${row("door","Flight deck door",[["closed","Closed while boarding"],["ajar","Ajar"]])}${row("call","Calling us",[["service","After service"],["fl100","After 10,000 ft"]])}${row("pa","PAs",[["ack","Acknowledge all"],["noack","Only if wrong / garbled"]])}</div>`}
document.addEventListener("click",e=>{const b=e.target.closest("[data-ccb]");if(!b)return;
  const o=ccbOpt();o[b.dataset.ccb]=b.dataset.v;lsSet(CCB_KEY,o);
  document.querySelectorAll(`[data-ccb="${b.dataset.ccb}"]`).forEach(x=>x.setAttribute("aria-pressed",x.dataset.v===b.dataset.v));
  const t=document.getElementById("ccb-"+b.dataset.ccb);if(t)t.textContent=CCB_TXT[b.dataset.ccb][b.dataset.v]});
document.addEventListener("click",async e=>{const b=e.target.closest("#ccb-copy");if(!b)return;
  const S=window._ccbShort;if(!S)return;const o=ccbOpt();
  const txt=[`CABIN CREW BRIEFING · ${S.head}`,"",S.fl,S.ft,S.alt,"",CCB_SHORT.door[o.door],"Cabin ready: call or drop call once taxiing","Taxi: 5–15 min · sterile from take-off roll until gear up",CCB_SHORT.call[o.call],CCB_SHORT.pa[o.pa],"","Bomb threat: Bravo Whiskey · Hijack: Trip Alpha","Entries: nickname for normal; full name + ID otherwise","","Open comms, good CRM. Safe flight!"].join("\n");
  let ok=false;
  try{await navigator.clipboard.writeText(txt);ok=true}catch(_){}
  if(!ok){try{const ta=document.createElement("textarea");ta.value=txt;ta.setAttribute("readonly","");ta.style.cssText="position:fixed;top:0;left:0;opacity:0";document.body.appendChild(ta);ta.select();ta.setSelectionRange(0,txt.length);ok=document.execCommand("copy");ta.remove()}catch(_){}}
  b.textContent=ok?"Copied ✓":"Copy failed";b.classList.toggle("done",ok);
  clearTimeout(b._t);b._t=setTimeout(()=>{b.textContent="Copy short version for Teams";b.classList.remove("done")},2000)});
function crewBrief(cur){const n=LEGS.length,O=ccbOpt(),capt=(DAYCREW.short||DAYCREW.capt||"").trim();
  const legs=LEGS.map((l,i)=>({l,i,o:ORD(i+1)}));
  const B=(x,s)=>x.l.id===cur.id?`<mark>${s}</mark>`:s;
  const fls={};legs.forEach(x=>(fls[x.l.fl]=fls[x.l.fl]||[]).push(x));
  const flTxt=Object.entries(fls).map(([fl,xs])=>B(xs.find(x=>x.l.id===cur.id)?{l:cur}:{l:{}},`${joinAnd(xs.map(x=>x.o))} leg${xs.length>1?"s":""} ${esc(fl)}`)).join(", ")+".";
  /* flying time: round up to the next 5 min; out-and-back pairs (1-2, 3-4…) within 10 min both use the higher */
  const r5=ft=>{const [h,m]=ft.split(":").map(Number);return Math.ceil((h*60+m)/5)*5};
  const fmt=m=>spokenTime(Math.floor(m/60)+":"+String(m%60).padStart(2,"0"));
  const mins=legs.map(x=>r5(x.l.ft)),segs=[];
  for(let i=0;i<legs.length;i+=2){const a=legs[i],b=legs[i+1];
    if(b&&Math.abs(mins[i]-mins[i+1])<=10){const m=Math.max(mins[i],mins[i+1]);
      const rt=a.l.arri===b.l.depi?`${a.l.depi}–${a.l.arri}–${b.l.arri}`:`${a.l.depi}–${a.l.arri}, ${b.l.depi}–${b.l.arri}`;
      segs.push({xs:[a,b],t:`${a.o} and ${b.o} legs ${fmt(m)} each (${esc(rt)})`})}
    else[a,b].filter(Boolean).forEach((x,k)=>segs.push({xs:[x],t:`${x.o} leg ${fmt(mins[i+k])} (${esc(x.l.depi)}–${esc(x.l.arri)})`}))}
  const ftTxt="Flying time for the "+segs.map((s,k)=>{const t=k?s.t:s.t.replace(/legs? /,mm=>mm+"is ");return s.xs.some(x=>x.l.id===cur.id)?`<mark>${t}</mark>`:t}).join(", ")+".";
  const alTxt=legs.map(x=>{const a=x.l.altn.split("/")[0],a2=x.l.altn2;
    return `<li>${B(x,`${x.o} leg: unable to land ${esc(CITY[x.l.arr]||x.l.arri)}, we’ll proceed to ${esc(CITY[a]||a)}${a2?` (2nd alternate ${esc(CITY[a2]||a2)})`:""}.`)}</li>`}).join("");
  const ftS=m=>{const H=Math.floor(m/60),M=m%60;return (H?H+" hr"+(M?" ":""):"")+(M||!H?M+" min":"")};
  const ftShort=[];for(let i=0;i<legs.length;i+=2){const a=legs[i],b=legs[i+1];
    if(b&&Math.abs(mins[i]-mins[i+1])<=10)ftShort.push(`${a.o} & ${b.o} ${ftS(Math.max(mins[i],mins[i+1]))} each`);
    else[a,b].filter(Boolean).forEach((x,k)=>ftShort.push(`${x.o} ${ftS(mins[i+k])}`))}
  window._ccbShort={head:`Capt ${capt} · ${n} leg${n>1?"s":""} · ${LEGS.map((l,i)=>(i?"":l.depi+"–")+l.arri).join("–")}`,
    fl:"FL: "+legs.map(x=>`${x.o} ${x.l.fl.replace(/^FL/,"")}`).join(" · "),
    ft:"Flying time: "+ftShort.join(" · "),
    alt:"Alternates: "+legs.map(x=>{const a=x.l.altn.split("/")[0],a2=x.l.altn2;return `${x.o} ${CITY[a]||a}${a2?` (then ${CITY[a2]||a2})`:""}`}).join(" · ")};
  return `<section class="panel s12 ccb" aria-labelledby="h-ccb">
    <h2 id="h-ccb" class="c-gd">Cabin crew briefing <span class="r">read aloud · this leg highlighted</span></h2>
    ${ccbToggles(O)}
    <button type="button" class="ccb-copy" id="ccb-copy">Copy short version for Teams</button>
    <div class="ccb-body">
    <p>Hello, good day! Flying with you ${NUMW[n]||n} leg${n>1?"s":""} on behalf of Captain ${esc(capt)}, here are the details for today’s flights.</p>
    <p><b>Cruising altitudes:</b> ${flTxt}</p>
    <p>${ftTxt}</p>
    <p><b>Alternates.</b></p><ul>${alTxt}</ul>
    <p><b class="ccb-v" id="ccb-door">${CCB_TXT.door[O.door]}</b> Board when ready; once the cabin is secure, call us or use the drop call procedure for cabin ready when the aircraft moves under its own power during taxi.</p>
    <p>Taxi time is 5 to 15 minutes. Anything unusual, do not hesitate to call us, except during the take-off roll until the gears are up.</p>
    <p><b class="ccb-v" id="ccb-call">${CCB_TXT.call[O.call]}</b> <b class="ccb-v" id="ccb-pa">${CCB_TXT.pa[O.pa]}</b></p>
    <p>Bomb threat is Bravo Whiskey, hijack code is Trip Alpha. Normal entries use your nickname; other than that, use your full name and ID number.</p>
    <p>Let us practice open communication and good CRM. Let’s have a safe flight. Briefing is complete unless you have anything further to add.</p>
    </div>
  </section>`}
/* ---------- clearance sentence built from the taps ---------- */
function clrSentence(l){const A=state[l.id].atc,P=pinfo(l),t=eff(l),rt=A.rt||[];
  const seq=(A.seq||[]).filter(i=>rt[i]==="ok");rt.forEach((v,i)=>{if(v==="ok"&&!seq.includes(i))seq.push(i)});
  const via=seq.map(i=>t[i]).filter(x=>x&&!x.includes("/"));
  const first=via.find(x=>!isProc(x)&&!/^[A-Z]{1,2}\d{1,3}[A-Z]?$/.test(x));
  const p=[];
  if(via.length)p.push("VIA "+via.join(" "));
  if(A.rhdg)p.push("RUNWAY HEADING");
  if(A.alt)p.push(A.alt<=11000?String(A.alt):"FL"+String(A.alt/100).padStart(3,"0"));
  if(A.rv)p.push("RADAR VECTORS"+(first?" "+first:""));
  if(A.sq)p.push("SQUAWK "+A.sq);
  return p.length?"CLEARED TO "+P.aa+" "+p.join(" "):""}
function paintSent(l){const e=$("#clrsent");if(!e)return;const s=clrSentence(l);
  e.innerHTML=s?esc(s):'<span class="c-mu">Tap waypoints as you hear them, then set climb, runway heading, radar vectors and squawk. The sentence builds here in the order you tapped.</span>'}
/* ---------- extra weather updates (+ button) ---------- */
function wxExtras(l,sd){const w=state[l.id].wx,n=+w["x"+sd]||0,out=[];
  for(let i=1;i<=n;i++)out.push(`<div class="wxup" id="wxup-${sd}${i}"><div class="wxup-h"><b>Update ${i+1}</b><label>ATIS <input class="s" data-g="wx" data-k="a${sd}${i}" maxlength="3" placeholder="—" value="${esc(w["a"+sd+i]||"")}" aria-label="ATIS letter, update ${i+1}"></label><small>added ${esc(w["t"+sd+i]||"")}Z</small>${i===n?`<button type="button" class="wxdel" data-wxdel="${sd}" aria-label="Remove update ${i+1}">✕</button>`:""}</div>
    ${padHTML("wx"+sd+i,`Write update ${i+1}`,1.0,true)}</div>`);
  return out.join("")}
function wxAddBind(l){const m=$("#main");
  m.querySelectorAll("[data-wxadd]").forEach(b=>b.onclick=()=>{const sd=b.dataset.wxadd,w=state[l.id].wx,n=(+w["x"+sd]||0)+1;
    w["x"+sd]=n;w["t"+sd+n]=nowZ();queue("leg",l.id);const y=window.scrollY;render();window.scrollTo({top:y});
    const e=$("#wxup-"+sd+n);if(e)e.scrollIntoView({block:"center",behavior:"smooth"})});
  m.querySelectorAll("[data-wxdel]").forEach(b=>b.onclick=async()=>{const sd=b.dataset.wxdel,w=state[l.id].wx,n=+w["x"+sd]||0;if(!n)return;
    const has=((ink[l.id]||{})["wx"+sd+n]||[]).length||w["a"+sd+n];
    if(has&&!(await ask(`Remove update ${n+1} and what’s written in it?`,"Remove")))return;
    delete w["a"+sd+n];delete w["t"+sd+n];w["x"+sd]=n-1;if(ink[l.id])delete ink[l.id]["wx"+sd+n];
    queue("leg",l.id);queue("ink",l.id);const y=window.scrollY;render();window.scrollTo({top:y})})}
/* ---------- in-page confirm (the browser's confirm() is blocked inside published artifacts) ---------- */
function ask(msg,yes,no){return new Promise(res=>{const sh=$("#asksheet");$("#ask-msg").textContent=msg;
  $("#ask-yes").textContent=yes||"OK";$("#ask-no").textContent=no||"Cancel";sh.hidden=false;$("#ask-yes").focus();
  const done=v=>{sh.hidden=true;$("#ask-yes").onclick=$("#ask-no").onclick=sh.onclick=null;document.removeEventListener("keydown",kd);res(v)};
  const kd=e=>{if(e.key==="Escape")done(false)};document.addEventListener("keydown",kd);
  $("#ask-yes").onclick=()=>done(true);$("#ask-no").onclick=()=>done(false);sh.onclick=e=>{if(e.target===sh)done(false)}})}
function melHTML(){const C=COMMON,open=lsGet("fn_melopen")===true;
  const due=C.melItems.filter(x=>x.left<=3),ofp=C.melItems.filter(x=>(x.flag||"").startsWith("Not on"));
  return `<section class="panel melp"><details id="meld"${open?" open":""}>
    <summary><span class="mt c-gd">MEL / HIL status</span><span class="chip ${C.melItems.length?"ok":"warn"}">${C.melItems.length?C.melItems.length+" items":"OFP only · "+C.ofpOnly.length}</span>${C.aog?`<span class="chip bad">AOG ${esc(C.aogTag||"")} · check RTS</span>`:""}${due.map(x=>`<span class="chip bad">${esc(x.ref)} ${x.left===1?"due tomorrow":x.left+"d left"}</span>`).join("")}${ofp.length?`<span class="chip warn">${ofp.length} not on OFP</span>`:""}<span class="tw">${open?"Hide":"Show"}</span></summary>
    <p class="small" style="margin:6px 0 8px">${esc(C.melsrc)}</p>
    ${C.aog?`<p class="aog">${esc(C.aog)}</p>`:""}
    ${C.melItems.map(x=>`<div class="mel ${x.k}"><div class="mh"><b>${esc(x.ref)}</b><span class="chip ${x.k}">CAT ${x.cat} · ${x.left===1?"due tomorrow":x.left+" days left"}</span>${x.flag?`<span class="chip ${x.flag.startsWith("OPS")?"bad":"warn"}">${esc(x.flag)}</span>`:""}<small>row ${x.no} · raised ${esc(x.raised)} · due ${esc(x.due)}</small></div>
      <div class="md${x.defect.startsWith("Not tied")?" c-mu":""}">${esc(x.defect)}</div><div class="ms">${esc(x.status)}</div></div>`).join("")}
    <p class="small" style="margin:8px 0 0">On the OFP but not in the report: ${C.ofpOnly.map(esc).join(" · ")}. Confirm against the AML.</p>
  </details></section>`}
/* ---------- TEM briefings (from the ferry study guide, updated 5 Dec) ---------- */
const TEM=DD.tem||{};
function temHTML(l){const T=TEM[l.id];if(!T)return "";
  const sec=(x,c)=>`<h3 class="${c}">${esc(x.t)}</h3><p class="tem-b"><b>Bottom line:</b> ${esc(x.b)}</p>
    <table class="tem"><thead><tr><th>Threat</th><th>Countermeasure</th></tr></thead><tbody>${x.r.map(r=>`<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join("")}</tbody></table>
    <p class="tem-w"><b>Watch for:</b> ${esc(x.w)}</p>`;
  return `<section class="panel temp" style="margin-bottom:12px"><details open><summary><span class="c-or">TEM briefing</span><span class="tw">${esc(l.depi)} departure · ${esc(l.arri)} arrival</span></summary>
    ${sec(T.dep,"c-or")}${sec(T.arr,"c-te")}</details></section>`}
/* ---------- departure clearance: slot / clearance timeline and DCL procedure (Brief) ---------- */
const DEPCLR=DD.depclr||{};
/* ---------- de-icing sequence, engines running at the pad (Brief) ---------- */
const DEICE=DD.deice||{};
/* ---------- low-visibility minimums from OpSpecs Part C (Brief, every leg) ---------- */
const LOWVIS=DD.lowvis||{};
function lowvisHTML(l){if(!LOWVIS.apt)return "";const L=LOWVIS,a=L.apt[l.dep]||"",T=(h,rows)=>`<table class="tem"><thead><tr>${h.map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  return `<section class="panel temp" style="margin-bottom:12px"><details><summary><span class="c-am">Low-vis minimums · OpSpecs</span><span class="tw">Part C · tap to open</span></summary>
    <p class="premind" style="margin-top:10px">${esc(L.warn)}</p>${a?`<p class="tem-b"><b>${esc(l.depi)}:</b> ${esc(a)}</p>`:""}
    <h3 class="c-or">Takeoff RVR</h3>${T(["Facilities","Min RVR"],L.to)}<p class="tem-w">${esc(L.toN)}</p>
    <h3 class="c-te">Landing (ILS)</h3>${T(["Category","RVR","DH"],L.ldg)}<p class="tem-w">${esc(L.ldgN)}</p>
    <h3 class="c-cy">Alternate planning minima</h3>${T(["Approach at alternate","Ceiling","Visibility"],L.alt)}<p class="tem-w">${esc(L.altN)}</p></details></section>`}
function deiceHTML(l){const D=DEICE[l.id];if(!D)return "";
  return `<section class="panel temp" style="margin-bottom:12px"><details open><summary><span class="c-cy">De-icing sequence</span><span class="tw">${esc(l.depi)} · engines running</span></summary>
    <h3 class="c-cy">${esc(D.t)}</h3><p class="tem-b"><b>Bottom line:</b> ${esc(D.b)}</p>
    <table class="tem"><thead><tr><th>Stage</th><th>Actions</th></tr></thead><tbody>${D.steps.map(r=>`<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join("")}</tbody></table>
    <p class="tem-w"><b>Watch for:</b> ${esc(D.w)}</p></details></section>`}
function depclrHTML(l){const D=DEPCLR[l.id];if(!D)return "";
  return `<section class="panel temp" style="margin-bottom:12px"><details open><summary><span class="c-cy">Slot, clearance &amp; DCL</span><span class="tw">${esc(l.depi)} · ${esc(l.std)}Z EOBT</span></summary>
    <h3 class="c-cy">${esc(D.t)}</h3><p class="tem-b">${esc(D.f)}</p>
    <table class="tem"><thead><tr><th>When (UTC)</th><th>What</th><th>From / to</th></tr></thead><tbody>${D.rows.map(r=>`<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join("")}</tbody></table>
    <h3 class="c-gd">DCL request</h3><ol class="notes" style="font-size:14.5px">${D.dcl.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>
    <p class="tem-w"><b>Voice fallback:</b> ${esc(D.vo)}</p><p class="small">${esc(D.src)}</p></details></section>`}
function alertHTML(l){const full=l.alert||"";if(!full)return "";const s=state[l.id];s.ui=s.ui||{};const ack=!!s.ui.ack;
  const i=full.indexOf(". "),short=i>0?full.slice(0,i+1):full;
  return `<details class="astrip${ack?" ack":""}" id="astrip"><summary><span class="ai">!</span><span class="at">${esc(short)}</span><span class="tw">Details</span></summary>
    <div class="ab"><span>${esc(full)}</span>${ack?"":`<button class="now" id="ackbtn" type="button">Got it, keep it on Brief only</button>`}</div></details>`}

/* ---------- build 42: nudges between tabs ---------- */
let nudgeT;
function nudge(html,binds){const e=$("#nudge");e.innerHTML=html;e.hidden=false;clearTimeout(nudgeT);nudgeT=setTimeout(()=>e.hidden=true,12000);
  e.querySelectorAll("[data-nb]").forEach(b=>b.onclick=()=>{e.hidden=true;const f=binds[b.dataset.nb];if(f)f()})}
function setPhase(p){phase=p;lsSet("fn2_phase",p);applyPhase();window.scrollTo({top:0})}
function offerLog(l){const t=state[l.id].t;if(!t.in)return;
  const bk=window.PN_OFFLINE&&window.pnExport;
  nudge(`<span>✓ ${esc(l.id)} blocked in at ${esc(t.in)}Z. ${bk?"Back up this leg, then fill in the log?":"Fill in the log?"}</span>${bk?'<button class="now go" data-nb="bk">Back up</button>':""}<button class="now ${bk?"":"go"}" data-nb="log">Open Log</button><button class="now" data-nb="no">Later</button>`,{log:()=>setPhase("log"),bk:()=>window.pnExport(toast)})}
function nextLegHTML(l){const i=LEGS.indexOf(l),nx=LEGS[i+1],miss=readyMissing(l);
  const go=nx?`<button class="now go" type="button" id="gonext">Next leg · ${esc(nx.id.slice(3))} ${esc(nx.depi)}–${esc(nx.arri)} Brief ›</button>`
             :`<button class="now go" type="button" id="gonext">Day totals and EPTR ›</button>`;
  return `<section class="panel s12"><h2 class="${miss.length?"c-am":"c-gr"}">${miss.length?"Still to fill: "+esc(miss.join(", ")):"✓ This leg is ready to log"}</h2><div class="nextleg">${go}</div></section>`}
// TOW typed in tonnes (e.g. 64.3) is stored as kg so every leg reads the same
function normTow(v){const x=parseFloat(String(v).replace(/,/g,""));if(!isFinite(x))return v;return x<200?String(Math.round(x*1000)):String(Math.round(x))}
const EVS=[["dcl","DCL","Doors closed"],["out","OUT","Off blocks"],["off","OFF","Airborne"],["on","ON","Touchdown"],["in","IN","On blocks"]];
function paintNext(l){const w=$("#nextwrap");if(!w||!l)return;const t=state[l.id].t,nx=EVS.find(e=>!t[e[0]]),done=EVS.filter(e=>t[e[0]]),last=done[done.length-1];
  const hint=k=>k==="dcl"?`STD ${l.std}Z · dep fuel ${state[l.id].f.blk||"not entered"}`:k==="out"?`STD ${l.std}Z${t.dcl?" · doors "+t.dcl:""}`:k==="off"?`taxi plan 0:${String(l.taxi).padStart(2,"0")} · out ${t.out}`:k==="on"?`ETA ${t.eta||l.eta}Z${t.eta?"":" (OFP)"} · off ${t.off}`:`STA ${l.sta}Z · on ${t.on}`;
  if(document.activeElement&&document.activeElement.id==="nx-in"){const b=$("#nx-now");if(b)b.textContent="Now "+nowZ();return}
  w.innerHTML=nx?`<section class="nextcard" aria-label="Next entry"><div class="nx-t"><small>Next · ${esc(nx[2])}</small><b>${esc(nx[1])}</b><span>${esc(hint(nx[0]))}</span></div>
      <label class="sr" for="nx-in">${esc(nx[1])} time, UTC</label><input class="t mono" id="nx-in" inputmode="numeric" maxlength="4" placeholder="----" autocomplete="off">
      <button class="nx-go" id="nx-now" type="button">Now ${nowZ()}</button></section>`
    :`<section class="nextcard done"><div class="nx-t"><small>Leg complete</small><b>✓ Block ${hm(diff(t.out,t.in))} · Flight ${hm(diff(t.off,t.on))}</b><span>Remaining fuel ${esc(state[l.id].f.rem||"not entered")}</span></div></section>`;
  if(last)w.insertAdjacentHTML("beforeend",`<button class="now nx-undo" id="nextundo" type="button">Undo ${last[1]} ${t[last[0]]}Z</button>`);
  const setT=(k,v)=>{t[k]=v;const i=$("#t-"+k);if(i)i.value=v;updateCalcs(l);tabs();queue("leg",l.id);paintNext(l);if(k==="in"&&v)offerLog(l)};
  if(nx){$("#nx-now").onclick=()=>setT(nx[0],nowZ());
    const ni=$("#nx-in");ni.addEventListener("input",()=>{ni.value=ni.value.replace(/\D/g,"").slice(0,4);
      if(ni.value.length===4&&+ni.value.slice(0,2)<24&&+ni.value.slice(2)<60){const v=ni.value;ni.blur();setT(nx[0],v)}})}
  if(last)$("#nextundo").onclick=()=>setT(last[0],"")}
let phase=lsGet("fn2_phase")||"setup"; if(!["setup","flight","brief","notes","log"].includes(phase))phase="setup";
function applyPhase(){const legv=document.body.classList.contains("legview");document.body.dataset.ph=legv?phase:"none";
  document.querySelectorAll("#phasebar [data-phase]").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.phase===phase)));
  document.body.classList.toggle("noink",!legv||phase==="brief"||phase==="log"||phase==="flight");paintKey();
  requestAnimationFrame(()=>pads.forEach(p=>p.resize()));
  if(legv&&phase==="flight")paintNext(LEGS[current])}
function fuelRow(l,name){const r=l.fuel.find(x=>x[0]===name||x[0].startsWith(name));return r?{kg:r[1],t:r[2]}:{kg:null,t:""}}
const tons=kg=>kg==null?"—":(kg/1000).toFixed(1);
function lsk(lab,val,sub,cls){return `<div class="lsk"><small>${lab}</small><b class="${cls||""}">${val}</b>${sub?`<i>${sub}</i>`:""}</div>`}
function mh(code,title,right){return `<h2 class="mhd"><span class="mh">${code}</span>${title?`<span class="mt">${title}</span>`:""}${right?`<span class="r">${right}</span>`:""}</h2>`}
function pin(g,k,ph,s,w){return `<input class="f pin" data-g="${g}" data-k="${k}" placeholder="${ph}" value="${esc((s[g]||{})[k]||"")}" autocomplete="off" style="${w?"max-width:"+w:""}" aria-label="${ph}">`}
// Live bits of Setup / Fly that follow the clearance (cruise level, runway, SID, squawk, initial climb)
function paintLive(l){const A=state[l.id].atc,C=cur(l),cz=A.crz??(parseInt(l.fl.replace(/\D/g,""),10)*100);
  const set=(id,h)=>{const e=document.getElementById(id);if(e)e.innerHTML=h};
  set("lv-crz",fmtAlt(cz)+(A.crz==null?"<small> OFP</small>":""));set("lv-crz2",fmtAlt(cz));
  set("lv-dr",esc(C.dr||"—"));set("lv-ds",esc(C.ds||"—"));set("lv-ar",esc(C.ar||"—"));set("lv-st",esc(C.st||"—"));
  set("lv-clb",A.alt?fmtAlt(A.alt):'<span class="c-mu">—</span>');set("lv-sq",esc(A.sq||"----"));
  const s=clrSentence(l);set("lv-sent",s?esc(s):'<span class="c-mu">Not tapped yet — set it on Setup › F-PLN</span>');
  paintKey()}
// Previous leg's arrival figures, shown at the top of Fly for the paperwork (tech log, loadsheet, ROIS).
function prevLegHTML(l){const i=LEGS.indexOf(l);if(i<1)return "";const p=LEGS[i-1],ps=state[p.id]||{},t=ps.t||{},f=ps.f||{};
  const b=diff(t.out,t.in),fl=diff(t.off,t.on);
  const c=(lab,v,u)=>`<div class="tbox" style="border-color:var(--te)"><div class="l c-te">${lab}</div><div class="v">${v?esc(v)+u:'<span class="c-mu">—</span>'}</div></div>`;
  return `<section class="panel prevleg" style="margin-bottom:12px"><h2 class="c-te">Previous leg · ${esc(p.id)} ${esc(p.depi)}–${esc(p.arri)} <span class="r">block ${hm(b)} · flight ${hm(fl)}</span></h2>
    <div class="times">${c("ON",t.on,"Z")}${c("IN",t.in,"Z")}${c("REMAINING FUEL",f.rem," kg")}</div></section>`}
function legView(l){
  const s=state[l.id]; s.r=s.r||{};
  const T=[["dcl","DCL","or",""],["out","OUT","or",`STD ${l.std}Z`],["off","OFF","or",""],["eta","ETA","or",`plan ${l.eta}Z`],["on","ON","te",""],["in","IN","te",`STA ${l.sta}Z`]];
  const num={dcl:1,out:2,off:3,eta:4,on:1,in:2};
  const rid=(l.ofp.split(" · ")[2]||"").trim(), tp=l.tp.replace(/\D/g,"");
  const TR=fuelRow(l,"TRIP"),CO=fuelRow(l,"CONTINGENCY"),AL=fuelRow(l,"ALTN"),FI=fuelRow(l,"FINAL RSV"),TX=fuelRow(l,"TAXI OUT"),PT=fuelRow(l,"PLAN TKOF"),MD=fuelRow(l,"MIN DIV"),DE=fuelRow(l,"DEST EXTRA");
  const exKg=PT.kg-(TR.kg+CO.kg+AL.kg+FI.kg), exT=l.fuel.filter(r=>r[3]==="ex").map(r=>r[0].toLowerCase()).join(" + ");
  const rsvPct=TR.kg?(100*CO.kg/TR.kg).toFixed(1):"—";
  const wrows=`
        <div class="trow">
          <label for="w-tow" class="c-or">TOW</label>
          <div class="tin"><input class="f" id="w-tow" data-g="w" data-k="tow" inputmode="numeric" placeholder="${l.tow}" value="${esc(s.w.tow||"")}" autocomplete="off"><span class="unit">kg</span><button class="now useplan" type="button" data-up="w|tow|${l.tow}">Use plan</button></div>
          <span class="hint">MTOW<br>${LIM.mtow}</span>
        </div>
        <div class="trow">
          <label for="w-pax" class="c-or">PAX</label>
          <div class="tin"><input class="f" id="w-pax" data-g="w" data-k="pax" inputmode="numeric" placeholder="${l.pax}" value="${esc(s.w.pax||"")}" autocomplete="off"><span class="unit">pax</span><button class="now useplan" type="button" data-up="w|pax|${l.pax}">Use OFP</button></div>
          <span class="hint"></span>
        </div>
        <div class="wchr">${[["wr","WCHR R · regular"],["wa","WCHR A · aisle"]].map(([k,t])=>`<div class="ctl"><span class="lab c-or">${t}</span><div class="step" data-wc="${k}"><button class="sb" data-d="-1" aria-label="${t} down one">▼</button><output id="o-${k}"></output><button class="sb" data-d="1" aria-label="${t} up one">▲</button></div></div>`).join("")}</div>`;
  const JUMP=[["m-data","DATA"],["m-init","INIT"],["m-fpln","F-PLN"],["m-fpred","FUEL PRED"],["m-sec","SEC F-PLN"],["m-rad","RAD NAV"],["m-initb","INIT B"],["m-perf","PERF"],["m-prog","PROG"]];
  return `
  ${alertHTML(l)}

  <!-- ================= SETUP: everything for the MCDU, in MCDU page order ================= -->
  <div class="ph" data-ph="setup">
  <div class="setup"><nav class="mrail" id="mjump" aria-label="MCDU pages">${JUMP.map(([id,t])=>`<button type="button" data-jump="${id}">${t}</button>`).join("")}</nav>
  <div class="mpages">
    <section class="panel s12 mcdu" id="m-data">${mh("DATA","A/C STATUS · perf factor","on ground only")}
      <div class="lsks">
        ${lsk("CHG CODE ▸ IDLE/PERF","+0.0/"+esc(COMMON.pf.match(/FMS ([+\-\d.]+)/)?.[1]||"—"),"enter ARM first","gd")}
        ${lsk("OFP PF · PCF",esc((COMMON.pf.match(/OFP ([+\-\d.]+)/)||[])[1]||"—")+" · "+esc((COMMON.pf.match(/PCF ([^)]+)\)/)||[])[1]||"—"),"must match OFP","")}
      </div></section>

    <section class="panel s12 mcdu" id="m-init">${mh("INIT","INIT A",l.id+" · "+l.depi+"–"+l.arri)}
      <div class="lsks">
        ${lsk("CO RTE",esc(rid||"—"),"","cy")}
        ${lsk("FROM/TO",l.dep+"/"+l.arr,"","cy")}
        ${lsk("ALTN",l.altn.split("/")[0],l.alt.via.length<26?esc(l.alt.via):"see SEC F-PLN","cy")}
        ${lsk("FLT NBR",l.id,"","cy")}
        ${lsk("COST INDEX",l.ci.replace("CI ",""),"","gd")}
        ${lsk("CRZ FL / TEMP",`<span id="lv-crz"></span>`,"OFP "+l.fl,"cy")}
        ${lsk("TROPO",tp?"FL"+tp:"—","OFP T-O-C","")}
      </div></section>

    <section class="panel s12 atc mcdu" id="m-fpln" aria-labelledby="h-atc">
      <h2 id="h-atc" class="mhd"><span class="mh">F-PLN</span><span class="mt">ATC clearance</span><span class="r">${l.tp}</span></h2>
      <div class="procs" id="procs"></div>
      <div class="route" id="route"></div>
      <div class="filed" id="filed"></div>
      <div class="rtbar"><span class="small">Tap once: cleared ✓ · twice: not in clearance · again: reset</span><button class="now" id="rt-all">Cleared as filed</button><button class="now" id="rt-reset">Reset</button></div>
      <div class="clrgrid">
        <div class="ctl"><span class="lab">Initial climb</span><div class="step" data-step="alt"><button class="sb" data-d="-1000" aria-label="Initial climb down 1000 ft">▼</button><output id="o-alt"></output><button class="sb" data-d="1000" aria-label="Initial climb up 1000 ft">▲</button></div></div>
        <div class="ctl"><span class="lab">Cruise level</span><div class="step" data-step="crz"><button class="sb" data-d="-1000" aria-label="Cruise level down 1000 ft">▼</button><output id="o-crz"></output><button class="sb" data-d="1000" aria-label="Cruise level up 1000 ft">▲</button></div></div>
        <div class="ctl"><span class="lab">Squawk</span><button class="sq" id="sq" aria-label="Enter squawk code">----</button></div>
        <div class="ctl tg"><button class="tog" data-tog="rhdg" aria-pressed="false">Runway heading</button><button class="tog" data-tog="rv" aria-pressed="false">Radar vectors</button></div>
      </div>
      <div class="row" style="grid-template-columns:1fr">
        <div><label for="a-txt">Clearance (typed)</label><input class="s" id="a-txt" data-g="atc" data-k="txt" placeholder="Cleared to… via…" value="${esc(s.atc.txt||"")}"></div>
      </div>
      <div class="clrs"><div class="clrs-h"><span>Clearance as tapped</span><button type="button" class="now" id="clrs-use">Copy to typed</button></div><div id="clrsent" aria-live="polite"></div></div>
      ${padHTML("clr","",CLR_R,false,clrBG(l))}
    </section>

    <section class="panel s12 mcdu" id="m-fpred">${mh("FUEL PRED","check after INIT B","OFP plan")}
      <div class="lsks">
        ${lsk("AT "+l.arr+" · EFOB",tons(l.efr),l.efr+" kg · EFR","te")}
        ${lsk("ALTN "+l.altn.split("/")[0],tons(AL.kg)+" / "+AL.t,AL.kg+" kg","cy")}
        ${lsk("FINAL",tons(FI.kg)+" / "+FI.t,FI.kg+" kg","")}
        ${lsk("MIN DIV",tons(MD.kg)+" / "+MD.t,MD.kg+" kg","")}
        ${lsk("DEST EXTRA",tons(DE.kg)+" / "+DE.t,DE.kg+" kg","gr")}
      </div></section>

    <section class="panel s6 mcdu" id="m-sec">${mh("SEC F-PLN","alternate",l.alt.apt+" · "+l.alt.fuel+" kg")}
      <div class="via">${esc(l.alt.via)}</div>
      <div class="small">${esc(l.alt.info)}</div></section>

    <section class="panel s6 mcdu" id="m-rad">${mh("RAD NAV","verify tuning")}
      <div class="lsks">
        ${lsk("DEP "+l.depi+" RWY",`<span id="lv-dr"></span>`,`SID <span id="lv-ds"></span>`,"cy")}
        ${lsk("ARR "+l.arri+" RWY",`<span id="lv-ar"></span>`,`STAR <span id="lv-st"></span>`,"cy")}
      </div></section>

    <section class="panel s12 mcdu" id="m-initb">${mh("INIT B","enter ZFW/ZFWCG, BLOCK","values in tonnes")}
      <div class="ib">
        <div><div class="planrow"><label for="w-zfw">ZFW</label><button class="now useplan" type="button" data-up="w|zfw|${l.zfw}">Use plan</button></div><input class="f" id="w-zfw" data-g="w" data-k="zfw" inputmode="numeric" placeholder="plan ${l.zfw}" value="${esc(s.w.zfw||"")}"><div class="h">Plan ${l.zfw} = <b>${tons(l.zfw)}</b> · MZFW ${LIM.mzfw} · DOW ${l.dow}</div></div>
        <div><label for="w-cg">ZFWCG</label><input class="f" id="w-cg" data-g="w" data-k="cg" inputmode="decimal" placeholder="from loadsheet" value="${esc(s.w.cg||"")}"><div class="h">%MAC</div></div>
        <div><label>BLOCK</label><div class="ro" style="font:700 24px 'Barlow Condensed',sans-serif;padding:6px 0">${tons(+s.f.blk||l.block)}</div><div class="h">OFP ${l.block} = <b>${tons(l.block)}</b> · actual entered on Fly</div></div>
      </div>
      <div class="lsks" style="margin-top:10px">
        ${lsk("TAXI",tons(TX.kg),TX.kg+" kg","")}
        ${lsk("TRIP / TIME",tons(TR.kg)+" / "+TR.t,TR.kg+" kg","")}
        ${lsk("RTE RSV / %",tons(CO.kg)+" / "+rsvPct,CO.kg+" kg contingency","")}
        ${lsk("ALTN / TIME",tons(AL.kg)+" / "+AL.t,AL.kg+" kg","cy")}
        ${lsk("FINAL / TIME",tons(FI.kg)+" / "+FI.t,FI.kg+" kg","")}
        ${lsk("EXTRA",tons(exKg),exKg+" kg"+(exT?" · "+esc(exT):""),"gd")}
        ${lsk("TOW",tons(l.tow),"plan "+l.tow+" · MTOW "+LIM.mtow,"")}
        ${lsk("LW",tons(l.ldw),`<span id="ldwh">Plan ${l.ldw} · MLDW ${LIM.mldw}</span>`,"")}
      </div>
      <div class="fnote">${esc(l.fnote)}</div></section>

    <section class="panel s12 mcdu" id="m-perf">${mh("PERF","take-off and approach","from LIDO / ATIS")}
      <div class="grp c-or">Take-off · RWY <span id="lv-dr2">${esc(cur(l).dr||"")}</span></div>
      <div class="pgridp">
        <label>FLAPS/THS${pin("atc","pflp","1/UP0.5",s)}</label>
        <label>FLEX TO TEMP${pin("atc","pflx","°C",s)}</label>
        <label>V1${pin("atc","v1","kt",s)}</label><label>VR${pin("atc","vr","kt",s)}</label><label>V2${pin("atc","v2","kt",s)}</label>
        <label>THR RED/ACC${pin("atc","pthr","ft",s)}</label>
      </div>
      <div class="small" style="margin-top:4px">Initial climb (clearance): <b id="lv-clb"></b></div>
      <div class="grp c-te">Approach · ${l.arr} RWY <span id="lv-ar2">${esc(cur(l).ar||"")}</span></div>
      <div class="pgridp">
        <label>QNH${pin("atc","aqnh","hPa",s)}</label><label>TEMP${pin("atc","atmp","°C",s)}</label><label>MAG WIND${pin("atc","awnd","ddd/ss",s)}</label>
        <label>VAPP${pin("atc","vapp","kt",s)}</label><label>MINIMUM${pin("atc","amin","BARO / RADIO",s)}</label><label>LDG CONF${pin("atc","acnf","FULL / 3",s)}</label>
      </div></section>

    <section class="panel s12 mcdu" id="m-prog">${mh("PROG","cruise")}
      <div class="lsks">
        ${lsk("CRZ (cleared)",`<span id="lv-crz2"></span>`,"OFP "+l.fl,"cy")}
        ${lsk("AVG W/C",l.wc,"","gd")}
        ${lsk("FLIGHT TIME",l.ft,"calc blk "+l.calc,"")}
      </div></section>
  </div>
  </div></div>

  <!-- ================= FLY: tap-through timings, with the clearance always in view ================= -->
  <div class="ph" data-ph="flight"><div class="nextwrap" id="nextwrap"></div>
  ${prevLegHTML(l)}
  <div class="grid">
    <section class="panel s6 card" aria-labelledby="h-tim">
      <h2 id="h-tim">Times <span class="r">UTC · four digits or Now</span></h2>
      ${T.map(([k,lab,c,h])=>`
        <div class="trow">
          <label for="t-${k}" class="c-${c}">${lab}</label>
          <div class="tin"><input class="t mono" id="t-${k}" data-g="t" data-k="${k}" inputmode="numeric" maxlength="4" placeholder="----" value="${esc(s.t[k]||"")}" autocomplete="off">
            <button class="now" data-now="${k}">Now</button><span class="delta" id="d-${k}"></span></div>
          <span class="hint">${h}</span>
        </div>`).join("")}
      <div class="calc" id="calc"></div>
    </section>

    <section class="panel s6 card" aria-labelledby="h-fuela">
      <h2 id="h-fuela">Fuel <span class="r">kg</span></h2>
      <div class="trow">
        <label for="f-blk" class="c-gd">DEP</label>
        <div class="tin"><input class="f mono" id="f-blk" data-g="f" data-k="blk" inputmode="numeric" placeholder="${l.block}" value="${esc(s.f.blk||"")}" autocomplete="off"><button class="now useplan" type="button" data-up="f|blk|${l.block}">Use OFP</button></div>
        <span class="hint">OFP block<br>${l.block}</span>
      </div>
      <div class="trow">
        <label for="f-upl" class="c-gd">UPLIFT</label>
        <div class="tin"><input class="f mono" id="f-upl" data-g="f" data-k="upl" inputmode="numeric" placeholder="kg" value="${esc(s.f.upl||"")}" autocomplete="off"></div>
        <span class="hint">from the<br>fuel slip</span>
      </div>
      <div class="trow">
        <label for="f-rem" class="c-te">REM</label>
        <div class="tin"><input class="f mono" id="f-rem" data-g="f" data-k="rem" inputmode="numeric" placeholder="${l.efr}" value="${esc(s.f.rem||"")}" autocomplete="off"></div>
        <span class="hint">EFR<br>${l.efr}</span>
      </div>
      <div class="calc" id="fcalc"></div>
    </section>

    <section class="panel s6 card" aria-labelledby="h-load">
      <h2 id="h-load">Load <span class="r">from the loadsheet</span></h2>
      ${wrows}
    </section>
    <section class="panel s6 card flyclr"><h2>Clearance <span class="r">SQ <b id="lv-sq" class="mono"></b></span></h2><div id="lv-sent" class="flysent"></div></section>
  </div></div>

  <!-- ================= BRIEF: reference only, nothing to key in ================= -->
  <div class="ph" data-ph="brief">
  <section class="hero">
    <h1>${l.id} <small>${l.dep} → ${l.arr}</small></h1>
    <div class="pf">${esc(COMMON.pf)}</div>
    <div class="times">
      <div class="tbox"><div class="l c-mu">BLK / CALC</div><div class="v">${l.blk} / ${l.calc}</div><div class="s">Flight ${l.ft}</div></div>
      <div class="tbox"><div class="l c-mu">ALTN · PAX</div><div class="v">${l.altn.split("/")[1]} · ${l.pax}</div><div class="s">${l.altn}</div></div>
      <div class="tbox"><div class="l c-mu">OFP NO.</div><div class="v">${l.ofp.split(" · ")[0].replace("OFP ","")}</div><div class="s">${l.ofp.split(" · ").slice(1,3).join(" · ")}</div></div>
      ${(()=>{const s=sunAt(l.arr);if(!s)return "";const nd=isNight(l.dep,l.std),na=isNight(l.arr,l.sta);
        return `<div class="tbox sunbox"><div class="l">DEST SUN · ${l.arri}</div><div class="v">↑${s.srZ} ↓${s.ssZ}</div><div class="s">PHT ${s.srL} / ${s.ssL}${nd||na?` · <span class="c-am">night ${nd&&na?"dep + arr":nd?"departure":"arrival"}</span>`:" · daylight"}</div></div>`})()}
    </div>
    <div class="times" aria-label="OFP weights">
      <div class="tbox" style="border-color:var(--or)"><div class="l c-or">ZFW (OFP)</div><div class="v">${l.zfw}</div><div class="s">MZFW ${LIM.mzfw} · margin ${LIM.mzfw-l.zfw}</div></div>
      <div class="tbox" style="border-color:var(--or)"><div class="l c-or">TOW (OFP)</div><div class="v">${l.tow}</div><div class="s">MTOW ${LIM.mtow} · margin ${LIM.mtow-l.tow}</div></div>
      <div class="tbox" style="border-color:var(--te)"><div class="l c-te">LDW (OFP)</div><div class="v">${l.ldw}</div><div class="s">MLDW ${LIM.mldw} · margin ${LIM.mldw-l.ldw}</div></div>
      <div class="tbox"><div class="l c-mu">DOW · PAX</div><div class="v">${l.dow} · ${l.pax}</div><div class="s">Block ${l.block} · trip ${l.trip}</div></div>
    </div>
  </section>
  <div class="bcols">
  <div class="bcol" aria-label="Threats and procedures">
  ${temHTML(l)}
  ${depclrHTML(l)}
  ${deiceHTML(l)}
  ${lowvisHTML(l)}
  ${melHTML()}
  ${crewBrief(l)}
  </div>
  <div class="bcol" aria-label="Plan">
    <section class="panel s6" aria-labelledby="h-fuel">
      <h2 id="h-fuel" class="c-gd">Fuel (kg) <span class="r">OFP plan</span></h2>
      <table class="ftab${lsGet("fn_ffull")?" full":""}" id="ftab">${l.fuel.map(r=>`<tr class="${r[3]||""}${["BLOCK","TRIP","EFR DSTN","MIN DIV"].includes(r[0])?"":" mn"}"><td>${r[0]}</td><td class="v">${r[1]}</td><td class="tm">${r[2]}</td></tr>`).join("")}</table>
      <div class="fnote">${esc(l.fnote)}</div>
      <button class="now" id="ffull" type="button" style="margin-top:8px">Show all fuel lines</button>
    </section>
    <section class="panel s6 alt" aria-labelledby="h-alt">
      <h2 id="h-alt" class="c-gr">MNL runways <span class="r">${l.rwyt}</span></h2>
      ${COMMON.rwys.map(r=>`<div class="rwy"><b>${r[0]}</b><span class="chip ${r[2]}">${r[1]}</span><small>${r[3]}</small></div>`).join("")}
      <h2 id="h-gse" class="c-gd" style="margin-top:14px">Ground support <span class="r c-am">${esc(COMMON.apu)}</span></h2>
      ${l.gse.map(g=>`<div class="gse-row"><b>${g[0]}</b><i>${g[1]}</i><div class="chips">${g[2].map(c=>`<span class="chip ${c[1]}">${esc(c[0])}</span>`).join("")}</div></div>`).join("")}
    </section>
    ${wxLinks(l)}
    ${nightCalc(l)}
    <section class="panel s12">
      <details><summary>OFP / dispatch notes</summary>
        <ul class="notes"><li>${esc(COMMON.mel)}</li>${l.notes.map(x=>`<li>${esc(x)}</li>`).join("")}<li>${esc(COMMON.setwa)}</li></ul>
        <p class="small" style="margin:8px 0 0">${esc(l.ofp)} · FO ${esc(FO.name)} ${esc(FO.id)}</p>
      </details>
    </section>
  </div>
  </div>
  </div>

  <div class="ph" data-ph="notes"><div class="grid">
    <section class="panel s6 wx" aria-labelledby="h-wxo">
      <h2 id="h-wxo" class="c-cy">WX origin · ${l.dep}</h2>
      <div class="wxtop"><label>ATIS <input class="s" data-g="wx" data-k="ao" maxlength="3" placeholder="—" value="${esc(s.wx.ao||"")}" aria-label="Origin ATIS letter"></label><button type="button" class="wxadd" data-wxadd="o" aria-label="Add a new origin weather update">+</button></div>
      ${padHTML("wxo","Write origin weather",1.0,true)}
      ${wxExtras(l,"o")}
    </section>
    <section class="panel s6 wx" aria-labelledby="h-wxd">
      <h2 id="h-wxd" class="c-te">WX dest · ${l.arr}</h2>
      <div class="wxtop"><label>ATIS <input class="s" data-g="wx" data-k="ad" maxlength="3" placeholder="—" value="${esc(s.wx.ad||"")}" aria-label="Destination ATIS letter"></label><button type="button" class="wxadd" data-wxadd="d" aria-label="Add a new destination weather update">+</button></div>
      ${padHTML("wxd","Write destination weather",1.0,true)}
      ${wxExtras(l,"d")}
    </section>
    <section class="panel s12" aria-labelledby="h-notes">
      <h2 id="h-notes" class="c-mu">My notes</h2>
      <textarea data-g="atc" data-k="note" rows="2" style="font:500 16px Barlow,sans-serif;resize:vertical" placeholder="Typed notes">${esc(s.atc.note||"")}</textarea>
      <div style="height:8px"></div>
      ${padHTML("notes","Write anything",NOTES_R,true)}
      ${Array.from({length:notesPages(l.id)-1},(_,i)=>`<div class="pgsep">Page ${i+2}</div>${padHTML("notes"+(i+2),"",NOTES_R,true)}`).join("")}
      <button class="now" type="button" id="notesmore">+ Add a page</button>
    </section>
  </div></div>
  <div class="ph" data-ph="log"><div class="grid">
    ${roisHTML(l)}
    <div class="s12">${eptrCard(l)}</div>
    ${nextLegHTML(l)}
    <section class="panel s12"><h2 class="c-mu">This leg</h2><div class="nextleg"><button class="now" type="button" id="legpdf">Save this leg (PDF)</button><button class="danger" id="clearleg">Clear this leg</button></div></section>
  </div></div>`;
}

/* ---------- ROIS flight log details (Claude reads these to fill the ROIS Flight Log) ---------- */
const RO=[["to","Takeoff by",[["cp","Capt"],["fo","FO (me)"]]],["lb","Landing by",[["cp","Capt"],["fo","FO (me)"]]],["wa","Walkaround",[["cp","Capt"],["fo","FO (me)"]]],
  ["ldg","Landing",[["man","Manual"],["auto","Autoland"]]],["ils","ILS type",[["","CAT I / none"],["CATII","CAT II"],["CATIII","CAT III"]]],["ac","Aircraft",[["A320","A320"],["A321","A321"]]]];
const RODEF={ldg:"man",ils:"",apt:""};
const APTS=[["","None"],["ILS","ILS"],["RNP","RNP"],["VOR","VOR"],["VISUAL","Visual"]];
const aprRwy=l=>((state[l.id].r||{}).arw||cur(l).ar||"").toUpperCase();
const roVal=(l,k)=>{const r=state[l.id].r||{};if(r[k]!==undefined)return r[k];
  if((k==="to"||k==="lb")&&r.pf)return r.pf; // older legs saved a single "pilot flying"
  if(k==="ac")return l.ac||DAYCREW.ac;return RODEF[k]};
const captOf=l=>(((state[l.id].r||{}).cpn||"").trim()||l.capt||DAYCREW.capt);
const acOf=l=>roVal(l,"ac");
function roisHTML(l){
  return `<section class="panel s12 rois" aria-labelledby="h-rois">
    <h2 id="h-rois" class="c-gd">ROIS flight log <span class="r">Seats Capt L · FO R · T/O manual</span></h2>
    ${RO.map(([k,lab,opts])=>`<div class="rrow"><span>${lab}</span><div class="seg2">${opts.map(([v,t])=>`<button type="button" class="opt" data-ro="${k}" data-v="${v}" aria-pressed="${roVal(l,k)===v}">${t}</button>`).join("")}</div></div>`).join("")}
    <div class="rrow"><span>Captain · LogTen</span><div class="seg2"><input class="s" data-g="r" data-k="cpn" placeholder="${esc(l.capt||DAYCREW.capt)}" value="${esc((state[l.id].r||{}).cpn||"")}" autocomplete="off" style="flex:1;min-width:160px" aria-label="Captain name as it appears in LogTen"></div></div>
    <div class="rrow"><span>Approach · LogTen</span><div class="seg2">${APTS.map(([v,t])=>`<button type="button" class="opt" data-ro="apt" data-v="${v}" aria-pressed="${roVal(l,"apt")===v}">${t}</button>`).join("")}
      <input class="s" data-g="r" data-k="arw" placeholder="RWY ${esc(cur(l).ar||"")}" value="${esc((state[l.id].r||{}).arw||"")}" autocapitalize="characters" autocomplete="off" style="width:96px;flex:0 0 auto;text-align:center;font:700 18px 'Barlow Condensed',sans-serif" aria-label="Approach runway"></div></div>
    <div class="rsum" id="rsum"></div>
  </section>`}
function roisSum(l){const s=state[l.id],t=s.t,f=s.f,b=n(f.blk),r=n(f.rem);
  const dn=(apt,z)=>z?(isNight(apt,z)?"night":"day"):"—";
  const W=k=>{const v=roVal(l,k);return v==="cp"?"Capt":v==="fo"?"FO":"<span class='c-am'>?</span>"};
  return [`Doors ${t.dcl||"—"}`,`T/O ${W("to")} ${dn(l.dep,t.off)}`,`LDG ${W("lb")} ${dn(l.arr,t.on)}${roVal(l,"ldg")==="auto"?" auto":""}${roVal(l,"ils")?" "+roVal(l,"ils"):""}`,
    `${esc(captOf(l))} · ${esc(acOf(l))}`,`APP ${roVal(l,"apt")?esc(roVal(l,"apt")+" "+aprRwy(l)):"—"}`,`NIGHT ${(()=>{const D=roisData(l);return D.nt==null?"—":hm(D.nt)})()}`,`FOB ${f.blk||"—"}`,`REM ${f.rem||"—"}`,`burn ${b!=null&&r!=null?b-r:"—"}`].join(" · ")+(()=>{const ck=fuelChecks(l);return ck.length?`<br><b class="c-${ck.some(c=>c.lvl==="rd")?"rd":"am"}">Fuel check: ${ck.map(c=>esc(c.msg)).join(" · ")}</b>`:(b!=null||r!=null?' · <span class="c-gr">fuel ✓</span>':"")})()}

/* ---------- LogTen Pro export (official URL-scheme API: logten://v2/addEntities) ---------- */
function ltDT(base,hhmm,after){ // yyyy-MM-dd HH:mm, rolls to next UTC day when a time is earlier than the one before it
  const d=new Date(base+"T00:00:00Z");let m=toMin(hhmm);if(after!=null&&m<after)m+=1440;d.setUTCMinutes(m);
  return {s:d.toISOString().slice(0,10)+" "+d.toISOString().slice(11,16),m}}
function ltPackage(){
  const ents=[],miss=[];
  LEGS.forEach(l=>{const s=state[l.id],t=s.t,r=s.r||{};
    if(!["out","off","on","in"].every(k=>toMin(t[k])!=null)){miss.push(l.id.slice(3));return}
    const dz=l.dz||DATEISO,o=ltDT(dz,t.out),f=ltDT(dz,t.off,o.m),n=ltDT(dz,t.on,f.m),i=ltDT(dz,t.in,n.m),fn=l.id.slice(3),pax=parseInt(String((s.w||{}).pax||"").match(/^\s*(\d+)/)?.[1]??"",10);
    const e={entity_name:"Flight",flight_key:`2P${fn}-${dz}`,flight_flightDate:dz,flight_flightNumber:fn,flight_from:l.dep,flight_to:l.arr,
      flight_actualDepartureTime:o.s,flight_takeoffTime:f.s,flight_landingTime:n.s,flight_actualArrivalTime:i.s,
      flight_selectedAircraftID:TAIL,flight_selectedAircraftType:acOf(l),flight_selectedCrewPIC:captOf(l),
      flight_pilotFlyingCapacity:roVal(l,"to")==="fo"||roVal(l,"lb")==="fo"};
    if(!isNaN(pax))e.flight_paxCount=pax;
    if(r.apt)e.flight_selectedApproach1=`1;${r.apt};${aprRwy(l)};${l.arr};`;
    if(roVal(l,"to")==="fo"){const nt=isNight(l.dep,t.off);Object.assign(e,{flight_dayTakeoffs:nt?0:1,flight_nightTakeoffs:nt?1:0})}
    if(roVal(l,"lb")==="fo"){const nl=isNight(l.arr,t.on);Object.assign(e,{flight_dayLandings:nl?0:1,flight_nightLandings:nl?1:0})}
    ents.push(e)});
  const pkg={metadata:{application:"Flight Plannotes",version:"1.0",dateFormat:"yyyy-MM-dd",dateAndTimeFormat:"yyyy-MM-dd HH:mm",timesAreZulu:true,shouldApplyAutoFillTimes:true},entities:ents};
  return {ents,miss,url:"logten://v2/addEntities?package="+encodeURIComponent(JSON.stringify(pkg))}}
function ltPanel(){const p=ltPackage();
  return `<div class="panel endday" style="margin-top:12px"><h2 class="c-cy">LogTen Pro <span class="r">${p.ents.length} of ${LEGS.length} legs ready</span></h2>
  <p class="small">Sends each leg's OUT / OFF / ON / IN (UTC), ${esc(TAIL)} ${esc([...new Set(LEGS.map(acOf))].join("/"))}, the captain as PIC (${esc([...new Set(LEGS.map(captOf))].join(", "))}), and the takeoffs and landings you did yourself. LogTen fills SIC and night time with its own auto-fill. Each flight is keyed like 2P2526-${DATEISO}, so sending again updates it rather than duplicating it.${p.miss.length?` <b class="c-am">Missing times on ${p.miss.join(", ")}.</b>`:""}</p>
  <p class="acts"><button class="now close" id="lt-copy" type="button"${p.ents.length?"":" disabled"}>Copy LogTen link</button></p>
  <p class="small">Then run your Send to LogTen shortcut.</p>
  <textarea id="lt-url" rows="2" readonly style="font:500 12px Barlow,sans-serif;margin-top:8px" aria-label="LogTen link">${esc(p.url)}</textarea></div>`}
function bindLT(){const c=$("#lt-copy");if(!c)return;
  const s=$("#lt-send");if(s)s.onclick=e=>{e.preventDefault();const u=$("#lt-url").value;
    // The page runs in a frame; try the outer window first, then a new window, then the frame itself.
    try{window.top.location.href=u;}catch(_){try{if(!window.open(u,"_blank"))location.href=u}catch(__){location.href=u}}
    setTimeout(()=>{if(document.visibilityState==="visible")toast("If LogTen didn't open, tap Copy LogTen link and paste it into Safari.",1)},1800)};
  c.onclick=async()=>{const ta=$("#lt-url");try{await navigator.clipboard.writeText(ta.value);toast("Copied. Run your Send to LogTen shortcut.")}
    catch(e){ta.focus();ta.select();toast("Link selected. Tap Copy, then paste it into Safari.",1)}}}

/* wheelchairs: stepper value, or read from a PAX entry like 131/1R/1A */
function wcv(l,k){const w=state[l.id].w||{};if(w[k]!=null&&w[k]!=="")return +w[k]||0;
  const m=String(w.pax||"").match(k==="wr"?/(\d+)\s*R/i:/(\d+)\s*A/i);return m?+m[1]:0}
function paintWc(l){["wr","wa"].forEach(k=>{const o=$("#o-"+k);if(!o)return;const v=wcv(l,k);o.textContent=v;o.classList.toggle("zero",!v)})}

/* ---------- ready-to-log check ---------- */
function readyMissing(l){const s=state[l.id],t=s.t||{},f=s.f||{},r=s.r||{},m=[];
  if(!t.dcl)m.push("doors closed");["out","off","on","in"].forEach(k=>{if(toMin(t[k])==null)m.push(k.toUpperCase())});
  if(!f.blk)m.push("FOB");if(!f.rem)m.push("remaining fuel");
  if(!roVal(l,"to"))m.push("takeoff by");if(!roVal(l,"lb"))m.push("landing by");if(!r.wa)m.push("walkaround");
  if(!(s.w||{}).pax)m.push("PAX");return m}
function readyHTML(){return `<div class="panel" style="margin-top:12px"><h2 class="c-cy">Ready to log <span class="r">ROIS and LogTen</span></h2>
  ${LEGS.map(l=>{const m=readyMissing(l);return `<div class="gse-row"><b style="width:auto;min-width:48px">${l.id.slice(3)}</b><div class="chips">${m.length?m.map(x=>`<span class="chip warn">${esc(x)}</span>`).join(""):'<span class="chip ok">All set</span>'}</div></div>`}).join("")}</div>`}

/* ---------- logbook: every completed leg, kept across days, for month totals and currency ---------- */
const APC={EPKT:[50.4743,19.08],OEMA:[24.5534,39.7051],VAAH:[23.0772,72.6347],VTBD:[13.9126,100.6068],OEGS:[26.3028,43.7744],VABB:[19.0887,72.8679],VTBU:[12.6799,101.005],RPLL:[14.5086,121.0198],RPMY:[8.6122,124.4566],RPMD:[7.1255,125.6458],RPVM:[10.3075,123.9794],RPVB:[10.7764,123.015],RPMG:[8.6015,123.3418],
  RPLK:[13.11,123.677],RPME:[8.9515,125.4788],RPVE:[11.9245,121.9548],RPVI:[10.833,122.4934],RPLC:[15.186,120.5603],RPVP:[9.7421,118.759],RPMZ:[6.9224,122.0596],
  RPVD:[9.3337,123.3002],RPSP:[9.5664,123.7716],RPMR:[6.058,125.096],RPUH:[12.3615,121.0467],RPVA:[11.2276,125.0278],RPVK:[11.6794,122.3763],RPLI:[18.1781,120.5317],
  RPUT:[17.6434,121.7331],RPMO:[8.1785,123.8422],RPMC:[7.1652,124.2096],RPLU:[12.1215,120.1],RPVR:[11.5977,122.7516],RPNS:[9.8591,126.014],RPMP:[7.8273,123.46],
  RPUV:[13.5764,124.2061],RPUN:[13.5849,123.27],RPLB:[14.7944,120.2711]};Object.assign(APC,DD.apc||{});
let LOGBOOK=lsGet("fn_logbook")||{entries:{}}; LOGBOOK.entries=LOGBOOK.entries||{}; let logLoaded=false, logT;
// Sun elevation in degrees (low-precision solar position, good to a minute or so)
function sunEl(ms,lat,lon){const R=Math.PI/180,d=(ms-946728000000)/864e5;
  const g=(357.529+0.98560028*d)*R,q=280.459+0.98564736*d,L=(q+1.915*Math.sin(g)+0.02*Math.sin(2*g))*R,e=(23.439-0.00000036*d)*R;
  const ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),dec=Math.asin(Math.sin(e)*Math.sin(L)),H=(280.46061837+360.98564736629*d+lon)*R-ra;
  return Math.asin(Math.sin(lat*R)*Math.sin(dec)+Math.cos(lat*R)*Math.cos(dec)*Math.cos(H))/R}
function legT(e){const b=Date.parse(e.date+"T00:00:00Z")/6e4,o=b+toMin(e.out);let f=b+toMin(e.off),n=b+toMin(e.on),i=b+toMin(e.in);
  while(f<o)f+=1440;while(n<f)n+=1440;while(i<n)i+=1440;return {o,f,n,i}}
// Night = sun more than 6° below the horizon (civil twilight), OUT to IN, along a straight line between the airports. Matches LogTen.
function nightOf(e,T){const a=APC[e.dep],b=APC[e.arr];if(!a||!b)return null;let c=0;
  for(let m=T.o;m<T.i;m++){const k=m<T.f?0:m>=T.n?1:(m-T.f)/(T.n-T.f);if(sunEl((m+.5)*6e4,a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k)<-6)c++}return c}
function logRow(e){const T=legT(e),a=APC[e.dep],b=APC[e.arr];
  return {...e,T,blk:T.i-T.o,flt:T.n-T.f,nt:nightOf(e,T),toN:a?sunEl(T.f*6e4,a[0],a[1])<-6:false,ldN:b?sunEl(T.n*6e4,b[0],b[1])<-6:false}}
function entryOf(l){const t=state[l.id].t;if(!["out","off","on","in"].every(k=>toMin(t[k])!=null))return null;
  return {day:l.dz||DATEISO,date:l.dz||DATEISO,fn:l.id.slice(3),dep:l.dep,arr:l.arr,sec:`${l.depi}-${l.arri}`,tail:TAIL,ac:acOf(l),capt:captOf(l),
    out:t.out,off:t.off,on:t.on,in:t.in,to:roVal(l,"to")||"",lb:roVal(l,"lb")||""}}
function queueLog(){clearTimeout(logT);logT=setTimeout(syncLog,1500)}
function syncLog(){LEGS.forEach(l=>{const e=entryOf(l);if(e)LOGBOOK.entries[`2P${e.fn}-${e.day}`]=e});LOGBOOK.updated=Date.now();lsSet("fn_logbook",LOGBOOK);
  if(db&&uid&&logLoaded&&navigator.onLine)db.collection("data/users/"+uid).doc("logbook").set(JSON.parse(JSON.stringify(LOGBOOK))).catch(()=>{})}
function monthHTML(){
  const all=Object.values(LOGBOOK.entries||{}).map(logRow),mon=DATEISO.slice(0,7),now=Date.now(),D90=90*864e5;
  const ml=new Date(DATEISO+"T00:00:00Z").toLocaleString("en-GB",{month:"long",year:"numeric",timeZone:"UTC"});
  const rows=all.filter(r=>r.day.startsWith(mon)).sort((a,b)=>a.T.o-b.T.o),days=[...new Set(rows.map(r=>r.day))];
  const S=(a,f)=>a.reduce((s,x)=>s+(f(x)||0),0),to=rows.filter(r=>r.to==="fo"),ld=rows.filter(r=>r.lb==="fo"),nu=rows.some(r=>r.nt==null);
  const dl=d=>new Date(d+"T00:00:00Z").toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"});
  const tbl=days.map(d=>{const a=rows.filter(r=>r.day===d);return `<tr><td>${dl(d)}</td><td>${esc(a[0].tail)}</td><td>${esc(String(a[0].capt||"").split(" ").pop())}</td><td>${a.map(r=>esc(r.fn)).join(" · ")}</td><td>${hm(S(a,r=>r.blk))}</td><td>${hm(S(a,r=>r.flt))}</td><td>${hm(S(a,r=>r.nt))}</td><td>${a.filter(r=>r.to==="fo").length}</td><td>${a.filter(r=>r.lb==="fo").length}</td></tr>`}).join("");
  const tos=all.filter(r=>r.to==="fo").map(r=>r.T.f*6e4).sort((a,b)=>b-a),lds=all.filter(r=>r.lb==="fo").map(r=>r.T.n*6e4).sort((a,b)=>b-a);
  const in90=a=>a.filter(x=>now-x<=D90).length,u=(tos.length>=3&&lds.length>=3)?Math.min(tos[2],lds[2])+D90:null,cur=u&&u>now;
  const fd=ms=>new Date(ms).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Manila"});
  return `<section class="hero"><h1>${esc(ml)} <small>logbook</small></h1><div class="pf">${rows.length} sectors · ${days.length} duty days</div></section>
  <div class="panel"><h2 class="c-gd">Month totals</h2><div class="calc">
    <div><div class="l">Block</div><div class="v">${hm(S(rows,r=>r.blk))}</div><div class="s">OUT to IN</div></div>
    <div><div class="l">Flight</div><div class="v">${hm(S(rows,r=>r.flt))}</div><div class="s">OFF to ON</div></div>
    <div><div class="l">Night</div><div class="v">${hm(S(rows,r=>r.nt))}</div><div class="s">civil twilight${nu?" · some airports not known":""}</div></div>
    <div><div class="l">My T/O · LDG</div><div class="v">${to.length} · ${ld.length}</div><div class="s">night ${to.filter(r=>r.toN).length} · ${ld.filter(r=>r.ldN).length}</div></div></div></div>
  <div class="panel" style="margin-top:12px"><h2 class="${cur?"c-gr":"c-rd"}">Takeoff and landing currency <span class="r">3 of each in 90 days</span></h2>
    <p style="margin:0;font:700 22px 'Barlow Condensed',sans-serif">${cur?`Current until ${fd(u)}`:"Not current on the flights logged here"}</p>
    <p class="small">Last 90 days: ${in90(tos)} takeoffs and ${in90(lds)} landings by you. Counts only flights logged in Flight Plannotes (from 1 Nov 2026), so cross-check LogTen and the OM-A rule.</p></div>
  <div class="panel wrapx" style="margin-top:12px"><h2 class="c-mu">Duty days</h2><table class="dtab"><thead><tr><th>Day</th><th>Tail</th><th>Capt</th><th>Flights</th><th>Block</th><th>Flight</th><th>Night</th><th>My T/O</th><th>My LDG</th></tr></thead><tbody>${tbl}</tbody></table>
  <p class="small">Days are local (PHT) duty dates. Times are worked out from OUT / OFF / ON / IN.</p></div>`}

/* ---------- ROIS entry sheet: one card per leg, laid out in the ROIS Flight Log's own order ---------- */
// Absolute UTC minutes for DCL / OUT / OFF / ON / IN (rolls over midnight), plus night from the logbook method.
function roisData(l){const s=state[l.id],t=s.t||{},f=s.f||{},r=s.r||{};
  const all=["out","off","on","in"].every(k=>toMin(t[k])!=null);
  let T=null,nt=null,toN=null,ldN=null;
  if(all){T=legT({date:l.dz||DATEISO,out:t.out,off:t.off,on:t.on,in:t.in});
    const a=APC[l.dep],b=APC[l.arr];
    if(a&&b){nt=nightOf({dep:l.dep,arr:l.arr},T);toN=sunEl(T.f*6e4,a[0],a[1])<-6;ldN=sunEl(T.n*6e4,b[0],b[1])<-6}}
  else if(toMin(t.out)!=null){const b=Date.parse((l.dz||DATEISO)+"T00:00:00Z")/6e4;T={o:b+toMin(t.out)}}
  const dcl=(T&&toMin(t.dcl)!=null)?T.o-((toMin(t.out)-toMin(t.dcl)+1440)%1440):null;
  const fob=n(f.blk),rem=n(f.rem);
  return {t,T,dcl,nt,toN,ldN,fob,rem,burn:fob!=null&&rem!=null?fob-rem:null,
    to:roVal(l,"to"),lb:roVal(l,"lb"),wa:r.wa||"",ldg:roVal(l,"ldg"),ils:roVal(l,"ils"),capt:captOf(l)}}
const zdt=m=>{if(m==null)return null;const d=new Date(m*6e4).toISOString();return {d:d.slice(0,10),t:d.slice(11,16)}};
const hh=m=>m==null?"—":String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
function roisCard(l){const D=roisData(l),T=D.T,miss=readyMissing(l);
  const tc=(lab,m)=>{const z=zdt(m);return `<div class="rc-t${z?"":" miss"}"><small>${lab}</small><b>${z?z.t:"—"}</b><i>${z?z.d:"not entered"}</i></div>`};
  const full=T&&T.i!=null;
  const who=v=>v==="cp"?"cp":v==="fo"?"fo":null;
  const pf={to:who(D.to),lb:who(D.lb)};
  const dn=b=>b==null?'<span class="c-am">?</span>':b?'<b class="c-am">Night</b>':"Day";
  // ROIS column for each pilot: role + seat always; type + mode only for the pilot flying
  const col=(me)=>{const seat=me==="cp"?"Left":"Right";
    const toPF=pf.to===me,lbPF=pf.lb===me;
    return {toRole:pf.to?(toPF?"PF":"PM"):'<span class="c-am">?</span>',toSeat:seat,toType:toPF?"Manual":"",toMode:toPF?dn(D.toN):"",
      lbRole:pf.lb?(lbPF?"PF":"PM"):'<span class="c-am">?</span>',lbSeat:seat,lbType:lbPF?(D.ldg==="auto"?"Automatic":"Manual"):"",
      lbIls:lbPF?(D.ils?D.ils.replace("CAT","CAT "):'<span class="c-mu">leave blank</span>'):"",lbMode:lbPF?dn(D.ldN):"",
      night:D.nt==null?'<span class="c-am">—</span>':`<b class="${D.nt?"c-am":""}">${hh(D.nt)}</b>`}};
  const C=col("cp"),F=col("fo");
  const rows=[["Take Off Role","toRole"],["Take Off Seat","toSeat"],["Take Off Type","toType"],["Take Off Mode","toMode"],
    ["Landing Role","lbRole"],["Landing Seat","lbSeat"],["Landing Type","lbType"],["Landing ILS Type","lbIls"],["Landing Mode","lbMode"],["Night","night"]];
  const wa=D.wa==="cp"?`Capt ${esc(D.capt)}`:D.wa==="fo"?`FO ${esc(FO.name)} (${esc(FO.id)})`:'<span class="c-am">not set</span>';
  return `<section class="panel rcard${miss.length?"":" ok"}" aria-labelledby="rc-${l.id}">
    <h2 id="rc-${l.id}"><span class="rc-fn">2P${l.id.slice(3)}</span> ${l.depi} → ${l.arri} <span class="r">${esc(TAIL)} · ${esc(acOf(l).replace("A",""))} · STD ${l.stdl.slice(0,2)}:${l.stdl.slice(2)}L</span></h2>
    <div class="chips" style="margin:-2px 0 8px">${miss.length?miss.map(x=>`<span class="chip warn">${esc(x)}</span>`).join(""):'<span class="chip ok">Ready for ROIS</span>'}</div>
    <div class="rc-sec">Time data · UTC</div>
    <div class="rc-times">${tc("Doors Closed",D.dcl)}${tc("Off Block",T&&T.o)}${tc("Take Off",T&&T.f)}${tc("Landing",T&&T.n)}${tc("On Block",T&&T.i)}</div>
    <div class="rc-tot"><span>Taxi <b>${full?hh((T.f-T.o)+(T.i-T.n)):"—"}</b></span><span>In flight <b>${full?hh(T.n-T.f):"—"}</b></span><span>Block <b>${full?hh(T.i-T.o):"—"}</b></span><span>Night <b class="${D.nt?"c-am":""}">${hh(D.nt)}</b></span></div>
    <div class="rc-wa"><span>Walkaround</span><b>${wa}</b></div>
    <div class="wrapx"><table class="rc-tab"><thead><tr><th></th><th>CP · ${esc(D.capt)}</th><th>FO · ${esc(FO.name)}</th></tr></thead>
      <tbody>${rows.map(([lab,k])=>`<tr${k==="night"?' class="rc-n"':""}><td>${lab}</td><td>${C[k]||'<span class="c-mu">–</span>'}</td><td>${F[k]||'<span class="c-mu">–</span>'}</td></tr>`).join("")}</tbody></table></div>
    <div class="rc-sec">Fuel quantity · kg</div>
    <div class="rc-fuel"><span>FOB Departure <b>${D.fob??'<i class="c-am">—</i>'}</b></span><span>Remaining <b>${D.rem??'<i class="c-am">—</i>'}</b></span><span>Burn <b>${D.burn??"—"}</b></span></div>
  </section>`}
/* ---------- EPTR (2P Electronic Pilot Trip Report, Power Apps): one card per sector, in the app's own field order ---------- */
const mdY=m=>{if(m==null)return null;const d=new Date(m*6e4);return `${String(d.getUTCMonth()+1).padStart(2,"0")}/${String(d.getUTCDate()).padStart(2,"0")}/${d.getUTCFullYear()}`};
const h4=m=>m==null?null:String(Math.floor(m/60)).padStart(2,"0")+String(m%60).padStart(2,"0");
function eptrMissing(l){const D=roisData(l),s=state[l.id],m=[];
  if(!D.t.dcl)m.push("doors closed");["out","off","on","in"].forEach(k=>{if(toMin(D.t[k])==null)m.push(k.toUpperCase())});
  if(D.fob==null)m.push("FOB");if(D.rem==null)m.push("remaining fuel");
  if(D.to!=="cp"&&D.to!=="fo")m.push("takeoff by");if(D.lb!=="cp"&&D.lb!=="fo")m.push("landing by");return m}
function eptrCard(l){const i=LEGS.indexOf(l),D=roisData(l),T=D.T,f=state[l.id].f||{},miss=eptrMissing(l);
  const base=T?T.o:Date.parse((l.dz||DATEISO)+"T00:00:00Z")/6e4+toMin(l.std);
  const full=T&&T.i!=null,dn=b=>b==null?null:b?"Night":"Day";
  const tile=(lab,v,o={})=>`<div class="rc-t${v==null||v===""?" miss":""}${o.w?" wide":""}${o.hl?" hl":""}"><small>${lab}</small><b>${v==null||v===""?"—":esc(v)}</b>${o.i?`<i>${o.i}</i>`:""}</div>`;
  const tick=v=>v?'<b class="c-gr">✓</b>':'<span class="c-mu">–</span>';
  const auto=D.ldg==="auto",crew=[["CP",DAYCREW.id||"",D.capt,"cp"],["FO",FO.id,FO.name,"fo"]];
  const opb=l.opb.replace(":","").padStart(4,"0");
  return `<section class="panel rcard ep${miss.length?"":" ok"}" aria-labelledby="ep-${l.id}">
    <h2 id="ep-${l.id}"><span class="rc-fn">${ORD(i+1)} Sector</span> PR ${l.id.slice(3)} ${l.depi} → ${l.arri}<span class="r">EPTR · top to bottom</span></h2>
    <div class="chips" style="margin:-2px 0 8px">${miss.length?miss.map(x=>`<span class="chip warn">${esc(x)}</span>`).join(""):'<span class="chip ok">Ready for EPTR</span>'}</div>
    <div class="rc-sec">Sector</div>
    <div class="ep-g">${tile("Flight local date",mdY(base+480),{w:1,i:"calendar picker"})}${tile("Flight UTC date",mdY(base),{w:1,i:"calendar picker"})}${tile("Aircraft type","AIRBUS "+acOf(l),{w:1})}${tile("Registry RP-C",TAIL.replace(/^RP-?C/,""))}</div>
    <div class="rc-sec">Flight deck crew · type the ID only, the name fills itself</div>
    <div class="wrapx"><table class="rc-tab ep-crew"><thead><tr><th>Desig · Emp no</th><th>T/O</th><th>LDG M</th><th>LDG A</th></tr></thead><tbody>
      ${crew.map(([d,id,nm,me])=>`<tr><td><b>${d}</b> · ${id?esc(id):'<span class="c-am">ID?</span>'} <span class="c-mu">${esc(nm)}</span></td><td>${tick(D.to===me)}</td><td>${tick(D.lb===me&&!auto)}</td><td>${tick(D.lb===me&&auto)}</td></tr>`).join("")}
    </tbody></table></div>
    <p class="small" style="margin:4px 0 0">Leave Actual Inst. and F.I.T. blank. Skip cabin crew.</p>
    <div class="rc-sec">Flight details · UTC</div>
    <div class="ep-g">${tile("Take off",dn(D.toN),{hl:1})}${tile("Landing",dn(D.ldN),{hl:1})}${tile("Flight # PR",l.id.slice(3))}${tile("From",l.depi)}${tile("To",l.arri)}
      ${tile("ETD",l.std,{i:"STD"})}${tile("ETA",l.sta,{i:"STA · OFP ETA "+(l.eta||"—")})}${tile("OPNL block",opb)}
      ${tile("Doors closed",D.dcl!=null?h4(((D.dcl%1440)+1440)%1440):null)}${tile("OUT",T?h4(T.o%1440):null)}${tile("OFF",T&&T.f!=null?h4(T.f%1440):null)}${tile("ON",T&&T.n!=null?h4(T.n%1440):null)}${tile("IN",full?h4(T.i%1440):null)}
      ${tile("Night flying",D.nt!=null?h4(D.nt):null,{hl:1})}${tile("Actual FOB",D.fob,{i:"departure, kg"})}${tile("Remaining fuel",D.rem,{i:"arrival, kg"})}${(()=>{const u=n(f.upl);return tile("Fuel uplift",u>0?u:"None",{i:u>0?"tick Uplift/Top Up":"leave unticked"})})()}</div>
    <div class="ep-chk">The app works these out, so check them: block <b>${full?h4(T.i-T.o):"—"}</b> · flight <b>${full&&T.f!=null?h4(T.n-T.f):"—"}</b></div>
  </section>`}
function eptrTotals(){let tb=0,tf=0,pay=0,nt=0,ok=true;const c={cp:{to:0,lm:0,la:0},fo:{to:0,lm:0,la:0}};
  const rows=LEGS.map(l=>{const D=roisData(l),T=D.T,full=T&&T.i!=null,b=full?T.i-T.o:null,f=full&&T.f!=null?T.n-T.f:null,p=hmToMin(l.opb);
    if(b!=null){tb+=b;tf+=f}else ok=false;pay+=p;if(D.nt!=null)nt+=D.nt;
    if(c[D.to])c[D.to].to++;if(c[D.lb])c[D.lb][D.ldg==="auto"?"la":"lm"]++;
    const w=D.wa==="cp"?"Capt":D.wa==="fo"?"FO":"—";
    return `<tr><td>${esc(l.id.slice(3))}</td><td>${h4(toMin(D.t.dcl))||"—"}</td><td>${D.t.out||"—"}</td><td>${D.t.off||"—"}</td><td>${D.t.on||"—"}</td><td>${D.t.in||"—"}</td><td>${b!=null?h4(b):"—"}</td><td>${f!=null?h4(f):"—"}</td><td>${h4(p)}</td><td>${D.fob??"—"}</td><td>${D.rem??"—"}</td><td>${w}</td></tr>`}).join("");
  const cr=(d,k)=>`<tr><td>${d}</td><td>${h4(pay)}</td><td>${h4(nt)}</td><td>${h4(tb)}</td><td>${c[k].to}</td><td>${c[k].lm}</td><td>${c[k].la}</td></tr>`;
  return `<section class="panel" style="margin-top:12px"><h2 class="c-gd">EPTR totals <span class="r">laid out like the trip report · check against it before submitting</span></h2>
    <div class="wrapx"><table class="ept"><thead><tr><th>Flt</th><th>Doors</th><th>OUT</th><th>OFF</th><th>ON</th><th>IN</th><th>Block</th><th>Flight</th><th>Pay</th><th>FOB</th><th>Rem</th><th>Ext insp</th></tr></thead>
    <tbody>${rows}</tbody><tfoot><tr><td colspan="6">Total</td><td>${h4(tb)}</td><td>${h4(tf)}</td><td>${h4(pay)}</td><td colspan="3"></td></tr></tfoot></table></div>
    <div class="wrapx" style="margin-top:8px"><table class="ept"><thead><tr><th>Crew</th><th>Pay</th><th>Night</th><th>Act. inst.</th><th>T/O</th><th>LDG (M)</th><th>LDG (A)</th></tr></thead><tbody>${cr("CP","cp")}${cr("FO","fo")}</tbody></table></div>
    <p class="small" style="margin:6px 0 0">Pay = sum of op block times. Act. inst. on the report equals total block.${ok?"":" Some legs aren't blocked in yet."}</p></section>`}
function dayView(){
  let tb=0,tf=0,pb=0,tn=0,nOk=true;
  LEGS.forEach(l=>{const D=roisData(l),T=D.T;pb+=hmToMin(l.opb);
    if(T&&T.i!=null){tb+=T.i-T.o;tf+=T.n-T.f}
    if(D.nt!=null)tn+=D.nt;else nOk=false});
  return `<section class="hero"><h1>Day totals <small>${DAYLONG} PHT</small></h1><div class="pf">${TAIL} · ${LEGS.length} sector${LEGS.length>1?"s":""}</div></section>
  <div class="panel"><div class="calc" style="margin-top:0">
    <div><div class="l">Block</div><div class="v">${hm(tb)}</div><div class="s">op ${hm(pb)}</div></div>
    <div><div class="l">Flight</div><div class="v">${hm(tf)}</div><div class="s">OFF to ON</div></div>
    <div><div class="l">Night</div><div class="v">${hm(tn)}</div><div class="s">${nOk?"civil twilight, OUT to IN":"some legs incomplete"}</div></div>
    <div><div class="l">Sectors ready</div><div class="v">${LEGS.filter(l=>!readyMissing(l).length).length} / ${LEGS.length}</div><div class="s">for ROIS</div></div></div></div>
  <h2 class="rc-head">ROIS flight log <small>each card follows the ROIS screen top to bottom</small></h2>
  <div class="rc-grid">${LEGS.map(roisCard).join("")}</div>
  <p class="small">Dates and times are UTC, as ROIS asks. Seats: Capt left, FO right; take-off type is manual. Type and mode go only in the pilot flying's column. Night = sun more than 6° below the horizon, minute by minute from OUT to IN along the route (same as LogTen). ROIS locks Off Block, Take Off, Landing and On Block, so these are for checking; Doors Closed, Walkaround, the role table, Night and fuel are what you enter.</p>
  <h2 class="rc-head">EPTR trip report <small>one card per sector · same order as the Power Apps form</small></h2>
  ${eptrTotals()}
  <div class="rc-grid">${LEGS.map(eptrCard).join("")}</div>
  <p class="small">Each card follows the EPTR form top to bottom. Times are UTC with the UTC date, ETD and ETA are the scheduled STD and STA, as on the trip report. Night flying uses the same civil-twilight method as ROIS and LogTen. Total Block, Total Flight and Pay are worked out by the app.</p>
  <div class="panel endday"><h2 class="c-gd">End of duty</h2>
  <p class="small">After the last block-in: save the full-day PDF, then close the day. The page goes to standby until the next OFPs are loaded, and you can reopen it.</p>
  <p class="acts"><button class="now" id="ed-pdf">Save whole day (PDF)</button><button class="now close" id="ed-close">Close duty day</button></p></div>${ltPanel()}`;
}

/* ---------- night time: planned from the OFP, actual once OUT/OFF/ON/IN are in ---------- */
function nightCalc(l){const t=(state[l.id]&&state[l.id].t)||{},act=["out","off","on","in"].every(k=>toMin(t[k])!=null);
  const o0=toMin(l.std),on0=l.eta||l.sta,in0=diff(on0,l.sta)>720?m4(toMin(on0)+5):l.sta,pl={out:l.std,off:m4(o0+(+l.taxi||0)),on:on0,in:in0}; // ETA after STA: plan IN = ETA + 5
  const src=act?{out:t.out,off:t.off,on:t.on,in:t.in}:pl,T=legT({date:l.dz||DATEISO,...src});
  const a=APC[l.dep],b=APC[l.arr];if(!a||!b)return `<section class="panel s12" id="night-${l.id}"><h2 class="c-mu">Night time</h2><p class="small">Airport position not known for this leg.</p></section>`;
  const pos=m=>{const k=m<T.f?0:m>=T.n?1:(m-T.f)/(T.n-T.f);return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]};
  let c=0,prev=null;const ch=[];
  for(let m=T.o;m<T.i;m++){const p=pos(m),nt=sunEl((m+.5)*6e4,p[0],p[1])<-6;if(nt)c++;if(prev!==null&&nt!==prev)ch.push([m,nt]);prev=nt}
  const blk=T.i-T.o,z=m=>m4(m)+"Z",lz=m=>m4(m+480);
  const startN=sunEl((T.o+.5)*6e4,a[0],a[1])<-6;
  const tl=c===0?"All daylight (sun above 6° below the horizon the whole leg).":c===blk?"Night the whole leg.":
    (startN?"Night from OUT":"Day from OUT")+ch.map(([m,nt])=>`, ${nt?"night":"day"} from ${z(m)} (${lz(m)} PHT)`).join("")+" to IN.";
  const toN=sunEl(T.f*6e4,a[0],a[1])<-6,ldN=sunEl(T.n*6e4,b[0],b[1])<-6;
  const elF=sunEl(T.f*6e4,a[0],a[1]),elN=sunEl(T.n*6e4,b[0],b[1]);
  return `<section class="panel s12 ngt" id="night-${l.id}" aria-labelledby="h-ngt-${l.id}">
    <h2 id="h-ngt-${l.id}" class="c-or">Night time <span class="r">${act?"actual times":"planned from OFP"}</span></h2>
    <div class="trow">
      <div class="tbox"><div class="l">NIGHT</div><div class="v">${hm(c)}</div><div class="s">of ${hm(blk)} block</div></div>
      <div class="tbox"><div class="l">DAY</div><div class="v">${hm(blk-c)}</div><div class="s">${blk?Math.round(100*c/blk):0}% night</div></div>
      <div class="tbox"><div class="l">T/O · LDG</div><div class="v">${toN?"N":"D"} · ${ldN?"N":"D"}</div><div class="s">sun ${elF.toFixed(1)}° · ${elN.toFixed(1)}°</div></div>
    </div>
    <p class="ngt-tl">${tl}</p>
    <table class="ngt-t"><tr><th></th><th>OUT</th><th>OFF</th><th>ON</th><th>IN</th></tr>
      <tr><td>UTC</td><td>${z(T.o)}</td><td>${z(T.f)}</td><td>${z(T.n)}</td><td>${z(T.i)}</td></tr>
      <tr><td>PHT</td><td>${lz(T.o)}</td><td>${lz(T.f)}</td><td>${lz(T.n)}</td><td>${lz(T.i)}</td></tr></table>
    <p class="small">Night = sun more than 6° below the horizon (civil twilight), counted minute by minute OUT to IN at the aircraft’s position: at ${esc(l.depi)} until OFF, along a straight line to ${esc(l.arri)} until ON, then at ${esc(l.arri)}. Same method as LogTen.${act?"":` Planned OFF = STD + ${+l.taxi||0} min taxi, ON = OFP ETA. Switches to actual once all four block times are entered.`}</p>
  </section>`}
function updateCalcs(l){{const nb=document.getElementById("night-"+l.id);if(nb)nb.outerHTML=nightCalc(l)}
  const s=state[l.id],t=s.t;
  const set=(id,txt,cls)=>{const e=$("#"+id);if(e){e.textContent=txt;e.className="delta "+(cls||"")}};
  const dOut=sdelta(l.std,t.out),dIn=sdelta(l.sta,t.in),dEta=sdelta(l.eta,t.eta);
  set("d-out",fmtD(dOut),dOut>0?"c-rd":"c-gr"); set("d-in",fmtD(dIn),dIn>0?"c-rd":"c-gr"); set("d-eta",fmtD(dEta),dEta>0?"c-am":"c-gr");
  ["dcl","off","on"].forEach(k=>set("d-"+k,t[k]?plusPHT(t[k]):"","c-mu"));
  const blk=diff(t.out,t.in),flt=diff(t.off,t.on),txo=diff(t.out,t.off),txi=diff(t.on,t.in),ob=hmToMin(l.opb),pf=hmToMin(l.ft);
  const c=$("#calc"); if(c) c.innerHTML=`
    <div><div class="l">Block</div><div class="v">${hm(blk)}</div><div class="s">${blk!=null?fmtD(blk-ob)+" vs op":"op "+l.opb}</div></div>
    <div><div class="l">Flight</div><div class="v">${hm(flt)}</div><div class="s">${flt!=null?fmtD(flt-pf)+" vs OFP":"OFP "+l.ft}</div></div>
    <div><div class="l">Taxi out</div><div class="v">${hm(txo)}</div><div class="s">plan 0:${String(l.taxi).padStart(2,"0")}</div></div>
    <div><div class="l">Taxi in</div><div class="v">${hm(txi)}</div><div class="s">&nbsp;</div></div>`;
  const f=s.f,b=n(f.blk),r=n(f.rem),fc=$("#fcalc");
  if(fc){const burn=(b!=null&&r!=null)?b-r:null,plan=l.trip+l.taxiF,ex=(b!=null)?b-l.block:null,rd=(r!=null)?r-l.efr+ (ex||0)*0:null;
    fc.innerHTML=`
    <div><div class="l">Burn</div><div class="v">${burn??"—"}</div><div class="s">plan ${plan} (trip+taxi)</div></div>
    <div><div class="l">vs plan</div><div class="v ${burn!=null&&burn>plan?"c-rd":"c-gr"}">${burn!=null?(burn-plan>0?"+":"")+(burn-plan):"—"}</div><div class="s">kg</div></div>
    <div><div class="l">Block vs OFP</div><div class="v">${ex!=null?(ex>0?"+":"")+ex:"—"}</div><div class="s">OFP ${l.block}</div></div>
    <div><div class="l">At IN vs EFR</div><div class="v">${r!=null?(r-l.efr>0?"+":"")+(r-l.efr):"—"}</div><div class="s">EFR ${l.efr}</div></div>`;}
  if(fc){const ck=fuelChecks(l);fc.insertAdjacentHTML("beforeend",fuelCheckHTML(ck));
    [["blk","f-blk"],["rem","f-rem"],["upl","f-upl"]].forEach(([k,id])=>{const e=document.getElementById(id);if(!e)return;
      const lv=ck.filter(c=>c.f.includes(k)).reduce((a,c)=>c.lvl==="rd"?"rd":a||c.lvl,"");e.classList.toggle("fw-rd",lv==="rd");e.classList.toggle("fw-am",lv==="am")})}
  const tow=n(s.w.tow),lh=$("#ldwh");
  if(lh) lh.textContent=tow!=null?`Est ${tow-l.trip} from your TOW · MLDW ${LIM.mldw}`:`Plan ${l.ldw} · MLDW ${LIM.mldw}`;
  const rs=$("#rsum"); if(rs) rs.innerHTML=roisSum(l);
}

/* ---------- fuel cross-checks: catch typing slips against the OFP before ROIS ---------- */
function fuelChecks(l){const s=state[l.id],f=s.f||{},b=n(f.blk),r=n(f.rem),u=n(f.upl),out=[];
  const add=(lvl,fl,msg)=>out.push({lvl,f:fl,msg});
  const row=k=>fuelRow(l,k).kg, fin=row("FINAL RSV"), alt=(l.alt&&l.alt.fuel)||row("ALTN"), cont=row("CONTINGENCY");
  // Regulated minimum at the gate: trip + contingency + alternate + final reserve + taxi (no additional or extra fuel)
  const minBlk=[l.trip,cont,alt,fin].every(x=>x!=null)?l.trip+cont+alt+fin+(l.taxiF||0):null, plan=l.trip+(l.taxiF||0);
  const scale=(v,ref)=>v!=null&&ref&&v>0&&(Math.abs(v*10-ref)<ref*0.12||Math.abs(v-ref*10)<ref*1.2);
  if(b!=null){
    if(b<100)add("rd",["blk"],`Departure fuel ${b}: enter it in kg, not tonnes.`);
    else if(scale(b,l.block))add("rd",["blk"],`Departure fuel ${b} looks like a missing or extra digit (OFP block ${l.block}).`);
    else{
      if(minBlk!=null&&b<minBlk)add("rd",["blk"],`Departure fuel ${b} is below the regulated minimum ${minBlk} (trip + cont + altn + final + taxi).`);
      else if(b<l.block-100)add("am",["blk"],`Departure fuel is ${l.block-b} kg below OFP block ${l.block}.`);
      if(b>l.block+3000)add("am",["blk"],`Departure fuel is ${b-l.block} kg above OFP block. Check the entry.`);
    }}
  if(r!=null){
    if(r<100)add("rd",["rem"],`Remaining fuel ${r}: enter it in kg, not tonnes.`);
    else if(scale(r,l.efr))add("rd",["rem"],`Remaining fuel ${r} looks like a missing or extra digit (EFR ${l.efr}).`);
    else{
      if(b!=null&&r>=b)add("rd",["rem","blk"],`Remaining fuel ${r} is not less than departure fuel ${b}.`);
      else if(fin!=null&&r<fin)add("rd",["rem"],`Remaining fuel ${r} is below final reserve ${fin}.`);
      else if(fin!=null&&alt!=null&&r<fin+alt)add("am",["rem"],`Remaining fuel ${r} is below final reserve + alternate ${fin+alt}.`);
    }}
  if(b!=null&&r!=null&&b>=100&&r>=100&&r<b){const burn=b-r,d=burn-plan;
    if(Math.abs(d)>Math.max(800,plan*0.15))add("am",["blk","rem"],`Burn ${burn} vs plan ${plan} (trip + taxi): ${d>0?"+":""}${d} kg. Check both entries.`)}
  const i=LEGS.indexOf(l),pl=i>0?LEGS[i-1]:null,pr=pl?n((state[pl.id].f||{}).rem):null;
  if(pr!=null&&b!=null&&b>=100&&pr>=100){
    if(u!=null){const exp=pr+u,d=b-exp;
      if(Math.abs(d)>400)add("am",["upl","blk"],`Last arrival ${pr} + uplift ${u} = ${exp}, but departure fuel is ${b} (${d>0?"+":""}${d}). Check uplift units and entries.`)}
    else if(b>pr+400)add("am",["upl"],`Departure fuel is ${b-pr} kg more than last arrival ${pr}. Enter the uplift.`)}
  return out}
function fuelCheckHTML(ck){
  return `<div class="fchk ${ck.length?"":"ok"}" style="grid-column:1/-1">${ck.length?ck.map(c=>`<p class="c-${c.lvl}">${c.lvl==="rd"?"⚠":"△"} ${esc(c.msg)}</p>`).join(""):'<p class="c-gr">✓ Fuel entries agree with the OFP</p>'}</div>`}

/* ---------- offline copy (PDF) + close duty day ---------- */
const PX={bg:[26,30,46],p1:[37,42,61],p2:[49,56,80],ln:[58,68,102],tx:[232,238,244],mu:[140,163,184],cy:[74,208,224],gd:[240,200,92],or:[255,159,67],te:[46,196,182],gr:[53,199,89],rd:[255,90,82],am:[255,184,51]};
const INKC={ink:PX.tx,cy:PX.cy,or:PX.or,rd:PX.rd};
const DAYLONG=DD.daylong, TAIL=DD.tail, DATEISO=DD.dateiso; // DATEISO = UTC date of the first OUT
// jsPDF's built-in fonts only carry Latin-1, so swap the few symbols the page uses.
const safe=s=>String(s??"").replace(/→/g,"->").replace(/✓/g,"OK").replace(/≤/g,"<=").replace(/≥/g,">=").replace(/≠/g,"not").replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/…/g,"...").replace(/[–—]/g,"-").replace(/−/g,"-").replace(/[^\x20-\x7E\xA0-\xFF]/g,"");
function pdfKit(doc){
  const K={W:595,H:842,M:22};
  K.fill=(c)=>doc.setFillColor(c[0],c[1],c[2]);
  K.box=(x,y,w,h,c,r)=>{K.fill(c);r?doc.roundedRect(x,y,w,h,r,r,"F"):doc.rect(x,y,w,h,"F")};
  K.t=(x,y,s,o={})=>{doc.setFont("helvetica",o.b?"bold":"normal");doc.setFontSize(o.s||8);const c=o.c||PX.tx;doc.setTextColor(c[0],c[1],c[2]);doc.text(safe(s),x,y,{align:o.a||"left",maxWidth:o.mw})};
  K.wrap=(s,w,size)=>{doc.setFont("helvetica","normal");doc.setFontSize(size);return doc.splitTextToSize(safe(s),w)};
  K.page=(first)=>{if(!first)doc.addPage();K.box(0,0,K.W,K.H,PX.bg)};
  K.head=(title,sub,right)=>{K.box(K.M,K.M,K.W-2*K.M,44,PX.p2,4);K.box(K.M,K.M+42.5,K.W-2*K.M,1.5,PX.gd);
    K.t(K.M+10,K.M+20,title,{s:17,b:1});K.t(K.M+10,K.M+35,sub,{s:7.5,c:PX.mu});K.t(K.W-K.M-10,K.M+20,right,{s:15,b:1,c:PX.cy,a:"right"});return K.M+52};
  K.sec=(x,y,w,title,c,right)=>{K.t(x+2,y+9,title.toUpperCase(),{s:8,b:1,c});if(right)K.t(x+w-2,y+9,right,{s:6.5,c:PX.mu,a:"right"});doc.setDrawColor(c[0],c[1],c[2]);doc.setLineWidth(.7);doc.line(x,y+12,x+w,y+12);return y+15};
  K.foot=(txt)=>{K.t(K.M,K.H-12,txt,{s:6,c:PX.mu});K.t(K.W-K.M,K.H-12,`FO ${FO.name.toUpperCase()} · ${FO.id}`,{s:6,b:1,c:PX.mu,a:"right"})};
  K.pad=(x,y,w,ratio,strokes,label,bg)=>{const h=w/ratio;K.box(x,y,w,h,PX.p1,3);if(bg)bg(x,y,w/1000);
    if(label)K.t(x+5,y+9,label,{s:6.2,b:1,c:PX.mu});
    const s=w/1000;doc.setLineCap("round");doc.setLineJoin("round");
    (strokes||[]).forEach(st=>{const p=decode(st.p),c=INKC[st.c]||PX.tx;doc.setDrawColor(c[0],c[1],c[2]);
      for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i];doc.setLineWidth(Math.max(.5,(1.1+(b[2]/100)*1.9)*s*1000/600));doc.line(x+a[0]*s,y+a[1]*s,x+b[0]*s,y+b[1]*s)}});
    if(!(strokes||[]).length)K.t(x+w/2,y+h/2,"(nothing written)",{s:7,c:PX.mu,a:"center"});
    return y+h};
  // A tall pad, cut to what was written and split across as many PDF pages as it needs.
  K.padLong=(x,y,w,units,strokes,brk)=>{const s=w/1000,ss=strokes||[];
    const used=ss.length?Math.min(units,Math.max(300,Math.max(...ss.map(st=>Math.max(...decode(st.p).map(p=>p[1]))))+40)):300;
    let top=0;
    while(top<used-1){let avail=K.H-30-y;if(avail<70){brk();y=K.M+10;avail=K.H-30-y}
      const su=Math.min(used-top,avail/s),h=su*s;K.box(x,y,w,h,PX.p1,3);
      doc.saveGraphicsState();doc.rect(x,y,w,h,null);doc.clip();doc.discardPath();doc.setLineCap("round");doc.setLineJoin("round");
      ss.forEach(st=>{const p=decode(st.p),c=INKC[st.c]||PX.tx;doc.setDrawColor(c[0],c[1],c[2]);
        for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i];if(Math.max(a[1],b[1])<top-20||Math.min(a[1],b[1])>top+su+20)continue;
          doc.setLineWidth(Math.max(.5,(1.1+(b[2]/100)*1.9)*s*1000/600));doc.line(x+a[0]*s,y+(a[1]-top)*s,x+b[0]*s,y+(b[1]-top)*s)}});
      doc.restoreGraphicsState();
      if(!ss.length)K.t(x+w/2,y+h/2,"(nothing written)",{s:7,c:PX.mu,a:"center"});
      top+=su;y+=h}
    return y};
  return K;
}
const dv=d=>d==null?"":(d===0?"on time":(d>0?"+":"-")+Math.abs(d)+" min");
function legPDF(doc,l,first){
  const K=pdfKit(doc),s=state[l.id],t=s.t,f=s.f,w=s.w,A=s.atc,P=pinfo(l),C=cur(l),W=K.W-2*K.M,stamp=`Offline copy · ${l.ofp} · saved ${nowZ()}Z ${new Date().toISOString().slice(0,10)}`;
  K.page(first);
  let y=K.head(`${l.id}   ${l.dep} -> ${l.arr}`,`${DAYLONG} · ${DAYCREW.acVar} · Capt ${DAYCREW.short} · FO ${FO.name} · STD${l.std}Z (${l.stdl}L) · STA ${l.sta}Z (${l.stal}L) · Op blk ${l.opb}`,TAIL);
  // key plan strip
  const strip=[["CI",l.ci.replace("CI ",""),PX.gd],["AVG W/C",l.wc,PX.gd],["BLK / CALC",`${l.blk} / ${l.calc}`,PX.tx],["FLT",l.ft,PX.gd],["ALTN",l.altn,PX.cy],["PAX",String(l.pax),PX.tx],["OFP NO.",l.ofp.split(" · ")[0].replace("OFP ",""),PX.tx]];
  const sw=W/strip.length;strip.forEach(([a,b,c],i)=>{K.box(K.M+i*sw,y,sw-3,30,PX.p1,3);K.t(K.M+i*sw+6,y+10,a,{s:6.2,b:1,c:PX.mu});K.t(K.M+i*sw+6,y+24,b,{s:12,b:1,c})});
  y+=36;
  // timings (left) / fuel + weights (right)
  const lw=W*.5-4,rx=K.M+W*.5+4,rw=W*.5-4;
  let ly=K.sec(K.M,y,lw,"Timings (UTC)",PX.or,"plan · actual · vs plan");
  const row=(n,lab,plan,act,dl,c,shade)=>{K.box(K.M,ly,lw,15,shade?PX.p2:PX.p1);K.t(K.M+5,ly+10.5,n,{s:7.5,b:1,c});K.t(K.M+16,ly+10.5,lab,{s:7.5,b:1,c});
    K.t(K.M+lw*.52,ly+10.5,plan,{s:6.8,c:PX.mu,a:"right"});K.t(K.M+lw*.74,ly+10.5,act||"----",{s:9,b:1,c:act?PX.tx:PX.mu,a:"right"});K.t(K.M+lw-5,ly+10.5,dl||"",{s:6.5,c:PX.mu,a:"right"});ly+=15};
  K.t(K.M+2,ly+8,"DEPARTURE",{s:6.4,b:1,c:PX.or});ly+=11;
  row("1","DCL","",t.dcl,"",PX.or,0);row("2","OUT",`STD ${l.std}`,t.out,dv(sdelta(l.std,t.out)),PX.or,1);row("3","OFF","",t.off,"",PX.or,0);
  row("4","ETA",`plan ${l.eta}`,t.eta,dv(sdelta(l.eta,t.eta)),PX.or,1);row("5","TOW",`plan ${l.tow}`,w.tow,n(w.tow)!=null?(n(w.tow)-l.tow>0?"+":"")+(n(w.tow)-l.tow)+" kg":"",PX.or,0);
  row("6","PAX",`OFP ${l.pax}`,w.pax,(wcv(l,"wr")||wcv(l,"wa"))?`WCHR ${wcv(l,"wr")}R ${wcv(l,"wa")}A`:"",PX.or,1);
  K.t(K.M+2,ly+8,"ARRIVAL · ON / IN / REMAINING FUEL",{s:6.4,b:1,c:PX.te});ly+=11;
  row("1","ON","",t.on,"",PX.te,0);row("2","IN",`STA ${l.sta}`,t.in,dv(sdelta(l.sta,t.in)),PX.te,1);
  row("3","REM FUEL",`EFR ${l.efr}`,f.rem,n(f.rem)!=null?(n(f.rem)-l.efr>0?"+":"")+(n(f.rem)-l.efr)+" kg":"",PX.te,0);
  const blk=diff(t.out,t.in),flt=diff(t.off,t.on),txo=diff(t.out,t.off),txi=diff(t.on,t.in);
  const cw=lw/4;[["Block",hm(blk),blk!=null?dv(blk-hmToMin(l.opb))+" vs op":"op "+l.opb],["Flight",hm(flt),flt!=null?dv(flt-hmToMin(l.ft))+" vs OFP":"OFP "+l.ft],["Taxi out",hm(txo),"plan 0:"+String(l.taxi).padStart(2,"0")],["Taxi in",hm(txi),""]]
    .forEach(([a,b,c2],i)=>{K.box(K.M+i*cw,ly+3,cw-3,30,PX.p2,3);K.t(K.M+i*cw+5,ly+12,a,{s:6,b:1,c:PX.mu});K.t(K.M+i*cw+5,ly+24,b,{s:10,b:1});K.t(K.M+i*cw+5,ly+31,c2,{s:5.5,c:PX.mu})});
  ly+=36;
  let ry=K.sec(rx,y,rw,"Fuel (kg)",PX.gd,"OFP plan");
  l.fuel.forEach((r,i)=>{const c={pt:PX.gr,bl:PX.gr,efr:PX.te,ex:PX.gd}[r[3]]||PX.tx;K.box(rx,ry,rw,11.5,i%2?PX.p2:PX.p1);
    K.t(rx+5,ry+8.3,r[0],{s:6.6,b:!!r[3],c:r[3]?c:PX.mu});K.t(rx+rw-40,ry+8.3,String(r[1]),{s:7.4,b:1,c,a:"right"});K.t(rx+rw-5,ry+8.3,r[2],{s:6.4,c:PX.mu,a:"right"});ry+=11.5});
  const b=n(f.blk),r=n(f.rem),burn=(b!=null&&r!=null)?b-r:null,plan=l.trip+l.taxiF;
  ry+=3;[["Departure fuel",f.blk?f.blk:"----",`OFP ${l.block}`],["Uplift",f.upl||"----",""],["Burn",burn??"----",`plan ${plan}${burn!=null?" ("+(burn-plan>0?"+":"")+(burn-plan)+")":""}`]]
    .forEach(([a,v,h],i)=>{const bw=rw/3;K.box(rx+i*bw,ry,bw-3,28,PX.p2,3);K.t(rx+i*bw+5,ry+9,a,{s:6,b:1,c:PX.mu});K.t(rx+i*bw+5,ry+21,String(v),{s:10,b:1});K.t(rx+i*bw+bw-8,ry+9,h,{s:5.5,c:PX.mu,a:"right"})});
  ry+=32;ry=K.sec(rx,ry,rw,"Weights (kg)",PX.or);
  [["ZFW",w.zfw,`plan ${l.zfw} · MZFW ${LIM.mzfw}`],["LDW",w.ldw,`plan ${l.ldw} · MLDW ${LIM.mldw}`]].forEach(([a,v,h],i)=>{K.box(rx,ry,rw,15,i%2?PX.p2:PX.p1);K.t(rx+5,ry+10.5,a,{s:7.5,b:1,c:PX.mu});K.t(rx+60,ry+10.5,v||"----",{s:9,b:1,c:v?PX.tx:PX.mu});K.t(rx+rw-5,ry+10.5,h,{s:6.2,c:PX.mu,a:"right"});ry+=15});
  y=Math.max(ly,ry)+6;
  // clearance
  y=K.sec(K.M,y,W,"ATC clearance",PX.cy,l.tp);
  const dchg=!!(A.drwy||A.dsid),achg=!!(A.arwy||A.star);
  const inuse=(lab,txt,chg,ox)=>{K.box(ox,y,W/2-3,18,chg?[78,62,30]:PX.p1,3);K.t(ox+5,y+12,lab,{s:6.4,b:1,c:PX.mu});K.t(ox+70,y+12.5,txt,{s:10,b:1,c:chg?PX.am:PX.cy});K.t(ox+W/2-9,y+12,chg?"NOT AS FILED":"as filed",{s:6.4,b:1,c:chg?PX.am:PX.gr,a:"right"})};
  inuse(`DEP ${P.da}`,`RWY ${C.dr}  ${C.ds?"SID "+C.ds:""}`,dchg,K.M);inuse(`ARR ${P.aa}`,`RWY ${C.ar}  ${C.st?"STAR "+C.st:""}`,achg,K.M+W/2+3);y+=22;
  const toks=eff(l),filed=RTOK(l),rt=A.rt||[];let tx=K.M+4,ty=y+12;K.box(K.M,y,W,toks.length>9?36:20,PX.p2,3);
  doc.setFont("helvetica","bold");doc.setFontSize(10);
  toks.forEach((tk,i)=>{const tw=doc.getTextWidth(safe(tk));if(tx+tw>K.M+W-6){tx=K.M+4;ty+=15}
    const ch=tk!==filed[i],c=ch?PX.am:(tk.includes("/")||isProc(tk))?PX.cy:/^[A-Z]{1,2}\d{1,3}[A-Z]?$/.test(tk)?PX.gd:PX.tx;
    K.t(tx,ty,tk,{s:10,b:1,c});
    if(rt[i]==="ok"){K.t(tx+tw+1,ty-4,"OK",{s:5,b:1,c:PX.gr})}
    if(rt[i]==="x"){doc.setDrawColor(PX.rd[0],PX.rd[1],PX.rd[2]);doc.setLineWidth(1.2);doc.line(tx,ty-3.5,tx+tw,ty-3.5)}
    tx+=tw+12});
  y=ty+(toks.length>9?9:8);
  if(dchg||achg){K.t(K.M+2,y+7,"OFP filed: "+filed.join(" "),{s:6.4,c:PX.mu});y+=10}
  const cz=A.crz??parseInt(l.fl.replace(/\D/g,""),10)*100,fa=ft=>ft==null?"--":ft<=11000?ft+" ft":"FL"+String(ft/100).padStart(3,"0");
  const cl=[["Initial climb",A.alt?fa(A.alt):"--"],["Cruise",fa(cz)+(A.crz==null?" (OFP)":"")],["Squawk",A.sq||"----"],["Rwy hdg",A.rhdg?"YES":"-"],["Radar vectors",A.rv?"YES":"-"]];
  const cw2=W/cl.length;cl.forEach(([a,v],i)=>{K.box(K.M+i*cw2,y+3,cw2-3,26,PX.p1,3);K.t(K.M+i*cw2+5,y+12,a,{s:6,b:1,c:PX.mu});K.t(K.M+i*cw2+5,y+24,v,{s:10,b:1,c:a==="Squawk"&&["7500","7600","7700"].includes(A.sq)?PX.rd:PX.tx})});
  y+=33;
  if(A.txt){K.box(K.M,y,W,16,PX.p1,3);K.t(K.M+5,y+11,"Typed: "+A.txt,{s:8,mw:W-10});y+=19}
  {const cs=clrSentence(l);if(cs){const ls=K.wrap("As tapped: "+cs,W-10,8);K.box(K.M,y,W,ls.length*10+6,PX.p1,3);ls.forEach((x,i)=>K.t(K.M+5,y+11+i*10,x,{s:8,b:1,c:PX.cy}));y+=ls.length*10+9}}
  if(K.H-30-y<W/CLR_R){K.foot(stamp);K.page(false);y=K.M+10}
  K.pad(K.M,y,W,CLR_R,(ink[l.id]||{}).clr,"",(px,py,sc)=>{const PC={mu:PX.mu,cy:PX.cy,gd:PX.gd,tx:PX.tx};
    clrLayout(l).forEach(i=>K.t(px+i.x*sc,py+i.y*sc,i.t,{s:i.fs*sc*0.86,b:i.c!=="mu",c:PC[i.c]}))});
  K.foot(stamp);
  // page 2: weather, notes, OFP notes
  K.page(false);y=K.head(`${l.id}   ${l.dep} -> ${l.arr}`,`${DAYLONG} · weather, notes and dispatch notes`,TAIL);
  const hw=(W-6)/2;
  y=K.sec(K.M,y,W,"Weather",PX.cy);
  K.t(K.M+2,y+9,`ORIGIN ${l.dep} · ATIS ${s.wx.ao||"--"}`,{s:7.5,b:1,c:PX.cy});K.t(K.M+hw+8,y+9,`DEST ${l.arr} · ATIS ${s.wx.ad||"--"}`,{s:7.5,b:1,c:PX.te});y+=13;
  K.pad(K.M,y,hw,1.5,(ink[l.id]||{}).wxo);const yy=K.pad(K.M+hw+6,y,hw,1.5,(ink[l.id]||{}).wxd);y=yy+8;
  {const ph=hw/1.5+16,no=+s.wx.xo||0,nd=+s.wx.xd||0;let yo=y,yd=y;
    for(let n=1;n<=Math.max(no,nd);n++){
      if(Math.max(yo,yd)+ph>K.H-30){K.foot(stamp);K.page(false);yo=yd=K.M+10}
      if(n<=no){K.t(K.M+2,yo+9,`ORIGIN UPDATE ${n+1} · ATIS ${s.wx["ao"+n]||"--"} · added ${s.wx["to"+n]||"--"}Z`,{s:7,b:1,c:PX.cy});yo=K.pad(K.M,yo+13,hw,1.5,(ink[l.id]||{})["wxo"+n])+6}
      if(n<=nd){K.t(K.M+hw+8,yd+9,`DEST UPDATE ${n+1} · ATIS ${s.wx["ad"+n]||"--"} · added ${s.wx["td"+n]||"--"}Z`,{s:7,b:1,c:PX.te});yd=K.pad(K.M+hw+6,yd+13,hw,1.5,(ink[l.id]||{})["wxd"+n])+6}}
    y=Math.max(yo,yd)+2;
    if(no||nd){if(y+W/2.2+40>K.H-30){K.foot(stamp);K.page(false);y=K.M+10}}}
  y=K.sec(K.M,y,W,"My notes",PX.mu);
  if(A.note){const ls=K.wrap(A.note,W-10,8);K.box(K.M,y,W,ls.length*10+6,PX.p1,3);ls.forEach((x,i)=>K.t(K.M+5,y+11+i*10,x,{s:8}));y+=ls.length*10+10}
  {const IK=ink[l.id]||{},brk=()=>{K.foot(stamp);K.page(false)};
   for(let i=1;i<=notesPages(l.id);i++){const st=IK[i>1?"notes"+i:"notes"]||[];if(i>1&&!st.length)continue;
     if(i>1){if(K.H-30-y<90){brk();y=K.M+10}K.t(K.M+2,y+9,"Page "+i,{s:7,b:1,c:PX.mu});y+=13}
     y=K.padLong(K.M,y,W,1000/NOTES_R,st,brk)+8}}
  y=K.sec(K.M,y,W,"OFP / dispatch notes",PX.gd);
  const items=[l.alert,...(COMMON.aog?[COMMON.aog]:[]),...COMMON.melItems.map(x=>`MEL ${x.ref} CAT ${x.cat} (row ${x.no}, due ${x.due}, ${x.left===1?"due tomorrow":x.left+" days left"})${x.flag?" · "+x.flag:""}: ${x.defect}. ${x.status}.`),"On the OFP but not in the report: "+COMMON.ofpOnly.join(" · "),COMMON.mel,...l.notes,COMMON.setwa,"Ground support: "+l.gse.map(g=>`${g[0]} (${g[1]}): ${g[2].map(c=>c[0]).join(", ")}`).join(" · ")];
  items.forEach(it=>{const ls=K.wrap(it,W-14,6.8);if(y+ls.length*8.5>K.H-26)return;ls.forEach((x,i)=>K.t(K.M+(i?10:4),y+8+i*8.5,(i?"":"• ")+x,{s:6.8}));y+=ls.length*8.5+3});
  K.foot(stamp);
}
function dayPDF(doc){
  const K=pdfKit(doc),W=K.W-2*K.M;K.page(true);
  let y=K.head(`Duty day ${DAYLONG}`,`${DAYCREW.acVar} · Capt ${DAYCREW.short} · FO ${FO.name} · ${LEGS.length} sectors`,TAIL);
  y=K.sec(K.M,y,W,"Day totals (UTC)",PX.gd);
  const cols=["Flight","Sector","Out","Off","On","In","Block","Op blk","Flight","Burn","Rem fuel"],cx=[0,.11,.24,.32,.40,.48,.56,.65,.74,.83,.92].map(x=>K.M+5+x*(W-10));
  K.box(K.M,y,W,15,PX.p2);cols.forEach((c,i)=>K.t(cx[i],y+10.5,c,{s:6.8,b:1,c:PX.mu}));y+=15;
  let tb=0,tf=0,pb=0;
  LEGS.forEach((l,j)=>{const s=state[l.id],t=s.t,b=diff(t.out,t.in),f=diff(t.off,t.on);if(b!=null)tb+=b;if(f!=null)tf+=f;pb+=hmToMin(l.opb);
    const burn=(n(s.f.blk)!=null&&n(s.f.rem)!=null)?n(s.f.blk)-n(s.f.rem):null;
    K.box(K.M,y,W,16,j%2?PX.p2:PX.p1);[l.id,`${l.depi}-${l.arri}`,t.out||"--",t.off||"--",t.on||"--",t.in||"--",hm(b),l.opb,hm(f),burn??"--",s.f.rem||"--"].forEach((v,i)=>K.t(cx[i],y+11,String(v),{s:8,b:i===0||i===6}));y+=16});
  K.box(K.M,y,W,17,PX.p2);K.t(cx[0],y+12,"TOTAL",{s:8,b:1,c:PX.gd});K.t(cx[6],y+12,hm(tb),{s:9,b:1,c:PX.gd});K.t(cx[7],y+12,hm(pb),{s:8,c:PX.mu});K.t(cx[8],y+12,hm(tf),{s:9,b:1,c:PX.gd});y+=24;
  K.t(K.M+2,y,"Block = OUT to IN, flight = OFF to ON, burn = departure fuel minus remaining fuel at IN. Each sector's full sheet follows.",{s:6.8,c:PX.mu});
  K.foot(`Offline copy · duty day ${DAY} · saved ${nowZ()}Z`);
  return {tb,tf,pb};
}
let toastT;function toast(msg,bad){const e=$("#toast");e.textContent=msg;e.className="toast"+(bad?" bad":"");e.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>e.hidden=true,4500)}
async function saveCopy(which){
  if(!window.jspdf||!window.jspdf.jsPDF){toast("The PDF tool hasn't loaded. Open the page once with signal, then try again.",1);return false}
  const doc=new window.jspdf.jsPDF({unit:"pt",format:"a4"});
  let fname;
  if(which==="day"){dayPDF(doc);LEGS.forEach(l=>legPDF(doc,l,false));fname=`FlightNotes_${DAY}_day.pdf`}
  else{const l=LEGS.find(x=>x.id===which);legPDF(doc,l,true);fname=`FlightNotes_${l.id}_${DAY}.pdf`}
  const blob=doc.output("blob");
  let dl=null;try{dl=window.claude&&window.claude.use?await window.claude.use("downloads"):null}catch(e){}
  if(!dl){toast("Saving files isn't available in this view. Open the artifact in Safari or the Claude app.",1);return false}
  try{await dl.save({filename:fname,data:blob});toast("Saved "+fname+". Open it from Files or GoodNotes, no signal needed.");return true}
  catch(e){const c=e&&e.code;if(c==="declined"){toast("Not saved.",1);return false}
    toast(c==="rate_limited"?"A save is already open. Finish it, then try again.":"Couldn't save the file ("+(c||"error")+").",1);return false}
}
// Closing a duty day: keep a small summary, then show a standby screen until the next day's OFPs are loaded.
let CLOSED=lsGet("fn_closed_"+DAY), DAYS=lsGet("fn_days")||[];
function daySummary(){let tb=0,tf=0;const legs=LEGS.map(l=>{const t=state[l.id].t,b=diff(t.out,t.in),f=diff(t.off,t.on);if(b!=null)tb+=b;if(f!=null)tf+=f;
  return {id:l.id,sec:`${l.depi}-${l.arri}`,out:t.out||"",in:t.in||"",blk:hm(b),flt:hm(f)}});return {day:DAY,label:DAYLONG,tail:TAIL,legs,tb:hm(tb),tf:hm(tf)}}
// Day list and closed record: written locally first; if the account write can't happen now it is queued and sent on reconnect.
async function metaPut(doc,body){const q=lsGet("fn_metaq")||{};q[doc]=body;lsSet("fn_metaq",q);
  if(!(db&&uid&&navigator.onLine))return;
  try{await db.collection("data/users/"+uid).doc(doc).set(body);const r=lsGet("fn_metaq")||{};if(JSON.stringify(r[doc])===JSON.stringify(body)){delete r[doc];lsSet("fn_metaq",r)}}catch(e){}}
async function metaFlush(){if(!(db&&uid&&navigator.onLine))return;const q=lsGet("fn_metaq")||{};for(const d of Object.keys(q))await metaPut(d,q[d])}
window.addEventListener("online",()=>metaFlush());
async function syncDays(){lsSet("fn_days",DAYS);await metaPut("days",{list:DAYS,updated:Date.now()})}
async function setClosed(rec){CLOSED=rec;lsSet("fn_closed_"+DAY,rec);
  await metaPut("closed_"+DAY,rec?{...rec}:{open:true,updated:Date.now()})}
async function closeDay(){
  const miss=LEGS.map(l=>[l.id.slice(3),readyMissing(l)]).filter(x=>x[1].length);
  if(miss.length&&!(await ask("Still missing for ROIS and LogTen: "+miss.map(([f,m])=>f+": "+m.join(", ")).join(" · ")+". Close the day anyway?","Close anyway","Go back")))return;
  if(!(await ask(`Close the ${DAYLONG} duty day? You’ll be offered the full-day PDF first. The page then goes to standby until the next OFPs are loaded. You can reopen it.`,"Close day")))return;
  const ok=await saveCopy("day");
  if(!ok&&!(await ask("The day PDF wasn’t saved. Close the day anyway?","Close anyway","Go back")))return;
  const sum=daySummary();DAYS=[sum,...DAYS.filter(d=>d.day!==DAY)].slice(0,60);await syncDays();
  await setClosed({closed:Date.now(),at:nowZ(),...sum});current=LEGS.length;render();window.scrollTo({top:0})}
async function reopenDay(){await setClosed(null);lsSet("fn_closed_"+DAY,null);render()}
function standbyView(){const c=CLOSED;
  return `<section class="hero"><h1>Standby <small>duty day closed</small></h1><div class="pf">${esc(c.label)} · ${esc(c.tail)} · closed ${esc(c.at)}Z</div></section>
  <div class="panel stand">
    <p class="big">${c.legs.length} sectors · block ${esc(c.tb)} · flight ${esc(c.tf)}</p>
    <table class="dtab"><thead><tr><th>Flight</th><th>Sector</th><th>Out</th><th>In</th><th>Block</th><th>Flight</th></tr></thead>
    <tbody>${c.legs.map(x=>`<tr><td>${esc(x.id)}</td><td>${esc(x.sec)}</td><td>${esc(x.out||"—")}</td><td>${esc(x.in||"—")}</td><td>${esc(x.blk)}</td><td>${esc(x.flt)}</td></tr>`).join("")}</tbody></table>
    <h2 class="c-cy" style="margin-top:16px">Next duty</h2>
    <p>Upload the next OFPs in a chat with Claude and ask to load them into the flight notes artifact. This same link updates, so keep it bookmarked.</p>
    <p class="acts"><button class="now" id="sb-pdf">Save the ${esc(c.day)} PDF again</button><button class="now" id="sb-open">Reopen this day</button></p>
  </div>
  ${ltPanel()}
  <div style="margin-top:16px">${monthHTML()}</div>
  ${DAYS.length>1?`<div class="panel"><h2 class="c-mu">Earlier duty days</h2><table class="dtab"><thead><tr><th>Day</th><th>Tail</th><th>Sectors</th><th>Block</th><th>Flight</th></tr></thead><tbody>${DAYS.filter(d=>d.day!==DAY).map(d=>`<tr><td>${esc(d.label)}</td><td>${esc(d.tail)}</td><td>${d.legs.map(x=>esc(x.id.slice(3))).join(" · ")}</td><td>${esc(d.tb)}</td><td>${esc(d.tf)}</td></tr>`).join("")}</tbody></table></div>`:""}`}
async function loadDayState(){if(!db||!uid)return;
  try{const a=await db.collection("data/users/"+uid).doc("closed_"+DAY).get();if(a.exists){const v=JSON.parse(JSON.stringify(a.data()));CLOSED=v.open?null:v;lsSet("fn_closed_"+DAY,CLOSED)}}catch(e){}
  try{const b=await db.collection("data/users/"+uid).doc("days").get();if(b.exists){const v=JSON.parse(JSON.stringify(b.data()));const m=new Map();[...(v.list||[]),...DAYS].forEach(d=>{if(!m.has(d.day))m.set(d.day,d)});DAYS=[...m.values()];lsSet("fn_days",DAYS)}}catch(e){}}
($("#savecopy")||{}).onclick=()=>saveCopy(CLOSED||current>=LEGS.length?"day":LEGS[current].id);

function render(){
  pads.length=0;
  const legv=!CLOSED&&current<LEGS.length; document.body.classList.toggle("legview",legv); $("#phasebar").hidden=!legv;
  tabs(); applyPhase();
  const m=$("#main");
  if(CLOSED){m.innerHTML=standbyView();$("#sb-pdf").onclick=()=>saveCopy("day");$("#sb-open").onclick=reopenDay;bindLT();return}
  if(current===LEGS.length+1){m.innerHTML=monthHTML();return}
  if(current===LEGS.length){m.innerHTML=dayView();$("#ed-pdf").onclick=()=>saveCopy("day");$("#ed-close").onclick=closeDay;bindLT();return}
  const l=LEGS[current]; m.innerHTML=legView(l);
  m.querySelectorAll("[data-g]").forEach(inp=>{
    inp.addEventListener("input",()=>{
      let v=inp.value;
      if(inp.classList.contains("t")){v=v.replace(/\D/g,"").slice(0,4);inp.value=v}
      state[l.id][inp.dataset.g][inp.dataset.k]=v; updateCalcs(l);
      if(inp.dataset.k==="in")tabs();
      if(["zfw","blk"].includes(inp.dataset.k))paintKey();
      queue("leg",l.id);
    });
  });
  m.querySelectorAll("[data-now]").forEach(b=>b.onclick=()=>{const k=b.dataset.now,v=nowZ();state[l.id].t[k]=v;$("#t-"+k).value=v;updateCalcs(l);if(k==="in"){tabs();offerLog(l)}queue("leg",l.id)});
  const paintRoute=()=>{const t=eff(l),f=RTOK(l),ch=t.some((x,i)=>x!==f[i]);
    $("#route").innerHTML=routeHTML(t.join(" "),state[l.id].atc.rt,f);
    $("#filed").innerHTML=ch?"OFP filed: "+f.map((x,i)=>x!==t[i]?`<s>${esc(x)}</s>`:esc(x)).join(" "):"";paintSent(l)};
  const paintProcs=()=>{$("#procs").innerHTML=procHTML(l);paintRoute();paintLive(l)};
  $("#procs").addEventListener("click",e=>{const A=state[l.id].atc,P=pinfo(l);
    const c=e.target.closest("[data-pk]");if(c){openPick(l,c.dataset.pk,paintProcs);return}
    const r=e.target.closest("[data-preset]");if(r){if(r.dataset.preset==="dep"){A.drwy=null;A.dsid=null}else{A.arwy=null;A.star=null}paintProcs();queue("leg",l.id);return}
    const u=e.target.closest("[data-last]");if(u){const dep=u.dataset.last==="dep",L=LIB.last[(dep?"dep|"+P.da+"|"+pre(P.dsid):"arr|"+P.aa+"|"+pre(P.star))];if(!L)return;
      if(dep){A.drwy=L.rwy===P.dr?null:L.rwy;A.dsid=(L.proc===P.dsid&&!A.drwy)?null:L.proc}
      else{A.arwy=L.rwy===P.ar?null:L.rwy;A.star=(L.proc===P.star&&!A.arwy)?null:L.proc}
      paintProcs();queue("leg",l.id)}});
  $("#route").addEventListener("click",e=>{const b=e.target.closest(".rt");if(!b)return;const i=+b.dataset.ri;
    const A0=state[l.id].atc,a=A0.rt||(A0.rt=[]);a[i]=RTS[(RTS.indexOf(a[i]||"")+1)%3];
    const q=(A0.seq||[]).filter(x=>x!==i);if(a[i]==="ok")q.push(i);A0.seq=q;
    paintRoute();queue("leg",l.id)});
  $("#rt-all").onclick=()=>{const A0=state[l.id].atc;A0.rt=l.route.split(" ").map(()=>"ok");A0.seq=A0.rt.map((_,i)=>i);paintRoute();queue("leg",l.id)};
  $("#rt-reset").onclick=()=>{state[l.id].atc.rt=[];state[l.id].atc.seq=[];paintRoute();queue("leg",l.id)};
  $("#clrs-use").onclick=()=>{const t=clrSentence(l);if(!t)return;const i=$("#a-txt");i.value=t;state[l.id].atc.txt=t;queue("leg",l.id)};
  paintProcs();
  // clearance controls
  const A=state[l.id].atc, ofpCrz=parseInt(l.fl.replace(/\D/g,""),10)*100;
  const paintClr=()=>{
    $("#o-alt").innerHTML=A.alt?fmtAlt(A.alt):'<span class="c-mu">—</span>';
    const cz=A.crz??ofpCrz; $("#o-crz").innerHTML=fmtAlt(cz)+(A.crz==null?"<small>OFP</small>":"");
    const sq=$("#sq"); const emg=["7500","7600","7700"].includes(A.sq); sq.innerHTML=segSVG((A.sq||"----"),emg); sq.classList.toggle("set",!!A.sq); sq.classList.toggle("emg",emg);
    m.querySelectorAll("[data-tog]").forEach(b=>b.setAttribute("aria-pressed",String(!!A[b.dataset.tog])));
    paintSent(l);paintLive(l);
  };
  m.querySelectorAll(".step[data-wc] .sb").forEach(b=>{const k=b.closest(".step").dataset.wc,d=+b.dataset.d;
    b.onclick=()=>{state[l.id].w[k]=Math.max(0,Math.min(30,wcv(l,k)+d));paintWc(l);queue("leg",l.id)}});
  paintWc(l);
  m.querySelectorAll(".step[data-step] .sb").forEach(b=>{
    const k=b.closest(".step").dataset.step,d=+b.dataset.d; let t1,t2;
    const bump=()=>{
      if(k==="crz"){A.crz=Math.max(1000,Math.min(41000,(A.crz??ofpCrz)+d))}
      else{const v=Math.max(0,Math.min(41000,(A.alt||0)+d));A.alt=v||null}
      paintClr();queue("leg",l.id)};
    const stopR=()=>{clearTimeout(t1);clearInterval(t2)};
    b.addEventListener("pointerdown",e=>{e.preventDefault();bump();stopR();t1=setTimeout(()=>{t2=setInterval(bump,110)},450)});
    ["pointerup","pointercancel","pointerleave"].forEach(ev=>b.addEventListener(ev,stopR));
    b.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();bump()}});
  });
  m.querySelectorAll("[data-tog]").forEach(b=>b.onclick=()=>{const k=b.dataset.tog;A[k]=!A[k];paintClr();queue("leg",l.id)});
  $("#sq").onclick=()=>openSq(l.id,paintClr);
  m.querySelectorAll("[data-ro]").forEach(b=>b.onclick=()=>{const s=state[l.id];s.r=s.r||{};s.r[b.dataset.ro]=b.dataset.v;
    b.parentElement.querySelectorAll("[data-ro]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));updateCalcs(l);queue("leg",l.id)});
  paintClr();
  m.querySelectorAll(".pad").forEach(w=>new Pad(w,l.id,w.dataset.pad,+w.dataset.ratio));
  {const g=$("#gonext");if(g)g.onclick=()=>{const i=LEGS.indexOf(l);if(LEGS[i+1]){phase="brief";lsSet("fn2_phase","brief");goTo(i+1)}else goTo(LEGS.length)}}
  {const p=$("#legpdf");if(p)p.onclick=()=>saveCopy(l.id)}
  {const w=$("#w-tow");if(w)w.addEventListener("change",()=>{const v=normTow(w.value);if(v!==w.value&&w.value!==""){w.value=v;state[l.id].w.tow=v;queue("leg",l.id)}})}
  $("#clearleg").onclick=async()=>{if(await ask(`Clear everything you entered and wrote on ${l.id}?`,"Clear leg")){state[l.id]={t:{},f:{},w:{},atc:{},wx:{}};ink[l.id]={};queue("leg",l.id);queue("ink",l.id);render()}};
  wxAddBind(l);
  {const b=$("#notesmore");if(b)b.onclick=()=>addNotesPage(l.id,false)}
  m.querySelectorAll("[data-up]").forEach(b=>b.onclick=()=>{const [g,k,v]=b.dataset.up.split("|");state[l.id][g]=state[l.id][g]||{};state[l.id][g][k]=v;
    const i=m.querySelector(`[data-g="${g}"][data-k="${k}"]`);if(i)i.value=v;updateCalcs(l);queue("leg",l.id)});
  {const f=$("#ffull"),tb=$("#ftab");const lab=()=>f.textContent=tb.classList.contains("full")?"Show key lines only":"Show all fuel lines";lab();
    f.onclick=()=>{lsSet("fn_ffull",tb.classList.toggle("full"));lab()}}
  {const a=$("#ackbtn");if(a)a.onclick=()=>{const s=state[l.id];s.ui=s.ui||{};s.ui.ack=true;queue("leg",l.id);const d=$("#astrip");d.classList.add("ack");d.open=false;a.remove()}}
  applyPhase();
  {const md=$("#meld");if(md)md.addEventListener("toggle",()=>{lsSet("fn_melopen",md.open);md.querySelector(".tw").textContent=md.open?"Hide":"Show"})}
  {const rail=m.querySelector("#mjump");if(rail){const ids=[...rail.querySelectorAll("[data-jump]")].map(b=>b.dataset.jump),nm=x=>rail.querySelector(`[data-jump="${x}"]`).textContent;
    const show=id=>{if(!ids.includes(id))id=ids[0];lsSet("fn_mpage",id);ids.forEach(x=>{const e=document.getElementById(x);if(e)e.classList.toggle("on",x===id)});
      rail.querySelectorAll("[data-jump]").forEach(b=>b.setAttribute("aria-current",String(b.dataset.jump===id)));requestAnimationFrame(()=>pads.forEach(p=>p.resize()))};
    ids.forEach((id,i)=>{const e=document.getElementById(id);if(!e)return;const p=ids[i-1],n=ids[i+1];
      e.insertAdjacentHTML("beforeend",`<div class="mpnav">${p?`<button type="button" class="now" data-mp="${p}">‹ ${nm(p)}</button>`:"<span></span>"}${n?`<button type="button" class="now go" data-mp="${n}">${nm(n)} ›</button>`:""}</div>`)});
    const go=id=>{show(id);window.scrollTo({top:0})};
    rail.querySelectorAll("[data-jump]").forEach(b=>b.onclick=()=>go(b.dataset.jump));
    m.querySelectorAll("[data-mp]").forEach(b=>b.onclick=()=>go(b.dataset.mp));
    show(lsGet("fn_mpage")||ids[0])}}
  paintLive(l);
  updateCalcs(l);
}

/* tools */
$("#tools").querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>{penColor=b.dataset.c;erasing=false;document.body.classList.remove("erasing");
  $("#tools").querySelectorAll("[data-c]").forEach(x=>x.setAttribute("aria-pressed",x===b));$("#eraser").setAttribute("aria-pressed","false")});
// Explicit mode select (not a toggle), so a doubled tap event can't switch the eraser straight back off.
$("#eraser").onclick=()=>{erasing=true;$("#eraser").setAttribute("aria-pressed","true");document.body.classList.add("erasing");
  $("#tools").querySelectorAll("[data-c]").forEach(x=>x.setAttribute("aria-pressed",!erasing&&x.dataset.c===penColor))};
$("#undo").onclick=()=>{
  const h=hist.pop(); if(!h)return;
  const arr=(ink[h.leg][h.k] ||= []);
  if(h.add){const i=arr.indexOf(h.add);if(i>=0)arr.splice(i,1)} else arr.push(...h.removed);
  const p=pads.find(x=>x.leg===h.leg&&x.k===h.k); if(p)p.redraw();
  queue("ink",h.leg);
};
$("#finger").onclick=()=>{fingerInk=!fingerInk;$("#finger").setAttribute("aria-pressed",fingerInk)};
let rt;window.addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(()=>pads.forEach(p=>p.resize()),150)});
window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",()=>{colCache={};pads.forEach(p=>p.redraw())});
document.querySelectorAll("#phasebar [data-phase]").forEach(b=>b.onclick=()=>{phase=b.dataset.phase;lsSet("fn2_phase",phase);applyPhase();window.scrollTo({top:0})});
if(lsGet("fn_dim"))document.documentElement.classList.add("dim");
if(lsGet("fn_big"))document.documentElement.classList.add("big");
setInterval(()=>{if(document.body.classList.contains("legview")){paintKey();if(phase==="flight")paintNext(LEGS[current])}},15000);
{const ck=()=>{const c=$("#clock");if(c)c.textContent=nowZ()+"Z"};ck();setInterval(ck,10000)}
// Swipe left/right on the page to change leg (not on pads, fields, the route or anything that scrolls sideways)
{let sx=null,sy=0;const main=$("#main");
 main.addEventListener("touchstart",e=>{const g=e.target.closest(".pad,input,textarea,select,.route,.procs,.keybar,.wrapx,.step,.sheet");if(g||e.touches.length>1){sx=null;return}sx=e.touches[0].clientX;sy=e.touches[0].clientY},{passive:true});
 main.addEventListener("touchend",e=>{if(sx==null)return;const t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;sx=null;
   if(Math.abs(dx)>90&&Math.abs(dy)<45&&current<LEGS.length){const to=current+(dx<0?1:-1);if(to>=0&&to<LEGS.length)goTo(to)}},{passive:true})}
// first leg not yet blocked in
const firstOpen=LEGS.findIndex(l=>!(lsGet("fn_"+key("leg",l.id))||{t:{}}).t?.in);
current=firstOpen<0?0:firstOpen;
loadAll();
