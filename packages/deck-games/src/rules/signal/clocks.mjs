import {TAU,clamp,vec,roll,score,seat,pair,press,act,localScore,page,ms,label,rect,line,dot,heading,chime} from './tools.mjs'

// An eclipse. There is deliberately no progress indicator during the estimate.
const night='#0b1420',bone='#f8f2db',sun='#ffc849'
function eclipse(s,e){
 s.goal=50+10*roll(e,6)
 s.stop=vec(s.points.length,null)
 s.plan=s.points.map(()=>s.goal+roll(e,27)-13)
}
export const deadAir={
 id:'dead-air',title:'Dead Air',how:'Stop a hidden clock as close as possible to the announced time.',
 solo:'Race an unseen clock',rules:'When the sun disappears, count the requested seconds and tap once. Land within a quarter second for three points, half a second for two, or one second for one.',
 paper:night,ink:bone,accent:sun,duration:60,buttons:['Stop clock'],
 init(e){const s=score(e);eclipse(s,e);return s},
 step(s,e){
  s.tick++
  const [,age]=page(s,200)
  if(!age&&s.tick>1)eclipse(s,e)
  if(age>=32&&age<156)e.players.forEach((p,i)=>{
    if(s.stop[i]===null&&press(p))s.stop[i]=age-32
  })
  if(age===156)s.stop.forEach((mark,i)=>{
   if(mark===null)return
   const delta=Math.abs(mark-s.goal)
   s.points[i]+=delta<=5?3:delta<=10?2:delta<=20?1:0
  })
 },
 bot(s,e,i){return act(s.tick%200===32+s.plan[i]?0:-1)},
 draw(c,s,e){
  const [round,age]=page(s,200),mine=seat(e),result=age>=156,wait=age<32
  const call=wait?'Count when the sun goes out':result?'Drift from target':s.stop[mine]===null?'Count now · tap to stop':'Time sealed'
  heading(c,bone,call,'ORBIT  '+pair(round+1)+' / 06')
  const x=340,y=329
  for(let i=0;i<90;i++){
   const a=i*TAU/90,l=198+(i%5?12:28)
   line(c,i%5?'#354757':bone,x+191*Math.cos(a),y+191*Math.sin(a),x+l*Math.cos(a),y+l*Math.sin(a),1.4)
  }
  dot(c,sun,x,y,175,2)
  if(wait||result){
   c.save()
   c.beginPath();c.arc(x,y,169,0,TAU);c.clip()
   for(let i=-160;i<165;i+=9)rect(c,sun,x-175,y+i,350,Math.max(1,4.2+i/60))
   c.restore()
  }
  rect(c,night,166,267,350,124)
  label(c,wait||result?bone:sun,(s.goal/20).toFixed(1)+'s',x,y+5,92,'center','serif',400)
  label(c,bone,result?'OFFSET':'SCORE',940,108,18,'right','monospace')
  const n=s.points.length,dy=Math.min(56,406/n)
  s.points.forEach((points,i)=>{
   const cy=325+dy*(i-(n-1)/2)
   const col=i===mine?sun:bone
   line(c,'#526373',622,cy+dy/2,940,cy+dy/2)
   label(c,col,i===mine?'YOU':'P '+(i+1),624,cy,22,'left','monospace')
   label(c,col,result?(s.stop[i]===null?'—':ms(s.stop[i]-s.goal)):points,936,cy,25,'right','monospace')
  })
  label(c,sun,result?round===5?'Final eclipse':'Next eclipse shortly':'One stop per eclipse',620,559,21)
  chime(c,e,'dead-air',round*3+(wait?0:result?2:1),wait?0:result?440:165,.19)
 },
 status(s,e){
  const a=page(s,200)[1],at=s.stop[seat(e)]
  const message=a<32?'Wait for darkness':a>=156?(at===null?'Missed':ms(at-s.goal)):at===null?'Count now':'Stopped'
  return (s.goal/20)+' s  ·  '+message+'  ·  '+localScore(s,e)
 }
}

