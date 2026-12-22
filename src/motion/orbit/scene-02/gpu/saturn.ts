import { vertexBase, type Pipeline } from "./pipeline";

// The planet and its ring, lit by one sun. Lengths are planet radii.
// Planet frame: x along the ring's horizon, y north, z towards the viewer
// within the ring plane, the same plane the grains in orbit.ts travel on.
export const RING = { inner:1.36, outer:2.2 };
const span = [1.3, .95]; // first radius and width of the density row
const texels = 1024;

// Smooth one-dimensional noise, fixed so every visit shows the same ring.
function noise(x:number, seed:number) {
  const hash=(n:number)=>{ const v=Math.sin(n*127.1+seed*311.7)*43758.5453; return v-Math.floor(v); };
  const i=Math.floor(x), f=x-i, u=f*f*f*(f*(f*6-15)+10);
  return hash(i)+(hash(i+1)-hash(i))*u;
}
const step=(a:number,b:number,x:number)=>{ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); };

/** How dense the ring is at a radius, 0 to 1, with its two dark gaps. */
export function ringDensity(r:number) {
  let a=.25+.75*noise(r*17,3);
  a*=.4+.8*noise(r*61,8);
  a*=.5+.75*noise(r*210,1);
  a*=step(RING.inner,1.5,r)*(1-step(2.12,RING.outer,r));
  a*=1-.94*(1-step(.02,.034,Math.abs(r-1.87)));
  a*=1-.7*(1-step(.006,.012,Math.abs(r-2.06)));
  a*=.42+.58*step(1.5,1.62,r);
  return Math.min(1,a*1.35);
}
export const ringHue=(r:number)=>noise(r*7,5);

function densityRow() {
  const row=new Uint8Array(texels*4);
  for(let i=0;i<texels;i++) {
    const r=span[0]+(i+.5)/texels*span[1];
    row[4*i]=ringDensity(r)*255;
    row[4*i+1]=ringHue(r)*255;
    row[4*i+3]=255;
  }
  return row;
}

/** The sun stays put on screen while the camera rolls: up, left and in front. */
export function sunlight(roll:number, incline:number, depth:number) {
  const x=-.706, y=-.444, z=.552;
  const c=Math.cos(roll), s=Math.sin(roll);
  const u=x*c+y*s, v=y*c-x*s;
  return [u, z*incline-v*depth, v*incline+z*depth] as const;
}

const light = `
uniform sampler2D ringRow;
uniform vec3 sun;
float grain(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec4 h=fract(sin(vec4(0.,1.,57.,58.)+dot(mod(i,512.),vec2(1.,57.)))*43758.5453);
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
vec4 ringAt(float r,float width){
  if(r<1.3||r>2.25)return vec4(0.);
  return textureLod(ringRow,vec2((r-1.3)/.95,.5),log2(max(1.,width*1024./.95)));
}
vec3 display(vec3 c){return pow(1.-exp(-c*1.18),vec3(1./2.2));}
`;

const discVertex = vertexBase + `
uniform vec3 globe;
uniform float reach;
out vec2 uv;
flat out float texel;
void main(){
  uv=corner()*reach;
  texel=1./(globe.z*length(basis.xy));
  gl_Position=clip(pixel(globe.xy+uv*globe.z));
}
`;

