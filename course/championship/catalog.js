export const stages = [
  {title:'Circuit 89', cue:'Deux grandes lignes droites. Travaillez le sillage et les freinages aux panneaux 100 et 50.', load:() => import('./tracks/circuit-89.js')},
  {title:'Omerta Souterrain', cue:'Sous les lampes violettes, préparez les virages aveugles avant de les voir.', load:() => import('./tracks/omerta.js')},
  {title:'Contrôle Fantôme', cue:'Sous la pluie, suivez les feux arrière et terminez vos dépassements avant les portiques.', load:() => import('./tracks/controle.js')},
  {title:'Swagistan après minuit', cue:'Délestez la direction à la crête et préparez le dernier freinage face à la ville.', load:() => import('./tracks/swagistan.js')}
];
