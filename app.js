import {Detector} from './motion.js'
const $=s=>document.querySelector(s)
const panel=$('#panel'), face=$('#face'),glyph=$('#glyph')
let memory={total:0,best:0,book:{},weights:{},sense:1,stance:1,mute:false}
try{Object.assign(memory,JSON.parse(localStorage.pip3))}catch{}
function save(){try{localStorage.pip3=JSON.stringify(memory)}catch{}}
let audio,bus
function unlock(){
 try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume()}catch{}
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
const lines={
 hello:['Oh good. Hands.','I live here now.','You came back!'],
 poke:['Was that the doorbell?','Boop received.','Yep. Still squishy.','I was using that pixel.'],
 pet:['More of that, please.','Tiny motor purring.','We’re good.','I like these hands.'],
 shake:['My pixels are loose.','I can taste numbers.','Which way is floor?','Please unmix me.'],
 ouch:['Ow. My entire face.','Gentle, please.','That was my good side.'],
 drop:['Did the floor win?','I need a minute.','Please hold me closer.'],
 trick:['We did that?!','Do I get a tiny helmet?','Absolutely nailed it.','I saw the back of my head.'],
 fly:['Gravity?','Ohhhhh!'],sleep:['Five more minutes…','Saving my place…']
}
const faces={hello:':)',poke:':o',pet:'^‿^',shake:'@_@',ouch:'D:',drop:":’(",trick:':D',fly:':O',sleep:'-.-'}
let awake=false,rest,quiet,lastReply,streak=0,lastTrick=-Infinity,hurt=0
function show(f,title='',caption=''){
 glyph.textContent=f;glyph.classList.toggle('wide',f.length>2)
 $('#title').textContent=title;$('#caption').textContent=caption
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
 face.animate([{transform:'scale(.84) rotate(-6deg)'},{transform:'scale(1.05)'},{transform:'none'}],{duration:320})
}
function react(k,data={},demo=false){
 clearTimeout(rest);clearTimeout(quiet)
 const now=performance.now()
 if(k==='pet'&&lastReply&&now-lastReply.time<5500&&!demo){
   const key=lastReply.key
   memory.weights[key]=Math.min(12,(memory.weights[key]||1)+2);save()
 }
 let title='',extra=''
 if(k==='trick'){
   title=data.name
   if(!demo){
     streak=now-lastTrick<5500?streak+1:1;lastTrick=now
     memory.total++;memory.best=Math.max(memory.best,data.air||0)
     memory.book[title]=(memory.book[title]||0)+1;save()
     if(streak>1)extra='  ×'+streak
   }
 }
 if(!demo){
   if(['ouch','drop','shake'].includes(k)){lastTrick=-Infinity;hurt=now+12000}
   if(k==='pet'||k==='trick')hurt=0
 }
 const list=lines[k],weights=list.map((_,i)=>memory.weights[k+i]||1)
 let pick=Math.random()*weights.reduce((a,b)=>a+b)
 const idx=weights.findIndex(w=>(pick-=w)<=0)
 lastReply=demo?null:{key:k+idx,time:now}
 let caption=list[idx]
 if(data.air)caption+=( ' · '+(data.air/1000).toFixed(2)+' s air')
 show(faces[k],title?title+extra:caption,title?(demo?'Demo · ':'')+caption:demo?'Demo':'')
 if(k!=='sleep')speak(k)
 if(k==='sleep')return
 rest=setTimeout(()=>show(performance.now()<hurt?':(':':)'),3200)
 quiet=setTimeout(()=>{if(!document.hidden&&!panel.open)react('sleep')},60000)
}
const detector=new Detector(react)
for(const [id,key] of [['sense','sensitivity'],['stance','mirror']]){
 const el=$('#'+id);el.value=memory[id];detector[key]=+el.value
 el.onchange=()=>{memory[id]=detector[key]=+el.value;detector.reset();save()}
}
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
 if(pull)return
 if(panel.open){$('#meter').textContent=g.toFixed(2)+' g   /   '+Math.round(Math.hypot(...v))+'°/s';return}
 const l=e.acceleration
 detector.sample(t,g,v,l?.x==null?0:Math.hypot(l.x,l.y,l.z)/9.80665)
}
async function wake(){
 unlock()
 const first=!awake;awake=true;
 if(first){react('hello');reactions.forEach(clip)}
 try{
   if(!window.DeviceMotionEvent)throw Error()
   if(typeof DeviceMotionEvent.requestPermission==='function'&&await DeviceMotionEvent.requestPermission()!=='granted')throw Error()
   window.addEventListener('devicemotion',onMotion);listening=true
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
 $('#stats').textContent=memory.total+' tricks · '+(memory.best/1000).toFixed(2)+' s best air'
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
 start=[e.clientX,e.clientY];face.setPointerCapture(e.pointerId)
 if(e.clientX>innerWidth-100&&e.clientY<135){
   cancelAnimationFrame(frame);detector.reset()
   pull={x:e.clientX,y:e.clientY};stretch(e)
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
 if(!awake)return wake()
 unlock();react(distance>25?'pet':'poke')
}
face.onclick=e=>{if(!e.detail)awake?react('pet'):wake()}
for(const [label,k,name,air] of [['Shake','shake'],['Bump','ouch'],['Drop','drop','',320],['Airtime','trick','Ollie',410],['Kickflip','trick','Kickflip'],['Tre flip','trick','Tre Flip',360]]){
 const b=document.createElement('button');b.textContent=label
 b.onclick=()=>{panel.close();unlock();react(k,{name,air},true)}
 $('#demos').append(b)
}
document.addEventListener('visibilitychange',()=>{detector.reset();if(!document.hidden&&awake)audio?.resume()})
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})

