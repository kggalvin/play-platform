// All players see the same clockwise seat order. Camera pixels, fingertips,
// drag coordinates and paper cutouts share one square per seat.
export const radius=442
const turn=2*Math.PI
export function seatFrame(seat,count){
 const angle=turn*seat/count, c=Math.cos(angle), s=Math.sin(angle)
 const size=Math.min(378,760*Math.sin(Math.PI/count))
 const project=([u,v])=>{
   const x=(u-.5)*size,y=v*size-radius
   return [500+c*x-s*y,500+s*x+c*y]
 }
 const inverse=([x,y])=>[.5+((x-500)*c+(y-500)*s)/size,(radius+(y-500)*c-(x-500)*s)/size]
 return {project,inverse,size,angle}
}
const base=[[.52,.155],[.803,.324],[.885,.494],[.818,.661],[.66,.812]]
const bases=[[.26,.36],[.45,.415],[.49,.53],[.46,.635],[.385,.708]]
const scale=.565
const anchor=i=>[.205,i?.49:-.007]
export function paperHands(two){
 return [0,1].map(i=>!two&&i?null:base.map(([x,y])=>two?[1-anchor(i)[1]-y*scale,anchor(i)[0]+x*scale]:[1-y,x]))
}
const tints=['#e3ff52','#ffc3eb','#aadaff','#ffb58c','#acffdf','#fee481','#ccb9ff','#ff9ba4']
export function drawSeat(g,frame,seat,hands,paper,video,mono){
 g.save()
 g.translate(500,500);g.rotate(frame.angle)
 g.translate(-frame.size/2,-radius);g.scale(frame.size,frame.size)
 if(paper){
   g.translate(1,0);g.rotate(Math.PI/2)
   const two=hands.every(Boolean)
   hands.forEach((h,i)=>{
     if(!h)return
     g.save()
     drawHand(g,h.map(([x,y])=>[y,1-x]),tints[seat],two?scale:1,two?anchor(i):[0,0])
     g.restore()
   })
 }else if(hands.some(Boolean)&&video?.readyState>=2&&video.videoWidth){
   g.globalCompositeOperation='multiply'
   if(mono)g.filter='grayscale(1)'
   g.translate(1,0);g.scale(-1,1)
   g.drawImage(video,0,0,1,1)
 }
 g.restore()
}
export function label(g,frame,seat,me,hands,custom){
 const {angle,project}=frame
 const x=500+472*Math.sin(angle),y=500-472*Math.cos(angle)
 g.textBaseline='middle';g.textAlign='center'
 g.fillStyle=me?'#e4ff43':'#d7cdf9';g.font='bold 27px DM, sans-serif'
 g.fillText(me?'YOU':String(seat+1),x,y)
 if(custom)hands.forEach((hand,k)=>{
   if(!hand)return
   const [x,y]=project([hand.reduce((v,p)=>v+p[0],0)/5,.15])
   g.beginPath();g.arc(x,y,18,0,turn);g.fillStyle='#190c40';g.fill()
   g.font='bold 22px DM, sans-serif';g.fillStyle='#fff';g.fillText(String(2*seat+k+1),x,y)
 })
}
function drawHand(g,tips,tint,zoom,[dx,dy]){
 const end=tips.map(([x,y])=>[(x-dx)/zoom,(y-dy)/zoom])
 g.translate(dx,dy);g.scale(zoom,zoom)
 const delta=u=>end.reduce((d,p,i)=>d+(p[u]-base[i][u])*.17,0)
 const x=delta(0),y=delta(1)
 g.lineCap=g.lineJoin='round'
 function bones(i){
   const a=bases[i],b=end[i]
   const ax=a[0]+x,ay=a[1]+y
   g.beginPath();g.moveTo(ax,ay)
   g.quadraticCurveTo((ax+b[0])*.5,(ay+b[1])*.5-.017,...b)
 }
 const palm=new Path2D('M-.5 .43L.065 .43Q.133 .38 .26 .357L.46 .389Q.535 .519 .471 .669L.38 .728Q.246 .76 .078 .665L-.5 .69Z')
 for(const outline of [true,false]){
   g.strokeStyle=g.fillStyle=outline?'#25164b':tint
   g.save();g.translate(x,y);g.fill(palm);g.lineWidth=outline ? .035:.022;g.stroke(palm);g.restore()
   end.forEach((point,i)=>{bones(i);g.lineWidth=(i===0 ? .108:i===4 ? .07:.086)+(outline ? .01:0);g.stroke()})
 }
 g.strokeStyle='#362359';g.lineWidth=.0026
 end.forEach(([bx,by],i)=>{
   const [ax,ay]=[bases[i][0]+x,bases[i][1]+y]
   for(const f of [.44,.71]){
     const mx=ax+(bx-ax)*f,my=ay+(by-ay)*f
     g.beginPath();g.arc(mx,my,.018,0,2*Math.PI);g.stroke()
   }
   bones(i);g.stroke()
 })
 g.save();g.translate(x,y)
 for(let i=0;i<11;i++){
   g.beginPath();g.moveTo(-.5,.452+.018*i);g.quadraticCurveTo(.12,.47+i*.017,.36,.405+.028*i);g.stroke()
 }
 g.restore()
}
