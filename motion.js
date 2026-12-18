// Chrome (Android) and Safari both report rotationRate as alpha=x, beta=y,
// gamma=z in the device frame. With the phone face up like a board:
// x = short axis (Impossible), y = long axis (flips), z = screen normal (shuvits).
export function axes(r){
 return [r?.alpha||0,r?.beta||0,r?.gamma||0]
}
// Any roll about a horizontal axis counts as a flip, however the phone is held.
export function trick([x,y,z],mirror=1){
 if(Math.abs(x)>Math.abs(y))[x,y]=[y,x]
 const n=Math.round(Math.abs(y)/360), s=Math.round(Math.abs(z)/180), h=y*mirror>0
 const f=h?'Heelflip':'Kickflip', front=z*mirror>0
 const multi=k=>['','','Double ','Triple ','Quad ','5X ','6X '][k]??k+'X '
 if(Math.abs(x)>305 && Math.abs(x)>1.65*Math.hypot(y,z) && Math.abs(y)<175 && Math.abs(z)<140)return multi(Math.round(Math.abs(x)/360))+(x>0?'Impossible':'Front Flip')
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
 if(s && Math.abs(z)>145)return (z<0?'FS ':'')+(s===1?'':deg(s))+'Shuvit'
 return ''
}
// An IMU away from the spin axis can still measure centripetal acceleration.
// A steady, perpendicular load consistent with a small sensor offset is a
// candidate only after a launch. Ordinary gravity alone is never sufficient.
function spinOffset(v,a,speed){
 if(!a||speed<430)return null
 const w=speed*Math.PI/180
 const axial=a.reduce((n,x,i)=>n+x*v[i]/speed,0)
 if(Math.abs(axial)>.19)return null
 const offset=a.map((x,i)=>(x-axial*v[i]/speed)*9.80665/(w*w))
 return Math.hypot(...offset)<=.073?offset:null
}
const MIN_FLIGHT=145, MAX_FLIGHT=1200, SETTLE=115
const sp=a=>a.map(x=>Math.round(x)).join(' / ')+'°'
export class Detector{
 constructor(send,cue=()=>{}){this.send=send;this.cue=cue;this.mirror=1;this.sensitivity=1;this.why=()=>{};this.reset()}
 reset(){
   if(this.flight?.sounding)this.cue("cancel")
   this.last=null;this.run=null;this.until=0;this.pulses=[];this.high=false
   this.flight=null;this.launch=-Infinity;this.speed=0
 }
 sample(t,g,v,linear=0,up=null,a=null){
   if(![t,g,linear,...v].every(Number.isFinite)||g<0){this.reset();return}
   if(this.last!==null&&(t-this.last>85||t<=this.last))this.reset()
   const dt=this.last===null?0:(t-this.last)/1000;this.last=t
   if(t<this.until)return
   const raw=Math.hypot(...v),shock=g*this.sensitivity
   this.speed+=(raw-this.speed)*(1-Math.exp(-dt/.032))
   const pulse=Math.max(shock,linear*this.sensitivity*2.15)
   this.pulses=this.pulses.filter(p=>t-p<720)
   if(pulse>1.92&&!this.high){
     this.high=true
     if(!this.pulses.length||t-this.pulses.at(-1)>85)this.pulses.push(t)
   }
   if(pulse<1.38)this.high=false

   let f=this.flight
   if(!f&&g>=1.48&&g<5.5)this.launch=t
   const offset=spinOffset(v,a,raw)
   const light=g<(f?.low ? .43 : .32)+(f&&raw>250?Math.min(.4,(raw-250)/1500):0)
   if(!f&&t-this.launch<=190&&(light||(offset&&g<1.3))){
     f=this.flight={start:t,v,angles:[0,0,0],low:light,offset,points:1,travel:0,peak:0,still:null}
     this.run=null;this.pulses=[];this.launch=-Infinity
     return
   }
   if(f){
     if(f.end===undefined){
       const steady=offset&&f.offset&&g<1.45&&Math.hypot(...offset.map((x,i)=>x-f.offset[i]))<.012
       if(light||steady){
         f.low=light
         f.angles=f.angles.map((x,i)=>x+(v[i]+f.v[i])*.5*dt)
         f.travel+=(raw+Math.hypot(...f.v))*.5*dt
         f.v=v;f.points++
         if(t-f.start>MAX_FLIGHT){this.why('in the air too long (>1.2 s)');this.reset()}
         else if(!f.sounding&&t-f.start>=55&&f.points>=3){f.sounding=true;this.cue('fly')}
         return
       }
       if(f.sounding){f.sounding=false;this.cue('stop')}
       f.end=t
       f.duration=t-f.start
       // Cover the last sample interval without integrating the catch itself.
       const tail=Math.min(.034,dt)
       f.angles=f.angles.map((x,i)=>x+f.v[i]*tail)
       f.travel+=Math.hypot(...f.v)*tail
       if(f.duration<MIN_FLIGHT||f.points<5||f.duration>MAX_FLIGHT){
         this.why(`air too short: ${Math.round(f.duration)} ms (need ${MIN_FLIGHT})  spin ${sp(f.angles)}`)
         this.reset()
         if(g>5.5)this.finish(t,'drop',g)
         return
       }
       f.name=trick(f.angles,this.mirror)
       this.why(`airborne ${Math.round(f.duration)} ms  spin x/y/z ${sp(f.angles)}  → ${f.name||'no trick shape'}`)
     }
     const age=t-f.end
     f.peak=Math.max(g,f.peak)
     if(age<=140&&g>=1.25&&f.catchAt===undefined){
       f.catchAt=t;this.cue('catch')
     }
     if(!f.name&&f.peak>5.5){this.why(`caught too hard (${f.peak.toFixed(1)} g)`);return this.finish(t,'drop',f.peak)}

     if(f.catchAt===undefined){
       if(age>140){this.why(`no catch felt (need a ≥1.55 g bump) spin ${sp(f.angles)}`);this.reset()}
       return
     }
     if(t-f.catchAt>650||(!f.still&&t-f.catchAt>450)){if(f.name)return this.finish(t,'trick',f.peak,f.name);if(f.travel<110)return this.finish(t,'air',f.peak,'',f.duration);this.why('did not settle flat & still after catch (up='+(Number.isFinite(up)?up.toFixed(2):'?')+')');return this.finish(t,'drop',f.peak)}
     if(g<.6||g>1.45||raw>160||linear>.9){
       f.still=null
       return
     }
     if(!Number.isFinite(up)){f.still=null;return}
     if(up<.55){
       f.still=null
       f.tilt??=t
       if(t-f.tilt>=40&&(!f.name||up<.2)){this.why(`landed tilted, not screen-up (up=${up.toFixed(2)})`);return this.finish(t,'drop',f.peak)}
       return
     }
     f.tilt=null
     f.still??=t
     if(t-f.still<SETTLE)return
     if(f.name&&Math.hypot(...f.angles)>=.65*f.travel){
       this.why('✓ '+f.name+'  '+sp(f.angles))
       return this.finish(t,'trick',f.peak,f.name)}
     if(!f.name&&f.travel<110)
       return this.finish(t,'air',f.peak,'',f.duration)
     if(f.name)this.why(`spin too messy: ${Math.round(Math.hypot(...f.angles))}° net of ${Math.round(f.travel)}° turned`)
     else this.why(`spin ${sp(f.angles)} is not a trick (need ~180°+ on one axis)`)
     if(f.name)return this.finish(t,'trick',f.peak,f.name)
     if(f.travel>=110)return this.finish(t,'drop',f.peak)
     this.reset();return
   }

   // The grounded path can react to knocks and shakes, never award points.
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
