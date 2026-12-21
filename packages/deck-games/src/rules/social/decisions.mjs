import {tau,word,box,disc,line,cameo,choose,press,local,scores,label,clock} from './print.mjs'

// Host keeps ballots and bidding cursors out of the frames until the reveal.
// Each vote is replaceable until the deadline. Timing is in host ticks.
function ballot(game,period,freeze){
 const start=(s,e)=>{
   s.age=0;s.choice=e.players.map(()=>-1);s.outcome=null
   game.deal(s,e)
 }
 return {...game,
   init(e){
     const s={pts:scores(e),round:0,...game.setup?.(e)}
     start(s,e);return s
   },
   bot(s,e,i){
     if(s.age===Math.floor(freeze*.59)+i*2)return game.decide(s,e,i)
     return {x:.5,y:.5}
   },
   step(s,e){
     if(s.age===period){s.round++;start(s,e)}
     if(++s.age>freeze)return
     e.players.forEach((p,i)=>{
       if(press(p))s.choice[i]=game.vote?game.vote(s,p,i):p.action>=0?p.action:Math.min(2,Math.floor(p.x*3))
     })
     if(s.age===freeze)s.outcome=game.resolve(s,e)
   },
   view(s,e,i){
     const {choice,...visible}=s
     return {...visible,choice:choice.map((v,j)=>s.outcome||i===j?v:-1),remaining:Math.max(0,freeze-s.age)}
   },
   status(s,e){return (s.outcome?s.outcome.note:game.hint(s,e))+'  ·  '+local(s,e)}
 }
}
const apricot='#fbb477',dark='#2a1225',hot='#ed4c3e'
const colors=[hot,'#b582f4',apricot],venues=['RUBY','IRIS','SOL']
const clubs=ballot({
 id:'velvet-rope',title:'Velvet Rope',paper:dark,ink:'#ffe7ce',accent:hot,duration:56,bots:3,
 how:'Find a club with space before the doors close.',solo:'Outguess the crowd',
 rules:'Pick one door in secret. If more people arrive than the posted capacity, nobody there scores. Smaller clubs pay more. Change your mind until closing.',
 buttons:['Ruby','Iris','Sol'],
 deal(s,e){
   const sizes=[1,Math.max(2,Math.ceil(e.players.length*.38)),Math.max(2,Math.ceil(e.players.length*.62))]
   const k=choose(e,3);s.max=sizes.map((_,i)=>sizes[(i+k)%3])
 },
 decide(s,e,i){
   const sample=choose(e,3)
   return {action:s.last?.[sample]>=s.max[sample]&&i%2?(sample+1)%3:sample}
 },
 resolve(s,e){
   const n=s.max.map((v,k)=>s.choice.filter(t=>t===k).length)
   s.last=n
   s.choice.forEach((v,i)=>{if(v>=0&&n[v]<=s.max[v])s.pts[i]+=Math.ceil(5/s.max[v])})
   return {note:'Doors closed'}
 },
 hint:(s,e)=>s.choice[e.me]<0?'Choose a door':'Going to '+venues[s.choice[e.me]],
 draw(c,s,e){
   clock(c,s.age,140,hot)
   s.max.forEach((cap,k)=>{
     const x=169+331*k,color=colors[k],chosen=k===s.choice[e.me]
     const list=s.choice.flatMap((a,i)=>a===k?[i]:[])
     const shut=s.outcome&&list.length>cap
     c.save()
     c.beginPath();c.arc(x,228,143,Math.PI,2*Math.PI);c.lineTo(x+143,555);c.lineTo(x-143,555);c.closePath()
     c.fillStyle=color;c.fill();c.clip()
     if(shut)for(let j=-500;j<500;j+=16)line(c,x+j,555,x+j+360,0,5,dark)
     else{
       for(let j=0;j<13;j++)disc(c,x,249,136-5*j,dark,1)
       disc(c,x,249,75,dark)
       word(c,cap,x,244,119,color,'center','Georgia')
       word(c,'CAPACITY',x,408,23,dark,'center','monospace')
       word(c,'+'+Math.ceil(5/cap),x,480,68,dark)
     }
     c.restore()
     word(c,venues[k],x,47,39,color,'center','Georgia')
     if(shut){box(c,x-141,226,282,65,dark);word(c,'FULL',x,257,44,color)}
     if(chosen)box(c,x-134,607,268,6,color)
     list.forEach((i,j)=>cameo(c,e,i,x+(j-(list.length-1)/2)*Math.min(47,250/list.length),562,Math.min(28,126/list.length),dark,color))
   })
 }
},140,99)

