import {wigs,wigImage} from './green-wear-hair.js'
import {photoPieces,photoImage} from './green-wear-photos.js'
// Drawn in units of 1/200 head width. The same plates fit the camera
// and the wardrobe browser.
const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('')
const both=draw=>[-1,1].map(side=>`<g transform="scale(${side} 1)">${draw}</g>`).join('')
const palettes={
  brass:['#61401e','#c7a562','#fff5be','#936934','#522d14','#dbb565'],
  silver:['#090d13','#979ea0','#eef2ee','#6a6d6a','#202220','#bec6c7'],
  smoke:['#0a0c15','#233a41','#647478'],
  honey:['#41170d','#ad5e21','#ffc666'],
  tortoise:['#250e0a','#6b3721','#ba7a41','#1d110f','#8e4824','#20100b'],
  black:['#0c0b0b','#302d2b','#0e0d0d','#242324','#121214'],
  felt:['#221912','#584334','#856953','#574538','#231b13'],
  red:['#390911','#7a111d','#b62423','#6c1017','#420815'],
  ruby:['#53131e','#bd3132','#74101b','#31070f'],
  ivory:['#746350','#dacdb6','#fff9e4','#d6c7b0','#a9977e'],
  navy:['#151924','#373e51','#202637','#0c1018'],
  satin:['#09080a','#36333b','#141018','#656064','#0c0b0b'],
  tweed:['#40311e','#998065','#6f5d45','#967c5b','#30281e'],
  cherry:['#2e0911','#623036','#862f24','#e9753a','#481a0d'],
  violet:['#1f1426','#58364a','#774955','#39243b','#28162c'],
  green:['#061914','#406533','#1d4532','#122219']
}
function gradient(id) {
 const colors=palettes[id]
 return `<linearGradient id="~${id}" x2="${['smoke','honey','ruby','navy'].includes(id)?'0':'95%'}" y2="${['smoke','honey','ruby','navy'].includes(id)?'100%':'20%'}">
   ${colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`
}

// Glasses are open at the bridge. The two eyes remain visible through
// separate panes, with reflections kept at the edges of the lens.
function glasses(shape){
 const ox=shape==='oxford', aviator=shape==='pilot'
 const lens=ox?'M11 -1a35 35 0 1 0 70 0a35 35 0 1 0 -70 0':
   aviator?'M10 -14C12 -34 86 -40 92 -19C101 17 84 39 61 35Q6 23 10 -14Z':
   'M9 -18Q28 -32 88 -21Q93 -3 81 23Q47 39 20 23Q11 15 9 -18Z'
 const metal=aviator?'silver':'brass'
 const bridge=ox?'M-12 -10Q0 -28 12 -10':'M-10 -8Q0 -17 10 -8'
 const width=ox?3.5:aviator?4.5:7
 const paint=ox||aviator?metal:'tortoise'
 return `<g fill="none" stroke-linejoin="round" stroke-linecap="round">
   <path d="${bridge}" stroke="#160e06" stroke-width="6"/><path d="${bridge}" stroke="url(#~${metal})" stroke-width="4"/>
   ${aviator?'<path d="M-44 -30Q0 -34 44 -30" stroke="#1c1b16" stroke-width="4"/><path d="M-44 -30Q0 -34 44 -30" stroke="#ebedf0" stroke-width="1.5"/>':''}
   ${both(`<path d="M83 -8L106 -13L88 -2" stroke="#16100a" stroke-width="${ox?3:6}"/>
   <path d="M10 -8L6 5" stroke="#ceb57c" stroke-width="1.5"/>
   <ellipse cx="7" cy="7" rx="3" ry="6" fill="#c4b99c" fill-opacity=".54"/>
   <path d="${lens}" fill="url(#~${aviator?'honey':'smoke'})" fill-opacity="${ox?.12:aviator?.74:.36}" stroke="#171514" stroke-width="${width+1.6}"/>
   <path d="${lens}" stroke="url(#~${paint})" stroke-width="${width}"/>
   <path d="M22 -14Q30 -22 49 -23L25 6Z" fill="white" opacity=".19"/>
   <path d="M22 -13L32 -19" stroke="#fff" stroke-width="2" opacity=".6"/>
   ${!aviator&&!ox?'<path d="M7 -13L6 -25Q34 -38 96 -27L94 -12L84 -13Q81 -26 38 -22Z" stroke="#1d1109" fill="url(#~tortoise)"/>':''}
   <circle cx="${ox?81:88}" cy="${ox?-4:-18}" r="${ox?2:2.5}" fill="#e8cf99"/>`)}
 </g>`
}

