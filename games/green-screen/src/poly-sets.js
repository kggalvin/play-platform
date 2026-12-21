// Poly Haven CC0 panoramas. See docs/poly-sets.md for credits and camera angles.
function scene(name,label,group){
  const id='poly-'+name
  return {id,label,group,url:new URL('./places/'+id+'.webp',import.meta.url).href}
}

export const polySets=[
  scene('basement-boxing-ring','Ringside','On stage'),
  scene('pretville-cinema','Matinée','On stage'),
  scene('circus-arena','Big top','On stage'),
  scene('theater-01','Curtain call','On stage'),
  scene('billiard-hall','Pool hall','On stage'),
  scene('cowboy-town-saloon','Old saloon','On stage'),

  scene('hospital-room','Operating room','At work'),
  scene('bank-vault','The vault','At work'),
  scene('boiler-room','Boiler room','At work'),
  scene('artist-workshop','Painter’s attic','At work'),
  scene('vintage-measuring-lab','Motor lab','At work'),
  scene('aircraft-workshop-01','Aircraft hangar','At work'),

  scene('ushaka-sea-world-aquarium','Ship’s hold','Under glass'),
  scene('glasshouse-interior','Sunroom','Under glass'),
  scene('hall-of-mammals','Natural history','Under glass'),
  scene('whale-skeleton','Inside the whale','Under glass'),
  scene('leadenhall-market','Leadenhall','Under glass'),
  scene('sepulchral-chapel-rotunda','Rotunda','Under glass'),

  scene('shanghai-bund','Shanghai','City lights'),
  scene('metro-vijzelgracht','Last train','City lights'),
  scene('st-peters-square-night','Saint Peter’s','City lights'),
  scene('venice-sunset','Venice','City lights'),
  scene('rostock-laage-airport','Gate closed','City lights'),
  scene('cobblestone-street-night','Night walk','City lights'),

  scene('misty-pines','Ghost forest','Lost worlds'),
  scene('snowy-forest-path-02','Snow trail','Lost worlds'),
  scene('crystal-falls','Crystal Falls','Lost worlds'),
  scene('tucker-wreck','Shipwreck','Lost worlds'),
  scene('lago-disola','Frozen lake','Lost worlds'),
  scene('abandoned-greenhouse','Glass ruins','Lost worlds')
]
