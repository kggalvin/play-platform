import {tau,word,box,disc,line,cameo,choose,limit,press,scores,label} from './print.mjs'

// One person drives a bathysphere. The other displays receive the dive chart.
// The host sends a direction instead of the treasure coordinates to the pilot.
const lime='#ddff5a',sea='#002931',chalk='#a4e9db'
function dive(s,e){
 s.x=500;s.y=335;s.age=0;s.bearing=-1;s.hold=0
 const a=tau*e.rand()
 s.goal=[500+Math.cos(a)*352,330+Math.sin(a)*194]
 s.call=e.players.map(()=>-1)
}
function direction(s){const [a,b]=s.goal;return (Math.round(Math.atan2(b-s.y,a-s.x)*4/Math.PI)+8)%8}
const helm={
 id:'borrowed-eyes',title:'Borrowed Eyes',paper:sea,ink:chalk,accent:lime,duration:65,
 how:'Guide a pilot to a wreck only the crew can see.',solo:'Trade places with a diver',
 rules:'Pilots steer toward the arrows with a pointer. Crew tap the chart to send a direction. Hold over the wreck to recover it. The pilot changes after each dive.',
 buttons:['Signal wreck'],
 init(e){const s={pilot:0,count:0};dive(s,e);return s},
 bot(s,e,i){
   if(i!==s.pilot)return {action:Math.round(s.age*20)%8===0?0:-1}
   const a=s.bearing*Math.PI/4,d=s.bearing<0?0:58
   return {x:(s.x+d*Math.cos(a))/1000,y:(s.y+d*Math.sin(a))/625}
 },
 step(s,e){
   s.age+=e.dt
   const pilot=e.players[s.pilot]
   e.players.forEach((p,i)=>{
     if(i===s.pilot||!press(p))return
     s.call[i]=p.action===0?direction(s):(Math.round(Math.atan2(p.y*625-s.y,p.x*1000-s.x)*4/Math.PI)+8)%8
     s.bearing=s.call[i];s.from=i;s.sent=s.age
   })
   if(s.age-s.sent>1.3)s.bearing=-1
   const dx=pilot.x*1000-s.x,dy=pilot.y*625-s.y,k=Math.min(.23,9/Math.max(1,Math.hypot(dx,dy)))
   const near=Math.hypot(s.goal[0]-s.x,s.goal[1]-s.y)<53
   if(!near||!pilot.bot){s.x=limit(s.x+dx*k,55,945);s.y=limit(s.y+dy*k,115,565)}
   s.hold=near?s.hold+1:0
   if(s.hold>=7||s.age>12){
     if(s.hold>=7)s.count++
     s.pilot=(s.pilot+1)%e.players.length;dive(s,e)
   }
 },
 view(s,e,i){
   const {goal,...publicData}=s
   if(i!==s.pilot&&i>=0)publicData.goal=goal
   return publicData
 },
 draw(c,s,e){
   for(let j=0;j<60;j++){
     c.beginPath()
     for(let x=-10;x<1020;x+=10){
       const y=94+j*9+10*Math.sin(j*.19+x*.015)+5*Math.cos(x*.026-j*.27)
       c.lineTo(x,y)
     }
     c.strokeStyle=j%6?'#14454a':'#296366';c.lineWidth=1;c.stroke()
   }
   word(c,s.goal?'CREW   /   SIGNAL THE WRECK':'PILOT   /   FOLLOW THE SIGNAL',32,46,31,lime,'left')
   word(c,Math.ceil(12-s.age)+' s',960,46,32,chalk,'right','monospace')
   if(s.goal){
     const [x,y]=s.goal
     for(let j=0;j<5;j++)disc(c,x,y,16+9*j,lime,2)
     line(c,x-30,y-30,x+30,y+30,5,lime);line(c,x+30,y-30,x-30,y+30,5,lime)
   }
   const {x,y}=s
   disc(c,x,y,45,s.hold?lime:chalk)
   cameo(c,e,s.pilot,x,y,35,sea,chalk)
   if(s.bearing!==-1){
     c.save();c.translate(x,y);c.rotate(s.bearing*Math.PI/4)
     line(c,52,0,105,0,6,lime)
     for(const sign of [-1,1])line(c,85,18*sign,105,0,6,lime)
     c.restore()
   }
   if(s.hold)disc(c,x,y,49+s.hold*3,lime,4)
 },
 status:(s,e)=>'Wrecks '+s.count+'  ·  Pilot '+label(s.pilot,e)+(s.hold?'  ·  Hold here':'')
}

