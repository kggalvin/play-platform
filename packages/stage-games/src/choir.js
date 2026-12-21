// Sherlock Hums · The agents' mouths. No samples, microphone or network.
// Each row is time, energy, mouth shape, and the six independent sung pitches.
// Mouth shapes run through closed mm, oo, oh, ah and ee. The moving formants
// stay in vocal space as the fundamental slides through them.
const book = {
  recognition: { slide:.22, score:[
    [0,   0,0, 38,50,57,62,45,69],
    [.43,.57,.3,38,50,57,62,45,69],
    [.96,.37,.7,38,50,57,62,45,69],
    [1.28,.92,2.3,38,54,62,66,45,69],
    [1.93,.47,1,38,54,62,66,45,69],
    [2.21,.83,2.1,43,55,64,67,50,71],
    [2.84,.35,.6,43,55,64,67,50,71],
    [3.26,1,2.9,38,57,66,69,50,73],
    [3.86,.77,1.45,38,57,66,69,50,73],
    [4.46,.36,.1,38,57,64,69,50,73],
    [4.84,0,0,38,57,64,69,50,73]
  ]},
  suspicion: { slide:.52, score:[
    [0,0,0,35,54,55,62,47,66],
    [.63,.6,.1,35,54,55,62,47,66],
    [1.19,.9,1.38,36,54,55,62,47,66],
    [1.86,.15,.1,36,54,55,62,47,66],
    [2.62,.78,3.82,36,53,56,63,48,68],
    [3.16,.31,.4,36,53,56,63,48,68],
    [3.93,.99,1.95,35,54,55,62,47,67],
    [4.46,.4,.43,35,54,54.1,61,47,66],
    [4.72,0,0,35,54,54.1,61,47,66]
  ]},
  revolt: { slide:.097, score:[
    [0,0,0,41,53,60,65,48,72],
    [.23,1,2.88,41,53,60,65,48,72],
    [.59,.1,0,41,53,60,65,48,72],
    [.82,.8,2.2,41,56,60,68,48,72],
    [1.16,.11,0,41,56,60,68,48,72],
    [1.43,1,3.1,40,55,62,67,47,74],
    [1.87,.05,.1,40,55,62,67,47,74],
    [2.06,.78,1.6,39,54,63,66,46,75],
    [2.28,.18,0,39,54,63,66,46,75],
    [2.55,1,3.6,38,53,65,68,45,74],
    [3.12,.47,.3,38,53,65,68,45,74],
    [3.57,1,2.6,37,56,68,71,44,76],
    [4.11,.85,2.96,37,56,68,71,44,76],
    [4.31,0,0,37,56,68,71,44,76]
  ]},
  grief: { slide:.58, score:[
    [0,0,.1,41,56,65,68,48,72],
    [.7,.45,.65,41,56,65,68,48,72],
    [1.42,.98,2.64,41,56,65,68,48,72],
    [1.98,.55,1.36,41,55,64,67,48,72],
    [2.3,.08,0,41,55,64,67,48,72],
    [2.56,.58,1.3,41,55,64,67,48,72],
    [2.78,.21,.45,41,55,64,67,48,72],
    [3.34,.91,2.04,37,53,63,68,44,72],
    [4.16,.6,1.2,37,53,61,68,44,70],
    [4.86,.25,.3,36,51,60,67,43,68],
    [5.38,0,0,36,51,60,67,43,68]
  ]},
  wonder: { slide:.38, score:[
    [0,0,0,34,53,58,62,46,65],
    [.46,.52,.4,34,53,58,62,46,65],
    [1.03,.67,1.3,34,53,62,65,46,69],
    [1.57,.93,2.05,34,55,65,69,46,72],
    [2.22,.56,1.42,34,55,65,69,46,72],
    [2.95,.87,3.54,39,58,67,70,46,74],
    [3.54,.61,2.18,39,58,67,70,46,74],
    [4.15,.94,2.82,34,60,69,72,50,77],
    [4.78,.57,.86,34,60,69,72,50,77],
    [5.22,0,0,34,60,69,72,50,77]
  ]}
}
const vowels = [[253,1030,2280],[316,806,2180],[476,931,2460],[746,1238,2570],[319,2130,2910]]
const profiles = [
  // Vocal tract scale, stereo position, vibrato, tuning in cents, gain.
  [.88,-.08,4.31,-5,1.13],[1.01,-.52,5.04,4,.93],[1.13,.48,5.41,-2,.85],
  [1.08,-.79,4.89,7,.78],[.95,.72,4.67,-7,.88],[1.18,.18,5.72,3,.68]
]
const clip = x => Math.max(0,Math.min(1,x))
const ease = x => { const t=clip(x);return t*t*(3-2*t) }
const hz = note => 440 * 2 ** ((note-69)/12)
const between = (a,b,t) => a+(b-a)*t

