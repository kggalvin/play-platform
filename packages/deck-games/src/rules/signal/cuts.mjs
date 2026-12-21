import {TAU,clamp,vec,roll,score,seat,pair,press,act,localScore,page,label,rect,line,dot,heading,chime} from './tools.mjs'

// The question is revealed after the exposure. Every observer sees the same
// cuts, even when someone has no camera or leaves the feed unmasked.
const film='#1d151a',stock='#f6edca',lamp='#fe6d47'
function shoot(s,e){
 const n=s.points.length
 s.order=Array.from({length:n},(_,i)=>i)
 for(let i=n-1;i>0;i--){
  const j=roll(e,i+1)
  ;[s.order[i],s.order[j]]=[s.order[j],s.order[i]]
 }
 s.first=roll(e,2)===0
 s.picks=vec(n,-1)
 s.delay=s.points.map(()=>roll(e,20))
}
const right=s=>s.first?s.order[0]:s.order.at(-1)
const ends=(k,n)=>14+Math.floor(60*k/n)
export const shutterOrder={
 id:'afterimage',title:'Afterimage',how:'Watch the shutters, then identify which one opened first or last.',
 solo:'Read four exposures',rules:'Watch the numbered shutters open in sequence. When the question appears, tap a strip or use Previous and Next to mark your answer. Each correct pick earns one point.',
 paper:film,ink:stock,accent:lamp,duration:60,buttons:['Previous','Next'],bots:3,
 init(e){const s=score(e);shoot(s,e);return s},
 step(s,e){
  s.tick++
  const age=page(s,150)[1],n=s.points.length
  if(!age&&s.tick>1)shoot(s,e)
  if(age>=80&&age<128)e.players.forEach((p,i)=>{
   if(!press(p))return
   if(p.action<0)s.picks[i]=clamp(Math.floor(p.x*n),0,n-1)
   else if(s.picks[i]<0)s.picks[i]=p.action===0?n-1:0
   else s.picks[i]=(s.picks[i]+(p.action===0?-1:1)+n)%n
  })
  if(age===128)s.picks.forEach((k,i)=>{if(k===right(s))s.points[i]++})
 },
 bot(s,e,i){
  const go=s.tick%150===89+s.delay[i],n=s.points.length
  const target=(right(s)+(s.delay[i]%5===0?1:0))%n
  return {...act(-1,(target+.5)/n),tap:go}
 },
 draw(c,s,e){
  const [round,age]=page(s,150),n=s.points.length,mine=seat(e),dx=1000/n
  const ask=age>=80&&age<128,answer=age>=128
  const prompt=ask?(s.first?'Which opened first?':'Which opened last?'):answer?
   (s.first?'First':'Last')+' exposure  '+pair(right(s)+1):'Watch the order'
  heading(c,stock,prompt,'REEL  '+pair(round+1)+' / 08')
  const key=answer?right(s):s.picks[mine]
  let opened=0
  for(let i=0;i<n;i++){
   const x=dx*i+5,w=dx-10,y=132,h=337,k=s.order.indexOf(i),at=age-ends(k,n)
   const on=at>=0
   if(on)opened++
   const select=i===key,light=select?lamp:stock
   rect(c,light,x,y-43,w,h+91)
   label(c,film,pair(i+1),x+w/2,y-20,25,'center','monospace')
   rect(c,film,x,y,w,h)
   c.save()
   c.beginPath();c.rect(x,y,w,h);c.clip()
   if(on){
    // A synthetic print keeps camera-free play equally legible.
    rect(c,at<4?'#ff8a66':'#b49981',x,y,w,h)
    for(let j=0;j<20;j++)dot(c,film,x+w*.5,y+130+(i%3)*37,8+j*(w+110)/31,2)
    e.video?.(i,x,y,w,h)
    rect(c,stock,x,y,w,Math.max(0,1-at/4)*h)
   }else {
    for(let j=-h;j<w;j+=11)line(c,'#654545',x+j,y,x+j+h,y+h)
   }
   c.restore()
   if(answer)label(c,film,'#'+(k+1),x+w/2,493,21,'center','monospace')
   else for(let j=0;j<4;j++)rect(c,film,x+w*(.125+j*.25)-5,487,10,13)
   if(ask&&select)rect(c,lamp,x,525,w,9)
  }
  const message=answer?(s.picks[mine]===right(s)?'Correct  +1':'Your pick  '+(s.picks[mine]<0?'—':pair(s.picks[mine]+1))):ask?'Select a strip':'Hold your pick'
  label(c,stock,message,31,575,24)
  if(ask){
   rect(c,stock,344,572,610,3)
   rect(c,lamp,344,565,610*(128-age)/48,16)
  }else{
   const width=580/n
   for(let i=0;i<n;i++){
    const x=384+width*(i+.5)
    label(c,i===mine?lamp:stock,(i+1)+'·'+s.points[i],x,576,19,'center','monospace')
   }
  }
  chime(c,e,'afterimage',round*10+opened,opened?233+18*opened:0,.052,'triangle')
 },
 status(s,e){
  const age=page(s,150)[1],pick=s.picks[seat(e)]
  const q=age<80?'Watch':(s.first?'First':'Last')+(age>=128?' was '+(right(s)+1):' · Pick '+(pick<0?'—':pick+1))
  return q+'  ·  '+localScore(s,e)
 }
}

