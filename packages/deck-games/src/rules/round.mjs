// Only the host advances a round. Taps last one tick even on a slow connection.
export const hz=20
export const clamp=n=>Math.max(0,Math.min(1,n))
export function random(seed){
 let x=seed>>>0
 return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}
}
export function controls(input,count){
 const {x,y,action,down,tap}=input||{}
 return {x:Number.isFinite(x)?clamp(x):.5,y:Number.isFinite(y)?clamp(y):.5,
   action:Number.isInteger(action)&&action>=0&&action<count?action:-1,
   down:down===true,tap:tap===true}
}
const quantize=n=>Math.round(n*10000)/10000
export function round(game,ids,seed,bots=game.bots??1,roundId=crypto.getRandomValues(new Uint32Array(1))[0]){
 const seats=ids.length===1?ids.concat(Array.from({length:bots},(_,i)=>'bot'+i)):ids
 const players=seats.map((id,i)=>({id,bot:!ids.includes(id),...controls({x:(i+.5)/seats.length,y:.5},0)}))
 const env={players,t:0,dt:1/hz,me:0,width:1000,height:625,seed,rand:random(seed)}
 const state=game.init(env)
 let tick=0
 function input(id,raw){
   const p=players.find(p=>p.id===id&&!p.bot)
   if(!p)return
   const a=controls(raw,game.buttons.length)
   p.x=quantize(a.x);p.y=quantize(a.y);p.down=a.down
   if(a.tap)p.tap=true
   if(a.action>=0)p.action=a.action
 }
 function step(){
   if(tick>=game.duration*hz)return
   env.t=++tick/hz
   for(const [i,p] of players.entries())if(p.bot){
     const next=game.bot?.(state,env,i)??{x:.5+.35*Math.cos(env.t+i),y:.5+.35*Math.sin(env.t+i),
       tap:tick%31===1,down:tick%31<8,action:tick%31===1?0:-1}
     Object.assign(p,controls(next,game.buttons.length))
   }
   game.step(state,env)
   for(const p of players){p.tap=false;p.action=-1}
 }
 function frame(id,phase){
   const seat=players.findIndex(p=>p.id===id)
   const publicState=game.view?game.view(state,env,seat):state
   // Games with hidden decisions never send a partner's input events.
   const visible=game.view?players.map(({id,bot})=>({id,bot})):players
   return {phase,seed:roundId,tick,players:visible,state:publicState}
 }
 return {step,frame,input,env,state,get done(){return tick>=game.duration*hz}}
}