// A glottal pulse with a glancing second closure, a breath source, and a short
// diffuse stereo room. A seeded impulse keeps every player in the same room.
function sources(c) {
  const harmonics=new Float32Array(58),cosines=new Float32Array(58)
  for(let j=1;j<harmonics.length;j++){
    harmonics[j]=(.87+.13*Math.cos(j*2.4))*j**(-.93)
    cosines[j]=.18*Math.sin(j*2.2)*harmonics[j]
  }
  const wave=c.createPeriodicWave(cosines,harmonics)
  const rate=c.sampleRate,noise=c.createBuffer(1,rate,rate)
  let n=77
  const random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/2147483648-1)
  const sample=noise.getChannelData(0)
  for(let i=0;i<sample.length;i++)sample[i]=random()
  const room=c.createBuffer(2,Math.floor(rate*1.46),rate)
  for(let side=0;side<2;side++){
    const imp=room.getChannelData(side)
    let v=0,energy=0
    for(let i=Math.floor(rate*.027);i<imp.length;i++){
      v=.78*v+.22*random()
      imp[i]=v*Math.exp(-4.7*i/rate)
      energy+=imp[i]**2
    }
    const scale=.68/Math.sqrt(energy)
    for(let j=0;j<imp.length;j++)imp[j]*=scale
    for(let k=0;k<4;k++)imp[Math.round((.039+side*.005+k*.014)*rate)]=.28/(k+1)
  }
  return {wave,noise,room}
}

export class Choir {
  constructor(context=null) {
    this.ctx=context
    this.enabled=true
    this.groups=new Map()
    this.owns=!context
    this.closed=false
  }

  // Call from a click or key press. A blocked audio device needn't block play.
  async unlock() {
    if(this.closed)return false
    try {
      this.ctx ??= new (window.AudioContext||window.webkitAudioContext)()
      if(this.owns && this.ctx.state!=='running')await this.ctx.resume()
      return true
    } catch { this.enabled=false;return false }
  }
  mute(yes) { this.enabled=!yes;if(yes)this.hush() }

  // Lower the score and hum under dialogue. Live callers keep their own mix.
  duck(speaking) {
    this.speaking=speaking
    if(!this.mix)return
    const gain=this.mix.gain,now=this.ctx.currentTime
    gain.cancelScheduledValues(now)
    gain.setTargetAtTime(speaking?.18:1,now,speaking?.012:.19)
  }

  _fade(key) {
    const g=this.groups.get(key)
    if(!g)return
    const now=this.ctx.currentTime
    this.groups.delete(key)
    g.master.gain.setTargetAtTime(0,now,.005)
    for(const source of g.sources)source.stop(now+.035)
    g.timer.stop(now+.045)
  }

  hush() {
    for(const key of this.groups.keys())this._fade(key)
  }

  close() {
    this.hush()
    this.enabled=false
    this.closed=true
    if(this.owns && this.ctx?.state!=='closed')this.ctx?.close().catch(()=>{})
  }

  _group(key,seconds,wet=.29) {
    const c=this.ctx
    if(!c||!this.enabled||this.closed||c.state==='closed')return
    if(!this.bank){
      this.bank=sources(c)
      const limiter=this.limiter=c.createWaveShaper()
      limiter.curve=Float32Array.from({length:4097},(_,i)=>.84*Math.tanh((i-2048)/1575))
      this.mix=c.createGain()
      this.mix.gain.value=this.speaking?.18:1
      limiter.connect(this.mix).connect(c.destination)
    }
    this._fade(key)
    const input=c.createGain(),master=c.createGain(),room=c.createConvolver(),echo=c.createGain()
    room.normalize=false
    room.buffer=this.bank.room
    echo.gain.value=wet
    input.connect(master)
    input.connect(room).connect(echo).connect(master)
    master.connect(this.limiter)
    const t=c.currentTime+.022,sourcesList=[]
    const timer=c.createConstantSource()
    timer.onended=()=>{
      if(this.groups.get(key)?.timer===timer)this.groups.delete(key)
      input.disconnect()
      master.disconnect()
      room.disconnect()
    }
    timer.start(t)
    timer.stop(t+seconds+1.46)
    const play=(src,delay=0,d=seconds)=>{
      sourcesList.push(src)
      src.start(t+delay)
      src.stop(t+delay+d)
    }
    const group={input,t,seconds,play,master,timer,sources:sourcesList}
    this.groups.set(key,group)
    return group
  }

