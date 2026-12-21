import {aim,badge,hit,line,scores,text} from './ink.mjs'
const paper='#fff6af',ink='#301455',accent='#ff3651'
function speed(i,t){return 1.36+i*.046+t*.01}
const shuttle=phase=>534+354*Math.sin(phase)

export default {
  id:'slip-index',title:'Slip Index',how:'Print at the instant your moving notch crosses the red stripe.',solo:'Race another press',
  rules:'Watch the lane marked YOU. Tap anywhere as your white notch crosses red. A bullseye scores three. A miss costs one.',
  ink,paper,accent,duration:42,buttons:['Print'],
  init(e){
    const list=f=>e.players.map(f)
    return {phase:list((_,i)=>e.rand()*6+i),cool:list(()=>0),mark:list(()=>0),last:list(()=>0),points:list(()=>0)}
  },
  bot(s,e,i){
    // A fixed reaction offset on each pass makes a fallible press operator.
    const p=s.phase[i],aimAt=74*Math.sin(Math.floor(p/Math.PI+.5)*1.73+i)
    return aim(534,300,Math.abs(shuttle(p)-534-aimAt)<20&&!s.cool[i])
  },
  step(s,e){
    e.players.forEach((p,i)=>{
      s.cool[i]=Math.max(0,s.cool[i]-1)
      if(hit(p)&&!s.cool[i]){
        const offset=shuttle(s.phase[i])-534
        const delta=Math.abs(offset)<20?3:Math.abs(offset)<57?1:-1
        s.points[i]=Math.max(0,s.points[i]+delta)
        s.cool[i]=17;s.mark[i]=offset;s.last[i]=delta
      }
      s.phase[i]+=speed(i,e.t)*e.dt
    })
  },
  draw(c,s,e){
    const h=506/e.players.length
    text(c,'YOU  /  '+(e.me+1),28,34,26,ink,'left',true)
    text(c,'↓ PRINT',534,34,25,accent,'center')
    text(c,'PTS',948,34,23,ink,'center',true)
    e.players.forEach((p,i)=>{
      const y=70+i*h,mine=e.me===i
      if(mine){c.fillStyle=ink;c.fillRect(0,y,1000,h)}
      const x=shuttle(s.phase[i])
      const yes=mine?paper:ink
      c.save();c.beginPath();c.rect(138,y+5,761,h-10);c.clip()
      // Relative movement of two frequency screens produces the dark bands.
      c.strokeStyle=yes;c.lineWidth=4
      c.beginPath()
      for(let j=-60;j<=60;j++){
        const a=520+j*10,b=520+j*11.2+7*Math.sin(s.phase[i]*1.6)
        c.moveTo(a,y);c.lineTo(a-16,y+h)
        c.moveTo(b,y);c.lineTo(b+5,y+h)
      }
      c.stroke();c.restore()
      c.fillStyle=accent;c.fillRect(477,y+5,114,h-10)
      line(c,534,y+7,534,y+h-7,ink,3)
      c.fillStyle=ink;c.fillRect(x-11,y+4,22,h-8)
      c.fillStyle='white';c.fillRect(x-7,y+4,14,h-8)
      badge(c,38,y+h/2,i,yes,mine?ink:paper,21)
      if(mine)text(c,'YOU',74,y+h/2,21,paper)
      text(c,s.points[i],948,y+h/2,32,yes,'center',true)
      if(s.cool[i]>2){
        const gain=s.last[i]
        const mx=534+s.mark[i]
        c.fillStyle=gain>0?'#82ffcc':'#f2baff';c.fillRect(mx-30,y+h/2-20,60,40)
        text(c,(gain>0?'+':'')+gain,mx,y+h/2,25,ink,'center')
      }
    })
    text(c,'MISS  −1',140,600,21,ink,'left',true)
    text(c,'CENTER  +3',534,600,21,ink,'center',true)
    text(c,'EDGE  +1',900,600,21,ink,'right',true)
  },
  status(s,e){return scores(s,e)+' · Lane '+(e.me+1)+(s.cool[e.me]?' · '+(s.last[e.me]>0?'+':'')+s.last[e.me]:'')}
}
