import {Detector,axes} from './motion.js'
import {Game,catalog,COLORS,COMBO_MS} from './game.js'
const $=s=>document.querySelector(s)
const panel=$('#panel'), face=$('#face'),glyph=$('#glyph')
let memory={total:0,best:0,book:{},combo:0,sense:1,stance:1,mute:false}
try{Object.assign(memory,JSON.parse(localStorage.pip3))}catch{}
function save(){try{localStorage.pip3=JSON.stringify(memory)}catch{}}
if(!memory.billy){memory.billy=true;memory.stance=1;memory.sense=1;memory.best=0;save()}
const game=new Game(memory,save)
const native=window.webkit?.messageHandlers?.billy
let audio,bus,playing,watchdog,lastCatch=-Infinity
const android=window.BillyAndroid
if(android)document.getElementById('getApp')?.remove()
function buzz(ms,amp=255){
 if(android)try{android.vibrate(Math.round(ms),Math.max(1,Math.min(255,Math.round(amp))));return}catch{}
 if(native)native.postMessage('tick');else navigator.vibrate?.(Math.round(ms))
}
function stopSound(){
 ++sequence
 voiceOff()
 clearTimeout(watchdog)
 if(native)native.postMessage('stop')
 if(bus&&audio){bus.gain.cancelScheduledValues(audio.currentTime);bus.gain.setValueAtTime(0,audio.currentTime)}
 if(playing){try{playing.stop()}catch{}playing=null}
}
// Contact: the throw just ended in a hand or on the floor. Finish the "ooowph".
function cue(k){
 if(k==='contact'){if(native){native.postMessage('stop');nativeOn=false}else voicePh();lastCatch=performance.now();buzz(25,160);return}
 if(k==='stop'||k==='cancel')return stopSound()
}
// ---- Billy's live voice ----
// One continuous synth voice, steered on every motion sample: thrown up it is one
// long "woooo" that climbs with the phone's height, on the way down it sinks into
// "oooow" and ends in "ph" on contact; shaken it babbles a syllable per jolt.
// Formants (F1, F2 in Hz) for the vowels it sings.
const VOWEL={w:[290,610],u:[330,820],o:[500,920],a:[780,1250],e:[530,1850],i:[320,2300]}
const mixV=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
let vox=null,nativeOn=false
function voiceGraph(){
 if(vox||!audio)return vox
 const A=audio,osc=A.createOscillator(),sub=A.createOscillator(),subG=A.createGain()
 osc.type='sawtooth';sub.type='square';subG.gain.value=.22
 // Vibrato in cents, so it stays musical at any pitch.
 const vib=A.createOscillator(),vibG=A.createGain();vib.frequency.value=5.6;vibG.gain.value=0
 vib.connect(vibG);vibG.connect(osc.detune);vibG.connect(sub.detune)
 // Billy's robot buzz: an 84 Hz flutter on the loudness, like his recorded voice.
 const src=A.createGain(),am=A.createGain(),buzzOsc=A.createOscillator(),buzzG=A.createGain()
 buzzOsc.type='square';buzzOsc.frequency.value=84;buzzG.gain.value=.16;am.gain.value=.84
 buzzOsc.connect(buzzG).connect(am.gain)
 osc.connect(src);sub.connect(subG).connect(src);src.connect(am)
 const f1=A.createBiquadFilter(),f2=A.createBiquadFilter(),g1=A.createGain(),g2=A.createGain(),lp=A.createBiquadFilter(),dry=A.createGain()
 f1.type=f2.type='bandpass';f1.Q.value=5;f2.Q.value=8;g1.gain.value=2.4;g2.gain.value=1.5
 lp.type='lowpass';lp.frequency.value=2600;dry.gain.value=.12
 // Consonants: a quick dip in this gain makes the b and l of "blabala".
 const artic=A.createGain(),env=A.createGain();env.gain.value=0
 am.connect(f1).connect(g1).connect(artic);am.connect(f2).connect(g2).connect(artic);am.connect(lp).connect(dry).connect(artic)
 artic.connect(env)
 // Breath noise for the "wh" and the closing "ph".
 const nb=A.createBuffer(1,A.sampleRate,A.sampleRate),nd=nb.getChannelData(0)
 for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1
 const ns=A.createBufferSource(),nf=A.createBiquadFilter(),ng=A.createGain()
 ns.buffer=nb;ns.loop=true;nf.type='bandpass';nf.frequency.value=1100;nf.Q.value=1.2;ng.gain.value=0
 ns.connect(nf).connect(ng)
 const comp=A.createDynamicsCompressor(),out=A.createGain();out.gain.value=.9
 env.connect(comp);ng.connect(comp);comp.connect(out).connect(A.destination)
 for(const o of [osc,sub,vib,buzzOsc,ns])o.start()
 vox={osc,sub,vibG,f1,f2,env,artic,ng,nf,level:0,hold:0,vowel:'a',timer:0}
 return vox
}
function voiceSet(f,[a,b],level,{vib=0,breath=0,tc=.03}={}){
 const v=voiceGraph();if(!v)return
 const t=audio.currentTime
 if(t<v.hold)return
 if(memory.mute||document.hidden||!activated)level=0,breath=0
 if(level===0&&v.level===0)return
 v.osc.frequency.setTargetAtTime(f,t,tc);v.sub.frequency.setTargetAtTime(f/2,t,tc)
 v.f1.frequency.setTargetAtTime(a,t,.035);v.f2.frequency.setTargetAtTime(b,t,.035)
 v.env.gain.setTargetAtTime(level,t,level>v.level?.02:.07)
 v.vibG.gain.setTargetAtTime(vib,t,.08);v.ng.gain.setTargetAtTime(breath,t,.03)
 v.level=level
 // If the sensors go quiet (menu open, app hidden), fade instead of hanging on.
 clearTimeout(v.timer);if(level)v.timer=setTimeout(voiceOff,260)
}
function voiceOff(){if(vox)voiceSet(vox.osc.frequency.value,VOWEL.u,0)}
// Speed sets the pitch: the faster the phone moves, the higher Billy screams,
// about an octave for every 2.5 m/s. So a throw starts high, dips as it slows at
// the top, and climbs again as it falls faster.
function voiceAir(h,vz,el){
 const f=clamp(220*2**(Math.abs(vz)/2.5),85,1100)
 let vowel,level=.5+.3*clamp(Math.abs(vz)/4,0,1),vib=20,breath=0
 if(vz>0){
   // "w-oooo" opening up as it nears the top
   vowel=mixV(mixV(VOWEL.w,VOWEL.u,clamp(el/.12,0,1)),VOWEL.o,clamp(1-vz/2,0,1)*.7)
   vib=20+40*clamp(1-vz/3,0,1);breath=el<.08?.12:0
 }else{
   // "ooooow" sinking, closing toward "w" as it falls below the hand
   const down=clamp(-vz/5,0,1)
   vowel=mixV(VOWEL.o,h<0?VOWEL.w:VOWEL.u,down)
   vib=45-25*down
 }
 voiceSet(f,vowel,level,{vib,breath})
}
function voiceSpin(speed){
 const k=clamp(speed/900,0,1)
 voiceSet(230+380*k,mixV(VOWEL.u,VOWEL.o,k),.42,{vib:30})
}
function voiceBabble(energy,syllable){
 const v=voiceGraph();if(!v)return
 const e=clamp(energy/1.6,0,1),f=(170+280*e)*(1+(Math.random()-.5)*.1)
 if(syllable&&audio.currentTime>=v.hold&&!memory.mute){
   const t=audio.currentTime,next=['a','u','a','o','u','i','e','a','u'].filter(x=>x!==v.vowel)
   v.vowel=next[Math.floor(Math.random()*next.length)]
   // b: a short closure; l: the tongue flick, a dip in the second formant
   v.artic.gain.cancelScheduledValues(t);v.artic.gain.setValueAtTime(.05,t);v.artic.gain.setTargetAtTime(1,t+.015,.018)
   if(Math.random()<.45){v.f2.frequency.cancelScheduledValues(t);v.f2.frequency.setValueAtTime(1000,t)}
   v.osc.frequency.cancelScheduledValues(t);v.osc.frequency.setValueAtTime(f*.82,t)
 }
 voiceSet(f,VOWEL[v.vowel],.3+.5*e,{vib:15,tc:.025})
}
// The "ph" at the end of "oooowph": pitch drops, lips close, a puff of air.
function voicePh(){
 const v=voiceGraph();if(!v||memory.mute)return
 const t=audio.currentTime,f=v.osc.frequency.value
 for(const p of [v.osc.frequency,v.sub.frequency,v.f2.frequency,v.env.gain,v.ng.gain,v.nf.frequency])p.cancelScheduledValues(t)
 v.osc.frequency.setValueAtTime(f,t);v.osc.frequency.exponentialRampToValueAtTime(Math.max(60,f*.55),t+.1)
 v.sub.frequency.setValueAtTime(f/2,t);v.sub.frequency.exponentialRampToValueAtTime(Math.max(30,f*.27),t+.1)
 v.f2.frequency.setValueAtTime(v.f2.frequency.value,t);v.f2.frequency.linearRampToValueAtTime(600,t+.05)
 v.env.gain.setValueAtTime(v.env.gain.value,t);v.env.gain.linearRampToValueAtTime(0,t+.06)
 v.nf.frequency.setValueAtTime(800,t)
 v.ng.gain.setValueAtTime(0,t+.04);v.ng.gain.linearRampToValueAtTime(.45,t+.05);v.ng.gain.setTargetAtTime(0,t+.06,.035)
 v.level=0;v.hold=t+.22;clearTimeout(v.timer)
}
// Every motion sample: the detector says what Billy is doing, the voice follows.
function drive(s){
 if(native){
   // The iOS shell plays its own sound; it can only start and stop a loop.
   const on=s.mode==='air'||s.mode==='spin'
   if(on!==nativeOn){nativeOn=on;native.postMessage(on?'loop':'stop')}
   return
 }
 if(!audio)return
 if(s.mode==='air'){if(glyph.textContent!=='0:'&&!glyph.classList.contains('trick'))show('0:');voiceAir(s.h,s.vz,s.el)}
 else if(s.mode==='spin')voiceSpin(s.speed)
 else if(s.mode==='babble')voiceBabble(s.energy,s.syllable)
 else if(vox?.level)voiceOff()
}
// Demo buttons: play a made-up throw or shake through the same voice.
function simulate(len,fn,end){
 const t0=performance.now(),id=setInterval(()=>{const t=(performance.now()-t0)/1000;if(t>=len){clearInterval(id);end?.();return}fn(t)},16)
}
function unlock(){
 if(native)return
 try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
 try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume()}catch{}
}
const voices=new Map()
const reactions=['hello','poke','pet','shake','ouch','fly','drop','trick','tap']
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
async function speak(k,loop=false,{gain,rate=1}={}){
 if(memory.mute||document.hidden)return
 if(native){native.postMessage(loop?'loop':k);return}
 if(memory.mute||!audio)return
 const id=loop?++sequence:sequence
 const buffer=await clip(k)
 if(!buffer||(loop&&id!==sequence)||memory.mute||document.hidden)return
 const out=audio.createGain();out.gain.value=gain??(k==="tap"?.52:1);out.connect(audio.destination)
 const source=audio.createBufferSource()
 if(loop){if(playing)try{playing.stop()}catch{};playing=source;bus=out}
 source.loop=loop
 source.buffer=buffer;source.playbackRate.value=rate*(loop?1:.95+Math.random()*.1)
 source.connect(out)
 source.start()
}
// Synth helpers: a short board-landing clack and a rattly shake.
function noise(at,length,{freq=1800,q=.9,gain=.5,type='bandpass'}={}){
 const buffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*length),audio.sampleRate),d=buffer.getChannelData(0)
 for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3)
 const src=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain()
 src.buffer=buffer;f.type=type;f.frequency.value=freq;f.Q.value=q;g.gain.value=gain
 src.connect(f).connect(g).connect(audio.destination);src.start(at)
}
function land(){
 if(!audio||memory.mute||document.hidden)return
 const now=audio.currentTime,v=.9+Math.random()*.2
 noise(now,.05,{freq:2400*v,q:1.4,gain:.9})
 const o=audio.createOscillator(),g=audio.createGain()
 o.frequency.setValueAtTime(150*v,now);o.frequency.exponentialRampToValueAtTime(55,now+.09)
 g.gain.setValueAtTime(.7,now);g.gain.exponentialRampToValueAtTime(.001,now+.11)
 o.connect(g).connect(audio.destination);o.start(now);o.stop(now+.12)
}
function ouww(){
 if(!audio||memory.mute||document.hidden)return
 const t=audio.currentTime,v=.92+Math.random()*.16,o=audio.createOscillator(),f=audio.createBiquadFilter(),g=audio.createGain()
 o.type='sawtooth';o.frequency.setValueAtTime(260*v,t);o.frequency.linearRampToValueAtTime(330*v,t+.35);o.frequency.exponentialRampToValueAtTime(150*v,t+1.1)
 f.type='bandpass';f.Q.value=5;f.frequency.setValueAtTime(380,t);f.frequency.linearRampToValueAtTime(420,t+.5);f.frequency.linearRampToValueAtTime(950,t+.85);f.frequency.linearRampToValueAtTime(600,t+1.1)
 g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.9,t+.08);g.gain.setValueAtTime(.9,t+.8);g.gain.exponentialRampToValueAtTime(.001,t+1.15)
 o.connect(f).connect(g).connect(audio.destination);o.start(t);o.stop(t+1.2)
}
function sting(combo=1){
 if(!audio||memory.mute||document.hidden)return
 const t=audio.currentTime,base=[523,659,784,1047],n=Math.min(6,3+combo)
 for(let i=0;i<n;i++){const o=audio.createOscillator(),g=audio.createGain(),at=t+i*.07
  o.type='square';o.frequency.value=base[i%4]*(i>=4?2:1)
  g.gain.setValueAtTime(.001,at);g.gain.exponentialRampToValueAtTime(.18,at+.01);g.gain.exponentialRampToValueAtTime(.001,at+.16)
  o.connect(g).connect(audio.destination);o.start(at);o.stop(at+.18)}
}
let rest,streak=0,lastTrick=-Infinity
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
function show(value,combo=0){
 clearTimeout(rest)
 const title=!['(:','D:','):','0:','(;','B)'].includes(value)
 glyph.classList.toggle('trick',title)
 if(title){
   const rows=value.toUpperCase().split(' ')
   if(rows.length>2)rows.splice(0,rows.length-1,rows.slice(0,-1).join(' '))
   const height=combo>1?70:86
   glyph.replaceChildren(...rows.map(word=>{
     const span=document.createElement('span')
     span.textContent=word
     span.style.fontSize='min('+Math.min(158/word.length,44)+'vw,'+height/rows.length+'dvh)'
     return span
   }))
   if(combo>1){
     const count=document.createElement('b');count.textContent='×'+combo;glyph.append(count)
   }
 }else if(value==='B)'){const b=document.createElement('span');b.textContent='B)';b.style.cssText='display:inline-block;transform:rotate(180deg)';glyph.replaceChildren(b)}else glyph.textContent=value
 if(!reduce.matches){
   face.getAnimations().forEach(a=>a.cancel())
   face.animate([{transform:'scale(.96)',opacity:.15,filter:'blur(3px)'},{transform:'none',opacity:1,filter:'none'}],{duration:650,easing:'cubic-bezier(.3,.7,.3,1)'})
 }
  if(value==='0:')rest=setTimeout(()=>show('(:'),2000)
 else if(value==='(;')rest=setTimeout(()=>show('(:'),1400)
 else if(value!=='(:')rest=setTimeout(()=>show('(:'),title?1750:3400)
 idle()
}
// Rare wink: after a good stretch of nothing, sometimes "(;" then back to "(:".
let winkTimer
function idle(){
 clearTimeout(winkTimer)
 winkTimer=setTimeout(()=>{
   if(glyph.textContent==='(:'&&!start&&!detector.flight&&!document.hidden&&Math.random()<.6)show('(;');else idle()
 },25000+Math.random()*50000)
}
function rubber(k){
 if(!audio||memory.mute)return
 const t=audio.currentTime,o=audio.createOscillator(),lfo=audio.createOscillator(),lg=audio.createGain(),f=audio.createBiquadFilter(),g=audio.createGain()
 o.type='sawtooth';o.frequency.setValueAtTime(90+k*170,t);o.frequency.linearRampToValueAtTime(110+k*220,t+.14)
 lfo.frequency.value=38+k*30;lg.gain.value=25;lfo.connect(lg).connect(o.frequency)
 f.type='lowpass';f.frequency.value=700+k*900;f.Q.value=6
 g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.22,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.16)
 o.connect(f).connect(g).connect(audio.destination);o.start(t);lfo.start(t);o.stop(t+.17);lfo.stop(t+.17)
}
function wireTick(){
 if(!audio||memory.mute)return
 const now=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain()
 osc.frequency.value=880
 gain.gain.setValueAtTime(0,now)
 gain.gain.linearRampToValueAtTime(.034,now+.003)
 gain.gain.exponentialRampToValueAtTime(.0001,now+.026)
 osc.connect(gain).connect(audio.destination)
 osc.start(now);osc.stop(now+.028)
}
function react(k,data={},demo=false){
 if(k==='trick'){
   const r=demo?{gain:catalog.find(t=>t.name===data.name)?.points??100,mult:data.combo||1,combo:data.combo||1,score:0,isNew:false,done:[],records:[]}:game.land(data.name,data.angles)
   streak=r.combo
   land();speak('trick');sting(r.combo);buzz(40,220)
   show(data.name,r.combo);burst(r.isNew?90:40+r.combo*8)
   pop('+'+r.gain+(r.mult>1?'  ×'+r.mult:''))
   const notes=[]
   if(r.isNew)notes.push('NEW TRICK')
   for(const q of r.done)notes.push('✓ '+q.text)
   if(r.bonus)notes.push('ALL QUESTS · +600')
   if(r.levelUp)notes.push('LEVEL '+r.levelUp+(r.color?' · '+r.color[0].toUpperCase()+' UNLOCKED':''))
   notes.push(...r.records)
   toast(notes,r.levelUp||r.bonus)
   hud()
   clearTimeout(rest);rest=setTimeout(()=>{show('B)');clearTimeout(rest);rest=setTimeout(()=>show('(:'),1300)},1600);return
 }
 if(k==='air'){
   if(!demo){memory.best=Math.max(memory.best,data.air);const r=game.air(data.air);pop('AIR +'+r.gain);toast(r.done.map(q=>'✓ '+q.text));hud()}
   if(demo){const v0=3.4;simulate(2*v0/9.81,t=>drive({mode:'air',h:v0*t-4.905*t*t,vz:v0-9.81*t,el:t}),()=>{cue('contact');land()})}return
 }
 if(['drop','ouch','shake'].includes(k)){
   // Bailing never costs progress: the running combo is banked as it stands.
   const banked=demo?null:game.fail()
   if(banked)toast(['BANKED '+banked.score+' · ×'+banked.n])
   streak=0;hud()
   clearTimeout(rest);rest=setTimeout(()=>show(k==='shake'?'0:':'D:'),k==='shake'?0:500)
   if(k==='shake'&&demo){let n=0;simulate(1.3,t=>drive({mode:'babble',energy:1.2+.3*Math.sin(t*9),syllable:Math.floor(t*9)>n&&(n=Math.floor(t*9),true)}),voiceOff)}
 }
 if(k!=='trick')buzz(k==='drop'?90:50,k==='drop'?255:170)
 // The shake voice is live (see drive): no canned clip on top of it.
 if(k==='shake')return
 speak(k)
}
// ---- juice: particles, score pops, toasts, HUD ----
const fx=$('#fx'),fc=fx.getContext('2d');let parts=[],fxOn=false
function tint(){const c=COLORS[memory.color||0]?.[1]||'#60ff8a';return c==='rainbow'?`hsl(${performance.now()/8%360} 100% 65%)`:c}
function burst(n){
 if(reduce.matches)return
 const w=innerWidth,h=innerHeight
 for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=4+Math.random()*11;parts.push({x:w/2,y:h/2,vx:Math.cos(a)*v,vy:Math.sin(a)*v-4,life:1,s:3+Math.random()*4,c:tint()})}
 if(!fxOn){fxOn=true;requestAnimationFrame(tick)}
}
function tick(){
 const d=devicePixelRatio||1;if(fx.width!==innerWidth*d){fx.width=innerWidth*d;fx.height=innerHeight*d}
 fc.setTransform(d,0,0,d,0,0);fc.clearRect(0,0,innerWidth,innerHeight)
 parts=parts.filter(p=>(p.life-=.018)>0)
 for(const p of parts){p.x+=p.vx;p.y+=p.vy;p.vy+=.35;p.vx*=.985;fc.globalAlpha=p.life;fc.fillStyle=p.c;fc.fillRect(p.x,p.y,p.s,p.s)}
 const left=game.comboLeft()
 $('#bar').style.transform=`scaleX(${left})`;$('#combo').style.opacity=left>0&&game.combo?.n>1?1:0
 if(game.combo?.n>1)$('#combo b').textContent='×'+game.combo.n+'  '+game.combo.score
 if(parts.length||left>0)requestAnimationFrame(tick);else{fxOn=false;fc.clearRect(0,0,innerWidth,innerHeight)}
}
function pop(text){
 const el=document.createElement('div');el.className='pop';el.textContent=text;document.body.append(el)
 el.animate([{transform:'translate(-50%,0) scale(.6)',opacity:0},{transform:'translate(-50%,-30px) scale(1.1)',opacity:1,offset:.2},{transform:'translate(-50%,-120px)',opacity:0}],{duration:1500,easing:'ease-out'}).onfinish=()=>el.remove()
 if(!fxOn){fxOn=true;requestAnimationFrame(tick)}
}
let toastQ=[],toasting=false
function toast(lines,big=false){
 toastQ.push(...lines.map(t=>[t,big]));if(!toasting)nextToast()
}
function nextToast(){
 const n=toastQ.shift();if(!n){toasting=false;return}toasting=true
 const el=$('#toast');el.textContent=n[0];el.classList.toggle('big',n[1])
 if(n[1]){sting(8);buzz(120,255)}
 el.animate([{opacity:0,transform:'translate(-50%,-14px)'},{opacity:1,transform:'translate(-50%,0)',offset:.12},{opacity:1,offset:.85},{opacity:0}],{duration:n[1]?2400:1700}).onfinish=nextToast
}
function hud(){
 const l=game.lvl
 $('#lv').textContent='LV '+l.level;$('#xp').style.transform=`scaleX(${l.into/l.next})`
 const c=COLORS[memory.color||0]?.[1];document.documentElement.style.setProperty('--g',c==='rainbow'?'#60ff8a':c)
 document.documentElement.classList.toggle('rainbow',c==='rainbow')
}
const detector=new Detector(react,cue)
detector.live=drive
for(const [id,key] of [['sense','sensitivity'],['stance','mirror']]){
 const el=$('#'+id);el.value=memory[id];detector[key]=(key==='mirror'?-1:1)*el.value
 el.onchange=()=>{memory[id]=+el.value;detector[key]=(key==='mirror'?-1:1)*el.value;detector.reset();save()}
}
// Browsers disagree on which rotationRate field is which axis. Learn it from
// slow tilts: d(beta)/dt tracks the x rate, d(gamma)/dt the y rate.
let map=memory.map||[0,1,2],signs=memory.signs||[1,1,1],corr=[[0,0,0],[0,0,0]],lastO=null,rawV=[0,0,0]
function remap(v){rawV=v;return map.map((k,i)=>v[k]*signs[i])}
function learn(){}
addEventListener('deviceorientation',e=>{
 if(e.beta==null)return
 const t=performance.now()
 if(lastO&&t-lastO.t<80&&Math.abs(e.gamma)<60&&Math.abs(e.beta)<60){
   const db=(e.beta-lastO.b)*1000/(t-lastO.t),dg=(e.gamma-lastO.g)*1000/(t-lastO.t)
   if(Math.hypot(db,dg)>15&&Math.hypot(...rawV)<400){
     for(let i=0;i<3;i++){corr[0][i]+=db*rawV[i];corr[1][i]+=dg*rawV[i]}
     const m=Math.max(...corr[0].map(Math.abs)),n=Math.max(...corr[1].map(Math.abs))
     if(m>3e5&&n>3e5){
       const x=corr[0].map(Math.abs).indexOf(m),rest=[0,1,2].filter(i=>i!==x)
       const y=Math.abs(corr[1][rest[0]])>=Math.abs(corr[1][rest[1]])?rest[0]:rest[1],z=3-x-y
       map=[x,y,z];signs=[Math.sign(corr[0][x])||1,Math.sign(corr[1][y])||1,1]
       if(String(map)!==String(memory.map)){memory.map=map;memory.signs=signs;save()}
       corr=corr.map(a=>a.map(n=>n*.5))
     }
   }
 }
 lastO={t,b:e.beta,g:e.gamma}
})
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
 const v=remap(axes(r));learn(v,t)
 if(t-lastSample>1500)state(r?.alpha==null?'Accel only':'● Motion', 'Keep hold of your phone. Use rehearsal for airborne moves.')
 lastSample=t
 if(pull)return
 trackG(g,t)
 if(panel.open){if(t-meterAt<200)return;meterAt=t;$('#meter').textContent=g.toFixed(2)+' g   /   '+Math.round(Math.hypot(...v))+'°/s';return}
 const l=e.acceleration
 detector.sample(t,g,v,l?.x==null?0:Math.hypot(l.x,l.y,l.z)/9.80665,t-orientationAt<70?up:(apple?-1:1)*a.z/9.80665,
   [a.x,a.y,a.z].map(x=>x/9.80665))
}
if(native){
 activated=true;listening=true
 window.billyMotion=(t,x,y,z,gx,gy,gz,rx,ry,rz)=>{
   if(document.hidden||pull||panel.open)return
   const g=Math.hypot(x,y,z)
   lastSample=performance.now()
   trackG(g,lastSample)
   detector.sample(t,g,[rx,ry,rz],Math.hypot(x-gx,y-gy,z-gz),-gz,[x,y,z])
 }
 window.billyForce=()=>{if(start&&!pull)hardPress()}
 state('Motion','Core Motion · Right-handed by default')
}else window.addEventListener('devicemotion',onMotion)
async function wake(){
 unlock()
 const first=!activated;activated=true;
 if(native){native.postMessage('resume');return}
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
 }catch{state('Touch only','Motion unavailable. Allow motion in Safari site settings and reopen Billy, or use rehearsal.')}
}
setInterval(()=>{
 if(listening&&!document.hidden&&performance.now()-lastSample>2500&&++check>=3){
 state('Touch only','No sensor data. Check motion permission and try again.');$('#meter').textContent='No readings';check=0
 }else if(performance.now()-lastSample<=2500)check=0
},1000)
$('#enable').onclick=()=>{panel.close();wake()}
function menu(){
 unlock()
 detector.reset();game.daily()
 const l=game.lvl,got=catalog.filter(t=>memory.book[t.name]).length,el=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e}
 $('#stats').replaceChildren(
   el('div','LV '+l.level+' · '+l.into+' / '+l.next+' XP','big'),
   el('small',(memory.days.count>1?'🔥 '+memory.days.count+' day streak · ':'')+memory.total+' tricks · best combo ×'+(memory.bestCombo||memory.combo||0)+' · best score '+(memory.bestScore||0)+' · best air '+(memory.best/1000).toFixed(2)+' s'))
 $('#quests').replaceChildren(...memory.quests.list.map(q=>{const d=el('div',(q.done?'✓ ':'○ ')+q.text,'quest'+(q.done?' done':''));d.append(el('span',q.have+'/'+q.goal));return d}))
 $('#indexCount').textContent=got+' / '+catalog.length
 $('#index').replaceChildren(...catalog.map(t=>{const n=memory.book[t.name];const d=el('div',n?t.name:'? ? ?','trickrow'+(n?'':' locked'));d.append(el('span',n?'×'+n:t.points+' pts'));return d}))
 $('#colors').replaceChildren(...COLORS.map((c,i)=>{const b=el('button','',i===(memory.color||0)?'on':'');b.title=c[0];b.style.background=c[1]==='rainbow'?'conic-gradient(red,orange,yellow,lime,cyan,blue,magenta,red)':c[1]
   if(c[2]>l.level){b.disabled=true;b.textContent=c[2]}else b.onclick=()=>{memory.color=i;save();hud();menu()}
   b.setAttribute('aria-label',c[0]);return b}))
 if(!panel.open)panel.showModal()
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.open){e.preventDefault();menu()}})
$('#close').onclick=()=>panel.close()
hud()
function volume(){
 $('#waves').setAttribute('d',memory.mute?'M16 9l6 6m0-6-6 6':'M15 8q4 4 0 8M18 5q7 7 0 14')
 $('#sound').setAttribute('aria-label',memory.mute?'Unmute':'Mute')
}
volume()
$('#sound').onclick=()=>{unlock();memory.mute=!memory.mute;volume();save();if(memory.mute)stopSound();else speak('poke')}
$('#testSound').onclick=()=>{unlock();memory.mute=false;save();volume();speak('hello')}
let start,pull,frame,touchAt=0,pressed=false,jolt=0,touchTimer,rubbed=0,lastPoint,baseG=1
const WINDOW=95
// How hard a touch is: real force/pressure where the screen reports it (3D Touch,
// some Androids), else contact size, else the jolt the accelerometer feels when
// a finger hits the glass compared with the reading just before the touch.
let touchInfo={pressure:0,size:0}
function readTouch(e){
 const p=e.pressure
 if(e.pointerType!=='mouse'&&p>0&&p!==.5&&p!==1)touchInfo.pressure=Math.max(touchInfo.pressure,p)
 const size=Math.max(e.width||0,e.height||0)
 if(size>1)touchInfo.size=Math.max(touchInfo.size,size)
}
face.addEventListener('touchstart',e=>{
 for(const t of e.touches){
   if(t.force>0&&t.force<1)touchInfo.pressure=Math.max(touchInfo.pressure,t.force)
   const r=Math.max(t.radiusX||0,t.radiusY||0)*2
   if(r>1)touchInfo.size=Math.max(touchInfo.size,r)
 }
},{passive:true})
face.addEventListener('touchforcechange',e=>{
 for(const t of e.touches)if(t.force>0)touchInfo.pressure=Math.max(touchInfo.pressure,t.force)
},{passive:true})
function trackG(g,t){
 if(start&&t-touchAt<WINDOW+40)jolt=Math.max(jolt,Math.abs(g-baseG))
 else baseG+=(g-baseG)*.2
}
function strength(){
 const fromPressure=touchInfo.pressure?(touchInfo.pressure-.15)/.6:0
 const fromSize=touchInfo.size?(touchInfo.size-18)/40:0
 const fromJolt=(jolt-.04)/.55
 return Math.max(0,Math.min(1,Math.max(fromPressure,fromSize,fromJolt)))
}
function hardPress(){
 if(pressed||pull||!start)return
 const p=touchInfo.pressure?(touchInfo.pressure-.15)/.6:0
 if(Math.max(p,(jolt-.04)/.55)<.95)return
 pressed=true;react('ouch')
}
function touchLanded(){
 if(!start||pull||pressed)return
 const s=strength()
 if(s>=.95&&(pressed=false,hardPress(),pressed))return
 speak('tap',false,{gain:.15+.75*s,rate:1.3-.45*s})
 buzz(8+22*s,40+180*s)
}
function rub(){
 if(!audio||memory.mute)return
 const now=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain()
 osc.type='triangle';osc.frequency.value=320+Math.random()*160
 gain.gain.setValueAtTime(0,now)
 gain.gain.linearRampToValueAtTime(.05,now+.004)
 gain.gain.exponentialRampToValueAtTime(.0001,now+.05)
 osc.connect(gain).connect(audio.destination)
 osc.start(now);osc.stop(now+.055)
}

