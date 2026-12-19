const version='pip-motion-v40'
const files=['./','./index.html','./manifest.webmanifest','./app.js','./motion.js','./sound.js','./game.js','./icon.png','./icon-192.png','./apple-touch-icon.png','./favicon-32.png','./Anton-Regular.ttf','./voice/credits.txt',...['hello','poke','pet','shake','ouch','fly','drop','trick','tap'].map(k=>'./voice/'+k+'.wav')]
self.oninstall=e=>e.waitUntil((async()=>{
 const cache=await caches.open(version)
 await Promise.all(files.map(async path=>{
   const response=await fetch(path+'?build='+version,{cache:'reload'})
   if(!response.ok)throw Error(path)
   await cache.put(path,response)
 }))
 await self.skipWaiting()
})())
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pip-motion-')&&k!==version).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{if(e.request.method==='GET')e.respondWith(caches.open(version).then(async c=>await c.match(e.request)||fetch(e.request)))}
