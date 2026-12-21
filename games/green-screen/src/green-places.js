// Shared by Green Screen and Cold Read. Sources and frame IDs are in docs/green-places.md.
import {polySets} from './poly-sets.js'
import {artSets} from './art-sets.js'

function place(id,label,group,src='./places/'+id+'.webp',options={}){
  return {id,label,group,url:new URL(src,import.meta.url).href,...options}
}

export const places=[
  place('news','Newsroom','Studio','../sherlock-hums/newsroom.png',{desk:true}),
  place('after-hours','After hours','Studio'),
  place('backstage','Green room','Studio'),
  place('loft','West light','Studio'),

  place('cafe','The corner café','Interiors'),
  place('hall','Chandelier hall','Interiors'),
  place('proposal','Proposal booth','Interiors'),
  place('salon','French windows','Interiors'),
  place('ballroom','The last waltz','Interiors'),

  place('mosaic','Under the sea','After dark'),
  place('lagoon','Midnight pier','After dark'),
  place('fire','Red horizon','After dark'),

  place('yard','Back lot','Outside'),
  place('ruins','Colosseum','Outside'),
  place('beach','Rock pool','Outside'),
  place('road','Open road','Outside'),
  place('canyon','Canyon ridge','Outside'),

  place('cupola','ISS cupola','Orbit'),
  place('earthrise','Earthrise','Orbit'),
  place('aurora','Aurora','Orbit'),

  ...polySets,
  ...artSets,
  place('workshop','Locomotive works','Archive','../sherlock-hums/shop.jpg',{zoom:1.23}),
  place('manor','Drawing room','Archive','../sherlock-hums/salon.jpg',{zoom:1.12}),
  place('highlands','Callander','Archive','../sherlock-hums/heath.jpg',{zoom:1.12}),
  place('platform','Penn Station','Archive','../sherlock-hums/train.jpg',{zoom:1.23})
]
