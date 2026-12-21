import {aim,bar,circle,hit,line,path,text} from './ink.mjs'
const paper='#e0e4e2',ink='#122838',accent='#be4229'
const turns=['#97c6cd','#e6ad99','#cab1ca','#b5c095','#9fb4d0']
const rect=[[56,85],[944,85],[944,569],[56,569]]
function destination(s,e){
  for(let i=0;i<9;i++){
    s.goal=[144+Math.round(e.rand()*712),165+Math.round(e.rand()*324)]
    if(Math.hypot(s.goal[0]-s.p[0],s.goal[1]-s.p[1])>270)break
  }
  s.clock=0
}
function fold(s,p){
  const x=p.x*1000,y=p.y*625
  const dx=x-s.p[0],dy=y-s.p[1],len=Math.hypot(dx,dy)||1
  const distance=([a,b])=>(a-x)*dx+(b-y)*dy
  const polygon=[],ends=[]
  for(let i=0;i<4;i++){
    const a=rect[i],b=rect[(i+1)%4],da=distance(a),db=distance(b)
    if(da<=0)polygon.push(a)
    if((da<=0)!==(db<=0)){
      const fraction=da/(da-db)
      const pt=[a[0]+fraction*(b[0]-a[0]),a[1]+fraction*(b[1]-a[1])]
      polygon.push(pt);ends.push(pt)
    }
  }
  const reflect=point=>[point[0]-2*distance(point)*dx/(len*len),point[1]-2*distance(point)*dy/(len*len)]
  return {x,y,ends,polygon,flap:polygon.map(reflect),landing:[x+dx,y+dy]}
}
const within=([x,y])=>x>70&&x<930&&y>100&&y<554
const error=(s,point)=>Math.hypot(s.goal[0]-point[0],s.goal[1]-point[1])

export default {
  id:'soft-corner',title:'Soft Corner',how:'Fold a black dot onto a red seal, then pass the paper.',solo:'Share a sheet',
  rules:'Take turns tapping halfway between the black dot and the red seal. The dot lands as far past the crease as it started behind it. A miss leaves the next fold to your partner.',
  ink,paper,accent,duration:58,buttons:['Fold'],
  init(e){
    const s={p:[208,385],turn:0,points:0,folds:[],feedback:''}
    destination(s,e)
    return s
  },
  bot(s,e,i){
    const amount=s.points%3===1?.57:.49
    return aim(s.p[0]+(s.goal[0]-s.p[0])*amount,s.p[1]+(s.goal[1]-s.p[1])*amount,s.turn===i&&s.clock>1.8)
  },
  step(s,e){
    s.clock+=e.dt
    const p=e.players[s.turn]
    if(hit(p)&&s.clock>.12){
      const {landing,flap}=fold(s,p)
      if(error(s,landing)<43){
        s.points++
        s.feedback='SEALED'
        s.p=s.goal
        destination(s,e)
      }else if(within(landing)){
        s.p=landing.map(Math.round);s.feedback='TRY AGAIN'
      }else s.feedback='OFF PAGE'
      s.folds.push(flap.map(([a,b])=>[Math.round(a),Math.round(b)]))
      if(s.folds.length>7)s.folds.shift()
    }else if(s.clock>=5)s.feedback='PASS'
    else return
    s.turn=(s.turn+1)%e.players.length
    s.clock=0
  },
  draw(c,s,e){
    const mine=e.me===s.turn
    const f=fold(s,e.players[s.turn])
    text(c,mine?'YOUR FOLD':'PLAYER '+(s.turn+1)+'  /  FOLDING',56,40,28,ink)
    if(s.clock<1)text(c,s.feedback,500,40,23,accent,'center',true)
    text(c,'SEALS  '+s.points,944,40,24,ink,'right',true)
    c.save()
    c.shadowColor='#1a2d3344';c.shadowOffsetY=9;c.shadowBlur=13
    path(c,rect,'#fffdf5')
    c.restore()
    c.save()
    c.beginPath();c.rect(56,85,888,484);c.clip()
    c.globalCompositeOperation='multiply'
    s.folds.forEach((shape,i)=>path(c,shape,turns[i%turns.length]+'92','#aebdc4',1))
    path(c,f.polygon,'#9aabb93c')
    path(c,f.flap,turns[s.turn%turns.length]+'ae',ink,1)
    c.globalCompositeOperation='source-over'
    c.setLineDash([5,8])
    if(f.ends.length===2)line(c,...f.ends[0],...f.ends[1],ink,4)
    line(c,...s.p,...f.landing,ink,2)
    c.setLineDash([])
    circle(c,...s.goal,43,accent+'42',accent,4)
    circle(c,...s.goal,33,null,accent,1)
    circle(c,...s.p,21,ink,'#fffdf5',3)
    circle(c,...f.landing,21,error(s,f.landing)<43?accent:'#ffffffac',ink,3)
    circle(c,f.x,f.y,8,ink)
    c.restore()
    bar(c,56,592,888,6,1-s.clock/5,ink,'#bbbfbe')
  },
  status(s,e){return s.points+' seals · '+(e.me===s.turn?'Your fold':'Player '+(s.turn+1)+' folds next')}
}
