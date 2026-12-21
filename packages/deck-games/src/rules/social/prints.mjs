import {tau,word,box,disc,line,cameo,choose,press,scores,label,local,clock} from './print.mjs'
const sand='#ffd653',brown='#372013',coral='#fb5728',eggshell='#fffaef'
const goods=['Salt','Tea','Tin'],pigment=[eggshell,'#139075',coral]
function token(c,type,x,y,r){
 const ink=pigment[type]
 if(type===0)disc(c,x,y,r,ink)
 if(type===1){
   c.beginPath();c.moveTo(x-r,y+r);c.lineTo(x,y-r);c.lineTo(x+r,y+r);c.fillStyle=ink;c.fill()
 }
 if(type===2)box(c,x-r,y-r,2*r,2*r,ink)
}
function order(s,e,i){
 const options=[0,1,2].filter(k=>s.stock[i][k]<2)
 return options[choose(e,options.length)]
}
// All parcels leave before any parcel arrives. Resolve each completed order
// once, then replenish it from a common supply without changing hand size.
const trade={
 id:'horse-trade',title:'Horse Trade',duration:56,ink:brown,paper:sand,accent:coral,bots:2,
 how:'Send one good clockwise and collect pairs to fill orders.',solo:'Trade with two merchants',
 rules:'Pick a parcel to send right. Everyone trades at once. Collect two of the symbol by your seat to fill an order. If you wait, your largest pile ships.',
 buttons:goods,
 init(e){
   const s={pts:scores(e),age:0,stock:e.players.map(()=>[1,1,1]),send:scores(e).fill(-1),last:[],order:[]}
   s.order=e.players.map((_,i)=>order(s,e,i))
   return s
 },
 bot(s,e,i){
   const possible=[0,1,2].filter(k=>k!==s.order[i]&&s.stock[i][k])
   const neighbor=s.order[(i+1)%s.order.length]
   return {action:s.age===24?(possible.includes(neighbor)&&e.rand()>.45?neighbor:possible[choose(e,possible.length)]):-1}
 },
 step(s,e){
   e.players.forEach((p,i)=>{
     if(!press(p))return
     const a=p.action>=0?p.action:Math.min(2,Math.floor(p.x*3))
     if(s.stock[i][a])s.send[i]=a
   })
   if(++s.age<80)return
   s.age=0
   s.last=s.send.map((a,i)=>a===-1?s.stock[i].indexOf(Math.max(...s.stock[i])):a)
   s.last.forEach((a,i)=>{s.stock[i][a]--;s.stock[(i+1)%s.stock.length][a]++})
   s.send.fill(-1)
   s.order.forEach((a,i)=>{
     if(s.stock[i][a]<2)return
     s.pts[i]++;s.stock[i][a]-=2
     s.stock[i][choose(e,3)]++;s.stock[i][choose(e,3)]++
     s.order[i]=order(s,e,i)
   })
 },
 view(s,e,i){return {...s,send:s.send.map((v,j)=>j===i?v:-1)}},
 draw(c,s,e){
   clock(c,s.age,80,brown)
   const w=958/s.order.length
   word(c,'ORDERS',25,48,23,brown,'left','monospace')
   word(c,'SHIP RIGHT    →',976,48,23,brown,'right','monospace')
   s.order.forEach((v,i)=>{
     const x=20+w*(i+.5)
     box(c,x-w/2+2,84,w-4,216,brown)
     word(c,label(i,e),x,113,22,eggshell)
     token(c,v,x,197,Math.min(46,w*.3))
     word(c,'× 2',x,269,25,sand)
     const d=Math.min(25,w*.12)
     if(s.last.length){
       token(c,s.last[i],x-13,336,12)
       word(c,'→',x+18,335,26,brown)
     }
     let k=0
     s.stock[i].forEach((n,a)=>{for(let j=0;j<n;j++)token(c,a,x+(k++-1)*d*2.4,391,d)})
   })
   for(let i=0;i<3;i++){
     const x=21+321*i
     box(c,x,461,314,131,s.send[e.me]===i?coral:brown)
     token(c,i,x+49,526,22)
     word(c,goods[i]+' × '+s.stock[e.me][i],x+182,526,36,eggshell)
     if(!s.stock[e.me][i])line(c,x,461,x+314,592,6,sand)
   }
 },
 status:(s,e)=>'Need two '+goods[s.order[e.me]]+'  ·  '+local(s,e)
}

