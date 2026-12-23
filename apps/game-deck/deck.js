import {studio} from './studio.js'
import {friendPanel,icon} from './friend.js'
import {launch} from './launch.js'
import {mediaRoom} from './media.js'
import {mountCharades} from './charades.js'

const $=id=>document.getElementById(id)
const games={
  graphogram:['Graphogram','graphogram/games/graph.svg'],
  'sherlock-hmmms':['Sherlock Hmmms','graphogram/games/hmm.svg'],
  'sticky-fingers':['Sticky Fingers','sherlock-hums/strings.svg'],
  charades:['Charades','playtest/charades.svg']
}
const sessionKey='game-deck.session'
const invited=new URL(location.href).searchParams.get('room')?.toUpperCase()
let room,token='',hosting=false,cycle=0,cleanup,pollTimer,noticeTimer,changing=false
let events
const isHost=()=>room && room.host===room.me
const member=id=>room.players.find(p=>p.id===id)?.name
const inGame=()=>!!room && room.game!=='lobby'

function notice(text){
  clearTimeout(noticeTimer)
  $('flash').textContent=text
  $('flash').hidden=false
  noticeTimer=setTimeout(()=>$('flash').hidden=true,3800)
}
const camera=studio(notice)
const media=mediaRoom({call,camera,notice})
let scene
const friend=friendPanel($('friend'),{onChange:dirty})
function dirty(){ $('save').disabled=false }
$('screenName').oninput=dirty
$('save').onclick=async()=>{
  const before=token
  $('save').disabled=true
  try{
    const data=await call('profile',{name:$('screenName').value.trim(),friend:friend.get()})
    if(token!==before||inGame())return
    update(data)
    $('screenName').value=member(room.me)
    notice('Profile saved')
  }catch(e){$('save').disabled=false;notice(e.message)}
}
window.addEventListener('pagehide',()=>friend.close())
async function call(op,body={}){
  const headers={'Content-Type':'application/json'}
  if(token)headers.Authorization='Bearer '+token
  const res=await fetch('/deck/'+op,{method:'POST',headers,body:JSON.stringify(body),
    signal:AbortSignal.timeout(6500),credentials:'omit',redirect:'error'})
  const data=await res.json()
  if(!res.ok)throw Object.assign(Error(data.error||'Room unavailable.'),{status:res.status})
  return data
}
function setMode(create){
  hosting=create
  $('room').disabled=$('codeLine').hidden=create
  $('heading').textContent=create?'Host a room':'Join a room'
  $('go').textContent=create?'Create room':'Join room'
  $('mode').textContent=create?'Join with a code':'Host a room'
}
$('mode').onclick=()=>{setMode(!hosting);$(hosting?'name':'room').focus()}
$('room').oninput=()=>{$('room').value=$('room').value.toUpperCase().replace(/[^A-Z]/g,'')}
$('entry').onsubmit=async event=>{
  event.preventDefault()
  if($('go').disabled)return
  $('go').disabled=$('mode').disabled=true
  try{
    const name=$('name').value.trim()
    const data=await call(hosting?'create':'join',{name,code:$('room').value.toUpperCase()})
    token=data.token
    try{sessionStorage.setItem(sessionKey,JSON.stringify({token,code:data.code}))}catch{}
    update(data)
    watch()
  }catch(e){notice(e.message)}
  finally{$('go').disabled=$('mode').disabled=false}
}

function reset(){
  clearTimeout(pollTimer)
  events?.close()
  events=null
  token=''
  try{sessionStorage.removeItem(sessionKey)}catch{}
  stop()
  media.close()
  camera.reset()
  friend.close()
  friend.set(null)
  room=null
  document.querySelectorAll('dialog[open]').forEach(d=>d.close())
  document.body.className=''
  $('tools').hidden=$('invite').hidden=$('lobby').hidden=$('stage').hidden=true
  $('home').hidden=false
  $('room').value=''
  document.title='Game Deck'
  history.replaceState(null,'','/')
  setMode(false)
}
async function copy(){
  const invite=new URL('/',location.origin)
  invite.searchParams.set('room',room.code)
  try{
    await navigator.clipboard.writeText(invite.href)
    notice('Local invite copied · '+room.code)
  }catch{notice('Room code · '+room.code)}
}
$('copy').onclick=$('invite').onclick=copy
$('leave').onclick=()=>{
  $('exitTitle').textContent=isHost()?'End this room?':'Leave this room?'
  $('exitNote').textContent=isHost()?'The game will close for everyone.':'You can join again with the same room code.'
  $('confirm').textContent=isHost()?'End room':'Leave'
  $('exit').showModal()
}
$('stay').onclick=()=>$('exit').close()
$('confirm').onclick=()=>{
  const leaving=call('leave')
  reset()
  leaving.catch(e=>{
    if(!token&&e.status!==401)notice('You’ve left. The server couldn’t confirm the room update.')
  })
}
$('choose').onclick=()=>$('picker').showModal()
$('close').onclick=()=>$('picker').close()

