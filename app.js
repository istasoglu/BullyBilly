// Bully Billy: the phone is the board. Flick it up, spin it, catch it.
// motion.js reads the sensors, sound.js is Billy's voice, game.js keeps score.
import {Engine,fromDevice,axes,TUNE,Q} from './motion.js'
import {makeSound} from './sound.js'
import {Game,catalog,COLORS,MAX_MULT} from './game.js'
const $=s=>document.querySelector(s)
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
const android=window.BillyAndroid
if(android)$('#getApp')?.remove()

// ---- memory (same key as before, so levels and tricks carry over) ----
let memory={total:0,best:0,book:{},combo:0,mute:false,haptics:true}
try{Object.assign(memory,JSON.parse(localStorage.pip3))}catch{}
function save(){try{localStorage.pip3=JSON.stringify(memory)}catch{}}
const game=new Game(memory,save)
const sound=makeSound({muted:()=>memory.mute})

// ---- vibration ----
// Android: the app's own vibrator, or the browser's. iPhone Safari has no
// vibration at all; on iOS 18 and later a hidden switch control gives a small
// tap when it flips, which is the closest a web page can get (best effort).
const iosTap=(()=>{
 if(!apple||navigator.vibrate)return null
 const l=document.createElement('label'),i=document.createElement('input')
 l.setAttribute('aria-hidden','true');l.style.cssText='position:fixed;left:-9px;top:-9px;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none'
 i.type='checkbox';i.setAttribute('switch','');i.tabIndex=-1;l.append(i);document.body.append(l);return l
})()
function buzz(pattern,amp=255){
 if(memory.haptics===false||document.hidden)return
 const seq=(Array.isArray(pattern)?pattern:[pattern]).map(n=>Math.max(1,Math.round(n)))
 if(android){let at=0;seq.forEach((ms,i)=>{if(i%2===0){const when=at;setTimeout(()=>{try{android.vibrate(ms,amp)}catch{}},when)}at+=ms});return}
 if(navigator.vibrate){try{navigator.vibrate(seq)}catch{}return}
 // iPhone browsers have no vibration for websites. The only tick they give is
 // the one a switch makes when a finger taps it, so tricks can't buzz there.
}
// A tick for a real tap on iPhone (iOS 18 and later, with System Haptics on).
function tapTick(){if(iosTap&&memory.haptics!==false)try{iosTap.click()}catch{}}
addEventListener('pointerup',e=>{if(e.target?.closest?.('button'))tapTick()},{capture:true})

// ---- Billy: a box with a screen, on two legs ----
// Billy's faces are blocky pixel art, like letters on an old monitor (16 x 11 cells).
// Willy, his evil brother, wears the same body with angry pixel brows and a square grin.
const EYES=['................','................','....##....##....','....##....##....','................','................']
const SMILE=['..##........##..','...##......##...','....########....','................','................']
const PIX={
 '(:':[...EYES,...SMILE],
 '(;':['................','................','....##..........','....##...####...','................','................',...SMILE],
 'O:':[...EYES,'......####......','.....#....#.....','.....#....#.....','......####......','................'],
 '0:':['................','....##....##....','....##....##....','................','................','......####......','.....#....#.....','.....#....#.....','.....#....#.....','......####......','................'],
 'D:':[...EYES,'....########....','....########....','.....######.....','......####......','................'],
 'B)':['................','................','..############..','..#####..#####..','...###....###...','................',...SMILE],
 'X(':['................','...#.#....#.#...','....#......#....','...#.#....#.#...','................','................','....########....','...##......##...','..##........##..','................','................']}
const BROWS=['.##..........##.','...##......##...','.....#....#.....']
const GRIN=['..##........##..','..############..','...##########...','................','................']
const WILLY={
 '(:':[...BROWS,'....##....##....','....##....##....','................',...GRIN],
 '(;':[...BROWS,'....##..........','....##...####...','................',...GRIN]}
