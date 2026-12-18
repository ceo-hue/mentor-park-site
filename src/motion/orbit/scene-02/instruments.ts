import { gpuFor } from "./gpu/layer";
import { lightSprite, seeded } from "@/app/support/sculptures";
import { ease, type Center, type Paint } from "./passage";
import { tracks } from "./tracks";

type V = [number,number,number];
const {sin,cos} = Math;
const lerp=(a:V,b:V,u:number):V=>[a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1]),a[2]+u*(b[2]-a[2])];

function projection(c:Center,yaw:number,pitch:number,roll:number) {
  const cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch),cr=cos(roll),sr=sin(roll);
  return ([x,y,z]:V):V=>{
    const dx=x*cy+z*sy,dz=z*cy-x*sy;
    const dy=y*cp-dz*sp,depth=dz*cp+y*sp;
    const scale=c.r/(1-depth*.18);
    return [c.x+(dx*cr-dy*sr)*scale,c.y+(dx*sr+dy*cr)*scale,depth];
  };
}

export function instruments(ctx:Paint) {
  const rand=seeded(27182);
  const rose=lightSprite(tracks[1].tone),blue=lightSprite(tracks[2].tone);
  const pearl=lightSprite("#fff4e6");
  function light(p:V,r:number,sprite:CanvasImageSource,power:number){
    ctx.globalAlpha=Math.min(1,power);
    ctx.drawImage(sprite,p[0]-r,p[1]-r,2*r,2*r);
  }
  function line(a:V,b:V,color:string,width:number,alpha:number){
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.globalAlpha=alpha;
    ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
  }

  // Several independent streams enter a cut crystal and leave as a single beam.
  const facets:V[]=[[-.02,-.97,-.31],[-.71,.59,-.31],[.76,.59,-.31],
    [-.02,-.97,.31],[-.71,.59,.31],[.76,.59,.31]];
  const beams=Array.from({length:38},(_,i)=>({
    y:(i/37-.5)*.98,z:(rand()-.5)*.42,phase:rand(),strength:.2+rand()*.65,
  }));
  function prism(c:Center,t:number,alpha:number,active:number,turn:number,tilt:number) {
    const project=projection(c,-.41+.23*sin(t*.45)+turn+active*.21,-.22+.08*cos(t*.6)+tilt,-.12);
    const unit=Math.max(.58,Math.min(1.7,c.r/108));
    const vertices=facets.map(project);
    const core=project([.04,.015,.08]);
    light(core,c.r*1.65,rose,alpha*.56);
    for(const face of [[0,1,2],[0,3,4,1],[1,4,5,2],[2,5,3,0],[3,4,5]]){
      const [a,b,d]=face.map(i=>vertices[i]);
      const glass=ctx.createLinearGradient(a[0],a[1],d[0],d[1]);
      glass.addColorStop(0,"#ffb694");glass.addColorStop(.46,"#792336");
      glass.addColorStop(1,"#ff646e");
      ctx.globalAlpha=alpha*.13;ctx.fillStyle=glass;ctx.beginPath();
      for(const i of face)ctx.lineTo(vertices[i][0],vertices[i][1]);
      ctx.closePath();ctx.fill();
      line(a,b,"#ff967c",unit,alpha*.66);
    }
    for(let j=0;j<3;j++){
      const next=(j+1)%3;
      for(let n=0;n<=20;n++){
        const a=project(lerp(facets[j],facets[j+3],n/20));
        const b=project(lerp(facets[next],facets[next+3],n/20));
        line(a,b,n===20?"#fff1cf":"#ff815e",unit*(n%20===0?1.32:.61),
          alpha*(n%20===0?.88:.14+.06*sin(n*.5+t)));
      }
      for(let n=0;n<=22;n++){
        const a=lerp(facets[j],facets[next],n/22);
        const b=lerp(facets[j+3],facets[next+3],n/22);
        line(project(a),project(b),"#ff9b8e",unit*.65,alpha*(n===0?.95:.23));
        light(project(b),unit*(n===0?15:3),pearl,alpha*(n===0?.96:.45));
      }
    }
    const out=project([1.23,-.27,.08]);
    for(const beam of beams){
      const y=beam.y*(1-.36*active);
      const start=project([-1.2,y+.18,beam.z]);
      const entry=project([-.47-.31*y,y*.72+.07,beam.z]);
      const u=(t*.43+beam.phase+.36*active)%1;
      line(start,entry,"#ff997c",.68*unit,alpha*beam.strength*.66);
      line(entry,core,"#ff755d",.73*unit,alpha*beam.strength*.72);
      const point=u<.5?lerp(start,entry,2*u):lerp(entry,core,2*u-1);
      light(point,unit*(3+beam.strength*5),pearl,alpha*beam.strength);
    }
    for(const size of [13,6,2,1])line(core,out,size===1?"#fffce1":"#ff8253",size*unit,alpha*.82/size);
    light(core,c.r*(.61+.08*sin(3*t)+active*.28),rose,alpha);
    light(core,17*unit,pearl,alpha);
    light(lerp(core,out,(t*.8+active*.37)%1),12*unit,pearl,alpha);
  }

  // Each stroke of </> has a front, back and four ruled sides. The scan
  // brings scattered samples into place without changing the code silhouette.
  const strokes:[V,V][]=[
    [[-.46,-.42,0],[-1.02,0,0]],[[-1.02,0,0],[-.46,.42,0]],
    [[.22,-.77,0],[-.22,.77,0]],
    [[.46,-.42,0],[1.02,0,0]],[[1.02,0,0],[.46,.42,0]],
  ];
  const strips=strokes.map(([a,b],i)=>{
    const dir=Math.atan2(b[1]-a[1],b[0]-a[0]);
    function loc(u:number,v:number,w:number):V{
      const p=lerp(a,b,u);
      return [p[0]-.079*v*sin(dir),p[1]+.079*v*cos(dir),w*.132];
    }
    const samples=[];
    const count=i===2?52:26;
    for(let n=0;n<=count;n++)for(const sign of [-1,1])for(let k=-3;k<=3;k++){
      for(const p of [loc(n/count,k/3,sign),loc(n/count,sign,k/3)]){
        samples.push({p,seed:rand(),size:.4+rand()**4});
      }
    }
    const edges:[V,V][]=[];
    for(const j of [-1,1])for(const k of [-1,1]){
      edges.push([loc(0,j,k),loc(1,j,k)]);
      edges.push([loc((j+1)/2,-1,k),loc((j+1)/2,1,k)]);
      edges.push([loc((j+1)/2,k,-1),loc((j+1)/2,k,1)]);
    }
    return {samples,edges};
  });
  gpuFor(ctx)?.particles.prepareCode(strips.flatMap(strip=>strip.samples));
  function code(c:Center,t:number,alpha:number,active:number,turn:number,tilt:number){
    const yaw=.33+.19*sin(.57*t)+turn-.24*active, pitch=-.23+tilt+.11*cos(t*.51);
    const project=projection(c,yaw,pitch,-.12);
    const unit=Math.max(.57,Math.min(1.9,c.r/90));
    const scan=2.8*((t*.26+.21*active)%1)-1.4;
    light(project([0,0,0]),c.r*1.58,blue,alpha*.35);
    const gpu=gpuFor(ctx);
    gpu?.particles.code(ctx.getTransform(),c,yaw,pitch,unit,t,alpha,active,scan);
    for(const {samples,edges} of strips){
      for(const [a,b] of edges){
        const p=project(a),q=project(b);
        line(p,q,"#80ceff",.87*unit,alpha*(.48+p[2]*.38));
        light(p,unit*6,blue,alpha*.7);
      }
      if(gpu)continue;
      for(const {p,seed,size} of samples){
        const dx=p[0]-scan;
        const hot=1-ease(.01,.24,Math.abs(dx));
        const lift=(1-active)*seed**9*(.19+.2*hot);
        const [x,y,z]=project([p[0]+lift*sin(seed*99+t),p[1]+lift*cos(seed*47+t),p[2]+lift]);
        ctx.globalAlpha=Math.min(1,alpha*(.43+.49*z+.19*hot));
        ctx.fillStyle=hot>.5?"#dcfcff":p[2]>0?"#74d9ff":"#5786ff";
        const s=unit*size*(1+.5*hot);
        ctx.fillRect(x,y,s,s);
      }
    }
  }
  return {prism,code};
}
