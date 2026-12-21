import {Room} from '../../sherlock-hums/lab/room.js?v=5'
import {CameraMasks} from '../../sherlock-hums/lab/camera-masks.js'
import {round,hz,clamp,controls} from './round.mjs'

const $=id=>document.getElementById(id)
const say=(id,txt)=>{if($(id).textContent!==txt)$(id).textContent=txt}
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on))
const board=$('board'),ctx=board.getContext('2d',{alpha:false})
let game
try{
 const collection=await import('./'+document.body.dataset.collection+'/index.mjs')
 game=collection.default.find(g=>g.id===document.body.dataset.game)
}catch(error){
 say('start','Failed to load')
 say('notice','Check your connection and reload the page.')
 throw error
}
const seats=new Map()
let room,session,frame,connected=false,opening=false,phase='ready',watch=false,me=0
let color=true,audio,sound=true,body=false,bots=game.bots??1,active=false
const notice=msg=>say('notice',msg||'')
const masks=new CameraMasks(()=>{$('crop').hidden=![...seats.values()].some(t=>t.canvas?.dataset.matte==='fallback')})
function member(id){
 if(seats.has(id))return seats.get(id)
 const box=document.createElement('figure'),video=document.createElement('video'),caption=document.createElement('figcaption')
 video.playsInline=video.autoplay=true
 video.muted=id===room.id
 box.classList.toggle('self',video.muted)
 box.append(video,caption)
 const item={box,video,caption}
 seats.set(id,item)
 return item
}
function stream(id,source){
 const tile=member(id)
 tile.video.srcObject=source
 if(source)tile.video.play().catch(()=>{if(!tile.video.muted&&tile.video.srcObject)$('listen').hidden=false})
 tile.canvas=masks.sync(tile.video)
 tile.video.after(tile.canvas)
}
function roster(ids){
 for(const [id,tile] of seats)if(!ids.includes(id)){
   masks.remove(tile.video);tile.video.srcObject=null;tile.box.remove();seats.delete(id)
 }
 for(const [i,id] of ids.entries()){
   const tile=member(id)
   tile.caption.textContent=(i+1)+(id===room.id?' You':'')
   $('crew').append(tile.box)
 }
 $('crew').dataset.count=ids.length
 say('room',ids.length===1?'Solo':ids.length+' / 8')
 if(room.host){
   if(phase==='ready')reset()
   else{
     for(const p of session.env.players)if(!ids.includes(p.id))p.bot=true
     publish()
   }
 }
}
function init(){
 connected=opening=false
 room=new Room({stream,roster,status:notice,admit:()=>confirm('Admit a player? They can hear active microphones and see camera cutouts.'),
   media({busy,cam,mic,error}){
     for(const [id,label,on] of [['cam','Camera',cam],['mic','Mic',mic]]){
       pressed($(id),on);$(id).disabled=busy;say(id,label+(on?' on':' off'))
     }
     if(!cam)setBody(false)
     $('body').hidden=!cam
     if(error)notice(error)
   },
   ready(code){
     connected=true;opening=false;notice('');say('copy',code+' · Copy link')
     updateRoom()
   },
   receive(type,data,id){
     if(room.host&&type==='action'&&phase==='playing'&&data?.seed===frame?.seed)session.input(id,data)
     if(!room.host&&type==='frame'&&id===room.ids[0]&&Array.isArray(data?.players)&&
       data.players.length>=2&&data.players.length<=8&&data.state&&Number.isSafeInteger(data.tick)&&
       ['ready','playing','finished'].includes(data.phase))display(data)
   },
   end(reason){
     masks.close();$('listen').hidden=true
     init();notice(reason)
   }
 },'deck-v1-'+game.id,{capacity:8})
 masks.install(room)
 phase='ready';roster(room.ids);updateRoom()
}
function updateRoom(){
 $('invite').hidden=$('join').hidden=connected||opening
 $('leave').hidden=!connected&&!opening
 $('copy').hidden=!connected
 $('start').hidden=!room.host||opening
 $('bots').hidden=room.ids.length>1||!room.host||opening||phase==='playing'
}
function openRoom(code){
 if(code)room.close('Joining…')
 opening=true
 room.open(code);updateRoom()
}
$('invite').onclick=()=>openRoom()
$('join').onclick=()=>$('door').showModal()
$('cancel').onclick=()=>$('door').close()
$('enter').onsubmit=e=>{
 e.preventDefault()
 $('door').close()
 openRoom($('code').value.toUpperCase())
}
$('copy').onclick=async()=>{
 const url=new URL(location.pathname,location.origin)
 url.searchParams.set('join',room.code)
 try{await navigator.clipboard.writeText(url.href);notice('Link copied.')}catch{notice('Room code '+room.code)}
}
$('leave').onclick=()=>room.close('Left the room. Devices off.')
$('cam').onclick=()=>room.mesh.toggleCam()
$('mic').onclick=()=>room.mesh.toggleMic()
$('color').onclick=()=>{
 color=!color
 document.body.classList.toggle('mono',!color)
 say('color',color?'Color':'B&W')
}
$('listen').onclick=()=>{
 $('listen').hidden=true
 for(const tile of seats.values())if(tile.video.srcObject)tile.video.play().catch(()=>$('listen').hidden=false)
}
function unlock(){
 if(document.body.dataset.collection==='signal'&&sound&&window.AudioContext){
   audio??=new AudioContext()
   if(audio.state==='suspended')audio.resume().catch(()=>{})
 }
}
$('tones').onclick=()=>{
 sound=!sound
 say('tones',sound?'Tones on':'Tones off')
 if(sound)unlock()
 else audio?.suspend()
}
function tone(hz,duration,type='sine',volume=.06){
 if(!audio||!sound||phase!=='playing'||audio.state!=='running')return
 const osc=audio.createOscillator(),env=audio.createGain(),t=audio.currentTime
 osc.frequency.value=hz;osc.type=type;osc.connect(env);env.connect(audio.destination)
 env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(Math.min(volume,.1),t+.012)
 env.gain.exponentialRampToValueAtTime(.0001,t+duration+.02)
 osc.start(t);osc.stop(t+duration+.03)
}
function video(i,x,y,w,h){
 const tile=seats.get(frame.players[i]?.id),src=tile?.canvas
 if(!src||src.hidden)return false
 const d=Math.min(w,h)
 ctx.save()
 ctx.translate(x+w/2,y+h/2)
 if(tile.video.muted)ctx.scale(-1,1)
 if(!color)ctx.filter='grayscale(1)'
 ctx.drawImage(src,-d/2,-d/2,d,d)
 ctx.restore()
 return true
}
let pointer=controls(),dirty=false
function send(){
 if(phase!=='playing'||watch){pointer=controls();dirty=false;return}
 if(room.host)session.input(room.id,pointer)
 else room.emit('action',{...pointer,seed:frame.seed})
 pointer.tap=false;pointer.action=-1;dirty=false
}
function point(e){
 const r=board.getBoundingClientRect()
 pointer.x=clamp((e.clientX-r.left)/r.width);pointer.y=clamp((e.clientY-r.top)/r.height)
 dirty=true
}
board.onpointerdown=e=>{
 if(!e.isPrimary||phase!=='playing'||watch)return
 board.setPointerCapture(e.pointerId)
 setBody(false);point(e);pointer.tap=pointer.down=true;send()
}
board.onpointermove=e=>{if(!body&&e.isPrimary)point(e)}
board.onpointerup=board.onpointercancel=board.onlostpointercapture=e=>{
 if(pointer.down&&e.isPrimary){pointer.down=false;send()}
}
window.addEventListener('blur',()=>{pointer.down=false;send()})
board.onkeydown=e=>{
 const k=e.key
 if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft',' ','Enter'].includes(k))return
 e.preventDefault();setBody(false)
 const d=e.shiftKey ? .01 : .05
 pointer.x=clamp(pointer.x+d*((k==='ArrowRight')-(k==='ArrowLeft')))
 pointer.y=clamp(pointer.y+d*((k==='ArrowDown')-(k==='ArrowUp')))
 if(k===' '||k==='Enter'){pointer.tap=!e.repeat;pointer.down=true}
 send()
}
board.onkeyup=e=>{if([' ','Enter'].includes(e.key)){pointer.down=false;send()}}
for(const [index,label] of game.buttons.entries()){
 const button=document.createElement('button')
 button.textContent=label
 button.onclick=()=>{pointer.action=index;send()}
 $('actions').append(button)
}
// Use the center of the silhouette. Events travel to the host as ordinary
// coordinates. A missing person pauses tracking and leaves pointer input usable.
const probe=document.createElement('canvas')
probe.width=probe.height=32
const reader=probe.getContext('2d',{willReadFrequently:true})
function setBody(on){
 body=on;pressed($('body'),body)
 say('body',body?'Body on':'Use body')
 $('bodyNote').hidden=!body
}
$('body').onclick=()=>setBody(!body)
function follow(){
 const src=seats.get(room.id)?.canvas
 if(src?.dataset.matte!=='active')return say('bodyNote','Step into view or use the pointer.')
 reader.clearRect(0,0,32,32);reader.drawImage(src,0,0,32,32)
 const pixels=reader.getImageData(0,0,32,32).data
 let n=0,x=0,y=0
 for(let i=0;i<1024;i++)if(pixels[i*4+3]>100){n++;x+=i%32;y+=i>>5}
 if(!n)return
 say('bodyNote','Lean to steer. Use the buttons to act. Tap the stage for pointer control.')
 pointer.x=clamp(.5+(15.5-x/n)/14);pointer.y=clamp(.5+(y/n-17)/12);dirty=true
}
function display(next){
 if(next.seed!==frame?.seed){pointer=controls();dirty=false}
 frame=next;phase=frame.phase
 for(const [id,{caption}] of seats){
   const i=frame.players.findIndex(p=>p.id===id)
   const tag=(i<0?'Guest':String(i+1))+(id===room.id?' You':'')
   if(caption.textContent!==tag)caption.textContent=tag
 }
 const seat=frame.players.findIndex(p=>p.id===room.id)
 me=Math.max(0,seat);watch=seat<0
 const playing=phase==='playing',over=phase==='finished'
 if(game.id==='blot-test')$('actions').hidden=next.players.length>2
 $('clock').hidden=$('bar').hidden=playing&&game.id==='dead-air'
 say('role',watch?'Spectator · waiting for next round':'Seat '+(me+1)+' / '+frame.players.length+(room.ids.length===1?' · Solo':''))
 say('start',over?'Play again':playing?'Restart':'Start')
 $('waiting').hidden=room.host||playing
 say('waiting',over?'Waiting for a new round':'Waiting for the host')
 $('bots').hidden=room.ids.length>1||!room.host||playing||opening
 for(const button of $('actions').children)button.disabled=!playing||watch
 if(game.id==='borrowed-eyes')$('actions').hidden=watch||frame.state.pilot===me
 $('progress').style.width=100*(1-frame.tick/(game.duration*hz))+'%'
 say('clock',over?'Time up':Math.ceil(game.duration-frame.tick/hz)+' s')
 active=true
}
function draw(){
 if(watch&&game.view){
   ctx.fillStyle=game.paper;ctx.fillRect(0,0,1000,625)
   ctx.fillStyle=game.ink;ctx.font='600 36px Deck';ctx.textAlign='center'
   ctx.fillText('Private round in progress',500,315)
   say('status','Joining next round')
   return
 }
 const env={players:frame.players,dt:1/hz,t:frame.tick/hz,width:1000,height:625,me,seed:frame.seed,video,tone}
 ctx.save();ctx.fillStyle=game.paper;ctx.fillRect(0,0,1000,625)
 ctx.beginPath()
 game.draw(ctx,frame.state,env)
 ctx.restore()
 say('status',watch?'Watch seat 1 · You join next round':game.status(frame.state,env))
}
function publish(){
 display(session.frame(room.id,phase))
 for(const id of room.ids.slice(1))room.emit('frame',session.frame(id,phase),id,phase!=='playing')
}
function reset(start=false){
 pointer=controls();dirty=false
 phase=start?'playing':'ready'
 session=round(game,room.ids,crypto.getRandomValues(new Uint32Array(1))[0],bots)
 publish()
}
$('bots').value=String(bots)
$('bots').onchange=()=>{bots=Number($('bots').value);reset()}
$('start').onclick=()=>{
 if(!room.host||opening)return
 if(phase==='playing'&&room.ids.length>1&&!confirm('Restart this round for everyone?'))return
 unlock();reset(true);board.focus({preventScroll:true})
}
init()
for(const id of ['start','cam','mic','invite','join','bots','color','tones'])$(id).disabled=false
const code=new URLSearchParams(location.search).get('join')
if(/^[A-Z]{3}$/.test(code||'')){
 $('code').value=code;$('door').showModal();history.replaceState(null,'',location.pathname)
}
const loop=setInterval(()=>{
 if(body)follow()
 if(dirty)send()
 if(room.host&&phase==='playing'){
   session.step()
   if(session.done)phase='finished'
   publish()
 }
 if(active||[...seats.values()].some(t=>t.canvas&&!t.canvas.hidden)){
   active=false;draw()
 }
},1000/hz)
if(document.body.dataset.collection==='signal'){
 document.addEventListener('pointerdown',unlock,{once:true})
 document.addEventListener('keydown',unlock,{once:true})
}else $('tones').hidden=true
window.addEventListener('pagehide',()=>{
 clearInterval(loop);room.close();masks.close();audio?.close()
})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
