// The host owns this state. Only view() results may cross a data channel.
const names=['Voss','Silva','Bell','Nox','Sloan','Mora','Ives','Cass']
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0]/2**32
const pick=(list,rng)=>list[Math.floor(rng()*list.length)]
const mafia=p=>p.role==='Mafia'
const side=p=>mafia(p)?'Mafia':'Town'
const alive=g=>g.people.filter(p=>p.alive)
const human=g=>alive(g).filter(p=>p.id)
const active=(g,id)=>g.people.find(p=>p.id&&p.id===id)
const log=(g,text)=>g.log.push(text)
const split=(list,rng)=>{
  const rest=[...list],result=[]
  while(rest.length)result.push(...rest.splice(Math.floor(rng()*rest.length),1))
  return result
}

export function deal(ids,seats,rng=random){
  if(!Array.isArray(ids)||!ids.length||ids.length>5||new Set(ids).size!==ids.length||
     !Number.isInteger(seats)||seats<5||seats>8)throw Error('Invalid table')
  const roles=['Mafia','Doctor','Detective']
  if(seats>=7)roles.push('Mafia')
  while(roles.length<seats)roles.push('Town')
  const aliases=split(names,rng)
  const people=split(roles,rng).map((role,i)=>({
    id:ids[i]??null,i,role,name:aliases[i],alive:true,notes:[],checks:[],protected:null
  }))
  const g={people,day:1,phase:'night',turn:1,game:crypto.randomUUID(),log:[],seen:[],votes:[],winner:null}
  reset(g,'night')
  return g
}

function reset(g,phase){
  g.phase=phase
  g.turn++
  g.discussion=[]
  g.accusations=[]
  g.choices=new Map()
  g.chatCount=new Map()
  // Solo is untimed. If only bots remain, let spectators watch short rounds.
  g.deadline=phase==='end'?0:!human(g).length?Date.now()+3500:
    g.people.filter(p=>p.id).length===1?0:Date.now()+(phase==='discuss'?90000:40000)
}

function targets(g,p){
  if(!p?.alive||g.winner)return []
  return alive(g).filter(t=>{
    if(g.phase!=='night')return t.i!==p.i
    if(mafia(p))return !mafia(t)
    if(p.role==='Doctor')return t.i!==p.protected
    if(p.role==='Detective')return t.i!==p.i
    return false
  }).map(t=>t.i)
}

export function view(g,id){
  const p=active(g,id)
  if(!p)return null
  const chosen=g.choices.has(p.i)
  return {
    game:g.game,phase:g.phase,turn:g.turn,day:g.day,winner:g.winner,deadline:g.deadline,
    me:p.i,role:p.role,notes:p.notes.slice(),log:g.log.slice(),seen:g.seen.slice(),
    discussion:g.discussion.slice(),canChat:(g.chatCount.get(p.i)||0)<6,
    accused:g.accusations.find(a=>a.from===p.i)?.to??null,
    choices:chosen?[]:targets(g,p),chosen,
    people:g.people.map(t=>({
      id:t.id,name:t.name,alive:t.alive,
      role:g.winner||t===p||mafia(p)&&mafia(t)?t.role:!t.alive?side(t):null
    }))
  }
}

// Bots reason from the witness list, their own checks, public accusations and
// yesterday's ballot. A conspirator can lie but cannot see the detective.
function suspect(g,p,rng){
  const choices=targets(g,p).filter(i=>!mafia(p)||!mafia(g.people[i]))
  const score=i=>{
    const cleared=p.checks.find(c=>c.i===i)
    if(cleared)return cleared.mafia?100:-10
    const pressure=g.accusations.filter(a=>a.to===i).length
    const betrayed=g.votes.some(v=>v.from===i&&!g.people[v.to].alive&&!mafia(g.people[v.to]))
    return (g.seen.includes(i)?1:0)+(betrayed?0.7:0)+pressure*.65+rng()*2
  }
  return choices.map(i=>({i,s:score(i)})).sort((a,b)=>b.s-a.s)[0]?.i
}

function accuse(g,p,i){
  g.accusations.push({from:p.i,to:i})
  g.discussion.push('Accusation · '+p.name+' → '+g.people[i].name)
}

function chat(g,p,body){
  const count=g.chatCount.get(p.i)||0
  if(typeof body!=='string'||body.length>160||count>=6)return false
  const text=body.replace(/[\p{Cc}\p{Cf}]/gu,' ').trim()
  if(!text)return false
  g.chatCount.set(p.i,count+1)
  g.discussion.push(p.name+' — '+text)
  return true
}