function gameButton(id,picker=false){
  const button=document.createElement('button')
  button.dataset.game=id
  if(id==='lobby')button.textContent='Back to room'
  else{
    const [label,icon]=games[id]
    const img=new Image()
    img.src='/original/'+icon
    img.alt=''
    const text=document.createElement('strong')
    text.textContent=label
    button.append(img,text)
  }
  button.onclick=()=>{
    if(picker)$('picker').close()
    change(id)
  }
  return button
}
async function change(game){
  if(!isHost()||changing)return
  changing=true
  const before=token
  try{
    const data=await call('switch',{game,epoch:room.epoch})
    if(token===before)update(data)
  }catch(e){notice(e.message)}
  finally{changing=false}
}

function stop(){
  cycle++
  if(scene){
    const video=$('roomMedia')
    scene.destroy()
    scene=null
    $('conversation').append(video)
    $('charades').hidden=true
  }
  camera.detach()
  cleanup?.()
  cleanup=null
  $('stage').querySelector('iframe')?.remove()
}
function start(){
  stop()
  if(!inGame())return
  const {game,epoch,gameCode}=room
  const host=isHost(),label=games[game][0],run=cycle
  if(game==='charades'){
    $('loading').hidden=true
    $('charades').hidden=false
    scene=mountCharades({
      element:$('charades'),video:$('roomMedia'),
      async submit(type,payload){
        const result=await call('action',{epoch,actionId:crypto.randomUUID(),type,payload})
        if(cycle===run)update(result)
      }
    })
    return
  }
  $('loading').hidden=false
  $('retry').hidden=true
  $('retry').textContent='Try again'
  $('progress').textContent='Opening '+label+'…'
  $('reason').textContent=''
  if(!host&&!gameCode){
    $('reason').textContent='Waiting for '+member(room.host)+' to open the game.'
    return
  }
  const frame=document.createElement('iframe')
  frame.title=label
  frame.allow='camera; microphone; autoplay; fullscreen'
  // The iframe uses the same trusted, tracked Game Brain assets as the portal.
  $('stage').append(frame)
  function failed(message){
    if(cycle!==run)return
    camera.off()
    stop()
    $('loading').hidden=false
    $('progress').textContent=label
    $('reason').textContent=message||'The game did not open.'
    $('retry').hidden=false
  }
  const guard=setTimeout(()=>failed('Connection timed out. Try joining again.'),45000)
  const release=launch(frame,{
    game,host,name:member(room.me),gameCode,onInvite:copy,relay:media.relay(),
    onEntered(){
      if(cycle!==run)return
      clearTimeout(guard)
      $('loading').hidden=true
      camera.attach(frame,game)
    },
    onExit(){
      if(cycle!==run)return
      if(host)change('lobby')
      else {
        failed('You’re still in the room. You’ll follow the host to the next game.')
        $('retry').textContent='Rejoin game'
      }
    },
    onError:failed,
    async onClosed(message){
      // A host switch can close native peers before the guest's next poll.
      // Release the old game's video immediately and check the room once.
      if(cycle!==run)return
      camera.detach()
      try{
        const state=await call('state')
        if(cycle!==run)return
        if(state.epoch>epoch)return update(state)
      }catch{ /* Fail closed when the room is unavailable. */ }
      if(cycle===run)failed(message||'The game closed. You’re still in the room.')
    },
    async onReady(code){
      if(!host||cycle!==run)return
      try{
        const state=await call('ready',{epoch,gameCode:code})
        if(cycle===run)update(state)
      }catch(e){failed(e.message)}
    }
  })
  cleanup=()=>{clearTimeout(guard);release?.()}
}
$('retry').onclick=()=>isHost()?change(room.game):start()

