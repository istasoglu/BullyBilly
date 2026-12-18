// Replays a recording made with Settings > Record my moves through the motion
// engine, so its timing and verdicts can be checked against real throws.
//   node tools/replay.mjs billy-moves-....csv [--live]
// Prints every event the engine sees now, next to what the phone saw at the
// time of recording, plus how long each catch took to be called.
import {readFileSync} from 'node:fs'
import {Engine,fromDevice} from '../motion.js'
const [file,...flags]=process.argv.slice(2)
if(!file){console.error('usage: node tools/replay.mjs <recording.csv> [--live]');process.exit(1)}
const lines=readFileSync(file,'utf8').split(/\r?\n/)
const meta=Object.fromEntries((lines[1]||'').replace(/^#\s*/,'').split(/\s+(?=\w+=)/).map(p=>{const i=p.indexOf('=');return [p.slice(0,i),p.slice(i+1)]}))
const opts={apple:meta.apple==='1',map:(meta.map||'0 1 2').split(' ').map(Number),signs:(meta.signs||'1 1 1').split(' ').map(Number)}
const was=[],now=[],num=x=>x===''?null:+x
let rows=0,lastLive=0,maxG=0,maxSpin=0
const e=new Engine({mirror:+meta.stance||1,on:(k,d)=>now.push({t:T,k,...d}),live:s=>{
 maxG=Math.max(maxG,s.g);maxSpin=Math.max(maxSpin,s.spin)
 if(flags.includes('--live')&&s.t-lastLive>=50){lastLive=s.t;console.log(`  ${s.t.toFixed(0).padStart(7)} ${s.phase.padEnd(4)} g=${s.g.toFixed(2)} spin=${s.spin.toFixed(0).padStart(4)} up=${s.up.toFixed(2)}${s.name?' '+s.name:''}`)}
}})
let T=0
for(const line of lines){
 if(!line||line.startsWith('# ')||line.startsWith('t,'))continue
 const c=line.split(',')
 if(c[0]==='#ev'){was.push({t:+c[1],k:c[2],name:c[3],why:c[4],g:c[5],air:c[6]});continue}
 T=+c[0];rows++
 const [ax,ay,az,lx,ly,lz,ra,rb,rg]=c.slice(1,10).map(num)
 const s=fromDevice({x:ax,y:ay,z:az},{alpha:ra,beta:rb,gamma:rg},lx==null?null:{x:lx,y:ly,z:lz},opts)
 e.sample(T,s.a,s.v,s.lin)
}
const secs=T/1000
console.log(`${file}: ${rows} readings over ${secs.toFixed(1)} s (${(rows/secs).toFixed(0)} per second), peak ${maxG.toFixed(1)} g, peak spin ${maxSpin.toFixed(0)}°/s`)
const fmt=x=>`${(x.t/1000).toFixed(2).padStart(7)} s  ${x.k.padEnd(8)} ${x.name||''}${x.why?' ('+x.why+')':''}${x.g!=null&&x.g!==''?' g='+(+x.g).toFixed(1):''}${x.air!=null&&x.air!==''?' air='+Math.round(x.air)+'ms':''}${x.angles?' turn='+x.angles.map(Math.round).join('/'):''}`
console.log('\nNow:');for(const x of now.filter(x=>x.k!=='syllable'))console.log(fmt(x))
console.log(`  (${now.filter(x=>x.k==='syllable').length} shake syllables)`)
if(was.length){console.log('\nWhen recorded:');for(const x of was)console.log(fmt(x))}
const calls=[];let hit=null
for(const x of now){if(x.k==='impact')hit=x;if((x.k==='land'||x.k==='fail')&&hit){calls.push(x.t-hit.t);hit=null}}
if(calls.length)console.log(`\nCatch to verdict: ${Math.min(...calls).toFixed(0)}-${Math.max(...calls).toFixed(0)} ms, average ${(calls.reduce((a,b)=>a+b)/calls.length).toFixed(0)} ms`)
console.log(`Landed ${now.filter(x=>x.k==='land').length}, failed ${now.filter(x=>x.k==='fail').length}`)
