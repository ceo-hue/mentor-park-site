import { vertexBase, particleFragment, type Pipeline } from "./pipeline";
import type { Center } from "../passage";

const rings = vertexBase + `
layout(location=0) in vec4 rock;
uniform vec4 lens; // camera x, y, distance, focal length
uniform vec4 plane; // incline, depth, perspective, drift
uniform vec4 fade; // side, exposure, density, line opacity
uniform vec3 tone;
uniform float pass;
uniform float segments;
uniform float time;
void main(){
  if(pass==0.) {
    float seg=float(gl_InstanceID % int(segments));
    float angle=seg*3.14159265/segments;
    float r=rock.x*fade.x;
    vec2 u=vec2(cos(angle),sin(angle))*r;
    vec2 v=rotate2(3.14159265/segments)*u;
    vec2 d=lens.zz-vec2(u.y,v.y)*plane.y*plane.z;
    if(min(d.x,d.y)<.07){skipVertex();return;}
    stroke((u*vec2(1.,plane.x)-lens.xy)*lens.w/d.x,(v*vec2(1.,plane.x)-lens.xy)*lens.w/d.y,
      rock.y>.7?1.42:.74,rock.x<1.6?vec3(.773,.647,1.):tone,rock.y*fade.w);
    return;
  }
  bool flare=pass==3.;
  float angle=flare?time*.39+float(gl_InstanceID)*1.57:rock.x+plane.w/rock.y;
  vec2 orbit=vec2(cos(angle),sin(angle))*(flare?1.69:rock.y);
  if((orbit.y>=0.)!=(fade.x>0.)){skipVertex();return;}
  float lift=flare?0.:rock.z;
  float d=lens.z-plane.z*(orbit.y*plane.y-lift*plane.x);
  if(d<(flare?.12:.026)){skipVertex();return;}
  float mag=5./d;
  vec2 p=(vec2(orbit.x,orbit.y*plane.x+lift*plane.y)-lens.xy)*lens.w/d;
  float size=min(16.,(.55+1.65*rock.w)*pow(mag,.54));
  float alpha=fade.y*(gl_InstanceID>=3200?fade.z:1.)*(.35+.54*rock.w)*min(1.,d*6.);
  int id=gl_InstanceID%(flare?2:3);
  vec3 rgb=id==1?vec3(.757,.639,1.):tone;
  if(pass==2.){
    if(mag<=6.){skipVertex();return;}
    stroke(p*(1.-min(.19,(mag-6.)*.004)),p,size*.48,rgb,alpha);
  } else if(flare || rock.w>.77 || mag>13.){
    vec3 spark=id==0?vec3(.502,.98,1.):id==1?vec3(.839,.671,1.):vec3(.478,.627,1.);
    dotAt(p,flare?42.*min(2.,mag):size*8.2,spark,flare?fade.w:alpha,true);
  } else dotAt(p,size,rgb,alpha,false);
}
`;

const disc = vertexBase + `
uniform vec3 globe;
uniform float layer;
out vec2 uv;
flat out float radius;
void main(){
  uv=corner()*(layer==0.?1.9:1.03);
  radius=globe.z*length(basis.xy);
  gl_Position=clip(pixel(globe.xy+rotate2(.39)*uv*globe.z));
}
`;

const planet = `
uniform sampler2D image;
uniform vec3 tone;
uniform float opacity, layer;
in vec2 uv;
flat in float radius;
out vec4 color;
void main(){
  float r=length(uv);
  if(layer==0.){
    float d=clamp((r-.93)/.97,0.,1.);
    float a=d<.13?mix(.518,.196,d/.13):.196*(1.-d)/.87;
    color=vec4(mix(tone,vec3(.145,.322,.671),max(0.,(d-.13)/.87)),1.)*(a*opacity);
  }else{
    vec4 tex=texture(image,uv*.5+.5);
    if(max(abs(uv.x),abs(uv.y))>1.)tex=vec4(0.);
    float rim=clamp(1.8-abs(r-1.)*radius,0.,1.)*opacity;
    color=tex*opacity*(1.-rim)+vec4(tone,1.)*rim;
  }
}
`;

export function orbitPass(gl:WebGL2RenderingContext, pipeline:Pipeline) {
  const ring=pipeline.program(rings,particleFragment);
  const sphere=pipeline.program(disc,planet);
  type Draw = ReturnType<typeof ring.mesh>;
  let grains: Draw, distant: Draw, near: Draw;
  function prepare(rocks: {a:number;ring:number;lift:number;power:number}[], lines:{ring:number;power:number}[]) {
    const data = new Float32Array(rocks.length * 4);
    rocks.forEach(({a, ring, lift, power}, i) => {
      data[4*i] = a;
      data[4*i+1] = ring;
      data[4*i+2] = lift;
      data[4*i+3] = power;
    });
    grains = ring.mesh(data, 4);
    // Instance divisors reuse each ring's radius and brightness for all its segments.
    const bands = Float32Array.from(lines.flatMap(l => [l.ring, l.power]));
    distant = ring.mesh(bands, 2, 84);
    near = ring.mesh(bands, 2, 180);
  }
  function draw(matrix: DOMMatrixReadOnly, view: {
    camX:number;camY:number;distance:number;focal:number;incline:number;depth:number;perspective:number;drift:number;
    opacity:number;exposure:number;dense:number;back:number;fade:number;globe:Center;alpha:number;color:string;p:number;t:number;
  }) {
    const v=view;
    ring.use(matrix);
    ring.four("lens",v.camX,v.camY,v.distance,v.focal);
    ring.four("plane",v.incline,v.depth,v.perspective,v.drift);
    const bands = v.p < .18 ? distant : near;
    ring.one("segments", v.p < .18 ? 84 : 180);
    ring.one("time",v.t);
    ring.color("tone",v.color);
    const side=(front:boolean)=>{
      const strength=front?1:v.back;
      if(!strength)return;
      ring.four("fade",front?1:-1,v.opacity*v.exposure*strength,v.dense,v.fade*strength);
      if(v.fade>0){
        ring.one("pass",0); bands();
        ring.one("pass",3); grains(4);
      }
      const n=v.dense?7400:3200;
      ring.one("pass",1); grains(n);
      if(v.distance-v.perspective*v.depth*1.9<5/6){ring.one("pass",2); grains(n);}
    };
    side(false);
    if(v.distance>.01 && v.alpha>0){
      sphere.use(matrix);
      sphere.three("globe",v.globe.x,v.globe.y,v.globe.r);
      sphere.color("tone",v.color);
      sphere.one("opacity",v.alpha);
      sphere.one("layer",0); sphere.quad();
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      sphere.one("layer",1); sphere.quad();
      gl.blendFunc(gl.ONE,gl.ONE);
      ring.use(matrix);
    }
    side(true);
  }
  return { prepare, draw };
}
