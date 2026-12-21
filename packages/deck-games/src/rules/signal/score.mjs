import {TAU,clamp,vec,roll,score,seat,pair,press,act,localScore,page,label,rect,line,dot,heading,chime} from './tools.mjs'

// A score reflected about the middle note. Each bar has one composer.
const plum='#381637',cream='#ffeada',rouge='#c93536'
const pitch=[196,294,392],names=['Low','Mid','High']
function glyph(c,index,x,y,r,col){
 if(index===0)dot(c,col,x,y,r)
 else if(index===1)rect(c,col,x-r,y-r,2*r,2*r)
 else if(index===2){
  c.beginPath();c.moveTo(x,y-r*1.2);c.lineTo(x+r*1.1,y+r);c.lineTo(x-r*1.1,y+r);c.closePath();c.fillStyle=col;c.fill()
 }else dot(c,col,x,y,r*.9,2)
}
function blank(s,e){
 s.author=(s.author+1)%s.points.length
 s.song=[]
 s.lines=s.points.map(()=>[])
 s.plan=s.points.map(()=>roll(e,5)===0?roll(e,3):-1)
 s.built=0
}
const isRight=(s,i)=>s.lines[i].length===3&&s.lines[i].every((v,k)=>v===s.song[2-k])
export const palinode={
 id:'palinode',title:'Palinode',how:'One composer sends three notes and the others play them backward.',
 solo:'Trade phrases with a partner',rules:'The composer chooses three notes and the clock fills any blanks. Watch the replay, then enter all three backward. Score one for a correct answer and reward the composer if they supplied all three.',
 paper:cream,ink:plum,accent:rouge,duration:60,buttons:names,
 init(e){const s={...score(e),author:0};blank(s,e);return s},
 step(s,e){
  s.tick++
  const [,age]=page(s,200)
  if(age===0&&s.tick>1)blank(s,e)
  if(age===66)while(s.song.length<3)s.song.push(roll(e,3))
  e.players.forEach((p,i)=>{
   if(!press(p))return
   const note=p.action>=0?p.action:clamp(Math.floor(p.x*3),0,2)
   if(i===s.author&&age<66&&s.song.length<3){s.song.push(note);s.built++}
   if(i!==s.author&&age>=102&&age<174&&s.lines[i].length<3)s.lines[i].push(note)
  })
  if(age===174){
   for(let i=0;i<s.points.length;i++)if(i!==s.author&&isRight(s,i)){
    s.points[i]++
    if(s.built===3)s.points[s.author]++
   }
  }
 },
 bot(s,e,i){
  const [,a]=page(s,200)
  if(i===s.author&&[10,28,46].includes(a))return act(roll(e,3))
  const k=[116,134,152].indexOf(a)
  if(i!==s.author&&k>=0)return act((s.song[2-k]+(s.plan[i]===k?1:0))%3)
  return act()
 },
 draw(c,s,e){
  const [round,age]=page(s,200),mine=seat(e),author=s.author===mine
  const stage=age<66?0:age<102?1:age<174?2:3
  const beat=stage===1?Math.floor((age-66)/12):-1
  const call=[author?'Compose three notes':'Watch composer '+(s.author+1),'Hear the phrase',author?'Listen for the return':'Play it backward','Read the return'][stage]
  heading(c,plum,call,'BAR  '+pair(round+1)+' / 06')
  const end=[66,102,174,200][stage],start=[0,66,102,174][stage]
  rect(c,rouge,33,80,934*(end-age)/(end-start),5)
  const input=stage===0||stage===1?s.song:stage===2&&!author?s.lines[mine]:[...s.song].reverse()
  for(let i=0;i<3;i++){
   const x=184+i*316,y=199,col=i===beat?rouge:plum
   rect(c,col,x-149,y-90,298,180)
   glyph(c,input[i],x,y,i===beat?61:46,cream)
   label(c,cream,stage===2||stage===3?'←':'→',x+108,y,30,'center')
   glyph(c,i,x-49,y+121,10,plum)
   label(c,plum,names[i],x+9,y+121,23,'center')
  }
  const n=s.points.length,dx=924/n
  for(let i=0;i<n;i++){
   const x=38+dx*(i+.5),col=i===mine?rouge:plum
   const marks=i===s.author?s.song:s.lines[i]
   line(c,col,x-dx*.46,374,x+dx*.46,374,i===mine?5:1)
   label(c,col,i===mine?'YOU':'P '+(i+1),x,410,22,'center','monospace')
   for(let k=0;k<3;k++){
    const visible=stage===3||i===mine||(i===s.author&&stage<2)
    if(visible)glyph(c,marks[k],x+(k-1)*32,467,11,col)
    else dot(c,col,x+(k-1)*32,467,marks[k]===undefined?2:6)
   }
   const outcome=i===s.author?(stage===3&&s.built<3?'Auto':'Lead'):stage===3?(isRight(s,i)?'+1':'Miss'):marks.length+' / 3'
   label(c,col,outcome,x,527,22,'center')
   label(c,col,s.points[i]+(s.points[i]===1?' pt':' pts'),x,574,18,'center','monospace')
  }
  const event=stage===1?beat:input.length
  const hz=stage===0?pitch[s.song.at(-1)]:stage===1?pitch[s.song[beat]]:stage===2&&!author?pitch[input.at(-1)]:0
  chime(c,e,'palinode',[round,stage,event].join('.'),hz,.17)
 },
 status(s,e){
  const i=seat(e),age=page(s,200)[1],a=i===s.author
  const phase=age<66?(a?'Write '+s.song.length+'/3':'Listen'):age<102?'Replay':age<174?(a?'Wait':'Reverse '+s.lines[i].length+'/3'):a?'Done':isRight(s,i)?'Correct':'Missed'
  return phase+'  ·  '+localScore(s,e)
 }
}

