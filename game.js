// Game layer: points, combos, levels, colors, trick index, daily quests, streaks.
// Nothing is ever taken away: a fail only ends (and banks) the current combo.
import {trick} from './motion.js'

// Every trick the detector can name, with its worth. Built from the namer itself
// so the index always matches what Billy can actually recognise.
export const catalog=(()=>{
 const seen=new Map(),add=(a)=>{const n=trick(a);if(n&&!seen.has(n))seen.set(n,worth(a))}
 for(const x of [360,720])add([x,0,0])
 for(const z of [180,360,540,720,900,1080])for(const sz of [1,-1])add([0,0,z*sz])
 for(const y of [360,720,1080,1440])for(const sy of [1,-1])for(const z of [0,180,360,540])for(const sz of [1,-1])add([0,y*sy,z*sz])
 return [...seen].map(([name,points])=>({name,points})).sort((a,b)=>a.points-b.points||a.name.localeCompare(b.name))
})()
export function worth([x,y,z]){
 const flips=Math.round(Math.abs(y)/360),spins=Math.round(Math.abs(z)/180),imp=Math.round(Math.abs(x)/360)
 return Math.round((flips*100+spins*60+imp*140+(flips&&spins?80:0))/10)*10||50
}
export const COLORS=[
 ['Billy green','#60ff8a',1],['Ice','#5ee7ff',3],['Bubblegum','#ff6ad5',5],['Amber','#ffbf3f',7],
 ['Ultraviolet','#a77bff',10],['Blood','#ff4040',13],['Ghost','#f4f4f4',16],['Gold','#ffd700',20],['Rainbow','rainbow',25]]
export const COMBO_MS=4500
// Combo multiplier: ×1 for the first trick, half a step more for each one after, up to ×5.
export const MAX_MULT=5
export const comboMult=n=>Math.min(MAX_MULT,1+.5*Math.max(0,n-1))
export const need=l=>Math.round(220*l+40*l*l)       // XP to go from level l to l+1
export function level(xp){let l=1;while(xp>=need(l)){xp-=need(l);l++}return {level:l,into:xp,next:need(l)}}

const today=()=>new Date().toLocaleDateString('en-CA')
function rng(seed){let s=[...seed].reduce((a,c)=>a*31+c.charCodeAt(0)|0,7)||1;return()=>((s=Math.imul(s,48271)%2147483647)&2147483647)/2147483647}

export class Game{
 constructor(memory,save){
   this.m=memory;this.save=save
   memory.xp??=0;memory.book??={};memory.bestCombo??=0;memory.bestScore??=0;memory.airs??=0;memory.color??=0;memory.days??={last:'',count:0}
   this.combo=null
   this.daily()
 }
 get lvl(){return level(this.m.xp)}
 unlocked(){return COLORS.filter(c=>c[2]<=this.lvl.level)}
 // Daily: same three quests for everyone on a given date.
 daily(){
   const d=today()
   if(this.m.days.last!==d){
     const y=new Date(Date.now()-864e5).toLocaleDateString('en-CA')
     this.m.days={last:d,count:this.m.days.last===y?this.m.days.count+1:1}
   }
   if(this.m.quests?.day===d)return
   const r=rng(d),pick=a=>a[Math.floor(r()*a.length)]
   const easy=catalog.filter(t=>t.points<=200)
   const pool=[
     ()=>({id:'count',goal:5+Math.floor(r()*6),text:n=>`Land ${n} tricks`}),
     ()=>{const t=pick(easy);return {id:'trick:'+t.name,goal:1+Math.floor(r()*2),text:n=>`Land ${n>1?n+'× ':'a '}${t.name}`}},
     ()=>({id:'combo',goal:2+Math.floor(r()*3),text:n=>`Chain ${n} tricks in one combo`}),
     ()=>({id:'air',goal:2+Math.floor(r()*3),text:n=>`Catch ${n} big airs`}),
     ()=>({id:'score',goal:500+Math.floor(r()*4)*250,text:n=>`Score ${n} in one combo`}),
     ()=>({id:'new',goal:1,text:()=>'Find a trick you’ve never landed'}),
   ]
   const ids=new Set(),list=[]
   while(list.length<3){const q=pick(pool)();const k=q.id.split(':')[0];if(ids.has(k))continue;ids.add(k);list.push({id:q.id,goal:q.goal,text:q.text(q.goal),have:0,done:false})}
   this.m.quests={day:d,list,bonus:false}
   this.save()
 }
 questText(){return this.m.quests.list}
 bump(id,n=1,set=false){
   const out=[]
   for(const q of this.m.quests.list){
     if(q.done)continue
     if(q.id!==id)continue
     q.have=set?Math.max(q.have,n):q.have+n
     if(q.have>=q.goal){q.have=q.goal;q.done=true;out.push(q)}
   }
   return out
 }
 // A landed trick. Returns everything the screen needs to celebrate.
 land(name,angles){
   this.daily()
   const now=performance.now()
   const base=catalog.find(t=>t.name===name)?.points??worth(angles||[0,0,0])
   if(!this.combo||now-this.combo.at>COMBO_MS)this.combo={n:0,score:0,at:now,names:new Set()}
   const c=this.combo,repeat=c.names.has(name)
   c.n++;c.at=now;c.names.add(name)
   const mult=comboMult(c.n)
   const gain=Math.round(base*(repeat?.5:1)*mult/10)*10
   c.score+=gain
   const before=this.lvl.level,isNew=!this.m.book[name]
   this.m.book[name]=(this.m.book[name]||0)+1
   this.m.total=(this.m.total||0)+1
   const done=[...this.bump('count'),...this.bump('trick:'+name),...this.bump('combo',c.n,true),...this.bump('score',c.score,true),...(isNew?this.bump('new'):[])]
   let xp=gain+done.length*250
   const bonus=!this.m.quests.bonus&&this.m.quests.list.every(q=>q.done)
   if(bonus){this.m.quests.bonus=true;xp+=600}
   this.m.xp+=xp
   const records=[]
   if(c.n>this.m.bestCombo){this.m.bestCombo=c.n;if(c.n>1)records.push('BEST COMBO')}
   if(c.score>this.m.bestScore){this.m.bestScore=c.score;if(c.n>1)records.push('BEST SCORE')}
   const after=this.lvl.level
   const color=COLORS.find(k=>k[2]>before&&k[2]<=after)
   this.save()
   return {gain,mult,combo:c.n,score:c.score,isNew,repeat,levelUp:after>before?after:0,color,done,bonus,records}
 }
 air(ms){
   this.daily()
   this.m.airs++
   const gain=Math.round(Math.min(ms,1500)/10)
   this.m.xp+=gain
   const done=this.bump('air')
   this.m.xp+=done.length*250
   this.save()
   return {gain,done}
 }
 // Fail: the combo ends and is banked, nothing is lost.
 fail(){const c=this.combo;this.combo=null;return c&&c.n>1?c:null}
 mult(){return this.combo&&this.comboLeft()>0?comboMult(this.combo.n):1}
 comboLeft(){return this.combo?Math.max(0,1-(performance.now()-this.combo.at)/COMBO_MS):0}
}
