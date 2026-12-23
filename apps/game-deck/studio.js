import {captureInput, inputError} from '/source/inputs.js'
import {photoWigs, photoPieces} from '/original/playtest/green-wear-photos.js'

const $ = id => document.getElementById(id)
const costumes = [...photoWigs, ...photoPieces]
const sizes = {regency: .46, court: .48, filigree: .52, plume: .3, lorgnon: .32,
  scarlet: .55, ochre: .56, garnet: .14}
const levels = {brow: .23, eyes: .44, neck: .98, lapel: .83}

// Reuse Green Screen's photographic cutouts. The coordinates here belong
// to the picture. Unlike Green Screen this does not run a face tracker.
function cutout(item) {
  const canvas = document.createElement('canvas')
  const [x,y,w,h] = item.photo.crop.split(' ').map(Number)
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d'), image = new Image()
  image.onload = () => {
    ctx.translate(-x, -y)
    const drawHalf=()=>{
      ctx.save()
      ctx.clip(new Path2D(item.photo.edge))
      ctx.drawImage(image, 0, 0)
      ctx.restore()
    }
    drawHalf()
    if (item.photo.mirror) {
      ctx.translate(2*item.photo.mirror, 0)
      ctx.scale(-1, 1)
      drawHalf()
    }
  }
  image.src = item.src
  return canvas
}

