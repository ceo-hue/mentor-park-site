import { vertexBase, particleFragment, type Pipeline } from "./pipeline";
import type { Center } from "../passage";
import { trackTones } from "../tracks";

const stars = vertexBase + `
layout(location=0) in vec4 star;
uniform vec4 field;
uniform vec4 motion;
void main(){
  vec2 p=field.xy*(.5+(star.xy-.5)*(1.+field.z*star.z*1.48))+star.z*motion.xy*15.;
  if(any(lessThan(p,vec2(0.))) || any(greaterThan(p,field.xy))){skipVertex();return;}
  float alpha=(.25+.49*star.w+.13*sin(motion.z*.8+star.x*75.))*field.w;
  if(motion.w>0.) {
    if(star.w<=.89){skipVertex();return;}
    dotAt(p+.5,13.,vec3(.569,.8,1.),alpha,true);
  } else dotAt(p,.5+star.w*1.31,vec3(.745,.859,1.),alpha,false);
}
`;

const cloud = vertexBase + `
layout(location=0) in vec4 point;
layout(location=1) in vec4 param;
uniform vec4 screen;
uniform vec4 flight;
uniform vec4 dissolve;
uniform vec3 focus;
uniform vec3 targets[3];
uniform vec3 colors[3];
uniform float trails;
void main(){
  int index=gl_InstanceID%3;
  float k=float(index),p=screen.z,q=screen.w,t=flight.x;
  float speed=param.z,angle=point.w;
  float lock=ease(.63+.045*speed+.015*k,.828+.08*speed+.02*k,p);
  float zoom=.16+pow(flight.y,1.8)*(.48+.76*speed);
  float spin=(1.-flight.y)*.36+sin(t*.19+angle)*.025;
  vec2 start=screen.xy*.5;
  vec2 src=start+rotate2(spin)*((param.xy-.5)*screen.xy*vec2(1.25,1.23))*zoom+
           vec2(sin(t*.31+angle),cos(t*.24+angle))*9.;
  vec2 yaw=rotate2(-t*.14)*point.xz;
  vec3 target=targets[index];
  vec2 dest=target.xy+target.z*.9*vec2(yaw.x,point.y*.8+yaw.y*.15);
  float span=min(screen.x,screen.y);
  vec2 pos=mix(src,dest,lock)+sin(lock*3.14159265)*span*.16*vec2(cos(angle),sin(angle));
  if(q>0. && focus.z>0.){
    float f=ease(.006+.032*param.x,.115+.051*speed,q);
    float a=angle+f*3.8+k*2.0943951;
    float lat=2.*param.y-1.;
    float spread=sin(f*3.14159265)*span*(.08+.16*speed);
    pos=mix(pos,focus.xy+focus.z*1.34*vec2(cos(a)*sqrt(max(0.,1.-lat*lat)),lat),f)+spread*vec2(cos(a),.72*sin(a));
  }
  if(any(lessThan(pos,vec2(0.)))||any(greaterThan(pos,screen.xy))){skipVertex();return;}
  float power=(.35+param.w*.8)*flight.z*(1.-dissolve.y*.67)*(1.-lock*.93);
  float alpha=min(1.,power*(1.+2.3*(1.-dissolve.x)))*dissolve.z;
  float size=(.5+param.w*1.65)*(1.+flight.w*1.5)*dissolve.w;
  if(trails>0.)stroke(mix(pos,start,flight.w*speed*speed*speed*.11),pos,size*.48,colors[index],alpha);
  else dotAt(pos,param.w>.74?size*9.:size,colors[index],alpha,param.w>.74);
}
`;