// Corner wire: "bully billy" is a jagged piece ripped out of the monitor in the
// top-right corner. Pulling it leaves a jagged hole behind; a rainbow cable runs
// from outside the screen, through the hole, to the piece. The reach first stops
// a little short, then gives to its full length. Holding the wire for one second
// (counted from the moment you grab it) fades the text red to grey; at full
// stretch after that, settings open.
const wire=$('#wire'),ribbon=[...document.querySelectorAll('#ribbon path')],hole=$('#hole'),tag=$('#tag'),tagText=$('#tag text'),tagEdge=$('#tagEdge')
const HOLD=1000,W=124,H=38
// Scale the piece to the screen so it always sits fully inside the corner.
const size=()=>Math.max(.55,Math.min(1,Math.min(innerWidth,innerHeight)/430))
// The piece sits flush in the screen's top-right corner, touching both edges.
const dock=()=>{const k=size();return[document.documentElement.clientWidth-W*k/2,H*k/2]}
// A plain rectangle: the hole it leaves is the same rectangle.
const shard=`M${-W/2} ${-H/2}H${W/2}V${H/2}H${-W/2}Z`
hole.setAttribute('d',shard);tagEdge.setAttribute('d',shard)
const base=()=>Math.min(innerWidth,innerHeight)*.42
function draw(x,y,ratio,sag=0,fade=0){
 const [rx,ry]=dock(),out=ratio>.01||Math.abs(sag)>.5
 hole.setAttribute('transform',`translate(${rx} ${ry}) scale(${size()})`)
 hole.toggleAttribute('hidden',!out)
 // The cable enters from beyond the top-right edge, passes the hole, then hangs to the piece.
 const sx=document.documentElement.clientWidth,sy=0,dx=x-rx,dy=y-ry,d=Math.hypot(dx,dy)||1,nx=-dy/d,ny=dx/d
 ribbon.forEach((path,i)=>{
   path.toggleAttribute('hidden',!out)
   const o=(i-1.5)*5.5,mx=(rx+x)/2+nx*sag,my=(ry+y)/2+ny*sag+(1-ratio)*18
   path.setAttribute('d',`M${sx-W*size()*.25+o} ${sy} L${rx+o*.7} ${ry+o*.7} Q${mx+nx*o} ${my+ny*o} ${x+nx*o} ${y+ny*o}`)
 })
 const angle=Math.atan2(dy,dx)*180/Math.PI,tilt=(angle>90?angle-180:angle<-90?angle+180:angle)*Math.min(1,ratio*4)
 tag.setAttribute('transform',`translate(${x} ${y}) rotate(${tilt}) scale(${size()})`)
 const c=[[238,28,36],[127,127,127]],m=i=>Math.round(c[0][i]+(c[1][i]-c[0][i])*fade)
 tagText.style.fill=`rgb(${m(0)},${m(1)},${m(2)})`
 tagEdge.style.opacity=out?1:0
}
draw(...dock(),0)
addEventListener('resize',()=>{if(!pull)draw(...dock(),0)})
function stretch(e){
 const [rx,ry]=dock(),now=performance.now()
 let x=e.clientX-pull.grab[0],y=e.clientY-pull.grab[1]
 const full=base()
 // First stop a little short; once that is reached, give to full length.
 if(pull.gaveAt==null&&Math.hypot(x-rx,y-ry)>=full*.86)pull.gaveAt=now
 const give=pull.gaveAt==null?0:Math.min(1,(now-pull.gaveAt)/180)
 const cap=full*(.86+.14*give)
 const d=Math.hypot(x-rx,y-ry)
 if(d>cap){x=rx+(x-rx)*cap/d;y=ry+(y-ry)*cap/d}
 const ratio=Math.min(1,Math.min(d,cap)/full)
 const step=Math.floor(ratio*12)
 if(step>pull.step)rubber(ratio)
 pull.step=step;pull.ratio=ratio;pull.at=[x,y];pull.last=e
 if(ratio>.12&&!pull.sad){pull.sad=true;clearTimeout(rest);glyph.classList.remove('trick');glyph.textContent='):'}
 draw(x,y,ratio,0,pull.fade)
}
function pullTick(){
 if(!pull)return
 const r=pull.ratio||0
 pull.fade=Math.min(1,(performance.now()-pull.started)/HOLD)
 if(pull.gaveAt!=null&&pull.ratio<1&&pull.last)stretch(pull.last)
 else draw(...pull.at,r,0,pull.fade)
 if(r>.02)buzz(android?48:8+30*r,12+243*Math.pow(r,1.4))
 if(pull.fade>=1&&r>=.99&&!pull.ready){pull.ready=true;buzz(60,255)}
 else if(pull.ready&&r<.99)pull.ready=false
}
function release(){
 if(!pull)return
 clearInterval(pull.timer)
 const [x,y]=pull.at,p=pull.ratio,fade=pull.fade
 pull=null
 show('(:')
 const then=performance.now()
 function bounce(now){
   const t=Math.max(0,(now-then)/600),[rx,ry]=dock()
   if(t>=1||reduce.matches)return draw(rx,ry,0)
   const f=Math.exp(-6*t)*Math.cos(12*t)
   draw(rx+(x-rx)*f,ry+(y-ry)*f,Math.max(0,p*Math.abs(f)),40*Math.sin(18*t)*Math.exp(-5*t),fade*(1-t))
   frame=requestAnimationFrame(bounce)
 }
 frame=requestAnimationFrame(bounce)
}
face.onpointerdown=e=>{
 if(!e.isPrimary)return
 // Touching the screen while Billy is up means he was caught.
 const catching=!!(detector.flight?.sounding||detector.air||detector.settle)
 if(catching)detector.touch()
 else if(!detector.flight&&!detector.settle)detector.reset()
 touchAt=performance.now();pressed=catching;jolt=0;rubbed=0;touchInfo={pressure:0,size:0}
 start=[e.clientX,e.clientY];lastPoint=start;face.setPointerCapture(e.pointerId)
 const [rx,ry]=dock()
 if(Math.abs(e.clientX-rx)<W*size()/2+22&&e.clientY<ry+H*size()/2+22){
   cancelAnimationFrame(frame);unlock()
   pull={grab:[e.clientX-rx,e.clientY-ry],step:0,ratio:0,at:[rx,ry],started:performance.now(),fade:0,gaveAt:null}
   pull.timer=setInterval(pullTick,50)
   stretch(e)
 }else if(!pressed){
   unlock();readTouch(e)
   clearTimeout(touchTimer);touchTimer=setTimeout(touchLanded,WINDOW)
 }
}
face.onpointermove=e=>{
 if(!e.isPrimary)return
 if(pull)return stretch(e)
 if(!start)return
 readTouch(e)
 if(performance.now()-touchAt<WINDOW)return
 rubbed+=Math.hypot(e.clientX-lastPoint[0],e.clientY-lastPoint[1]);lastPoint=[e.clientX,e.clientY]
 if(rubbed>60){rubbed=0;rub();buzz(6,30)}
 if(strength()>=.9)hardPress()
}
face.onpointercancel=face.onlostpointercapture=e=>{
 if(!e.isPrimary)return
 start=null;if(pull)release()
}
face.onpointerup=e=>{
 if(!e.isPrimary||!start)return
 const distance=Math.hypot(e.clientX-start[0],e.clientY-start[1])
 if(!pull&&performance.now()-touchAt<WINDOW){clearTimeout(touchTimer);touchLanded()}
 start=null
 if(pull){const open=pull.ready;release();if(open){pressed=true;buzz(140,255);menu()}return}
 if(!activated)return wake()
 if(!pressed&&distance>25)react('pet')
 else if(!pressed&&performance.now()-touchAt>420)react('poke')
}
face.onclick=e=>{if(!e.detail)activated?react('pet'):wake()}
for(const [label,k,combo] of [['Shake','shake'],['Bump','ouch'],['Drop','drop'],['Big air','air'],['Kickflip','trick'],['Heelflip','trick'],['Shuvit','trick'],['360 Shuvit','trick',3],['Tre Flip','trick',2]]){
 const b=document.createElement('button');b.textContent=label
 b.onclick=()=>{panel.close();unlock();react(k,{name:label,combo},true)}
 $('#demos').append(b)
}
document.addEventListener('visibilitychange',()=>{stopSound();detector.reset();lastTrick=-Infinity;orientationAt=-Infinity;if(!document.hidden&&activated)audio?.resume()})
let lock
async function keepScreen(){
 if(document.hidden||!navigator.wakeLock||lock&&!lock.released)return
 try{lock=await navigator.wakeLock.request('screen')}catch{}
}
document.addEventListener('visibilitychange',keepScreen)
keepScreen()
if(!native&&!android&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
