import {Detector,trick} from './motion.js'
import assert from 'node:assert/strict'
let cases=0
function check(value,expected){assert.deepEqual(value,expected);cases++}
for(const [x,y,z,label] of [[0,360,0,'Heelflip'],[0,-360,0,'Kickflip'],[0,-360,-360,'360 Flip'],[0,360,360,'Laser Flip'],[0,-360,180,'Hardflip'],[360,0,0,'Heelflip'],[0,-720,0,'Double Kickflip'],[0,0,180,'Shuvit'],[0,0,-360,'FS 360 Shuvit'],[0,0,360,'360 Shuvit'],[0,180,0,''],[0,0,0,'']])check(trick([x,y,z]),label)
check(trick([0,360,0],-1),'Kickflip')
for(const hz of [30,60,100,120]){
 function run(signal){
   const events=[],d=new Detector((k,v)=>events.push([k,v.name,!!v.air]))
   for(let i=0;i<2.4*hz;i++){
     const row=signal(i/hz)
     if(!row)continue
     const [g,y=0,z=0,up=1,l=0,a=null]=row
     d.sample(1000*i/hz,g,[0,y,z],l,up,a)
   }
   return events
 }
 const flip=(t,{launch=2,flight=.1,catchG=2.3,y=-900,z=0,pose=1,len=.4,a=null}={})=>
   t<.1?[1]:t<.2?[launch]:t<.2+len?[flight,y,z,0,0,a]:t<.26+len?[catchG]:[1,0,0,pose]
 const kick=['trick','Kickflip',false],drop=['drop','',false]
 check(run(t=>flip(t)),[kick])
 check(run(t=>flip(t,{y:900})),[['trick','Heelflip',false]])
 check(run(t=>flip(t,{y:0,z:450})),[['trick','Shuvit',false]])
 check(run(t=>flip(t,{y:0,z:900})),[['trick','360 Shuvit',false]])
 check(run(t=>flip(t,{y:0,z:900,flight:.87,a:[.87,0,0]})),[['trick','360 Shuvit',false]])
 check(run(t=>flip(t,{y:0,z:900,flight:1,a:[0,0,1]})),[])
 check(run(t=>flip(t,{launch:1})),[])
 check(run(t=>flip(t,{catchG:1})),[])
 check(run(t=>flip(t,{pose:-1})),[drop])
 check(run(t=>flip(t,{pose:0})),[drop])
 check(run(t=>flip(t,{pose:null})),[['trick','Kickflip',false]])
 check(run(t=>flip(t,{pose:.5})),[['trick','Kickflip',false]])
 check(run(t=>flip(t,{catchG:6})),[['trick','Kickflip',false]])
 check(run(t=>flip(t,{y:0,len:.2})),[['air','',true]])
 check(run(t=>flip(t,{y:0,len:.42})),[['air','',true]])
 check(run(t=>flip(t,{y:0,len:.55})),[['air','',true]])
 check(run(t=>flip(t,{y:655,len:.55})),[['trick','Heelflip',false]])
 check(run(t=>flip(t,{y:-3600,len:.10})),[])
 check(run(t=>t>.3&&t<.46?null:flip(t)),[])
 check(run(t=>flip(t,{flight:1})),[])
 check(run(t=>flip(t,{flight:.9,a:[.9*Math.sin(t*16),0,.9*Math.cos(t*16)]})),[])
 check(run(t=>flip(t,{flight:.9,a:[0,.9,0]})),[])
 check(run(t=>t>.39&&t<.44?[1]:flip(t)).some(e=>e[0]==='trick'),false)
 check(run(t=>[1,t<.5?-720:0]),[])
 check(run(t=>[1,0,t<.5?360:0]),[])
 check(run(t=>[1+.1*Math.sin(t),25]),[])
 check(run(t=>t<.2?[t<.1?1:2,1800]:flip(t,{y:0})),[['air','',true]])
 check(run(t=>t>.7&&t<1.1?[1,900]:flip(t,{y:0})).some(e=>e[0]==='trick'),false)
 check(run(t=>t>.68&&t<.79?[1,0,0,-1]:flip(t)),[drop])
 check(run(t=>[t<.45&&t%.15<.06?2:1]),[['shake','',false]])
 check(run(t=>[1,0,0,1,t<.45&&t%.15<.06?1:0]),[['shake','',false]])
 check(run(t=>[t<.05?3.5:1]),[['ouch','',false]])
 check(run(t=>t<1.1?flip(t):flip(t-1.1,{y:900})),[kick,['trick','Heelflip',false]])
}
console.log(cases+' motion checks passed')
