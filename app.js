import {Detector} from './motion.js'
const $=s=>document.querySelector(s)
const panel=$('#panel'), face=$('#face'),glyph=$('#glyph')
let memory={total:0,best:0,book:{},combo:0,sense:1,stance:1,mute:false}
try{Object.assign(memory,JSON.parse(localStorage.pip3))}catch{}
function save(){try{localStorage.pip3=JSON.stringify(memory)}catch{}}
if(!memory.billy){memory.billy=true;memory.stance=1;memory.sense=1;memory.best=0;save()}
let audio,bus
function unlock(){
 try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume();prepare()}catch{}
}
const voices=new Map()
const reactions=['hello','poke','pet','shake','ouch','fly','drop','trick']
function clip(name){
 if(!voices.has(name)){
   voices.set(name,fetch('./voice/'+name+'.wav').then(r=>{
     if(!r.ok)throw Error('Missing audio')
     return r.arrayBuffer()
   }).then(bytes=>audio.decodeAudioData(bytes)).catch(()=>{
     voices.delete(name)
     return null
   }))
 }
 return voices.get(name)
}
let sequence=0
async function speak(k){
 if(memory.mute||!audio)return
 const id=++sequence
 const buffer=await clip(k)
 if(!buffer||id!==sequence||memory.mute||document.hidden)return
 if(bus)bus.gain.setTargetAtTime(0,audio.currentTime,.009)
 bus=audio.createGain();bus.gain.value=.78;bus.connect(audio.destination)
 const source=audio.createBufferSource()
 source.buffer=buffer
 source.connect(bus)
 source.start()
}
let rest,streak=0,lastTrick=-Infinity
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
function show(value,combo=0){
 clearTimeout(rest)
 const title=value!=='(:'&&value!=='D:'
 glyph.classList.toggle('trick',title)
 if(title){
   const rows=value.toUpperCase().split(' ')
   if(rows.length>2)rows.splice(0,rows.length-1,rows.slice(0,-1).join(' '))
   const height=combo>1?56:72
   glyph.replaceChildren(...rows.map(word=>{
     const span=document.createElement('span')
     span.textContent=word
     span.style.fontSize='min('+Math.min(135/word.length,39)+'vw,'+height/rows.length+'dvh)'
     return span
   }))
   if(combo>1){
     const count=document.createElement('b');count.textContent='×'+combo;glyph.append(count)
   }
 }else glyph.textContent=value
 if(!reduce.matches){
   face.getAnimations().forEach(a=>a.cancel())
   face.animate([{transform:'scale(.89)',opacity:.6},{transform:'scale(1.025)',offset:.65},{transform:'none'}],{duration:155,easing:'ease-out'})
 }
 if(value!=='(:')rest=setTimeout(()=>show('(:'),title?1250:920)
}
function hit(k){
 if(!audio||memory.mute||!effects[k])return
 const src=audio.createBufferSource()
 src.buffer=effects[k];src.connect(audio.destination);src.start()
}
const effects={}
function prepare(){
 if(!audio||effects.catch)return
 for(const [name,duration,level] of [['catch',.18,.54],['drop',.38,.68],['tick',.027,.16]]){
   const rate=audio.sampleRate,b=audio.createBuffer(1,Math.floor(rate*duration),rate),x=b.getChannelData(0)
   let noise=0,phase=0
   for(let i=0;i<x.length;i++){
     const t=i/rate,u=t/duration
     phase+=6.283*(name==='tick'?970:69+148*Math.exp(-52*t))/rate
     noise+=.45*(Math.random()*2-1-noise)
     x[i]=level*(Math.sin(phase)*Math.exp(-6*u)+noise*(1.9*Math.exp(-18*u)+(name==='drop'?.8*Math.exp(-6*u):0)))*Math.min(1,t*1200)
   }
   effects[name]=b
 }
}
function react(k,data={},demo=false){
 const now=performance.now()
 if(k==='trick'){
   if(!demo){
     streak=now-lastTrick<4500?streak+1:1;lastTrick=now
     memory.total++;memory.combo=Math.max(memory.combo||0,streak)
     memory.book[data.name]=(memory.book[data.name]||0)+1;save()
   }
   show(data.name,demo?data.combo:streak);hit('catch');speak('trick');return
 }
 if(k==='air'){
   if(!demo){memory.best=Math.max(memory.best,data.air);save()}
   hit('catch');speak('fly');return
 }
 if(['drop','ouch','shake'].includes(k)){
   if(!demo)lastTrick=-Infinity
   show('D:');if(k!=='shake')hit('drop')
 }
 speak(k)
}
const detector=new Detector(react)
for(const [id,key] of [['sense','sensitivity'],['stance','mirror']]){
 const el=$('#'+id);el.value=memory[id];detector[key]=+el.value
 el.onchange=()=>{memory[id]=detector[key]=+el.value;detector.reset();save()}
}
let orientationAt=-Infinity,up=0,meterAt=0,activated=false
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
window.addEventListener('deviceorientation',e=>{
 if(e.beta==null||e.gamma==null)return
 up=Math.cos(e.beta*Math.PI/180)*Math.cos(e.gamma*Math.PI/180)
 orientationAt=performance.now()
})
let lastSample=-Infinity,listening=false,check=0
function state(label,help){
 $('#status').textContent=label;$('#help').textContent=help
}
function onMotion(e){
 const a=e.accelerationIncludingGravity,r=e.rotationRate
 if(document.hidden||a?.x==null||a.y==null||a.z==null)return
 const t=performance.now(),g=Math.hypot(a.x,a.y,a.z)/9.80665
 const v=[r?.beta||0,r?.gamma||0,r?.alpha||0]
 if(t-lastSample>1500)state(r?.alpha==null?'Accel only':'● Motion', 'Keep hold of your phone. Use rehearsal for airborne moves.')
 lastSample=t
 if(pull||start)return
 if(panel.open){if(t-meterAt<200)return;meterAt=t;$('#meter').textContent=g.toFixed(2)+' g   /   '+Math.round(Math.hypot(...v))+'°/s';return}
 const l=e.acceleration
 detector.sample(t,g,v,l?.x==null?0:Math.hypot(l.x,l.y,l.z)/9.80665,t-orientationAt<70?up:(apple?-1:1)*a.z/9.80665,
   [a.x,a.y,a.z].map(x=>x/9.80665))
}
window.addEventListener('devicemotion',onMotion)
async function wake(){
 unlock()
 const first=!activated;activated=true;
 if(first){react('hello');reactions.forEach(clip)}
 try{
   if(!window.DeviceMotionEvent)throw Error()
   if(typeof DeviceMotionEvent.requestPermission==='function'){
     const permission=DeviceMotionEvent.requestPermission()
     if(typeof window.DeviceOrientationEvent?.requestPermission==='function')DeviceOrientationEvent.requestPermission().catch(()=>{})
     if(await permission!=='granted')throw Error()
   }
   listening=true
   if(performance.now()-lastSample>1500)state('Checking…','Waiting for sensors…')
 }catch{state('Touch only','Motion unavailable. Allow motion in Safari site settings and reopen Pip, or use rehearsal.')}
}
setInterval(()=>{
 if(listening&&!document.hidden&&performance.now()-lastSample>2500&&++check>=3){
 state('Touch only','No sensor data. Check motion permission and try again.');$('#meter').textContent='No readings';check=0
 }else if(performance.now()-lastSample<=2500)check=0
},1000)
$('#enable').onclick=()=>{panel.close();wake()}
function menu(){
 unlock()
 detector.reset()
 $('#stats').textContent=memory.total+' tricks · ×'+(memory.combo||0)+' best combo · '+(memory.best/1000).toFixed(2)+' s best air'
 for(const [name,count] of Object.entries(memory.book)){
 const p=document.createElement('small');p.textContent=name+' ×'+count;p.style.display='block';$('#stats').append(p)
 }
 panel.showModal()
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.open){e.preventDefault();menu()}})
$('#close').onclick=()=>panel.close()
function volume(){
 $('#waves').setAttribute('d',memory.mute?'M16 9l6 6m0-6-6 6':'M15 8q4 4 0 8M18 5q7 7 0 14')
 $('#sound').setAttribute('aria-label',memory.mute?'Unmute':'Mute')
}
volume()
$('#sound').onclick=()=>{unlock();memory.mute=!memory.mute;volume();save();if(memory.mute)bus?.disconnect();else speak('poke')}
let start,pull,frame
const wire=$('#wire'),cord=$('#cord'),tip=$('#tip')
function draw(x,y,bend,progress){
 const w=innerWidth
 wire.removeAttribute('hidden')
 cord.setAttribute('d',`M${w} 0 Q${(w+x)/2+bend} ${y/2+bend} ${x} ${y}`)
 cord.setAttribute('stroke-width',10-6*progress)
 tip.setAttribute('cx',x);tip.setAttribute('cy',y)
 tip.style.fill=progress>=1?'#60ff8a':'#001d09'
 glyph.style.translate=`${(x-w)*.09}px ${y*.07}px`
 glyph.style.scale=`${1-progress*.13} ${1+progress*.08}`
}
function stretch(e){
 const dx=Math.max(0,pull.x-e.clientX),dy=Math.max(0,e.clientY-pull.y)
 const threshold=Math.min(innerWidth*.67,innerHeight*.54,350)
 const ratio=Math.min(1,Math.hypot(dx,dy)/threshold,dx/(threshold*.36),dy/(threshold*.36))
 const step=Math.floor(ratio*12)
 if(step>pull.step&&performance.now()-pull.tick>26){
   pull.tick=performance.now()
   navigator.vibrate?.(15)
   hit('tick')
 }
 pull.step=step
 pull.end=[e.clientX,e.clientY,ratio]
 draw(e.clientX,e.clientY,Math.min(46,Math.hypot(dx,dy)*.26)*(1-ratio),ratio)
}
function release(cancelled){
 const [x,y,p]=pull.end
 pull=null
 const then=performance.now()
 if(!cancelled&&p>=1)menu()
 function bounce(now){
   const t=Math.max(0,(now-then)/440)
   if(t>=1||matchMedia('(prefers-reduced-motion: reduce)').matches){
     wire.setAttribute('hidden','');glyph.style.translate='';glyph.style.scale='';return
   }
   const f=Math.exp(-5*t)*Math.cos(10*t)
   draw(innerWidth+(x-innerWidth)*f,y*f,65*Math.sin(16*t)*Math.exp(-5*t),Math.max(0,p*f))
   frame=requestAnimationFrame(bounce)
 }
 frame=requestAnimationFrame(bounce)
}
face.onpointerdown=e=>{
 if(!e.isPrimary)return
 detector.reset()
 start=[e.clientX,e.clientY];face.setPointerCapture(e.pointerId)
 if(e.clientX>innerWidth-100&&e.clientY<135){
   cancelAnimationFrame(frame);detector.reset()
   unlock();pull={x:e.clientX,y:e.clientY,step:0,tick:-Infinity};stretch(e)
 }
}
face.onpointermove=e=>{if(e.isPrimary&&pull)stretch(e)}
face.onpointercancel=face.onlostpointercapture=e=>{
 if(!e.isPrimary)return
 start=null;if(pull)release(true)
}
face.onpointerup=e=>{
 if(!e.isPrimary||!start)return
 const distance=Math.hypot(e.clientX-start[0],e.clientY-start[1])
 start=null
 if(pull){stretch(e);release(false);return}
 if(!activated)return wake()
 unlock();react(distance>25?'pet':'poke')
}
face.onclick=e=>{if(!e.detail)activated?react('pet'):wake()}
for(const [label,k,combo] of [['Shake','shake'],['Bump','ouch'],['Drop','drop'],['Big air','air'],['Kickflip','trick'],['Heelflip','trick'],['Shuvit','trick'],['360 Shuvit','trick',3],['Tre Flip','trick',2]]){
 const b=document.createElement('button');b.textContent=label
 b.onclick=()=>{panel.close();unlock();react(k,{name:label,combo},true)}
 $('#demos').append(b)
}
document.addEventListener('visibilitychange',()=>{detector.reset();lastTrick=-Infinity;orientationAt=-Infinity;if(!document.hidden&&activated)audio?.resume()})
let lock
async function keepScreen(){
 if(document.hidden||!navigator.wakeLock||lock&&!lock.released)return
 try{lock=await navigator.wakeLock.request('screen')}catch{}
}
document.addEventListener('visibilitychange',keepScreen)
keepScreen()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
