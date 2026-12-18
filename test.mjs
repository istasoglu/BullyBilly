import {Detector,trick} from './motion.js'
import assert from 'node:assert/strict'
let cases=0
function check(value,expected){assert.deepEqual(value,expected);cases++}
for(const [x,y,z,label] of [[0,360,0,'Heelflip'],[0,-360,0,'Kickflip'],[0,-360,-360,'360 Flip'],[0,360,360,'Laser Flip'],[0,-360,180,'Hardflip'],[360,0,0,'Impossible'],[0,-720,0,'Double Kickflip'],[0,0,180,'Shuvit'],[0,0,-360,'FS 360 Shuvit'],[0,0,360,'360 Shuvit'],[0,180,0,''],[0,0,0,'']])check(trick([x,y,z]),label)
check(trick([0,360,0],-1),'Kickflip')
for(const hz of [30,60,100,120]){
 function run(signal,secs=2.4){
   const events=[],d=new Detector((k,v)=>events.push([k,v.name,!!v.air]))
   for(let i=0;i<secs*hz;i++){const [g,y=0,z=0,x=0,up=1]=signal(i/hz);d.sample(1000*i/hz,g,[x,y,z],0,up)}
   return events.map(e=>e.slice(0,2))
 }
 // spin of `deg` over `len` s with g during spin (centripetal can be > 1)
 const spin=(t,{y=0,z=0,x=0,len=.4,g=1.4})=>t<.2?[1]:t<.2+len?[g,y/len,z/len,x/len]:[1]
 check(run(t=>spin(t,{y:-360})),[['trick','Kickflip']])
 check(run(t=>spin(t,{y:360,g:.1})),[['trick','Heelflip']])
 check(run(t=>spin(t,{y:-360,g:2.5})),[['trick','Kickflip']])
 check(run(t=>spin(t,{x:360})),[['trick','Impossible']])
 check(run(t=>spin(t,{z:180})),[['trick','Shuvit']])
 check(run(t=>spin(t,{z:360})),[['trick','360 Shuvit']])
 check(run(t=>spin(t,{y:-720,len:.6})),[['trick','Double Kickflip']])
 check(run(t=>spin(t,{y:-360,z:-360,len:.5})),[['trick','360 Flip']])
 check(run(t=>spin(t,{y:90})),[])
 check(run(t=>t<.2?[1]:t<.6?[.1]:[1.6]),[['air','']])
 check(run(t=>t<.2?[1]:t<.6?[.1,180*Math.sin(t*40)]:[1]),[['air','']])
 // wobble back and forth (net ~0) is not a trick
 check(run(t=>t<.2||t>1?[1]:[1.2,900*Math.sin((t-.2)*Math.PI*5)]),[])
 check(run(t=>[1]),[])
 check(run(t=>t<.2?[1]:t<.6?[1.4,-900]:[1,0,0,0,-1]),[['drop','']])
}
console.log(cases+' motion checks passed')
