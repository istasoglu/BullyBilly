// Billy's motion engine. Pure code, no page: the app, the tests and the replay
// tool all run the very same thing.
//
// Everything is live. Every sensor reading produces a full picture of what the
// phone is doing right now (how hard it moves, how fast it turns, which way it
// faces, whether it is flying and which trick it has turned so far), so sound
// and picture can follow the motion while it happens. The few things that are
// events (takeoff, the moment it hits something, the verdict) fire on the very
// reading that shows them.
//
// Frames: x = short axis, y = long axis, z = out of the screen. The phone is the
// board, screen = grip tape. Turning about y = kickflip / heelflip, about z =
// shuvit, about x = impossible.

export function axes(r){
 return [r?.alpha||0,r?.beta||0,r?.gamma||0]
}
// One raw browser reading -> what the engine wants. Shared with tools/replay.mjs.
//   a: accelerationIncludingGravity (m/s²), r: rotationRate (deg/s),
//   l: acceleration without gravity (m/s², may be missing)
// Safari reports acceleration with the opposite sign to Chrome; after this,
// a phone lying screen up reads a = [0,0,+1] g everywhere.
export function fromDevice(a,r,l,{apple=false,map=[0,1,2],signs=[1,1,1]}={}){
 const k=(apple?-1:1)/9.80665
 const raw=axes(r)
 return {
   a:[a.x*k,a.y*k,a.z*k],
   v:map.map((m,i)=>raw[m]*signs[i]),
   lin:l&&l.x!=null?Math.hypot(l.x,l.y,l.z)/9.80665:null,
 }
}

