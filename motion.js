export function trick([x,y,z],mirror=1){
 const n=Math.round(Math.abs(y)/360), s=Math.round(Math.abs(z)/180), h=y*mirror>0
 const f=h?'Heelflip':'Kickflip', front=z*mirror>0
 const multi=k=>['','','Double ','Triple ','Quad '][k]??k+'× '
 if(Math.abs(x)>285 && Math.abs(x)>Math.max(Math.abs(y),Math.abs(z)))return multi(Math.round(Math.abs(x)/360))+(x>0?'Impossible':'Front Flip')
 if(n && Math.abs(y)>285){
   if(s && Math.abs(z)>135){
     if(n===1 && s===1)return h?(front?'Varial Heelflip':'Inward Heelflip'):(front?'Hardflip':'Varial Kickflip')
     if(n===1 && s===2)return h?(front?'Laser Flip':'360 Inward Heel'):(front?'360 Hardflip':'Tre Flip')
     return (front?'FS ':'BS ')+s*180+' '+multi(n)+f
   }
   return multi(n)+f
 }
 if(s && Math.abs(z)>145)return (s===1?'':s*180+' ')+'Shuvit'
 return ''
}
export class Detector{
 constructor(send){this.send=send;this.mirror=1;this.sensitivity=1;this.reset()}
 reset(){this.last=null;this.run=null;this.until=0;this.pulses=[];this.high=false;this.low=null;this.speed=0}
 sample(t,g,v,linear=0,up=null){
   if(this.last!==null&&(t-this.last>150||t<this.last))this.reset()
   const dt=this.last===null?0:(t-this.last)/1000;this.last=t
   if(t<this.until)return
   const raw=Math.hypot(...v), shock=g*this.sensitivity
   this.speed+=(raw-this.speed)*(1-Math.exp(-dt/.032))
   const pulse=Math.max(shock,linear*this.sensitivity*2.15)
   this.pulses=this.pulses.filter(p=>t-p<720)
   if(pulse>1.92&&!this.high){
     this.high=true
     if(!this.pulses.length||t-this.pulses.at(-1)>85)this.pulses.push(t)
   }
   if(pulse<1.38)this.high=false
   if(g<.24)this.low??=t
   if(!this.run&&(this.speed>155||g<.24||shock>2.95||this.pulses.length>=3))
     this.run={start:t,active:t,a:[0,0,0],peak:0,lowTime:0,landing:0,down:0,stable:0,rot:0}
   const r=this.run;if(!r)return
   r.a=r.a.map((a,i)=>a+(Math.abs(v[i])>12?v[i]*dt:0))
   r.rot+=raw*dt
   r.peak=Math.max(g,r.peak)
   if(this.low!==null&&g>=.31){
     r.lowTime=Math.max(r.lowTime,t-this.low);this.low=null
   }
   if(r.lowTime)r.landing=Math.max(r.landing,g)
   const moving=this.speed>88||this.low!==null||shock>1.65||linear>1
   if(moving){r.active=t;r.down=r.stable=0}
   else if(up!==null&&g>.68&&g<1.35){
     r.stable++;if(up<-.42)r.down++
   }
   const shake=this.pulses.length>=3&&r.lowTime<100&&r.rot<250&&Math.max(...r.a.map(Math.abs))<105
   if(t-r.start>3000){this.reset();return}
   if(!shake&&t-r.active<105)return
   const name=trick(r.a,this.mirror)
   const down=r.stable?r.down>r.stable/2:up!==null&&up<-.42
   const air=!name&&r.rot<110&&r.lowTime>=450&&r.landing>=1.55?r.lowTime:0
   const drop=(r.lowTime>=100&&r.landing>5.5)||r.peak>7
   let kind=''
   if(drop||(down&&(name||air||r.peak>3)))kind='drop'
   else if(shake)kind='shake'
   else if(name)kind='trick'
   else if(air)kind='air'
   else if(r.peak*this.sensitivity>2.95)kind='ouch'
   this.run=null;this.low=null;this.speed=0
   if(kind){
     this.until=t+(kind==='shake'?850:240);this.pulses=[];this.high=false
     this.send(kind,{name:kind==='trick'?name:'',air:kind==='air'?air:0,peak:r.peak})
   }
 }
}
