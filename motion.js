// Chrome (Android) and Safari both report rotationRate as alpha=x, beta=y,
// gamma=z in the device frame. With the phone face up like a board:
// x = short axis (Impossible), y = long axis (flips), z = screen normal (shuvits).
export function axes(r){
 return [r?.alpha||0,r?.beta||0,r?.gamma||0]
}
// The phone IS the board: screen = grip tape, top edge = nose.
// Roll about the long axis (y) = kickflip/heelflip, end-over-end about the
// short axis (x) = impossible, flat spin about the screen normal (z) = shuvit.
// Kickflip turns toward the toes, heelflip away: for a regular (right) stance
// that is a negative y roll for a kickflip.
export function trick([x,y,z],mirror=1){
 const n=Math.round(Math.abs(y)/360), s=Math.round(Math.abs(z)/180), h=y*mirror>0
 const f=h?'Heelflip':'Kickflip', front=z*mirror>0
 const multi=k=>['','','Double ','Triple ','Quad ','5X ','6X '][k]??k+'X '
 if(Math.abs(x)>290 && Math.abs(x)>Math.abs(y) && Math.abs(z)<140)return multi(Math.round(Math.abs(x)/360))+(x>0?'Impossible':'Front Flip')
 const deg=k=>k*180+' '
 if(n && Math.abs(y)>285){
   if(s && Math.abs(z)>135){
     // Flip + board spin, named like a trick index: Hardflip, Varial, Inward, 360 Flip, Laser Flip...
     const base=h?(front?'Varial Heelflip':'Inward Heelflip'):(front?'Hardflip':'Varial Kickflip')
     const big=h?(front?'Laser Flip':'Inward Heelflip'):(front?'Hardflip':'Flip')
     const name=s===1?base:s===2&&big==='Laser Flip'?'Laser Flip':deg(s)+big
     return multi(n)+name
   }
   return multi(n)+f
 }
 if(s && Math.abs(z)>125 && Math.abs(z)>Math.abs(y)*1.4)return (z<0?'FS ':'')+(s===1?'':deg(s))+'Shuvit'
 return ''
}
const sp=a=>a.map(x=>Math.round(x)).join(' / ')+'°'
// Tricks are read from the gyro alone: a burst of spin that starts and stops.
// Free fall is not required (a fast spin puts centripetal g on the sensor), so
// tossed, caught or rolled-in-hand flips all count. The net turn decides the name.
const ON=240, QUIET=90, QUIET_MS=70, MAX_SPIN=1800, AIR_LOW=.45, AIR_MS=170
// Landing verdict. When the spin or the fall stops, Billy waits a moment to see
// whether a hand caught him or he hit something. A hand is never perfectly still,
// a floor or a bed is; a hard surface gives a big spike, a soft one a bounce.
export const LAND={SETTLE_MS:300,STILL_SPIN:3,STILL_G:.03,STILL_MS:170,IMPACT_G:6,BOUNCE_MS:30,FALL_MS:140,REST_MS:300}
// Launch speed: the extra push (above 1 g) the hand gives just before release.
const PUSH_DEAD=.12, PUSH_LEAK=.35, MAX_V0=8
// Shake babble: syllables on each jolt of a shake, voice loudness from its energy.
export const BABBLE={ON:.4,SYL_HI:.8,SYL_LO:.4,SYL_GAP:55}
export class Detector{
 constructor(send,cue=()=>{}){this.send=send;this.cue=cue;this.live=()=>{};this.mirror=1;this.sensitivity=1;this.why=()=>{};this.push=0;this.energy=0;this.gh=[];this.still=0;this.restedAt=-Infinity;this.syls=[];this.shakeHi=false;this.gyro=false;this.upAvg=1;this.flat=null;this.reset()}
 reset(){
   this.last=null;this.run=null;this.until=0;this.pulses=[];this.high=false
   this.flight=null;this.free=null;this.speed=0;this.air=null;this.settle=null;this.held=false;this.quietUntil=0;this.launched=false;this.thrown=null
 }
 // Billy just left the hand: one takeoff per throw. Was the screen up before it?
 takeoff(){
   if(this.launched)return
   this.launched=true;this.flat=this.upAvg>.5
   this.cue('takeoff',this.flat?'flat':'tilted')
 }
 // A finger on the screen means Billy is in a hand.
 touch(){if(this.flight||this.settle||this.air)this.held=true}
 sample(t,g,v,linear=0,up=null){
   if(![t,g,linear,...v].every(Number.isFinite)||g<0){this.reset();this.live({mode:'idle'});return}
   if(this.last!==null&&t<=this.last)return
   const dt=this.last===null?0:Math.min(.05,(t-this.last)/1000)
   const raw=Math.hypot(...v)
   this.gyro||=raw>0
   // Resting on a surface: no turn and exactly 1 g.
   if(raw<LAND.STILL_SPIN&&Math.abs(g-1)<LAND.STILL_G)this.still+=dt*1000;else this.still=0
   if(this.still>=LAND.REST_MS)this.restedAt=t
   this.push=this.push*Math.exp(-dt/PUSH_LEAK)+Math.max(0,g-1-PUSH_DEAD)*9.81*dt
   this.gh.push([t,g]);while(this.gh.length&&t-this.gh[0][0]>160)this.gh.shift()
   // Shake energy and syllables, from the acceleration the hand adds.
   const lin=(linear>0?linear:Math.abs(g-1))*this.sensitivity
   this.energy+=(lin-this.energy)*(1-Math.exp(-dt/(lin>this.energy?.015:.12)))
   let syllable=false
   if(lin>BABBLE.SYL_HI&&!this.shakeHi){this.shakeHi=true;if(!this.syls.length||t-this.syls.at(-1)>BABBLE.SYL_GAP){this.syls.push(t);syllable=true}}
   if(lin<BABBLE.SYL_LO)this.shakeHi=false
   this.syls=this.syls.filter(s=>t-s<500)
   // Which way the screen faced just before a throw (smoothed, so the flick itself barely moves it).
   if(Number.isFinite(up)&&!this.flight&&!this.air)this.upAvg+=(up-this.upAvg)*(1-Math.exp(-dt/.25))
   this.step(t,dt,g,v,raw,linear,up)
   this.emit(t,raw,syllable)
 }
 // What Billy's voice should be doing right now, every sample.
 emit(t,raw,syllable){
   const a=this.air,f=this.flight
   // How far Billy has turned this throw, so the screen can turn with him.
   const turn=f?.sounding?f.angles:null
   if(a){
     const el=Math.max(0,(t-a.t0)/1000)
     return this.live({mode:'air',h:a.v0*el-4.905*el*el,vz:a.v0-9.81*el,el,v0:a.v0,turn})
   }
   if(f?.sounding&&Math.hypot(...f.angles)>.6*f.travel)return this.live({mode:'spin',speed:raw,turn})
   if(!this.settle&&t>=this.quietUntil&&this.energy>BABBLE.ON&&this.syls.length>=1)return this.live({mode:'babble',energy:this.energy,syllable,turn})
   this.live({mode:'idle',turn})
 }
 step(t,dt,g,v,raw,linear,up){
   this.last=t
   if(this.settle&&this.judge(t,dt,g,raw))return
   if(t<this.until)return
   const shock=g*this.sensitivity
   this.speed+=(raw-this.speed)*(1-Math.exp(-dt/.032))
   const pulse=Math.max(shock,linear*this.sensitivity*2.15)
   this.pulses=this.pulses.filter(p=>t-p<720)
   if(pulse>1.92&&!this.high){this.high=true;if(!this.pulses.length||t-this.pulses.at(-1)>85)this.pulses.push(t)}
   if(pulse<1.38)this.high=false

   // Free fall: low g. Thrown up or dropped, Billy is in the air from its start.
   if(g<AIR_LOW){
     this.free??={start:t,spin:0,v0:Math.min(MAX_V0,this.push)}
     this.free.spin+=raw*dt
     if(!this.air&&t-this.free.start>=20){this.air={t0:this.free.start,v0:this.free.v0};this.takeoff()}
   }else if(this.free){
     const fr=this.free;this.free=null
     if(!this.flight){
       const ms=t-fr.start
       if(ms>=AIR_MS&&fr.spin<110)return this.land(t,g,up,{kind:'air',air:ms})
       if(ms>=LAND.FALL_MS)return this.land(t,g,up,{kind:'fall'})
       this.air=null
     }
   }

   let f=this.flight
   if(!f&&(raw>ON||Math.abs(v[2])>150)){
     f=this.flight={start:t,angles:[0,0,0],travel:0,v,quiet:null,low:0,peak:g,v0:Math.min(MAX_V0,this.push),fromRest:t-this.restedAt<250}
     this.run=null
     return
   }
   if(f){
     f.angles=f.angles.map((x,i)=>x+(v[i]+f.v[i])*.5*dt)
     f.travel+=(raw+Math.hypot(...f.v))*.5*dt
     f.v=v;f.peak=Math.max(f.peak,g)
     if(g<AIR_LOW)f.low+=dt*1000
     if(!f.sounding&&t-f.start>=30&&(f.low>=40||f.travel>200)&&!f.fromRest){
       f.sounding=true;this.takeoff()
       // Tossed (it went light) or flicked hard: follow it as a throw.
       if(!this.air&&(f.low>=40||f.v0>.8))this.air={t0:f.start,v0:f.v0}
     }
     if(raw<QUIET)f.quiet??=t;else f.quiet=null
     const done=this.held||f.quiet!==null&&t-f.quiet>=QUIET_MS
     if(!done&&t-f.start<MAX_SPIN)return
     const name=trick(f.angles,this.mirror),net=Math.hypot(...f.angles)
     this.why(`spin ${sp(f.angles)} net ${Math.round(net)} of ${Math.round(f.travel)} → ${name||'-'}`)
     const flew=f.low>=AIR_MS
     this.flight=null
     // Picked up off a table or the floor: that's handling, not a trick.
     if(f.fromRest){this.why('picked up');return this.land(t,g,up,{kind:'none'})}
     if(name&&net>=.55*f.travel&&f.travel<2*360*7)return this.land(t,g,up,{kind:'trick',name,peak:f.peak})
     if(flew&&f.travel<120)return this.land(t,g,up,{kind:'air',air:f.low})
     if(flew&&f.travel>=150)return this.land(t,g,up,{kind:'bail'})
     return this.land(t,g,up,{kind:'none'})
   }

   // The grounded path reacts to knocks and shakes, never awards points.
   if(shock>2.95||this.pulses.length>=3)this.run??={start:t,peak:0}
   const r=this.run;if(!r)return
   r.peak=Math.max(g,r.peak)
   if(t-r.start<195)return
   if(r.peak>5.5)return this.finish(t,'drop',r.peak)
   if(this.pulses.length>=3&&this.speed<250)return this.finish(t,'shake',r.peak)
   if(r.peak*this.sensitivity>2.95)return this.finish(t,'ouch',r.peak)
   this.run=null
 }
 // Contact: the spin or the fall just stopped. Stop the voice and start judging.
 land(t,g,up,pending){
   const wasAir=!!this.air||pending.kind!=='none'
   this.thrown=this.launched?this.flat:null;this.launched=false
   this.air=null;this.free=null
   if(wasAir)this.cue('contact',pending.kind)
   this.settle={...pending,start:t,peak:Math.max(g,...this.gh.map(x=>x[1])),low:0,up}
 }
 // Returns true while the verdict is still open, so nothing else reads this sample.
 judge(t,dt,g,raw){
   const s=this.settle
   s.peak=Math.max(s.peak,g)
   if(g<AIR_LOW)s.low+=dt*1000;else s.low=0
   let why=''
   if(this.held)return this.verdict(t,false,'touched')
   if(s.peak>=LAND.IMPACT_G)why='impact '+s.peak.toFixed(1)+' g'
   else if(s.low>=LAND.BOUNCE_MS)why='bounced'
   else if(this.still>=(this.gyro?LAND.STILL_MS:LAND.REST_MS))why='lying still'
   if(why)return this.verdict(t,true,why)
   // Moving again with a real spin, or time is up: it's in a hand.
   if(raw>ON||t-s.start>=(this.gyro?LAND.SETTLE_MS:LAND.SETTLE_MS+150))return this.verdict(t,false,'in hand')
   return true
 }
 verdict(t,dropped,why){
   const s=this.settle;this.settle=null;this.held=false;this.quietUntil=t+300
   this.why((dropped?'dropped: ':'caught: ')+why)
   if(dropped)return s.kind==='none'&&s.peak<2?(this.reset(),this.last=t,this.until=t+600,true):(this.finish(t,'drop',s.peak),true)
   // Landed screen-down: that's a fail, whatever the spin was.
   if(s.kind==='trick'&&Number.isFinite(s.up)&&s.up<-.35){this.why('landed face down');this.finish(t,'drop',s.peak);return true}
   if(s.kind==='trick'){this.finish(t,'trick',s.peak,s.name);return true}
   if(s.kind==='air'){this.finish(t,'air',s.peak,'',s.air);return true}
   if(s.kind==='bail'){this.finish(t,'drop',s.peak);return true}
   // A short fall into a hand, or handling that ended in a hand: nothing to say.
   return false
 }
 finish(t,kind,peak,name='',air=0){
   const q=this.quietUntil,flat=this.thrown
   this.reset();this.last=t;this.quietUntil=q;this.until=t+(kind==='shake'?850:kind==='drop'?900:240)
   this.send(kind,{name,air,peak,flat})
 }
}
