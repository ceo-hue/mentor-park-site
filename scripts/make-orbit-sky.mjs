// Rebuild the original procedural sky with node scripts/make-orbit-sky.mjs.
// Bake the faint dust and distant stars once. The browser animates only the
// near field so the nebula costs no per-frame noise sampling on a phone.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const width = 2400, height = 1500;
const rgb = Buffer.alloc(width * height * 3);
let seed = 7925;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const noise = Float32Array.from({ length: 65536 }, () => random() - .5);
const mix = (a,b,k) => a+(b-a)*k;
const fade = t => t*t*(3-2*t);
const bell = x => Math.exp(-x*x);
const clamp = x => Math.max(0,Math.min(1,x));
function field(x,y) {
  const i = Math.floor(x), j = Math.floor(y), n = i+256*j;
  const a = fade(x-i), b = fade(y-j);
  return mix(mix(noise[n&65535],noise[(n+1)&65535],a),
    mix(noise[(n+256)&65535],noise[(n+257)&65535],a),b);
}
function clouds(x,y,layers) {
  let v = 0, amplitude = 1;
  for(let i=0; i<layers; i++) {
    v += field(x,y)*amplitude;
    const u = x*1.71 - y*1.17;
    y = x*1.17 + y*1.71;
    x = u;
    amplitude*=.64;
  }
  return v;
}
for(let j=0; j<height; j++) {
  for(let i=0; i<width; i++) {
    const x=i/width, y=j/height, k=(i+j*width)*3;
    const u=x*1.47-y*.53, v=y+.87*x-.65-.53*bell((x-.14)/.53);
    const warp=clouds(u*4,v*4,5), spiral=clouds(u*6+34,v*5-warp*.7,6);
    const ridge=v+.085*warp+.032*spiral;
    const gas=clouds(u*7+warp*.8, ridge*12+spiral,9);
    const detail=clouds(40*u+gas,54*ridge+warp,5);
    const plume=bell((ridge-.04)/.26)*Math.pow(clamp(.42+.47*gas+.2*detail),1.75);
    const bright=bell((ridge+.025)/.12)*clamp(.46+.32*spiral+.46*gas+.18*detail);
    const dust=1-.89*bell((ridge-.028+.052*gas+.023*detail)/.033);
    const haze=bell((ridge+.15)/.5)*(.45+warp*.36);
    const wisp=bell((ridge+.18*gas-.11)/.015)*clamp(gas+.1);
    const glow=(plume*1.35+bright*.86+wisp*.25)*dust;
    const lilac=clamp(.64+Math.sin(10*u+warp*2)*.43);
    const grain=(random()-.5)*(3+bright*9);
    const den=1-.84*bell((x-.14)/.32)*bell((y-.47)/.39);
    rgb[k]=Math.min(255,4+den*(haze*13+glow*(26+72*lilac))+grain);
    rgb[k+1]=Math.min(255,8+den*(haze*22+glow*(99-40*lilac))+grain);
    rgb[k+2]=Math.min(255,21+den*(haze*49+glow*(126+19*lilac))+grain);
  }
}
function star(x,y,lum,size) {
  const radius=Math.ceil(size*5);
  const warmth=random();
  const red=.6+warmth*.4, blue=1-.32*clamp((warmth-.78)*5);
  for(let j=Math.max(0,Math.floor(y)-radius);j<Math.min(height,y+radius);j++) {
    for(let i=Math.max(0,Math.floor(x)-radius);i<Math.min(width,x+radius);i++) {
      const k=3*(i+j*width), a=(x-i)/size, b=(y-j)/size;
      const d=a*a+b*b;
      const amount=lum*(Math.exp(-d)+.094*Math.exp(-d*.09));
      rgb[k]=Math.min(255,rgb[k]+amount*red);
      rgb[k+1]=Math.min(255,rgb[k+1]+amount*.87);
      rgb[k+2]=Math.min(255,rgb[k+2]+amount*blue);
    }
  }
}
for(let i=0;i<39000;i++) {
  const x=random();
  const y=i<15000 ? random() : .65-.87*x+.53*bell((x-.14)/.53)+(random()+random()+random()-1.5)*.215;
  const mag=random()**6;
  star(x*width,y*height,24+mag*122,.45+mag*.55);
}
for(let i=0;i<190;i++) star(random()*width,random()*height,145+random()*156,.94+random()**4*1.65);
const dest = new URL("../public/orbit/",import.meta.url);
await mkdir(dest,{recursive:true});
const sky = sharp(rgb,{raw:{width,height,channels:3}});
await sky.clone().webp({quality:91}).toFile(fileURLToPath(new URL("sky.webp",dest)));
await sky.extract({left:940,top:0,width:850,height}).webp({quality:87}).toFile(fileURLToPath(new URL("sky-mobile.webp",dest)));

const { sin, cos, sqrt, max, min } = Math;
const smooth = (v) => v*v*(3-2*v);

// A warped noise field, shaded on the visible hemisphere. Bake the gas bands
// once; orbiting dust and light paths remain independent of the texture.
function atmosphere() {
  let seed = 527;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const table = Float32Array.from({length: 65536}, () => rand() - .5);
  function noise(x, y) {
    const a = Math.floor(x), b = Math.floor(y), u = smooth(x-a), v = smooth(y-b);
    const n = a + b*256;
    return mix(mix(table[n&65535],table[(n+1)&65535],u),
      mix(table[(n+256)&65535],table[(n+257)&65535],u),v);
  }
  function fog(x, y) {
    let value = 0, weight = 1;
    for (let k=0; k<6; k++) {
      value += noise(x,y) * weight;
      const a = 1.72*x + 1.05*y;
      y = 1.72*y - 1.05*x;
      x = a;
      weight *= .54;
    }
    return value;
  }
  const size = 900;
  const image = { data: new Uint8ClampedArray(size*size*4) };
  for (let i=0; i<size*size; i++) {
    const x = ((i%size)+.5)*2/size-1;
    const y = (Math.floor(i/size)+.5)*2/size-1;
    const d = x*x+y*y;
    if (d>=1) continue;
    const z = sqrt(1-d);
    const v = (y*.923 + x*.385)*3.6 + z*.24;
    const u = (x*.923 - y*.385)*2.6 + z*.73;
    const curl = fog(u,v*1.3);
    const wave = v + .42*curl + .19*sin(u*2.4+v*.71);
    const mist = fog(u*1.8+curl, wave*6.4);
    const filaments = fog(u*3+mist, wave*19+mist*1.7);
    const density = max(.02,.47 + .61*mist + .30*filaments + .22*sin(wave*10+mist*2));
    const light = max(0, -.5*x-.74*y+.38*z);
    const band = (.12+light*.98)*density;
    const rim = (1-z)**3;
    const shift = .5+.5*sin(v*1.42+curl+.8*x);
    const cool = .5+.5*cos(v*1.6+u*.55);
    const grain = (rand()-.5)*8;
    const glow = rim*(.9+.45*sin(-x*4+y*2));
    image.data[i*4] = 5 + band*(41+113*shift) + glow*124 + grain;
    image.data[i*4+1] = 13 + band*(85+96*cool) + glow*204 + grain;
    image.data[i*4+2] = 38 + band*209 + glow*251 + grain;
    image.data[i*4+3] = min(255, (1-d)*40000);
  }
  return sharp(Buffer.from(image.data),{raw:{width:size,height:size,channels:4}});
}
await atmosphere().webp({quality:93}).toFile(fileURLToPath(new URL("planet.webp",dest)));
