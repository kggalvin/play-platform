// All motion is in 20 Hz host ticks. Render functions are spectators too.
export const TAU=Math.PI*2
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export const vec=(n,value=0)=>Array(n).fill(value)
export const roll=(env,n)=>Math.floor(env.rand()*n)
export const score=(env)=>({tick:0,points:vec(env.players.length)})
export const seat=env=>clamp(env.me|0,0,env.players.length-1)
export const pair=i=>String(i).padStart(2,'0')
export const press=p=>p.tap||p.action>=0
export const act=(action=-1,x=.5,y=.5)=>({x,y,action,tap:false,down:false})
export const localScore=(s,e)=>'You '+s.points[seat(e)]+'  ·  Best '+Math.max(...s.points)
export const page=(s,ticks)=>[Math.floor(Math.max(0,s.tick-1)/ticks),Math.max(0,s.tick-1)%ticks]
export const ms=ticks=>(ticks>0?'+':'')+Math.round(ticks*50)+' ms'
export function label(c,color,text,x,y,size=20,align='left',font='sans-serif',weight=600){
 c.font=weight+' '+size+'px '+font
 c.textAlign=align
 c.textBaseline='middle'
 c.fillStyle=color
 c.fillText(String(text),x,y)
}
export function rect(c,color,x,y,w,h){
 c.fillStyle=color;c.fillRect(x,y,w,h)
}
export function line(c,color,x1,y1,x2,y2,w=1){
 c.lineWidth=w;c.strokeStyle=color;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()
}
export function dot(c,color,x,y,r,stroke=0){
 c.beginPath();c.arc(x,y,Math.max(0,r),0,TAU)
 if(stroke){c.strokeStyle=color;c.lineWidth=stroke;c.stroke()}
 else{c.fillStyle=color;c.fill()}
}
export function heading(c,color,call,side){
 label(c,color,call,32,43,32)
 label(c,color,side,966,43,20,'right','monospace')
}
// The network can deliver a new state object every frame. Identify the
// surface and the host event separately so duplicate frames stay quiet.
const listeners=new WeakMap()
export function chime(c,e,key,event,hz,duration=.11,type='sine'){
 const before=listeners.get(c)
 const id=key+'-'+e.seed+'-'+event
 const time=e.t??0
 if(before?.id===id&&before.time<=time)return
 const last=before&&before.time<=time?before.last:-1
 const play=hz>0&&time-last>=.095
 listeners.set(c,{id,time,last:play?time:last})
 if(play)e.tone?.(hz,duration,type,.043)
}
