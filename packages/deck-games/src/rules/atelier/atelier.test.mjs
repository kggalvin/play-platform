import {test} from 'node:test'
import assert from 'node:assert/strict'
import games from './index.mjs'
import {round,random} from '../round.mjs'

const ids=['a','b','c','d','e','f','g','h']
const run=(id,n=1,seed=62)=>round(games.find(g=>g.id===id),ids.slice(0,n),seed)
function ticks(r,n){
  for(let i=0;i<n;i++)r.step()
}
test('Atelier scenes serialize safely with two and eight simultaneous human seats',()=>{
  for(const game of games)for(const count of [2,8]){
    const rng=random(552)
    const r=round(game,ids.slice(0,count),82)
    while(!r.done){
      for(const id of ids.slice(0,count))r.input(id,{x:rng(),y:rng(),tap:rng()<.06,action:rng()<.03?0:-1})
      r.step()
      const raw=JSON.stringify(r.state)
      assert.ok(raw.length<6000,game.id)
      if(!(r.env.t%5))assert.deepEqual(JSON.parse(raw),r.state,game.id)
    }
  }
})
test('a human can offset the extra load in solo mode and hold for a score',()=>{
  const r=run('counterpoise')
  const {weight,bias}=r.state
  r.input('a',{x:(1-weight-bias[1]*.69)/2})
  ticks(r,24)
  assert.equal(r.state.points,1)
})
test('an eight-person pen reaches the ring, then trades axes',()=>{
  const r=run('split-nib',8)
  for(const id of ids)r.input(id,{x:r.state.tx/1000,y:r.state.ty/625})
  for(let i=0;i<40&&!r.state.points;i++)r.step()
  assert.equal(r.state.points,1)
})
test('an extra lamp blocks the exposure until everyone matches the filter',()=>{
  const r=run('light-leaks',3)
  const on={x:r.state.x/1000,y:r.state.y/625}
  r.state.wanted=[true,true,false]
  for(const id of ids.slice(0,3))r.input(id,on)
  ticks(r,30)
  assert.equal(r.state.points,0)
  r.input('c',{x:0,y:0})
  ticks(r,23)
  assert.equal(r.state.points,1)
})
test('a perfect impression counts once during its cooldown',()=>{
  const r=run('slip-index')
  r.state.phase[0]=0
  for(let i=0;i<3;i++){r.input('a',{tap:true});r.step()}
  assert.equal(r.state.points[0],3)
})
test('a crease midway delivers the seal and passes the turn',()=>{
  const r=run('soft-corner')
  const {p,goal}=r.state
  ticks(r,3)
  r.input('a',{x:(p[0]+goal[0])/2000,y:(p[1]+goal[1])/1250,tap:true})
  r.step()
  assert.equal(r.state.points,1)
  assert.equal(r.state.turn,1)
})
test('a planted flag stays put even when its player moves away',()=>{
  const r=run('minor-estates')
  r.input('a',{x:.2,y:.5,action:0})
  r.step()
  r.input('a',{x:.91,y:.3})
  ticks(r,101)
  assert.equal(r.state.locks[0][0],200)
  assert.ok(r.state.points[0]>=2)
})
test('swapping right ends can remove every crossing',()=>{
  const r=run('unpick')
  const pins=r.state.pins
  for(let i=0;i<pins.length&&!r.state.points;i++){
    if(pins[i]===i)continue
    for(const j of [i,pins.indexOf(i)]){
      r.input('a',{tap:true,y:(94+(j+.5)*480/pins.length)/625});r.step()
    }
  }
  assert.equal(r.state.points,1)
})
test('initial mirror gates can be reached in one or two flips',()=>{
  for(let seed=1;seed<=80;seed++){
    const r=run('elbow-room',2,seed)
    const {tiles,goal}=r.state
    assert.ok(goal)
    // Probe legal tile pairs with the real ray evaluator.
    let possible=false
    for(let i=0;i<28&&!possible;i++)for(let j=i;j<28&&!possible;j++){
      const s=structuredClone(r.state)
      s.tiles[i]^=1
      if(j!==i)s.tiles[j]^=1
      games.at(-1).step(s,r.env)
      possible=s.hold>0
    }
    assert.ok(possible,'seed '+seed+' at '+goal+' / '+tiles.join(''))
  }
})
