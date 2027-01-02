// The chase camera stays level. Project rigid chassis points around the yaw
// axis, exposing the actual flanks and nose as the rear swings out.
export function drawSpin(g,x,y,k,r){
  const {angle,progress}=r.spin;
  const s=Math.sin(angle),c=Math.cos(angle);
  const nose=c>0?-1:1,side=s>0?1:-1;
  g.save();g.translate(x,y);g.scale(k,k);
  function point([a,h,z]){
    const depth=2+z*c-a*s,scale=10/(10+depth);
    return [(a*c+z*s)*scale,(-h-depth*.125)*scale];
  }
  function face(col,...points){
    g.beginPath();
    for(const p of points)g.lineTo(...point(p));
    g.closePath();g.fillStyle=col;g.fill();
  }
  function disc(col,x,y,w,h){
    g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fillStyle=col;g.fill();
  }
  if(!r.airborne){
    disc('#050411ad',0,-.17,1.36+.59*Math.abs(s),.32);
    if(!r.reduced){
      for(let i=0;i<18;i++){
        const t=(r.time*1.6+i*.13)%1;
        g.globalAlpha=(1-t)*Math.sin(progress*Math.PI)*.48;
        disc('#bdc1e9',(i%2?1:-1)*(.84+t*1.35),.12*t,.12+.53*t,.06+.31*t);
      }
      g.globalAlpha=1;
    }
  }
  const paint=g.createLinearGradient(0,-1,0,0);
  for(const [t,col] of [[0,(r.paint||'#c6c7ff')],[.28,'#716ba4'],[.7,'#2c2747'],[1,'#090a1b']])paint.addColorStop(t,col);
  // Connecting deck, skirts and bumper.
  face('#837aa7',[-1,.84,-2],[1,.84,-2],[1,.84,2],[-1,.84,2]);
  const d=side;
  face(paint,[d,.84,-2],[d,.84,2],[d,.11,2],[d,.11,-2]);
  face('#120f2c',[d,.65,-1],[d,.53,.9],[d,.29,-.8]);
  face('#c0c6ff',[d,.23,-1.31],[d,.17,-1.31],[d,.18,1.31]);
  for(const z of [-1.34,1.34]){
    for(const [radius,col] of [[.42,'#080716'],[.31,'#646080'],[.27,'#131227'],[.11,'#e1d6ff']]){
      const ring=[];
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8;
        ring.push([d*1.02,.38+radius*Math.sin(a),z+radius*Math.cos(a)]);
      }
      face(col,...ring);
    }
  }
  const z=nose*2;
  // Tyre tread and undertray when viewed end-on.
  for(const a of [-1,1]){
    face('#060619',[a*.68,.48,z*.85],[a*1.03,.48,z*.85],[a*1.03,0,z*.85],[a*.68,0,z*.85]);
  }
  face(paint,[-1.01,.15,z],[-1.09,.73,z],[-.96,.86,z],[.96,.86,z],[1.09,.73,z],[1.01,.15,z]);
  face('#070918',[-1.07,.72,z],[1.07,.72,z],[.93,.44,z],[-.93,.44,z]);
  const lamp=nose<0?'#ff123a':'#76eeff';
  if(nose<0){
    face(lamp,[-1,.65,z],[1,.65,z],[1,.61,z],[-1,.61,z]);
    face('#0b0b1c',[-.88,.15,z],[-.44,.32,z],[.44,.32,z],[.88,.15,z]);
    for(const a of [-.69,.69]){
      const [px,py]=point([a,.23,z]);
      disc('#8383aa',px,py,.118*Math.abs(c),.075);
      disc('#050519',px,py,.092*Math.abs(c),.054);
    }
    face('#eee8ff',[-.2,.46,z],[.2,.46,z],[.2,.3,z],[-.2,.3,z]);
  }else face('#070918',[-.73,.38,z],[.73,.38,z],[.54,.18,z],[-.54,.18,z]);
  for(const a of [-1,1]){
    face(lamp,[a*1.02,.69,z],[a*.48,.66,z],[a*.53,.57,z],[a,.55,z]);
    const [px,py]=point([a*.76,.62,z]);
    const glow=g.createRadialGradient(px,py,0,px,py,.4);
    glow.addColorStop(0,lamp+'ba');glow.addColorStop(1,lamp+'00');
    disc(glow,px,py,.4,.4);
    face('#fff9eb',[a,.65,z],[a*.49,.63,z],[a*.54,.60,z],[a,.59,z]);
  }
  // Glass follows the rake of the roof pillars. The wing sits behind it.
  function wing(){
    for(const a of [-.87,.87])face('#19172b',[a,.82,-1.85],[a+.08,.82,-1.85],[a+.08,1.08,-1.85],[a,1.08,-1.85]);
    face('#100e24',[-1.15,.99,-1.9],[1.15,.99,-1.9],[1.15,1.08,-1.9],[-1.15,1.08,-1.9]);
    face('#d7c0fd',[-1.15,1.08,-1.9],[1.15,1.08,-1.9],[1.15,1.08,-1.7],[-1.15,1.08,-1.7]);
  }
  if(nose>0)wing();
  face('#262345',[d*.95,.84,-1.66],[d*.71,1.29,-.68],[d*.71,1.29,.34],[d*.95,.84,1.2]);
  face('#a7acdf',[d*.95,.84,-1.66],[d*.71,1.29,-.68],[d*.79,1.23,-.52]);
  face('#322345',[-.96,.84,nose<0?-1.66:1.2],[.96,.84,nose<0?-1.66:1.2],[.71,1.29,nose<0?-.68:.34],[-.71,1.29,nose<0?-.68:.34]);
  face((r.paint||'#c6c7ff'),[-.71,1.29,-.68],[.71,1.29,-.68],[.71,1.29,.34],[-.71,1.29,.34]);
  if(nose<0){
    for(let i=0;i<4;i++){
      const h=.88+i*.05,t=-1.57+i*.11;
      face('#130e24',[-.72,h,t],[.72,h,t],[.72,h+.025,t+.05],[-.72,h+.025,t+.05]);
    }
    wing();
  }
  g.restore();
}