const ink='#041e13',money='#c1fcb5',red='#ff5732'
const auction=ballot({
 id:'face-value',title:'Face Value',paper:money,ink,accent:'#a12813',duration:64,bots:2,
 how:'Bid on living portraits with a budget that lasts eight lots.',solo:'Bid against collectors',
 rules:'Tap the price scale to submit a sealed bid. Only the highest bidder pays. A tie burns the portrait. Each portrait scores its printed value. Spend your 18 coins across eight lots.',
 buttons:['Bid 1','Bid 3','Bid 5'],
 setup:e=>({wallet:e.players.map(()=>18)}),
 deal(s,e){s.value=2+choose(e,8);s.subject=s.round%e.players.length},
 decide(s,e,i){return {x:(1+Math.round(s.value*e.rand()*.55))/9,tap:true}},
 vote(s,p,i){return Math.min(s.wallet[i],p.action>=0?[1,3,5][p.action]:Math.max(0,Math.min(8,Math.floor((p.x*1000-68)/96))))},
 resolve(s){
   const price=Math.max(...s.choice),i=s.choice.indexOf(price)
   if(price<=0||s.choice.lastIndexOf(price)!==i)return {note:price>0?'Tie · lot burned':'No bids'}
   s.pts[i]+=s.value;s.wallet[i]-=price
   return {note:'Seat '+(i+1)+' paid '+price}
 },
 hint:(s,e)=>s.wallet[e.me]+' coins left',
 draw(c,s,e){
   clock(c,s.age,160,ink)
   word(c,'LOT '+(s.round+1),30,56,27,ink,'left','monospace')
   word(c,s.wallet[e.me]+' LEFT',975,56,27,ink,'right','monospace')
   const x=500,y=230
   for(let j=0;j<78;j++){
     c.save();c.translate(x,y);c.rotate(j*Math.PI/39)
     c.beginPath();c.ellipse(0,0,365,80+s.value*8,0,0,tau);c.strokeStyle=ink;c.lineWidth=.75;c.stroke();c.restore()
   }
   disc(c,x,y,162,money);cameo(c,e,s.subject,x,y,148,money,ink)
   disc(c,803,334,76,red);word(c,'+'+s.value,803,334,69,ink,'center','Georgia')
   box(c,0,408,1000,217,money)
   if(s.outcome){
     const w=900/s.choice.length
     s.choice.forEach((a,i)=>{
       const x=50+w*(i+.5)
       word(c,label(i,e),x,461,23,ink)
       word(c,Math.max(0,a),x,548,75,ink,'center','Georgia')
     })
   }else{
     word(c,'YOUR SEALED BID',500,452,27,ink,'center','monospace')
     for(let j=0;j<9;j++){
       const x=68+96*j,selected=s.choice[e.me]===j
       if(selected)box(c,x,480,94,97,ink)
       word(c,j,x+47,532,52,selected?money:ink)
       if(j>s.wallet[e.me])line(c,x+20,560,x+74,500,4,red)
     }
   }
 }
},160,115)

const sea='#093ea0',sun='#ffe163',foam='#fcf8ed'
const raft=ballot({
 id:'life-raft',title:'Life Raft',paper:sea,ink:foam,accent:sun,duration:60,bots:3,
 how:'Catch fish for yourself or plug a leak for everyone.',solo:'Share a boat with three rivals',
 rules:'Choose Repair or Fish privately each tide. Each repair restores one plank. Each fisher gets two fish. If the hull hits zero, everyone loses their catch and starts over.',
 buttons:['Repair','Fish'],
 setup:e=>({hull:5,wrecks:0}),
 deal(s,e){s.damage=1+choose(e,Math.ceil(e.players.length*.64))},
 decide(s,e,i){return {action:s.hull<=s.damage+1||e.rand()<(i%2?.4:.3)?0:1}},
 vote:(s,p)=>p.action>=0?p.action:p.x<.5?0:1,
 resolve(s){
   const repairs=s.choice.filter(x=>x===0).length
   s.hull=Math.min(6,s.hull+repairs-s.damage)
   if(s.hull<=0){s.hull=5;s.wrecks++;s.pts.fill(0);return {note:'Shipwreck · catch lost'}}
   s.choice.forEach((v,i)=>{if(v===1)s.pts[i]+=2})
   return {note:repairs+' repairs'}
 },
 hint:(s,e)=>['Choose','Repair','Fish'][s.choice[e.me]+1],
 draw(c,s,e){
   clock(c,s.age,120,sun)
   word(c,'HULL    '+s.hull+' / 6',36,54,31,foam,'left')
   word(c,'LEAK    −'+s.damage,967,54,31,sun,'right')
   const h=380+(5-s.hull)*18
   for(let j=0;j<27;j++){
     const y=h+j*12
     c.beginPath()
     for(let x=-5;x<=1005;x+=5)c.lineTo(x,y+9*Math.sin(e.t*1.3+x*.019+j*.17)+5*Math.cos(x*.034-e.t+j))
     c.strokeStyle=foam;c.lineWidth=j%3===0?3:1;c.stroke()
   }
   for(let j=0;j<6;j++)box(c,85+j*139,h-37,134,25,j<s.hull?sun:'#132865')
   const w=820/s.choice.length
   s.choice.forEach((a,i)=>{
     const x=90+(i+.5)*w
     cameo(c,e,i,x,h-121,Math.min(66,w*.43),sea,foam)
     word(c,a<0?'·':a?'FISH':'FIX',x,h-218,25,sun,'center','monospace')
   })
   for(const [j,t] of ['REPAIR','FISH'].entries()){
     box(c,j*455+65,511,414,82,s.choice[e.me]===j?sun:foam)
     word(c,t,j*455+272,551,40,sea)
   }
 }
},120,81)
export default [clubs,auction,raft]
