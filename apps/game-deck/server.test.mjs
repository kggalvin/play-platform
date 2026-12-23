import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtemp, mkdir, rm, writeFile, symlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {portal} from './server.mjs'
import WebSocket from 'ws'

test('only tracked game assets and same-origin room commands are served', async t=>{
  const root=await mkdtemp(join(tmpdir(),'deck-test-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  await mkdir(join(root,'playtest'))
  await mkdir(join(root,'server'))
  for(const game of ['graphogram','sherlock-hmmms','sticky-fingers']){
    await writeFile(join(root,'playtest',game+'.html'),'<title>'+game+'</title>')
  }
  await writeFile(join(root,'server/private.js'),'outside')
  await symlink('../server/private.js',join(root,'playtest/link.js'))
  execFileSync('git',['init','-q'],{cwd:root})
  execFileSync('git',['add','--','playtest','server'],{cwd:root})
  await writeFile(join(root,'playtest/notes.js'),'untracked')
  const app=await portal(root)
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  t.after(()=>new Promise(resolve=>app.close(resolve)))
  const origin='http://127.0.0.1:'+app.address().port
  for(const path of ['/rooms.mjs','/original/server/private.js','/original/playtest/link.js',
    '/original/playtest/notes.js','/original/.git/config','/original/playtest/../server/private.js']){
    assert.equal((await fetch(origin+path)).status,404,path)
  }
  const page=await fetch(origin+'/original/playtest/graphogram.html?private')
  assert.equal(await page.text(),'<title>graphogram</title>')
  const create=source=>fetch(origin+'/deck/create',{
    method:'POST',headers:{origin:source,'Content-Type':'application/json'},
    body:JSON.stringify({name:'Ed'})
  })
  assert.equal((await create('https://other.example')).status,403)
  const session=await (await create(origin)).json()
  assert.match(session.code,/^[A-Z]{4}$/)
  const open=async token=>{
    const ws=new WebSocket(origin.replace('http:', 'ws:')+'/deck/events',{origin})
    await once(ws,'open')
    ws.send(token)
    return ws
  }
  const denied=await open('invalid')
  assert.equal((await once(denied,'close'))[0],4003)
  const ws=await open(session.token)
  t.after(()=>ws.terminate())
  assert.equal(String((await once(ws,'message'))[0]),'refresh')
  const refresh=once(ws,'message')
  const joined=await fetch(origin+'/deck/join',{
    method:'POST',headers:{origin,'Content-Type':'application/json'},
    body:JSON.stringify({name:'Al',code:session.code})
  })
  assert.equal(joined.status,200)
  assert.equal(String((await refresh)[0]),'refresh')
  const closed=once(ws,'close')
  await fetch(origin+'/deck/leave',{
    method:'POST',headers:{origin,'Content-Type':'application/json',authorization:'Bearer '+session.token},
    body:'{}'
  })
  assert.equal((await closed)[0],4001)
})
