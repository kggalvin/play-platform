import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const upstream = new URL('../vendor/gamebrain/', import.meta.url);
const output = new URL('../apps/browser-shell/public/green-screen/', import.meta.url);
await mkdir(output, { recursive: true });
for (const [from, to] of [
  ['playtest', 'playtest'], ['graphogram/cutout.js', 'graphogram/cutout.js'],
  ['graphogram/vision', 'graphogram/vision'], ['sherlock-hums/hand-vision', 'sherlock-hums/hand-vision'],
  ...['newsroom.png', 'shop.jpg', 'salon.jpg', 'heath.jpg', 'train.jpg'].map(name => [`sherlock-hums/${name}`, `sherlock-hums/${name}`]),
]) {
  await cp(new URL(from, upstream), new URL(to, output), { recursive: true });
}
let source = await readFile(new URL('playtest/green-screen.js', upstream), 'utf8');
function replace(find, replacement) {
  if (!source.includes(find)) throw new Error(`Green Screen adapter source changed: ${find.slice(0, 80)}`);
  source = source.replace(find, replacement);
}
replace("import {GreenRoom} from './green-room.js'\n", '');
replace("const $=id=>document.getElementById(id)", "export function mount(root, context, modules) {\nconst {Cutouts}=modules\nconst $=id=>root.querySelector('#'+id)");
replace('document.querySelectorAll', 'root.querySelectorAll');
source = source.replaceAll('document.querySelectorAll', 'root.querySelectorAll');
source = source.replaceAll('document.querySelector(', 'root.querySelector(').replaceAll('document.activeElement', 'root.activeElement');
replace('function act(type,data={}){\n  const action={type,...data}\n  if(room.host)apply(room.id,action)\n  else room.emit(\'action\',action)\n}', `function act(type,data={}){
  if(!active)return
  context.submitAction({actionId:crypto.randomUUID(),type,payload:data}).then(receipt=>{
    status(receipt.status==='rejected'?receipt.error?.message||'Action rejected':'')
  }).catch(error=>status(String(error)))
}`);
replace('  scene=cast(ids,scene)\n', '');
const start = source.indexOf('function start(){');
const end = source.indexOf("\nfor(const group of new Set(places.map", start);
if (start < 0 || end < 0) throw new Error('Missing original Green Screen startup boundary');
source = source.slice(0, start) + `
let active=false,closed=false,offSnapshot,offMedia
const cameras=new Map()
const cutouts=new Cutouts((id,phase)=>{
  const item=cameras.get(id)
  if(item)video(id,item.canvas,phase==='active'||phase==='fallback',phase)
})
room={id:context.participantId,ids:[],host:false,code:'',close(){},open(){},toggleCam(){},toggleMic(){}}
scene=cast([])
function syncMedia(){
  if(closed||!active)return
  const tracks=(context.media?.tracks()||[]).filter(item=>item.track.kind==='video'&&room.ids.includes(item.participantId))
  for(const [id,item] of cameras){
    if(!tracks.some(track=>track.participantId===id&&track.track===item.track)){
      cutouts.remove(id);item.video.pause();item.video.srcObject=null;cameras.delete(id)
      const actor=actors.get(id);if(actor){actor.active=false;actor.fit?.update([],false)}
    }
  }
  for(const item of tracks){
    if(cameras.has(item.participantId))continue
    const preview=document.createElement('video');preview.muted=preview.playsInline=true
    preview.srcObject=new MediaStream([item.track])
    const canvas=document.createElement('canvas')
    cameras.set(item.participantId,{track:item.track,video:preview,canvas})
    cutouts.bind(item.participantId,preview,canvas)
    preview.play().catch(()=>status('Tap the stage to resume video.'))
  }
  media.cam=tracks.some(item=>item.local)
  render()
}
function receive(snapshot){
  if(closed||snapshot.gameInstanceId!==context.gameInstanceId||!snapshot.state?.people)return
  scene=snapshot.state;room.ids=scene.people.map(person=>person.id)
  root.host.dataset.revision=String(snapshot.revision)
  roster(room.ids);syncMedia()
  const seated=!!me()
  $('platform-seat').hidden=seated||context.role==='observer'
  $('platform-leave').hidden=!seated
  for(const control of root.querySelectorAll('#tools input,.arrange button:not(#platform-seat),#rack button,#clear'))control.disabled=!seated
}
` + source.slice(end);
const tail = source.indexOf('\nstart()\nrack()');
if (tail < 0) throw new Error('Missing original Green Screen lifecycle boundary');
source = source.slice(0, tail) + `
const join=document.createElement('button');join.id='platform-seat';join.className='acid';join.textContent='Join stage';join.onclick=()=>act('ready')
const leave=document.createElement('button');leave.id='platform-leave';leave.textContent='Leave stage';leave.hidden=true;leave.onclick=()=>act('leave')
root.querySelector('.arrange').prepend(join,leave)
for(const id of ['enable','cam','mic'])$(id).removeAttribute('class')
for(const id of ['enable','cam','mic','joinBox'])$(id).hidden=true
root.querySelector('header nav').hidden=true
root.querySelector('header>a').hidden=true
$('help').textContent=''
rack()
offSnapshot=context.onSnapshot(receive)
offMedia=context.media?.onChange(syncMedia)
context.getSnapshot().then(receive)
return {
  start(){active=true;syncMedia()},
  pause(){active=false;for(const [id,item] of cameras){cutouts.remove(id);item.video.pause();item.video.srcObject=null}cameras.clear()},
  resume(){active=true;syncMedia()},
  dispose(){
    if(closed)return
    closed=true;active=false;offSnapshot?.();offMedia?.();cutouts.close()
    for(const item of cameras.values()){item.video.pause();item.video.srcObject=null}
    cameras.clear();for(const id of actors.keys())remove(id)
  }
}
}
`;
replace("  $('enable').hidden=!!media.cam", "  $('enable').hidden=true");
replace("  $('help').textContent=mine?.mask==='fallback'?'Fixed crop. Some of your background may show.':\n    !media.cam?'Your background is cut out on this device. Some of it may show.':\n    mine?.active?'Drag yourself on the set. Tap an accessory again to take it off.':'Cutting out your background…'", "  $('help').textContent=mine?.mask==='fallback'?'Fixed crop':''");
await writeFile(new URL('playtest/platform-green.js', output), source);
console.log('Prepared original Green Screen studio UI, models and sets with platform adapter.');