// Trick names from how far the board turned about each axis (degrees).
// Kickflip turns toward the toes, heelflip away: for a regular stance that is a
// negative y roll for a kickflip. mirror=-1 for goofy.
export function trick([x,y,z],mirror=1){
 const n=Math.round(Math.abs(y)/360), s=Math.round(Math.abs(z)/180), h=y*mirror>0
 const f=h?'Heelflip':'Kickflip', front=z*mirror>0
 const multi=k=>['','','Double ','Triple ','Quad ','5X ','6X '][k]??k+'X '
 if(Math.abs(x)>290 && Math.abs(x)>Math.abs(y) && Math.abs(z)<140)return multi(Math.round(Math.abs(x)/360))+(x>0?'Impossible':'Front Flip')
 const deg=k=>k*180+' '
 if(n && Math.abs(y)>285){
   if(s && Math.abs(z)>135){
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
// How far a turn is from the nearest whole trick, in degrees. A trick that stops
// half way round lands Billy on his side or upside down, which is a fail.
export function miss([x,y,z]){
 const off=(d,step)=>{const r=Math.abs(d)%step;return Math.min(r,step-r)}
 return {
   x:Math.abs(x)>200?off(x,360):0,
   y:Math.abs(y)>200?off(y,360):0,
   z:Math.abs(z)>110?off(z,180):0,
 }
}

// ---- tiny quaternion helpers, for the board on screen ----
export const Q={
 id:()=>[1,0,0,0],
 mul([a,b,c,d],[e,f,g,h]){return [a*e-b*f-c*g-d*h,a*f+b*e+c*h-d*g,a*g-b*h+c*e+d*f,a*h+b*g-c*f+d*e]},
 // Turn by a body rate (deg/s) for dt seconds.
 turn(q,[x,y,z],dt){
   const r=Math.PI/180*dt,wx=x*r,wy=y*r,wz=z*r,th=Math.hypot(wx,wy,wz)
   if(!th)return q
   const s=Math.sin(th/2)/th
   return Q.norm(Q.mul(q,[Math.cos(th/2),wx*s,wy*s,wz*s]))
 },
 norm(q){const n=Math.hypot(...q)||1;return q.map(v=>v/n)},
 // Ease q toward no turn at all by fraction k.
 home(q,k){const w=q[0]<0?-1:1;return Q.norm([q[0]+(w-q[0])*k,q[1]*(1-k),q[2]*(1-k),q[3]*(1-k)])},
}

export const TUNE={
 AIR_IN:.35,      // below this much g the phone is falling freely
 SPIN_FAST:400,   // deg/s that counts as a fast spin
 FLING_R:.06,     // the sensor sits up to this many metres from the phone's middle
 FLING_ALONG:.35, // in the air the outward push is square to the spin axis (in g)
 FLING_STEADY:.5, // and stays put on the phone, where gravity in a turning hand swings round
 AIR_N:2,         // readings in a row to call it a throw
 PRE_MS:160,      // turning just before release still counts toward the trick
 TAKEOFF_MS:55,   // falling this long is a throw (the pip plays then)
 SHAKE_AIR_MS:130,
 MIN_AIR:120,     // a fall shorter than this with no turn is a jolt, not a throw
 CATCH_G:1.25,    // above this, it has hit something
 SOFT_G:.85,      // or above this, three readings in a row
 SURE_MS:200,     // a catch is called this soon at the latest
 BOUNCE_G:.42,    // falling again right after the hit: it bounced off a bed or the floor
 HARD_G:8,        // a hit this hard is the floor, not a hand (catches reach about 6)
 STILL_SPIN:4,    // a hand is never this still; a bed or a floor is
 STILL_G:.04,
 STILL_MS:80,
 FACE_UP:-.3,     // caught with the screen facing down more than this is a fail (on its edge is fine: the hand grabs it any way)
 COOL_MS:450,     // after a verdict, ignore the shaking that follows
 SYL_HI:.8, SYL_LO:.4, SYL_GAP:55, // shake syllables
 TAP_G:.45,       // a firm hit on the back jolts the phone this much toward the screen side (light taps don't count)
 TAP_GAP:[90,600],// two taps this far apart (ms) make Billy burp
 PUSH_DEAD:.12, PUSH_LEAK:.35, MAX_V0:8,
}

// The engine. Feed it every reading with sample(); it calls
//   live(state)          on every reading
//   on(kind,data)        for 'takeoff', 'impact', 'land', 'fail', 'syllable'
// A spinning phone in the air still feels a push, because the sensor sits a few
// centimetres off its middle and the spin flings it outward. That push points
// square to the spin axis and stays put on the phone. In a hand that turns the
// phone, gravity swings round instead, or lies along the axis.
export function flung(a,v,g,spin,prevA,dt){
 if(spin<TUNE.SPIN_FAST||!prevA)return false
 const w=spin*Math.PI/180
 if(g>TUNE.AIR_IN+w*w*TUNE.FLING_R/9.81)return false
 if(Math.abs(a[0]*v[0]+a[1]*v[1]+a[2]*v[2])/spin>TUNE.FLING_ALONG)return false
 const da=Math.hypot(a[0]-prevA[0],a[1]-prevA[1],a[2]-prevA[2])
 return da<Math.max(.06,TUNE.FLING_STEADY*g*w*dt)
}

export class Engine{
 constructor({on=()=>{},live=()=>{},mirror=1}={}){
   this.on=on;this.live=live;this.mirror=mirror
   this.q=Q.id();this.reset()
 }
 reset(){
   this.last=null;this.phase='hold';this.buf=[];this.low=0;this.soft=0
   this.air=null;this.hit=null;this.coolUntil=0
   this.up=1;this.upAvg=1;this.energy=0;this.shakeHi=false;this.lastSyl=-Infinity;this.syls=[];this.push=0;this.lowAt=0;this.prevA=null;this.sylPeak=0;this.sylLow=0
 }
 sample(t,a,v,lin=null){
   if(![t,...a,...v].every(Number.isFinite))return
   if(this.last!==null&&t<=this.last)return
   const dt=this.last===null?1/60:Math.min(.06,(t-this.last)/1000)
   this.last=t
   const g=Math.hypot(...a),spin=Math.hypot(...v)
   const prevA=this.prevA;this.prevA=a
   // Which way the screen faces, from gravity, only when gravity is all it feels.
   if(g>.8&&g<1.2)this.up=a[2]/g
   if(this.phase==='hold')this.upAvg+=(this.up-this.upAvg)*(1-Math.exp(-dt/.25))
   // Board on screen: always follows the gyro, eases home while it is just held.
   this.q=Q.turn(this.q,v,dt)
   if(this.phase==='hold'&&spin<250)this.q=Q.home(this.q,1-Math.exp(-dt/.45))
   // Shake: how hard the hand pushes the phone around.
   const e=Number.isFinite(lin)?lin:Math.abs(g-1)
   this.energy+=(e-this.energy)*(1-Math.exp(-dt/(e>this.energy?.015:.14)))
   this.push=this.push*Math.exp(-dt/TUNE.PUSH_LEAK)+Math.max(0,g-1-TUNE.PUSH_DEAD)*9.81*dt
   this.buf.push({t,dt,g,v,spin});while(this.buf.length&&t-this.buf[0].t>400)this.buf.shift()
   let syllable=false
   if(this.phase==='hold'){
     this.holdStep(t,dt,g,a,v,spin,prevA)
     if(this.phase==='hold'&&t>=this.coolUntil){
       // A jolt is the hand pushing: not the light moment of a fall.
       const jolt=g>.6?e:0
       // One syllable per stroke. A hard shake never drops back near zero
       // between strokes, so a stroke ends when the push falls well below its own peak.
       if(this.shakeHi){
         this.sylPeak=Math.max(this.sylPeak,jolt)
         if(jolt<Math.max(TUNE.SYL_LO,this.sylPeak*.55)){this.shakeHi=false;this.sylLow=jolt}
       }else{
         this.sylLow=Math.min(this.sylLow,jolt)
         if(jolt>TUNE.SYL_HI&&jolt-this.sylLow>.5){
           this.shakeHi=true;this.sylPeak=jolt
           if(t-this.lastSyl>TUNE.SYL_GAP){this.lastSyl=t;this.syls=[...this.syls.filter(x=>t-x<600),t];syllable=true;this.on('syllable',{energy:this.energy})}
         }
       }
     }
     if(this.phase==='hold')this.tapStep(t,g,a,spin,prevA)
   }else if(this.phase==='air')this.airStep(t,dt,g,a,v,spin)
   else if(this.phase==='hit')this.hitStep(t,dt,g,v,spin)
   this.emit(t,g,spin,syllable)
 }
 emit(t,g,spin,syllable){
   const s={phase:this.phase,t,g,spin,energy:this.energy,up:this.up,q:this.q,syllable}
   const f=this.air
   if(f){
     const el=(t-f.t0)/1000
     s.air=t-f.t0;s.angles=f.angles;s.name=trick(f.angles,this.mirror)
     s.vz=f.v0-9.81*el;s.h=f.v0*el-4.905*el*el
   }
   this.live(s)
 }
 // A light tap on the back while the phone stands upright: a quick jolt
 // through the screen, with almost no turn and nothing else moving.
 tapStep(t,g,a,spin,prevA){
   if(!prevA||t<this.coolUntil)return
   const upright=g>.7&&g<1.4&&Math.abs(a[1])/g>.75
   const dz=Math.abs(a[2]-prevA[2]),side=Math.hypot(a[0]-prevA[0],a[1]-prevA[1])
   const quiet=t-this.lastSyl>500&&spin<90
   if(!(upright&&quiet&&dz>TUNE.TAP_G&&dz>1.5*side)||t-(this.lastTap??-1e9)<TUNE.TAP_GAP[0])return
   const gap=t-(this.lastTap??-1e9);this.lastTap=t
   if(gap<=TUNE.TAP_GAP[1]){this.lastTap=-1e9;this.coolUntil=t+500;this.on('burp',{})}
 }
 holdStep(t,dt,g,a,v,spin,prevA){
   if(t<this.coolUntil){this.low=0;return}
   // Leaving the hand: free fall, or a phone spinning in the air.
   const fling=flung(a,v,g,spin,prevA,dt),light=g<TUNE.AIR_IN||fling
   if(!light){this.low=0;return}
   if(!this.low++){this.lowAt=t;this.lightA=[0,0,0];this.lightN=0}
   for(let k=0;k<3;k++)this.lightA[k]+=a[k];this.lightN++
   // Shaking also dips below 1 g for a moment on every stroke: while shaking,
   // only a longer fall counts as a throw.
   // A steady fast spin is never a shake: the flick before it only looks like one.
   const shaking=!fling&&this.syls.filter(s=>t-s<600).length>=2
   if(this.low<TUNE.AIR_N||t-this.lowAt<(shaking?TUNE.SHAKE_AIR_MS:TUNE.TAKEOFF_MS))return
   // Count the turn from just before release: the flick starts the spin.
   const pre=this.buf,angles=[0,0,0]
   let from=pre.length-1
   while(from>0&&this.lowAt-pre[from-1].t<=TUNE.PRE_MS&&pre[from-1].spin>120)from--
   const axis=[0,0,0]
   for(let i=from;i<pre.length;i++)for(let k=0;k<3;k++){angles[k]+=pre[i].v[k]*pre[i].dt;if(pre[i].t>=this.lowAt)axis[k]+=pre[i].v[k]*pre[i].dt}
   const t0=this.lowAt
   // What the sensor feels while flying: nothing, or the steady outward push of a spin.
   const base=this.lightA.map(x=>x/this.lightN)
   this.air={t0,angles,axis,base,v0:Math.min(TUNE.MAX_V0,this.push),flat:this.upAvg>.5}
   this.phase='air';this.soft=0
   this.on('takeoff',{flat:this.air.flat})
 }
 airStep(t,dt,g,a,v,spin){
   const f=this.air
   for(let k=0;k<3;k++){f.angles[k]+=v[k]*dt;f.axis[k]+=v[k]*dt}
   // A hit is a push the flight alone does not explain.
   const d=Math.hypot(a[0]-f.base[0],a[1]-f.base[1],a[2]-f.base[2])
   if(d<.4)for(let k=0;k<3;k++)f.base[k]+=(a[k]-f.base[k])*.3
   this.soft=d>TUNE.SOFT_G?this.soft+1:0
   if(d<TUNE.CATCH_G&&this.soft<3)return
   // It hit something: a hand, a bed, the floor. React now, judge in a moment.
   const air=t-f.t0
   if(air<TUNE.MIN_AIR&&Math.max(...f.angles.map(Math.abs))<90){this.phase='hold';this.air=null;this.low=0;this.on('cancel',{});return}
   this.hit={t,peak:g,still:0,fell:0,up:[]}
   this.phase='hit'
   this.on('impact',{g,air,angles:[...f.angles],name:trick(f.angles,this.mirror)})
 }
 hitStep(t,dt,g,v,spin){
   const h=this.hit,f=this.air,since=t-h.t
   // The first readings after the hit still carry the end of the turn.
   // Only the part that carries on the spin of the flight: the catching hand
   // twists the phone too, and that is not the trick.
   if(since<60&&spin>60){
     const n=Math.hypot(...f.axis)
     if(n>30){const u=f.axis.map(x=>x/n),p=(v[0]*u[0]+v[1]*u[1]+v[2]*u[2])*dt;if(p>0)for(let k=0;k<3;k++)f.angles[k]+=p*u[k]}
   }
   h.peak=Math.max(h.peak,g)
   if(g>.8&&g<1.25)h.up.push(this.up)
   h.still=spin<TUNE.STILL_SPIN&&Math.abs(g-1)<TUNE.STILL_G?h.still+dt*1000:0
   h.fell=since>25&&g<TUNE.BOUNCE_G?h.fell+1:0
   if(h.peak>TUNE.HARD_G)return this.verdict(t,'hard')
   if(h.fell>=2)return this.verdict(t,'bounce')
   if(h.still>=TUNE.STILL_MS)return this.verdict(t,'still')
   if(since>=TUNE.SURE_MS)return this.verdict(t,'')
 }
 verdict(t,why){
   const f=this.air,h=this.hit
   const up=h.up.length?h.up.reduce((a,b)=>a+b)/h.up.length:this.up
   const name=trick(f.angles,this.mirror),m=miss(f.angles)
   const turned=Math.max(...f.angles.map(Math.abs))
   if(!why&&up<TUNE.FACE_UP)why='face'
   if(!why&&(m.y>75||m.x>75||m.z>55||(!name&&turned>110)))why='short'
   const data={name,angles:[...f.angles],air:h.t-f.t0,peak:h.peak,flat:f.flat,why,up,after:t-h.t}
   this.phase='hold';this.air=null;this.hit=null;this.low=0;this.coolUntil=t+TUNE.COOL_MS
   this.q=Q.id()
   this.on(why?'fail':'land',data)
 }
}
