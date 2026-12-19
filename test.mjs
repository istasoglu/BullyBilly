// node test.mjs: the motion engine on made-up but physical throws, at the
// sensor rates real phones use, plus the trick namer and the game rules.
import {Engine,trick,miss,fromDevice,Q,TUNE} from './motion.js'
import {Game,comboMult,catalog} from './game.js'
import assert from 'node:assert/strict'
let cases=0
const check=(v,e,l='')=>{assert.deepEqual(v,e,l);cases++}
const ok=(v,l='')=>{assert.ok(v,l);cases++}

// ---- names ----
for(const [x,y,z,label] of [[0,360,0,'Heelflip'],[0,-360,0,'Kickflip'],[0,-360,-360,'360 Flip'],[0,360,360,'Laser Flip'],[0,-360,180,'Hardflip'],[360,0,0,'Impossible'],[0,-720,0,'Double Kickflip'],[0,0,180,'Shuvit'],[0,0,-180,'FS Shuvit'],[0,0,360,'360 Shuvit'],[0,0,-1080,'FS 1080 Shuvit'],[0,-1080,0,'Triple Kickflip'],[0,180,0,''],[0,0,0,'']])check(trick([x,y,z]),label,label)
check(trick([0,360,0],-1),'Kickflip','goofy')
check(miss([0,-350,0]).y,10);check(miss([0,-220,0]).y,140);check(miss([0,0,170]).z,10);check(miss([0,0,90]).z,0)

// ---- raw readings ----
const r=fromDevice({x:0,y:0,z:-9.80665},{alpha:10,beta:20,gamma:30},{x:0,y:0,z:0},{apple:true})
check(r.a,[-0,-0,1]);check(r.v,[10,20,30]);check(r.lin,0)
check(fromDevice({x:0,y:0,z:9.80665},{alpha:1,beta:2,gamma:3},null,{map:[2,0,1],signs:[1,-1,1]}).v,[3,-1,2])
check(fromDevice({x:0,y:0,z:9.80665},{alpha:1,beta:2,gamma:3},{x:null}).lin,null)

// ---- board on screen ----
let q=Q.id();for(let i=0;i<60;i++)q=Q.turn(q,[0,360,0],1/60)
ok(Math.abs(Math.abs(q[0])-1)<1e-6,'a full turn comes back round')
q=Q.id();for(let i=0;i<30;i++)q=Q.turn(q,[0,360,0],1/60)
ok(Math.abs(q[0])<1e-6&&Math.abs(Math.abs(q[2])-1)<1e-6,'half a flip is upside down')
q=Q.home([0,0,1,0],.5);ok(q[0]>0,'eases home')

// ---- made-up physics ----
// Each piece is [seconds, reading(time in piece) -> {a, v}]. Gravity points
// out of the screen when it lies screen up: a=[0,0,1] g.
const wob=(t,k=1)=>({a:[.02*k*Math.sin(t*37),.03*k*Math.cos(t*29),1+.05*k*Math.sin(t*41)],v:[8*k*Math.sin(t*23),6*k*Math.cos(t*31),5*k*Math.sin(t*17)]})
const hold=(s=.5)=>[s,wob]
const push=(s=.12,g=2.2,v=[0,0,0])=>[s,t=>({a:[0,0,g],v:v.map(x=>x*Math.min(1,t/s))})]
// In the air nothing presses on the sensor, except a fast spin pressing it outward a little.
const fly=(s,turn=[0,0,0])=>[s,()=>{const v=turn.map(x=>x/s);return {a:[0,0,Math.min(.5,Math.hypot(...v)/3000)],v}}]
const catchIt=(g=2,up=1)=>[.05,t=>({a:[0,0,up*g],v:[25,-15,10]})]
const after=(up=1,s=.5)=>[s,t=>{const w=wob(t);return {a:[w.a[0],w.a[1],up*w.a[2]],v:w.v}}]
const rest=(up=1,s=.6)=>[s,()=>({a:[0,0,up],v:[0,0,0]})]
const shake=(s=2,hz=7)=>[s,t=>({a:[0,0,1+1.25*Math.sin(t*hz*2*Math.PI)],v:[40*Math.sin(t*hz*2*Math.PI),0,30*Math.cos(t*hz*2*Math.PI)]})]
function run(pieces,hz,{mirror=1,events:keep}={}){
 const out=[],lives=[],e=new Engine({mirror,on:(k,d)=>out.push({k,...d,at:T}),live:s=>lives.push(s)})
 let T=0;const dt=1000/hz
 for(const [secs,f] of pieces){const n=Math.round(secs*hz);for(let i=0;i<n;i++){const s=f(i/hz);e.sample(T,s.a,s.v);T+=dt}}
 return {events:out.filter(x=>x.k!=='syllable'&&x.k!=='cancel'),all:out,lives}
}
const kinds=r=>r.events.map(x=>x.k==='land'?'land:'+x.name:x.k==='fail'?'fail:'+x.why:x.k)

