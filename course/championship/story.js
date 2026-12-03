export const STORY_RULESET = 'la-copie-v1';

const acts = [
  {node:1,title:'La copie',line:'Mina · Mon frère a disparu à ce poste. J’ai copié leur registre.',light:'red',pressure:0},
  {node:4,title:'Sous la dalle',line:'Mina · Ils ont fermé la rampe. Passe sous la dalle. Reste dans mes feux.',light:'violet',pressure:2},
  {node:8,title:'Les noms',line:'Mina · J’ai trouvé son nom. Barré. Il y a des pages entières comme ça.',light:'cyan',pressure:4},
  {node:11,title:'Dernier passage',line:'Mina · Après la crête, le relais diffuse tout. Si je tombe, continue.',light:'amber',pressure:6}
];

export function storyTrack() {
  return {
    kind:'circuit',duel:true,open:true,acts,finishNode:14,width:6.7,grip:.94,
    fog:'#29283c',accent:'#ff8a72',conditions:{sky:['#100c1e','#42223b','#efac97'],lamps:'red',view:380},
    points:[[0,0],[0,62],[0,290],[85,485],[225,630],[310,825],[250,1010],[240,1230],
      [330,1450,4],[525,1595,12],[600,1830,24],[530,2035,32],[405,2240,10],[455,2480,2],[570,2670,0],[635,2790,0]],
    turns:[{apex:3,limit:39,span:65},{apex:6,limit:32,span:67},{apex:9,limit:34,span:68},
      {apex:11,limit:35,span:72},{apex:13,limit:36,span:70}],
    passes:[[1,2],[7,8],[13,15]],tunnel:[4,7],chase:[1,8,11],
    structures:[[1,'ACCÈS DE SERVICE','red'],[4,'SOUS LA DALLE','violet'],[8,'SORTIE TECHNIQUE','cyan'],[14,'RELAIS FLD','amber']]
  };
}

export function actAt(track,distance) {
  return track.acts.findLast(act => distance >= track.nodes[act.node]) ?? track.acts[0];
}