export function act(g,id,m,rng=random){
  const p=active(g,id)
  if(!p?.alive||g.winner||m?.game!==g.game||m.turn!==g.turn)return false
  if(g.phase==='discuss'){
    if(m.type==='chat')return chat(g,p,m.text)
    if(m.type==='accuse'&&!g.choices.has(p.i)&&!g.accusations.some(a=>a.from===p.i)&&targets(g,p).includes(m.target)){
      accuse(g,p,m.target)
      return true
    }
  }
  if(g.choices.has(p.i)||m.type!=='choose')return false
  if(g.phase==='discuss'||g.phase==='night'&&p.role==='Town'){
    if(m.target!==null)return false
  }else if(!targets(g,p).includes(m.target))return false
  g.choices.set(p.i,m.target)
  if(human(g).every(q=>g.choices.has(q.i)))advance(g,rng)
  return true
}

function standby(g,p,rng){
  if(g.phase==='vote')return suspect(g,p,rng)
  if(g.phase!=='night'||p.role==='Town')return null
  const list=targets(g,p)
  if(p.role==='Detective'){
    const fresh=list.filter(i=>!p.checks.some(c=>c.i===i))
    return pick(fresh.length?fresh:list,rng)
  }
  if(mafia(p)){
    // Give the lone human at least one debate before a scripted night hit.
    const bots=list.filter(i=>!g.people[i].id)
    if(g.day===1&&human(g).length===1&&bots.length)return pick(bots,rng)
  }
  return pick(list,rng)
}

function eliminate(g,i,cause){
  const p=g.people[i]
  p.alive=false
  log(g,cause+p.name+' ('+side(p)+').')
  const left=alive(g),count=left.filter(mafia).length
  if(!count)g.winner='Town'
  else if(count*2>=left.length)g.winner='Mafia'
  if(g.winner)reset(g,'end')
}

function morning(g,rng){
  const crew=alive(g).filter(mafia)
  const callers=crew.filter(p=>p.id&&g.choices.has(p.i))
  const attacker=pick(callers.length?callers:crew,rng)
  const shot=g.choices.get(attacker.i)
  const doctor=alive(g).find(p=>p.role==='Doctor')
  if(doctor)doctor.protected=g.choices.get(doctor.i)
  const detective=alive(g).find(p=>p.role==='Detective')
  if(detective){
    const i=g.choices.get(detective.i),target=g.people[i]
    detective.checks.push({i,mafia:mafia(target)})
    detective.notes.push('Night '+g.day+' · '+target.name+' is '+side(target)+'.')
  }
  if(doctor?.protected===shot)log(g,'Night '+g.day+' · The doctor prevented a hit.')
  else eliminate(g,shot,'Night '+g.day+' · Killed — ')
  if(g.winner)return
  reset(g,'discuss')
  // A fallible witness narrows the field without naming the attacker.
  const others=split(alive(g).filter(p=>p!==attacker),rng)
  g.seen=split([attacker,...others.slice(0,2)],rng).map(p=>p.i)
  log(g,'Seen · '+g.seen.map(i=>g.people[i].name).join(', ')+'.')
  for(const p of split(alive(g).filter(p=>!p.id),rng))accuse(g,p,suspect(g,p,rng))
}

function countVotes(g,rng){
  g.votes=alive(g).map(p=>({from:p.i,to:g.choices.get(p.i)}))
  const tally=g.people.map(p=>g.votes.filter(v=>v.to===p.i).length)
  const highest=Math.max(...tally)
  const tied=alive(g).filter(p=>tally[p.i]===highest)
  const out=pick(tied,rng)
  log(g,'Ballot '+g.day+' · '+g.votes.map(v=>g.people[v.from].name+' → '+g.people[v.to].name).join('  /  '))
  eliminate(g,out.i,tied.length>1?'Tie, drawn by lot · ':'Voted out · ')
  g.seen=[]
  if(!g.winner){g.day++;reset(g,'night')}
}

function advance(g,rng){
  if(g.phase==='discuss'){
    const {accusations,discussion}=g
    reset(g,'vote')
    g.accusations=accusations
    g.discussion=discussion
    return
  }
  for(const p of alive(g)){
    if(!g.choices.has(p.i))g.choices.set(p.i,standby(g,p,rng))
  }
  if(g.phase==='night')morning(g,rng)
  else if(g.phase==='vote')countVotes(g,rng)
}

export function tick(g,now=Date.now(),rng=random){
  if(!g.deadline||g.deadline>now||g.winner)return false
  advance(g,rng)
  return true
}

export function departed(g,ids,rng=random){
  let changed=false
  for(const p of g.people){
    if(p.id&&!ids.includes(p.id)){
      p.id=null
      changed=true
      log(g,p.name+' left · a bot takes over.')
    }
  }
  if(!changed||g.winner)return changed
  const players=human(g)
  if(!players.length)g.deadline=Date.now()+3500
  else if(players.every(p=>g.choices.has(p.i)))advance(g,rng)
  else if(g.people.filter(p=>p.id).length===1)g.deadline=0
  return true
}