const skinOf=()=>memory.skin==='willy'?'willy':'billy'
function pixels(t){
 let rows=PIX[t]||PIX['(:']
 if(skinOf()==='willy')rows=WILLY[t]||[...BROWS,...rows.slice(2).concat(['................','................']).slice(0,8)]
 let d=''
 rows.forEach((r,y)=>{for(let x=0;x<r.length;x++)if(r[x]==='#')d+=`M${x} ${y}h1v1h-1z`})
 return `<svg viewBox="0 0 16 11" shape-rendering=crispEdges><path d="${d}"/></svg>`
}
const SIDES='<div class="side front"><div class=screen><span class=face></span></div></div><div class="side back"></div><div class="side left"></div><div class="side right"></div><div class="side top"></div><div class="side bottom"></div>'
function build(deck){
 deck.innerHTML=SIDES
 const stage=deck.parentElement,NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg')
 svg.setAttribute('class','legs')
 const mk=c=>{const e=document.createElementNS(NS,'path');e.setAttribute('class',c);svg.append(e);return e}
 const feet=[-1,1].map(side=>({side,thigh:mk('bone'),shin:mk('bone'),knee:mk('joint'),foot:mk('foot'),x:null,y:null,step:null}))
 // Arms: only Willy shows them (CSS hides them on Billy).
 const ball=()=>{const e=document.createElementNS(NS,'circle');e.setAttribute('class','arm ball');svg.append(e);return e}
 const arms=[-1,1].map(side=>{const up=mk('bone arm'),fore=mk('bone arm');return {side,up,fore,sh:ball(),el:ball(),hand:ball(),x:null,y:null}})
 let sh=stage.querySelector('.shadow');if(!sh){sh=document.createElement('div');sh.className='shadow';stage.prepend(sh)}
 stage.prepend(svg)
 return {deck,stage,svg,feet,arms,sh,last:0}
}
const menuBilly=build($('#menuDeck')),gameBilly=build($('#deck'))
// Rotation (device frame) as three screen columns: where Billy's own x, y and z
// end up on screen, with y pointing down and z toward you.
function rot([w,x,y,z]){
 const r00=1-2*(y*y+z*z),r01=2*(x*y-w*z),r02=2*(x*z+w*y)
 const r10=2*(x*y+w*z),r11=1-2*(x*x+z*z),r12=2*(y*z-w*x)
 const r20=2*(x*z-w*y),r21=2*(y*z+w*x),r22=1-2*(x*x+y*y)
 return [[r00,-r10,r20],[-r01,r11,-r21],[r02,-r12,r22]]
}
// The legs: two bones each, solved every frame (inverse kinematics). Feet stay
// planted on the floor while Billy is held and step when he leans too far; in
// the air they tuck up on the way up and dangle on the way down.
function pose(B,q,lift,phase,vz,t,ex=0,ey=0,roll=0){
 const {deck:el,stage,feet,sh}=B,W=el.offsetWidth,H=el.offsetHeight
 if(!W)return
 const dt=Math.min(.05,B.last?(t-B.last)/1000:1/60);B.last=t
 const cx=el.offsetLeft+W/2,cy0=el.offsetTop+H/2,cy=cy0-lift,R=rot(q),P=1100,ox=stage.clientWidth/2,oy=stage.clientHeight/2
 const rc=Math.cos(roll),rs=Math.sin(roll)
 const at=(x,y,z)=>{let X=R[0][0]*x+R[1][0]*y+R[2][0]*z,Y=R[0][1]*x+R[1][1]*y+R[2][1]*z;const Z=R[0][2]*x+R[1][2]*y+R[2][2]*z,k=P/(P-Z);[X,Y]=[X*rc-Y*rs,X*rs+Y*rc];return [ox+(cx+ex+X-ox)*k,oy+(cy+ey+Y-oy)*k]}
 const L=W*.85,ground=cy0+H/2+L*.7,dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
 const onFloor=phase==='hold'||phase==='hit'
 for(const f of feet){
   const hip=at(f.side*W*.36,H*.42,0),home=[cx+ex+f.side*W*.52,ground]
   if(f.x===null){f.x=home[0];f.y=home[1]}
   const spring=(tx,ty,tau)=>{const k=1-Math.exp(-dt/tau);f.x+=(tx-f.x)*k;f.y+=(ty-f.y)*k}
   if(onFloor&&dist(hip,home)<L*.99){
     if(f.step){
       const e=Math.min(1,(t-f.step.t0)/140),s=e*e*(3-2*e)
       f.x=f.step.x+(home[0]-f.step.x)*s;f.y=ground-Math.sin(Math.PI*e)*W*.12
       if(e>=1)f.step=null
     }else if(f.y<ground-1)spring(home[0],ground,.035)
     else if((Math.abs(f.x-home[0])>W*.15||dist(hip,[f.x,f.y])>L*.99)&&!feet.some(o=>o.step)){f.step={t0:t,x:f.x}}
     if(!f.step&&f.y>=ground-1)f.y=ground
   }else if(phase==='rag'){
     // Knocked over: the legs just hang and flop, and stop at the floor.
     f.step=null
     spring(hip[0]+f.side*W*.18,hip[1]+L*.9,.12)
     f.y=Math.min(f.y,ground)
   }else{
     f.step=null
     const tuck=phase==='air'&&vz>0?.55:.85
     spring(hip[0]+f.side*W*.16,hip[1]+L*tuck,.05)
   }
   // Legs never stretch: a foot out of reach is pulled along.
   let d=dist(hip,[f.x,f.y])
   if(d>L*.995){const k=L*.995/d;f.x=hip[0]+(f.x-hip[0])*k;f.y=hip[1]+(f.y-hip[1])*k;d=L*.995}
   // Knee: where the two half-length bones meet, bent outward.
   const mx=(hip[0]+f.x)/2,my=(hip[1]+f.y)/2,h=Math.sqrt(Math.max(0,(L/2)**2-(d/2)**2))
   let nx=-(f.y-hip[1])/(d||1),ny=(f.x-hip[0])/(d||1);if(nx*f.side<0){nx=-nx;ny=-ny}
   const kx=mx+nx*h,ky=my+ny*h
   const T=W*.17,S=W*.15
   f.thigh.setAttribute('d',bone(hip,[kx,ky],T,T*.92));f.shin.setAttribute('d',bone([kx,ky],[f.x,f.y-W*.05],S,S*.9))
   f.knee.setAttribute('d',block(kx,ky,T*.62,Math.atan2(ky-hip[1],kx-hip[0])))
   const fl=W*.3,fh=W*.11,x0=f.x-f.side*fl*.35,x1=f.x+f.side*fl*.65
   f.foot.setAttribute('d',`M${x0.toFixed(1)} ${f.y.toFixed(1)}L${x1.toFixed(1)} ${f.y.toFixed(1)}L${(x1-f.side*fl*.08).toFixed(1)} ${(f.y-fh).toFixed(1)}L${x0.toFixed(1)} ${(f.y-fh).toFixed(1)}Z`)
 }
 // Willy's arms: two bones from each side of the box, elbows out, hands that lag
 // behind the body, hang low when held, fly up in the air and flop when knocked over.
 if(B.arms&&document.documentElement.classList.contains('willy'))for(const a of B.arms){
   const La=W*.62,shp=at(a.side*W*.5,-H*.02,0)
   const want=phase==='air'?[a.side*W*.42,-H*.42]:phase==='rag'?[a.side*W*.3,L*.6]:[a.side*W*.34,H*.38+Math.sin(t/420+a.side)*W*.03]
   if(a.x===null){a.x=shp[0]+want[0];a.y=shp[1]+want[1]}
   const k=1-Math.exp(-dt/(phase==='rag'?.12:.07));a.x+=(shp[0]+want[0]-a.x)*k;a.y+=(shp[1]+want[1]-a.y)*k
   let d=Math.hypot(a.x-shp[0],a.y-shp[1]);if(d>La*.98){const q=La*.98/d;a.x=shp[0]+(a.x-shp[0])*q;a.y=shp[1]+(a.y-shp[1])*q;d=La*.98}
   const mx=(shp[0]+a.x)/2,my=(shp[1]+a.y)/2,h=Math.sqrt(Math.max(0,(La/2)**2-(d/2)**2))
   let nx=-(a.y-shp[1])/(d||1),ny=(a.x-shp[0])/(d||1);if(nx*a.side<0){nx=-nx;ny=-ny}
   const ex2=mx+nx*h,ey2=my+ny*h,T=W*.12
   a.up.setAttribute('d',bone(shp,[ex2,ey2],T,T*.9));a.fore.setAttribute('d',bone([ex2,ey2],[a.x,a.y],T*.9,T*.8))
   for(const [c,x,y,r] of [[a.sh,...shp,W*.085],[a.el,ex2,ey2,W*.08],[a.hand,a.x,a.y,W*.1]]){c.setAttribute('cx',x.toFixed(1));c.setAttribute('cy',y.toFixed(1));c.setAttribute('r',r.toFixed(1))}
 }
 const sw=W*1.6,s=Math.max(.35,1-Math.max(lift,-ey)/(W*1.4))
 sh.style.width=sw+'px';sh.style.height=W*.3+'px'
 sh.style.transform=`translate(${cx+ex-sw/2}px,${ground-W*.15}px) scale(${s})`;sh.style.opacity=s
}
// A bone as a slightly tapered block from a to b, and a square joint block.
function bone(a,b,w0,w1){
 const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1,nx=-dy/d,ny=dx/d,p=[[a,w0],[b,w1],[b,-w1],[a,-w0]].map(([q,w])=>(q[0]+nx*w/2).toFixed(1)+' '+(q[1]+ny*w/2).toFixed(1))
 return 'M'+p.join('L')+'Z'
}
function block(x,y,r,a){
 const p=[0,1,2,3].map(i=>{const t=a+Math.PI/4+i*Math.PI/2;return (x+Math.cos(t)*r*1.15).toFixed(1)+' '+(y+Math.sin(t)*r*1.15).toFixed(1)})
 return 'M'+p.join('L')+'Z'
}
// Blocky 5 x 7 pixel letters, the same style as Billy's face, for the menu's headings.
const GLYPH={A:'01110100011000111111100011000110001',B:'11110100011000111110100011000111110',C:'01111100001000010000100001000001111',D:'11110100011000110001100011000111110',E:'11111100001000011110100001000011111',F:'11111100001000011110100001000010000',G:'01111100001000010111100011000101111',H:'10001100011000111111100011000110001',I:'11111001000010000100001000010011111',K:'10001100101010011000101001001010001',L:'10000100001000010000100001000011111',M:'10001110111010110001100011000110001',N:'10001110011010110011100011000110001',O:'01110100011000110001100011000101110',P:'11110100011000111110100001000010000',Q:'01110100011000110001101011001001101',R:'11110100011000111110101001001010001',S:'01111100001000001110000010000111110',T:'11111001000010000100001000010000100',U:'10001100011000110001100011000101110',V:'10001100011000110001100010101000100',W:'10001100011000110101101011101110001',X:'10001100010101000100010101000110001',Y:'10001100010101000100001000010000100',' ':'00000000000000000000000000000000000'}
function pixelText(str){
 let d='';[...str.toUpperCase()].forEach((ch,i)=>{const g=GLYPH[ch]||GLYPH[' '];for(let k=0;k<35;k++)if(g[k]==='1')d+=`M${i*6+k%5} ${Math.floor(k/5)}h1v1h-1z`})
 return `<svg viewBox="0 0 ${str.length*6-1} 7" aria-hidden=true><path d="${d}"/></svg>`
}
document.querySelectorAll('.px').forEach(e=>{if(e.textContent)e.innerHTML=pixelText(e.textContent.trim())})
const deck=$('#deck'),faceEl=deck.querySelector('.face')
let faceTimer
function face(text,ms=0){
 clearTimeout(faceTimer)
 faceEl.innerHTML=pixels(text)
 if(ms)faceTimer=setTimeout(()=>face('(:'),ms)
}
function menuFace(){$('#menuDeck .face').innerHTML=pixels('(:')}
face('(:');menuFace()
// Quaternion (device frame) -> CSS matrix. CSS has y pointing down, so flip y.
function matrix([w,x,y,z]){
 const r00=1-2*(y*y+z*z),r01=2*(x*y-w*z),r02=2*(x*z+w*y)
 const r10=2*(x*y+w*z),r11=1-2*(x*x+z*z),r12=2*(y*z-w*x)
 const r20=2*(x*z-w*y),r21=2*(y*z+w*x),r22=1-2*(x*x+y*y)
 return `matrix3d(${r00},${-r10},${r20},0,${-r01},${r11},${-r21},0,${r02},${-r12},${r22},0,0,0,0,1)`
}

