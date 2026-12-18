import {Detector,trick} from './motion.js'
import assert from 'node:assert/strict'
let cases=0
function check(value,expected,label=''){assert.deepEqual(value,expected,label);cases++}
for(const [x,y,z,label] of [[0,360,0,'Heelflip'],[0,-360,0,'Kickflip'],[0,-360,-360,'360 Flip'],[0,360,360,'Laser Flip'],[0,-360,180,'Hardflip'],[360,0,0,'Impossible'],[0,-720,0,'Double Kickflip'],[0,0,180,'Shuvit'],[0,0,-360,'FS 360 Shuvit'],[0,0,360,'360 Shuvit'],[0,180,0,''],[0,0,0,'']])check(trick([x,y,z]),label)
check(trick([0,360,0],-1),'Kickflip')
// A hand is never perfectly still: small wobble in g and turn.
const hand=t=>[1+.06*Math.sin(t*41),9*Math.sin(t*23),6*Math.cos(t*31),4*Math.sin(t*17)]
// Lying on a table or the floor: exactly 1 g, no turn.
const rest=()=>[1,0,0,0]
for(const hz of [30,60,100,120]){
 function run(signal,secs=2.4,{live}={}){
   const events=[],d=new Detector((k,v)=>events.push([k,v.name,!!v.air]))
   if(live)d.live=live
   for(let i=0;i<secs*hz;i++){const [g,y=0,z=0,x=0,up=1,lin=0]=signal(i/hz);d.sample(1000*i/hz,g,[x,y,z],lin,up)}
   return events.map(e=>e.slice(0,2))
 }
 // spin of `deg` over `len` s with g during spin (centripetal can be > 1), caught in a hand
 const spin=(t,{y=0,z=0,x=0,len=.4,g=1.4})=>t<.2?hand(t):t<.2+len?[g,y/len,z/len,x/len]:hand(t)
 check(run(t=>spin(t,{y:-360})),[['trick','Kickflip']],'kickflip '+hz)
 check(run(t=>spin(t,{y:360,g:.1})),[['trick','Heelflip']],'heelflip in the air '+hz)
 check(run(t=>spin(t,{y:-360,g:2.5})),[['trick','Kickflip']])
 check(run(t=>spin(t,{x:360})),[['trick','Impossible']])
 check(run(t=>spin(t,{z:180})),[['trick','Shuvit']])
 check(run(t=>spin(t,{z:360})),[['trick','360 Shuvit']])
 check(run(t=>spin(t,{y:-720,len:.6})),[['trick','Double Kickflip']])
 check(run(t=>spin(t,{y:-360,z:-360,len:.5})),[['trick','360 Flip']])
 check(run(t=>spin(t,{y:90})),[])
 // plain toss, caught
 check(run(t=>t<.2?hand(t):t<.6?[.1]:hand(t)),[['air','']],'toss '+hz)
 check(run(t=>t<.2?hand(t):t<.6?[.1,180*Math.sin(t*40)]:hand(t)),[['air','']])
 // wobble back and forth (net ~0) is not a trick
 check(run(t=>t<.2||t>1?hand(t):[1.2,900*Math.sin((t-.2)*Math.PI*5)]),[])
 check(run(t=>hand(t)),[])
 check(run(()=>rest()),[])
 // landed face down
 check(run(t=>t<.2?hand(t):t<.6?[1.4,-900]:[...hand(t),-1]),[['drop','']])

 // ---- drops are fails ----
 // Dropped from the hand: free fall, a hit on the floor, then lying still.
 check(run(t=>t<.3?hand(t):t<.7?[.02]:t<.74?[7]:rest()),[['drop','']],'drop on floor '+hz)
 // Dropped on a bed: soft hit, a bounce, then still.
 check(run(t=>t<.3?hand(t):t<.65?[.03]:t<.72?[2.2]:t<.8?[.1]:t<.86?[1.5]:rest()),[['drop','']],'drop on bed '+hz)
 // Dropped onto a soft sofa with no bounce and no big hit: lying still says it all.
 check(run(t=>t<.3?hand(t):t<.65?[.03]:t<.75?[1.6]:rest()),[['drop','']],'drop on sofa '+hz)
 // Kickflip thrown but missed: it keeps flipping all the way down to the floor.
 // Before, the extra turn made it a "Double Kickflip"; now it's a drop.
 check(run(t=>t<.2?hand(t):t<.95?[.1,-960]:t<.99?[8]:rest(),3),[['drop','']],'missed kickflip '+hz)
 // Missed, landed, then picked up off the floor and turned over: still just one drop.
 check(run(t=>t<.2?hand(t):t<.95?[.1,-960]:t<.99?[8]:t<2?rest():t<2.5?[1.2,-500,0,200]:hand(t),3.4),[['drop','']],'missed then picked up '+hz)
 // Picked up off the table with a big turn: handling, not a trick.
 check(run(t=>t<1?rest():t<1.5?[1.15,-760]:hand(t),2.4),[],'pick up '+hz)
 // Put down gently on the table after a flip in the hand is fine (no bang, no fall).
 check(run(t=>t<.2?hand(t):t<.4?[1.2,-300]:rest()),[],'set down '+hz)

 // ---- live voice ----
 // Thrown up: a push, then 0.6 s in the air, then caught.
 const states=[]
 run(t=>t<.3?hand(t):t<.45?[2.6]:t<1.05?[.05]:hand(t),2,{live:s=>states.push(s)})
 // The voice starts within a couple of samples of leaving the hand.
 assert.ok(states.findIndex(s=>s.mode==='air')/hz<=.45+.02+2/hz,'air voice starts fast '+states.findIndex(s=>s.mode==='air')/hz)
 cases++
 const air=states.filter(s=>s.mode==='air')
 assert.ok(air.length>=hz*.45,'air voice runs the whole flight '+hz)
 const top=Math.max(...air.map(s=>s.h))
 assert.ok(top>.15&&top<1.2,'height estimate '+top)
 assert.ok(air[0].vz>0&&air.at(-1).vz<0,'goes up then comes down')
 const runs=states.map(s=>s.mode).join(',').split(/,?idle,?/).filter(Boolean)
 assert.ok(runs.filter(r=>r.includes('air')).length===1,'one unbroken voice, not repeated screams')
 cases+=4
 // Shaking: live babble that follows the shake, with a syllable per jolt.
 const shake=[]
 run(t=>t<.3||t>1.5?hand(t):[1+1.4*Math.abs(Math.sin(t*Math.PI*6)),20,0,0,1,1.4*Math.abs(Math.sin(t*Math.PI*6))],2,{live:s=>shake.push(s)})
 const babble=shake.filter(s=>s.mode==='babble')
 // First syllable on the first jolt, not after a wind-up.
 assert.ok(shake.findIndex(s=>s.mode==='babble'&&s.syllable)/hz<=.3+.1+1/hz,'babble starts on the first jolt '+shake.findIndex(s=>s.mode==='babble')/hz)
 cases++
 assert.ok(babble.length>=hz*.8,'babbles while shaking '+babble.length)
 assert.ok(babble.filter(s=>s.syllable).length>=5,'syllables follow the shake '+babble.filter(s=>s.syllable).length)
 assert.ok(shake.slice(-Math.round(hz*.35)).every(s=>s.mode!=='babble'),'stops when the shake stops')
 cases+=3
 // ---- takeoff, live turn, screen-up start ----
 function launch(signal,secs=2.4){
   const cues=[],live=[],sent=[]
   const d=new Detector((k,v)=>sent.push([k,v.name,v.flat]),(k,v)=>cues.push([k,v,d.last]))
   d.live=s=>live.push(s)
   for(let i=0;i<secs*hz;i++){const [g,y=0,z=0,x=0,up=1,lin=0]=signal(i/hz);d.sample(1000*i/hz,g,[x,y,z],lin,up)}
   return {cues,live,sent}
 }
 // A kickflip thrown screen up: one takeoff pip right away, the screen turns with it.
 {
   const {cues,live,sent}=launch(t=>t<.3?hand(t):t<.7?[.1,-900]:hand(t))
   const offs=cues.filter(c=>c[0]==='takeoff')
   check(offs.length,1,'one takeoff per throw '+hz)
   assert.ok(offs[0][2]-300<=60+1000/hz,'takeoff pip comes fast '+(offs[0][2]-300));cases++
   check(offs[0][1],'flat','started screen up '+hz)
   check(sent,[['trick','Kickflip',true]],'kickflip reports screen-up start '+hz)
   const turns=live.filter(s=>s.turn).map(s=>s.turn[1])
   assert.ok(turns.length>=hz*.2&&Math.min(...turns)<-250,'screen turns with the flip '+Math.min(...turns));cases++
   assert.ok(turns.every((v,i)=>!i||v<=turns[i-1]+1),'turn only goes one way');cases++
 }
 // Thrown with the screen facing sideways: the game can say "start screen up".
 {
   const {cues,sent}=launch(t=>t<.3?[...hand(t),0]:t<.7?[.1,-900,0,0,0]:[...hand(t),0])
   check(cues.filter(c=>c[0]==='takeoff').map(c=>c[1]),['tilted'],'tilted start '+hz)
   check(sent.map(x=>x[2]),[false],'reports tilted start '+hz)
 }
 // Two throws in a row each get their own pip, even when the first scored nothing.
 {
   const {cues}=launch(t=>t<.3?hand(t):t<.7?[.1]:t<1.5?hand(t):t<1.9?[.1,-900]:hand(t),3)
   check(cues.filter(c=>c[0]==='takeoff').length,2,'a pip for every throw '+hz)
 }
 // Lying on a table, knocked or shaken in the hand: no pip.
 check(launch(()=>rest()).cues.filter(c=>c[0]==='takeoff').length,0)
 check(launch(t=>hand(t)).cues.filter(c=>c[0]==='takeoff').length,0)
}
console.log(cases+' motion checks passed')