function whiskers(style){
 const wax=style==='waxed',pencil=style==='pencil'
 const curl=wax?'M0 7C6 -21 36 12 66 -7Q78 -16 64 -24Q90 -24 75 -4C57 17 17 3 0 7Z':
    pencil?'M1 0Q25 -6 50 9Q27 3 1 6Z':'M-1 9Q-6 -8 19 -7Q53 -4 58 29Q46 14 -1 9Z'
 // Tapered strands extend past the painted silhouette.
 const strands=repeat(pencil?35:80,i=>{
   const t=(i*.618034)%1,d=2.8*Math.sin(i*58.11)
   const x=t*(pencil?43:46),y=pencil?4*t*t-1:10*t*t-6
   const end=wax?`Q${x+10} 5 ${x+17} ${6-Math.pow(t,3)*9+d}`:
     pencil?`l${5+Math.sin(i)} ${6+2*t+d*.4}`:`Q${x+8} 0 ${x+10*t+d} ${10+14*t*t*t+d}`
   const color=pencil?'#2a1712':['#171410','#9a7253','#49372a','#352015','#17120f'][i%5]
   return `<path d="M${x} ${y+d*.45}${end}" stroke="${color}" stroke-width=".92" stroke-linecap="round"/>`
 })
 return both(`<path d="${curl}" fill="${pencil?'#211815':'#30241b'}"/><g fill="none">${strands}</g>`)
}

function hat(style){
 if(style==='beret')return `<path d="M-104 -14C-166 -42 -106 -102 -41 -106Q-23 -107 -25 -123L-16 -124L-15 -110C57 -125 144 -66 98 -13Q52 12 -104 -14Z" fill="url(#~red)" stroke="#3b0b0f" stroke-width="2"/>
   <path d="M-104 -24Q-11 13 97 -17L93 -2Q-8 14 -101 -10Z" fill="url(#~black)"/>
   <path d="M-117 -29Q-116 -71 -54 -91M-89 -28Q-79 -64 -8 -99M49 -84Q96 -61 94 -21" stroke="#f66c50" fill="none" opacity=".28" stroke-width="3"/>
   <path d="M-98 -20Q-8 8 96 -12" fill="none" stroke="#debb93" stroke-width="1.4" stroke-dasharray="3 3"/>
   <g transform="translate(70 -36) rotate(-17)"><path fill="url(#~brass)" d="M-20 -7L0 -2L20 -7L12 5L0 8L-12 5Z"/><circle r="7" fill="url(#~brass)"/><circle r="4" fill="#670d11"/></g>`
 const tall=style==='silk'
 const crown=tall?'M-101 -156Q0 -139 101 -156L87 -5Q0 13 -87 -5Z':'M-100 -6L-81 -88Q-77 -99 -59 -96L-14 -89L58 -100Q81 -105 84 -85L98 -6Z'
 return `<g stroke-width="2" stroke="#15100c">
   <path d="M-147 1Q-120 -35 0 -31T147 1Q77 25 -147 1Z" fill="url(#~black)"/>
   <path d="${crown}" fill="url(#~${tall?'satin':'felt'})"/>
   ${tall?'<ellipse cy="-156" rx="101" ry="13" fill="url(#~black)"/><path d="M-83 -146L-76 -39M-77 -145L-70 -39" fill="none" stroke="#cfc9bb" opacity=".38"/>':
      '<path d="M-78 -75Q-70 -93 -51 -84L-12 -71L63 -92Q46 -71 16 -62Q-31 -46 -78 -75" fill="#1e1713" opacity=".45"/>'}
   <path d="M-95 -36Q0 -16 95 -36L97 -9Q0 11 -97 -9Z" fill="url(#~${tall?'black':'ruby'})"/>
   <path d="M-85 -37L-56 -17L-23 -31L-28 -4L-53 -14L-83 -10Z" fill="url(#~${tall?'satin':'red'})"/>
   <path d="M-60 -29L-50 -28L-49 -8L-59 -8Z" fill="url(#~${tall?'silver':'ruby'})"/>
   <path d="M-147 -15C-109 5 -22 -17 71 -9Q112 2 147 -15Q155 30 91 22C-17 -2 -141 35 -147 -15Z" fill="url(#~${tall?'satin':'felt'})"/>
   <path d="M-142 -6C-116 28 -40 -3 56 7Q131 24 145 -5" stroke="#fff2d8" fill="none" stroke-width="1.4" opacity=".53"/>
 </g>`
}

