export const tau=Math.PI*2
export function word(c,t,x,y,size,ink,align='center',font='Deck, sans-serif',weight=630){
 c.fillStyle=ink;c.font=weight+' '+size+'px '+font;c.textBaseline='middle';c.textAlign=align;c.fillText(String(t),x,y)
}
export function box(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
export function disc(c,x,y,r,color,outline=0){
 c.beginPath();c.arc(x,y,r,0,tau)
 if(outline){c.strokeStyle=color;c.lineWidth=outline;c.stroke()}
 else {c.fillStyle=color;c.fill()}
}
export function line(c,x,y,x1,y1,w,color){
 c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(x1,y1);c.lineWidth=w;c.stroke()
}
export const choose=(e,n)=>Math.floor(e.rand()*n)
export const limit=(n,a,b)=>Math.max(a,Math.min(b,n))
export const press=p=>p.action>=0||p.tap
export const scores=e=>e.players.map(()=>0)
export const local=(s,e)=>'You '+s.pts[e.me]+'  ·  Lead '+Math.max(...s.pts)
export const label=(i,e)=>i===e.me?'YOU':String(i+1)
export function cameo(c,e,i,x,y,r,bg,ink){
 c.save();disc(c,x,y,r,bg)
 c.clip()
 if(!e.video(i,x-r,y-r,r*2,r*2))word(c,label(i,e),x,y+1,i===e.me?r*.65:r,ink)
 c.restore()
 disc(c,x,y,r,ink,i===e.me?3:1)
}
export function clock(c,age,max,ink){box(c,0,0,1000*(1-age/max),6,ink)}
