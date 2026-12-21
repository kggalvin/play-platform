import {aim,bar,circle,hit,line,path,text,ticks} from './ink.mjs'
const paper='#1528be',ink='#fff9e9',accent='#fff357'
const size=103,left=139.5,top=119
const X=x=>left+(x+.5)*size,Y=y=>top+(y+.5)*size
const xy=j=>[X(j%7),Y(Math.floor(j/7))]
function cell(p){
  const x=Math.floor((p.x*1000-left)/size),y=Math.floor((p.y*625-top)/size)
  return x>=0&&x<7&&y>=0&&y<4?y*7+x:-1
}
function trace(s,tiles){
  let x=0,y=s.entry,d=1
  const route=[[left-52,Y(y)]],touch=[]
  while(x>=0&&x<7&&y>=0&&y<4&&touch.length<57){
    const j=y*7+x
    route.push([X(x),Y(y)])
    touch.push(j)
    d=tiles[j]?3-d:d^1
    x+=[0,1,0,-1][d]
    y+=[-1,0,1,0][d]
  }
  route.push([X(x),Y(y)])
  return {route,touch,exit:x+','+y}
}
function board(s,e){
  s.entry=Math.floor(e.rand()*4)
  s.tiles=ticks(28,()=>e.rand()<.5?1:0)
  const initial=trace(s,s.tiles)
  // Construct the gate by following a real path after a few legal turns.
  const trial=s.tiles.slice()
  let goal=null
  for(let i=0;i<Math.min(5,s.points+2);i++){
    const {touch}=trace(s,trial)
    trial[touch[Math.floor(e.rand()*touch.length)]]^=1
    const next=trace(s,trial)
    if(next.exit!==initial.exit)goal=next
  }
  // Flipping a mirror on a loop can leave the same exit. In that case
  // route a provably reachable U-turn through two cells of the first column.
  if(!goal){
    const bounce=s.tiles.slice()
    const down=s.entry<3
    bounce[s.entry*7]=down?1:0
    bounce[(s.entry+(down?1:-1))*7]=down?0:1
    goal=trace(s,bounce)
    if(goal.exit===initial.exit){
      bounce[s.entry*7]^=1
      if(s.entry>0&&s.entry<3)bounce[(s.entry-1)*7]=1
      goal=trace(s,bounce)
    }
  }
  s.goal=goal.exit
  s.gate=goal.route.at(-1)
  s.hold=s.idle=0
}

export default {
  id:'elbow-room',title:'Elbow Room',how:'Turn the mirrors to route a yellow ray into the open ring.',solo:'Solve with a helper',
  rules:'Tap a diagonal to flip it. Bend the yellow path from the filled dot to the empty ring. Keep it connected for half a second.',
  ink,paper,accent,duration:60,buttons:['Turn mirror'],
  init(e){
    const s={points:0}
    board(s,e)
    return s
  },
  bot(s,e,i){
    if(s.idle<7||i!==e.players.findIndex(p=>p.bot))return aim(950,570)
    const {touch}=trace(s,s.tiles)
    const j=touch.find(q=>{
      const tmp=s.tiles.slice()
      tmp[q]^=1
      return trace(s,tmp).exit===s.goal
    })??touch[Math.floor(touch.length/2)]
    return aim(...xy(j),true)
  },
  step(s,e){
    s.idle+=e.dt
    const touched=new Set()
    e.players.forEach(p=>{
      const j=cell(p)
      if(j>=0&&hit(p)&&!touched.has(j)){
        s.tiles[j]^=1
        touched.add(j);s.idle=0
      }
    })
    if(trace(s,s.tiles).exit===s.goal)s.hold+=e.dt
    else s.hold=0
    if(s.hold>=.5){s.points++;board(s,e)}
  },
  draw(c,s,e){
    const {route}=trace(s,s.tiles)
    text(c,'ROUTES  '+s.points,28,32,25,ink,'left',true)
    text(c,s.hold?'HOLD':'TURN  /  90°',972,32,24,accent,'right',true)
    for(let j=0;j<28;j++){
      const [x,y]=xy(j),r=s.tiles[j]?35:-35
      c.fillStyle='#263ccc'
      c.fillRect(x-49,y-49,98,98)
      line(c,x-35,y-r,x+35,y+r,ink,7)
    }
    e.players.forEach((p,i)=>{
      const j=cell(p)
      if(j<0)return
      const [x,y]=xy(j)
      if(e.me===i){
        c.strokeStyle=accent;c.lineWidth=4
        c.strokeRect(x-48,y-48,96,96)
      }else text(c,i+1,x-33,y-32,19,ink)
    })
    c.lineJoin='round'
    path(c,route,null,'#101b86',17)
    path(c,route,null,accent,9)
    const at=(e.t*4)%(route.length-1),k=Math.floor(at),r=at-k
    const [a,b]=route[k],[x,y]=route[k+1]
    circle(c,a+(x-a)*r,b+(y-b)*r,11,ink,paper,3)
    circle(c,...route[0],18,accent)
    circle(c,...s.gate,30,s.hold?accent:null,accent,5)
    if(!s.hold)circle(c,...s.gate,21,null,accent,2)
    bar(c,0,619,1000,6,s.hold*2,accent,paper)
  },
  status(s,e){return s.points+' routes · '+(s.hold?'Connected':'Turn a mirror')}
}
