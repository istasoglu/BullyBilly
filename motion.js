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
export class Detector{
 constructor(send,cue=()=>{}){this.send=send;this.cue=cue;this.mirror=1;this.sensitivity=1;this.why=()=>{};this.reset()}
 reset(){
   if(this.flight?.sounding)this.cue('cancel')
   this.last=null;this.run=null;this.until=0;this.pulses=[];this.high=false
   this.flight=null;this.free=null;this.speed=0
 }
 sample(t,g,v,linear=0,up=null){
   if(![t,g,linear,...v].every(Number.isFinite)||g<0){this.reset();return}
   if(this.last!==null&&t<=this.last)return
   const dt=this.last===null?0:Math.min(.05,(t-this.last)/1000);this.last=t
   if(t<this.until)return
   const raw=Math.hypot(...v),shock=g*this.sensitivity
   this.speed+=(raw-this.speed)*(1-Math.exp(-dt/.032))
   const pulse=Math.max(shock,linear*this.sensitivity*2.15)
   this.pulses=this.pulses.filter(p=>t-p<720)
   if(pulse>1.92&&!this.high){this.high=true;if(!this.pulses.length||t-this.pulses.at(-1)>85)this.pulses.push(t)}
   if(pulse<1.38)this.high=false

   // Plain toss: low g for a while with no real spin -> air time.
   if(g<AIR_LOW){this.free??={start:t,spin:0};this.free.spin+=raw*dt}
   else if(this.free){
     const fr=this.free;this.free=null
     if(!this.flight&&t-fr.start>=AIR_MS&&fr.spin<110)return this.finish(t,'air',g,'',t-fr.start)
   }

   let f=this.flight
   if(!f&&(raw>ON||Math.abs(v[2])>150)){
     f=this.flight={start:t,angles:[0,0,0],travel:0,v,quiet:null,low:0,peak:g}
     this.run=null
     return
   }
   if(f){
     f.angles=f.angles.map((x,i)=>x+(v[i]+f.v[i])*.5*dt)
     f.travel+=(raw+Math.hypot(...f.v))*.5*dt
     f.v=v;f.peak=Math.max(f.peak,g)
     if(g<AIR_LOW)f.low+=dt*1000
     if(!f.sounding&&t-f.start>=60&&(f.low>=40||f.travel>200)){f.sounding=true;this.cue('fly')}
     if(raw<QUIET)f.quiet??=t;else f.quiet=null
     const done=f.quiet!==null&&t-f.quiet>=QUIET_MS
     if(!done&&t-f.start<MAX_SPIN)return
     const name=trick(f.angles,this.mirror),net=Math.hypot(...f.angles)
     this.why(`spin ${sp(f.angles)} net ${Math.round(net)} of ${Math.round(f.travel)} → ${name||'-'}`)
     // Landed screen-down: that's a fail, whatever the spin was.
     if(name&&Number.isFinite(up)&&up<-.35){if(f.sounding){f.sounding=false;this.cue('stop')}this.why('landed face down');return this.finish(t,'drop',f.peak)}
     if(name&&net>=.55*f.travel&&f.travel<2*360*7){
       if(f.sounding){f.sounding=false;this.cue('catch')}
       return this.finish(t,'trick',f.peak,name)
     }
     if(f.sounding){f.sounding=false;this.cue('stop')}
     const flew=f.low>=AIR_MS
     this.flight=null
     if(flew&&f.travel<120)return this.finish(t,'air',f.peak,'',f.low)
     if(flew&&f.travel>=150)return this.finish(t,'drop',f.peak)
     return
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
 finish(t,kind,peak,name='',air=0){
   this.reset();this.last=t;this.until=t+(kind==='shake'?850:240)
   this.send(kind,{name,air,peak})
 }
}
