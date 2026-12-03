import {sampleNoise} from './art-materials.js';

export function floodlight(props,s,x,hue) {
  props.block('base',s,x,.48,.92,.95,.8);
  props.block('metal',s,x,5.25,.25,10.5,.25);
  props.block('metal',s,x,10.4,2.95,.36,.33);
  for (let i=-2;i<=2;i++) {
    props.block('base',s-.08,x+i*.53,10.15,.42,.3,.38);
    props.block(hue,s-.25,x+i*.53,10.125,.34,.19,.04);
  }
}

export function pitLane(props,s,width,concrete,doors,hue) {
  const near = -width-3.1, x = near-5.7;
  props.block(concrete,s,x,1.86,11.3,3.8,9.98);
  props.block('base',s,x,4.0,12.15,.5,10.04);
  props.block('metal',s,near-.75,4.65,.32,1.6,10.06);
  props.block('rib',s,near-.65,5.7,.14,.12,10.06);
  props.block('base',s,near-2.8,5.85,7.15,.21,10.06);
  props.block('base',s,near-2.3,6.35,7,.13,10.08,0,false,.085);
  props.beam('metal',s+4.82,[near-6.5,4.23],[near-.81,5.83],.16,.22);
  props.beam('metal',s+4.82,[near-2.6,4.23],[near-5.10,5.78],.13,.22);
  props.block('rib',s+4.83,near-5.75,4.9,.18,2,.19);
  for (let bay=-1;bay<=1;bay++) {
    const z = s+bay*3.23;
    props.block(doors,z,near,1.73,.19,2.9,2.86);
    props.block('base',z,near+.19,3.25,.43,.34,3.19);
    props.block(hue,z,near+.41,3.16,.17,.10,2.36);
    props.block('metal',z+1.53,near+.11,1.8,.22,3.3,.16);
    for (let row=0;row<3;row++) {
      props.block('standSeat',z,near-1.6-row*.95,4.35+row*.34,.57,.39,2.54);
      props.block('backSeat',z,near-1.75-row*.95,4.57+row*.34,.19,.4,2.56);
    }
  }
}

export function tunnelRing(props,detail,s,width,weather,steel) {
  const accent = weather.lamps ?? 'violet';
  const blackout = weather.blackout;
  const wall = width+.45;
  for (const side of [-1,1]) {
    const x = side*wall;
    props.block(steel,s,x,2.76,.36,5.56,1.05);
    props.beam('rib',s,[x,4.69],[side*(width-1.35),6.32],.24,.75);
    props.block('base',s,x-side*.21,.48,.20,.81,4.4);
    props.block(blackout ? 'red' : accent,s,x-side*.31,blackout ? .55 : 1.14,.11,.14,blackout ? 1.38 : 10.1);
    detail.block('metal',s,x-side*.25,4.0,.22,.21,10.8);
    detail.block('rib',s,x-side*.26,4.33,.16,.12,10.8);
    if (!blackout) props.block(side === -1 ? 'pink' : accent,s,x-side*.95,6.06,.57,.10,.55);
  }
  props.block(steel,s,0,6.37,2*width-.8,.29,.88);
  detail.block('base',s,0,6.20,2.6,.38,1.35);
  for (let slat=-2;slat<=2;slat++) {
    detail.block('rib',s+slat*.19,0,5.985,2.43,.07,.07);
  }
}

export function customsIslands(props,s,width,concrete,glass,hue) {
  for (const side of [-1,1]) {
    const x = side*(width+2.55);
    props.block(concrete,s+8,x,.36,3.3,.74,20);
    props.block('base',s+8,x,1.62,2.22,2.35,4.85);
    props.block('base',s+8,x,3.28,3.08,.38,6.01);
    props.block(glass,s+8,x-side*1.15,2.48,.06,1.05,3.62);
    props.block(glass,s+5.52,x,2.48,1.86,.97,.06);
    props.block(hue,s+5.28,x,3.06,2.45,.12,.12);
    props.block('red',s+1.45,x,1.06,.26,.23,.27);
    props.block('base',s+1.45,x,.67,.15,.8,.15);
    for (let k=0;k<4;k++) {
      props.block(k%2 ? 'base' : 'amber',s+1.4+k*.85,x-side*(1.3-k*.44),.59,.48,.45,.44,.3);
    }
  }
  props.block('metal',s+9,0,6.93,2*width+6,.43,.34);
  props.block('base',s+9,0,7.77,2*width+6,.22,.28);
  for (let i=-3;i<3;i++) props.beam('rib',s+9,[i*width/3,6.96],[(i+.81)*width/3,7.77],.12,.24);
}

export function cliff(props,detail,s,width,side,seed) {
  const n = sampleNoise(seed,41), x = side*(width+16+n*11), height = 7+sampleNoise(seed,61)*12;
  props.rock(s,x,height*.14,11+n*8,height,13+n*5,n*4);
  detail.rock(s+6,x+side*2,1.4,6,6,8,n*7);
  detail.rock(s-6,x-side*2,1.7,4.4,4.5,5,n*11);
}