const ivory='#ffebca',brick='#9d2611',black='#241d13'
const floor=(i,n)=>120+380*i/(n-1)
const hotel={
 id:'hotel-portage',title:'Hotel Portage',paper:ivory,ink:black,accent:brick,duration:65,
 how:'Pass a passenger between neighboring lifts without a fall.',solo:'Run a three-lift hotel',bots:2,
 rules:'Move vertically to steer your lift. Line up with the next lift. Only the carrier can tap to pass. A missed transfer costs one delivery. Reverse direction at the end.',
 buttons:['Pass'],
 init(e){return {y:e.players.map((_,i)=>floor(i,e.players.length)),turn:0,way:1,deliveries:0,age:0,flash:0}},
 bot(s,e,i){
   const target=i===s.turn?s.y[i+s.way]:s.y[s.turn]+Math.sin(e.t*1.3+i)*53
   return {y:target/625,action:i===s.turn&&s.age>.75&&Math.abs(target-s.y[i])<43?0:-1}
 },
 step(s,e){
   const n=e.players.length
   s.age+=e.dt;s.flash=Math.max(0,s.flash-1)
   e.players.forEach((p,i)=>s.y[i]+=limit(limit(p.y*625,115,500)-s.y[i],-13,13))
   if(s.age>.3&&press(e.players[s.turn])){
     if(Math.abs(s.y[s.turn]-s.y[s.turn+s.way])<52){
       s.turn+=s.way
       if(s.turn===0||s.turn===n-1){s.way*=-1;s.deliveries++}
     }else {s.flash=11;s.deliveries=Math.max(0,s.deliveries-1)}
     s.age=0
   }
 },
 draw(c,s,e){
   const dx=932/s.y.length,next=s.turn+s.way
   const ok=Math.abs(s.y[s.turn]-s.y[next])<52
   word(c,s.flash?'MISSED':ok?'PASS NOW':'ALIGN LIFTS',33,42,38,brick,'left','Georgia')
   word(c,s.way>0?'EAST   →':'←   WEST',967,42,25,black,'right','monospace')
   box(c,34,83,932,464,s.flash?brick:black)
   s.y.forEach((y,i)=>{
     const x=34+dx*(i+.5),w=Math.min(dx-24,142)
     for(let j=0;j<12;j++)line(c,x-w/2,101+38*j,x+w/2,101+38*j,2,'#75634b')
     line(c,x-11,83,x-11,y,2,ivory);line(c,x+11,83,x+11,y,2,ivory)
     box(c,x-w/2,y-35,w,70,i===s.turn?brick:ivory)
     if(i===s.turn)camPassenger(c,e,i,x,y)
     else word(c,i===next?(s.way>0?'←':'→'):'·',x,y,45,black)
     word(c,label(i,e),x,584,23,i===s.turn?brick:black)
   })
   function camPassenger(c,e,i,x,y){
     if(!e.video(i,x-34,y-33,68,68))word(c,s.way>0?'→':'←',x,y,48,ivory)
   }
 },
 status:(s,e)=>'Deliveries '+s.deliveries+'  ·  '+label(s.turn,e)+' → '+label(s.turn+s.way,e)
}

// Vote for the route on one shared, changing map. Each empty district is
// reached once. Most votes win, and the rotating chair settles a tie.
const pink='#fe84cf',navy='#151328',paper='#ece8ff'
const moves=[[-1,0],[1,0],[0,-1],[0,1]]
function places(s){
 return moves.map(([x,y])=>[x+s.at%7,y+Math.floor(s.at/7)]).map(([x,y])=>x<0||x>=7||y<0||y>=5?-1:x+7*y)
}
const parliament={
 id:'night-council',title:'Night Council',paper:navy,ink:paper,accent:pink,duration:60,
 how:'Vote on the next move of a shared city walker.',solo:'Chair three opinionated voters',bots:3,
 rules:'Tap a neighboring block or an arrow. Every three seconds the most popular route wins. The chair breaks ties. Collect pink districts and avoid black ones.',
 buttons:['Left','Right','Up','Down'],
 init(e){return {at:17,chair:0,age:0,votes:e.players.map(()=>-1),score:0,
   city:Array.from({length:35},(_,i)=>i===17?0:choose(e,4)===0?-2:choose(e,3)===0?3:1)}},
 bot(s,e,i){
   const options=places(s)
   const pref=options.map((j,k)=>j<0?-99:s.city[j]+Math.sin(i*4+k*5+s.at)*2)
   const n=options[pref.indexOf(Math.max(...pref))]
   return {x:(210+96*(n%7))/1000,y:(135+96*Math.floor(n/7))/625,tap:s.age===8+i*2}
 },
 step(s,e){
   const options=places(s)
   e.players.forEach((p,i)=>{
     if(!press(p))return
     const x=p.x*1000-210-s.at%7*96,y=p.y*625-135-Math.floor(s.at/7)*96
     const d=p.action>=0?p.action:Math.abs(x)>Math.abs(y)?(x<0?0:1):(y<0?2:3)
     if(options[d]!==-1)s.votes[i]=d
   })
   if(++s.age>=60){
     const v=moves.map((_,k)=>s.votes.filter(a=>a===k).length+(s.votes[s.chair]===k ? .5 : 0))
     if(Math.max(...v)>0){s.at=options[v.indexOf(Math.max(...v))];s.score+=s.city[s.at];s.city[s.at]=0}
     s.votes.fill(-1);s.chair=(s.chair+1)%e.players.length;s.age=0
   }
 },
 draw(c,s,e){
   box(c,0,0,1000*(1-s.age/60),7,pink)
   word(c,'COUNCIL   /   '+label(s.chair,e)+' CHAIRS',42,45,26,paper,'left','monospace')
   word(c,'+3       +1       −2',936,45,25,pink,'right')
   const sites=places(s)
   s.city.forEach((v,i)=>{
     const x=210+i%7*96,y=135+Math.floor(i/7)*96,k=sites.indexOf(i)
     box(c,x-43,y-43,86,86,v===3?pink:v===1?paper:v<0?'#030209':'#322c52')
     if(i===s.at){cameo(c,e,s.chair,x,y,34,navy,pink);return}
     if(k>=0){
       word(c,'←→↑↓'[k],x,y-5,39,v>0?navy:paper)
       const votes=s.votes.flatMap((a,j)=>a===k?[j]:[])
       votes.forEach((j,n)=>disc(c,x+(n-(votes.length-1)/2)*10,y+29,4,j===e.me?'#0da564':v>0?navy:paper))
     }else word(c,v||'',x,y,22,v>0?navy:paper)
   })
 },
 status:(s,e)=>'City '+s.score+'  ·  '+(s.votes[e.me]<0?'Vote now':'Your vote '+'←→↑↓'[s.votes[e.me]])
}
export default [helm,hotel,parliament]
