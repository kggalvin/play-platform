import {fingertips} from './strings.mjs?v=307e5605548a'

// Marionettes has an explicit puppet count. A missed palm or a change in
// handedness must never create an actor. Keep motion separate from casting.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function cost(a,b){
 if(!b)return 1
 const future=Math.min(85,a.at-b.at)
 return Math.min(.95,distance(a,{x:b.x+future*b.vx,y:b.y+future*b.vy}))+
   (a.label&&b.label&&a.label!==b.label?.16:0)
}
export class PuppetHands{
  two=false
  slots=[null,null]
  pending=null
  read(landmarks,labels=[],now=performance.now()){
    const seen=landmarks.slice(0,2).map((hand,i)=>({
      x:(hand[0].x+hand[9].x)*.5,y:(hand[0].y+hand[9].y)*.5,
      width:Math.max(distance(hand[5],hand[17]),distance(hand[0],hand[9])*.77),
      source:hand,tips:fingertips(hand),label:labels[i],at:now
    }))
    const slots=this.slots
    for(let i=0;i<2;i++)if(slots[i]&&now-slots[i].at>=480)slots[i]=null
    if(!seen.length){this.pending=null;return []}

    // Bind a lone palm only to a confirmed puppet. A detector echo should
    // never compete for it, even when the hand travels the full stage.
    let first=slots[1]&&!slots[0]?1:0
    if(slots[0]&&slots[1]){
      const total=k=>cost(seen[0],slots[k])+(seen[1]?cost(seen[1],slots[1-k]):0)
      if(total(1)<total(0))first=1
    }else if(seen[1]&&cost(seen[1],slots[first])<cost(seen[0],slots[first])){
      seen.reverse()
    }
    const [a,b]=seen
    const distinct=b&&distance(a,b)>Math.max(.055,.6*Math.min(a.width,b.width))
    if(!this.two||!distinct){
      slots[first^1]=null
      this.pending=null
      seen.length=1
    }else if(!slots[first^1]){
      // Three consecutive observations of two separate palms are required.
      // A missing hand or a discontinuity starts confirmation over.
      const last=this.pending
      const same=last&&now-last.at<240&&distance(b,last)<.22
      b.frames=same?last.frames+1:1
      this.pending=b.frames<3?b:null
      if(this.pending)seen.length=1
    }
    seen.forEach((hand,j)=>{
      const i=first^j,prior=slots[i]
      const dt=prior?now-prior.at:Infinity
      const smooth=dt<190
      hand.vx=smooth?(hand.x-prior.x)/Math.max(32,dt):0
      hand.vy=smooth?(hand.y-prior.y)/Math.max(32,dt):0
      if(smooth){
        hand.tips=hand.tips.map((tip,f)=>tip.map((x,k)=>{
          const old=prior.tips[f][k]
          const blend=Math.min(.88,.42+Math.abs(x-old)*6)
          return old+(x-old)*blend
        }))
      }
      slots[i]=hand
    })
    return seen.map(hand=>hand.source)
  }
  current(now,two=this.two){
    this.two=two
    if(!two){
      this.pending=null
      this.slots[0]??=this.slots[1]
      this.slots[1]=null
    }
    return this.slots.map(slot=>slot&&now-slot.at<480?slot.tips:null)
  }
}