const chalk='#f4f1dd',blue='#102694',pulse='#ff562d'
const slot=30
function turn(s){
 const n=s.points.length,[k,age]=page(s,slot),index=k%n
 const dir=Math.floor(k/n)%2?-1:1
 return {k,age,dir,active:dir===1?index:n-1-index}
}
export const baton={
 id:'turnstile',title:'Turnstile',how:'Catch a passing hand before it leaves your arc and keep the chain alive.',
 solo:'Pass with three partners',rules:'Tap when the hand enters the orange arc at your number. A miss breaks the shared streak. The hand reverses at the end of each lap.',
 paper:chalk,ink:blue,accent:pulse,duration:60,buttons:['Catch'],bots:3,
 init(e){return {...score(e),hit:false,chain:0,best:0,missed:false,aim:16}},
 step(s,e){
  s.tick++
  const {age,active}=turn(s)
  if(!age){
   s.missed=s.tick>1&&!s.hit
   if(s.missed)s.chain=0
   s.hit=false
   s.aim=roll(e,9)===0?31:11+roll(e,13)
  }
  if(!s.hit&&age>=7&&press(e.players[active])){
   s.hit=true
   s.points[active]++
   s.best=Math.max(s.best,++s.chain)
  }
  if(age===slot-1&&!s.hit){s.missed=true;s.chain=0}
 },
 bot(s,e,i){return act(turn(s).active===i&&page(s,slot)[1]+1===s.aim?0:-1)},
 draw(c,s,e){
  const {k,age,active,dir}=turn(s),mine=seat(e),n=s.points.length,da=TAU/n
  const a=da*(active+(dir===1?age/slot:1-age/slot))-Math.PI/2
  const x=338,y=313
  dot(c,blue,x,y,265,2)
  for(let j=0;j<90;j++){
   const b=j*TAU/90
   line(c,blue,x+251*Math.cos(b),y+251*Math.sin(b),x+261*Math.cos(b),y+261*Math.sin(b))
  }
  for(let i=0;i<n;i++){
   const b=da*i-Math.PI/2,m=b+da/2
   const selected=i===active
   const l=b+(selected&&dir===1?da*7/slot:0),r=b+da-(selected&&dir<0?da*7/slot:0)
   c.beginPath();c.arc(x,y,200,l+.017,r-.017)
   c.strokeStyle=selected&&!s.hit?pulse:blue;c.lineWidth=selected?82:64;c.stroke()
   const tx=x+200*Math.cos(m),ty=y+200*Math.sin(m)
   if(i===mine)dot(c,chalk,tx,ty,28)
   label(c,i===mine?blue:chalk,i+1,tx,ty,32,'center')
  }
  line(c,blue,x,y,x+148*Math.cos(a),y+148*Math.sin(a),3)
  dot(c,blue,x,y,71)
  label(c,chalk,s.chain,x,y+1,55,'center')
  dot(c,chalk,x+247*Math.cos(a),y+247*Math.sin(a),16)
  dot(c,pulse,x+247*Math.cos(a),y+247*Math.sin(a),12)
  label(c,blue,'YOU  '+(mine+1),667,110,27,'left','monospace')
  const urgency=s.hit?'Caught':active===mine?(age<7?'Ready':'Tap now'):'Watch '+(active+1)
  label(c,blue,urgency,660,218,62)
  label(c,blue,dir===1?'Clockwise':'Reverse',665,286,26)
  rect(c,blue,667,333,272,2)
  label(c,blue,'Best chain   '+s.best,667,385,26)
  label(c,blue,'Your hits    '+s.points[mine],667,435,26)
  label(c,blue,s.missed&&!s.hit?'Chain broken':'Keep it moving',667,537,23,'left','serif',400)
  chime(c,e,'turnstile',k*2+Number(s.hit),s.hit?220*Math.pow(2,(active%7)/7):0,.14,'triangle')
 },
 status(s,e){return 'You '+(seat(e)+1)+'  ·  '+(s.hit?'Caught':('Turn '+(turn(s).active+1)))+'  ·  Chain '+s.chain+'  ·  Best '+s.best}
}