const cream='#f7f4ef',coal='#1d1513',wine='#ab1238'
const kinds=['crown','ring','wings','roots']
function inkblot(c,type,seed){
 let n=seed
 const rand=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}
 const lobes=Array.from({length:42},()=>[22+rand()*112,rand()*182-91,6+rand()*52,4+rand()*23,rand()*tau])
 const dust=Array.from({length:135},()=>[rand()*248,rand()*310-155,rand()**4*5])
 for(const side of [-1,1]){
   c.save();c.translate(500,271);c.scale(side,1)
   c.fillStyle=coal
   for(const args of lobes){c.beginPath();c.ellipse(...args,0,tau);c.fill()}
   for(const [x,y,r] of dust)disc(c,x,y,r,coal)
   for(let j=0;j<7;j++){
     c.beginPath()
     const k=(j+1)/7
     if(type===0)c.ellipse(k*112,-116,12,93-40*k,k*.4,0,tau)
     if(type===2)c.ellipse(145,6,183,21,k*1.2-.94,0,tau)
     if(type===3)c.ellipse(62*k,72,11,107+7*j,-k*.59,0,tau)
     c.fill()
   }
   if(type===1){disc(c,0,0,137,coal,34);disc(c,0,0,74,cream);disc(c,0,0,28,coal)}
   c.restore()
 }
}
function fresh(s,e){
 const n=e.players.length
 s.age=0;s.odd=n===2&&e.rand()<.5?-1:choose(e,n)
 const a=choose(e,4),b=(a+1+choose(e,3))%4
 s.blots=e.players.map((_,i)=>i===s.odd?b:a)
 s.seed=choose(e,9999)
 s.vote=scores(e).fill(-1);s.reveal=false
}
const blot={
 id:'blot-test',title:'Blot Test',duration:72,paper:cream,ink:coal,accent:wine,
 how:'Describe a private inkblot and find the person with a different print.',solo:'Read a witness statement',
 rules:'Describe your print out loud. With two seats, vote same or different. With three or more, tap the odd seat. Correct votes earn a point. A bot leaves a written clue.',
 buttons:['Same','Different'],
 init(e){const s={pts:scores(e)};fresh(s,e);return s},
 bot(s,e,i){return {tap:s.age===142,x:(s.odd+1.5)/e.players.length,
   action:s.age===142&&e.players.length===2?+(s.odd!==-1):-1}},
 step(s,e){
   if(s.age===240)fresh(s,e)
   const n=e.players.length
   if(++s.age<=184)e.players.forEach((p,i)=>{
     if(!press(p))return
     if(p.bot)s.vote[i]=e.rand()<.8?(n===2?+(s.odd!==-1):s.odd):choose(e,n)
     else if(n===2)s.vote[i]=p.action>=0?p.action:+(p.x>=.5)
     else if(p.action<0)s.vote[i]=Math.min(n-1,Math.floor(p.x*n))
   })
   if(s.age===184){
     s.reveal=true
     s.vote.forEach((v,i)=>{if(v===(n===2?+(s.odd!==-1):s.odd))s.pts[i]++})
   }
 },
 view(s,e,i){
   const {vote,blots,odd,...publicState}=s
   return {...publicState,print:blots[i]??-1,mine:vote[i]??-1,
     clues:blots.map((k,j)=>e.players[j].bot?kinds[k]:''),
     result:s.reveal?(blots.length===2?+(odd!==-1):odd):-1}
 },
 draw(c,s,e){
   clock(c,s.age,240,wine)
   const n=e.players.length
   word(c,s.reveal?'RESULT':'PRIVATE PRINT',27,45,24,wine,'left','monospace')
   word(c,n===2?'Compare':'Find the odd print',970,45,26,coal,'right','Georgia')
   if(s.print>=0)inkblot(c,s.print,s.seed)
   const w=1000/n
   for(let i=0;i<n;i++){
     const x=w*i,hit=s.reveal&&s.result===i,mine=s.mine===i
     if(s.clues[i])word(c,s.clues[i],x+w/2,506,23,coal,'center','Georgia')
     box(c,x+3,534,w-6,83,hit?wine:mine?coal:'#e5dfd9')
     const t=n===2?['Same','Different'][i]:label(i,e)
     word(c,t+(mine?' •':''),x+w/2,572,32,hit||mine?cream:coal)
   }
 },
 status:(s,e)=>(s.reveal?(s.mine===s.result?'Correct':'Miss'):'Describe before voting')+'  ·  '+local(s,e)
}
export default [trade,blot]
