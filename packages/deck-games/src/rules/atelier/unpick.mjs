import {aim,badge,clamp,circle,hit,line,path,text,ticks} from './ink.mjs'
const paper='#f3e6fa',ink='#3d123e',accent='#bd2861'
const yarn=['#db2c68','#047179','#4a41c9','#bc521f','#173156','#1b8730','#8e2e90','#694226']
const row=(n,i)=>94+(i+.5)*480/n
const index=(p,n)=>clamp(Math.floor((p.y*625-94)/480*n),0,n-1)
function crosses(a){
  let k=0
  for(let i=0;i<a.length;i++)for(let j=0;j<i;j++)if(a[j]>a[i])k++
  return k
}
function tangle(s,e){
  const n=Math.min(8,5+s.points)
  s.pins=ticks(n,i=>i)
  for(let i=n-1;i>0;i--){
    const j=Math.floor(e.rand()*i)
    ;[s.pins[i],s.pins[j]]=[s.pins[j],s.pins[i]]
  }
  s.picks=e.players.map(()=>-1)
  s.wait=0;s.idle=0
}

export default {
  id:'unpick',title:'Unpick',how:'Exchange thread ends together until the loom has no crossings.',solo:'With a patient weaver',
  rules:'Tap two rows to exchange their right ends. Match the numbers on both sides. Another player can work on other rows at the same time.',
  ink,paper,accent,duration:62,buttons:['Pick row'],
  init(e){
    const s={points:0}
    tangle(s,e)
    return s
  },
  bot(s,e,i){
    if(i!==e.players.findIndex(p=>p.bot))return aim(965,56)
    const k=s.picks[i]
    const target=k===-1?s.pins.findIndex((a,j)=>a!==j):s.pins[k]
    return aim(930,row(s.pins.length,target),s.idle>(k===-1?6:.87)&&target>=0)
  },
  step(s,e){
    if(s.wait>0){if(!--s.wait)tangle(s,e);return}
    s.idle+=e.dt
    const a=s.pins
    for(const [i,p] of e.players.entries()){
      if(!hit(p))continue
      s.idle=0
      const prev=s.picks[i],next=index(p,a.length)
      if(prev===-1){s.picks[i]=next;continue}
      ;[a[prev],a[next]]=[a[next],a[prev]]
      s.picks=s.picks.map(v=>v===prev||v===next?-1:v)
      if(!crosses(a)){s.wait=18;s.points++;break}
    }
  },
  draw(c,s,e){
    const n=s.pins.length,k=s.picks[e.me],at=index(e.players[e.me],n)
    text(c,s.wait?'CLEAR':crosses(s.pins)+'  CROSSINGS',32,43,27,ink)
    text(c,'CLOTH  '+s.points,968,43,23,ink,'right',true)
    line(c,32,77,968,77,ink)
    c.fillStyle='#ccb2e555'
    c.fillRect(23,row(n,at)-221/n,954,442/n)
    s.pins.forEach((left,right)=>{
      const y0=row(n,left),y1=row(n,right),selected=k===right
      const shade=yarn[left]
      for(let j=-4;j<=4;j++){
        const pts=ticks(41,t=>{
          const u=t/40
          return [100+800*u,y0+(y1-y0)*u*u*(3-2*u)+j*2.5+3*Math.sin(25*u+j*.7)]
        })
        path(c,pts,null,shade,selected?3:1.4)
      }
      badge(c,73,y0,left,paper,shade,21)
      circle(c,73,y0,22,null,shade)
      if(selected)circle(c,929,y1,30,null,ink,4)
      badge(c,929,y1,left,shade,'#fff',21)
      if(left===right)circle(c,974,y1,5,ink)
    })
    s.picks.forEach((v,i)=>{
      if(v<0)return
      const x=855-i*39,y=row(n,v)
      badge(c,x,y,i,i===e.me?ink:paper,i===e.me?'white':ink,17)
    })
    text(c,k===-1?'Pick the first row':'Pick another row to swap',500,599,23,ink,'center')
  },
  status(s,e){return s.points+' clear · '+crosses(s.pins)+' crossings · '+(s.picks[e.me]<0?'Tap a row':'Tap a second row')}
}