function update(next){
  if(room && (next.epoch<room.epoch||
    next.epoch===room.epoch && next.revision<room.revision||
    next.epoch===room.epoch && room.gameCode&&!next.gameCode))return
  const previous=room
  room=next
  const switched=room.epoch!==previous?.epoch
  const game=inGame()
  media.update(next)
  if(switched){
    $('picker').close()
    document.body.className=game?'signed playing':'signed'
    $('home').hidden=true
    $('invite').hidden=$('tools').hidden=false
    $('lobby').hidden=game
    $('stage').hidden=!game
    $('choose').hidden=!isHost()||!game
    $('leave').textContent=isHost()?'End room':'Leave room'
    $('code').textContent=room.code
    document.title=(game?games[room.game][0]+' · ':'')+'Game Deck · '+room.code
    history.replaceState(null,'','/?room='+room.code)
    if(previous)camera.onSwitch()
    if(game){
      friend.close()
      const other=Object.keys(games).filter(id=>id!==room.game)
      $('options').replaceChildren(...[...other,'lobby'].map(id=>gameButton(id,true)))
    }else{
      const mine=room.players.find(p=>p.id===room.me)
      $('screenName').value=mine.name
      friend.set(mine.friend)
      $('save').disabled=true
      $('lobbyTitle').textContent=isHost()?'Pick a game':'You’re in'
      $('note').textContent=isHost()?'Join from another browser on this computer. Everyone moves with you.':
        member(room.host)+' will choose the game. Keep this tab open.'
      $('games').replaceChildren(...Object.keys(games).map(id=>{
        const button=gameButton(id)
        button.disabled=!isHost()
        return button
      }))
    }
  }
  if(switched||JSON.stringify(previous?.players)!==JSON.stringify(room.players)){
    $('count').textContent=room.players.length+' / 8'
    $('players').replaceChildren(...room.players.map(p=>{
      const li=document.createElement('li')
      const badge=document.createElement('small')
      badge.textContent=[p.id===room.me?'You':'',p.id===room.host?'Host':''].filter(Boolean).join(' · ')
      const identity=document.createElement('div')
      identity.textContent=p.name
      if(p.friend){
        const companion=document.createElement('small')
        companion.className='companion'
        companion.append(icon(p.friend.icon),p.friend.name+' · AI')
        identity.append(companion)
      }
      li.append(identity,badge)
      return li
    }))
  }
  if(switched||(!isHost()&&!previous?.gameCode&&room.gameCode))start()
  scene?.update(next)
}

function watch(){
  const before=token
  const url=new URL('/deck/events',location.href)
  url.protocol=location.protocol==='https:'?'wss:':'ws:'
  const socket=events=new WebSocket(url)
  socket.onopen=()=>{if(token===before)socket.send(before)}
  socket.onmessage=()=>{if(events===socket)checkRoom(0)}
  socket.onclose=e=>{
    if(events!==socket||token!==before)return
    events=null
    if(e.code===4001){reset();notice('Room closed.');return}
    checkRoom(0)
  }
  checkRoom(850)
}

function checkRoom(delay){
  clearTimeout(pollTimer)
  const before=token
  pollTimer=setTimeout(async()=>{
    try{
      const data=await call('state')
      if(token===before)update(data)
    }catch(e){
      if(token!==before)return
      if(e.status===401){reset();notice(e.message);return}
      notice('Reconnecting to the room…')
    }
    if(token===before)checkRoom(events?.readyState===WebSocket.OPEN?2500:850)
  },delay)
}

async function boot(){
  if(/^[A-Z]{4}$/.test(invited))$('room').value=invited
  let saved
  try{saved=JSON.parse(sessionStorage.getItem(sessionKey))}catch{}
  if(!saved?.token||saved.code!==invited)return
  token=saved.token
  $('go').disabled=$('mode').disabled=true
  try{
    let data=await call('state')
    // The host browser owned the old peer. A reload needs a fresh launch,
    // even if the same title was playing, so guests cannot reach a stale room.
    if(data.me===data.host&&!['lobby','charades'].includes(data.game)){
      data=await call('switch',{epoch:data.epoch,game:data.game})
    }
    update(data)
    watch()
  }catch(e){reset();notice(e.message)}
  finally{$('go').disabled=$('mode').disabled=false}
}
boot()