function ruff(){
 const folds=repeat(39,i=>{
   const a=(i-19)*.071,x=Math.sin(a)*150,y=(Math.cos(a)-1)*54+16
   return `<g transform="translate(${x} ${y}) rotate(${-a*33})">
     <path d="M-4 -5Q-17 21 -9 40Q-13 53 -4 55Q4 60 10 44L5 -5" fill="url(#~ivory)" stroke="#725e47" stroke-width=".75"/>
     <path d="M-3 4L-7 41L3 50L6 14" fill="none" stroke="#fff8e9" stroke-width="2"/>
     <circle cy="46" r="2.7" fill="none" stroke="#927e62"/>
   </g>`
 })
 return `<path d="M-255 242L-200 49L-83 -10H83L200 49L255 242Z" fill="url(#~violet)"/>
   ${both('<path d="M11 222L7 65L169 38" stroke="#cc985c" stroke-width="3" fill="none"/>')}
   ${repeat(5,i=>`<circle cy="${78+31*i}" r="7" fill="url(#~brass)"/>`)}${folds}`
}

function coat(style){
 if(style==='ruff')return ruff()
 const tweed=style==='hound'
 return `<g stroke="#111113" stroke-width="2">
   <path d="M-255 283L-224 68Q-222 48 -187 42L-76 7L-65 -18L0 19L65 -18L76 7L187 42Q222 48 224 68L255 283Z" fill="url(#~${tweed?'tweed':'navy'})"/>
   <path d="M-68 -15L0 13L68 -15L0 193Z" fill="url(#~ivory)"/>
   <path d="M-56 -6L-24 31L0 17L24 31L56 -6L0 13Z" fill="#e9e1cf" stroke="#b0a182"/>
   ${tweed?'<path d="M-18 26L0 15L18 26L7 43L22 168L0 194L-22 168L-7 43Z" fill="url(#~red)"/>':'<path d="M-39 11L0 23L39 11V50L0 31L-39 50Z" fill="url(#~satin)"/><rect x="-10" y="18" width="20" height="21" rx="5" fill="#161518"/>'}
   ${both(`<path d="M62 -23L106 22L92 39L126 48L0 229L36 40Z" fill="url(#~${tweed?'tweed':'satin'})"/>
   <path d="M69 -12L99 21L84 42L115 51L19 194" fill="none" stroke="${tweed?'#eadcb7':'#a09fa7'}" stroke-width="1.5" stroke-dasharray="3 3"/>
   <path d="M223 64Q189 87 180 195" stroke-width="3" fill="none"/>`)}
   ${tweed?'<path d="M-255 283L-224 68L-189 42L-69 0L0 191L69 0L189 42L224 68L255 283Z" fill="url(#~checks)" stroke="none"/>':''}
   <path d="M119 88L138 71L147 81L178 63L168 91Z" fill="#f9edcf"/>
   <path d="M115 87L177 81L177 93L115 97Z" fill="url(#~${tweed?'tweed':'navy'})"/>
   <circle cx="7" cy="217" r="7" fill="url(#~silver)"/>
 </g>`
}

