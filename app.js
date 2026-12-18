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
const notes={
 hello:[230,480,350,930],pet:[450,640,520,790,1100],ouch:[310,97,72],drop:[590,278,155,83],
 shake:[198,530,121,610,182,740,109],fly:[240,1160],trick:[340,510,690,1030,1380],sleep:[175,129,91],poke:[680,250,810]
}
function speak(k){
 if(memory.mute||!audio)return
 const t=audio.currentTime
 if(bus)bus.gain.setTargetAtTime(0,t,.008)
 bus=audio.createGain();bus.connect(audio.destination)
 let time=t, pitch=.84+Math.random()*.32
 const line=notes[k]
 line.forEach((hz,i)=>{
   const d=(i===line.length-1?(k==='drop'?.54:.19):k==='shake'?.065:.105)
   const osc=audio.createOscillator(), gain=audio.createGain(),filter=audio.createBiquadFilter()
   osc.type=hz>900?'sine':'sawtooth'
   filter.type='lowpass';filter.frequency.value=hz*2.7;filter.Q.value=2
   osc.frequency.setValueAtTime(hz*pitch,time)
   osc.frequency.exponentialRampToValueAtTime((line[i+1]||hz*(k==='trick'?1.3:.66))*pitch,time+d)
   const mod=audio.createOscillator(),depth=audio.createGain()
   mod.frequency.value=15;depth.gain.value=hz*.074;mod.connect(depth).connect(osc.frequency)
   gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(.087,time+.009)
   gain.gain.exponentialRampToValueAtTime(.0001,time+d)
   osc.connect(filter).connect(gain).connect(bus)
   for(const o of [osc,mod]){o.start(time);o.stop(time+d+.01)}
   time+=d+(i%2?.052:.008)
 })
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
 if(panel.open){$('#meter').textContent=g.toFixed(2)+' g   /   '+Math.round(Math.hypot(...v))+'°/s';return}
 const l=e.acceleration
 detector.sample(t,g,v,l?.x==null?0:Math.hypot(l.x,l.y,l.z)/9.80665)
}
async function wake(){
 unlock()
 const first=!awake;awake=true;$('#start').hidden=true;$('footer').hidden=false
 if(first)react('hello')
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
$('#start').onclick=wake;$('#enable').onclick=()=>{panel.close();wake()}
function menu(){
 detector.reset()
 $('#stats').textContent=memory.total+' tricks · '+(memory.best/1000).toFixed(2)+' s best air'
 for(const [name,count] of Object.entries(memory.book)){
 const p=document.createElement('small');p.textContent=name+' ×'+count;p.style.display='block';$('#stats').append(p)
 }
 panel.showModal()
}
$('#menu').onclick=$('#status').onclick=menu
$('#close').onclick=()=>panel.close()
function volume(){
 $('#waves').setAttribute('d',memory.mute?'M16 9l6 6m0-6-6 6':'M15 8q4 4 0 8M18 5q7 7 0 14')
 $('#sound').setAttribute('aria-label',memory.mute?'Unmute':'Mute')
}
volume()
$('#sound').onclick=()=>{unlock();memory.mute=!memory.mute;volume();save();if(memory.mute)bus?.disconnect();else speak('poke')}
let start
face.onpointerdown=e=>{start=[e.clientX,e.clientY];face.setPointerCapture(e.pointerId)}
face.onpointerup=e=>{
 if(!awake)return wake()
 unlock();react(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>25?'pet':'poke')
}
face.onclick=e=>{if(!e.detail)awake?react('pet'):wake()}
for(const [label,k,name,air] of [['Shake','shake'],['Bump','ouch'],['Drop','drop','',320],['Airtime','trick','Ollie',410],['Kickflip','trick','Kickflip'],['Tre flip','trick','Tre Flip',360]]){
 const b=document.createElement('button');b.textContent=label
 b.onclick=()=>{panel.close();unlock();if(!awake){awake=true;$('#start').hidden=true;$('footer').hidden=false}react(k,{name,air},true)}
 $('#demos').append(b)
}
document.addEventListener('visibilitychange',()=>{detector.reset();if(!document.hidden&&awake)audio?.resume()})
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})

