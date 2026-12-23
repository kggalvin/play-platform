// A separate loopback demo. Never mount the neighbouring repo or its server wholesale.
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { extname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRooms } from './rooms.mjs'
import { WebSocketServer, WebSocket } from 'ws'

const assets = new Set(['index.html', 'deck.js', 'deck.css', 'launch.js', 'studio.js', 'game-input.js', 'friend.js', 'friend.css',
  'charades.js','charades.css','media.js','media.css','game-video.js'])
const adapters = new Map([
  ['/original/graphogram/inputs.js','game-input.js'],
  ['/original/graphogram/lines.js','game-video.js'],
  ['/original/sherlock-hums/mesh.js','game-video.js'],
])
const originals = new Map([
  ['/source/inputs.js','graphogram/inputs.js'],
  ['/original/graphogram/native-lines.js','graphogram/lines.js'],
  ['/original/sherlock-hums/native-mesh.js','sherlock-hums/mesh.js'],
])
const types = {
  '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript',
  '.css':'text/css', '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.png':'image/png',
  '.webp':'image/webp', '.woff2':'font/woff2', '.wav':'audio/wav', '.mp3':'audio/mpeg',
  '.wasm':'application/wasm', '.json':'application/json', '.bin':'application/octet-stream',
  '.gz':'application/gzip', '.task':'application/octet-stream', '.gguf':'application/octet-stream',
  '.tflite':'application/octet-stream', '.binarypb':'application/octet-stream'
}

export async function portal(root = process.env.GAMEBRAIN_ROOT ?? resolve(import.meta.dirname,'../../../gamebrain')) {
  const games = await realpath(root)
  const files = new Set(execFileSync('git', ['ls-files','-z','--','graphogram','sherlock-hums','playtest'],
    {cwd:games,encoding:'utf8'}).split('\0'))
  for(const game of ['graphogram','sherlock-hmmms','sticky-fingers']){
    if(!files.has('playtest/'+game+'.html')) throw Error('Set GAMEBRAIN_ROOT to the Game Brain checkout.')
  }
  const rooms = createRooms()
  const server = createServer({maxHeaderSize:8192,requestTimeout:10000},async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"frame-ancestors 'self'; object-src 'none'")
    const fail = status=>{res.writeHead(status);res.end()}
    try{
      const address = new URL('http://'+req.headers.host)
      if(!['localhost','127.0.0.1'].includes(address.hostname)||
        address.port!==String(server.address().port)) return fail(403)
      if(req.url.startsWith('/deck/')){
        if(req.method!=='POST')return fail(405)
        if(req.headers.origin!==address.origin||req.headers['content-type']?.split(';')[0]!=='application/json')return fail(403)
        return await rooms.handle(req,res)
      }
      if(!['GET','HEAD'].includes(req.method))return fail(405)
      const path = decodeURIComponent(new URL(req.url,address).pathname)
      // Same game code and relative imports. Only the device and outgoing
      // video adapters change. Serve exactly one pinned SDK browser bundle.
      const sdk = path==='/livekit.mjs'
      const original = originals.has(path) || (!adapters.has(path) && path.startsWith('/original/'))
      const base = sdk?resolve(import.meta.dirname,'../../node_modules/livekit-client/dist'):original?games:import.meta.dirname
      const file = sdk?'livekit-client.esm.mjs':originals.get(path)??adapters.get(path)??
        (original?path.slice('/original/'.length):path==='/'?'index.html':path.slice(1))
      if((!sdk && !(original?files:assets).has(file))||!Object.hasOwn(types,extname(file)))return fail(404)
      const source = await realpath(join(base,file))
      if(!source.startsWith(base+sep)||source!==join(base,file))return fail(404)
      const meta = await stat(source)
      if(!meta.isFile())return fail(404)
      const headers = {'Content-Type':types[extname(file)],'Content-Length':meta.size}
      if(original)headers['Cache-Control']='private, no-cache'
      res.writeHead(200,headers)
      if(req.method==='HEAD')return res.end()
      const stream=createReadStream(source)
      res.on('close',()=>stream.destroy())
      stream.on('error',()=>res.destroy()).pipe(res)
    }catch(error){
      if(!res.headersSent)fail(error.code==='ENOENT'?404:400)
      else res.destroy()
    }
  })
  const changes=new WebSocketServer({noServer:true,maxPayload:512,perMessageDeflate:false})
  server.on('upgrade',(req,socket,head)=>{
    const host=req.headers.host
    if(req.url!=='/deck/events'||req.headers.origin!=='http://'+host||
      !['localhost','127.0.0.1'].some(name=>host===name+':'+server.address().port))return socket.destroy()
    changes.handleUpgrade(req,socket,head,client=>{
      const timeout=setTimeout(()=>client.terminate(),4000)
      let release
      client.on('error',()=>client.terminate())
      client.on('close',()=>{clearTimeout(timeout);release?.()})
      client.once('message',(value,binary)=>{
        clearTimeout(timeout)
        const notify=ended=>{
          if(ended)return client.close(4001,'Room closed')
          if(client.readyState===WebSocket.OPEN)client.send('refresh')
        }
        if(!binary)release=rooms.subscribe(String(value),notify)
        if(!release)return client.close(4003,'No active seat')
        notify()
      })
    })
  })
  server.on('close',()=>{changes.close();rooms.close()})
  return server
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const app=await portal()
  app.listen(Number(process.env.DECK_PORT??4317),'127.0.0.1',()=>{
    console.log('Game Deck   http://127.0.0.1:'+app.address().port)
  })
}