// ---- the live loop: every sensor reading flows straight into sound and picture ----
let now={phase:'hold',q:[1,0,0,0],spin:0,g:1},playing=false,score=0
const engine=new Engine({on:event,live:s=>{now=s;sound.live(s)},mirror:1})
const live=$('#live'),hint=$('#hint')
// Hit too hard: Billy is knocked flying, tumbles, bounces on the floor with
// floppy legs, then picks himself back up.
let rag=null
function ragdoll(g,limp=false){
 if(reduce.matches)return
 const W=deck.offsetWidth||200,k=Math.min(1.6,Math.max(.7,(g||8)/9)),dir=Math.random()<.5?-1:1
 // Unplugged: no kick, he just goes limp and keels over.
 if(limp){rag={t0:performance.now(),last:performance.now(),x:0,y:0,vx:dir*W*.4,vy:-W*.8,a:0,va:dir*4.5,bumps:0};return}
 rag={t0:performance.now(),last:performance.now(),x:0,y:0,vx:dir*W*(1.6+Math.random())*k,vy:-W*(4+Math.random()*2)*k,a:0,va:dir*(9+Math.random()*7)*k,bumps:0}
}
// Start of a round: Billy lies where he fell last time, screen dark, then his
// screen switches on with the start sound and he gets back on his feet.
function standUp(){
 if(reduce.matches){sound.powerOn();return}
 const W=deck.offsetWidth||200,H=deck.offsetHeight||W,dir=Math.random()<.5?-1:1,a=dir*Math.PI/2
 deck.classList.add('off')
 rag={t0:performance.now()-1400+650,last:performance.now(),x:dir*W*.35,y:H/2-W/2,vx:0,vy:0,a,va:0,bumps:9,rx:dir*W*.35,ry:H/2-W/2,ra:a}
 setTimeout(()=>{deck.classList.remove('off');sound.powerOn();face('D:',500)},300)
 setTimeout(()=>sound.steps(),820)
}
function ragStep(t){
 const r=rag,W=deck.offsetWidth||200,H=deck.offsetHeight||W,dt=Math.min(.04,(t-r.last)/1000),age=(t-r.t0)/1000;r.last=t
 if(age<1.4){
   r.vy+=W*14*dt;r.x+=r.vx*dt;r.y+=r.vy*dt;r.a+=r.va*dt
   const ext=Math.abs(W/2*Math.sin(r.a))+Math.abs(H/2*Math.cos(r.a)),floor=H/2-ext
   if(r.y>floor){r.y=floor;if(r.vy>W*.6){r.vy*=-.42;r.vx*=.7;r.va=r.va*.55+r.vx/W*2;if(r.bumps++<4)sound.bonk(Math.min(1,r.vy/(-W*3)))}else{r.vy=0;r.vx*=.9;r.va*=.85}}
   const wall=(gameBilly.stage.clientWidth||W*2)/2-W*.7
   if(Math.abs(r.x)>wall){r.x=Math.sign(r.x)*wall;r.vx*=-.5}
   r.rx=r.x;r.ry=r.y;r.ra=r.a
 }else{
   if(r.home==null){r.home=1;r.ra=Math.atan2(Math.sin(r.a),Math.cos(r.a))}
   const e=Math.min(1,(age-1.4)/.4),k=1-e*e*(3-2*e)
   r.x=r.rx*k;r.y=Math.min(r.ry,0)*k-Math.sin(Math.PI*e)*W*.25;r.a=r.ra*k
   if(e>=1){rag=null;return null}
 }
 return r
}
function render(){
 const s=now
 if(rag){
   const t=performance.now(),r=ragStep(t)
   if(r){
     deck.style.transform=`translate(${r.x}px,${r.y}px) rotate(${r.a}rad)`
     pose(gameBilly,[1,0,0,0],0,'rag',0,t,r.x,r.y,r.a)
     return
   }
 }
 // Up in the air, Billy rises a little with the throw and his shadow shrinks.
 const lift=s.phase==='air'?Math.min(90,Math.max(0,(s.h??0)*140)+18):0
 deck.style.transform=reduce.matches?'':`translateY(${-lift}px) ${matrix(s.q)}`
 pose(gameBilly,reduce.matches?[1,0,0,0]:s.q,reduce.matches?0:lift,s.phase,s.vz??0,performance.now())
 if(s.phase==='air'){
   const turned=Math.max(...s.angles.map(Math.abs))
   live.textContent=s.name||(turned>60?Math.round(turned/10)*10+'°':'')
   live.style.opacity=live.textContent?1:0
 }else if(s.phase==='hold')live.style.opacity=0
}

