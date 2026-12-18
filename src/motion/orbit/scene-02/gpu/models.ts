import type { Shape } from "@/app/support/sculptures";
import type { Anchor, Model } from "../constellation";
import { particleFragment, vertexBase, type Pipeline } from "./pipeline";

type ModelPose = Anchor & {
  tone: string;
  t: number; energy: number; dive: number; gap: number;
  cy: number; sy: number; cp: number; sp: number;
  cr: number; sr: number; ct: number; st: number;
  alpha: number; strength: number;
};

const kinds: Record<Model,number> = { support:0, mentor:1, pmf:2, event:3, project:4 };
const vertex = vertexBase + `
layout(location=0) in vec4 start;
layout(location=1) in vec4 end;
layout(location=2) in vec4 tail;
layout(location=3) in vec4 colorSize;
uniform vec4 pose, angles, animation, style;
uniform vec2 spin;
uniform vec3 tone;
vec3 project(vec4 value) {
  float u=value.x,v=value.y,w=value.z;
  float t=animation.x,e=animation.y;
  if(pose.w==4.){
    vec3 xyz=value.xyz+sign(value.xyz)*animation.w;
    u=xyz.x;v=xyz.y;w=xyz.z;
  }else if(pose.w==2.){
    float side=value.w==0.?1.:-1.;
    u+=side*(.052+.043*sin(t*1.8))*(1.-e);
    v+=.079*sin(w*5.+u*4.+t*1.8+side*(1.-e)*1.2);
  }else if(pose.w==3.){
    vec2 uv=mat2(spin.x,spin.y,-spin.y,spin.x)*value.xy*(1.+.14*e*sin(13.*(u*u+v*v)-t*4.));
    u=uv.x;v=uv.y;
  }else if(pose.w==1.){
    u*=1.-e*.14;
    v+=.03*sin(9.*u+t*3.);
  }
  float dx=angles.x*u+angles.y*w,dz=angles.x*w-angles.y*u;
  float dy=angles.z*v-angles.w*dz,z=angles.w*v+angles.z*dz;
  float d=1.-z*.22-animation.z*1.14;
  if(d<.048)return vec3(0.,0.,-100.);
  return vec3(pose.xy+mat2(style.x,style.y,-style.y,style.x)*vec2(dx,dy)*pose.z/d,z);
}
void main(){
  vec3 a=project(start);
  if(a.z < -90.){skipVertex();return;}
  if(colorSize.w<0.) {
    vec3 b=project(end);
    if(b.z < -90.){skipVertex();return;}
    float depth=project(tail).z;
    stroke(a.xy,b.xy,clamp(pose.z/111.,.52,1.45),colorSize.rgb,style.z*style.w*(.81+.59*depth));
  }else{
    float pulse=pose.w==0.?pow(max(0.,cos(5.*start.x+3.*start.y-animation.x*3.)),6.):0.;
    float unit=clamp(pose.z/99.+.065,.4,2.);
    float size=colorSize.w*(pose.w==3.?sqrt(unit):unit);
    float alpha=style.z*(.76+.47*a.z+pulse*.47)*(pose.w==3.?.78:1.);
    bool glow=colorSize.w>2.65;
    if(glow)size*=2.*(2.7+animation.y*.6+pulse*1.9);
    dotAt(a.xy,size,glow?tone:colorSize.rgb,alpha,glow);
  }
}
`;

export function modelPass(pipeline:Pipeline) {
  const program=pipeline.program(vertex,particleFragment);
  const meshes=new Map<Model,ReturnType<typeof program.mesh>>();
  function prepare(id:Model,shape:Shape) {
    const stride=id==="mentor"?2:1;
    const segments=shape.strands.reduce((n,line)=>n+Math.floor((line.length-1)/stride),0);
    const data=new Float32Array((segments+shape.dust.length)*16);
    const palette=shape.colors.map(hex=>parseInt(hex.slice(1),16));
    let i=0;
    function put(p:Shape["dust"][number]) {
      data[i++]=p.x; data[i++]=p.y; data[i++]=p.z; data[i++]=p.color;
    }
    function color(index:number,size:number) {
      const rgb=palette[index];
      data[i++]=(rgb>>16)/255; data[i++]=((rgb>>8)&255)/255; data[i++]=(rgb&255)/255; data[i++]=size;
    }
    for(const line of shape.strands) {
      const tail=line[Math.floor((line.length-1)/stride)*stride];
      for(let j=stride;j<line.length;j+=stride) {
        put(line[j-stride]); put(line[j]); put(tail); color(line[0].color,-1);
      }
    }
    for(const point of shape.dust) {
      put(point); i+=8; color(point.color,point.size);
    }
    meshes.set(id,program.mesh(data,16));
  }
  function draw(matrix: DOMMatrixReadOnly, pose: ModelPose) {
    const { id, tone, x, y, r, t, energy, dive, gap, cy, sy, cp, sp, cr, sr, ct, st, alpha, strength } = pose;
    program.use(matrix);
    program.four("pose",x,y,r,kinds[id]);
    program.four("angles",cy,sy,cp,sp);
    program.four("animation",t,energy,dive,gap);
    program.four("style",cr,sr,alpha,strength);
    program.two("spin",ct,st);
    program.color("tone",tone);
    meshes.get(id)!();
  }
  return {prepare,draw};
}
