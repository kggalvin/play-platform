// Borrowed Voices only. Each listener makes a temporary mix after opting in.
// Remote tracks stay owned by Mesh. Never publish this output or stop a track.
const clamp=(n,min,max)=>Math.min(max,Math.max(min,Number(n)||0))
const glide=(param,value,now)=>param.setTargetAtTime(value,now,.014)
const halls=new WeakMap()
function hall(c){
  if(halls.has(c))return halls.get(c)
  const impulse=c.createBuffer(2,Math.round(c.sampleRate*1.8),c.sampleRate)
  for(let side=0;side<2;side++){
    const data=impulse.getChannelData(side)
    for(let i=Math.floor(.018*c.sampleRate);i<data.length;i++)
      data[i]=(Math.random()*2-1)*Math.exp(-4.3*i/data.length)
  }
  halls.set(c,impulse)
  return impulse
}

// Two moving delay taps play overlapping grains, a half cycle apart.
// For y(t) = x(t - delay(t)), the read rate is 1 - d(delay)/dt.
// Each tap wraps back only at the silent end of its raised-cosine window.
function shift(c,input,output,semitones,sources){
  const ratio=2**(semitones/12)
  const span=.1
  const length=Math.round(span*c.sampleRate/Math.abs(1-ratio))
  const now=c.currentTime
  for(let tap=0;tap<2;tap++){
    const delay=c.createDelay(.12),window=c.createGain()
    input.connect(delay).connect(window).connect(output)
    for(const [param,curve] of [
      [delay.delayTime,u=>.004+span*(ratio>1?1-u:u)],
      [window.gain,u=>.5-.5*Math.cos(2*Math.PI*u)]
    ]){
      const wave=c.createBuffer(1,length,c.sampleRate)
      const data=wave.getChannelData(0)
      for(let i=0;i<length;i++)data[i]=curve((i/length+tap*.5)%1)
      const source=c.createBufferSource()
      param.value=0
      source.buffer=wave
      source.loop=true
      source.connect(param)
      source.start(now)
      sources.push(source)
    }
  }
}
function patch(c,preset){
  const input=c.createGain(),output=c.createGain(),sources=[]
  const filter=(type,hz)=>{
    const node=c.createBiquadFilter()
    node.type=type;node.frequency.value=hz
    return node
  }
  let feedback
  if(preset===1||preset===2)shift(c,input,output,preset===1?7:-5,sources)
  else if(preset===3){
    const room=c.createConvolver()
    room.buffer=hall(c)
    input.connect(room).connect(output)
  }else if(preset===4){
    const grit=c.createWaveShaper()
    grit.curve=Float32Array.from({length:1025},(_,i)=>.52*Math.tanh((i-512)/156))
    input.connect(filter('highpass',420)).connect(grit).connect(filter('lowpass',2800)).connect(output)
  }else if(preset===5){
    const echo=c.createDelay(1)
    echo.delayTime.value=.3125
    feedback=c.createGain()
    feedback.gain.value=.39
    input.connect(echo).connect(output)
    echo.connect(filter('lowpass',3900)).connect(feedback).connect(echo)
  }
  return {input,output,close(){
    for(const src of sources){src.stop();src.disconnect()}
    input.disconnect();feedback?.disconnect();output.disconnect()
  }}
}

// Public for offline audio tests. Patch changes crossfade only the wet path.
export class Channel {
  constructor(c,destination){
    this.c=c
    this.input=c.createGain()
    this.dry=c.createGain()
    this.level=c.createGain()
    this.input.connect(this.dry).connect(this.level).connect(destination)
    this.pending=new Map()
  }
  set(preset,wet,level=this.volume??1){
    const c=this.c,now=c.currentTime
    this.volume=level
    if(this.preset!==preset){
      const prev=this.effect
      if(prev){
        glide(prev.output.gain,0,now)
        this.pending.set(prev,setTimeout(()=>this.forget(prev),120))
      }
      this.effect=null
      if(preset){
        const effect=this.effect=patch(c,preset)
        effect.output.gain.value=0
        this.input.connect(effect.input)
        effect.output.connect(this.level)
      }
      this.preset=preset
    }
    const amount=preset?clamp(wet,0,100)/100:0
    glide(this.dry.gain,1-amount,now)
    if(this.effect)glide(this.effect.output.gain,amount,now)
    glide(this.level.gain,level,now)
  }
  forget(effect){
    clearTimeout(this.pending.get(effect))
    this.pending.delete(effect)
    this.input.disconnect(effect.input)
    effect.close()
  }
  close(){
    for(const effect of this.pending.keys())this.forget(effect)
    if(this.effect)this.forget(this.effect)
    this.input.disconnect()
    this.level.disconnect()
  }
}

