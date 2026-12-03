const rain = {wet:true, rain:1};
const fog = {fogDensity:.012, view:270};
const blue = ['#101d2e','#394b63','#a7d6f1'];

export const variants = [
  [
    {id:'piste-detrempee', name:'Piste détrempée', cue:'Pluie froide sur les deux lignes droites. Faites le freinage avant de changer de voie.',
      grip:.78, conditions:{...rain, sky:blue, fog:'#364355', lamps:'cyan', accent:'#7acfff'}},
    {id:'89-sens-inverse', name:'89 à contre-sens', cue:'Les deux courbes s’attaquent dans l’autre sens. La brume cache leurs sorties.',
      reverse:true, grip:.94, conditions:{...fog, sky:['#222023','#5c4842','#f4be8e'], fog:'#65514c', lamps:'amber', accent:'#f7bf7b'}}
  ],
  [
    {id:'omerta-coupure', name:'Coupure électrique', cue:'Les tubes s’éteignent. Les balises rouges au pied des murs tracent la ligne de fuite.',
      conditions:{blackout:true, sky:['#150f1a','#3e2031','#cd5175'], fog:'#301c2c', lamps:'red', accent:'#ff4d68'}},
    {id:'omerta-retour', name:'Service retour', cue:'Tunnel repris en sens inverse, balisé au cyan. La longue descente se négocie à l’entrée.',
      reverse:true, grip:.91, conditions:{sky:['#071c28','#24535e','#a6f8eb'], fog:'#284758', lamps:'cyan', accent:'#68e9e2'}}
  ],
  [
    {id:'controle-brume', name:'Brouillard bas', cue:'La pluie s’arrête. Le sol reste humide et les portiques n’apparaissent qu’au dernier moment.',
      grip:.85, conditions:{...fog, wet:true, rain:0, sky:['#1b2629','#485653','#d7d9bb'], fog:'#59635b', lamps:'amber', accent:'#ead69a'}},
    {id:'controle-deluge', name:'Déluge à rebours', cue:'L’échangeur se prend dans l’autre sens, sous une pluie dense. Freinez avant la première chicane.',
      reverse:true, grip:.68, conditions:{wet:true, rain:1.55, fogDensity:.009, view:348, sky:['#111626','#2d354d','#8898d0'], fog:'#333a54', lamps:'cyan', accent:'#879dff'}}
  ],
  [
    {id:'swagistan-aube', name:'Première lueur', cue:'La crête se détache dans le rose du matin. Le premier virage est plus lisible, la plongée reste rapide.',
      conditions:{dawn:true, sky:['#585577','#d98470','#ffe1b3'], fog:'#8c6876', lamps:'cream', accent:'#ffc898'}},
    {id:'swagistan-crete', name:'Crête à rebours', cue:'La skyline passe de l’autre côté. L’ancienne descente se monte, puis la route plonge vers l’arrivée.',
      reverse:true, grip:.89, conditions:{...fog, sky:['#100d27','#514160','#e8a7ee'], fog:'#4e3e5b', lamps:'pink', accent:'#f0a1dd'}}
  ]
];

export function variantOpen(index, id, progress) {
  if (!Number.isInteger(index) || index < 0 || index >= variants.length || index > progress.unlocked) return false;
  if (!id) return true;
  const pair = variants[index];
  if (!pair || !progress.finished[index]) return false;
  if (id === pair[0].id) return true;
  const first = progress.variants[pair[0].id];
  return id === pair[1].id && Boolean(first && (first.clean || progress.posters[index]));
}

export function variantHint(index, slot, progress) {
  if (!progress.finished[index]) return 'Terminer le circuit de base.';
  const first = variants[index][0];
  if (slot === 1 && !progress.variants[first.id]) return 'Terminer « ' + first.name + ' ».';
  return 'Repérer la pancarte FLD ou terminer « ' + first.name + ' » sans pénalité en course.';
}

export function configureVariant(config, variant) {
  if (!variant) return config;
  const {conditions, reverse, grip = config.grip} = variant;
  const themed = {...config, grip, conditions, reverse:Boolean(reverse), variant:variant.id,
    fog:conditions.fog, accent:conditions.accent};
  if (!reverse) return themed;
  const node = i => (config.points.length - i) % config.points.length;
  const range = ([a,b]) => [node(b),node(a)];
  const {poster} = config;
  const labelForReverse = label => config.tunnel ? ({SORTIE:'OMERTA',OMERTA:'SORTIE'}[label] ?? label) : label;
  return {...themed, points:[config.points[0],...config.points.slice(1).reverse()],
    turns:config.turns.map(turn => ({...turn, apex:node(turn.apex)})).sort((a,b) => a.apex-b.apex),
    passes:config.passes.map(range),
    tunnel:config.tunnel && range(config.tunnel),
    structures:config.structures.map(([i,label,color]) => [node(i),labelForReverse(label),color]),
    chase:config.chase.map(node),
    poster:{...poster,node:node(poster.node), offset:-poster.offset, side:-poster.side}
  };
}
