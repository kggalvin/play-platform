// Keep each original client's signal validation, masking, sound routes and
// private data channels. Only the outgoing *prepared video* changes transport.
// Native clients still run without a portal or SFU.
import {Lines as NativeLines} from '/original/graphogram/native-lines.js'
import {Mesh as NativeMesh} from '/original/sherlock-hums/native-mesh.js'

function useRelay(Base) {
  return class extends Base {
    _bridge() {
      const relay=window.deckRelay
      if(!relay || this.closed)return
      if(!this.release) {
        this.release=relay.watch(()=>{
          for(const p of this.peers.values())this._show(p)
        })
      }
      return relay
    }
    _changed() {
      super._changed()
      this._bridge()?.video(this.tracks.video)
    }
    async _publish(p) {
      const relay=this._bridge()
      if(!relay)return super._publish(p)
      // Graphogram controls its mic separately, with a per-connection nonce.
      // The other games use Mesh's own microphone selection.
      const info={deckId:relay.me,cam:!!this.tracks.video}
      if(this._microphone){
        const mic=this._microphone(p.id)
        const sender=p.pc.getTransceivers().find(t=>t.receiver.track.kind==='audio')?.sender
        if(sender&&sender.track!==mic)await sender.replaceTrack(mic)
        info.mic=!!mic
      }
      this._send(p,'media',{...info,rev:++p.sentRevision})
    }
    signal(from,data) {
      const before=this.peers.get(from)?.receivedRevision
      const result=super.signal(from,data)
      const p=this.peers.get(from)
      if(data?.kind==='media' && p && p.receivedRevision!==before && p.receivedRevision===data.rev){
        p.deckId=data.deckId
        this._audience()
        this._show(p)
      }
      return result
    }
    _audience(){
      this._bridge()?.allow([...this.peers.values()].map(p=>p.deckId).filter(Boolean))
    }
    _show(p){
      if(window.deckRelay)p.received.video=window.deckRelay.receive(p.deckId)
      super._show(p)
    }
    _drop(p,report){
      super._drop(p,report)
      this._audience()
    }
    close(){
      this.release?.()
      this.release=null
      super.close()
    }
  }
}
export const Lines=useRelay(NativeLines)
export const Mesh=useRelay(NativeMesh)
