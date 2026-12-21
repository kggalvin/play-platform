import {aim,circle,line,path,text,ticks} from './ink.mjs'
const paper='#071823',ink='#cefff4',accent='#fbae55'
const landscape=(s,i)=>(s.points+i)%2===0
function retarget(s,e){
  let x,y
  for(let n=0;n<12;n++){
    x=Math.round(120+760*e.rand())
    y=Math.round(118+394*e.rand())
    if(Math.hypot(s.x-x,s.y-y)>200)break
  }
  s.tx=x;s.ty=y
}
const axes=(s,i)=>landscape(s,i)?'HORIZONTAL ↔':'VERTICAL ↕'

export default {
  id:'split-nib',title:'Split Nib',how:'Share a pen and guide it through gold rings as the controls swap.',solo:'Trade axes with a bot',
  rules:'Follow the axis at the top. One team steers left and right, the other up and down. Touch the gold ring to trade axes.',
  ink,paper,accent,duration:55,buttons:[],
  init(e){
    const s={points:0,x:500,y:313,trail:[],vx:0,vy:0}
    retarget(s,e)
    return s
  },
  bot(s,e,i){return aim(s.tx,s.ty)},
  step(s,e){
    // Average each axis separately so extra hands never amplify a small error.
    let dx=0,dy=0,nx=0,ny=0
    e.players.forEach((p,i)=>{
      if(landscape(s,i)){dx+=p.x*1000;nx++}
      else{dy+=p.y*625;ny++}
    })
    const x=Math.max(44,Math.min(956,nx?dx/nx:s.tx))
    const y=Math.max(84,Math.min(555,ny?dy/ny:s.ty))
    s.vx=.66*s.vx+(x-s.x)*.09
    s.vy=.66*s.vy+(y-s.y)*.09
    s.x=Math.min(956,Math.max(44,s.x+s.vx))
    s.y=Math.min(555,Math.max(84,s.y+s.vy))
    s.trail.push([Math.round(s.x),Math.round(s.y)])
    if(s.trail.length>165)s.trail.shift()
    if(Math.hypot(s.x-s.tx,s.y-s.ty)<42){s.points++;retarget(s,e)}
  },
  draw(c,s,e){
    for(let x=50;x<1000;x+=50)for(let y=75;y<565;y+=50){
      circle(c,x,y,x%250===0?2:1,'#306170')
    }
    c.save()
    c.beginPath();c.rect(0,69,1000,500);c.clip()
    c.translate(500,312.5)
    // Four pantographs and a delayed copy of the common trajectory.
    for(const sx of [-1,1])for(const sy of [-1,1]){
      c.save();c.scale(sx,sy);c.translate(-500,-312.5)
      if(s.trail.length<48){
        const loop=ticks(201,i=>[500+250*Math.sin(i*.0942+.2),312+178*Math.cos(i*.12566)])
        path(c,loop,null,'#19404e',1.8)
      }
      for(let i=0;i<s.trail.length;i+=10){
        const part=s.trail.slice(i,i+11)
        c.globalAlpha=(i+12)/(s.trail.length+12)*(sx===1&&sy===1?1:.43)
        path(c,part,null,'#53f6df',3)
        if(i%20===0)line(c,part[0][0],part[0][1],500,313,'#1b6b77',1)
      }
      c.restore()
    }
    c.restore()
    const horizontal=landscape(s,e.me)
    line(c,0,s.y,1000,s.y,horizontal?'#346270':ink,1.4)
    line(c,s.x,69,s.x,568,horizontal?ink:'#346270',1.4)
    circle(c,s.tx,s.ty,42,'#25292f',accent,4)
    circle(c,s.tx,s.ty,30,null,accent,1)
    text(c,s.points+1,s.tx,s.ty,25,accent,'center',true)
    circle(c,s.x,s.y,17,ink,paper,3)
    circle(c,s.x,s.y,4,paper)
    text(c,'YOU  /  '+axes(s,e.me),30,34,27,ink)
    text(c,'RINGS  '+s.points,967,34,23,accent,'right',true)
    e.players.forEach((_,i)=>{
      const x=500+(i-(e.players.length-1)/2)*85
      text(c,(i+1)+(landscape(s,i)?' ↔':' ↕'),x,599,23,i===e.me?ink:'#77a09f','center')
    })
  },
  status(s,e){return s.points+' rings · Move '+(landscape(s,e.me)?'sideways':'up and down')}
}
