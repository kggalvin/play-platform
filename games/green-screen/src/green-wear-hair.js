import {photoWigs,photoImage} from './green-wear-photos.js'

// Rectangles relative to the centre of the forehead (MediaPipe #10).
// All four measurements are in units of one cheek-to-cheek width.
const wig=(id,label,x,y,width,height)=>({
  id,label,x,y,width,height,src:new URL(`./places/hair-${id}.webp`,import.meta.url).href
})
export const wigs=[
  wig('wave','Waves',-.915,-.645,1.74,1.74),
  wig('coil','Curls',-1.025,-.84,2.08,2.08),
  wig('silver','Silver',-.79,-.62,1.64,1.64),
  wig('blunt','Blunt cut',-.95,-.735,1.84,1.84),
  wig('bouffant','Bouffant',-1.105,-.95,2.21,2.21),
  wig('powder','Powdered',-.965,-.72,2.03,2.03),
  ...photoWigs
]

// Remove the faint translucent fringe while retaining individual strands.
export const hairAlphaFilter=id=>`<filter id="${id}"><feComponentTransfer>
  <feFuncA type="linear" slope="1.62" intercept="-.58"/>
</feComponentTransfer></filter>`

export function wigImage(wig,filter,unit=41,cx=50){
  if(wig.photo)return photoImage(wig,filter,unit,cx)
  const rect=`x="${cx+unit*wig.x}" y="${unit*wig.y}" width="${unit*wig.width}" height="${unit*wig.height}"`
  return `<defs>${hairAlphaFilter(filter)}</defs><image filter="url(#${filter})" href="${wig.src}" ${rect}/>`
}