const iron='#20231f',card='#e7e9d9',red='#b42e16'
function graph(s,e){
 const rotate=roll(e,8)
 s.target=s.points.map((_,i)=>(rotate+Math.floor(8*i/s.points.length))%8)
 s.track=s.target.map(v=>(v+1+roll(e,7))%8)
 s.held=0
 s.lock=false
}
export const ratchet={
 id:'ratchet-choir',title:'Ratchet Choir',how:'Slide your punch card until every note lines up with its socket.',
 solo:'Tune a mechanical quartet',rules:'Shift your solid dot into its ring, using the arrows or a tap on either side. Each match earns one point when the bar closes. Lock every row for one second to double it.',
 paper:card,ink:iron,accent:red,duration:64,buttons:['Shift left','Shift right'],bots:3,
 init(e){const s=score(e);graph(s,e);return s},
 step(s,e){
  s.tick++
  const [,age]=page(s,160)
  if(age===0&&s.tick>1)graph(s,e)
  if(!s.lock&&age<137){
   e.players.forEach((p,i)=>{
    if(!press(p))return
    const left=p.action===0||(p.action<0&&p.x<.5)
    s.track[i]=(s.track[i]+(left?7:1))%8
   })
   s.held=s.track.every((v,i)=>v===s.target[i])?s.held+1:0
   if(s.held>=20)s.lock=true
  }
  if(age===137)s.track.forEach((v,i)=>{if(v===s.target[i])s.points[i]+=s.lock?2:1})
 },
 bot(s,e,i){
  const go=(s.target[i]-s.track[i]+8)%8
  return act(go&&s.tick%12===i&&page(s,160)[1]>12?(go<=4?1:0):-1)
 },
 draw(c,s,e){
  const [round,age]=page(s,160),mine=seat(e),n=s.points.length,dy=414/n
  const cursor=Math.floor(age/10)%8
  const x=k=>177+90*k
  heading(c,iron,s.lock?'Octave locked × 2':age>=137?'Bar closed':'Put your dot in the ring','SCORE  '+pair(round+1)+' / 08')
  for(let k=0;k<8;k++)label(c,iron,pair(k+1),x(k),96,18,'center','monospace')
  rect(c,'#c5cbb7',x(cursor)-43,117,86,414)
  for(let i=0;i<n;i++){
   const y=117+(i+.5)*dy
   if(i===mine)rect(c,'#fffdf0',32,y-dy*.46,932,dy*.92)
   label(c,i===mine?red:iron,i===mine?'YOU':pair(i+1),60,y,22,'left','monospace')
   line(c,iron,34,y+dy/2,966,y+dy/2)
   line(c,iron,148,y,833,y)
   for(let k=0;k<8;k++)dot(c,iron,x(k),y,k===cursor?6:2)
   const k=s.track[i],matched=k===s.target[i]
   dot(c,iron,x(s.target[i]),y,19,2.7)
   dot(c,matched?iron:red,x(k),y,k===cursor?16:13)
   label(c,iron,matched?'✓':s.points[i],921,y,23,'center')
  }
  const count=s.track.filter((v,i)=>s.target[i]===v).length
  label(c,iron,count+' / '+n+' matched',40,578,21,'left','monospace')
  rect(c,iron,267,567,675,15)
  rect(c,red,267,567,675*(s.held?s.held/20:clamp((137-age)/137,0,1)),15)
  const index=s.track.indexOf(cursor)
  chime(c,e,'ratchet',Math.floor(Math.max(0,s.tick-1)/10),index<0?0:165*2**(index/7),.14,'triangle')
 },
 status(s,e){
  const i=seat(e)
  return (s.lock?'All locked':s.track[i]===s.target[i]?'Hold':'From '+(s.track[i]+1)+' to '+(s.target[i]+1))+'  ·  '+localScore(s,e)
 }
}

