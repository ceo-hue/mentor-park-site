import { vertexBase, particleFragment, type Pipeline } from "./pipeline";
import type { Center } from "../passage";
import { saturnPass, sunlight } from "./saturn";

const rings = vertexBase + `
layout(location=0) in vec4 rock;
uniform vec4 lens; // camera x, y, distance, focal length
uniform vec4 plane; // incline, depth, perspective, drift
uniform vec4 fade; // side, exposure, density of the near grains
uniform vec3 tone, sun;
uniform float pass;
void main(){
  float angle=rock.x+plane.w/rock.y;
  vec2 orbit=vec2(cos(angle),sin(angle))*rock.y;
  if((orbit.y>=0.)!=(fade.x>0.)){skipVertex();return;}
  float lift=rock.z;
  float d=lens.z-plane.z*(orbit.y*plane.y-lift*plane.x);
  if(d<.026){skipVertex();return;}
  float mag=5./d;
  vec2 p=(vec2(orbit.x,orbit.y*plane.x+lift*plane.y)-lens.xy)*lens.w/d;
  float size=min(16.,(.55+1.65*rock.w)*pow(mag,.54));
  float alpha=fade.y*(gl_InstanceID>=3200?fade.z:1.)*(.35+.54*rock.w)*min(1.,d*6.);
  // Grains behind the planet pass through its shadow.
  vec3 place=vec3(orbit.x,-lift,orbit.y);
  float along=dot(place,sun);
  if(along<0.)alpha*=.12+.88*smoothstep(.95,1.06,length(place-sun*along));
  int id=gl_InstanceID%3;
  vec3 rgb=id==1?vec3(.757,.639,1.):tone;
  if(pass==2.){
    if(mag<=6.){skipVertex();return;}
    stroke(p*(1.-min(.19,(mag-6.)*.004)),p,size*.48,rgb,alpha);
  } else if(rock.w>.77 || mag>13.){
    vec3 spark=id==0?vec3(.502,.98,1.):id==1?vec3(.839,.671,1.):vec3(.478,.627,1.);
    dotAt(p,size*8.2,spark,alpha,true);
  } else dotAt(p,size,rgb,alpha,false);
}
`;

export function orbitPass(gl:WebGL2RenderingContext, pipeline:Pipeline) {
  const ring=pipeline.program(rings,particleFragment);
  const saturn=saturnPass(gl,pipeline);
  let grains: ReturnType<typeof ring.mesh>;
  function prepare(rocks: {a:number;ring:number;lift:number;power:number}[]) {
    const data = new Float32Array(rocks.length * 4);
    rocks.forEach(({a, ring, lift, power}, i) => {
      data[4*i] = a;
      data[4*i+1] = ring;
      data[4*i+2] = lift;
      data[4*i+3] = power;
    });
    grains = ring.mesh(data, 4);
  }
  function draw(matrix: DOMMatrixReadOnly, view: {
    camX:number;camY:number;distance:number;focal:number;incline:number;depth:number;perspective:number;drift:number;roll:number;
    opacity:number;exposure:number;dust:number;dense:number;back:number;fade:number;globe:Center;alpha:number;color:string;t:number;
  }) {
    const v=view;
    const sun=sunlight(v.roll,v.incline,v.depth);
    // The solid sheet carries the ring from afar. The grains ride on it and
    // take over, unchanged, once the camera dives between them.
    const side=(front:boolean)=>{
      const strength=front?1:v.back;
      saturn.ring(matrix,v,sun,front,v.fade);
      if(!strength)return;
      ring.use(matrix);
      ring.four("lens",v.camX,v.camY,v.distance,v.focal);
      ring.four("plane",v.incline,v.depth,v.perspective,v.drift);
      ring.color("tone",v.color);
      ring.three("sun",...sun);
      ring.four("fade",front?1:-1,v.opacity*v.exposure*v.dust*strength,v.dense,0);
      const n=v.dense?7400:3200;
      ring.one("pass",1); grains(n);
      if(v.distance-v.perspective*v.depth*1.9<5/6){ring.one("pass",2); grains(n);}
    };
    side(false);
    if(v.distance>.01)saturn.planet(matrix,v.globe,v.incline,v.depth,sun,v.alpha,v.color,v.t,v.fade);
    side(true);
  }
  // The same planet on its own, for the method scene.
  function globe(matrix:DOMMatrixReadOnly, at:Center, incline:number, roll:number, opacity:number, color:string, t:number) {
    const depth=Math.sqrt(1-incline*incline);
    saturn.planet(matrix,at,incline,depth,sunlight(roll,incline,depth),opacity,color,t,0);
  }
  const moon=(matrix:DOMMatrixReadOnly, at:Center, opacity:number, index:number)=>
    saturn.moon(matrix,at,sunlight(0,0,1),opacity,index);
  return { prepare, draw, globe, moon };
}
