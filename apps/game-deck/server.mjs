// A separate loopback demo. Never mount the neighbouring repo or its server wholesale.
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { extname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRooms } from './rooms.mjs'

const assets = new Set(['index.html', 'deck.js', 'deck.css', 'launch.js', 'studio.js', 'game-input.js', 'friend.js', 'friend.css'])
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
      // All native games have one camera entry point. Use the experiment's
      // adapter there, keeping the sibling checkout intact.
      const bridge = path==='/original/graphogram/inputs.js'
      const raw = path==='/source/inputs.js'
      const original = raw || (!bridge && path.startsWith('/original/'))
      const base = original?games:import.meta.dirname
      const file = raw?'graphogram/inputs.js':bridge?'game-input.js':original?path.slice('/original/'.length):path==='/'?'index.html':path.slice(1)
      if(!(original?files:assets).has(file)||!Object.hasOwn(types,extname(file)))return fail(404)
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
  server.on('close',()=>rooms.close())
  return server
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const app=await portal()
  app.listen(Number(process.env.DECK_PORT??4317),'127.0.0.1',()=>{
    console.log('Game Deck   http://127.0.0.1:'+app.address().port)
  })
}
