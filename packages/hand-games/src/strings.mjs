export const fingers=['Thumb','Index','Middle','Ring','Pinky']
export const inks=['#ec402e','#e79200','#009874','#2868eb','#9c42d9']
export const tips=[4,8,12,16,20]
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const valid=hand=>Array.isArray(hand)&&hand.length===5&&hand.every(p=>
 Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
export const flip=hand=>hand.map(([x,y])=>[1-x,y])
export function fingertips(landmarks){
 return tips.map(i=>[clamp(1-landmarks[i].x),clamp(landmarks[i].y)])
}
export function nearest(list,previous){
 if(!list.length)return null
 const choices=list.map(fingertips).filter(valid)
 if(!previous||choices.length<2)return choices[0]||null
 const distance=h=>h.reduce((d,[x,y],i)=>d+(x-previous[i][0])**2+(y-previous[i][1])**2,0)
 return choices.sort((a,b)=>distance(a)-distance(b))[0]
}
export function tension(left,right,i,offset=1.2){
 const dx=offset+right[0]-left[0],dy=right[1]-left[1]
 const length=Math.hypot(dx,dy)
 // The five open strings form a pentatonic chord. Separation bends each
 // pitch, and the average height of the two fingertips opens its filter.
 const pitch=146.83*2**(([0,7,12,16,21][i]+8*(length-.9))/12)
 return {length,pitch,light:1-(left[1]+right[1])/2}
}
export class Instrument{
 constructor(){this.notes=[];this.active=0}
 async enable(){
   if(!this.ctx){
     const ctx=this.ctx=new (window.AudioContext||window.webkitAudioContext)()
     const master=this.master=ctx.createGain()
     master.gain.value=0
     const limiter=ctx.createDynamicsCompressor()
     master.connect(limiter).connect(ctx.destination)
   }
   await this.ctx.resume()
   this.enabled=true
   this.mix()
 }
 mix(){
   // Keep roughly the level of the original five-note chord, even if
   // all sixteen hands pluck the same pitches at the same time.
   const level=.62/Math.max(1,this.active/5)
   this.master.gain.setTargetAtTime(level,this.ctx.currentTime,.025)
 }
 createNote(){
   const ctx=this.ctx
   const o=ctx.createOscillator(),filter=ctx.createBiquadFilter(),v=ctx.createGain(),pan=ctx.createStereoPanner()
   v.gain.value=0
   filter.type='lowpass';filter.Q.value=.4
   o.connect(filter).connect(v).connect(pan).connect(this.master)
   o.start()
   return {o,filter,v,pan,active:false}
 }
 mute(){
   this.enabled=false
   for(const note of this.notes){
     if(!note)continue
     note.o.stop(this.ctx.currentTime+.08)
   }
   this.notes=[]
   this.active=0
   if(this.master)this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.01)
 }
 play(i,info,energy,voice,finger=i%5){
   if(!this.enabled)return
   if(!info&&!this.notes[i]?.active)return
   const note=this.notes[i]??=this.createNote()
   const {o,v,filter,pan}=note,time=this.ctx.currentTime
   if(note.active!==!!info){
     note.active=!!info
     this.active+=info?1:-1
     this.mix()
   }
   if(info){
     const kind={glass:'sine',reed:'sawtooth',wire:'triangle'}[voice]
     if(o.type!==kind)o.type=kind
     if(note.finger!==finger){
       pan.pan.setTargetAtTime((finger-2)*.23,time,.015)
       note.finger=finger
     }
     // The display refreshes faster than tracking. Only schedule new
     // automation when a parameter changes.
     if(energy<.001)energy=0
     const cutoff=info.pitch*(1.35+info.light*4+energy*3)
     if(note.pitch!==info.pitch)o.frequency.setTargetAtTime(info.pitch,time,.035)
     if(note.cutoff!==cutoff)filter.frequency.setTargetAtTime(cutoff,time,.04)
     note.pitch=info.pitch;note.cutoff=cutoff
   }
   const gain=info ? .018+energy*.21 : 0
   if(note.gain!==gain)v.gain.setTargetAtTime(gain,time,energy>.42 ? .009 : .055)
   note.gain=gain
 }
 close(){this.mute();this.ctx?.close().catch(()=>{})}
}
