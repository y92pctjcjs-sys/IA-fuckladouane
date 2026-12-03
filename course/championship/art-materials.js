import * as T from '../vendor/three.module.min.js';

export function sampleNoise(x,y) {
  const bits = Math.imul(x + 131,374761393) ^ Math.imul(y + 17,668265263);
  return ((Math.imul(bits ^ (bits >>> 13),1274126177) >>> 0) % 65536) / 65535;
}

function asphaltTextures(own) {
  const size = 128, colors = new Uint8Array(size*size*4), rough = new Uint8Array(colors.length);
  function patches(x,y,step) {
    const count = size/step;
    const i = Math.floor(x/step), j = Math.floor(y/step);
    const a = i%count, b = (i+1)%count, c = j%count, d = (j+1)%count;
    const u = T.MathUtils.smoothstep(x/step-i,0,1), v = T.MathUtils.smoothstep(y/step-j,0,1);
    return T.MathUtils.lerp(T.MathUtils.lerp(sampleNoise(a,c),sampleNoise(b,c),u),
      T.MathUtils.lerp(sampleNoise(a,d),sampleNoise(b,d),u),v);
  }
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const n = sampleNoise(x,y);
    const patch = .68*patches(x,y,32)+.32*patches(x,y,16);
    const seam = Math.abs(Math.sin(x*Math.PI/64 + Math.sin(y*Math.PI/64)*.12)) < .023 && patch>.44;
    const grit = 42 + n*20 + patch*15 + (n>.95 ? 17 : 0) - (seam ? 11 : 0);
    const value = 125 + patch*74 + n*22;
    const i = (y*size+x)*4;
    colors.set([grit,grit*.99,grit*1.025,255],i);
    rough.set([value,value,value,255],i);
  }
  function texture(bytes,color) {
    const result = own(new T.DataTexture(bytes,size,size));
    result.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
    result.wrapS = result.wrapT = T.RepeatWrapping;
    result.magFilter = T.LinearFilter;
    result.minFilter = T.LinearMipmapLinearFilter;
    result.generateMipmaps = true;
    result.needsUpdate = true;
    return result;
  }
  return {map:texture(colors,true), roughnessMap:texture(rough,false)};
}

export function raceAsphalt(own,wet,damp = false) {
  return own(new T.MeshStandardMaterial({...asphaltTextures(own),
    color:wet ? '#8e9ba8' : '#a6a7ad', roughness:wet ? .71 : damp ? .82 : 1,
    metalness:wet ? .21 : damp ? .13 : .06, envMapIntensity:wet ? .40 : damp ? .33 : .25, side:T.DoubleSide}));
}

export function wetReflection(own) {
  const width = 32, height = 128, colors = new Uint8Array(width*height*4);
  for (let y=0;y<height;y++) {
    const along = y/(height-1);
    const streak = Math.sin(Math.PI*along)**1.9;
    const bands = .52 + .48*sampleNoise(7,y);
    for (let x=0;x<width;x++) {
      const cross = 2*x/(width-1)-1;
      const spread = .23 + .60*Math.sin(Math.PI*along);
      const edge = Math.max(0,1-Math.abs(cross)/spread);
      const alpha = streak * bands * edge**1.4 * (.70+.30*sampleNoise(x,y));
      colors.set([255,255,255,221*alpha],(y*width+x)*4);
    }
  }
  const texture = own(new T.DataTexture(colors,width,height));
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function pineGeometry(own) {
  const vertices = [], colors = [], indices = [];
  const rings = 8;
  const needle = new T.Color('#52645b'), bark = new T.Color('#544c47');
  function tier(base, height, radius, color, irregular) {
    const start = vertices.length / 3;
    vertices.push(0,base+height,0);
    colors.push(color.r,color.g,color.b);
    for (let i=0;i<rings;i++) {
      const angle = 2*Math.PI*i/rings;
      const n = sampleNoise(i,Math.round(base*100));
      const r = radius*(1+irregular*(n-.5));
      vertices.push(Math.cos(angle)*r,base+irregular*.07*(n-.5),Math.sin(angle)*r);
      const shade = .47+.28*n;
      colors.push(color.r*shade,color.g*shade,color.b*shade);
      indices.push(start,start+1+(i+1)%rings,start+1+i);
    }
  }
  tier(0,.57,.047,bark,0);
  tier(.17,.43,.31,needle,.6);
  tier(.34,.38,.27,needle,.45);
  tier(.51,.33,.23,needle,.9);
  tier(.67,.33,.158,needle,.52);
  const buffer = own(new T.BufferGeometry());
  buffer.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  buffer.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  buffer.setIndex(indices);
  buffer.computeVertexNormals();
  return buffer;
}

export function rockGeometry(own) {
  const geometry = own(new T.IcosahedronGeometry(1,1));
  const position = geometry.getAttribute('position');
  for (let i=0;i<position.count;i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const value = .70+sampleNoise(Math.round(x*157+y*13),Math.round(z*163+y*14))*.35;
    position.setXYZ(i,x*value,Math.max(-.55,y)*value,z*value);
  }
  geometry.computeVertexNormals();
  return geometry;
}
