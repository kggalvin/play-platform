// A small planar string theatre. Dimensions are in millimetres on a 1 m stage.
// The middle line carries the rig. Four spring-loaded reels turn relative
// fingertip travel into wrist height and thigh angle, including tiny pulls.
// Relax the hinges and triangulated trunk after each pull at 120 Hz.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const joints=[[0,0],[-54,77],[54,77],[-33,205],[33,205],[-95,145],[95,145],[-135,208],[135,208],[-56,298],[56,298],[-69,407],[69,407]]
const hinges=[[1,5],[5,7],[2,6],[6,8],[3,9],[9,11],[4,10],[10,12]]
const pairs=[...hinges,[0,1],[0,2],[1,2],[1,3],[2,4],[3,4],[0,4],[0,3],[1,4],[2,3]]
const link=[7,9,0,10,8]
export class Puppet{
 constructor(x){
   this.nodes=joints.map(([a,b],i)=>({x:x+a,y:655+b,px:x+a,py:655+b,w:i===0?.6:i<5?.43:1}))
   this.bones=pairs.map(([a,b])=>[a,b,Math.hypot(joints[a][0]-joints[b][0],joints[a][1]-joints[b][1])])
   this.time=0
 }
 advance(dt,tips){
   this.time+=Math.min(.08,dt)
   if(!this.lines)this.lines=tips.map(([x,y],i)=>({x,y,n:link[i]}))
   while(this.time>=1/120){
     this.time-=1/120
     for(const p of this.nodes){
       const {x,y}=p
       p.x+=clamp(x-p.px,-9,9)*.984;p.y+=clamp(y-p.py,-9,9)*.984+.235
       p.px=x;p.py=y
     }
     for(const [i,l] of this.lines.entries()){
       l.x+=(tips[i][0]-l.x)*.19;l.y+=(tips[i][1]-l.y)*.19
     }
     const mid=this.lines[2],cx=clamp(mid.x,119,881),cy=clamp(590+(mid.y-254)*.55,470,671)
     for(let pass=0;pass<16;pass++){
       const move=(p,x,y,k)=>{p.x+=(x-p.x)*k;p.y+=(y-p.y)*k}
       const crown=this.nodes[0]
       move(crown,cx,cy,.24)
       for(const sign of [-1,1]){
         const a=this.lines[2+2*sign],b=this.lines[2+sign]
         const shoulder=this.nodes[sign===1?2:1],hip=this.nodes[sign===1?4:3]
         // Keep the control bar upright while leaving the lower legs free.
         move(shoulder,crown.x+sign*54,crown.y+77,.095)
         move(hip,crown.x+sign*33,crown.y+205,.09)
         const wx=clamp((a.x-mid.x)*sign*.48,15,126)
         const wy=clamp(97+(a.y-mid.y)*1.8,-134,151)
         const scale=Math.min(1,150/Math.hypot(wx,wy))
         move(this.nodes[a.n],shoulder.x+sign*wx*scale,shoulder.y+wy*scale,.142)
         const angle=clamp(.3+(mid.y-b.y)*.014+((b.x-mid.x)*sign-60)*.003,-.24,1.96)
         move(this.nodes[b.n],hip.x+sign*Math.sin(angle)*96,hip.y+Math.cos(angle)*96,.16)
       }
       for(const [i,j,len] of this.bones){
         const a=this.nodes[i],b=this.nodes[j],dx=b.x-a.x,dy=b.y-a.y
         const d=Math.hypot(dx,dy)||1,k=(d-len)/(d*(a.w+b.w))
         a.x+=dx*k*a.w;a.y+=dy*k*a.w;b.x-=dx*k*b.w;b.y-=dy*k*b.w
       }
       for(const p of this.nodes){
         if(p.y>1110){p.y=1110;p.px=p.x+(p.px-p.x)*.55}
         p.x=clamp(p.x,20,980);p.y=Math.max(270,p.y)
       }
     }
   }
 }
}
const ink='#211c19',ivory='#fff6dc',gold='#d09538',red='#a6291a',blue='#193e50'
function pen(g){
 const path=(d,fill,stroke=ink,w=2.2)=>{
   const p=new Path2D(d)
   if(fill){g.fillStyle=fill;g.fill(p)}
   if(stroke){g.lineWidth=w;g.strokeStyle=stroke;g.stroke(p)}
 }
 const oval=(x,y,a,b,c=ink,s=ink,w=1.8)=>{
   g.beginPath();g.ellipse(x,y,a,b,0,0,Math.PI*2)
   if(c){g.fillStyle=c;g.fill()}
   if(s){g.lineWidth=w;g.strokeStyle=s;g.stroke()}
 }
 return {path,oval}
}
export function figure(g,p,m,colors){
 const [red,blue,gold,ivory,ink]=colors
 const {path,oval}=pen(g),q=p.nodes,dye=m?blue:red
 const pivot=(a,b)=>{
   g.translate(a.x,a.y);g.rotate(Math.atan2(b.y-a.y,b.x-a.x)-Math.PI/2)
 }
 function pin(x,y){oval(x,y,8,8,gold);oval(x,y,3,3,ink)}
 function limb(i){
   const [u,v]=hinges[i],a=q[u],b=q[v],L=Math.hypot(a.x-b.x,a.y-b.y)
   g.save();pivot(a,b);g.scale(i%4<2?1:-1,L/100)
   const paint=i%2?i>=4?ink:ivory:dye
   path('M-9 0 Q-26 14 -13 50 L-8 96 Q0 109 9 96 L13 54 Q26 15 9 0Z',paint)
   for(let r=-2;r<=2;r++)path(`M${r*4} 7q${r*4} 17 0 51`,null,paint===ivory?gold:ivory,1)
   path('M-15 63H15L17 75H-17Z',gold)
   path('M-15 70H15',null,ink,1)
   if(i%2){
     if(i>=4)path('M10 98Q6 116 -19 116L-46 114Q-56 104 -30 101L-7 90Z',ink)
     else path('M7 94Q20 107 17 117L11 116Q9 137 -5 133L-10 106 -7 91Z',ivory)
   }
   pin(0,0);pin(0,100);g.restore()
 }
 for(const i of [4,5,6,7,0,2])limb(i)
 g.save();pivot(q[0],{x:(q[3].x+q[4].x)/2,y:(q[3].y+q[4].y)/2});if(m)g.scale(-1,1)
 path('M-55 78 Q-24 143 -61 220 Q-20 253 0 222 Q20 252 61 220 Q22 145 55 78Z',dye)
 for(let i=-4;i<=4;i++)path(`M${i*10} 91 Q${i*6} 160 ${i*12} 221`,null,gold,1.8)
 path('M-56 75L0 165 56 75 14 56 -17 56Z',ivory)
 for(let i=-7;i<=7;i++)path(`M${i*3} 61L${i*7.8} 91 0 131Z`,null,ink,1.1)
 path('M-37 158 Q0 178 37 158L38 179 Q0 193 -38 179Z',ink)
 oval(0,175,13,13,gold);pin(0,175)
 for(let x of [-53,53])pin(x,78)
 if(!m){
   // A commedia bird mask in a folded crimson hat.
   path('M-39 10Q-41 -35 7 -29Q52 -22 36 30L20 68 -23 72Z',ink)
   path('M-18 8Q33 -14 37 14L92 43 31 36 17 62 -11 60Z',ivory)
   path('M24 26L82 40M20 50L5 50',null,ink,2)
   oval(10,19,12,8);oval(14,18,3,3,gold)
   path('M-53 4L-77 -38Q-36 -29 -16 -56L4 -31 63 -38 38 -6Z',red)
   path('M-65 -26Q-10 3 53 -28L37 -9 -52 3Z',gold)
   for(let k=0;k<8;k++)path(`M-35 -19Q-100 -94 -104 ${k*8-29}Q-82 -83 -35 -19`,null,ink,1.4)
 }else{
   // The surveyor carries a small brass orrery above a carved moon.
   oval(0,17,46,50,gold)
   path('M42 -3Q-21 -27 -10 34Q-4 62 31 52Q-6 96 -41 42Q-66 -23 7 -39Z',blue)
   for(let j=0;j<14;j++){g.save();g.rotate(j*.32-2.5);path('M-3 -44L0 -66 4 -45',gold);g.restore()}
   path('M22 -5L57 28 28 31 37 46 17 58Q0 50 0 32Z',ivory)
   path('M-1 15Q13 4 28 14Q13 26 -1 15ZM20 40L35 39',ink)
   oval(18,14,3,3,ivory);oval(-29,17,7,7,ivory)
   oval(-19,-57,22,23,null,ink);oval(-19,-57,37,8,null,ink);oval(-19,-57,11,11,red)
 }
 g.restore()
 for(const i of [1,3])limb(i)
}