export function studio(notice) {
  const video=$('feed'), canvas=$('mirror'), g=canvas.getContext('2d')
  const width=canvas.width, height=canvas.height
  const looks = new Map(), selected = new Map()
  let raw=null, output=null, drawing, generation=0, lease=null
  let target=null, drag=null, last=0

  function select(item) {
    target=item
    $('propSize').disabled=!item
    $('clearProps').disabled=!selected.size
    if(item) $('propSize').value=item.size*100
    for(const button of $('props').children) {
      button.setAttribute('aria-pressed',String(selected.has(button.dataset.id)))
    }
  }
  for(const piece of costumes) {
    const img = cutout(piece)
    looks.set(piece.id,img)
    const button=document.createElement('button')
    button.type='button'
    button.dataset.id=piece.id
    button.setAttribute('aria-label',piece.label)
    button.title=piece.label
    button.append(img)
    button.onclick=()=>{
      if (selected.delete(piece.id)) select([...selected.values()].at(-1))
      else {
        const item={id:piece.id,x:piece.anchor==='lapel'?.36:.5,
          y:levels[piece.anchor]??.23,size:sizes[piece.id]??.38}
        selected.set(piece.id,item)
        select(item)
      }
    }
    $('props').append(button)
  }
  $('propSize').oninput=()=>{if(target)target.size=$('propSize').valueAsNumber/100}
  $('clearProps').onclick=()=>{selected.clear();select(null)}
  select(null)

  const dimensions=item=>{
    const img=looks.get(item.id)
    const w=item.size*width,h=w*img.height/img.width
    return {img,w,h,x:item.x*width-w/2,y:item.y*height-h/2}
  }
  const point=e=>{
    const rect=canvas.getBoundingClientRect()
    return {x:1-(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height}
  }
  canvas.onpointerdown=e=>{
    const p=point(e)
    const item=[...selected.values()].reverse().find(piece=>{
      const {x,y,w,h}=dimensions(piece)
      return p.x*width>=x && p.x*width<=x+w && p.y*height>=y && p.y*height<=y+h
    })
    if (!item) return
    drag={id:e.pointerId,x:p.x-item.x,y:p.y-item.y}
    select(item)
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(!target||drag?.id!==e.pointerId)return
    const p=point(e)
    target.x=Math.max(0, Math.min(1, p.x-drag.x))
    target.y=Math.max(0, Math.min(1, p.y-drag.y))
  }
  canvas.onlostpointercapture=()=>{drag=null}
  function draw(time){
    drawing=requestAnimationFrame(draw)
    if(!video.videoWidth||time-last<45)return
    last=time
    const k=Math.max(width/video.videoWidth,height/video.videoHeight)
    const w=video.videoWidth*k,h=video.videoHeight*k
    g.filter=$('tint').value
    g.drawImage(video,(width-w)/2,(height-h)/2,w,h)
    g.filter='none'
    for(const item of selected.values()){
      const {img,x,y,w,h}=dimensions(item)
      g.drawImage(img,x,y,w,h)
    }
  }
  function controls(){
    $('preview').disabled=false
    $('preview').textContent=raw?'Turn camera off':'Preview camera'
    $('mirror').hidden=!raw
    $('emptyPhoto').hidden=!!raw
    $('carry').disabled=!raw
    $('studioOptions').hidden=!raw
    $('stopVideo').hidden=!raw
    $('privacy').textContent=!raw?'Your camera is off.':$('studio').dataset.sharing==='yes'?
      'Your cutout is visible to the room. A fallback crop can show some background.':$('carry').checked?
      'Private here. Everyone in each game will see you.':'Private preview. Stops when a game opens.'
  }
  function detach(){
    const previous=lease
    lease=null
    previous?.close()
  }
  function off(){
    generation++
    const button=lease?.button
    if(button?.getAttribute('aria-pressed')==='true'&&!button.disabled)button.click()
    detach()
    cancelAnimationFrame(drawing)
    for(const stream of [output,raw])stream?.getTracks().forEach(t=>t.stop())
    output=raw=null
    video.srcObject=null
    g.clearRect(0,0,width,height)
    $('carry').checked=false
    $('studio').dispatchEvent(new Event('cameraoff'))
    controls()
  }

  function borrow(){
    if(!raw||!canvas.captureStream)throw Error('Camera preview unavailable.')
    output??=canvas.captureStream(20)
    return output.getVideoTracks()[0].clone()
  }
  async function preview(){
    if(raw)return off()
    const turn=++generation
    $('preview').disabled=true
    try{
      const stream=await captureInput('video',{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:20}})
      if(turn!==generation){stream.getTracks().forEach(t=>t.stop());return}
      raw=stream
      stream.getVideoTracks()[0].addEventListener('ended',off,{once:true})
      video.srcObject=stream
      await video.play()
      if(turn!==generation)return
      draw(performance.now())
      controls()
    }catch(error){
      if(turn!==generation)return
      off()
      notice(inputError('Camera',error))
    }
  }

  function attach(frame,game){
    if(!raw || !$('carry').checked)return
    const client=frame.contentWindow
    const button=frame.contentDocument.getElementById(game==='sticky-fingers'?'camera':'cam')
    if(!button||!canvas.captureStream){
      off()
      notice('Camera carry-over unavailable. Use the game’s camera control.')
      return
    }
    const session=lease={button,close}
    const tracks=new Set()
    let requested=false,live=false
    const watch=new MutationObserver(check)
    watch.observe(button,{attributes:true,attributeFilter:['disabled','aria-pressed']})
    client.deckVideo=()=>{
      if(lease!==session||!raw||!$('carry').checked)throw new DOMException('No active preview','AbortError')
      const track=borrow()
      tracks.add(track)
      return new client.MediaStream([track])
    }
    function close(){
      clearTimeout(timer)
      watch.disconnect()
      if(frame.contentWindow===client)delete client.deckVideo
      for(const track of tracks)track.stop()
    }
    function check(){
      if(lease!==session||button.disabled)return
      if(button.getAttribute('aria-pressed')==='true'){
        live=true
        clearTimeout(timer)
      }else if(live){
        // Turning the camera off inside a game cancels future sharing too.
        off()
      }else if(!requested){
        requested=true
        button.click()
      }
    }
    const timer=setTimeout(()=>{
      if(lease!==session)return
      off()
      notice('Camera could not start in this game. Try its camera control.')
    },14000)
    check()
  }
  $('carry').onchange=controls
  $('preview').onclick=preview
  $('stopVideo').onclick=off
  window.addEventListener('pagehide',off)
  controls()
  return {
    off,attach,detach,borrow,
    async ensure(){ if(!raw)await preview(); return !!raw },
    sharing(visible){$('studio').dataset.sharing=visible?'yes':'no'; controls()},
    onSwitch(){if(!$('carry').checked)off()},
    reset(){off();$('clearProps').click();$('tint').selectedIndex=0}
  }
}
