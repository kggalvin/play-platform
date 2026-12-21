// Public-domain museum collection. Full titles, sources and dates in docs/art-sets.md.
function art(key,label,group,artist){
  const id='art-'+key
  return {id,label,group,artist,url:new URL('./places/'+id+'.jpg',import.meta.url).href}
}
export const artSets=[
  art(43714,"Georgian dinner","Miniature rooms","Narcissa Thorne"),
  art(43768,"The boudoir","Miniature rooms","Narcissa Thorne"),
  art(43711,"Drawing room","Miniature rooms","Narcissa Thorne"),
  art(43739,"Bedchamber","Miniature rooms","Narcissa Thorne"),
  art(45316,"By the hearth","Miniature rooms","Narcissa Thorne"),
  art(45363,"Shaker house","Miniature rooms","Narcissa Thorne"),
  art(43751,"Louis XV","Miniature rooms","Narcissa Thorne"),
  art(43778,"The sitting room","Miniature rooms","Narcissa Thorne"),
  art(45333,"The staircase","Miniature rooms","Narcissa Thorne"),
  art(45415,"California parlor","Miniature rooms","Narcissa Thorne"),
  art(43718,"Entrance hall","Miniature rooms","Narcissa Thorne"),
  art(43690,"Jacobean oak","Miniature rooms","Narcissa Thorne"),
  art(28560,"The Bedroom","Painted worlds","Vincent van Gogh"),
  art(16571,"Paris in steam","Painted worlds","Claude Monet"),
  art(4783,"Poppies","Painted worlds","Claude Monet"),
  art(20701,"Waterloo Bridge","Painted worlds","Claude Monet"),
  art(97933,"Water lilies","Painted worlds","Claude Monet"),
  art(81545,"Snow at sunset","Painted worlds","Claude Monet"),
  art(20684,"Rain in Paris","Painted worlds","Gustave Caillebotte"),
  art(27992,"Sunday island","Painted worlds","Georges Seurat"),
  art(24645,"Great Wave","Woodblock prints","Katsushika Hokusai"),
  art(87008,"Storm over Fuji","Woodblock prints","Katsushika Hokusai"),
  art(81248,"Cherry blossom","Woodblock prints","Katsushika Hokusai"),
  art(10926,"Morning mist","Woodblock prints","Utagawa Hiroshige"),
  art(11054,"Seba ferry","Woodblock prints","Utagawa Hiroshige"),
  art(19040,"Snow at the shrine","Woodblock prints","Utagawa Hiroshige"),
  art(25613,"Evening snow","Woodblock prints","Utagawa Hiroshige"),
  art(10932,"Bridge at Akabane","Woodblock prints","Utagawa Hiroshige"),
  art(90048,"Niagara Falls","Far horizons","Thomas Cole"),
  art(105101,"Yosemite Valley","Far horizons","Carleton Watkins"),
  art(111074,"Venice","Far horizons","Francesco Guardi"),
  art(117762,"Arctic seascape","Far horizons","William Bradford"),
  art(16779,"Breaking storm","Far horizons","Winslow Homer"),
  art(180711,"Gulf of Salerno","Far horizons","Joseph Wright of Derby"),
  art(16376,"The archway","Far horizons","Francesco Guardi"),
  art(63554,"Big River","Far horizons","Carleton Watkins")
]