const discFragment = light + `
uniform sampler2D skin;
uniform vec2 plane; // incline, depth
uniform float opacity,ringed,time,moon;
uniform vec3 tone;
in vec2 uv;
flat in float texel;
out vec4 color;
void main(){
  float r=length(uv);
  float cover=1.-smoothstep(1.-texel*.9,1.+texel*.6,r);
  vec3 n=vec3(uv,sqrt(max(0.,1.-r*r)))/max(1.,r);
  // Camera axes (x right, y down, z near) to the planet's own.
  vec3 v=vec3(n.x,n.z*plane.x-n.y*plane.y,n.y*plane.x+n.z*plane.y);
  float facing=dot(v,sun);
  if(moon>0.){
    float day=smoothstep(-.06,.9,facing+(grain(n.xy*3.+moon*9.)-.5)*.32);
    vec3 c=mix(vec3(.12,.3,.36),vec3(.42,.72,.74),grain(n.xy*2.3+moon*4.))*day*1.5+vec3(.004,.012,.02);
    c+=pow(1.-n.z,3.)*vec3(.1,.5,.55)*smoothstep(-.3,.6,facing);
    color=vec4(display(c),1.)*(cover*opacity);
    return;
  }
  vec3 c=vec3(0.);
  if(cover>0.){
    vec2 st=vec2(atan(v.z,v.x)/6.2831853+time*.0062,.5-asin(clamp(v.y,-1.,1.))/3.1415927);
    float lod=max(0.,log2(texel*326./max(.28,n.z))-.35);
    vec3 map=textureLod(skin,st,lod).rgb;
    // Relief from the brightness of the clouds.
    float w=exp2(lod)*1.6;
    vec2 d=vec2(w)/vec2(2048.,1024.);
    const vec3 luma=vec3(.3,.45,.25);
    float gx=dot(textureLod(skin,st+vec2(d.x,0.),lod).rgb-textureLod(skin,st-vec2(d.x,0.),lod).rgb,luma);
    float gy=dot(textureLod(skin,st-vec2(0.,d.y),lod).rgb-textureLod(skin,st+vec2(0.,d.y),lod).rgb,luma);
    vec3 east=normalize(vec3(-v.z,0.,v.x)+1e-5);
    vec3 bump=normalize(v-(east*gx-cross(v,east)*gy)*.55);
    float day=smoothstep(-.13,1.,mix(facing,dot(bump,sun),.75));
    vec3 beam=vec3(2.5,2.4,2.3)*day*mix(vec3(1.25,.62,.5),vec3(1.),smoothstep(-.1,.34,facing));
    float shade=1.;
    if(ringed>0.&&sun.y*v.y<0.){
      vec3 z=v-sun*(v.y/sun.y);
      shade=1.-.86*ringed*ringAt(length(z.xz),.012).x;
    }
    vec3 ground=map*map;
    c=ground*(beam*shade+vec3(.018,.026,.05));
    if(sun.y*v.y>0.)c+=ground*vec3(.1,.13,.2)*ringed*smoothstep(.9,0.,abs(v.y))*abs(sun.y);
    float edge=1.-n.z;
    c=mix(c,vec3(.13,.42,.95)*(.06+1.5*smoothstep(-.28,.75,facing))*mix(1.,shade,.5),pow(edge,3.4)*.86);
    c+=vec3(.5,.8,1.)*pow(edge,9.)*smoothstep(-.15,.7,facing)*.9;
  }
  // A soft atmosphere on the sunlit limb in place of a drawn outline.
  float out1=max(r-1.,0.);
  vec3 air=mix(vec3(.11,.4,1.),tone*tone,.22);
  vec3 glow=(air*exp(-out1*21.)*.95+air*.5*exp(-out1*5.)*.2)*smoothstep(-.42,.85,facing);
  glow=display(glow*smoothstep(reach_end,1.,r))*(1.-cover);
  color=vec4(display(c)*cover+glow,max(cover,max(glow.r,max(glow.g,glow.b))))*opacity;
}
`.replace("reach_end","1.9");

// One quad in the ring plane. The projection keeps its depth in gl_Position.w,
// so the part behind the lens is clipped while the camera dives through.
const sheetVertex = vertexBase + `
uniform vec4 lens,plane;
uniform float side;
out vec2 at;
void main(){
  vec2 c=corner();
  at=vec2(c.x*2.25,(c.y*.5+.5)*2.25*side);
  float d=lens.z-plane.z*at.y*plane.y;
  vec2 p=(vec2(at.x,at.y*plane.x)-lens.xy)*lens.w;
  vec2 q=mat2(basis.xy,basis.zw)*p+viewport.xy*d;
  gl_Position=vec4(q*viewport.zw+vec2(-1.,1.)*d,0.,d);
}
`;