const mint='#a8fbdb',deep='#03243a',violet='#d0a7ff'
// Tune all the open pipes. A player's hand selects one of eight harmonics.
function pipes(s,e){
 const first=roll(e,8)
 s.targets=s.points.map((_,i)=>(first+3*i)%8)
 s.levels=s.levels.map((v,i)=>v===s.targets[i]?(v+3)%8:v)
 s.streak=0;s.success=false;s.hitAt=-1
}
const freqs=[130.81,164.81,196,246.94,261.63,329.63,392,493.88]
export const bellows={
 id:'bellows',title:'Bellows',how:'Tune the pipes and hold a chord together until the sound takes root.',
 solo:'Tune with two partners',rules:'Drag up or down to place your violet reed on its white line, or use the buttons. Hold all reeds together for 1.5 seconds for a bonus. Only the first successful lock counts each round.',
 paper:deep,ink:mint,accent:violet,duration:63,buttons:['Lower','Raise'],bots:2,
 init(e){const s={...score(e),levels:vec(e.players.length,3),last:vec(e.players.length,null),hits:0};pipes(s,e);return s},
 step(s,e){
  s.tick++
  const [,age]=page(s,140)
  if(age===0&&s.tick>1)pipes(s,e)
  if(s.success)return
  e.players.forEach((p,i)=>{
   const y=clamp(Math.floor((540-p.y*625)/52),0,7)
   if(p.action>=0)s.levels[i]=clamp(s.levels[i]+(p.action===1?1:-1),0,7)
   else if(p.down||p.tap||s.last[i]!==null&&s.last[i]!==y)s.levels[i]=y
   s.last[i]=y
  })
  const all=s.targets.every((v,i)=>v===s.levels[i])
  s.streak=all?s.streak+1:0
  if(s.streak>=30){s.success=true;s.hits++;s.hitAt=age}
  if(s.success||age===139)s.points.forEach((_,i)=>{
   if(s.levels[i]===s.targets[i])s.points[i]+=s.success?2:1
  })
 },
 bot(s,e,i){
  const n=s.levels[i],t=s.targets[i]
  return act(n!==t&&page(s,140)[1]>6&&s.tick%6===i%6?(n<t?1:0):-1)
 },
 draw(c,s,e){
  const [round,age]=page(s,140),n=s.points.length,mine=seat(e),dx=884/n
  heading(c,mint,s.success?'Chord held':s.streak?'Hold the chord':'Tune to the white lines','CHORD  '+(round+1)+' / 9')
  const y=k=>514-k*52
  for(let k=0;k<8;k++){
   label(c,mint,k+1,33,y(k),18,'center','monospace')
   line(c,'#2b535a',60,y(k),940,y(k))
  }
  for(let i=0;i<n;i++){
   const x=58+(i+.5)*dx,w=dx*.40,level=s.levels[i],target=s.targets[i]
   const tone=y(level),locked=level===target,col=locked?mint:violet
   label(c,i===mine?violet:mint,i===mine?'YOU':i+1,x,99,23,'center')
   line(c,'#498491',x-w,121,x-w,541)
   line(c,'#498491',x+w,121,x+w,541)
   c.beginPath()
   for(let k=0;k<=120;k++){
    const r=k/120
    const xx=x+w*.68*Math.sin(r*TAU*(level+1))*(locked ? .85 : .37+.18*Math.sin(s.tick/2))
    if(k===0)c.moveTo(xx,540)
    else c.lineTo(xx,540-r*(540-tone))
   }
   c.strokeStyle=col;c.lineWidth=2;c.stroke()
   rect(c,'#ffffff',x-w,y(target)-2,w*2,4)
   dot(c,col,x,tone,15)
   if(locked)dot(c,mint,x,tone,23+4*s.streak/30,2)
   label(c,deep,level+1,x,tone,18,'center')
  }
  rect(c,'#3a5a6a',58,570,884,12)
  rect(c,s.success||s.streak?mint:violet,58,570,884*(s.streak?s.streak/30:(140-age)/140),12)
  const phrase=Math.floor((age-s.hitAt)/5)
  const note=s.success?s.targets[(phrase+mine)%n]:s.levels[mine]
  const event=s.success?'chord'+phrase:'reed'+note
  chime(c,e,'bellows',round+'-'+event,s.success&&phrase>=4?0:freqs[note],.16)
 },
 status(s,e){const i=seat(e);return 'Reed '+(s.levels[i]+1)+' → '+(s.targets[i]+1)+'  ·  Chords '+s.hits+' / 9  ·  '+localScore(s,e)}
}
