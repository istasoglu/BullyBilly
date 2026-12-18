import {Detector,trick} from './motion.js'
import assert from 'node:assert/strict'
let cases=0
function check(value,expected){assert.deepEqual(value,expected);cases++}
for(const [x,y,z,label] of [[0,360,0,'Heelflip'],[0,-360,0,'Kickflip'],[0,-360,-360,'Tre Flip'],[0,360,360,'Laser Flip'],[0,-360,180,'Hardflip'],[360,0,0,'Impossible'],[0,-720,0,'Double Kickflip'],[0,0,180,'Shuvit'],[0,0,-360,'360 Shuvit'],[0,180,0,''],[0,0,0,'']])check(trick([x,y,z]),label)
check(trick([0,360,0],-1),'Kickflip')
for(const hz of [30,60,100,120]){
 function run(signal){
   const events=[],d=new Detector((k,v)=>events.push([k,v.name,!!v.air]))
   d.sample(-1000/hz,1,[0,0,0])
   for(let i=0;i<2*hz;i++){
     const [g,y=0,z=0,up=1,l=0]=signal(i/hz)
     d.sample(1000*i/hz,g,[0,y,z],l,up)
   }
   return events
 }
 check(run(t=>[1,t<.5?-720:0]),[['trick','Kickflip',false]])
 check(run(t=>[t<.45&&t%.15<.06?2:1]),[['shake','',false]])
 check(run(t=>[1,0,0,1,t<.45&&t%.15<.06?1:0]),[['shake','',false]])
 check(run(t=>[t<.05?3.5:1]),[['ouch','',false]])
 check(run(t=>[t<.3?.1:t<.4?6:1]),[['drop','',false]])
 check(run(t=>[t<.2?.1:1]),[])
 check(run(t=>[t<.42?.1:1]),[])
 check(run(t=>[t<.55?.1:1]),[])
 check(run(t=>[t<.55?.1:t<.62?2:1]),[['air','',true]])
 check(run(t=>[t<.55?.1:t<.62?2:1,t<.55?655:0]),[['trick','Heelflip',false]])
 check(run(t=>[1,t<.5?720:0,0,-1]),[['drop','',false]])
 check(run(t=>[1,0,t<.5?360:0,-1]),[['drop','',false]])
 check(run(t=>[1,0,t<.5?360:0]),[['trick','Shuvit',false]])
 check(run(t=>[1+.1*Math.sin(t),25]),[])
 check(run(t=>[1,t<.45?-800:t>1&&t<1.46?800:0]),[['trick','Kickflip',false],['trick','Heelflip',false]])
}
console.log(cases+' motion checks passed')
