import {opponent} from './duel.js';
import {drawGap} from './gap.js';
import {drawSpin} from './spin-view.js';
import {gate} from './declaration.js';
import {rampHeight} from './ramp.js';
import * as desert from './canyon-view.js';
import {readers} from './routes.js';

// The strip renderer works in road metres and CSS pixels. All scenery is
// indexed by chainage so that it stays put when the simulation is paused.
const sin=Math.sin, cos=Math.cos, clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function poly(g,c,...xy){
  g.fillStyle=c; g.beginPath(); g.moveTo(xy[0],xy[1]);
  for(let i=2;i<xy.length;i+=2)g.lineTo(xy[i],xy[i+1]);
  g.closePath(); g.fill();
}
function box(g,c,x,y,w,h){g.fillStyle=c;g.fillRect(x,y,w,h);}
function oval(g,c,x,y,w,h){
  g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();
}
function fade(g,y,z,...colors){
  const a=g.createLinearGradient(0,y,0,z);
  colors.forEach((c,i)=>a.addColorStop(i/(colors.length-1),c));
  return a;
}
function crane(g,x,y,k){
  g.save();g.translate(x,y);g.scale(k,k);
  const c='#151836';
  for(let d of [-1,1]){
    poly(g,c,0,-59,d*6,-59,d*18,0,d*11,0);
    poly(g,c,0,-91,d*2,-90,d*39,-62,d*38,-62);
  }
  box(g,c,-2,-92,5,45);box(g,c,-24,-64,93,4);box(g,c,-20,-62,26,10);
  box(g,c,51,-64,1,25);box(g,c,45,-40,14,7);
  box(g,'#ff4534',-2,-94,4,3);
  g.restore();
}
const skies=new WeakMap();
function backdrop(canvas,w,h){
  const cached=skies.get(canvas);
  if(cached?.width===canvas.width&&cached.height===canvas.height)return cached;
  const b=document.createElement('canvas');b.width=canvas.width;b.height=canvas.height;
  const g=b.getContext('2d');g.scale(b.width/w,b.height/h);
  const y=h*.4,u=Math.min(w,h*.75);
  box(g,fade(g,0,y,'#03071b','#141a43','#493e83','#c26c99','#ffaf74'),0,0,w,y+1);
  for(let i=1;i<72;i++)box(g,'#dddafa88',w*(1+sin(i*41))*.5,y*(.37+.31*cos(i*24)),1,1);
  const x=w*.66,yy=y-h*.063;
  const glow=g.createRadialGradient(x,yy,0,x,yy,u*.54);
  glow.addColorStop(0,'#ffac72bb');glow.addColorStop(1,'#ff773200');
  box(g,glow,0,0,w,y);
  oval(g,'#ffdda6',x,yy,.074*u,.074*u);
  for(let i=1;i<34;i++){
    const a=sin(i*37)*w*.55+w*.5,j=y*(.68+.26*Math.abs(cos(i*3)));
    poly(g,'#e5809766',a,j,a+u*.36,j-1,a+.16*u,j+u*.007);
  }
  box(g,fade(g,y,h*.65,'#ef8a80','#493c6c','#1b1638','#07091d'),0,y,w,h);
  for(let i=0;i<140;i++){
    const q=(i/140)**2;
    box(g,i%3?'#1e193555':'#ffa78855',w*(.5+.54*cos(i*19)),y+q*h*.22,u*(.01+.32*q),.6+q);
  }
  for(let j=0;j<3;j++){
    g.fillStyle=['#a06185','#674977','#392e59'][j];g.beginPath();g.moveTo(0,y);
    for(let i=0;i<=120;i++){
      const p=i/120;
      g.lineTo(p*w,y-h*(.012+.02*sin(i*.13+j)+.005*cos(i*.68)+.12*Math.abs(p-.62))/(j+1));
    }
    g.lineTo(w,y);g.fill();
  }
  for(let i=0;i<52;i++){
    const a=w*i/52,t=(.015+.044*(1+cos(21*i))**2/4)*h;
    if(i>22&&i<39)continue;
    box(g,'#211e43',a,y-t,w/44,t);
    for(let j=3;j<t;j+=5)box(g,j%2?'#ff9572':'#9085ca',a+1,y-j,w/110,1);
  }
  crane(g,.17*w,y,u*.0031);g.save();g.translate(w,0);g.scale(-1,1);crane(g,.16*w,y,u*.0016);g.restore();
  skies.set(canvas,b);return b;
}
function palm(g,x,y,k,dir){
  g.save();g.translate(x,y);g.scale(dir*k,k);
  const c='#090e26';
  poly(g,c,-.27,0,.24,0,.8,-5,.28,-9,.45,-5);
  g.translate(.28,-9);
  for(let i=0;i<9;i++){
    g.save();g.rotate(i*.68-.6);
    const l=2.7+.9*sin(i*35);
    poly(g,c,0,0,l*.32,-.53,l*.75,-.34,l,.55,l*.71,.04,l*.64,.21,l*.61,-.04,l*.45,.09,l*.43,-.11,l*.3,.16);
    g.restore();
  }
  g.restore();
}
function vehicle(g,x,y,k,type,r){
  g.save();g.translate(x,y);g.scale(k,k);
  oval(g,'#050411bb',0,0,1.42,.19);
  if(type==='truck'){
    box(g,'#070817',-1.15,-3.35,2.3,3.28);
    box(g,'#863753',-1.1,-3.31,2.2,2.65);
    for(let i=-1;i<1;i+=.22)box(g,'#542847',i,-3.3,.07,2.62);
    box(g,'#ffc397',-1.12,-3.35,2.24,.05);box(g,'#271931',-.05,-3.32,.1,2.66);
    for(let d of [-1,1]){
      box(g,'#ff4332',d*.94-.13,-.54,.26,.18);box(g,'#090819',d*.84-.23,-.27,.46,.27);
    }
    g.restore();return;
  }
  const series=type==='player'?r.series:0;
  if(series)g.scale([1,.96,1.04,1.08][series],[1,1.08,1.05,.90][series]);
  const cop=type==='cop',boost=!cop&&r.boosting,turn=cop?0:clamp(r.yaw||0,-.52,.52);
  if(boost){
    for(let d of [-1,1]){
      const x=d*.69;
      poly(g,fade(g,-.24,1.25,'#efffff','#63ebffbb','#3961ff00'),x-.13,-.24,x+.13,-.24,x+.27,1.25,x-.24,1.25);
    }
  }
  if(!cop){
    g.translate(-turn*.45,0);
    g.transform(1,.06*turn,-turn*.8,1,0,0);
    if(!r.reduced&&Math.abs(turn)>.08)for(let i=0;i<10;i++){
      const t=(r.time*2+i*.1)%1;
      g.globalAlpha=(1-t)*.34;
      oval(g,'#a69bdb',(i%2?1:-1)*(.9+t*.55),-.06+.42*t,.12+.5*t,.07+.22*t);
    }
    g.globalAlpha=1;
  }
  for(let d of [-1,1])box(g,'#050513',d*.88-.18,-.56,.36,.57);
  const edge=cop?'#fbf8ff':r.paint||'#c6c7ff';
  poly(g,edge,-.98,-.77,-.67,-1.23,-.53,-1.29,.53,-1.29,.67,-1.23,.98,-.77);
  poly(g,fade(g,-1.26,-.77,'#211d44','#543158','#110d21'),-.84,-.81,-.6,-1.21,.6,-1.21,.84,-.81);
  poly(g,'#bb84a855',-.6,-1.2,.57,-1.2,-.68,-1.05);
  for(let i=0;i<4;i++)box(g,'#130e24',-.73,-.99+i*.05,1.46,.027);
  poly(g,fade(g,-.91,-.12,edge,cop?'#eef0ff':'#636296','#2c2747','#090a1b'),-1,-.15,-1.11,-.74,-.93,-.9,.93,-.9,1.11,-.74,1,-.15);
  poly(g,'#070918',-1.09,-.73,1.09,-.73,.91,-.46,-.91,-.46);
  poly(g,'#060718',-.95,-.14,-.5,-.35,.5,-.35,.95,-.14);
  for(let d of [-1,1]){
    box(g,'#09081a',d*.88-.04,-1.01,.08,.23);
    box(g,'#151326',1.09*d-.1,-.98,.2,.08);
    oval(g,'#79789b',d*.69,-.225,.125,.082);
    oval(g,boost?'#edffff':'#040416',d*.69,-.225,.102,.062);
    if(cop)box(g,(r.reduced?0:r.time*9|0)%2===(d>0?1:0)?'#56dfff':'#ff203c',d*.25-.24,-1.41,.48,.12);
  }
  if(series===1){
    box(g,edge,-.81,-.94,1.62,.055);
  }else if(series===2){
    for(const d of [-1,1])box(g,edge,d*.46-.09,-.90,.18,.18);
    box(g,'#12162e',-.6,-1.34,1.2,.09);
  }else if(series===3){
    for(const d of [-1,1])poly(g,edge,d*1.14,-1.19,d*.82,-1.11,d*.70,-.83,d*.78,-.84);
    box(g,edge,-1.14,-1.2,2.28,.05);
  }else if(!cop){
    box(g,'#09081a',-1.15,-1.04,2.3,.081);
    box(g,'#d7c0fd',-1.15,-1.045,2.3,.018);
  }
  for(let i=-3;i<=3;i++)box(g,'#383555',i*.11,-.25,.025,.12);
  box(g,'#ece8ff',-.215,-.46,.43,.148);
  if(!cop){g.save();g.scale(.01,.01);g.font='bold 12px monospace';g.textAlign='center';g.fillStyle='#141127';g.fillText(['89','E / B','D89','XII'][series||0],0,-34);g.restore();}
  const light=boost?'#52efff':'#ff113a';
  box(g,light,-1,-.651,2,.034);
  for(let d of [-1,1]){
    const x=d*.78;
    if(series===3){
      for(const j of [0,1,2])box(g,light,x+d*j*.11-.14*d,-.73,.056,.21);
    }else if(series===1){
      for(const j of [0,1])oval(g,light,x+d*(j-.5)*.24,-.63,.092,.092);
    }else{
      box(g,light,x-.245,-.68,.49,.108);
      box(g,'#fff9e8',x-.227,-.651,.454,.034);
    }
    const glow=g.createRadialGradient(x,-.61,0,x,-.61,.48);
    glow.addColorStop(0,light+'bb');glow.addColorStop(1,light+'00');
    box(g,glow,x-.5,-1.11,1,1);
  }
  g.restore();
}
function strip(g,a,b,s,side){
  const A=a.k*a.width,B=b.k*b.width;
  function paint(c,l,h,z=0){
    poly(g,c,a.x+A*l,a.y-z*a.k,a.x+A*h,a.y-z*a.k,b.x+B*h,b.y-z*b.k,b.x+B*l,b.y-z*b.k);
  }
  paint(a.grip<.98?'#253356':s%8===0?'#25243e':'#22223c',-1,1);
  const c=s%16<8?'#d8cddf':'#e36654';
  for(let d of [-1,1]){
    if(((s%12)+12)%12<6)paint('#9c98b7',d*.32,d*.34);
    if(side&&d!==side)continue;
    paint('#121025',d*.925,d);paint('#ece7ff',d*.92,d*.939);
    poly(g,'#100d23',a.x+d*A,a.y,a.x+d*A,a.y-.77*a.k,b.x+d*B,b.y-.77*b.k,b.x+d*B,b.y);
    paint(c,d,d*1.04,.77);
    if(s%16===0)box(g,'#ffc075',a.x+d*A-.09*a.k,a.y-.98*a.k,.18*a.k,.18*a.k);
  }
}
export function draw(canvas,r){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const dpr=Math.min(2,window.devicePixelRatio||1,1600/Math.max(w,h));
  const W=Math.round(w*dpr),H=Math.round(h*dpr);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
  const g=canvas.getContext('2d'),mid=w/2, horizon=h*.4;
  g.setTransform(W/w,0,0,H/h,0,0);
  const {sample,forks,finish}=r.route;
  g.drawImage((r.canyon?desert.backdrop:backdrop)(canvas,w,h),0,0,w,h);
  if(r.blackout){
    box(g,fade(g,0,h*.56,'#060720','#2a1540','#10102a'),0,0,w,h);
    for(let i=0;i<80;i++)box(g,'#fefaff',w*(1+sin(i*27))*.5,h*(.18+.16*cos(i*19)),1,1);
    g.fillStyle='#ff5379';g.font='bold 11px monospace';g.textAlign='center';
    g.fillText('404 / SOLEIL SAISI',mid,h*.32);
  }
  const ghost=opponent(r);
  const p=r.picks,here=sample(r.s,p),ahead=sample(r.s+13,p);
  const theta=(ahead.x-here.x)/13,tilt=(ahead.y-here.y)/13;
  const F=Math.min(h*.66,w*1.27)*(r.boosting&&!r.reduced?.91:1), z=F/Math.min(h*.081,w*.174);
  const elevation=r.height||0;
  // Follow most of the climb, keeping the landing line in the lower half.
  const height=h*.27*z/F+elevation*.84;
  const bend=r.climb&&r.route.turns().find(t=>t.end>r.s);
  const pitchOffset=r.reduced?0:(r.pitch||0)*F*.24;
  const project=(s,route)=>{
    const a=sample(s,route),t=s-r.s,k=F/(t+z);
    return {...a,x:mid+(a.x-here.x-r.x*.82-theta*t)*k,y:horizon+pitchOffset+(height+here.y-a.y+tilt*t)*k,k};
  };
  g.save();
  if(r.impact&&!r.reduced)g.translate(sin(125*r.time)*3*r.impact,cos(96*r.time)*4*r.impact);
  const other=p.map(v=>v===1?0:1),base=Math.floor(r.s/2)*2;
  let b=project(base+304,p);
  for(let s=base+302;s>=base-4;s-=2){
    if(s-r.s+z<=.2)break;
    const a=project(s,p),i=forks.findIndex(f=>s>f&&s<f+500),split=i>=0;
    const c=split?project(s,other):a, separated=Math.abs(c.x-a.x)>a.k*14;
    const side=p[i]===1?1:-1;
    if(split){
      // On stacked roads only draw the alternate surface outside the
      // active road silhouette. The elevated deck must not hide our lane.
      const next=project(s+2,other);
      if(r.canyon&&!separated){
        const edge=a.x-side*a.width*a.k;
        g.save();g.beginPath();g.rect(side>0?0:edge,0,side>0?Math.max(0,edge):Math.max(0,w-edge),h);g.clip();
        strip(g,c,next,s,-side);g.restore();
      }else strip(g,c,next,s,separated?0:-side);
    }
    strip(g,a,b,s,split&&!separated?side:0);
    if(r.climb)drawGap(g,a,b,s);
    if(bend&&s%16===0&&s>bend.start-58&&s<bend.end){
      const d=Math.sign(bend.k), x=a.x-d*(a.width-.35)*a.k;
      g.save();g.translate(x,a.y-a.k*1.65);g.scale(a.k*d,a.k);
      box(g,'#0c0d23',-1,-.82,2,1.64);
      poly(g,'#ecff4b',-.7,-.66,-.05,-.66,.68,0,-.05,.66,-.7,.66,.02,0);
      g.restore();
    }
    if(r.canyon&&p[1]===0)desert.tunnel(g,a,b,s);
    if(s%24===0){
      for(const d of [-1,1]){
        const v=side===d?a:c;
        const x=v.x+d*(v.width+1)*v.k;
        if(x<-5*v.k||x>w+5*v.k)continue;
        if(r.canyon){
          if(r.climb&&s%48!==0)continue;
          desert.landmark(g,x+d*v.k*1.7,v.y,v.k,-d,s);
        }else if(s%72===0){
          box(g,'#110f29',x,v.y-7*v.k,.12*v.k,7*v.k);
          box(g,'#ffb981',x,v.y-7*v.k,-d*1.4*v.k,.13*v.k);
        }else if(v.y===a.y||separated){
          palm(g,x+d*v.k*1.7,v.y,v.k*(s>1100?1.32:.86),-d);
        }
      }
    }
    if(r.canyon&&split&&p[i]===readers[i].branch){
      const post=readers[i],x=a.x+3.4*post.lane*a.k;
      if(s>post.s-32&&s<=post.s&&s%6===0){
        const y=a.y,scale=a.k;
        poly(g,'#e6ff60',x-scale,y,x,y-scale*.35,x+scale,y,x,y-scale*.17);
      }
      if(s===post.s&&s>=r.s){
        g.save();g.translate(x,a.y);g.scale(a.k/40,a.k/40);
        for(const d of [-1,1])box(g,'#e6ff60',d*56-3,-158,6,158);
        box(g,'#e6ff60',-59,-182,118,32);
        g.fillStyle='#061127';g.font='900 22px sans-serif';g.textAlign='center';g.fillText('VISA 0'+(i+1),0,-158);
        g.restore();
      }
    }
    if(!r.canyon&&s===gate&&s>r.s-1){
      g.save();g.translate(a.x-3.4*a.k,a.y);g.scale(a.k/40,a.k/40);
      box(g,'#0c0c19',-150,-227,12,227);
      box(g,'#081225',-150,-228,248,78);
      box(g,r.lane===-1?'#e6ff60':'#93f5ff',-145,-223,238,68);
      g.fillStyle='#071122';g.font='900 23px sans-serif';g.textAlign='center';
      g.fillText('RIEN À',-25,-196);g.fillText('DÉCLARER',-25,-166);
      g.restore();
    }
    if(r.form&&r.form.s>=s&&r.form.s<s+2){
      const f=r.form,v=project(f.s,f.picks);
      g.save();g.translate(v.x+f.x*v.k,v.y-(1.9+.35*sin(f.age*6))*v.k);
      g.scale(v.k/40,v.k/40);g.rotate(r.reduced?0:.24*sin(f.age*8));
      box(g,'#fffae5',-41,-62,82,124);
      box(g,'#09142b',-34,-54,68,12);
      for(let j=0;j<7;j++)box(g,'#192438',-34,-34+j*9,j%2?54:66,3);
      g.strokeStyle='#d53539';g.lineWidth=4;g.strokeRect(-25,29,53,21);
      g.restore();
    }
    if((!r.canyon||r.climb)&&s>=1840&&s<1890){
      const ay=a.y-rampHeight(s)*a.k,by=b.y-rampHeight(s+2)*b.k;
      const left=a.x-5.06*a.k,right=a.x-1.74*a.k;
      const l=b.x-5.06*b.k,u=b.x-1.74*b.k;
      poly(g,'#090e22',right,a.y,u,b.y,u,by,right,ay);
      poly(g,s%8===0?'#364663':'#182336',left,ay,right,ay,u,by,l,by);
      for(const d of [-5,-1.85])poly(g,'#baff36',a.x+d*a.k,ay,a.x+(d+.11)*a.k,ay,b.x+(d+.11)*b.k,by,b.x+d*b.k,by);
      if(s%6===0){
        const x=a.x-3.4*a.k;
        poly(g,'#e6ff60',x-a.k,ay,x,by,x+a.k,ay,x,by+(ay-by)*.46);
      }
    }
    if((!r.canyon||r.climb)&&s===1934&&s>r.s-1){
      g.save();g.translate(a.x-3.4*a.k,a.y);g.scale(a.k/40,a.k/40);
      box(g,'#0e122a',-66,-104,132,104);
      for(let j=0;j<4;j++)poly(g,'#ff553b',-65+j*32,-104,-50+j*32,-104,-65+j*32,-80,-80+j*32,-80);
      g.fillStyle='white';g.font='900 18px sans-serif';g.textAlign='center';g.fillText('SAISIE',0,-44);g.restore();
    }
    if((forks.includes(s)||s===finish)&&s>=r.s-1){
      const end=s===finish,idx=forks.indexOf(s);
      const names=end?[r.route.end]:r.route.names[idx];
      g.save();g.translate(a.x,a.y);g.scale(a.k/40,a.k/40);
      for(const d of [-1,1])box(g,'#0c0c1a',d*294-6,-241,12,241);
      box(g,'#0c0c1a',-300,-244,600,57);
      g.textAlign='center';g.font='900 29px sans-serif';
      names.forEach((name,j)=>{
        const x=end?0:j?144:-144,lit=end||(p[idx]??0)===j;
        box(g,lit?'#e6ff60':'#273254',x-138,-239,276,46);
        g.fillStyle=lit?'#06081a':'#ffffff';g.fillText(name,x,-205);
      });
      g.restore();
    }
    if(ghost&&ghost.s>=s&&ghost.s<s+2&&ghost.s>=r.s-1&&(ghost.s-r.s>2||Math.abs(ghost.x-r.x)>1.3)){
      const v=project(ghost.s,p),x=v.x+ghost.x*v.k,y=v.y-ghost.height*v.k;
      g.save();g.globalAlpha=.45;
      const pose={...ghost,series:r.series,paint:r.paint,reduced:true,time:r.time};
      if(ghost.spin)drawSpin(g,x,y,v.k,pose);
      else vehicle(g,x,y,v.k,'player',pose);
      g.fillStyle='#75ffff';g.textAlign='center';g.font='bold 11px Arial';g.fillText('J1',x,y-v.k*1.6);g.restore();
    }
    for(const car of r.cars){
      if(car.s<s||car.s>=s+2||car.s<r.s-2)continue;
      const v=project(car.s,car.picks??p);
      vehicle(g,v.x+car.x*v.k,v.y,v.k,car.type,r);
    }
    b=a;
  }
  if(r.boosting&&!r.reduced){
    for(let i=0;i<30;i++){
      const n=(r.time*1.75+i*.137)%1, q=(i%2?1:-1)*w, y=h*(.12+.59*cos(i));
      poly(g,'#8efaff77',mid+n*q,horizon+n*y,mid+(n+.21)*q,horizon+(n+.21)*y,mid+n*q+1,horizon+n*y+1);
    }
  }
  const carX=mid+r.x*.18*F/z;
  if(r.airborne)oval(g,'#06071ba0',carX,h*.67+elevation*.84*F/z,1.3*F/z,.21*F/z);
  const settle=r.reduced?0:Math.max(0,1-(r.time-r.landTime)*3);
  const wheels=h*.67-elevation*.16*F/z+pitchOffset+settle*5;
  g.save();
  if(r.phase==='WRECK'&&!r.reduced){
    const t=clamp(1-r.timer/.55,0,1);
    g.translate(carX,wheels);g.rotate(.26*sin(Math.PI*2*t));g.translate(-carX,-wheels);
    for(let i=0;i<30;i++){
      const side=i%2?1:-1, distance=w*(.1+.012*i)*t;
      const x=carX+side*(.8*F/z+distance),y=wheels-h*(.04+(.1+.018*(i%9))*t-.26*t*t);
      poly(g,i%3?'#ffe9a8':'#ff6231',x,y,x-side*w*.032,y+3,x,y+2);
    }
  }
  if(r.phase==='RECOVER'){
    g.globalAlpha=.58+.42*(1-r.timer/.58);
    const y=wheels-(1-r.timer/.58)*1.5*F/z;
    box(g,'#93f5ff',carX-1.28*F/z,y,2.56*F/z,3);
  }
  if(r.spin)drawSpin(g,carX,wheels,F/z,r);
  else vehicle(g,carX,wheels,F/z,'player',r);
  g.restore();
  if(r.rear){
    const x=mid+clamp(r.rear.x/7,-1,1)*w*.36,y=h*.68;
    const c=r.rear.type==='cop'?'#ff3656':'#ffeeb1';
    g.globalAlpha=clamp(1.3-r.rear.distance/40,.45,1);
    poly(g,'#0e071d',x-11,y-3,x+11,y-3,x,y+11);
    poly(g,c,x-8,y-2,x+8,y-2,x,y+8);g.globalAlpha=1;
  }
  if(r.impact&&!r.reduced)box(g,'rgba(255,87,54,'+(.21*r.impact)+')',0,0,w,h);
  g.restore();
}