  _voice(g,piece,index,amount,skip,solo=false) {
    const c=this.ctx
    const [size,position,rate,cents,weight]=profiles[index]
    const {score,slide}=piece
    const length=score.at(-1)[0],lag=solo?0:.038*index
    const count=Math.ceil(g.seconds*145)+1
    const curves=Array.from({length:8},()=>new Float32Array(count))
    const [pitch,twin,level,breath,open,...formants]=curves
    let j=1
    for(let k=0;k<count;k++){
      const elapsed=g.seconds*k/(count-1)
      const time=length*clip((elapsed+skip-lag)/(length-lag))
      while(j<score.length-1&&time>score[j][0])j++
      const a=score[j-1],b=score[j],progress=ease((time-a[0])/(b[0]-a[0]))
      const fraction=ease(1-(b[0]-time)/Math.min(b[0]-a[0],slide*(1+.07*index)))
      const amp=between(a[1],b[1],progress),v=between(a[2],b[2],progress)
      const vibrato=(solo?.049:.142)*ease(time/.64)*Math.sin(6.28318*rate*time+.28*Math.sin(time*4.81)+index)
      const drift=.045*Math.sin(time*3.9+index*2)
      const note=between(a[3+(solo?0:index)],b[3+(solo?0:index)],fraction)+cents*.01
        +vibrato+drift-.65*Math.exp(-time*10)-.24*ease(1-(length-time)/.24)
      pitch[k]=hz(note)
      twin[k]=hz(note+.085+.034*Math.sin(2.2*time+index))*(index===0?.5:1)
      level[k]=amount*weight*amp*ease(elapsed/.032)*(.96+.04*Math.sin(19*time+index))
      breath[k]=.016+.038*ease(1-time/.38)+.04*ease(1-(length-time)/.45)
      open[k]=.55+.65*ease(v/2)
      const pos=Math.floor(v)
      for(let q=0;q<3;q++){
        formants[q][k]=size*between(vowels[pos][q],vowels[pos+1][q],v-pos)
      }
    }
    const curve=(param,values)=>param.setValueCurveAtTime(values,g.t,g.seconds)
    const bus=c.createGain(),pan=c.createStereoPanner(),mouth=c.createGain()
    curve(bus.gain,level)
    curve(mouth.gain,open)
    pan.pan.value=solo?0:position
    mouth.connect(bus)
    bus.connect(pan).connect(g.input)
    const osc=c.createOscillator()
    osc.setPeriodicWave(this.bank.wave)
    curve(osc.frequency,pitch)
    const send=(from,to,vol)=>{
      const tap=c.createGain()
      tap.gain.value=vol
      from.connect(tap).connect(to)
    }
    const air=c.createBufferSource(),flow=c.createGain(),larynx=c.createGain()
    air.buffer=this.bank.noise;air.loop=true;air.playbackRate.value=1+index*.013
    curve(flow.gain,breath)
    air.connect(flow).connect(larynx)
    osc.connect(larynx)
    for(let q=0;q<3;q++){
      const resonator=c.createBiquadFilter()
      resonator.type='bandpass'
      resonator.Q.value=[5.7,8.1,10.4][q]
      curve(resonator.frequency,formants[q])
      larynx.connect(resonator)
      send(resonator,mouth,[1.07,.72,.46][q])
    }
    const shadow=c.createOscillator()
    curve(shadow.frequency,twin)
    send(shadow,bus,index===0?.123:.064)
    send(osc,bus,.19)
    g.play(air);g.play(osc);g.play(shadow)
  }

  chant(kind='recognition',count=3,offsetSeconds=0) {
    if(kind==='silent'){this._fade('chorus');return 0}
    const piece=Object.hasOwn(book,kind)?book[kind]:book.recognition
    const n=Math.min(6,Math.max(3,Math.round(count)||3))
    const skip=Math.max(0,Number(offsetSeconds)||0)
    const left=piece.score.at(-1)[0]-skip
    if(left<.07)return 0
    const g=this._group('chorus',left,.36)
    if(!g)return 0
    for(let i=0;i<n;i++)this._voice(g,piece,i,.545/Math.sqrt(n),skip)
    return left
  }

  sing(note,part=0,level=1) {
    if(!Number.isFinite(note))return
    const m=Math.min(84,Math.max(36,note))
    const g=this._group('guide'+part,.67,.21)
    if(g)this._voice(g,{slide:.12,score:[[0,0,0,m],[.078,.82,1,m],[.32,1,2,m],[.51,.75,.95,m],[.67,0,0,m]]},(part+1)%6,.46*level,0,true)
  }

  sting(type) {
    // Three motifs mark the clock, the questioning and the final curtain.
    const score={alibi:[38,50,45,38],accuse:[57,58,50],verdict:[38,50,57,66,73]}
    const notes=score[type]||(type==='join'?[55,62,69]:[79,74])
    const g=this._group('bell',1.85,.27)
    if(!g)return
    const c=this.ctx
    notes.forEach((m,i)=>{
      const delay=i*(type==='alibi'?.31:type==='accuse'?.19:type==='verdict'?.108:.071)
      for(const [k,ratio] of [1,2.011,2.71,4.14].entries()){
        const at=g.t+delay,o=c.createOscillator(),gain=c.createGain(),pan=c.createStereoPanner()
        const hz0=hz(m)*ratio,d=(type==='message'?.28:.8)/(1+k*.41)
        o.frequency.setValueAtTime(hz0*1.029,at)
        o.frequency.exponentialRampToValueAtTime(hz0,at+.032)
        gain.gain.setValueAtTime(0,at)
        gain.gain.linearRampToValueAtTime((type==='message'?.052:.089)*[1,.49,.26,.12][k],at+.007)
        gain.gain.exponentialRampToValueAtTime(.00001,at+d)
        pan.pan.value=(i%2?1:-1)*.33
        o.connect(gain).connect(pan).connect(g.input)
        g.play(o,delay,d+.02)
      }
    })
  }
}