const props={
 radio:`<g fill="url(#~silver)" stroke="#242122" stroke-width="1.5">
   <path d="M-8 53H8V180H-8Z"/>
   <rect x="-14" y="57" width="28" height="31" rx="3"/>
   <path d="M-59 -13H-51V29Q-51 52 -21 52H21Q51 52 51 29V-13H59V31Q59 63 21 63H-21Q-59 63 -59 31Z"/>
   <rect x="-63" y="-10" width="126" height="16" rx="3"/>
   <rect x="-43" y="-79" width="86" height="122" rx="31"/>
   <rect x="-37" y="-70" width="74" height="102" rx="27" fill="#171819"/>
   ${repeat(17,i=>`<path stroke="#716b5c" stroke-width="1" stroke-dasharray="1 2" d="M${4*i-32} -54v70"/>`)}
   ${repeat(9,i=>`<rect x="-39" y="${11*i-66}" width="78" height="5" rx="2"/>`)}
   <rect x="-6" y="-73" width="12" height="109" rx="2"/>
   <rect x="-19" y="-26" width="38" height="19" rx="2" fill="url(#~brass)"/>
   <path d="M-14 -17H-8L-5 -20L-2 -11L2 -22L6 -17H14" fill="none"/>
 </g>`,
 briar:`<path d="M-3 -1Q61 54 101 27L104 49Q68 64 -5 5Z" stroke="#07060a" stroke-width="1.5" fill="url(#~black)"/>
   <path d="M62 35L66 48M67 35L71 48" stroke="url(#~brass)" stroke-width="4"/>
   <path d="M92 -1Q98 26 79 34L83 50C139 63 147 28 141 -1Z" fill="url(#~cherry)" stroke="#32160f" stroke-width="2"/>
   <ellipse cx="116.5" cy="-1" rx="24.5" ry="7" fill="#6a2a19"/><ellipse cx="116" cy="-2" rx="19" ry="5" fill="#1d1310"/>
   <path d="M131 5Q135 35 115 42" fill="none" stroke="#f9ceb0" stroke-width="3" opacity=".42"/>`,
 rose:`<path d="M-6 0L16 57M1 7Q20 -26 47 -20Q50 4 1 7ZM1 9Q-28 -2 -42 24Q-23 39 1 9Z" fill="url(#~green)" stroke="#1f382b" stroke-width="3"/>
  ${repeat(16,i=>`<g transform="rotate(${i*137.5}) scale(${1-i*.045})"><path d="M0 15C-19 15 -35 -4 -27 -14Q-9 -32 15 -24L24 -5Z" fill="url(#~ruby)" stroke="#4b0a21" stroke-width="1.3"/><path d="M-23 -10Q-12 -27 13 -23" stroke="#ee9b8e" fill="none"/></g>`)}`,
 medal:`<path d="M-22 -39H22V-5L0 11L-22 -5Z" fill="url(#~navy)" stroke="#191724"/><path d="M-13 -38H13V0L0 8L-13 0Z" fill="#faf2d8"/><path d="M-7 -38H7V3L0 8L-7 3Z" fill="#9b1c20"/>
   <g fill="url(#~brass)" stroke="#745022"><rect x="-24" y="-42" width="48" height="9" rx="3"/><circle cy="12" r="7" fill="none" stroke-width="3"/>
   <g transform="translate(0 42)">${repeat(16,i=>`<path transform="rotate(${22.5*i})" d="M-6 -16L0 -31L6 -16Z"/>`)}
     <circle r="19"/><circle r="14" fill="url(#~red)"/><path d="M0 -11L3 -3L11 -3L5 2L7 11L0 6L-7 11L-5 2L-11 -3L-3 -3Z"/>
   </g></g>`
}
const checks='<pattern id="~checks" width="13" height="13" patternUnits="userSpaceOnUse"><path fill="#23190f" fill-opacity=".31" d="M0 7H3V4H6V1H9V4H12V7H9V10H6V13H3V10H0Z"/></pattern>'
const plate=(id,label,group,anchor,bounds,markup)=>({id,label,group,anchor,bounds,markup})
const photoGroup=group=>photoPieces.filter(p=>p.group===group).map(p=>({
 ...p,bounds:[p.x,p.y,p.width,p.height].join(' ')
}))
export const plates=[
 plate('dinner','Dinner jacket','Clothes','neck','-255 -30 510 316',coat('dinner')),
 plate('hound','Houndstooth','Clothes','neck','-255 -30 510 316',coat('hound')),
 plate('ruff','Lace ruff','Clothes','neck','-255 -45 510 295',coat('ruff')),
 ...photoGroup('Clothes'),
 ...wigs.map(wig=>({
   id:wig.id,label:wig.label,group:'Hair',anchor:'hair',wig,
   bounds:[wig.x,wig.y,wig.width,wig.height].map(v=>200*v).join(' ')
 })),
 plate('fedora','Felt fedora','Hats','brow','-155 -112 310 140',hat('fedora')),
 plate('silk','Silk topper','Hats','brow','-155 -177 310 210',hat('silk')),
 plate('beret','Wool beret','Hats','brow','-146 -128 256 144',hat('beret')),
 ...photoGroup('Hats'),
 plate('oxford','Wire rims','Glasses','eyes','-110 -43 220 86',glasses('oxford')),
 plate('pilot','Aviators','Glasses','eyes','-110 -43 220 86',glasses('pilot')),
 plate('club','Tortoiseshell','Glasses','eyes','-110 -43 220 86',glasses('club')),
 ...photoGroup('Glasses'),
 plate('pencil','Pencil','Moustaches','lip','-54 -12 108 28',whiskers('pencil')),
 plate('walrus','Walrus','Moustaches','lip','-65 -14 130 48',whiskers('walrus')),
 plate('waxed','Waxed','Moustaches','lip','-88 -31 176 50',whiskers('waxed')),
 plate('briar','Briar pipe','Props','mouth','-10 -13 165 78',props.briar),
 plate('rose','Lapel rose','Props','lapel','-51 -35 105 105',props.rose),
 plate('medal','Medal','Props','lapel','-40 -48 80 126',props.medal),
 plate('radio','Radio mic','Props','mic','-69 -83 138 268',props.radio),
 ...photoGroup('Props')
]

// Each DOM instance has an independent paint namespace, even if two seats
// have the same outfit or the picker is open at the same time.
let serial=0
export function art(item){
 const key='gw'+ ++serial+'-'
 if(item.wig)return wigImage(item.wig,key+'wig',200,0)
 if(item.photo)return photoImage(item,key+'photo')
 const refs=new Set(Array.from(item.markup.matchAll(/#~(\w+)/g),m=>m[1]))
 const defs=Array.from(refs,id=>id==='checks'?checks:gradient(id)).join('')
 return (`<defs>${defs}</defs>`+item.markup).replaceAll('~',key)
}
