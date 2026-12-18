import { vertexBase, particleFragment, type Pipeline } from "./pipeline";

// The method system and the service flybys use the same seed but different
// projections. The camera still determines the arc, tilt and reveal in JS.
const vertex=vertexBase+`
layout(location=0) in vec4 grain;
uniform vec4 path;   // start, end, radius, inclination
uniform vec4 phase;  // time, phase offset, orbital radius, emphasis
uniform vec3 tintRGB;
uniform float power, pass, service;

vec3 project(float a,float drift) {
  float depth=sin(a), r=phase.z+drift;
  float k=service>0.?1./(1.-.154*depth):9./(9.-depth*r*sqrt(1.-path.w*path.w));
  return vec3(vec2(cos(a),depth*path.w)*path.z*r*k,k);
}
void main(){
  if(pass==0.){
    int samples=service>0.?116:94;
    int index=gl_InstanceID/samples-2;
    float offset=service>0.?0.:float(index)*.021;
    float j=float(gl_InstanceID%samples);
    vec3 a=project(mix(path.x,path.y,j/float(samples)),offset);
    vec3 b=project(mix(path.x,path.y,(j+1.)/float(samples)),offset);
    float width=service>0.?.85:(index==0?1.22:.75);
    float opacity=service>0.?(path.x==0.?.24:.13):(index==0?.46+.44*phase.w:.06+.07*phase.w);
    stroke(a.xy,b.xy,width,tintRGB,power*opacity);
    return;
  }
  float a=mod(grain.x+phase.x*((service>0.?.054:.062)+grain.w)+phase.y,6.283185307);
  if(a<path.x || a>path.y){skipVertex();return;}
  vec3 v=project(a,grain.y*(service>0.?3.:1.));
  float size=v.z*(service>0.?.57+grain.z*1.4:(.6+grain.z*1.3)*min(1.3,path.z/62.));
  if(pass==2.){
    if(grain.z<=(service>0.?.88:.82)){skipVertex();return;}
    dotAt(v.xy,size*8.,tintRGB,power*(service>0.?.5:.3+.5*phase.w),true);
  }else{
    float opacity=service>0.?.13+.36*grain.z:(.22+.55*grain.z)*(.54+.46*phase.w);
    dotAt(v.xy,size,tintRGB,power*opacity,false);
  }
}
`;
type Grain = { angle:number; offset:number; power:number; speed:number };
type Band = {
  service:boolean; index:number; t:number; start:number; end:number; radius:number;
  tilt:number; orbit:number; phase:number; power:number; color:string; emphasis:number;
};

export function bandPass(pipeline:Pipeline) {
  const program=pipeline.program(vertex,particleFragment);
  let meshes:ReturnType<typeof program.mesh>[];
  return {
    prepare(dust:Grain[][]) {
      meshes=dust.map(layer=>program.mesh(Float32Array.from(layer.flatMap(d=>[d.angle,d.offset,d.power,d.speed])),4));
    },
    draw(matrix:DOMMatrixReadOnly, band:Band) {
      const {service,index,t,start,end,radius,tilt,orbit,phase,power,color,emphasis}=band;
      const draw=meshes[index];
      program.use(matrix);
      program.four("path",start,end,radius,tilt);
      program.four("phase",t,phase,orbit,emphasis);
      program.one("service",service?1:0);
      program.one("power",power);
      program.color("tintRGB",color);
      program.one("pass",0);draw(service?116:94*5);
      program.one("pass",1);draw();
      program.one("pass",2);draw();
    },
  };
}
