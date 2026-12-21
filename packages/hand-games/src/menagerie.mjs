// Articulated cut-paper figures. Every cut is in stage units, including
// the hatching. Single-source skeleton shared with the wooden marionettes.
export const names = [
  'Flamingo', 'Elephant', 'La Volta', 'Switchblade', 'The Escapist',
  'Orchid Mantis', 'Stag Beetle', 'Atlas Moth', 'Glass Cicada',
  'Thorn Wasp', 'Orb Weaver', 'Peacock Spider'
]
const palette = ['#c8352b', '#123e62', '#daa041', '#fff6dc', '#201b17']
const TAU = 2 * Math.PI
const length = Math.hypot
const mix = (x,y,t) => x + (y-x)*t
const between = ([ax,ay],[bx,by],t) => [mix(ax,bx,t), mix(ay,by,t)]
const cap = (u,limit) => Math.max(-limit,Math.min(limit,u))
const cuts = new Map()
function cut(shape){
  if(!cuts.has(shape)) cuts.set(shape,new Path2D(shape))
  return cuts.get(shape)
}

// A pose is viewed in a rigid frame down the crown-to-pelvis axis. Express
// each side in reflected local coordinates so the same piece fits both limbs.
function skeleton(nodes){
  const {x,y}=nodes[0]
  const angle=Math.atan2(2*x-nodes[3].x-nodes[4].x,nodes[3].y+nodes[4].y-2*y)
  const c=Math.cos(angle),s=Math.sin(angle)
  const q=nodes.map(p=>[(p.x-x)*c+(p.y-y)*s,(p.y-y)*c-(p.x-x)*s])
  const halves=[-1,1].map((sign,i)=>{
    const local=j=>[q[j+i][0]*sign,q[j+i][1]]
    return {sign,shoulder:local(1),elbow:local(5),hand:local(7),hip:local(3),knee:local(9),foot:local(11)}
  })
  return {x,y,angle,halves}
}
export function drawCreature(g,p,index,colors=palette){
  const [red,blue,gold,ivory,ink]=colors
  const {x,y,angle,halves}=skeleton(p.nodes)
  g.save()
  g.translate(x,y);g.rotate(angle)
  g.lineCap=g.lineJoin='round'
  function render(piece,fill,stroke,w){
    if(fill){g.fillStyle=fill;g.fill(piece)}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=w;g.stroke(piece)}
  }
  // Paths passed to shape are fixed patterns. Moving joints and texture
  // strokes use the immediate canvas path so the cache stays bounded.
  const shape=(d,f=null,s=ink,w=2)=>render(cut(d),f,s,w)
  function oval(x,y,rx,ry=rx,f=ink,s=ink,w=1.7){
    g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU)
    if(f){g.fillStyle=f;g.fill()}
    if(s){g.strokeStyle=s;g.lineWidth=w;g.stroke()}
  }
  function mark(s,w,x,y,...v){
    g.beginPath();g.moveTo(x,y)
    if(v.length===2)g.lineTo(...v)
    else if(v.length===4)g.quadraticCurveTo(...v)
    else g.bezierCurveTo(...v)
    g.lineWidth=w;g.strokeStyle=s;g.stroke()
  }
  function at([x,y],a,sx,sy,draw){
    g.save();g.translate(x,y);g.rotate(a);g.scale(sx,sy)
    draw()
    g.restore()
  }
  function sides(draw){
    for(const half of halves)at([0,0],0,half.sign,1,()=>draw(half))
  }
  function bone(a,b,draw,thickness=1){
    const dx=b[0]-a[0],dy=b[1]-a[1]
    at(a,Math.atan2(-dx,dy),thickness,Math.max(.01,length(dx,dy)*.01),draw)
  }
  function hatch(d,color=ink,gap=5,r=105,a=0,width=1){
    g.save();g.clip(cut(d));g.rotate(a)
    g.beginPath()
    for(let j=-r;j<=r;j+=gap){g.moveTo(j,-r);g.lineTo(j,r)}
    g.lineWidth=width;g.strokeStyle=color;g.stroke()
    g.restore()
  }
  function sun(x,y,r,outer,count,tint,twist=0,w=1.3){
    g.strokeStyle=tint;g.lineWidth=w;g.beginPath()
    for(let j=0;j<count;j++){
      const a=TAU*j/count
      g.moveTo(x+r*Math.cos(a),y+r*Math.sin(a))
      g.lineTo(x+outer*Math.cos(a+twist),y+outer*Math.sin(a+twist))
    }
    g.stroke()
  }
  function pin(x,y,r=6){
    oval(x,y,r,r,gold,ink,1.8)
    mark(ink,1.7,x-r*.52,y+r*.36,x+r*.52,y-r*.36)
  }
  function eye(x,y,r=9,hue=gold){
    oval(x,y,r+1,r+1,hue)
    oval(x,y,.66*r,.66*r,ink)
    oval(x-.22*r,y-.26*r,.18*r,.18*r,ivory,null)
  }
  function feather(x,y,a,w,h,col){
    at([x,y],a,w,h,()=>{
      shape("M0 0Q-24 19 -10 57Q-7 88 0 100Q17 51 13 32Q15 14 0 0Z",col,ink,1.6)
      mark(ink,1.3,0,6,3,57,0,95)
      for(let j=12;j<76;j+=9)mark(ink,1,-8+(j/18),j,0,j+8,9-j/22,j)
    })
  }
  function flamingo(){
    sides(({hip,knee,foot})=>{
      for(const [a,b] of [[hip,knee],[knee,foot]]){
        bone(a,b,()=>{
          shape('M-5 0Q-2 12 -4 100H5Q3 52 8 1Z',red)
          mark(ivory,1.4,1,4,0,90)
          for(let j=12;j<93;j+=8)mark(ink,.9,-4,j,2,j+1)
        })
      }
      oval(...knee,10,11,red);pin(...knee,5)
      at(foot,cap((knee[0]-foot[0])/95,.68),1,1,()=>{
        shape('M-6 -5L-21 13Q-2 4 4 18Q12 7 40 17L4 -2Z',red)
        shape('M0 0L4 17M3 0L21 11');pin(0,0,4)
      })
    })
    const back='M-64 103Q-104 110 -102 212L-121 250Q-62 216 -41 229Q77 242 66 143Q56 87 -13 105Z'
    shape(back,ink);hatch(back,ivory,6,284,.66)
    oval(-10,157,83,64,red)
    // Each quill follows either a humerus or the outer half of a wing.
    sides(({shoulder,elbow,hand})=>{
      bone(shoulder,elbow,()=>{
        for(let k=0;k<6;k++)feather(5,14+13*k,1.1-.11*k,1.45,1.19,red)
        shape('M0 -11C51 -10 27 78 0 111Q-34 88 -37 43Q-46 -4 0 -11Z',ivory)
        for(let k=0;k<6;k++)feather(-25+8*k,4+5*k,.2,.72,.6,red)
      })
      bone(elbow,hand,()=>{
        for(let j=0;j<6;j++)feather(-12+j*6,28+j*5,.68-j*.15,1,1.05,ink)
        for(let j=0;j<5;j++)feather(-16+j*9,0,.34-j*.11,.91,.84,red)
        pin(0,0);pin(0,100)
      })
    })
    // A continuous S neck, an articulated maxilla and a black filtering tip.
    const neck='M-31 169C-101 123 -28 83 2 64Q27 46 7 27L27 9Q71 56 18 83C-52 120 -18 124 22 144Q35 162 17 192L-13 204Z'
    shape(neck,red)
    g.save();g.globalAlpha*=.24;shape(neck,ivory,null);g.restore()
    shape('M-20 170C-84 121 -9 89 11 73Q42 54 22 31',null,ivory,4)
    for(let j=0;j<9;j++)mark(ink,1,-38+j*3,116+j*4,-19+j*3,138+j*3)
    for(let j=0;j<8;j++)mark(ink,1,20+j*2,62-j*4,33+j*1.5,71-j*4)
    for(let k=0;k<7;k++)mark(ivory,1.1,-42+k*3,149+k*3,-35+k*6,176+k*3,-17+k*4,188+k*3)
    shape('M-30 35Q-54 -15 -8 -28Q34 -37 46 14L41 43Q21 13 -4 33Q-21 42 -30 35Z',red)
    shape('M18 -14Q46 -14 57 6L48 30Q18 40 2 18L1 -1Z',ivory)
    shape('M40 22L56 4Q105 16 101 49Q101 69 81 88L76 48Z',ink)
    shape('M40 23L61 2 89 17 72 47Z',ivory)
    shape('M48 19L76 32Q90 40 86 60',null,gold,2)
    eye(21,5,9)
  }
  function elephant(){
    const [a,b]=halves
    const sway=cap((a.hand[1]-b.hand[1])*.0037,.69)
    function leg(top,knee,foot,pattern){
      bone(top,knee,()=>{
        shape('M-28 -5Q-46 38 -27 97Q0 118 23 102Q40 70 29 0Z',blue)
        for(let i=0;i<6;i++)mark(ivory,1.1,-23+i*4,3,-32+i*4,24,-18+i*3,84)
      })
      bone(knee,foot,()=>{
        shape('M-25 -4Q-22 62 -35 90Q-46 120 13 116Q55 111 39 91Q22 66 25 0Z',blue)
        for(let j=0;j<9;j++)mark(ivory,1.2,-22,j*7,2,j*7+6,24,j*7)
        shape('M-30 65Q4 72 29 65L32 80Q0 90 -32 80Z',pattern)
        for(let j=0;j<5;j++)oval(-22+11*j,76,3,3,gold,ink,1)
        for(let j=0;j<3;j++)oval(-17+20*j,105,10,9,ivory)
        pin(0,0,8)
      })
    }
    sides(({hip,knee,foot})=>leg(hip,knee,foot,red))
    oval(0,144,106,117,blue)
    const cloth='M-92 88L0 65 91 88 84 224 0 267 -85 224Z'
    shape(cloth,red);hatch(cloth,ink,8,290,.32,.82)
    for(let i=0;i<4;i++)mark(i%2?ink:gold,3,-84,195+i*7,0,269+i*7,84,195+i*7)
    sides(({shoulder,elbow,hand})=>{
      leg(shoulder,elbow,hand,gold)
      at([23,31],cap((hand[1]-201)/380,.43),1,1,()=>{
        const ear='M16 5C48 -57 124 -72 149 -25Q176 22 144 62Q134 67 133 98Q107 146 83 118Q34 99 16 5Z'
        shape(ear,blue);hatch(ear,ink,4.8,215,-.41)
        for(let j=0;j<17;j++){
          const t=-.46+j*.085
          mark(ivory,j%2?1:2,23,20,69,24+j*.3,29+115*Math.cos(t),21+93*Math.sin(t))
        }
        shape('M34 -6Q101 -65 131 -26M85 111Q124 127 133 55',null,ivory,2.2)
        pin(28,15)
      })
    })
    shape('M-60 82Q-99 -27 -33 -46Q5 -56 35 -46Q100 -25 60 82L41 138Q0 164 -41 138Z',blue)
    sides(()=>{
      for(let j=0;j<9;j++)mark(ivory,1,18+j*2,109,49+j,82,46+j*2,23+j*2)
      shape('M25 99Q67 137 103 76Q100 154 24 121Z',ivory)
      shape('M31 114Q64 132 93 100')
      shape('M24 49Q49 26 62 45L48 60Z',ivory)
      eye(43,45,9)
    })
    for(let j=0;j<6;j++)mark(ivory,1.4,-27,51+j*7,0,37+j*7,27,51+j*7)
    shape('M-65 -24Q0 -78 65 -24L50 -2 0 42 -51 -1Z',red)
    sun(0,-19,11,32,30,gold,.1,2)
    oval(0,-19,16,16,gold);oval(0,-19,10,10,ink)
    // Short tapering pieces share a center line. Pulling either side curls the tip.
    g.save();g.translate(0,85);g.rotate(sway*.34)
    for(let i=0;i<13;i++){
      g.rotate(sway*.17+(i>7?-.39:0))
      const w=27-i*1.38
      oval(0,11,w,20,blue)
      mark(ivory,1.6,-w+2,10,-5,1,w-4,6)
      mark(ink,1.6,-w+2,15,0,11,w-2,13)
      g.translate(0,13)
    }
    oval(0,10,11,9,ivory);oval(0,10,6,4,ink);g.restore()
  }

  function performer(){
    const diva=index===2,punk=index===3,coat=diva?red:punk?ink:blue
    sides(({hip,knee,foot,elbow,shoulder})=>{
      bone(hip,knee,()=>{
        shape('M-27 -10Q-29 24 -14 100L18 100Q40 34 24 -9Z',diva?ivory:ink)
        for(let j=0;j<3;j++)mark(diva?red:ivory,1.6,14+j*4,4,20+j*2,47,8+j*3,87)
        if(punk)shape('M-18 37L23 18L16 28 -17 49L22 46 -20 63Z',ivory)
      })
      bone(knee,foot,()=>{
        shape('M-12 -7Q-31 31 -6 99H11Q10 65 23 26L15 -6Z',diva?ivory:ink)
        if(punk)shape('M-21 23L19 32V83L-20 88Z',blue)
        for(let i=0;i<7;i++){
          const y=26+i*8
          if(punk){
            mark(ivory,1.8,-9,y,10,y+7)
            mark(ivory,1.8,10,y,-9,y+7)
          }else mark(diva?red:gold,1.6,-10,y,12,y)
        }
        shape('M-11 91H15Q30 110 52 102Q46 119 22 117L-9 113Z',diva?red:ink)
        if(punk)shape('M-13 108L49 106V119H-13Z',gold)
        pin(0,0,7)
      })
      bone(shoulder,elbow,()=>{
        shape('M-13 -3Q-4 -35 19 -8Q36 12 11 96H-12Z',coat)
        if(diva){
          oval(2,21,33,39,red)
          for(let i=-3;i<=3;i++)mark(ivory,2,i*6,-9,i*13,23,i*4,55)
        }else{
          if(punk)shape('M19 0L38 -9 24 12 49 7 20 26 34 28 18 42Z',gold)
          mark(ivory,1.7,8,2,25,23,6,92)
          shape('M-13 62L18 52 15 63 -13 70Z',red)
        }
      })
    })
    if(diva){
      // Independent skirt panels open around rising knees.
      sides(({hip,knee})=>bone(hip,knee,()=>{
        const panel='M-42 -15Q13 1 25 -12L83 136Q7 176 -41 144Z'
        shape(panel,red);hatch(panel,ivory,9,205,-.28)
        shape('M-41 124Q16 152 76 117L79 128Q7 159 -41 135Z',gold)
      }))
    }
    shape('M-51 66Q0 54 51 66Q74 70 61 105L39 153 60 220 0 241 -60 220 -39 153 -61 105Q-70 76 -51 66Z',coat)
    if(diva){
      shape('M-38 113Q0 94 38 113L32 193 0 221 -32 193Z',ink)
      for(let j=0;j<7;j++){
        mark(gold,2,-31,115+j*11,27,131+j*11)
        mark(gold,2,31,115+j*11,-27,131+j*11)
      }
      for(let k=-9;k<=9;k++)at([0,83],k*.149,1,.76,()=>{
        shape('M0 0L-10 -126 0 -158 10 -126Z',k%2?ivory:gold)
        mark(ink,1,0,-30,0,-132)
        oval(0,-129,4,10,red)
      })
      for(let j=0;j<14;j++)oval(-49+j*7.5,89+12*Math.sin(j*Math.PI/13),5,6,ivory)
    }else{
      shape('M-31 64H31L12 123 0 161 -12 123Z',ivory)
      if(punk){
        shape('M-49 72L-8 94 -31 73 27 201 -32 135 -17 125 -53 106Z',blue)
        shape('M49 72L37 103 23 98 30 117 8 139 30 67Z',red)
        shape('M-48 174L44 160 47 182 -48 199Z',gold)
        for(let i=0;i<6;i++)oval(-35+i*13,183-i*2,4,4,ink)
        shape('M-41 145L-21 174M-29 132L6 192M40 137L11 150',null,ivory,1.5)
        for(let i=0;i<8;i++)oval(-38+i*10,194-i*1.8+i*(7-i)*1.3,6,3.5,null,ivory,1.4)
        for(let i=0;i<5;i++)mark(ivory,1.8,-41+i*6,69+i*11,-35+i*6,69+i*11)
        sun(35,120,5,13,10,gold);oval(35,120,5,5,red)
      }else{
        shape('M-38 53L-62 89 -27 98 -42 110 0 160 42 110 27 98 62 89 38 53 0 149Z',ink)
        shape('M-32 77L0 87 32 77 27 101 0 93 -27 101Z',red)
        for(let i=0;i<4;i++)pin(0,155+i*18,5)
        shape('M-47 137L-15 146M-42 150L-12 156',null,ivory,2)
      }
    }
    // Distinct hair and head silhouettes behind the carved mask.
    if(diva){
      for(let k=0;k<18;k++){
        const x=47*Math.cos(k*.349),y=7+50*Math.sin(k*.349)
        oval(x,y,19,20,blue);oval(x,y,12,14,ink,ivory);oval(x,y,4,7,gold)
      }
    }else if(punk){
      for(let k=-5;k<=6;k++)at([1,17],.2*k,1,1,()=>{
        shape('M-15 -35L4 -109 13 -40Z',k%2?gold:red)
        mark(ink,1,3,-85,-4,-41)
      })
      oval(-5,10,47,53,ink)
    }else{
      shape('M-43 2L-64 -76Q-11 -89 54 -81L32 5Z',ink)
      shape('M-46 -27Q10 -16 39 -28L37 -5 -44 -4Z',red)
      shape('M-52 -71L-37 -27M-45 -72L-32 -25M-31 -70L-23 -36',null,ivory,1.5)
    }
    shape('M-39 -7Q-24 -34 31 -14Q46 15 29 44L7 69 -19 63 -37 32Z',ivory)
    shape('M-30 9Q-13 -2 -4 9L-13 13 1 22 -19 32 -28 25Z',punk?red:gold)
    shape('M-31 14Q-20 9 -8 16Q-21 22 -31 14ZM9 14Q20 7 32 12Q20 21 9 14Z',ink)
    shape('M-31 5L-9 10M7 6L26 -1M7 12L13 31 1 34',null,ink,2.5)
    // Engraved cheek shadows follow the bridge and the carved lower lid.
    for(let k=0;k<6;k++){
      mark(ink,.9,18+k*3,22,24+k*1.7,19,34,19+k*1.9)
      mark(ink,.9,-36+k*2,25,-20+k,33,-14,32+k)
    }
    for(const x of [-18,22])oval(x,14,1.9,2.3,ivory,null)
    if(diva){
      shape('M-18 46Q-8 28 0 40Q12 30 18 43Q1 64 -18 46Z',red)
      oval(0,45,9,6)
      for(const sign of [-1,1]){oval(sign*42,32,8,12,gold);oval(sign*42,53,5,10,ivory)}
    }else if(punk){
      shape('M-19 45L19 42 2 52Z',ink)
      oval(-45,31,13,13,null,gold,4)
      for(let i=0;i<5;i++)mark(ink,1.3,-31,29+i*4,-23,26+i*4)
    }else{
      shape('M-82 -18Q0 -9 77 -23Q42 8 -53 0Z',ink)
      shape('M-61 -15Q-9 -8 55 -18',null,gold,1.3)
      shape('M0 39Q-24 32 -45 47Q-13 52 0 42Q21 49 41 38Q22 31 0 39Z',ink)
      oval(-20,14,17,17,null,ink,4);oval(-20,14,15,15,null,gold,2)
      mark(ink,1,-35,19,-52,47,-23,81)
    }
    if(!diva&&!punk){
      const [[a,b],[c,d]]=halves.map(h=>[h.hand[0]*h.sign,h.hand[1]])
      const count=Math.ceil((length(c-a,b-d)+60)/12)
      for(let i=0;i<=count;i++){
        const u=i/count
        const center=[mix(a,c,u),mix(b,d,u)+52*Math.sin(u*Math.PI)]
        at(center,Math.atan2(d-b+52*Math.PI*Math.cos(u*Math.PI),c-a),1,1,()=>{
          oval(0,0,10,i%2?3:6,null,ink,2.5)
          mark(gold,1.2,-6,-2,6,-2)
        })
      }
    }
    sides(({elbow,hand})=>{
      bone(elbow,hand,()=>{
        shape('M-14 -3Q-18 37 -8 84H8Q19 39 14 -3Z',coat)
        shape('M-15 66H16L22 83H-20Z',diva?red:gold)
        shape('M-10 85Q-17 110 -10 118L-1 113Q14 136 11 91Z',ivory)
        shape('M-1 96L-2 114M4 99L6 117M9 94L10 112',null,ink,1.3)
        if(!diva&&!punk)oval(0,89,18,15,null,ink,6)
        pin(0,0)
        pin(0,100,5)
      })
    })
  }

  function entomology(){
    const mantis=index===5,stag=index===6,moth=index===7,cicada=index===8,wasp=index===9
    const spider=index>=10,fan=index===11
    const dye=[red,blue,red,blue,gold,gold,blue][index-5]

    function feelers(){
      sides(({hand})=>{
        const tilt=cap((hand[1]-202)/490,.4)
        at([13,12],tilt,1,1,()=>{
          shape('M0 0Q22 -84 82 -68',null,ink,moth?4:2)
          if(moth||wasp){
            for(let i=0;i<20;i++){
              const r=i/19,x=44*r+38*r*r,y=-168*r+100*r*r
              const h=12*Math.sin(Math.PI*r)+2
              mark(ink,2,x-h*.6,y-h,x+h*.8,y+h)
            }
          }
          oval(82,-68,moth?5:3,moth?5:3,gold)
        })
      })
    }
    function compound(x,y,w,h,col){
      at([x,y],.33,1,1,()=>{
        oval(0,0,w+4,h+4,col)
        oval(0,0,w,h,ink)
        for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
          if(i*i+j*j>11)continue
          oval(i*w/4+j%2,j*h/4,w*.09,h*.08,i+j<0?ivory:col,null)
        }
      })
    }
    function leg(a,b,c,size=1,falciform=false,claw=true){
      const striped=wasp||spider||cicada
      bone(a,b,()=>{
        if(falciform){
          shape('M-6 -1Q-34 35 -15 79L-3 117Q31 79 9 -2Z',red)
          shape('M7 0Q-12 70 -7 96',null,ivory,3)
          for(let k=0;k<9;k++)mark(ink,1.4,-16,k*7+18,5,k*7+30)
        }else{
          shape('M-6 0Q-11 16 -8 42L-4 98H5Q13 33 6 0Z',mantis?ivory:ink)
          mark(mantis?red:ivory,1.5,-3,4,-4,47,0,94)
          if(striped){
            for(let k=0;k<4;k++)mark(dye,5,-5,27+k*11,7,31+k*11)
          }
          if(stag)shape('M5 25L18 11 8 48 23 38 6 81Z',ink)
          if(mantis)shape('M-7 38Q-38 61 -12 78L5 104Q29 42 -7 38Z',red)
        }
        pin(0,0,6)
      },size)
      bone(b,c,()=>{
        if(falciform){
          shape('M-5 -5C-39 3 -25 98 14 135Q-4 101 3 36L13 1Z',ivory)
          for(let j=0;j<8;j++)at([0,14+10*j],-.03*j,.8,.8,()=>shape('M-2 2L13 15 -3 -1Z',ink))
          shape('M-26 12Q-19 84 -2 106',null,red,3)
        }else{
          shape('M-7 -1Q-6 80 -2 103L5 100Q10 29 6 0Z',ink)
          if(striped||moth)for(let j=0;j<6;j++)mark(j%2?ivory:dye,4,-4,7+11*j,6,11+11*j)
          if(mantis){
            shape('M2 8Q28 34 11 60L0 80 -7 63Q-21 30 2 8Z',ivory)
            hatch('M2 8Q28 34 11 60L0 80 -7 63Q-21 30 2 8Z',red,5,92,.65)
          }
          if(spider||stag)for(let i=0;i<8;i++)mark(ink,1.5,4,16+i*9,12+(i%2)*6,29+i*9)
        }
        if(claw){
          shape('M0 98Q-8 112 -2 130L6 142M-3 129L-10 141',null,ink,2.6)
          oval(0,102,3,4,ink)
        }
        pin(0,0,7)
      },size)
    }
    function undercarriage({shoulder,elbow,hand,hip,knee,foot}){
      // Additional pairs share a pair of pull rods. The intermediate
      // joints extend outwards to keep six or eight legs visibly distinct.
      const middle=between(elbow,knee,.46),tip=between(hand,foot,.45)
      const spread=spider?85:58
      const knee2=[middle[0]+spread,middle[1]+12]
      leg([35,139],knee2,[tip[0]+57,tip[1]+34],.86)
      if(spider){
        const edge=between(shoulder,hand,.4)
        leg([27,92],[edge[0]+104,edge[1]-73],[tip[0]+101,tip[1]-113],.82)
      }
      // The knee pivot remains exactly on its thread. A second joint
      // flares the tibia away from the abdomen and follows the same foot.
      if(spider){
        leg([23,156],[knee[0]+39,knee[1]-34],knee,1,false,false)
        bone(knee,foot,()=>{
          shape('M-7 0L-2 109 2 120 4 103 7 0Z',ink)
          for(let j=0;j<5;j++)mark(ivory,4,-5,16+j*10,5,21+j*10)
          pin(0,0)
        })
      }else leg(hip,knee,foot,mantis?.88:.95)
    }
    function elytra(){
      // Two ochre-copper shell halves. Ribbing shifts toward each margin.
      sides(({hand})=>{
        at([1,101],cap(-.025+(hand[1]-202)*.002,.41),1,1,()=>{
          const wing='M0 5Q38 -20 58 24C94 134 53 185 0 190Z'
          shape(wing,blue)
          hatch(wing,ink,5,214,-.38)
          for(let j=0;j<8;j++)mark(j%3?gold:ivory,j%3?1.3:2.4,6+j*6,18,8+j*14,94,6+j*3,180-j*2)
          shape('M4 6Q33 -3 48 15L36 27Q23 19 4 29Z',red)
          for(let j=0;j<5;j++)oval(13+j*8,17,2.3,3.3,ivory)
          pin(12,11)
        })
      })
      shape('M-12 96L0 118 12 96Z',gold)
    }
    function mothWing({hand,elbow}){
      const spread=cap((hand[0]-130)/95,.35)
      const flap=cap((hand[1]-210)/214,.88)
      at([20,88],flap*.53,1+spread*.42,1,()=>{
        const lower='M-4 3Q64 19 133 73Q157 125 114 201Q104 213 94 198Q67 221 61 193Q28 202 18 147Z'
        shape(lower,gold)
        for(let i=0;i<3;i++)at([0,-i*9],0,1,1,()=>shape('M22 157Q30 190 58 171Q75 198 94 178Q119 193 135 130',null,i%2?ivory:ink,4))
        for(let j=0;j<10;j++)mark(ink,1.6,10,17,28+j*15,105,33+j*9,175)
        oval(84,122,38,44,ink)
        sun(84,122,13,31,45,ivory,-.27,1.65)
        oval(84,122,23,24,red)
        oval(84,122,12,13,ink);oval(76,114,5,6,ivory)
      })
      at([23,78],cap((elbow[1]-136)/151,1)*.7+flap*.28,1+spread*.5,1,()=>{
        const upper='M-3 1C70 -74 161 -120 187 -76Q194 -51 163 -42Q136 -29 149 -12Q172 20 145 73Q115 97 82 79Q21 49 -3 1Z'
        shape(upper,red)
        hatch(upper,ink,5,250,.21,.8)
        shape('M6 5Q128 -99 163 -79L137 -58Q106 -55 47 2L119 22Q92 56 78 57Z',gold)
        shape('M18 -2Q112 -85 170 -78Q173 -64 166 -53Q139 -41 145 -22Q97 -47 18 -2Z',ink)
        shape('M39 4Q69 -18 108 -19L85 15Z',ivory)
        shape('M25 18Q153 29 151 10M59 62Q113 31 146 68',null,ivory,6)
        shape('M57 56Q113 25 151 62',null,ink,4)
        for(let i=0;i<7;i++)mark(ink,1.5,7,3,82+i*11,25-i*7,64+i*13,65-i*6)
        eye(152,-66,11,ivory)
        for(let i=0;i<6;i++)oval(83+i*10,70+5*Math.sin(i*.91),3,4,gold)
      })
    }
    function gauze({hand}){
      const angle=cap((hand[1]-175)/245,.66)
      for(let w=0;w<2;w++){
        const a=wasp?(w?-.58:-.18)+angle*.47:(w?.17:.41)+angle*.31
        at([27,85],a,wasp?.68:.93,wasp?.65:(w?.88:.95),()=>{
          const wing='M0 3Q108 -1 130 139Q145 210 102 250Q35 238 12 100Z'
          g.save();g.globalAlpha*=.68
          shape(wing,ivory);g.restore()
          for(let j=0;j<7;j++)mark(j%2?ink:blue,j===6?3:1.3,1,6,9+j*17,58,46+j*19,197,103,248)
          for(let k=0;k<5;k++)mark(ink,1.2,25+k*13,82+k*30,43+k*9,43+k*52,80+k*11,71+k*36)
          shape('M2 10Q97 14 125 131Q96 54 2 10Z',gold)
          for(let k=0;k<4;k++)oval(70+k*9,192+k*10,4,7,blue)
        })
      }
    }
    function abdomen(){
      if(mantis){
        shape('M-18 35L-14 90 -36 153 -21 190 0 265 28 208 35 160 15 100 15 32Z',ivory)
        sides(()=>{
          for(let j=0;j<5;j++)at([j*3,108+j*15],-.34+j*.045,.95,1.04,()=>{
            shape('M-3 9Q22 -4 28 36Q38 75 0 104Q-10 72 -3 9Z',j%2?red:ivory)
            shape('M0 21Q16 61 0 95',null,j%2?ivory:red)
          })
        })
      }else if(wasp){
        shape('M-25 109Q0 145 -31 168Q-73 225 0 337Q73 225 31 168Q0 145 25 109Z',ink)
        for(let j=0;j<5;j++)at([0,163+j*28],0,[.68,.95,1,.84,.52][j],1,()=>{
          shape('M-42 1L-22 12 0 4 22 12 42 1 41 17Q0 43 -41 17Z',gold)
          mark(ink,1.8,-35,10,0,35,35,10)
        })
        shape('M-6 321L0 371 6 321Z',ink)
      }else if(spider){
        const w=fan?89:72
        oval(0,206,w,fan?101:96,ink)
        if(fan){
          for(let j=0;j<30;j++)at([0,206],TAU*j/30,1,1,()=>{
            shape('M-12 -51L-9 -102 0 -114 11 -102 9 -58Z',j%2?blue:red)
            oval(0,-92,4,12,j%2?ivory:gold)
          })
          sun(0,206,31,80,76,ivory,.46)
          oval(0,206,54,59,blue,ink,4)
          sides(()=>{
            shape('M0 175L29 159 48 195 15 190 26 218 0 251Z',red)
            oval(25,229,10,16,ivory)
            oval(27,225,5,7,gold)
          })
        }else{
          for(let i=0;i<20;i++)mark(blue,3,-49-Math.sin(i/6)*18,139+i*7,0,148+i*7,50+Math.sin(i/6)*18,140+i*7)
          shape('M-53 149L0 175 53 149 14 206 47 259 0 246 -47 259 -14 206Z',red)
          shape('M-37 164L0 188 37 164 7 209 26 238 0 223 -26 238 -7 209Z',gold)
          for(let j=0;j<11;j++)for(const h of [-1,1])oval((49+Math.sin(j*.28)*10)*h,148+j*12,3,5,ivory)
        }
      }else{
        for(let i=0;i<11;i++){
          const w=(1-i*.038)*(moth?36:55)
          oval(0,135+i*15,w,28,i%2?ink:dye)
          mark(ivory,1.6,-w*.8,137+i*15,0,155+i*15,w*.8,137+i*15)
        }
      }
    }
    function thorax(){
      if(mantis){
        shape('M-37 85L-13 116H13L37 85 19 48H-19Z',red)
        shape('M0 38L17 81 0 120 -17 81Z',ivory)
        shape('M0 48V109M-26 71L-34 98M26 71L34 98')
      }else if(stag){
        shape('M-49 55L-69 87Q0 130 69 87L49 55Q18 33 -49 55Z',ink)
        for(let j=0;j<6;j++)mark(j%2?gold:blue,2,-51-j*2,59+j*5,0,81+j*8,51+j*2,59+j*5)
      }else{
        oval(0,92,spider?52:43,61,dye)
        sun(0,94,14,42,62,ink,.35,1.5)
        if(moth)for(let k=0;k<8;k++)mark(gold,6,-17,55+k*10,0,72+k*10,17,55+k*10)
        else{
          shape('M-15 46L0 74 15 46 27 104 0 138 -27 104Z',ink)
          shape('M0 68L-9 111 0 124 9 111Z',gold)
        }
      }
    }
    function head(){
      if(stag){
        sides(()=>{
          shape('M14 27C57 8 91 -42 16 -85L38 -44 22 -49 37 -22 9 -28 22 -2Z',ink)
          shape('M23 17Q81 -26 27 -67M32 4Q68 -27 40 -51',null,gold,1.7)
          shape('M30 24L86 -2 104 -23 104 -3 82 12',ink)
        })
        shape('M-48 18L-39 -2H39L48 18 36 58H-36Z',blue)
        sides(()=>{compound(37,23,9,14,gold);mark(ivory,1.3,18,6,27,30,11,46)})
        shape('M-7 8V45M7 8V45',null,ink,4)
      }else if(spider){
        sides(()=>{
          shape('M17 42Q54 58 11 91L23 63Q-7 69 7 43Z',ink)
          shape('M33 34Q86 62 41 96Q63 53 23 50Z',dye)
        })
        oval(0,24,fan?65:47,41,ink)
        sides(()=>{
          eye(fan?21:15,23,fan?19:10,fan?gold:red)
          eye(fan?51:36,24,fan?9:6,ivory)
          eye(8,-3,4,gold);eye(24,0,5,red)
          for(let k=0;k<9;k++)mark(ink,1,23+k*3,-3,36+k*4,-20+k*3)
          mark(ivory,2,3,49,32,60,44,39)
        })
      }else if(mantis){
        feelers()
        shape('M-58 -4L0 9 58 -4Q44 49 0 68Q-44 49 -58 -4Z',ivory)
        sides(()=>{
          compound(44,16,17,26,red)
          shape('M22 17L6 22 0 56 17 41Z',red)
          mark(ink,2.5,0,57,23,51,21,76)
        })
      }else{
        feelers()
        oval(0,27,38,37,ink)
        sides(()=>compound(cicada?43:31,22,cicada?20:14,22,dye))
        if(moth){
          oval(0,41,18,18,gold)
          shape('M15 42Q10 18 -6 30Q-21 48 -3 51Q11 52 5 39L-3 43',null,ink,2.5)
        }else{
          shape('M0 -12L18 21 0 61 -18 21Z',dye)
          shape('M0 14V57M-5 52Q-23 63 4 78M4 52Q21 63 0 78')
          for(let k=0;k<3;k++)oval(-8+k*8,17+k%2*6,4,4,cicada?red:ivory)
          if(cicada){
            for(let k=0;k<5;k++)mark(ivory,1.4,-12+k,29+k*4,0,37+k*4,12-k,29+k*4)
          }
        }
      }
    }
    sides(undercarriage)
    abdomen()
    if(moth)sides(mothWing)
    if(cicada||wasp)sides(gauze)
    if(stag)elytra()
    thorax()
    sides(({elbow,hand})=>{
      leg([mantis?14:29,82],elbow,hand,mantis?1.2:spider?1.08:.83,mantis)
    })
    head()
  }
  if(index===0)flamingo()
  else if(index===1)elephant()
  else if(index<5)performer()
  else entomology()
  g.restore()
}
