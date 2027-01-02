// Canyon • continuous ribbon. s is the longitudinal projection in metres.
// Join straight tangents with a raised cosine of lateral acceleration.
// Curvature is zero at both seams, with no phantom counter-turn in between.
const pi=Math.PI;
const bends=[];
let last=0,x0=0,slope=-.15;
function bend(centre,halfSpan,out,grip){
  const x=x0+(centre-last)*slope;
  const delta=out-slope;
  bends.push({centre,halfSpan,x,delta,incoming:slope,grip});
  last=centre;x0=x;slope=out;
}
bend(360,102,.52,.99);
bend(850,94,-.64,.96);
bend(1350,56,0,.98);
bend(2430,80,-.53,.99);
bend(2870,96,.58,.96);
bend(3310,82,-.32,.97);

const finish=3600;
// Smooth grade transitions at the foot and summit. Keep the existing
// jump's entire launch and landing envelope level, including at full boost.
function hill(s){
  if(s<0||s>=finish)return [0,0];
  const up=s<1650;
  if(!up&&s<=2140)return [151,0];
  const distance=up?s:finish-s,run=up?1650:finish-2140;
  const edge=290,grade=151/(run-edge);
  const a=Math.min(distance,run-distance);
  if(a>=edge)return [(distance-edge/2)*grade,up?grade:-grade];
  const height=.5*grade*(a-edge/pi*Math.sin(pi*a/edge));
  return [distance<run/2?height:151-height,(up?1:-1)*.5*grade*(1-Math.cos(pi*a/edge))];
}

function sample(s){
  let x=x0+(s-last)*slope,dx=slope,ddx=0,grip=1;
  for(const b of bends){
    const d=s-b.centre,h=b.halfSpan;
    if(d>h)continue;
    x=b.x+d*b.incoming;dx=b.incoming;
    if(d> -h){
      const u=d/h,c=1+Math.cos(pi*u);
      x+=b.delta*h*((1+u)**2/4-c/(2*pi*pi));
      dx+=.5*b.delta*(1+u+Math.sin(pi*u)/pi);
      ddx=b.delta*c/(2*h);
      grip+=(b.grip-1)*c*.5;
    }
    break;
  }
  const [y,dy]=hill(s),horizontal=Math.sqrt(1+dx*dx);
  return {x,y,dy,grade:dy/horizontal,width:8.6,k:ddx/horizontal**3,grip,scale:Math.sqrt(1+dx*dx+dy*dy)};
}

// Derive driving advice from the actual tightest point, which need
// not coincide with the midpoint for asymmetrical approach angles.
const cues=bends.map(({centre,halfSpan,grip})=>{
  let k=0;
  for(let d=-halfSpan;d<=halfSpan;d++){
    const v=sample(centre+d).k;
    if(Math.abs(v)>Math.abs(k))k=v;
  }
  return Object.freeze({start:centre-halfSpan*.5,end:centre+halfSpan*.5,k,grip});
});

// The HUD reports distance travelled along the road, not the projection
// used by the renderer. Integrate once per metre at module load.
const distances=new Float64Array(finish+1);
for(let s=1;s<=finish;s++)distances[s]=distances[s-1]+sample(s-.5).scale;
function distanceAt(s){
  if(s<=0)return 0;
  if(s>=finish)return distances[finish];
  const i=Math.floor(s);
  return distances[i]+(distances[i+1]-distances[i])*(s-i);
}
const zones=['PIED DU COL','ASCENSION','SOMMET','DESCENTE','DÉFILÉ'];
export const climb={
  id:'climb',title:'CANYON • ASCENSION',end:'POSTE 89',finish,forks:[],names:[],hints:[],
  sample,turns:()=>cues,distanceAt,length:distances[finish],zones,
  zone:s=>zones[s<280?0:s<1560?1:s<2140?2:s<3000?3:4],
  traffic:()=>[[200,-3.45,17],[515,3.55,20],[970,0,17],[1420,3.5,19],[2050,-3.45,15]]
    .map(([s,x,speed])=>({type:'truck',s,x,speed,picks:[]}))
};
