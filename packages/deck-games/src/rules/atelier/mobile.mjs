import {aim,badge,bar,clamp,circle,line,path,text,TAU} from './ink.mjs'
const ink='#211d18',paper='#f5eee1',red='#ec4027',green='#007458'
const colors=[red,'#2069ad','#9272cc','#217867','#e7b224','#8c2f46','#137ea0','#9d5731']
const place=x=>500+345*(x*2-1)
const result=s=>Math.abs(s.angle)<.031&&Math.abs(s.speed)<.085
function shift(s,e){
  const n=e.players.length
  // The extra torque stays within the travel of a single human slider.
  s.weight=(e.rand()<.5?-1:1)*(.28+.52*e.rand())
  s.hold=0
  s.bias=e.players.map(()=>.3*e.rand()-.15)
  if(n>2)s.bias=s.bias.map(v=>v*2/n)
}

export default {
  id:'counterpoise',title:'Counterpoise',how:'Slide the suspended weights until the bar hangs level.',solo:'Balance with a partner',
  rules:'Slide sideways to move your numbered weight. Keep the beam level for a second. Each balance shifts the black weight.',
  ink,paper,accent:red,duration:55,buttons:[],
  init(e){
    const s={angle:0,speed:0,points:0}
    shift(s,e)
    return s
  },
  bot(s,e,i){return aim(500+s.bias[i]*345,300)},
  step(s,e){
    const load=e.players.reduce((sum,p)=>sum+2*p.x-1,s.weight)
    s.load=load
    const torque=clamp(load*.32,-.24,.24)
    s.speed+=(torque-s.angle)*1.75-s.speed*.46
    s.angle+=s.speed*e.dt
    s.hold=result(s)&&Math.abs(load)<.145?s.hold+e.dt:0
    if(s.hold>=1){s.points++;shift(s,e)}
  },
  draw(c,s,e){
    const ok=s.hold>0
    text(c,'LEVELS  /  '+s.points,36,42,25,ink,'left',true)
    text(c,ok?'HOLD':s.load===undefined?'SLIDE ↔':s.load>0?'← LEFT':'RIGHT →',778,40,31,ok?green:red,'center')
    line(c,500,0,500,187,ink,3)
    c.setLineDash([5,9]);line(c,42,187,958,187,ok?green:'#8b8178',2);c.setLineDash([])
    const onBar=x=>[500+(x-500)*Math.cos(s.angle),187+(x-500)*Math.sin(s.angle)]
    line(c,...onBar(60),...onBar(940),ink,6)
    circle(c,500,187,12,paper,ink,5)
    const [bx,by]=onBar(500+345*s.weight)
    line(c,bx,by,bx,by-45,ink)
    path(c,[[bx-22,by-44],[bx+8,by-73],[bx+34,by-52],[bx-4,by-26]],ink)
    const order=e.players.map((_,i)=>i).sort((a,b)=>(a===e.me)-(b===e.me))
    order.forEach(i=>{
      const [x,y]=onBar(place(e.players[i].x))
      const bottom=y+89+((i*113)%141)
      const hue=colors[i]
      line(c,x,y,x,bottom,ink)
      circle(c,x,y,6,hue,ink)
      c.save()
      c.translate(x,bottom);c.rotate(-s.angle*.7+Math.cos(e.t*1.8+i)*.09)
      c.fillStyle=hue
      if(i%3===0){
        c.beginPath();c.ellipse(0,0,64,32,-.32,0,TAU);c.fill()
      }else if(i%3===1)path(c,[[-18,-42],[65,5],[-48,41]],hue)
      else path(c,[[-46,-19],[29,-37],[45,32],[-12,44]],hue)
      // A live cutout rides on its weight. Preserve the abstract plate when
      // no camera is on and keep the seat number legible in either mode.
      const live=e.video?.(i,-52,-87,104,104)
      c.restore()
      badge(c,x,bottom+(live?16:0),i,i===e.me?ink:paper,i===e.me?paper:ink,16)
    })
    const x=place(e.players[e.me].x)
    line(c,155,559,845,559,'#c4b9a5',3)
    line(c,500,543,500,575,ink,2)
    badge(c,x,559,e.me,ink,paper,21)
    text(c,'YOU',x,600,18,ink,'center',true)
    bar(c,155,535,690,4,s.hold,green,'#d7cec1')
  },
  status(s,e){return 'Balanced '+s.points+' · '+(s.hold?'Hold steady':s.load===undefined?'Slide sideways':s.load>0?'Move left':'Move right')+' · You '+(e.me+1)}
}
