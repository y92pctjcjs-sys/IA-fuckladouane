// Géologie fixe en arrière-plan, aiguilles et portiques en mètres sur la route.
const cache=new WeakMap();
const noise=n=>Math.sin(77*n+11)*.5+.5;
function face(g,color,...p){
  g.fillStyle=color;g.beginPath();g.moveTo(p[0],p[1]);
  for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);
  g.closePath();g.fill();
}
function rect(g,c,x,y,w,h){g.fillStyle=c;g.fillRect(x,y,w,h)}
function disc(g,c,x,y,r){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
function spire(g,x,y,w,h,body,shade,rim){
  g.save();g.translate(x,y);g.scale(w,h);
  face(g,body,-1,0,-.54,-.27,-.45,-.66,-.32,-.69,-.29,-.99,.23,-1,.29,-.91,.37,-.91,.46,-.41,.84,-.13,1,0);
  face(g,shade,-1,0,-.54,-.27,-.45,-.66,-.32,-.69,-.29,-.99,.04,-1,-.01,-.73,.11,-.72,.05,-.36,.27,-.21,.38,0);
  face(g,rim,.18,-1,.23,-1,.29,-.91,.37,-.91,.46,-.41,.34,-.53,.27,-.88);
  for(let i=0;i<8;i++){
    const t=-.2-.058*i;
    face(g,'#1b101c38',-.49,t,.43,t-.015,.23,t+.011,-.44,t+.019);
  }
  g.restore();
}
export function backdrop(canvas,w,h){
  const old=cache.get(canvas);
  if(old?.width===canvas.width&&old.height===canvas.height)return old;
  const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;
  const g=c.getContext('2d');g.scale(c.width/w,c.height/h);
  const y=.4*h,u=Math.min(w,h*.8),cx=w*.46,cy=y-.145*u,r=.115*u;
  const sky=g.createLinearGradient(0,0,0,h);
  for(const [t,col] of [[0,'#1c1028'],[.19,'#9b3024'],[.32,'#ff912a'],[.4,'#ffe19b'],[.401,'#de7231'],[.5,'#863726'],[.72,'#240f18']])sky.addColorStop(t,col);
  rect(g,sky,0,0,w,h);
  const corona=g.createRadialGradient(cx,cy,r*.96,cx,cy,r*2.7);
  for(const [t,col] of [[0,'#fffced'],[.06,'#ffed8b'],[.33,'#ffb742b0'],[1,'#ff7b1300']])corona.addColorStop(t,col);
  disc(g,corona,cx,cy,r*2.7);disc(g,'#fff7c0',cx,cy,r*1.03);disc(g,'#281522',cx+.016*r,cy-.024*r,r);
  for(let i=0;i<100;i++){
    const x=(noise(i)-.23)*w,z=y-u*.19*noise(i*17);
    face(g,'#ffbe5a22',x,z,x+u*.44,z-u*.005,x+u*.22,z+u*.003);
  }
  for(let j=0;j<3;j++){
    const col=['#c95a2e','#913324','#531e1f'][j];
    for(let i=0;i<22;i++){
      const p=i/21;
      spire(g,w*p,y+u*.01*j,w*(.04+.095*noise(i+9*j)),u*(.015+.25*Math.abs(p-.47)*noise(i*14+j)),col,col,'#ff993b');
    }
  }
  spire(g,.11*w,y+.03*u,.23*w,.275*u,'#8e311c','#441622','#ff9e38');
  spire(g,.18*w,y+.03*u,.07*w,.23*u,'#792219','#2c131e','#ffd068');
  spire(g,.88*w,y+.04*u,-.24*w,.215*u,'#702823','#301320','#ffad45');
  for(let i=0;i<180;i++){
    const x=(noise(i*3)-.1)*w,z=y+u*(noise(i*41)**3*.37-.02);
    face(g,'#ffab4922',x,z,x+u*.33,z-u*.015,x+u*.21,z-u*.004);
  }
  cache.set(canvas,c);return c;
}
export function landmark(g,x,y,k,dir,s){
  if(s>=1700&&s<=2010)return;
  g.save();g.translate(x,y);g.scale(dir*k,k);
  if(s%96===0){
    face(g,'#1f121e',-5,0,-3,-18,-.8,-20,.4,0);
    face(g,'#c6491e',-.8,-20,.4,-19,1,0,.4,0);
    rect(g,'#ffdf78',-2.7,-16,1.6,.24);
    for(let i=0;i<4;i++)rect(g,'#ff6926',-2.7,-15+i*.39,1.6,.12);
  }else{
    spire(g,-4,0,5,7+14*noise(s+dir),'#83241c','#341320','#ff9232');
    spire(g,-.7,0,1.8,2+6*noise(s*19),'#521922','#24101a','#b74619');
  }
  g.restore();
}
// The ceiling clears both the ramp and the highest ballistic flight.
export function tunnel(g,a,b,s){
  if(s<1700||s>2010)return;
  const h=12,ay=a.y-h*a.k,by=b.y-h*b.k,l=a.width*a.k,r=b.width*b.k;
  face(g,s%16===0?'#693323':'#1c1020',a.x-l,ay,a.x+l,ay,b.x+r,by,b.x-r,by);
  for(const d of [-1,1]){
    const x=a.x+d*l,z=b.x+d*r;
    face(g,s%16===0?'#452028':'#211320',x,a.y,x,ay,z,by,z,b.y);
    face(g,s%8===0?'#fff092':'#de4618',x,a.y-a.k*2.3,x,a.y-a.k*2.6,z,b.y-b.k*2.6,z,b.y-b.k*2.3);
    if(s%16===0)rect(g,'#ffda7e',a.x+d*l*.68-a.k*.72,ay,1.44*a.k,.19*a.k);
  }
}
