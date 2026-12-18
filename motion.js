export function trick([x,y,z],air=false,mirror=1){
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
 if(s && Math.abs(z)>135)return (front?'FS ':'BS ')+(s===1?'Pop Shove-it':s*180+' Shove-it')
 if(Math.abs(y)>145)return 'Half '+f
 if(Math.abs(x)>145)return 'Half Impossible'
 return air?'Ollie':''
}
export class Detector{
 constructor(send){this.send=send;this.mirror=1;this.sensitivity=1;this.reset()}
 reset(){this.last=null;this.run=null;this.until=0;this.pulses=[];this.high=false;this.low=null}
 sample(t,g,v,linear=0){
   if(this.last!==null && (t-this.last>180||t<this.last))this.reset()
   const dt=this.last===null?0:(t-this.last)/1000;this.last=t
   if(t<this.until)return
   const speed=Math.hypot(...v), shock=g*this.sensitivity
   if(g<.38){this.low??=t}else if(!this.run)this.low=null
   const pulse=Math.max(shock,linear*this.sensitivity*2.7)
   if(pulse>1.65&&!this.high){
     this.high=true;this.pulses=this.pulses.filter(p=>t-p<850);this.pulses.push(t)
   }
   if(pulse<1.27)this.high=false
   if(!this.run&&(speed>100||g<.38||shock>2.25||this.pulses.length>=3))
     this.run={start:t,active:t,a:[0,0,0],peak:0,air:0,landing:0}
   const r=this.run;if(!r)return
   r.a=r.a.map((a,i)=>a+v[i]*dt)
   r.peak=Math.max(g,r.peak)
   if(this.low!==null){
     if(t-this.low>=75){r.air=Math.max(r.air,t-this.low);if(!r.flying){this.send('fly');r.flying=true}}
     if(g>=.38)this.low=null
   }
   if(r.air&&g>=.38)r.landing=Math.max(r.landing,g)
   if(speed>65||g<.38||shock>1.65)r.active=t
   const shake=this.pulses.length>=3&&!r.air&&Math.max(...r.a.map(Math.abs))<125
   if(!shake&&t-r.active<240&&t-r.start<2600)return
   const name=trick(r.a,!!r.air,this.mirror)
   const kind=shake?'shake':r.landing>4.5?'drop':name?'trick':r.peak*this.sensitivity>2.25?'ouch':''
   this.run=null;this.low=null
   if(kind){this.until=t+480;this.pulses=[];this.high=false;this.send(kind,{name,air:r.air,peak:r.peak})}
 }
}