// ---- what happens on each event ----
const WHY={bounce:'It bounced off something',hard:'It hit the floor',still:'It landed on something',face:'Caught it upside down',short:'Not all the way round'}
function event(kind,d){
 recLog(kind,d);clipLog(kind,d)
 if(kind==='burp'){sound.burp();face('D:',900);if(playing)stamp('Burp','');return}
 if(!playing)return
 if(kind==='takeoff'){
   sound.pip();buzz(8,90);face('O:')

   hint.classList.toggle('warn',!d.flat);hint.textContent=d.flat?'':'Start flat, screen up'
   return
 }
 if(kind==='impact'){
   sound.impact(d.g);buzz(Math.min(70,18+d.g*9),Math.min(255,90+d.g*40))
   if(!reduce.matches)deck.parentElement.animate([{transform:'scale(1.06,.9)'},{transform:'none'}],{duration:140,easing:'ease-out'})
   return
 }
 if(kind==='land'){
   if(rec)rec.moves++
   if(!d.name){
     // No turn at all: a plain toss. A little reward, no combo.
     if(d.air<160){face('(:');return}
     const r=game.air(d.air);memory.best=Math.max(memory.best||0,d.air);score+=r.gain
     sound.land(1);buzz([20,30,20],180);face('B)',1400)
     stamp('Ollie','');pop('+'+r.gain);toast(r.done.map(q=>'✓ '+q.text));hud();return
   }
   const r=game.land(d.name,d.angles);score+=r.gain
   sound.land(r.mult,r.isNew);buzz([28,35,28],230);face('B)',1700)
   stamp(d.name,r.isNew?'gold':'',r.isNew?'New trick':'')
   burst(r.isNew?90:30+r.combo*10)
   pop('+'+r.gain+(r.mult>1?'  ×'+r.mult:''))
   const notes=[]
   for(const q of r.done)notes.push('✓ '+q.text)
   if(r.bonus)notes.push('ALL QUESTS · +600')
   if(r.levelUp)notes.push('LEVEL '+r.levelUp+(r.color?' · '+r.color[0].toUpperCase()+' UNLOCKED':''))
   notes.push(...r.records)
   toast(notes,!!(r.levelUp||r.bonus))
   hint.textContent='';hud();return
 }
 if(kind==='fail'){
   if(rec)rec.moves++
   const banked=game.fail()
   sound.fail();buzz([70,60,120],255);face('X(',1900)
   if(d.why==='hard'||d.why==='bounce')ragdoll(d.peak)
   stamp('Fail','fail');shakeScreen()
   if(banked)toast(['BANKED '+banked.score+' · '+banked.n+' TRICKS'])
   hint.classList.add('warn')
   hint.textContent=d.flat===false?'Start flat, screen up':(WHY[d.why]||'')
   hud();return
 }
 if(kind==='syllable'){sound.syllable(d.energy);buzz(10,120);face(Math.random()<.5?'D:':'0:',260)}
}