const sheetFragment = light + `
uniform vec4 plane;
uniform float opacity,drift;
in vec2 at;
out vec4 color;
void main(){
  float r=length(at),width=fwidth(r);
  vec4 k=ringAt(r,width);
  if(k.x<=0.)discard;
  vec3 p=vec3(at.x,0.,at.y);
  float along=dot(p,sun);
  float lit=along<0.?smoothstep(.955,1.06,length(p-sun*along)):1.;
  float turn=atan(at.y,at.x)-drift/r;
  // Ice and dust resolve out of the bands as the camera comes closer.
  float near=smoothstep(.012,.003,width);
  float dust=near>0.?mix(1.,.45+1.1*grain(vec2(r*190.,turn*170.)),near):1.;
  // Pale and warm against the blue of the sky, with a cooler lavender between.
  vec3 ice=mix(vec3(.66,.47,.38),vec3(.36,.3,.6),smoothstep(.3,.72,k.y))*(.22+1.05*k.x);
  vec3 c=ice*dust*(1.55*lit*(.35+.65*sqrt(abs(sun.y))));
  c+=ice*vec3(.05,.12,.24)*smoothstep(2.2,1.3,r)*.35;
  // Dense enough to hide the stars behind it everywhere but in the gaps.
  float a=1.-pow(1.-min(.985,k.x*1.5),1./max(.45,plane.x*1.8));
  // Right in front of the lens the sheet gives way to the separate grains.
  a*=opacity*smoothstep(.22,1.25,1./gl_FragCoord.w);
  color=vec4(display(c),1.)*a;
}
`;

export function saturnPass(gl:WebGL2RenderingContext, pipeline:Pipeline) {
  const disc=pipeline.program(discVertex,discFragment);
  const sheet=pipeline.program(sheetVertex,sheetFragment);
  pipeline.texture(densityRow(),1);
  type Sun = readonly [number,number,number];
  type Globe = { x:number; y:number; r:number };
  function over(paint:()=>void) {
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    paint();
    gl.blendFunc(gl.ONE,gl.ONE);
  }
  function body(matrix:DOMMatrixReadOnly, globe:Globe, incline:number, depth:number, sun:Sun, opacity:number,
    color:string, t:number, reach:number, ringed:number, moon:number) {
    if(opacity<=0)return;
    disc.use(matrix);
    disc.slot("skin",0); disc.slot("ringRow",1);
    disc.three("globe",globe.x,globe.y,globe.r);
    disc.three("sun",...sun);
    disc.two("plane",incline,depth);
    disc.color("tone",color);
    disc.one("opacity",opacity); disc.one("reach",reach);
    disc.one("ringed",ringed); disc.one("time",t); disc.one("moon",moon);
    over(()=>disc.quad());
  }
  return {
    planet:(matrix:DOMMatrixReadOnly, globe:Globe, incline:number, depth:number, sun:Sun, opacity:number, color:string, t:number, ringed=1)=>
      body(matrix,globe,incline,depth,sun,opacity,color,t,1.9,ringed,0),
    moon:(matrix:DOMMatrixReadOnly, globe:Globe, sun:Sun, opacity:number, index:number)=>
      body(matrix,globe,0,1,sun,opacity,"#ffffff",0,1+2/globe.r,0,index+1),
    ring(matrix:DOMMatrixReadOnly, view:{camX:number;camY:number;distance:number;focal:number;incline:number;depth:number;perspective:number;drift:number},
      sun:Sun, front:boolean, opacity:number) {
      if(opacity<=0)return;
      sheet.use(matrix);
      sheet.slot("ringRow",1);
      sheet.four("lens",view.camX,view.camY,view.distance,view.focal);
      sheet.four("plane",view.incline,view.depth,view.perspective,0);
      sheet.three("sun",...sun);
      sheet.one("side",front?1:-1); sheet.one("opacity",opacity); sheet.one("drift",view.drift);
      over(()=>sheet.quad());
    },
  };
}
