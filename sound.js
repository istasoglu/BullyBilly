// Billy's sound. One voice that never stops being steered by the motion: every
// sensor reading sets how loud it is, how high it is and how bright it is, the
// way a phone lightsaber keeps its hum running and bends it (technique from
// aike/lightsaber.js, MIT, see voice/credits.txt). On top of that, a few hits
// that fire the instant they happen: the takeoff pip, the impact, the landing.
// Billy's voice is his own recorded clips, sliced; the hits are made here.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const st=n=>2**(n/12)

export function makeSound({muted=()=>false}={}){
 let A=null,vox=null,master=null
 const clips=new Map(),decoded=new Map()
 const ok=()=>A&&!muted()&&!document.hidden

 // iPhone: play through the silent switch, like a game, instead of going quiet.
 function session(){try{if(navigator.audioSession&&navigator.audioSession.type!=='playback')navigator.audioSession.type='playback'}catch{}}
 session()
 function unlock(){
   session()
   try{A??=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});if(A.state!=='running')A.resume()}catch{}
   // A silent blip inside the tap is what really turns sound on in iPhone Safari.
   try{const b=A.createBuffer(1,1,A.sampleRate),s=A.createBufferSource();s.buffer=b;s.connect(A.destination);s.start(0)}catch{}
   if(A&&!master){
     master=A.createDynamicsCompressor();master.threshold.value=-10;master.ratio.value=4;master.attack.value=.002;master.release.value=.12
     master.connect(A.destination)
   }
   for(const n of ['fly','hello','shake','pet','poke','ouch','trick','drop','tap'])ready(n)
 }
 // Throw the whole sound system away and start a fresh one, for when a browser
 // (Safari on iPhone, mostly) leaves it stuck, silent or crackling.
 function wake(){if(!A)return unlock();if(A.state!=='running'){session();try{A.resume()}catch{}}}
 function reset(){
   try{if(vox){clearInterval(vox.timer);vox.bus.disconnect();vox.babble.disconnect();vox.rate?.stop()}}catch{}
   try{master?.disconnect()}catch{}
   if(song){clearInterval(song.timer);song=null}creakNode=null
   const old=A;A=null;vox=null;master=null;clips.clear();decoded.clear()
   try{old?.close()}catch{}
   unlock()
 }
 // Coming back to the page, wake the sound up if the browser put it to sleep.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&A&&A.state!=='running')try{A.resume()}catch{}})
 function clip(name){
   if(!clips.has(name))clips.set(name,fetch('./voice/'+name+'.wav').then(r=>{if(!r.ok)throw Error(name);return r.arrayBuffer()})
     .then(b=>A.decodeAudioData(b)).catch(()=>{clips.delete(name);return null}))
   return clips.get(name)
 }
 // Loud stretches of a clip, found once when it loads.
 function segments(buffer){
   const d=buffer.getChannelData(0),sr=buffer.sampleRate,win=Math.round(sr*.01),env=[]
   for(let i=0;i+win<=d.length;i+=win){let e=0;for(let j=i;j<i+win;j++)e+=d[j]*d[j];env.push(Math.sqrt(e/win))}
   const top=Math.max(...env),out=[];let from=-1
   env.forEach((e,i)=>{if(e>.35*top&&from<0)from=i;if((e<=.35*top||i===env.length-1)&&from>=0){if(i-from>=6)out.push([from/100,i/100]);from=-1}})
   return out
 }
 function ready(name){
   const have=decoded.get(name);if(have)return have
   if(A)clip(name).then(buffer=>{if(buffer&&!decoded.has(name))decoded.set(name,{buffer,segments:segments(buffer)})})
   return null
 }
 function graph(){
   if(vox||!A)return vox
   const bus=A.createGain(),tone=A.createBiquadFilter(),out=A.createGain()
   bus.gain.value=0;out.gain.value=.95
   tone.type='lowpass';tone.frequency.value=4000;tone.Q.value=.7
   const rate=A.createConstantSource?A.createConstantSource():null
   if(rate){rate.offset.value=1;rate.start()}
   // A short echo gives it some room, as the lightsaber does.
   const delay=A.createDelay(.5),fb=A.createGain(),wet=A.createGain()
   delay.delayTime.value=.085;fb.gain.value=.22;wet.gain.value=.16
   bus.connect(tone).connect(out);tone.connect(delay);delay.connect(fb).connect(delay);delay.connect(wet).connect(out)
   const babble=A.createGain();babble.connect(out);babble.connect(delay)
   out.connect(master)
   vox={bus,tone,rate,babble,level:0,pitch:1,next:0,timer:0,idleAt:0,last:''}
   return vox
 }
 // One slice of a clip with a soft fade in and out.
 function slice(src,at,{dur=.1,gain=1,rate=1,live=false,attack=.03,release=.035,dest}){
   const seg=src.segments.length?src.segments[Math.floor(Math.random()*src.segments.length)]:[0,src.buffer.duration]
   const room=Math.max(0,seg[1]-seg[0]-dur*1.3),offset=seg[0]+Math.random()*room
   const s=A.createBufferSource(),g=A.createGain()
   s.buffer=src.buffer
   if(live&&vox.rate){s.playbackRate.value=0;vox.rate.connect(s.playbackRate)}else s.playbackRate.value=rate
   g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(gain,at+attack)
   g.gain.setValueAtTime(gain,at+Math.max(attack,dur-release));g.gain.linearRampToValueAtTime(0,at+dur)
   s.connect(g).connect(dest)
   s.start(at,offset);s.stop(at+dur+.02)
   s.onended=()=>{try{if(live&&vox.rate)vox.rate.disconnect(s.playbackRate)}catch{}s.disconnect();g.disconnect()}
 }
 // Overlapping slices of the scream, kept a little ahead of the clock, make one
 // long unbroken "woooo" that never repeats as separate screams.
 const SLICE=.1
 function feed(){
   const v=vox,src=ready('fly')
   if(!v||!src)return
   const now=A.currentTime
   if(v.next<now)v.next=now
   while(v.next<now+.03){slice(src,v.next,{dur:SLICE,gain:.85,live:true,dest:v.bus});v.next+=SLICE*.5}
   if(!v.level&&now>v.idleAt+.15){clearInterval(v.timer);v.timer=0}
 }
 // The one live control: loudness 0..1, pitch as a playback rate, brightness 0..1.
 function voice(level,pitch=1,bright=.6){
   const v=graph();if(!v)return
   if(!ok())level=0
   const t=A.currentTime
   if(level&&!v.level&&!v.timer){v.next=t;v.timer=setInterval(feed,12);feed()}
   if(!level&&v.level)v.idleAt=t
   v.bus.gain.setTargetAtTime(level,t,level>v.level?.005:.025)
   if(v.rate)v.rate.offset.setTargetAtTime(pitch,t,.008)
   v.tone.frequency.setTargetAtTime(900+bright*7000,t,.01)
   v.level=level;v.pitch=pitch
 }
 // Every reading lands here. Loud while it flies or spins, quiet while still.
 function live(s){
   if(!A)return
   if(s.phase==='air'){
     // Pitch from speed: up and down speed of the throw plus how fast it spins.
     const speed=clamp(Math.abs(s.vz??0)/4,0,1),spin=clamp(s.spin/1400,0,1)
     voice(.6+.35*Math.max(speed,spin),st(-2+3*speed+3*spin),.45+.55*spin)
   }else if(s.phase==='hold'&&s.spin>160){
     // Twisting him in the hand: a smaller "whoa" that follows the twist.
     const k=clamp((s.spin-160)/900,0,1)
     voice(.12+.38*k,st(-3+5*k),.3+.5*k)
   }else if(s.phase!=='hit')voice(0,vox?.pitch??1)
 }
 // The "ph" at the end of "oooowph": the voice cuts off at the hit.
 function cut(){
   const v=vox;if(!v)return
   const t=A.currentTime
   v.bus.gain.cancelScheduledValues(t);v.bus.gain.setTargetAtTime(0,t,.01)
   if(v.rate){v.rate.offset.cancelScheduledValues(t);v.rate.offset.setTargetAtTime(v.pitch*.8,t,.02)}
   v.level=0;v.idleAt=t
 }
 function noise(at,len,{freq=1800,q=.9,gain=.5,type='bandpass',decay=3}={}){
   const b=A.createBuffer(1,Math.ceil(A.sampleRate*len),A.sampleRate),d=b.getChannelData(0)
   for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,decay)
   const s=A.createBufferSource(),f=A.createBiquadFilter(),g=A.createGain()
   s.buffer=b;f.type=type;f.frequency.value=freq;f.Q.value=q;g.gain.value=gain
   s.connect(f).connect(g).connect(master);s.start(at)
 }
 let creakNode=null,song=null
 // A soft kick drum for the song, on its own bus.
 function thudTo(at,dest){
   const o=A.createOscillator(),g=A.createGain()
   o.frequency.setValueAtTime(110,at);o.frequency.exponentialRampToValueAtTime(45,at+.12)
   g.gain.setValueAtTime(.35,at);g.gain.exponentialRampToValueAtTime(.001,at+.16)
   o.connect(g).connect(dest);o.start(at);o.stop(at+.18)
 }
 function thud(at,f0,f1,len,gain,type='sine'){
   const o=A.createOscillator(),g=A.createGain()
   o.type=type;o.frequency.setValueAtTime(f0,at);o.frequency.exponentialRampToValueAtTime(f1,at+len*.8)
   g.gain.setValueAtTime(gain,at);g.gain.exponentialRampToValueAtTime(.001,at+len)
   o.connect(g).connect(master);o.start(at);o.stop(at+len+.02)
 }
 return {
   unlock,reset,wake,live,cut,ready,
   get ctx(){return A},
   // Takeoff: a short square pip the moment Billy leaves the hand.
   pip(){
     if(!ok())return
     const t=A.currentTime
     for(const [type,f0,f1,gain] of [['square',620,880,.12],['sine',1240,1760,.05]]){
       const o=A.createOscillator(),g=A.createGain()
       o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+.03)
       g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(gain,t+.003);g.gain.exponentialRampToValueAtTime(.001,t+.055)
       o.connect(g).connect(master);o.start(t);o.stop(t+.06)
     }
   },
   // The instant it hits something, as loud and as hard as the hit.
   // A hand gives a soft clack, a bed a deep thump, the floor a crack.
   impact(g){
     if(!ok())return
     cut()
     const t=A.currentTime,k=clamp((g-1)/5,0,1),v=.9+Math.random()*.2
     thud(t,130*v,42,.16+.1*k,.35+.6*k)
     noise(t,.08+.06*k,{freq:350+500*k,q:.7,gain:.25+.55*k,type:'lowpass',decay:2})
     noise(t,.04,{freq:2200*v,q:1.3,gain:.15+.7*k})
   },
   // Wheels down: the board clack and a rising sting that climbs with the combo.
   land(mult=1,isNew=false){
     if(!ok())return
     const t=A.currentTime+.01,v=.95+Math.random()*.1
     noise(t,.035,{freq:2600*v,q:1.5,gain:.8});noise(t+.03,.03,{freq:1900*v,q:1.5,gain:.5})
     thud(t,170*v,60,.1,.5)
     const notes=[523,659,784,1047,1319],n=Math.min(5,1+Math.ceil(mult))
     for(let i=0;i<n;i++){
       const at=t+.08+i*.055,o=A.createOscillator(),g=A.createGain()
       o.type='square';o.frequency.value=notes[i]*(isNew?1.5:1)*st(Math.round((mult-1)*2))
       g.gain.setValueAtTime(.001,at);g.gain.exponentialRampToValueAtTime(.11,at+.008);g.gain.exponentialRampToValueAtTime(.001,at+.14)
       o.connect(g).connect(master);o.start(at);o.stop(at+.16)
     }
     say('trick',{gain:.55,at:.18})
   },
   // Bail: the board slams down, then Billy says ow.
   fail(){
     if(!ok())return
     const t=A.currentTime
     thud(t,95,32,.32,.9);noise(t,.22,{freq:600,q:.6,gain:.75,type:'lowpass',decay:1.5})
     noise(t+.01,.12,{freq:1400,q:.8,gain:.5,decay:2})
     thud(t+.13,70,28,.2,.45,'triangle')
     say('ouch',{gain:.8,at:.2})
   },
   // One syllable of babble per jolt of a shake, in Billy's own voice.
   syllable(energy){
     const v=graph();if(!v||!ok())return
     const pool=['hello','shake','pet','poke'].filter(n=>n!==v.last).map(n=>[n,ready(n)]).filter(x=>x[1])
     if(!pool.length)return
     const [name,src]=pool[Math.floor(Math.random()*pool.length)],e=clamp(energy/1.6,0,1)
     v.last=name
     slice(src,A.currentTime,{dur:.09+Math.random()*.06,gain:.45+.5*e,rate:st(e*3-1+(Math.random()-.5)*.6),attack:.006,release:.04,dest:v.babble})
   },
   say,
   // A burp made from Billy's own voice: slowed right down, muffled and made rough.
   async burp(){
     if(!ok())return
     const b=await clip(Math.random()<.5?'hello':'poke');if(!b||!ok())return
     const t=A.currentTime+.01,len=.5+Math.random()*.15
     const s=A.createBufferSource(),f=A.createBiquadFilter(),g=A.createGain(),env=A.createGain()
     const lfo=A.createOscillator(),depth=A.createGain()
     s.buffer=b;s.playbackRate.setValueAtTime(.36+Math.random()*.06,t);s.playbackRate.linearRampToValueAtTime(.3,t+len)
     f.type='lowpass';f.frequency.value=720;f.Q.value=2.2
     lfo.type='square';lfo.frequency.setValueAtTime(34,t);lfo.frequency.linearRampToValueAtTime(24,t+len);depth.gain.value=.45;g.gain.value=.55
     lfo.connect(depth).connect(g.gain)
     env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(1.6,t+.03);env.gain.setValueAtTime(1.6,t+len*.6);env.gain.exponentialRampToValueAtTime(.001,t+len)
     s.connect(f).connect(g).connect(env).connect(master)
     s.start(t,Math.random()*.05);s.stop(t+len+.02);lfo.start(t);lfo.stop(t+len+.02)
     thud(t,110,70,.12,.25)
   },
   // Starting a run: Billy's screen powers on with a rising chirp, then he says hi.
   powerOn(){
     if(!ok())return
     const t=A.currentTime+.01
     thud(t,70,48,.16,.45)
     ;[[392,.05],[523,.11],[784,.17]].forEach(([f,d])=>{
       const o=A.createOscillator(),g=A.createGain();o.type='square';o.frequency.value=f
       g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.09,t+d+.005);g.gain.exponentialRampToValueAtTime(.0001,t+d+.09)
       o.connect(g).connect(master);o.start(t+d);o.stop(t+d+.1)})
     say('hello',{gain:.8,at:.26})
   },
   // Pulling the cord out: a pop, then the screen winding down.
   unplug(){
     if(!ok())return
     const t=A.currentTime+.005
     noise(t,.04,{freq:2400,q:1.2,gain:.5,type:'bandpass',decay:2})
     thud(t+.02,620,70,.38,.22,'square');thud(t,140,60,.1,.4)
   },
   // The cord stretched far enough: a tight little click.
   stretch(){
     if(!ok())return
     const t=A.currentTime,o=A.createOscillator(),g=A.createGain()
     o.type='triangle';o.frequency.setValueAtTime(1500,t);o.frequency.exponentialRampToValueAtTime(900,t+.04)
     g.gain.setValueAtTime(.12,t);g.gain.exponentialRampToValueAtTime(.0001,t+.06);o.connect(g).connect(master);o.start(t);o.stop(t+.07)
   },
   // ---- the plug ----
   // Grabbing it: a short rubbery snap.
   grab(){
     if(!ok())return
     const t=A.currentTime,o=A.createOscillator(),g=A.createGain()
     o.type='triangle';o.frequency.setValueAtTime(260,t);o.frequency.exponentialRampToValueAtTime(560,t+.05)
     g.gain.setValueAtTime(.16,t);g.gain.exponentialRampToValueAtTime(.0001,t+.08);o.connect(g).connect(master);o.start(t);o.stop(t+.09)
     noise(t,.03,{freq:3000,q:2,gain:.12,decay:2})
   },
   // While the cord is pulled: a rubber creak that rises the further it stretches.
   creak(k,speed){
     if(!ok())return
     if(!creakNode){
       const o=A.createOscillator(),f=A.createBiquadFilter(),g=A.createGain(),lfo=A.createOscillator(),lg=A.createGain()
       o.type='sawtooth';f.type='bandpass';f.Q.value=6;g.gain.value=0
       lfo.frequency.value=23;lg.gain.value=18;lfo.connect(lg).connect(o.frequency)
       o.connect(f).connect(g).connect(master);o.start();lfo.start()
       creakNode={o,f,g,lfo}
     }
     const t=A.currentTime,c=creakNode
     c.o.frequency.setTargetAtTime(90+k*260,t,.03);c.f.frequency.setTargetAtTime(500+k*1400,t,.03)
     c.g.gain.setTargetAtTime(Math.min(.09,.015+speed/9000)*(k>.05?1:0),t,.04)
   },
   creakStop(){
     if(!creakNode)return
     const c=creakNode;creakNode=null
     try{const t=A.currentTime;c.g.gain.setTargetAtTime(0,t,.02);c.o.stop(t+.15);c.lfo.stop(t+.15)}catch{}
   },
   // Let go too soon: the cord springs back with a wobbly boing.
   boing(k=1){
     if(!ok())return
     const t=A.currentTime,o=A.createOscillator(),g=A.createGain(),lfo=A.createOscillator(),lg=A.createGain()
     o.type='sine';o.frequency.setValueAtTime(180,t);o.frequency.exponentialRampToValueAtTime(420,t+.08);o.frequency.exponentialRampToValueAtTime(300,t+.45)
     lfo.frequency.value=16;lg.gain.value=40;lfo.connect(lg).connect(o.frequency)
     g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.22*k+.05,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+.5)
     o.connect(g).connect(master);o.start(t);o.stop(t+.52);lfo.start(t);lfo.stop(t+.52)
   },
   // ---- the rest of what the player touches ----
   // Any button: a small plastic click.
   ui(){
     if(!ok())return
     const t=A.currentTime,o=A.createOscillator(),g=A.createGain()
     o.type='square';o.frequency.setValueAtTime(1500,t);o.frequency.exponentialRampToValueAtTime(900,t+.025)
     g.gain.setValueAtTime(.05,t);g.gain.exponentialRampToValueAtTime(.0001,t+.035);o.connect(g).connect(master);o.start(t);o.stop(t+.04)
   },
   // A sheet sliding open or shut.
   swoosh(up=true){
     if(!ok())return
     const t=A.currentTime,b=A.createBuffer(1,Math.ceil(A.sampleRate*.22),A.sampleRate),d=b.getChannelData(0)
     for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/d.length)
     const s=A.createBufferSource(),f=A.createBiquadFilter(),g=A.createGain()
     s.buffer=b;f.type='bandpass';f.Q.value=1.4;f.frequency.setValueAtTime(up?500:1800,t);f.frequency.exponentialRampToValueAtTime(up?1800:500,t+.2);g.gain.value=.2
     s.connect(f).connect(g).connect(master);s.start(t)
   },
   // Saving a clip: a camera shutter.
   shutter(){
     if(!ok())return
     const t=A.currentTime;noise(t,.03,{freq:2500,q:1,gain:.4,decay:3});noise(t+.07,.05,{freq:1600,q:1,gain:.3,decay:3})
   },
   // Billy's feet hitting the floor as he gets up.
   steps(){
     if(!ok())return
     const t=A.currentTime;thud(t,120,60,.07,.28,'triangle');thud(t+.13,105,55,.07,.24,'triangle')
   },
   // Picking a skin: the one picked says hi in his own voice.
   hi(evil=false){say('hello',{gain:.85,rate:evil?.72:1})},
   // ---- the menu's theme song: an original little chiptune loop ----
   music(on){
     if(!on||!A||muted()){if(song){clearInterval(song.timer);song.out.gain.setTargetAtTime(0,A.currentTime,.08);const o=song.out;setTimeout(()=>{try{o.disconnect()}catch{}},400);song=null}return}
     if(song)return
     if(A.state!=='running')return
     const out=A.createGain();out.gain.value=0;out.connect(master);out.gain.setTargetAtTime(.55,A.currentTime,.4)
     song={out,step:0,next:A.currentTime+.08}
     const beat=60/132/2,mtof=m=>440*2**((m-69)/12)
     const LEAD=[76,79,84,79,76,0,74,76, 72,76,81,76,72,0,71,72, 69,72,77,81,79,77,76,74, 74,79,83,86,83,0,79,0,
                 76,79,84,79,76,0,74,76, 72,76,81,76,72,0,71,72, 69,72,77,81,79,77,76,74, 74,79,83,86,84,0,0,0]
     const ROOT=[48,45,41,43]
     const note=(m,at,len,type,gain)=>{const o=A.createOscillator(),g=A.createGain();o.type=type;o.frequency.value=mtof(m)
       g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(gain,at+.008);g.gain.exponentialRampToValueAtTime(.0001,at+len)
       o.connect(g).connect(song.out);o.start(at);o.stop(at+len+.02)}
     const tick=()=>{
       if(!song)return
       while(song.next<A.currentTime+.25){
         const i=song.step%LEAD.length,at=song.next,bar=Math.floor(i/8)%4
         if(LEAD[i])note(LEAD[i],at,beat*.9,'square',.05)
         note(ROOT[bar]+(i%2?12:0),at,beat*.85,'triangle',.16)
         if(i%2){const b=A.createBuffer(1,Math.ceil(A.sampleRate*.03),A.sampleRate),d=b.getChannelData(0);for(let j=0;j<d.length;j++)d[j]=(Math.random()*2-1)*(1-j/d.length)
           const s=A.createBufferSource(),f=A.createBiquadFilter(),g=A.createGain();s.buffer=b;f.type='highpass';f.frequency.value=6000;g.gain.value=.07;s.connect(f).connect(g).connect(song.out);s.start(at)}
         if(i%8===0)thudTo(at,song.out)
         song.step++;song.next+=beat
       }
     }
     tick();song.timer=setInterval(tick,60)
   },
   // Billy's box knocking on the floor while he tumbles.
   bonk(k=1){
     if(!ok())return
     const t=A.currentTime+.005
     thud(t,150+Math.random()*40,55,.09,.35*k,'triangle');noise(t,.05,{freq:900,q:.8,gain:.25*k,type:'lowpass',decay:1})
   },
   tick(){
     if(!ok())return
     const t=A.currentTime,o=A.createOscillator(),g=A.createGain()
     o.frequency.value=880;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+.003);g.gain.exponentialRampToValueAtTime(.0001,t+.03)
     o.connect(g).connect(master);o.start(t);o.stop(t+.035)
   },
   stop(){if(vox)voice(0);this.creakStop()},
 }
 // A whole clip of Billy, slightly varied each time.
 async function say(name,{gain=1,rate=1,at=0}={}){
   if(!ok())return
   const b=await clip(name);if(!b||!ok())return
   const s=A.createBufferSource(),g=A.createGain()
   s.buffer=b;s.playbackRate.value=rate*(.95+Math.random()*.1);g.gain.value=gain
   s.connect(g).connect(master);s.start(A.currentTime+at)
 }
}