// ---- juice ----
// The tiled floor, drawn once in perspective on a small canvas (a huge 3D-tilted
// element here made iPhone Safari run out of memory and reload the page on zoom).
function drawFloor(){
 const c=$('#floor');if(!c?.getContext)return
 const W=c.clientWidth||innerWidth,H=c.clientHeight||innerHeight*.44,d=Math.min(2,devicePixelRatio||1)
 c.width=Math.round(W*d);c.height=Math.round(H*d)
 const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0)
 const K=H*2.2,f=K/1.5,cx=W/2,y=z=>K/z-K/60
 g.fillStyle='#d3dadb';g.fillRect(0,0,W,H)
 g.strokeStyle='#26303a';g.lineCap='butt'
 for(let z=2.2;z<60;z++){const Y=y(z);if(Y<0)break;g.globalAlpha=Math.min(.5,4/z);g.lineWidth=Math.max(.6,5/z);g.beginPath();g.moveTo(0,Y);g.lineTo(W,Y);g.stroke()}
 g.globalAlpha=.45;g.lineWidth=1.4
 for(let X=-40;X<=40;X++){const x0=cx+X*f/2.2;g.beginPath();g.moveTo(cx+X*f/60,y(60));g.lineTo(x0,y(2.2));g.stroke()}
 g.globalAlpha=1
 const fade=g.createLinearGradient(0,0,0,H*.3);fade.addColorStop(0,'#d3dadb');fade.addColorStop(1,'#d3dadb00')
 g.fillStyle=fade;g.fillRect(0,0,W,H*.3)
}
drawFloor();addEventListener('resize',drawFloor)
// iPhone Safari zooms on a quick double tap even with zooming turned off; a second
// tap within 350 ms is kept from becoming a zoom. Pinch zoom is blocked as well.
let lastTouch=0
document.addEventListener('touchend',e=>{const t=e.timeStamp;if(t-lastTouch<350&&!e.target.closest?.('input,select,textarea'))e.preventDefault();lastTouch=t},{passive:false})
for(const ev of ['gesturestart','gesturechange','dblclick'])document.addEventListener(ev,e=>e.preventDefault(),{passive:false})
// Every button press clicks; the menu song starts with the first touch on the menu
// (browsers only allow sound after one) and stops when a round begins.
function menuMusic(){sound.music(!playing&&!$('#menu').hidden&&memory.music!==false)}
document.addEventListener('pointerdown',e=>{const b=e.target.closest?.('button');if(b&&b.id!=='plug'&&b.id!=='play')sound.ui()},{capture:true})
document.addEventListener('pointerup',()=>setTimeout(menuMusic,30),{capture:true})
// Any touch wakes the sound if the browser put it to sleep (iPhone does this after calls,
// other apps' audio or locking the screen). A touch is the only time it may.
addEventListener('pointerdown',()=>sound.wake(),{capture:true})
const fx=$('#fx'),fc=fx.getContext('2d');let parts=[]
function tint(){const c=COLORS[memory.color||0]?.[1]||'#a6e22e';return c==='rainbow'?`hsl(${performance.now()/8%360} 100% 65%)`:c}
function burst(n){
 if(reduce.matches)return
 const w=innerWidth,h=innerHeight
 for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=4+Math.random()*11;parts.push({x:w/2,y:h*.46,vx:Math.cos(a)*v,vy:Math.sin(a)*v-4,life:1,s:3+Math.random()*4,c:tint()})}
}
function particles(){
 const d=devicePixelRatio||1;if(fx.width!==innerWidth*d){fx.width=innerWidth*d;fx.height=innerHeight*d}
 fc.setTransform(d,0,0,d,0,0);fc.clearRect(0,0,innerWidth,innerHeight)
 parts=parts.filter(p=>(p.life-=.02)>0)
 for(const p of parts){p.x+=p.vx;p.y+=p.vy;p.vy+=.35;p.vx*=.985;fc.globalAlpha=p.life;fc.fillStyle=p.c;fc.fillRect(p.x,p.y,p.s,p.s)}
}
const segs=$('#segs');segs.replaceChildren(...Array.from({length:(MAX_MULT-1)*2+1},()=>document.createElement('i')))
function comboBar(){
 const left=game.comboLeft(),m=left>0?game.mult():1,n=left>0?Math.round((m-1)*2)+1:0
 segs.querySelectorAll('i').forEach((el,i)=>el.classList.toggle('on',i<n))
 $('#mult').textContent='×'+m
 $('#drain').style.transform=`scaleX(${left})`
}
let stamped
function stamp(text,style='',over=''){
 stamped?.remove()
 const el=document.createElement('div');el.className='stamp '+style;stamped=el
 const words=text.toUpperCase().split(' ')
 const rows=words.length>2?[words.slice(0,-1).join(' '),words.at(-1)]:words
 const longest=Math.max(...rows.map(r=>r.length))
 el.style.fontSize=`min(${Math.round(92/(longest*.52))}vw,${Math.round(46/rows.length)}dvh,200px)`
 if(over){const e=document.createElement('em');e.textContent=over.toUpperCase();el.append(e)}
 for(const r of rows){const line=document.createElement('span');line.textContent=r;el.append(line)}
 document.body.append(el);document.body.classList.add('stamped')
 const at=s=>`translate(-50%,-50%) rotate(-7deg) scale(${s})`
 const a=el.animate(reduce.matches?[{opacity:0},{opacity:1,offset:.08},{opacity:1,offset:.9},{opacity:0}]:[
   {transform:at(1.9),opacity:0},{transform:at(.93),opacity:1,offset:.06},{transform:at(1.04),offset:.1},
   {transform:at(1),offset:.14},{transform:at(1),opacity:1,offset:.86},{transform:at(1.6),opacity:0}],
   {duration:1650,easing:'linear',fill:'forwards'})
 a.onfinish=()=>{el.remove();if(stamped===el){stamped=null;document.body.classList.remove('stamped')}}
}
function shakeScreen(){
 if(reduce.matches)return
 $('#game').animate([0,-16,13,-10,7,-4,2,0].map((x,i)=>({transform:`translate(${x}px,${i%2?-x/2:x/3}px)`})),{duration:320,easing:'linear'})
 const f=document.createElement('div');f.className='flash';document.body.append(f)
 f.animate([{opacity:.5},{opacity:0}],{duration:380,easing:'ease-out'}).onfinish=()=>f.remove()
}
function pop(text){
 const el=document.createElement('div');el.className='pop';el.textContent=text;document.body.append(el)
 el.animate([{transform:'translate(-50%,0) scale(.6)',opacity:0},{transform:'translate(-50%,-30px) scale(1.1)',opacity:1,offset:.2},{transform:'translate(-50%,-110px)',opacity:0}],{duration:1400,easing:'ease-out'}).onfinish=()=>el.remove()
}
let toastQ=[],toasting=false
function toast(lines,big=false){toastQ.push(...lines.map(t=>[t,big]));if(!toasting)nextToast()}
function nextToast(){
 const n=toastQ.shift();if(!n){toasting=false;return}toasting=true
 const el=$('#toast');el.textContent=n[0];el.classList.toggle('big',n[1])
 el.animate([{opacity:0,transform:'translate(-50%,-14px)'},{opacity:1,transform:'translate(-50%,0)',offset:.12},{opacity:1,offset:.85},{opacity:0}],{duration:n[1]?2400:1700}).onfinish=nextToast
}
function hud(){
 const l=game.lvl
 $('#lv').textContent='LV '+l.level;$('#xp').style.transform=`scaleX(${l.into/l.next})`
 $('#score').textContent=score
 const c=COLORS[memory.color||0]?.[1];document.documentElement.style.setProperty('--g',c==='rainbow'?'#a6e22e':c)
 document.documentElement.classList.toggle('rainbow',c==='rainbow')
 document.documentElement.classList.toggle('willy',skinOf()==='willy')
}
function frame(){
 if(playing){render();comboBar();plugStep(performance.now())}
 else if(!$('#menu').hidden)idle(performance.now())
 particles()
 if(rec){const s=Math.floor((performance.now()-rec.t0)/1000);$('#recTime').textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');$('#recCount').textContent=rec.moves
   if(s>=240)recSave()}
 if(settingsD.open&&performance.now()-meterAt>200){meterAt=performance.now();$('#meter').textContent=now.g.toFixed(2)+' g · '+Math.round(now.spin)+'°/s · '+now.phase}
 requestAnimationFrame(frame)
}
// On the menu Billy just stands there, swaying and bobbing on his knees.
function idle(t){
 const s=t/1000,a=reduce.matches?0:.07*Math.sin(s*1.7),b=reduce.matches?0:.22*Math.sin(s*.6)
 const q=Q.norm([Math.cos(a/2)*Math.cos(b/2),0,Math.cos(a/2)*Math.sin(b/2),Math.sin(a/2)*Math.cos(b/2)])
 const lift=reduce.matches?0:menuBilly.deck.offsetWidth*.05*(1+Math.sin(s*3.4))/2
 menuBilly.deck.style.transform=`translateY(${-lift}px) ${matrix(q)}`
 pose(menuBilly,q,lift,'hold',0,t)
}
let meterAt=0
const settingsD=$('#settingsD')
requestAnimationFrame(frame)

