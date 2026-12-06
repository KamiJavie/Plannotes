// Offline cache for Flight Plannotes. Everything is served from the cache, so the app opens with no signal
// and a captive portal can never replace it. A new build arrives only as a whole: when sw.js changes, the
// new version is downloaded in full in the background and used from the next launch.
const V="pn45-45";
const FILES=["./","index.html","app.js","app.css","boot.js","manifest.webmanifest","jspdf.umd.min.js","fonts.css",
 "barlow-latin-400-normal.woff2","barlow-latin-500-normal.woff2","barlow-latin-600-normal.woff2","barlow-latin-700-normal.woff2",
 "barlow-condensed-latin-500-normal.woff2","barlow-condensed-latin-600-normal.woff2","barlow-condensed-latin-700-normal.woff2",
 "icon-180.png","icon-192.png","icon-512.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:"reload"})))).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("pn45-")&&k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET"||new URL(r.url).origin!==location.origin)return;
  e.respondWith(caches.open(V).then(async c=>{
    const hit=await c.match(r.mode==="navigate"?"index.html":r,{ignoreSearch:true});
    if(hit)return hit;
    try{const res=await fetch(r);if(res.ok&&res.type==="basic"&&!res.redirected&&r.mode!=="navigate")c.put(r,res.clone());return res}
    catch(_){return new Response("Offline and not cached yet",{status:503})}
  }))});
