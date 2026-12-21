import {aim,badge,bar,circle,line,text,ticks} from './ink.mjs'
const paper='#080719',ink='#f8f6ff',accent='#ebfb72'
const pigment=['#f63835','#26ed56','#2b56fc']
const colors=mask=>{
  const rgb=[0,0,0]
  mask.forEach((on,i)=>{if(on)rgb[i%3]=255})
  return 'rgb('+rgb.join(',')+')'
}
function next(s,e){
  const wanted=ticks(e.players.length,i=>e.rand()<.58)
  if(!wanted.some(Boolean))wanted[s.points%e.players.length]=true
  if(wanted.every((on,i)=>on===s.wanted[i]))wanted[0]=!wanted[0]
  if(!wanted.some(Boolean))wanted[1]=true
  s.wanted=wanted;s.hold=0
  s.x=295+Math.round(410*e.rand());s.y=230+Math.round(182*e.rand())
}
function distance(p,s){return Math.hypot(p.x*1000-s.x,p.y*625-s.y)}
const matches=(p,i,s)=>s.wanted[i]?distance(p,s)<67:distance(p,s)>146

export default {
  id:'light-leaks',title:'Light Leaks',how:'Mix a stage color by deciding whose light gets into the aperture.',solo:'Mix three lamps',bots:2,
  rules:'Move your lamp. Only the numbers shown at the top should light the white ring. Others move clear until the exposure finishes.',
  ink,paper,accent,duration:58,buttons:[],
  init(e){
    const s={wanted:[],points:0}
    next(s,e)
    return s
  },
  bot(s,e,i){
    const a=e.t*.65+i*2.4
    return s.wanted[i]?aim(s.x+42*Math.cos(a),s.y+42*Math.sin(a)):
      aim(s.x<500?848:150,116+390*(.5+.5*Math.sin(a)))
  },
  step(s,e){
    if(e.players.every((p,i)=>matches(p,i,s)))s.hold+=e.dt
    else s.hold=0
    if(s.hold>=1.1){s.points++;next(s,e)}
  },
  draw(c,s,e){
    const color=colors(s.wanted)
    const sockets=e.players.map((_,i)=>500+(i-(e.players.length-1)/2)*91)
    c.save()
    c.globalCompositeOperation='lighter'
    for(const [i,p] of e.players.entries()){
      const x=1000*p.x,y=625*p.y,paint=pigment[i%3]
      const halo=c.createRadialGradient(x,y,60,x,y,155)
      halo.addColorStop(0,paint);halo.addColorStop(.36,paint+'ce');halo.addColorStop(.40,paint+'55');halo.addColorStop(1,paint+'00')
      circle(c,x,y,155,halo)
      line(c,sockets[i],550,x,y,paint+'8a',2)
    }
    c.restore()
    circle(c,s.x,s.y,89,null,'#000',9)
    circle(c,s.x,s.y,89,null,ink,5)
    c.setLineDash([3,7]);circle(c,s.x,s.y,67,null,'#191832',2);c.setLineDash([])
    for(const i of e.players.map((_,i)=>i).sort((a,b)=>(a===e.me)-(b===e.me))){
      const p=e.players[i]
      const x=Math.min(975,Math.max(25,p.x*1000)),y=Math.min(521,Math.max(98,p.y*625))
      c.save()
      c.globalAlpha=.45
      const live=e.video?.(i,x-74,y-74,148,148)
      c.restore()
      const cy=live?Math.min(y+40,521):y
      if(i===e.me)circle(c,x,cy,26,paper,ink,3)
      badge(c,x,cy,i,paper,ink,i===e.me?20:15)
    }
    c.fillStyle=paper;c.fillRect(0,0,1000,75);c.fillRect(0,548,1000,77)
    circle(c,48,37,20,color)
    text(c,'IN  /  '+s.wanted.flatMap((on,i)=>on?[i+1]:[]).join('  '),87,38,28,ink)
    text(c,'PRINTS  '+s.points,965,38,23,ink,'right',true)
    bar(c,0,75,1000,6,s.hold/1.1,color,'#38334c')
    e.players.forEach((p,i)=>{
      badge(c,sockets[i],584,i,pigment[i%3],paper,20)
      if(matches(p,i,s))circle(c,sockets[i],584,25,null,ink,2)
    })
    const mine=e.players[e.me]
    const cue=matches(mine,e.me,s)?'HOLD':s.wanted[e.me]?'IN':'OUT'
    text(c,'P'+(e.me+1)+'  '+cue,22,585,24,accent)
  },
  status(s,e){return s.points+' prints · Lamp '+(e.me+1)+(s.wanted[e.me]?' in the ring':' outside the ring')}
}