// ---- sensors ----
// Browsers disagree on which rotationRate field is which axis. Learn it from
// slow tilts: d(beta)/dt tracks the x rate, d(gamma)/dt the y rate.
let map=memory.map||[0,1,2],signs=memory.signs||[1,1,1],corr=[[0,0,0],[0,0,0]],lastO=null,rawV=[0,0,0],ori=[null,null]
addEventListener('deviceorientation',e=>{
 if(e.beta==null)return
 ori=[e.beta,e.gamma]
 const t=performance.now()
 if(lastO&&t-lastO.t<80&&Math.abs(e.gamma)<60&&Math.abs(e.beta)<60){
   const db=(e.beta-lastO.b)*1000/(t-lastO.t),dg=(e.gamma-lastO.g)*1000/(t-lastO.t)
   if(Math.hypot(db,dg)>15&&Math.hypot(...rawV)<400){
     for(let i=0;i<3;i++){corr[0][i]+=db*rawV[i];corr[1][i]+=dg*rawV[i]}
     const m=Math.max(...corr[0].map(Math.abs)),n=Math.max(...corr[1].map(Math.abs))
     if(m>3e5&&n>3e5){
       const x=corr[0].map(Math.abs).indexOf(m),rest=[0,1,2].filter(i=>i!==x)
       const y=Math.abs(corr[1][rest[0]])>=Math.abs(corr[1][rest[1]])?rest[0]:rest[1],z=3-x-y
       map=[x,y,z];signs=[Math.sign(corr[0][x])||1,Math.sign(corr[1][y])||1,1]
       if(String(map)!==String(memory.map)||String(signs)!==String(memory.signs)){memory.map=map;memory.signs=signs;save()}
       corr=corr.map(a=>a.map(n=>n*.5))
     }
   }
 }
 lastO={t,b:e.beta,g:e.gamma}
})
let lastSample=-Infinity,listening=false
function onMotion(e){
 const a=e.accelerationIncludingGravity,r=e.rotationRate,l=e.acceleration
 if(document.hidden||a?.x==null||a.y==null||a.z==null)return
 const t=performance.now()
 rawV=axes(r)
 if(lastSample<0)$('#status').textContent=r?.alpha==null?'Motion on, no gyro: tricks can’t be read':'Motion on'
 lastSample=t
 {const f=x=>x==null?'':Math.round(x*1e4)/1e4
  const row=[f(a.x),f(a.y),f(a.z),f(l?.x),f(l?.y),f(l?.z),f(r?.alpha),f(r?.beta),f(r?.gamma),f(ori[0]),f(ori[1])].join(',')
  if(rec)rec.rows.push(Math.round((t-rec.t0)*10)/10+','+row)
  if(playing)clipKeep(t,row)}
 const s=fromDevice(a,r,l,{apple,map,signs})
 engine.sample(t,s.a,s.v,s.lin)
}
addEventListener('devicemotion',onMotion)
async function wake(){
 sound.unlock()
 if(listening)return true
 try{
   if(!window.DeviceMotionEvent)throw Error()
   if(typeof DeviceMotionEvent.requestPermission==='function'){
     const p=DeviceMotionEvent.requestPermission()
     if(typeof window.DeviceOrientationEvent?.requestPermission==='function')DeviceOrientationEvent.requestPermission().catch(()=>{})
     if(await p!=='granted')throw Error()
   }
   listening=true
   setTimeout(()=>{if(lastSample<0){$('#status').textContent='No motion readings. Allow motion for this site in Safari settings, then reopen Billy.';toast(['NO MOTION · CHECK SETTINGS'])}},2500)
   return true
 }catch{
   $('#status').textContent='Motion blocked. Allow motion for this site in Safari settings, then reopen Billy.'
   toast(['MOTION IS BLOCKED · SEE SETTINGS']);return false
 }
}
let lock=null
async function keepAwake(on){
 try{if(on&&!lock&&navigator.wakeLock)lock=await navigator.wakeLock.request('screen');else if(!on&&lock){await lock.release();lock=null}}catch{lock=null}
}

