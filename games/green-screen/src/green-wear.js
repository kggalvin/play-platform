import {plates,art} from './green-wear-art.js'

const ns='http://www.w3.org/2000/svg'
export const wearables=['Glasses','Moustaches','Hair','Hats','Clothes','Props'].flatMap(name=>
  plates.filter(item=>item.group===name).map(({id,label,group})=>({id,label,group})))
export function itemPreview(id){
  const item=plates.find(p=>p.id===id)
  return item?`<svg xmlns="${ns}" aria-hidden="true" viewBox="${item.bounds}" preserveAspectRatio="xMidYMid meet">${art(item)}</svg>`:''
}

// Read the existing alpha mask at low resolution. The jacket and lapel
// retain their own axis when a performer tilts their head.
const n=64
let scratch
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value))
function outline(canvas){
  if(!scratch){
    const target=document.createElement('canvas')
    target.width=target.height=n
    scratch=target.getContext('2d',{willReadFrequently:true})
  }
  scratch.clearRect(0,0,n,n)
  scratch.drawImage(canvas,0,0,n,n)
  const alpha=scratch.getImageData(0,0,n,n).data
  const solid=(x,y)=>alpha[(x+n*y)*4+3]>125
  const edge=(y)=>{
    let left=0,right=n-1
    while(left<n&&!solid(left,y))left++
    while(right>=left&&!solid(right,y))right--
    return {x:(left+right+1)/2/n,width:(right-left+1)/n}
  }
  let top=0
  while(top<n&&edge(top).width<.09)top++
  if(top>=n)return null
  const head=edge(Math.min(n-1,top+10))
  const w=head.width>.85?.5:clamp(head.width*.91,.19,.65)
  const x=head.x,y=top/n+.67*w
  const estimate={
    width:w,roll:0,eyesX:x,eyesY:y,eyesWidth:w,browX:x,browY:y-.41*w,
    chinX:x,chinY:y+.69*w,lipX:x,lipY:y+.37*w,lipWidth:w,
    mouthX:x+.21*w,mouthY:y+.45*w
  }
  function shoulders({width,chinX,chinY}){
    const base=edge(Math.min(n-1,Math.round(n*(chinY+.31*width))))
    const cx=base.width>width&&base.width<1?chinX+clamp(base.x-chinX,-width*.23,width*.23)*.65:chinX
    const height=(side)=>{
      const col=Math.floor((cx+side*.7*width)*n)
      if(col<0||col>=n)return null
      for(let row=Math.max(0,Math.floor(n*(chinY-.18*width)));row<n;row++)
        if(solid(col,row)&&solid(col,row+1))return row/n
      return null
    }
    const left=height(-1),right=height(1)
    const tilt=left!==null&&right!==null?clamp((right-left)/(width*1.4),-.2,.2):0
    return {cx,cy:chinY+.045*width,tilt}
  }
  return {estimate,shoulders}
}

// Keep a single transferable frame in flight. A busy device drops probes
// instead of building a queue of increasingly stale frames.
const seats=new Set()
let worker,timer,busy,failed
function finish(face){
  const job=busy
  busy=null
  if(face?.failed){
    failed=true
    worker?.terminate()
    worker=null
    return
  }
  if(job&&job.version===job.seat.version)job.seat.render(face)
}
async function probe(seat){
  const job=busy={seat,version:seat.version}
  try{
    if(!worker){
      const next=worker=new Worker(new URL('./green-wear-worker.js',import.meta.url))
      next.onmessage=e=>{if(worker===next)finish(e.data)}
      next.onerror=()=>{if(worker===next)finish({failed:true})}
    }
    const frame=await createImageBitmap(seat.canvas)
    if(job===busy)worker.postMessage(frame,[frame])
    else frame.close()
  }catch{if(job===busy)finish({failed:true})}
}
function tick(){
  if(document.hidden)return
  const now=performance.now()
  for(const seat of seats){
    if(now-seat.lastRender>180)seat.render(null)
    if(!busy&&!failed&&now-seat.lastProbe>=65){
      seat.lastProbe=now
      // Rotate the set to give every participant the same priority.
      seats.delete(seat)
      seats.add(seat)
      probe(seat)
    }
  }
}
function stop(seat){
  seat.version++
  seats.delete(seat)
  if(!seats.size){
    clearInterval(timer)
    worker?.terminate()
    worker=timer=busy=null
    failed=false
  }
}

function smooth(prior,sample,weight){
  if(!prior)return sample
  for(const key in sample)prior[key]+=(sample[key]-prior[key])*weight
  return prior
}
function transform(x,y,width,roll){
  return `translate(${x*1000} ${y*1000}) rotate(${roll*180/Math.PI}) scale(${width*5})`
}

export class Fitting {
  constructor(element,canvas){
    this.canvas=canvas
    this.version=0
    this.lastFace=-Infinity
    this.overlay=document.createElementNS(ns,'svg')
    this.overlay.classList.add('greenWear')
    this.overlay.setAttribute('viewBox','0 0 1000 1000')
    this.overlay.setAttribute('aria-hidden','true')
    element.append(this.overlay)
  }

  update(ids,active){
    if(this.closed)return
    const chosen=active?plates.filter(item=>ids.includes(item.id)):[]
    const key=chosen.map(item=>item.id).join(',')
    if(key===this.key)return
    this.key=key
    this.overlay.innerHTML=chosen.map(item=>`<g data-anchor="${item.anchor}" data-wear="${item.id}">${art(item)}</g>`).join('')
    if(!chosen.length){
      stop(this)
      this.face=this.body=null
      this.lastFace=-Infinity
      this.overlay.style.visibility='hidden'
      return
    }
    seats.add(this)
    this.lastProbe=-Infinity
    this.render(null)
    timer??=setInterval(tick,34)
  }

  render(measured){
    const now=this.lastRender=performance.now()
    const shape=outline(this.canvas)
    if(!shape){
      this.overlay.style.visibility='hidden'
      return
    }
    if(measured){
      this.face=smooth(this.face,measured,.73)
      this.lastFace=now
    }
    if(!this.face||now-this.lastFace>430){
      this.face=smooth(this.face,shape.estimate,.5)
      this.overlay.dataset.fit='outline'
    }else this.overlay.dataset.fit='face'
    const f=this.face
    this.body=smooth(this.body,shape.shoulders(f),.45)
    const {cx,cy,tilt}=this.body
    const offsets={
      eyes:[f.eyesX,f.eyesY,f.eyesWidth,f.roll],
      brow:[f.browX,f.browY,f.width,f.roll],
      hair:[f.browX+.08*f.width*Math.sin(f.roll),f.browY-.08*f.width*Math.cos(f.roll),f.width,f.roll],
      lip:[f.lipX,f.lipY,f.lipWidth,f.roll],
      mouth:[f.mouthX,f.mouthY,f.width,f.roll],
      neck:[cx,cy,f.width,tilt],
      lapel:[cx+f.width*(.51-.37*tilt),cy+f.width*(.37+.51*tilt),f.width,tilt],
      mic:[cx-.57*f.width,cy+.35*f.width,f.width,0]
    }
    for(const g of this.overlay.children)g.setAttribute('transform',transform(...offsets[g.dataset.anchor]))
    this.overlay.style.visibility='visible'
  }

  close(){
    this.closed=true
    stop(this)
    this.overlay.remove()
  }
}