// The scan uses the prism scene's original 3D strip samples, including their
// per-grain lift. Edges and lighting stay on the existing overlay.
const scan = vertexBase + `
layout(location=0) in vec4 samplePoint;
layout(location=1) in float size;
uniform vec4 center;
uniform vec4 rotation;
uniform vec4 state;
void main(){
  float seed=samplePoint.w;
  float hot=1.-ease(.01,.24,abs(samplePoint.x-state.w));
  float lift=(1.-state.z)*pow(seed,9.)*(.19+.2*hot);
  vec3 p=samplePoint.xyz+lift*vec3(sin(seed*99.+state.x),cos(seed*47.+state.x),1.);
  float dx=rotation.x*p.x+rotation.y*p.z, dz=rotation.x*p.z-rotation.y*p.x;
  float dy=rotation.z*p.y-rotation.w*dz, z=rotation.w*p.y+rotation.z*dz;
  vec2 pos=center.xy+rotate2(-.12)*vec2(dx,dy)*center.z/(1.-z*.18);
  vec3 ink=hot>.5?vec3(.863,.988,1.):samplePoint.z>0.?vec3(.455,.851,1.):vec3(.341,.525,1.);
  dotAt(pos,center.w*size*(1.+.5*hot),ink,state.y*(.43+.49*z+.19*hot),false);
}
`;

type CloudFrame = {
  w: number; h: number; p: number; q: number; t: number;
  centers: Center[]; focus?: Center;
  approach: number; flight: number; flash: number; dissolve: number;
  veil: number; alpha: number; scale: number;
};

export function particlePass(pipeline: Pipeline) {
  const code=pipeline.program(scan,particleFragment);
  let codeMesh:ReturnType<typeof code.mesh>;
  const sky=pipeline.program(stars,particleFragment);
  const mist=pipeline.program(cloud,particleFragment);
  let skyMesh: ReturnType<typeof sky.mesh>, mistMesh: ReturnType<typeof mist.mesh>;
  return {
    prepareCode(samples:{p:number[];seed:number;size:number}[]) {
      codeMesh=code.mesh(Float32Array.from(samples.flatMap(s=>[...s.p,s.seed,s.size])),5);
    },
    code(m:DOMMatrixReadOnly,c:Center,yaw:number,pitch:number,unit:number,t:number,alpha:number,activity:number,scan:number) {
      code.use(m);
      code.four("center",c.x,c.y,c.r,unit);
      code.four("rotation",Math.cos(yaw),Math.sin(yaw),Math.cos(pitch),Math.sin(pitch));
      code.four("state",t,alpha,activity,scan);
      codeMesh();
    },
    prepareStars(points:{x:number;y:number;z:number;power:number}[]) {
      skyMesh=sky.mesh(Float32Array.from(points.flatMap(s=>[s.x,s.y,s.z,s.power])),4);
    },
    prepareCloud(points:{x:number;y:number;z:number;angle:number;u:number;v:number;speed:number;power:number}[]) {
      mistMesh=mist.mesh(Float32Array.from(points.flatMap(s=>[s.x,s.y,s.z,s.angle,s.u,s.v,s.speed,s.power])),8);
    },
    stars(m:DOMMatrixReadOnly,w:number,h:number,t:number,px:number,py:number,advance:number,factor:number) {
      sky.use(m);
      sky.four("field",w,h,advance,factor);
      sky.four("motion",px,py,t,0); skyMesh();
      sky.four("motion",px,py,t,1); skyMesh();
    },
    cloud(m: DOMMatrixReadOnly, frame: CloudFrame) {
      const { w, h, p, q, t, centers, focus, approach, flight, flash, dissolve, veil, alpha, scale } = frame;
      mist.use(m);
      mist.four("screen",w,h,p,q);
      mist.four("flight",t,approach,flight,flash);
      mist.four("dissolve",dissolve,veil,alpha,scale);
      mist.three("focus",focus?.x??0,focus?.y??0,focus?.r??0);
      centers.forEach(({x,y,r},i)=>{
        mist.three("targets["+i+"]",x,y,r);
        mist.color("colors["+i+"]",trackTones[i]);
      });
      mist.one("trails",0); mistMesh();
      if(flash>.035){mist.one("trails",1);mistMesh();}
    },
  };
}
