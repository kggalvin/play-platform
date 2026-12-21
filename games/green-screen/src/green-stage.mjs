import {places} from './green-places.js'
import {wearables} from './green-wear.js'

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
const group=id=>wearables.find(item=>item.id===id)?.group
const place=id=>places.find(p=>p.id===id)
const slot=(i,count)=>({x:(i+.5)*100/count,bottom:0,width:Math.min(54,118/count)})
const position=(x,bottom,width)=>({
  x:clamp(x,4,96),bottom:clamp(bottom,-32,65),width:clamp(width,15,86)
})

// The host owns stage geometry. Positions are percentages of the same 16:9
// set on every device. Only the actor can edit their individual appearance.
export function cast(ids,last={}){
  return {place:last.place||places[0].id,people:ids.map((id,i)=>({
    id,...slot(i,ids.length),items:last.people?.find(p=>p.id===id)?.items||[]
  }))}
}

export function frameValid(state,ids){
  return !!place(state?.place)&&Array.isArray(state.people)&&state.people.length===ids.length&&
    state.people.every((p,i)=>{
      if(!p||p.id!==ids[i]||![p.x,p.bottom,p.width].every(Number.isFinite))return false
      const bounded=position(p.x,p.bottom,p.width)
      return Object.keys(bounded).every(k=>p[k]===bounded[k])&&Array.isArray(p.items)&&
        p.items.length<=6&&p.items.every(group)&&new Set(p.items.map(group)).size===p.items.length
    })
}

function putOn(actor,item){
  actor.items=actor.items.filter(id=>group(id)!==group(item))
  if(item)actor.items.push(item)
}
export function change(stage,from,action){
  const {people}=stage
  const actor=people.find(p=>p.id===from)
  if(!actor||!action)return false
  const n=people.length
  switch(action.type){
    case 'place':
      if(!place(action.id))return false
      stage.place=action.id
      break
    case 'wear':
      if(!group(action.id))return false
      if(actor.items.includes(action.id))actor.items=actor.items.filter(id=>id!==action.id)
      else putOn(actor,action.id)
      break
    case 'clear':
      actor.items=[]
      break
    case 'size':
      if(!Number.isFinite(action.width))return false
      actor.width=position(actor.x,actor.bottom,action.width).width
      break
    case 'move':
      if(![action.x,action.bottom].every(Number.isFinite))return false
      Object.assign(actor,position(action.x,action.bottom,actor.width))
      break
    case 'pass': {
      const other=people.find(p=>p.id===action.to)
      const prop=p=>p.items.find(id=>group(id)==='Props')
      if(!other||actor===other||!prop(actor))return false
      const gift=prop(actor),swap=prop(other)
      actor.items=actor.items.filter(id=>id!==gift)
      putOn(other,gift)
      if(swap)putOn(actor,swap)
      break
    }
    case 'line':
      people.forEach((p,i)=>Object.assign(p,slot(i,n)))
      break
    case 'swap': {
      if(n<2)return false
      const marks=people.map(({x,bottom,width})=>({x,bottom,width}))
      people.forEach((p,i)=>Object.assign(p,marks[(i+1)%n]))
      break
    }
    case 'spot': {
      const next=(people.findIndex(p=>p.id===stage.spot)+1)%n
      stage.spot=people[next].id
      let k=0
      for(const p of people){
        if(p.id===stage.spot)Object.assign(p,{x:50,bottom:-8,width:63})
        else{
          const i=k++
          Object.assign(p,{x:i%2?86:14,bottom:i>1?32:0,width:25})
        }
      }
      return true
    }
    default:return false
  }
  if(['line','swap','size','move'].includes(action.type))delete stage.spot
  return true
}
