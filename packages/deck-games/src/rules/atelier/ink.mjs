// All drawing coordinates are in the common 1000 x 625 stage space.
export const TAU=2*Math.PI
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
export const hit=p=>p.tap||p.action===0
export const aim=(x,y,tap=false)=>({x:clamp(x/1000),y:clamp(y/625),tap,down:false,action:-1})
export const text=(c,value,x,y,size,ink,align='left',mono=false)=>{
  c.font=(mono?'500 ':'700 ')+size+'px '+(mono?'Plex,monospace':'Deck,Arial,sans-serif')
  c.textAlign=align;c.textBaseline='middle';c.fillStyle=ink
  c.fillText(value,x,y)
}
export function line(c,x1,y1,x2,y2,ink,width=2){
  c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2)
  c.strokeStyle=ink;c.lineWidth=width;c.stroke()
}
export function path(c,points,ink,edge,width=2){
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
  if(ink){c.closePath();c.fillStyle=ink;c.fill()}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
}
export function circle(c,x,y,r,ink,edge,width=2){
  c.beginPath();c.arc(x,y,r,0,TAU)
  if(ink){c.fillStyle=ink;c.fill()}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
}
export function badge(c,x,y,i,ink,paper,r=18){
  circle(c,x,y,r,ink)
  text(c,i+1,x,y,Math.round(1.19*r),paper,'center')
}
export function bar(c,x,y,w,h,pct,ink,back){
  c.fillStyle=back;c.fillRect(x,y,w,h)
  c.fillStyle=ink;c.fillRect(x,y,w*clamp(pct),h)
}
export const ticks=(n,f)=>Array.from({length:n},(_,i)=>f(i))
export const scores=(s,e)=>'You '+s.points[e.me]+'  ·  Best '+Math.max(...s.points)