// ---- screens ----
function showMenu(){
 playing=false;$('#game').hidden=true;$('#menu').hidden=false;sound.stop();keepAwake(false);menuMusic()
 const banked=game.fail();if(banked)memory.bestScore=Math.max(memory.bestScore||0,banked.score)
 const l=game.lvl,got=catalog.filter(t=>memory.book[t.name]).length
 $('#menuStats').textContent=`LV ${l.level} · ${got}/${catalog.length} tricks`+(memory.days?.count>1?` · ${memory.days.count} day streak`:'')
}
async function play(){
 sound.unlock();sound.music(false)
 await wake()
 game.daily();engine.reset();score=0;hud()
 $('#menu').hidden=true;$('#game').hidden=false;playing=true;keepAwake(true)
 hint.classList.remove('warn');hint.textContent='Start flat, screen up'
 plugReset();standUp()
 if(!memory.seenHow)$('#how').hidden=false
}
$('#play').onclick=play
$('#gotIt').onclick=()=>{$('#how').hidden=true;memory.seenHow=true;save();sound.unlock()}
// ---- quitting: pull the cord out of the socket in the corner ----
// A tap does nothing. Drag the plug and the cord stretches like rubber; past a point
// the plug turns red and letting go unplugs Billy. Let go sooner and it springs back.
const plugEl=$('#plug'),cordEl=$('#cord path'),sockEl=$('#exit')
const P={x:0,y:22,vx:0,vy:0,drag:null,armed:false,gone:0,last:0,moved:0}
const reach=()=>Math.min(190,innerHeight*.22)
function sockAt(){const r=sockEl.getBoundingClientRect?.()||{left:16,top:20,width:34,height:34};return [r.left+r.width/2,r.top+r.height/2]}
function plugDraw(){
 const [ax,ay]=sockAt(),x=ax+P.x,y=ay+P.y,d=Math.hypot(P.x,P.y)
 if(P.gone){cordEl.setAttribute('d','')}else{
   const slack=Math.max(0,70-d),mx=(ax+x)/2,my=(ay+y)/2+slack*.6+5
   cordEl.setAttribute('d',`M${ax.toFixed(1)} ${ay.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${x.toFixed(1)} ${(y-4).toFixed(1)}`)
   cordEl.style.strokeWidth=Math.max(1.8,5.5-d/reach()*3.2).toFixed(2)}
 const ang=P.gone?P.spin:Math.atan2(-P.y,-P.x)*180/Math.PI+90
 plugEl.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${ang.toFixed(1)}deg)`
}
function plugStep(t){
 const dt=Math.min(.04,P.last?(t-P.last)/1000:1/60);P.last=t
 if(P.gone){P.vy+=2600*dt;P.x+=P.vx*dt;P.y+=P.vy*dt;P.spin+=P.vx*dt*.8}
 else if(!P.drag){
   const ax=-260*P.x-9*P.vx,ay=-260*(P.y-22)-9*P.vy
   P.vx+=ax*dt;P.vy+=ay*dt;P.x+=P.vx*dt;P.y+=P.vy*dt
 }
 plugDraw()
}
function plugReset(){deck.classList.remove('off');rag=null;Object.assign(P,{x:0,y:22,vx:0,vy:0,drag:null,armed:false,gone:0,spin:0});plugEl.classList.remove('armed');plugEl.style.visibility=''}
plugEl.addEventListener('pointerdown',e=>{
 if(P.gone)return
 e.preventDefault();sound.wake();try{plugEl.setPointerCapture(e.pointerId)}catch{}
 const [ax,ay]=sockAt();P.drag={ox:e.clientX-(ax+P.x),oy:e.clientY-(ay+P.y),t:e.timeStamp,px:P.x,py:P.y};P.moved=0;P.vx=P.vy=0
 sound.grab()
})
plugEl.addEventListener('pointermove',e=>{
 if(!P.drag)return
 const [ax,ay]=sockAt(),rx=e.clientX-P.drag.ox-ax,ry=e.clientY-P.drag.oy-ay,rd=Math.hypot(rx,ry)||1
 // Rubber: the further you pull, the harder it pulls back.
 const R=reach()*1.5,k=R*(1-Math.exp(-rd/R))/rd,nx=rx*k,ny=ry*k
 const dts=Math.max(.008,(e.timeStamp-P.drag.t)/1000);P.vx=(nx-P.x)/dts;P.vy=(ny-P.y)/dts;P.drag.t=e.timeStamp
 P.moved=Math.max(P.moved,rd);P.x=nx;P.y=ny
 sound.creak(Math.min(1,Math.hypot(nx,ny)/reach()),Math.hypot(P.vx,P.vy))
 const armed=Math.hypot(nx,ny)>reach()*.8
 if(armed!==P.armed){P.armed=armed;plugEl.classList.toggle('armed',armed);if(armed){sound.stretch();tapTick()}}
})
function plugUp(){
 if(!P.drag)return
 P.drag=null;sound.creakStop()
 if(P.armed){
   P.gone=1;P.spin=Math.atan2(-P.y,-P.x)*180/Math.PI+90;P.vx=P.x*5;P.vy=P.y*5-500
   // Everything goes dead: the screen switches off and Billy collapses, then back to the menu.
   sound.unplug();deck.classList.add('off');ragdoll(0,true);setTimeout(()=>{showMenu();plugReset()},1350)
 }else{
   if(P.moved<8)toast(['PULL THE PLUG TO QUIT']);else sound.boing(Math.min(1,Math.hypot(P.x,P.y-22)/reach()))
   P.vx*=.6;P.vy*=.6
 }
}
plugEl.addEventListener('pointerup',plugUp);plugEl.addEventListener('pointercancel',plugUp)
plugEl.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showMenu()}})
deck.parentElement.addEventListener('pointerdown',()=>{if(!playing)return;sound.unlock();sound.say('poke',{gain:.7});face('(;',700);buzz(12,140)})
document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.stop();else if(playing)keepAwake(true)})

// ---- sheets ----
const el=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e}
document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{sound.unlock();fill(b.dataset.open);$('#'+b.dataset.open).showModal();sound.swoosh(true)})
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{b.closest('dialog').close();sound.swoosh(false)})
function fill(id){
 game.daily()
 if(id==='indexD'){
   const got=catalog.filter(t=>memory.book[t.name]).length
   $('#indexCount').textContent=got+' / '+catalog.length
   $('#trickList').replaceChildren(...catalog.map(t=>{const n=memory.book[t.name];const d=el('div',n?t.name:'? ? ?',n?'':'locked');d.append(el('span',n?'×'+n:t.points+' pts'));return d}))
 }
 if(id==='questsD'){
   const l=game.lvl
   $('#stats').replaceChildren(el('div','LV '+l.level+' · '+l.into+' / '+l.next+' XP'),
     el('small',(memory.days.count>1?memory.days.count+' day streak · ':'')+(memory.total||0)+' tricks · best combo '+(memory.bestCombo||0)+' · best score '+(memory.bestScore||0)))
   $('#quests').replaceChildren(...memory.quests.list.map(q=>{const d=el('div',(q.done?'✓ ':'○ ')+q.text,q.done?'done':'');d.append(el('span',q.have+'/'+q.goal));return d}))
 }
 if(id==='settingsD'){
   $('#sound').textContent=memory.mute?'Off':'On';$('#haptics').textContent=memory.haptics===false?'Off':'On';$('#music').textContent=memory.music===false?'Off':'On';$('#hapticsNote').hidden=!iosTap
   $('#skins').replaceChildren(...[['billy','Billy'],['willy','Willy (evil)']].map(([k,n])=>{const b=el('button',n);b.classList.toggle('on',skinOf()===k);b.onclick=()=>{memory.skin=k;save();hud();face('(:');menuFace();fill('settingsD');sound.hi(k==='willy')};return b}))
   const open=game.unlocked().length
   $('#colors').replaceChildren(...COLORS.map(([name,c,lvl],i)=>{const b=el('button',i<open?'':lvl);b.title=name;b.style.background=c==='rainbow'?'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)':c;b.disabled=i>=open;b.classList.toggle('on',(memory.color||0)===i);b.onclick=()=>{memory.color=i;save();hud();fill('settingsD')};return b}))
   if(lastSample<0&&!listening)$('#status').textContent='Starts when you press Play'
 }
}
$('#soundReset').onclick=()=>{sound.reset();setTimeout(()=>sound.tick(),120);toast(['SOUND RESTARTED'])}
$('#sound').onclick=()=>{memory.mute=!memory.mute;save();if(!memory.mute){sound.unlock();sound.tick()}else sound.stop();fill('settingsD')}
$('#music').onclick=()=>{memory.music=memory.music===false;save();menuMusic();fill('settingsD')}
$('#haptics').onclick=()=>{memory.haptics=memory.haptics===false;save();buzz(30);fill('settingsD')}

// ---- recorder: raw readings of real moves, saved as a file to share ----
const recHead=kind=>[
 '# BullyBilly motion '+kind+' v1',
 `# apple=${apple?1:0} map=${map.join(' ')} signs=${signs.join(' ')} stance=1 tune=${JSON.stringify(TUNE)}`,
 't,ax,ay,az,lx,ly,lz,ra,rb,rg,ob,og']
