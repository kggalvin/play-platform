import {Room,RoomEvent,Track,LocalVideoTrack} from '/livekit.mjs'
import {portraitFeed,Portraits} from '/original/graphogram/portrait-feed.js'
import {captureInput,inputError} from '/source/inputs.js'

const $=id=>document.getElementById(id)
const shared=state=>state?.game==='lobby'||state?.game==='charades'

// One persistent room, but never carry an audio publication into another
// scene. A late frame, permission prompt or publish cannot re-open a route.
export function mediaRoom({call,camera,notice}){
  let state,connection,connected=false,link,ready,session=0
  let roster='',allowed='',admitted=new Set(),scope=0
  let cameraRequest=0,micRequest=0,videoSource,mic,localFeed
  let outgoing={},publishing=Promise.resolve()
  const tiles=new Map(), remote=new Map()
  const portraits=new Portraits((id,status)=>{
    const tile=tiles.get(id)
    if(tile)tile.node.dataset.portrait=status
  })
  const permission=()=>state.players.filter(p=>p.id!==state.me&&(shared(state)||admitted.has(p.id))).map(p=>p.id)
  const label=()=>state.game+'-'+state.epoch
  function controls(){
    $('roomMedia').hidden=!state?.mediaEnabled || !shared(state)
    $('roomCam').disabled=$('roomMic').disabled=!connected
    $('roomMic').textContent=mic?'Mute mic':'Mic off'
    $('roomCam').textContent=localFeed?'Stop sharing':'Share cutout'
    $('roomMic').setAttribute('aria-pressed',String(!!mic))
    $('roomMic').setAttribute('aria-label',mic?'Mute microphone':'Unmute for everyone here')
    $('roomCam').setAttribute('aria-pressed',String(!!localFeed))
    $('liveState').textContent=connected?(state.game==='charades'?'Cast':'Green room'):'Connecting…'
    $('listen').hidden=!connected||connection.canPlaybackAudio
  }
  function setTrack(kind,source){
    const old=outgoing[kind]
    if(old?.source===source || (!old&&!source))return
    const conn=connection
    old?.track.stop()
    delete outgoing[kind]
    const item=source?{source,track:source.clone(),name:label()}:null
    if(item)outgoing[kind]=item
    publishing=publishing.then(async()=>{
      if(old?.publication)await old.owner.unpublishTrack(old.publication.track,true)
      if(!item||item!==outgoing[kind])return
      await ready
      if(item!==outgoing[kind]||!connected||connection!==conn)return
      item.owner=conn.localParticipant
      // The masked canvas track belongs to a child window. Wrap it explicitly
      // so SDK instanceof checks don't mistake it for a LiveKit Track.
      const track=kind==='video'?new LocalVideoTrack(item.track,undefined,true):item.track
      item.publication=await item.owner.publishTrack(track,{
        name:item.name,source:kind==='video'?Track.Source.Camera:Track.Source.Microphone,
        simulcast:false,videoCodec:'vp8',stopMicTrackOnMute:true
      })
    }).catch(()=>{
      if(item && item===outgoing[kind]){
        if(kind==='audio')stopMic()
        else stopVideo()
        notice('Could not share '+kind+'. Try turning it on again.')
      }
    })
  }
  function display(tile,video,audio){
    if(tile.image!==video){
      tile.image=video
      portraits.remove(tile.id)
      tile.video.srcObject=video?new MediaStream([video]):null
      tile.canvas.hidden=!video
      tile.empty.hidden=!!video
      if(video){
        tile.video.play().catch(()=>{})
        portraits.bind(tile.id,tile.video,tile.canvas)
      }
    }
    if(tile.sound!==audio){
      tile.sound=audio
      tile.audio.srcObject=audio?new MediaStream([audio]):null
      if(audio)tile.audio.play().catch(()=>{$('listen').hidden=false})
    }
  }
  function clearTiles(){
    for(const tile of tiles.values()){display(tile,null,null);tile.node.remove()}
    tiles.clear()
    portraits.close()
  }
  function render(){
    if(!state||!shared(state)||!state.mediaEnabled)return
    for(const [id,tile] of tiles)if(!state.players.some(p=>p.id===id)){
      display(tile,null,null);tile.node.remove();tiles.delete(id)
    }
    for(const p of state.players){
      const me=p.id===state.me
      if(!tiles.has(p.id)){
        const node=document.createElement('figure')
        node.dataset.id=p.id
        node.innerHTML='<video autoplay muted playsinline></video><audio autoplay></audio><canvas hidden></canvas><b></b><figcaption></figcaption>'
        const [video,audio,canvas,empty,caption]=node.children
        if(me)node.classList.add('mine')
        tiles.set(p.id,{id:p.id,node,video,audio,canvas,empty,caption})
        $('tiles').append(node)
      }
      const t=tiles.get(p.id)
      const tracks=remote.get(p.id)
      display(t,me?localFeed?.track:tracks?.video,me?null:tracks?.audio)
      t.caption.textContent=p.name+(me?' · You':'')+((me?mic:tracks?.audio)?' · Mic':'')
      t.empty.textContent=[...p.name][0].toUpperCase()
    }
  }
  function refresh(){
    if(!state||!connected)return
    const ids=permission(), key=JSON.stringify(ids)
    if(allowed!==key){
      allowed=key
      connection.localParticipant.setTrackSubscriptionPermissions(false,
        ids.map(participantIdentity=>({participantIdentity,allowAll:true})))
    }
    remote.clear()
    for(const participant of connection.remoteParticipants.values()){
      const tracks={}
      for(const pub of participant.trackPublications.values()){
        const listen=ids.includes(participant.identity)&&pub.trackName===label()&&
          (pub.kind===Track.Kind.Video||shared(state))
        if(pub.isDesired!==listen)pub.setSubscribed(listen)
        if(listen&&pub.track&&!pub.isMuted)tracks[pub.kind]=pub.track.mediaStreamTrack
      }
      remote.set(participant.identity,tracks)
    }
    render()
    link?.refresh()
  }
  function stopMic(){
    micRequest++
    mic?.stop()
    mic=null
    setTrack('audio',null)
    controls()
    render()
  }
  function stopVideo(){
    cameraRequest++
    setTrack('video',null)
    videoSource?.stop()
    videoSource=null
    localFeed?.close()
    localFeed=null
    camera.sharing(false)
    controls()
    render()
  }
  async function shareVideo(){
    if(!connected||!shared(state))return
    const request=++cameraRequest
    try{
      if(!await camera.ensure()||request!==cameraRequest)return
      videoSource=camera.borrow()
      localFeed=portraitFeed(videoSource)
      localFeed.track.onended=()=>{if(request===cameraRequest)stopVideo()}
      setTrack('video',localFeed.track)
      camera.sharing(true)
      controls()
      render()
    }catch{
      if(request===cameraRequest){stopVideo();notice('Camera unavailable. Check the preview.')}
    }
  }
  $('studio').addEventListener('cameraoff',stopVideo)
  $('roomMic').onclick=async()=>{
    if(mic)return stopMic()
    if(!connected||!shared(state))return
    const request=++micRequest
    try{
      const stream=await captureInput('audio',{echoCancellation:true,noiseSuppression:true})
      if(request!==micRequest){stream.getTracks().forEach(t=>t.stop());return}
      mic=stream.getAudioTracks()[0]
      mic.onended=()=>{if(request===micRequest)stopMic()}
      setTrack('audio',mic)
      controls()
      render()
    }catch(error){if(request===micRequest)notice(inputError('Microphone',error))}
  }
  $('roomCam').onclick=()=>{
    if(localFeed){
      stopVideo()
      if(state.game==='charades')camera.off()
    }else shareVideo()
  }
  $('listen').onclick=async()=>{
    await connection?.startAudio()
    const results=await Promise.allSettled([...tiles.values()].filter(t=>t.sound).map(t=>t.audio.play()))
    $('listen').hidden=results.every(r=>r.status==='fulfilled')
  }

  function silence(){
    scope++
    link=null
    admitted.clear()
    if(connected)connection.localParticipant.setTrackSubscriptionPermissions(false,[])
    allowed=''
    stopMic()
    stopVideo()
    clearTiles()
    remote.clear()
  }
  function close(){
    session++
    silence()
    state=null
    const old=connection
    connection=null
    ready=null
    connected=false
    roster=''
    controls()
    old?.disconnect().catch(()=>{})
  }
  async function connect(current,conn){
    try{
      const grant=await call('media')
      if(current!==session)return
      if(!grant.url)throw Error('Unavailable')
      const changed=()=>{if(current===session)refresh()}
      for(const event of [RoomEvent.ParticipantConnected,RoomEvent.ParticipantDisconnected,
        RoomEvent.TrackSubscribed,RoomEvent.TrackUnsubscribed,RoomEvent.TrackPublished,
        RoomEvent.TrackUnpublished,RoomEvent.TrackMuted,RoomEvent.TrackUnmuted])conn.on(event,changed)
      conn.on(RoomEvent.Reconnected,()=>{allowed='';changed()})
      conn.on(RoomEvent.Disconnected,()=>{
        if(current!==session)return
        connected=false
        silence()
        $('liveState').textContent='Media disconnected'
        notice('Media disconnected. Rejoin the room to reconnect.')
      })
      conn.localParticipant.setTrackSubscriptionPermissions(false,[])
      await conn.connect(grant.url,grant.token,{autoSubscribe:false})
      if(current!==session){await conn.disconnect();return}
      connected=true
      controls()
      refresh()
    }catch{
      if(current===session){
        $('liveState').textContent='Media offline'
        notice('Room media is offline. You can still use the game controls.')
      }
    }
  }
  function update(next){
    const changed=state?.epoch!==next.epoch
    if(changed)silence()
    state=next
    if(!state.mediaEnabled){controls();return}
    if(!connection){
      connection=new Room({adaptiveStream:false,dynacast:false,disconnectOnPageLeave:true})
      ready=connect(++session,connection)
    }
    const key=JSON.stringify(state.players)
    if(roster!==key||changed){
      roster=key
      controls()
      refresh()
      render()
    }
    if(changed&&state.game==='charades'&&$('carry').checked){
      const turn=scope
      ready.then(()=>{if(turn===scope&&$('carry').checked)shareVideo()})
    }
  }
  // A native game's admission check determines the audience. Only IDs
  // confirmed by both the original roster and the portal can subscribe.
  function relay(){
    if(!state?.mediaEnabled)return null
    const turn=scope
    let listener
    const bridge={
      me:state.me,
      allow(ids){if(turn===scope){admitted=new Set(ids);refresh()}},
      watch(fn){listener=fn;return ()=>{
        if(turn!==scope||listener!==fn)return
        listener=null;bridge.allow([]);bridge.video(null)
      }},
      refresh(){listener?.()},
      receive(id){if(turn===scope)return remote.get(id)?.video},
      video(track){if(turn===scope)setTrack('video',track)}
    }
    link=bridge
    return bridge
  }
  window.addEventListener('pagehide',close)
  return {update,close,relay,silence}
}
