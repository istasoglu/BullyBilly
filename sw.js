const version='pip-motion-v1'
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(['./','./index.html','./manifest.webmanifest','./app.js','./motion.js','./icon.png'])).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pip-motion-')&&k!==version).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{if(e.request.method==='GET')e.respondWith(caches.open(version).then(async c=>await c.match(e.request)||fetch(e.request)))}
