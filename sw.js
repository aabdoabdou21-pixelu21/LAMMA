const BASE = new URL("./", self.location.href);
const CACHE="lamma-v2-gh-pages";
const CORE=["","index.html","style.css","app.js","manifest.webmanifest","icon.svg"].map(p=>new URL(p,BASE).toString());
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE))));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=="GET" || url.pathname.includes("/api/")) return;
  event.respondWith(fetch(event.request).then(response=>{
    if(response.ok && url.origin===self.location.origin){const copy=response.clone();caches.open(CACHE).then(c=>c.put(event.request,copy));}
    return response;
  }).catch(()=>caches.match(event.request).then(r=>r||caches.match(new URL("index.html",BASE).toString()))));
});