// A local pitched 'oo' with a little vibrato. No mic is needed for a sound
// check. The stand-ins trade short notes above the same 96 BPM pulse.
const riffs=[
  [60,64,null,67,69,null,64,null],[48,null,55,null,53,null,50,55],
  [72,null,69,67,null,64,null,67],[55,60,null,64,null,60,62,null],
  [64,69,null,72,74,null,72,69],[48,null,null,52,55,null,52,null]
]
function note(c,dest,midi,when,duration,volume){
  const freq=440*2**((midi-69)/12)
  const tone=c.createOscillator(),gain=c.createGain()
  tone.setPeriodicWave(c.createPeriodicWave(new Float32Array(7),new Float32Array([0,1,.52,.23,.09,.11,.04])))
  tone.frequency.setValueAtTime(freq*.95,when)
  tone.frequency.exponentialRampToValueAtTime(freq,when+.046)
  for(let i=.08;i<duration;i+=.05)tone.frequency.linearRampToValueAtTime(freq*(1+.005*Math.sin(i*32)),when+i)
  gain.gain.setValueAtTime(0,when)
  gain.gain.linearRampToValueAtTime(volume,when+.032)
  gain.gain.setTargetAtTime(0,when+duration*.63,duration*.065)
  tone.connect(gain).connect(dest)
  tone.onended=()=>{tone.disconnect();gain.disconnect()}
  tone.start(when)
  tone.stop(when+duration+.04)
}

export class JamMix {
  constructor(context){
    this.c=context
    this.channels=new Map()
    const limiter=this.limiter=context.createDynamicsCompressor()
    limiter.threshold.value=-6;limiter.knee.value=4;limiter.ratio.value=18
    limiter.attack.value=.003;limiter.release.value=.12
    limiter.connect(context.destination)
    this.clock=setInterval(()=>this.playBand(),100)
  }
  sync(s){
    for(const [id,line] of this.channels){
      if(!s.players.some(q=>q.id===id)){
        line.source?.disconnect()
        line.close()
        this.channels.delete(id)
      }
    }
    const origin=this.c.currentTime-Math.max(0,s.now-s.at)/1000
    if(this.turn!==s.turn){
      this.turn=s.turn
      this.period=60/s.show.bpm
      this.origin=origin
      this.tick=Math.ceil((this.c.currentTime-this.origin)/this.period)
    }else{
      // An opt-in can land between polls. Ease back onto the room pulse
      // without replaying already scheduled notes.
      this.origin+=(origin-this.origin)*.28
    }
  }
  // A source can be replaced in-place when a peer switches mic/camera.
  // Only silence the direct <video> route if its exact audio track is routed.
  route(player,stream,strip,{self,monitor,roomAudio,agentAudio,volume}){
    const c=this.c,id=player.id
    let line=this.channels.get(id)
    const track=(!player.bot&&(!self||monitor)&&roomAudio&&player.online&&
      stream?.getAudioTracks().find(t=>t.readyState==='live'))||null
    // Sever old sends as well as the dry path. Muting or replacing a mic
    // must also silence any remaining echoes belonging to its former track.
    if(line?.track&&line.track!==track){
      line.source.disconnect()
      line.close()
      this.channels.delete(id)
      line=null
    }
    if(!line){
      line=new Channel(c,this.limiter)
      this.channels.set(id,line)
    }
    if(line.track!==track){
      line.source?.disconnect()
      line.track=line.source=null
      if(track){
        const source=c.createMediaStreamSource(new MediaStream([track]))
        source.connect(line.input)
        line.source=source;line.track=track
      }
    }
    line.bot=player.bot&&agentAudio&&roomAudio
    line.role=player.avatar||0
    const gain=player.bot?(line.bot?1:0):self ? .62 : roomAudio?volume:0
    line.set(strip.preset,strip.wet,gain)
    return !!line.track&&c.state==='running'
  }
  playBand(){
    const c=this.c
    if(!this.period||c.state!=='running')return
    const now=c.currentTime
    this.tick=Math.max(this.tick,Math.ceil((now-this.origin-.065)/this.period))
    const at=this.origin+this.tick*this.period
    if(at>now+.16)return
    const bots=[...this.channels.values()].filter(line=>line.bot)
    for(const line of bots){
      const midi=riffs[(line.role+5)%6][this.tick%8]
      if(midi!=null)note(c,line.input,midi,Math.max(now,at),this.period*.85,.16/Math.sqrt(bots.length))
    }
    this.tick++
  }
  preview(id,wet,preset){
    this.channels.get(id)?.set(preset,wet)
  }
  test(id){
    const line=this.channels.get(id)
    if(!line||this.c.state!=='running')return false
    if(this.lastTest>this.c.currentTime)return true
    this.lastTest=this.c.currentTime+1.48
    for(const [i,midi] of [57,64,60].entries())note(this.c,line.input,midi,this.c.currentTime+.03+i*.42,.38,.32)
    return true
  }
  close(){
    clearInterval(this.clock)
    this.limiter.disconnect()
    for(const line of this.channels.values()){line.source?.disconnect();line.close()}
    this.channels.clear()
  }
}
