import {Detector,trick} from './motion.js'
import assert from 'node:assert/strict'
for(const [x,y,z,label] of [[0,360,0,'Heelflip'],[0,-360,0,'Kickflip'],[0,-360,-360,'Tre Flip'],[0,360,360,'Laser Flip'],[0,-360,180,'Hardflip'],[360,0,0,'Impossible'],[0,-720,0,'Double Kickflip'],[0,0,180,'FS Pop Shove-it'],[0,0,-360,'BS 360 Shove-it'],[0,0,0,'']])assert.equal(trick([x,y,z]),label)
for(const hz of [30,60,100]){
 for(const [expected,signal] of [
 ['trick',t=>[1,t<.5?-720:0]],['shake',t=>[t<.45&&t%.15<.06?2:1,0]],
 ['ouch',t=>[t<.05?3:1,0]],['drop',t=>[t<.3?.1:t<.4?6:1,0]],
 ['trick',t=>[t<.3?.1:1,0]],['',t=>[1+.1*Math.sin(t),25]]]){
  const events=[],d=new Detector((k,v)=>{if(k!=='fly')events.push([k,v])})
  d.sample(-1000/hz,1,[0,0,0])
  for(let i=0;i<2*hz;i++){const [g,y]=signal(i/hz);d.sample(1000*i/hz,g,[0,y,0])}
  assert.equal(events.map(x=>x[0]).join(),expected)
  if(events[0]?.[1].air)assert.ok(Math.abs(events[0][1].air-300)<40)
 }
}
console.log('28 motion cases passed')
const result=[]
const sensor=new Detector(k=>result.push(k))
for(let i=0;i<90;i++)sensor.sample(i*16,1,[0,0,0],i<30&&i%10<4?.8:0)
assert.deepEqual(result,['shake'])
console.log('Lateral shake passed')