const rose='#ffcee2',wine='#42172e',jade='#006250'
function bids(s,e){
 s.claims=vec(s.points.length,false)
 s.plan=s.points.map(()=>[8+roll(e,44),roll(e,100)])
 s.winner=-1
 s.paid=0
}
export const silentAuction={
 id:'silence-auction',title:'Silence Auction',how:'Collect a growing prize by being the only voice at the deadline.',
 solo:'Outwait two bidders',rules:'Claim the pot or withdraw until the bar closes. If exactly one player claims, they win it all. Two or more claims add one point to the next pot and silence adds two.',
 paper:rose,ink:wine,accent:jade,duration:60,buttons:['Claim','Withdraw'],bots:2,
 init(e){const s={...score(e),pot:2};bids(s,e);return s},
 step(s,e){
  s.tick++
  const age=page(s,100)[1]
  if(!age&&s.tick>1)bids(s,e)
  if(age<74)e.players.forEach((p,i)=>{
   if(press(p))s.claims[i]=p.action===0?true:p.action===1?false:!s.claims[i]
  })
  if(age===74){
   const n=s.claims.filter(Boolean).length
   if(n===1){
    s.winner=s.claims.indexOf(true)
    s.paid=s.pot
    s.points[s.winner]+=s.pot
    s.pot=2
   }else s.pot+=n?1:2
  }
 },
 bot(s,e,i){
  const [when,risk]=s.plan[i],a=s.tick%100,n=s.claims.filter(Boolean).length
  if(a===when&&risk<(n===0?68:16)+Math.min(17,s.pot*2))return act(0)
  if(a===when+17&&s.claims[i]&&n>1&&risk>=25)return act(1)
  return act()
 },
 draw(c,s,e){
  const [round,age]=page(s,100),mine=seat(e),n=s.points.length,closed=age>=74
  const count=s.claims.filter(Boolean).length
  const outcome=s.winner>=0?(s.winner===mine?'You win':'Player '+(s.winner+1)+' wins'):count?'Collision  +1':'Silence  +2'
  const call=closed?outcome:s.claims[mine]?'You have claimed':'Claim or wait'
  heading(c,wine,call,'LOT  '+pair(round+1)+' / 12')
  const tint=count===1?jade:wine
  const left=closed?0:1-age/74
  rect(c,wine,33,87,934,2)
  rect(c,tint,33,79,934*left,18)
  // Misregistered guilloché rosette behind the rotating account.
  const cx=273,cy=348
  for(let p=0;p<2;p++){
   c.beginPath()
   for(let j=0;j<=600;j++){
    const a=j*TAU/600,r=180+35*Math.sin(23*a+(p?1:-1)*(round+age*.019))
    const x=cx+r*Math.cos(a),y=cy+r*Math.sin(a)
    if(!j)c.moveTo(x,y);else c.lineTo(x,y)
   }
   c.strokeStyle=p?tint:wine;c.lineWidth=1.5;c.stroke()
  }
  label(c,wine,s.paid||s.pot,cx,cy-7,s.pot>=10||s.paid>=10?137:172,'center','serif',400)
  label(c,wine,s.paid?'PAID':closed?'NEXT POT':'POT',cx,cy+94,20,'center','monospace')
  const dy=Math.min(53,379/n)
  for(let i=0;i<n;i++){
   const y=348+(i-(n-1)/2)*dy,col=s.claims[i]?rose:wine
   if(s.claims[i])rect(c,tint,520,y-dy*.48,437,dy*.96)
   line(c,wine,520,y+dy*.5,957,y+dy*.5)
   label(c,col,i===mine?'YOU':'P '+(i+1),538,y,22,'left','monospace')
   label(c,col,s.claims[i]?'CLAIM':'—',727,y,23,'center','monospace')
   label(c,col,s.points[i],936,y,25,'right','monospace')
  }
  label(c,tint,count===1?'One claim':count+' claims',520,580,25)
  chime(c,e,'auction',round*2+Number(closed),closed?(s.paid?392:130):0,.24)
 },
 status(s,e){
  const count=s.claims.filter(Boolean).length
  return (s.paid?'P'+(s.winner+1)+' wins '+s.paid:'Pot '+s.pot+' · '+count+' claims')+'  ·  '+localScore(s,e)
 }
}