// Commit to one of three travel times. Distance along the rail is elapsed
// flight time, so different speeds hit the same gate on the same frame.
const sea='#063d3d',foam='#d7faed',lemon='#d9fa40'
const times=[15,30,45]
function mail(s,e){
 s.arrive=60+roll(e,26)
 s.sent=s.points.map(()=>null)
 s.plan=s.points.map(()=>[roll(e,3),roll(e,25)-12])
}
export const futurePost={
 id:'future-post',title:'Future Post',how:'Choose a travel time and send a note to an opening in the future.',
 solo:'Deliver ten notes',rules:'Launch once per gate using a flight time close to the countdown. A note earns two points within 0.15 s and one within 0.4 s. Tapping the track launches a 1.5 s note.',
 paper:sea,ink:foam,accent:lemon,duration:60,buttons:['0.75 s','1.5 s','2.25 s'],
 init(e){const s=score(e);mail(s,e);return s},
 step(s,e){
  s.tick++
  const age=page(s,120)[1]
  if(!age&&s.tick>1)mail(s,e)
  e.players.forEach((p,i)=>{
   if(!s.sent[i]&&age<s.arrive&&press(p)){
    const travel=times[p.action]??30
    s.sent[i]={from:age,to:age+travel}
   }
   const parcel=s.sent[i]
   if(parcel&&age===parcel.to){
    const err=Math.abs(parcel.to-s.arrive)
    s.points[i]+=err<=3?2:err<=8?1:0
   }
  })
 },
 bot(s,e,i){
  const [option,bias]=s.plan[i]
  return act(s.tick%120===s.arrive-times[option]+bias?option:-1)
 },
 draw(c,s,e){
  const [round,age]=page(s,120),mine=seat(e),n=s.points.length,wait=s.arrive-age
  const mineSent=s.sent[mine],late=wait < -8
  heading(c,foam,!mineSent?(wait>0?'Choose a flight time':'Gate closed'):age>=mineSent.to?'Delivered':late?'Too late':'In transit','GATE  '+pair(round+1)+' / 10')
  const open=Math.abs(wait)<=8
  label(c,lemon,wait>=0?(wait/20).toFixed(2)+' s':open?'OPEN':'CLOSED',36,139,67,'left','monospace')
  label(c,foam,'ARRIVE  ± 0.40 s',957,138,27,'right','monospace')
  const dy=356/n
  rect(c,open?lemon:'#376666',740,211,12,356)
  for(let i=0;i<n;i++){
   const y=211+(i+.5)*dy,m=s.sent[i],col=i===mine?lemon:foam
   line(c,'#55807a',111,y,740,y,1.5)
   for(let j=0;j<=25;j++)line(c,foam,111+j*24,y-3,111+j*24,y+3)
   label(c,col,i===mine?'YOU':i+1,43,y,22,'left','monospace')
   if(m){
    const travel=m.to-m.from
    const x=111+632*clamp((age-m.from)/travel,0,1)
    rect(c,col,x-21,y-11,42,22)
    line(c,sea,x-21,y-11,x,y+3,1.5);line(c,sea,x+21,y-11,x,y+3,1.5)
    const err=m.to-s.arrive
    const value=late&&m.to>age?'Too late':age>=m.to?(Math.abs(err)<=8?'+'+(Math.abs(err)<=3?2:1)+'  ':'')+ms(err):(travel/20).toFixed(2)+' s'
    label(c,col,value,960,y,20,'right','monospace')
   }else label(c,col,wait>0?'·':'—',960,y,21,'right')
  }
  const delivered=mineSent&&age>=mineSent.to
  chime(c,e,'post',round*3+(delivered?2:mineSent?1:0),delivered?(Math.abs(mineSent.to-s.arrive)<=8?578:130):mineSent?269:0,.12)
 },
 status(s,e){
  const age=page(s,120)[1],mine=s.sent[seat(e)]
  return (mine?(age>=mine.to?ms(mine.to-s.arrive):age>s.arrive+8?'Too late':'In flight'):age>=s.arrive?'Missed':'Ready to send')+'  ·  '+localScore(s,e)
 }
}
