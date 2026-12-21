import {aim,badge,bar,clamp,circle,line,path,scores,text,ticks} from './ink.mjs'
const ink='#28251c',paper='#fbf5dc',accent='#b43a15'
const dyes=['#fbaf94','#92d1b2','#d8bcfe','#f6d856','#7dbbde','#d8e28a','#f0acd6','#cfbd99']
const dot=(p)=>[Math.round(clamp(p.x*1000,43,957)),Math.round(clamp(p.y*625,103,515))]
const distance=([x,y],[a,b])=>(x-a)**2+(y-b)**2
const place=(s,e)=>e.players.map((p,i)=>s.locks[i]||dot(p))
function owner(points,star){
  let best=Infinity,winner=-1
  points.forEach((p,i)=>{
    const d=distance(p,star)
    if(d===best)winner=-1
    if(d<best){best=d;winner=i}
  })
  return winner
}
function territory(points,i){
  let poly=[[20,80],[980,80],[980,538],[20,538]]
  const me=points[i]
  for(let j=0;j<points.length;j++){
    if(i===j)continue
    const them=points[j],side=p=>distance(p,me)-distance(p,them)
    const next=[]
    poly.forEach((a,k)=>{
      const b=poly[(k+1)%poly.length]
      const x=side(a),y=side(b)
      if(x<=0)next.push(a)
      if((x<=0)!==(y<=0))next.push([a[0]+(b[0]-a[0])*x/(x-y),a[1]+(b[1]-a[1])*x/(x-y)])
    })
    poly=next
  }
  return poly
}
function refresh(s,e){
  s.time=0
  s.locks=e.players.map(()=>null)
  s.stars=ticks(24,i=>[80+(i%6)*153+Math.floor(e.rand()*70),117+Math.floor(i/6)*112+Math.floor(e.rand()*55),i%5===0?3:1])
}

export default {
  id:'minor-estates',title:'Minor Estates',how:'Claim the most dots by moving your flag before the borders freeze.',solo:'Play against two cartographers',bots:2,
  rules:'Move your numbered flag. Each dot belongs to its nearest flag at the bell. Diamonds count triple. Press Plant flag early for two extra points.',
  ink,paper,accent,duration:56,buttons:['Plant flag'],
  init(e){
    const s={points:e.players.map(()=>0)}
    refresh(s,e)
    return s
  },
  bot(s,e,i){
    const star=s.stars[((i*5+Math.floor(e.t/7)*7)%24)]
    return {...aim(star[0]+100*Math.sin(i+s.time),star[1]+55*Math.cos(i+s.time)),
      action:s.time>=3.4+(i%3)*.69?0:-1}
  },
  step(s,e){
    if(s.time<5){
      e.players.forEach((p,i)=>{
        if(!s.locks[i]&&p.action===0)s.locks[i]=dot(p)
      })
    }
    const prev=s.time
    s.time+=e.dt
    if(prev<5&&s.time>=5){
      const points=place(s,e)
      s.stars.forEach(a=>{
        const winner=owner(points,a)
        if(winner>=0)s.points[winner]+=a[2]
      })
      s.locks.forEach((locked,i)=>{if(locked)s.points[i]+=2})
      s.locks=points
    }
    if(s.time>=6.99&&e.t<56)refresh(s,e)
  },
  draw(c,s,e){
    const here=place(s,e),done=s.time>=5
    text(c,done?'BORDERS FROZEN':s.locks[e.me]?'PLANTED  +2':'PLANT  /  +2',26,35,27,ink)
    text(c,'◆  3       •  1',490,35,26,ink,'center')
    text(c,done?'FINAL MAP':(5-s.time).toFixed(1)+' s',970,35,27,ink,'right',true)
    bar(c,20,69,960,6,1-s.time/5,accent,'#e2dfca')
    here.forEach((_,i)=>path(c,territory(here,i),dyes[i],ink,1.5))
    for(const [x,y,points] of s.stars){
      const win=owner(here,[x,y])
      if(win===e.me)circle(c,x,y,16,null,'white',3)
      if(points===3)path(c,[[x-10,y],[x,y-13],[x+10,y],[x,y+13]],ink)
      else circle(c,x,y,6,ink)
    }
    for(const i of here.map((_,i)=>i).sort((a,b)=>(a===e.me)-(b===e.me))){
      const p=here[i]
      if(i===e.me)circle(c,...p,26,null,'white',5)
      badge(c,...p,i,ink,paper,20)
      if(s.locks[i]&&!done)line(c,p[0]-16,p[1]+23,p[0]+16,p[1]+23,ink,5)
      const col=960/here.length,x=20+i*col
      c.fillStyle=dyes[i];c.fillRect(x,552,col-1,60)
      text(c,(i===e.me?'YOU':i+1)+' · '+s.points[i],x+col/2,584,22,ink,'center')
    }
  },
  status(s,e){return scores(s,e)+' · '+(s.time>=5?'Scored':s.locks[e.me]?'Planted':'Move your flag')}
}