const evRow=(t,kind,d)=>['#ev',t,kind,d.name||'',d.why||'',d.g!=null?d.g.toFixed(2):d.peak!=null?d.peak.toFixed(2):'',d.air!=null?Math.round(d.air):'',d.angles?d.angles.map(Math.round).join(' '):''].join(',')
const stamp16=()=>new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')

// Clips: while you play, the last 30 seconds of readings are always kept (in
// this page's memory only, never sent anywhere), so a move that was great, or
// that Billy read wrong, can be saved after the fact with the CLIP button.
const CLIP_MS=30000,clipRows=[],clipEvs=[]
function clipKeep(t,row){
 clipRows.push([t,row])
 while(clipRows.length&&t-clipRows[0][0]>CLIP_MS)clipRows.shift()
}
function clipLog(kind,d){
 if(!playing||kind==='syllable')return
 const t=performance.now()
 clipEvs.push([t,kind,{name:d.name,why:d.why,g:d.g,peak:d.peak,air:d.air,angles:d.angles&&[...d.angles]}])
 while(clipEvs.length&&t-clipEvs[0][0]>CLIP_MS)clipEvs.shift()
}
$('#clip').onclick=()=>{
 sound.shutter()
 if(clipRows.length<30){toast(['NOTHING TO CLIP YET']);return}
 const t0=clipRows[0][0],at=t=>Math.round((t-t0)*10)/10
 const evs=clipEvs.filter(e=>e[0]>=t0)
 const said=evs.filter(e=>e[1]==='land'||e[1]==='fail').map(e=>e[1]==='land'?(e[2].name||'Ollie'):'fail'+(e[2].why?' ('+e[2].why+')':''))
 const rows=[...recHead('clip'),'# billy saw: '+(said.join(', ')||'nothing'),
  ...[...clipRows.map(r=>[r[0],at(r[0])+','+r[1]]),...evs.map(e=>[e[0],evRow(at(e[0]),e[1],e[2])])].sort((a,b)=>a[0]-b[0]).map(r=>r[1])]
 const tag=(said.at(-1)||'clip').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
 sound.tick()
 shareCsv(rows,'billy-clip-'+stamp16()+'-'+tag+'.csv','Billy clip')
}

let rec=null
function recLog(kind,d){
 if(!rec||kind==='syllable')return
 rec.rows.push(evRow(Math.round((performance.now()-rec.t0)*10)/10,kind,d))
}
$('#recStart').onclick=async()=>{
 settingsD.close()
 if(!playing)await play()
 $('#how').hidden=true
 rec={t0:performance.now(),moves:0,rows:recHead('recording')}
 $('#rec').hidden=false
}
$('#recCancel').onclick=()=>{rec=null;$('#rec').hidden=true}
$('#recSave').onclick=recSave
async function recSave(){
 if(!rec)return
 const r=rec;rec=null;$('#rec').hidden=true
 shareCsv(r.rows,'billy-moves-'+stamp16()+'.csv','Billy moves')
}
async function shareCsv(rows,name,title){
 const file=new File([rows.join('\n')+'\n'],name,{type:'text/csv'})
 try{
   if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title});return}
 }catch(e){if(e?.name==='AbortError'){toast(['NOT SHARED · FILE KEPT IN DOWNLOADS']);}}
 const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;document.body.append(a);a.click()
 setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)
 toast(['SAVED '+name])
}

hud();showMenu()
if(!android&&'serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{})