for(const hz of [50,60,100,200]){
 const L='@'+hz
 // A kickflip: flick up, it turns once along its length, caught screen up.
 let r=run([hold(),push(.12,2.2,[0,-800,0]),fly(.42,[0,-340,0]),catchIt(),after()],hz)
 check(kinds(r),['takeoff','impact','land:Kickflip'],'kickflip'+L)
 const tk=r.events[0],im=r.events[1],ld=r.events[2]
 ok(tk.at-((.5+.12)*1000)<=TUNE.TAKEOFF_MS+2*1000/hz,'pip right after release'+L)
 ok(Math.abs(im.at-(.5+.12+.42)*1000)<=1000/hz+1,'impact on the very reading of the catch'+L)
 ok(ld.at-im.at<=TUNE.SURE_MS+1000/hz,'trick called within '+TUNE.SURE_MS+' ms of the catch'+L)
 ok(r.lives.some(s=>s.phase==='air'&&s.name==='Kickflip'),'name shows up while still in the air'+L)
 ok(r.lives.filter(s=>s.phase==='air').every(s=>s.q&&s.angles),'live turn every reading'+L)
 check(run([hold(),push(),fly(.42,[0,-360,0]),catchIt(),after()],hz,{mirror:-1}).events.at(-1).name,'Heelflip','goofy'+L)
 // More tricks
 for(const [turn,name,len] of [[[0,360,0],'Heelflip',.4],[[0,0,180],'Shuvit',.35],[[0,0,-360],'FS 360 Shuvit',.45],[[0,-720,0],'Double Kickflip',.6],[[0,-360,-360],'360 Flip',.55],[[340,0,0],'Impossible',.45],[[0,0,540],'540 Shuvit',.55]])
   check(kinds(run([hold(),push(),fly(len,turn),catchIt(),after()],hz)).at(-1),'land:'+name,name+L)
 // Plain toss caught: no trick, still a landing.
 r=run([hold(),push(),fly(.4),catchIt(),after()],hz)
 check(kinds(r),['takeoff','impact','land:'],'toss'+L)
 // Half a flip: caught upside down.
 check(kinds(run([hold(),push(),fly(.4,[0,-180,0]),catchIt(2,-1),after(-1)],hz)).at(-1),'fail:face','half flip'+L)
 // Three quarters of a shuvit: not all the way round.
 check(kinds(run([hold(),push(),fly(.4,[0,0,270]),catchIt(),after()],hz)).at(-1),'fail:short','short shuvit'+L)
 // Dropped onto a bed: hits, bounces, lies still.
 r=run([hold(),push(1/hz*3,1.3),fly(.45,[0,-120,0]),[.04,()=>({a:[0,0,2.6],v:[60,0,0]})],[.06,()=>({a:[0,0,.2],v:[30,0,0]})],[.05,()=>({a:[0,0,1.6],v:[10,0,0]})],rest()],hz)
 check(kinds(r),['takeoff','impact','fail:bounce'],'bed bounce'+L)
 ok(r.events[2].at-r.events[1].at<=120,'bed fail is quick'+L)
 // Soft bed, no bounce: sinks in and lies still.
 r=run([hold(),push(),fly(.45,[0,-360,0]),[.04,()=>({a:[0,0,1.8],v:[20,0,0]})],rest()],hz)
 check(kinds(r),['takeoff','impact','fail:still'],'soft bed'+L)
 // Floor: one huge spike.
 check(kinds(run([hold(),push(),fly(.5,[0,-360,0]),[.02,()=>({a:[0,0,9],v:[0,0,0]})],rest()],hz)).at(-1),'fail:hard','floor'+L)
 // Slipped out of the hand, no throw: still a fail when it hits.
 check(kinds(run([hold(),fly(.35),[.03,()=>({a:[0,0,3],v:[90,40,0]})],[.05,()=>({a:[0,0,.1],v:[30,0,0]})],rest()],hz)),['takeoff','impact','fail:bounce'],'slip'+L)
 // Shaking: babbles, never counts as a throw.
 r=run([hold(),shake(2,7),hold()],hz)
 check(r.events,[],'shake is not a throw'+L)
 ok(r.all.filter(x=>x.k==='syllable').length>=10,'shake babbles'+L)
 ok(r.lives.some(s=>s.energy>.5),'shake energy is live'+L)
 // Slow shake with bigger strokes.
 // (the first stroke of a slow shake may pip, but nothing is judged)
 check(run([hold(),shake(2,4),hold()],hz).events.filter(x=>x.k!=='takeoff'),[],'slow shake'+L)
 // Just holding, walking around, putting it down: nothing.
 check(run([hold(2),rest(1,1),hold(1)],hz).events,[],'quiet'+L)
 // Picking it up after a drop does not make a trick.
 r=run([hold(),push(),fly(.4,[0,-360,0]),catchIt(),after(),[.4,t=>({a:[0,.3,1.4],v:[0,-500,0]})],hold()],hz)
 check(kinds(r),['takeoff','impact','land:Kickflip'],'pick up after'+L)
 // Two throws in a row both count.
 r=run([hold(),push(),fly(.42,[0,-360,0]),catchIt(),after(.8),push(),fly(.36,[0,0,180]),catchIt(),after()],hz)
 check(kinds(r),['takeoff','impact','land:Kickflip','takeoff','impact','land:Shuvit'],'combo'+L)
 // Started tilted: still read, but flagged so Billy can say how to start.
 r=run([[.6,()=>({a:[0,.9,.3],v:[0,0,0]})],push(),fly(.4,[0,0,180]),catchIt(),after()],hz)
 check(r.events[0].flat,false,'tilted start'+L)
}

// ---- a real recording from an iPhone: three fast flips, a drop that bounced, a hard shake ----
{
 const {readFileSync}=await import('node:fs')
 const lines=readFileSync(new URL('./tools/fixtures/flips-and-shake.csv',import.meta.url),'utf8').split(/\r?\n/)
 const opts={apple:true,map:[0,1,2],signs:[1,1,1]},num=x=>x===''?null:+x,ev=[]
 const e=new Engine({on:(k,d)=>ev.push({t:T,k,...d})});let T=0
 for(const line of lines){
   if(!line||line.startsWith('#')||line.startsWith('t,'))continue
   const c=line.split(','),[ax,ay,az,lx,ly,lz,ra,rb,rg]=c.slice(1,10).map(num);T=+c[0]
   const s=fromDevice({x:ax,y:ay,z:az},{alpha:ra,beta:rb,gamma:rg},lx==null?null:{x:lx,y:ly,z:lz},opts)
   e.sample(T,s.a,s.v,s.lin)
 }
 const judged=ev.filter(x=>x.k==='land'||x.k==='fail')
 check(judged.filter(x=>x.t<5200).map(x=>x.k+':'+x.name),['land:Heelflip','land:Heelflip','land:Heelflip'],'real flips')
 check(judged.filter(x=>x.t>35000&&x.t<37500).map(x=>x.k+':'+x.why),['fail:bounce'],'real bed drop')
 check(ev.filter(x=>x.t>43000&&x.k!=='syllable').length,0,'real shake has no throws')
 ok(ev.filter(x=>x.t>43000&&x.k==='syllable').length>=40,'real shake babbles on every stroke')
 const takeoffs=ev.filter(x=>x.k==='takeoff'&&x.t<5200).map(x=>x.t),impacts=ev.filter(x=>x.k==='impact'&&x.t<5200).map(x=>x.t)
 ok(takeoffs.every((t,i)=>impacts[i]-t>=80),'real flips pip before the catch')
}

// ---- two firm hits on the back of an upright phone: Billy burps; light taps don't ----
for(const hz of [60,100]){
 const burps=(taps,amp=.7)=>{let n=0;const e=new Engine({on:k=>{if(k==='burp')n++}});const dt=1000/hz
   for(let t=0;t<3000;t+=dt){const hit=taps.some(x=>t>=x&&t<x+dt);e.sample(t,[0,.98,.15+(hit?amp:0)],[1,-2,1])}
   return n}
 check(burps([1000,1250]),1,'double tap burps @'+hz)
 check(burps([1000]),0,'one tap does not @'+hz)
 check(burps([1000,1250],.3),0,'light double tap does not @'+hz)
 check(burps([1000,1900]),0,'taps too far apart @'+hz)
 // Flat on the table, a tap is not a burp.
 let n=0;const e=new Engine({on:k=>{if(k==='burp')n++}})
 for(let t=0;t<3000;t+=1000/hz){const hit=[1000,1250].some(x=>t>=x&&t<x+1000/hz);e.sample(t,[0,.1,.99+(hit?.7:0)],[0,0,0])}
 check(n,0,'flat taps do not burp @'+hz)
}

// ---- game ----
check([1,2,3,4,9,20].map(comboMult),[1,1.5,2,2.5,5,5])
const mem={},g=new Game(mem,()=>{})
let a=g.land('Kickflip',[0,-360,0]);check([a.mult,a.combo,a.isNew],[1,1,true])
a=g.land('Shuvit',[0,0,180]);check([a.mult,a.combo],[1.5,2])
a=g.land('Kickflip',[0,-360,0]);check([a.mult,a.repeat],[2,true])
check(g.fail()?.n,3);check(g.mult(),1)
ok(catalog.length>20&&catalog.every(t=>t.points>0),'index')
console.log(cases+' checks passed')
