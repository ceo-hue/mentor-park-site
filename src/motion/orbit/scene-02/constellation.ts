import { gpuFor } from "./gpu/layer";
import { buildSculptures, lightSprite, seeded, type Shape } from "@/app/support/sculptures";
import { cortex } from "@/app/support/cortex";
import { worlds, type World } from "@/app/support/worlds";
import { mix, type Center, type Paint } from "./passage";

/** the worlds drawn as sculptures (the investor DNA lives on its own page) */
export type Model = Exclude<World, "investor">;
const ids: Model[] = ["support", "mentor", "pmf", "event", "project"];
export type Anchor = Center & { id: Model };
type Point = Shape["dust"][number];
const {sin, cos, PI} = Math;
const tau = 2*PI;

function neuralMap(): Shape {
  const rand=seeded(473);
  const brain: Shape={dust:[],strands:[],colors:["#54caff","#83faff","#969bff"]};
  for(const side of [-1,1]) {
    const nodes:Point[]=[];
    for(let i=0;i<470;i++) {
      const p=cortex(side,rand()*tau,Math.asin(rand()*2-1));
      const node={x:p.x,y:p.y,z:p.z,size:i%19 ? .45+1.2*p.light : 4,color:i%3};
      // Short connections preserve the cleft between the hemispheres.
      let degree=0;
      for(const n of nodes) {
        if((node.x-n.x)**2+(node.y-n.y)**2+(node.z-n.z)**2 < .035) {
          brain.strands.push([node,n]);
          if(++degree===3) break;
        }
      }
      nodes.push(node);
    }
    brain.dust.push(...nodes);
  }
  return brain;
}

function models() {
  const shapes = {...buildSculptures(),support:neuralMap()};
  // Thin the particle clouds at icon scale, preserving the luminous nuclei.
  for(const id of ids) {
    const model=shapes[id];
    const step={mentor:2,project:1,event:2,pmf:1,support:1}[id];
    model.dust=model.dust.filter((p,i)=>i%step===0||p.size>3);
  }
  return shapes;
}

export function constellation(ctx:Paint) {
  const shapes=models();
  const gpu=gpuFor(ctx);
  if(gpu)for(const id of ids)gpu.models.prepare(id,shapes[id]);
  const sprites=Object.fromEntries(ids.map(id=>[id,lightSprite(worlds[id].tone)]));
  const glow=lightSprite("#d5edff");
  const energy:Record<Model,number>={support:0,mentor:0,pmf:0,event:0,project:0};
  let focus:Model|null=null;
  let impulse=0;
  let galaxyStop=0;

  function fibre(home:Center,a:Anchor,t:number,alpha:number,e:number) {
    const dx=home.x-a.x,dy=home.y-a.y;
    const length=Math.max(1,Math.hypot(dx,dy));
    const vx=dx/length,vy=dy/length;
    const end=length-home.r;
    if(end<=0) return;
    const bend=(dx>0?1:-1)*Math.min(end*.14,a.r*.54);
    const bx=a.x+vx*end,by=a.y+vy*end;
    ctx.strokeStyle=worlds[a.id].tone;
    for(let i=-1;i<=1;i++) {
      const b=bend*(1+i*.32)+sin(t+i)*2;
      const x=a.x+vx*end*.5-vy*b,y=a.y+vy*end*.5+vx*b;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(x,y,bx,by);
      ctx.globalAlpha=alpha*(i===0?.48:.15);ctx.lineWidth=i===0?.86:.62;ctx.stroke();
      if(i!==0 && e<.05) continue;
      const k=(t*.31+.36*(1+i)+e*.15)%1;
      const sx=a.x+vx*end*k-vy*b*2*k*(1-k),sy=a.y+vy*end*k+vx*b*2*k*(1-k);
      const r=10+e*7;
      ctx.globalAlpha=alpha*(i===0?.92:e)*sin(k*PI);
      ctx.drawImage(sprites[a.id],sx-r,sy-r,2*r,2*r);
    }
  }

  function drawModel(a:Anchor,time:number,alpha:number,e:number,dive:number,turn=0,tilt=0,output=ctx,align=0) {
    const ctx=output;
    const {id,x,y}=a;
    const shape=shapes[id];
    const r=a.r*(1+e*.25)*({mentor:1.04,event:1.17,project:.88,pmf:.92,support:.93}[id]);
    const t=time+e*.48;
    const yaw=mix((id==="project" ? .7+.22*sin(t*.6)+e*.15 : .19*sin(t*.64)+e*.38)+dive*.52+turn,id==="support"?-.26:0,align);
    const pitch=mix(({mentor:.14,event:.80,pmf:.26,project:-.52,support:-.29}[id])+e*.16+.08*sin(t*.73)+tilt,id==="support"?-.29:1.16,align);
    const roll=mix(({mentor:-.38,event:-.46,project:-.06,pmf:-.16,support:-.14}[id])+dive*.34,id==="support"?0:-.39,align);
    const cr=cos(roll),sr=sin(roll),cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch);
    // The three spiral arms are interchangeable. Lock the nearest arm
    // before deceleration so idle time can never cause an abrupt half turn.
    let spin=0;
    if(id==="event"){
      const phase=t*.115+e*.48;
      if(!align)galaxyStop=Math.round(phase*3/tau)*tau/3;
      spin=mix(phase,galaxyStop,align);
    }
    const ct=cos(spin),st=sin(spin);
    const gap=id==="project"?.058+.026*sin(t*1.5)-e*.112:0;
    const unit=Math.max(.4,Math.min(2,r/99+.065));
    const haze=r*(2.1+.7*e);
    ctx.globalAlpha=alpha*(.46+e*.16);
    ctx.drawImage(sprites[id],x-haze,y-haze,haze*2,haze*2);
    // Dolly along the local optical axis. Clip each strand at the near plane
    // so it never joins a point behind the camera to a point in front.
    let sx=0,syScreen=0,z=0;
    function project(p:Point) {
      let u=p.x,v=p.y,w=p.z;
      if(id==="project"){
        u+=Math.sign(u)*gap;v+=Math.sign(v)*gap;w+=Math.sign(w)*gap;
      } else if(id==="pmf"){
        const side=p.color===0?1:-1;
        u+=side*(.052+.043*sin(t*1.8))*(1-e);
        v+=.079*sin(w*5+u*4+t*1.8+side*(1-e)*1.2);
      } else if(id==="event"){
        const pulse=1+.14*e*sin(13*(u*u+v*v)-t*4);
        u=(ct*p.x-st*p.y)*pulse;v=(st*p.x+ct*p.y)*pulse;
      } else if(id==="mentor") {
        u*=1-e*.14;
        v+=.03*sin(9*u+t*3);
      }
      const dx=cy*u+sy*w,dz=cy*w-sy*u,dy=cp*v-sp*dz;
      z=sp*v+cp*dz;
      const distance=1-z*.22-dive*1.14;
      if(distance<.048) return false;
      const scale=r/distance;
      sx=x+(cr*dx-sr*dy)*scale;
      syScreen=y+(sr*dx+cr*dy)*scale;
      return true;
    }
    const strength={support:.32,mentor:.49,event:0,project:.22,pmf:.53}[id];
    const renderer=gpuFor(ctx);
    if(renderer) {
      renderer.models.draw(ctx.getTransform(), {
        id, tone: worlds[id].tone, x, y, r, t, energy: e, dive, gap,
        cy, sy, cp, sp, cr, sr, ct, st, alpha, strength,
      });
    } else {
      ctx.lineWidth=Math.max(.52,Math.min(1.45,r/111));
      const stride=id==="mentor"?2:1;
      for(const line of shape.strands){
        ctx.beginPath();
        let move=true;
        for(let i=0;i<line.length;i+=stride){
          if(!project(line[i])) {move=true;continue;}
          if(move)ctx.moveTo(sx,syScreen);
          else ctx.lineTo(sx,syScreen);
          move=false;
        }
        ctx.globalAlpha=Math.min(1,alpha*strength*(.81+.59*z));
        ctx.strokeStyle=shape.colors[line[0].color];ctx.stroke();
      }
      for(const p of shape.dust) {
        if(!project(p))continue;
        const pulse=id==="support"? Math.max(0,cos(5*p.x+3*p.y-t*3))**6 : 0;
        const size=p.size*(id==="event"?Math.sqrt(unit):unit);
        ctx.globalAlpha=Math.min(1,alpha*(.76+.47*z+pulse*.47)*(id==="event"?.78:1));
        if(p.size>2.65) {
          const s=size*(2.7+e*.6+pulse*1.9);
          ctx.drawImage(sprites[id],sx-s,syScreen-s,s*2,s*2);
        } else {
          ctx.fillStyle=shape.colors[p.color];
          ctx.fillRect(sx,syScreen,size,size);
        }
      }
    }
    if(id==="mentor"||id==="pmf"||id==="event") {
      for(let i=0;i<3;i++){
        const f=(t*.68+i/3)%1;
        if(!project({x:id==="mentor"?(f-.5)*.92:0,y:0,z:.02,color:0,size:1}))continue;
        const s=(id==="mentor"?12:id==="event"?16:Math.max(33,r*.39))*unit*(1+e*.42);
        ctx.globalAlpha=alpha*sin(f*PI)*.68;
        ctx.drawImage(glow,sx-s,syScreen-s,s*2,s*2);
      }
    }
  }

  return {
    hover(id:World|null){focus=id==="investor"?null:id;},
    step(dt:number,animate:boolean,active:Model|null){
      const key=animate ? active??focus : null;
      const easeIn=animate?1-Math.exp(-dt*8):1;
      for(const id of ids)energy[id]=mix(energy[id],key===id?1:0,easeIn);
      impulse=Math.max(...Object.values(energy));
      return key;
    },
    strength:(id:Model)=>energy[id],
    draw(home:Center,anchors:Anchor[],t:number,opacity:number,skip?:Model){
      ctx.save();ctx.globalCompositeOperation="lighter";
      for(const a of anchors){
        if(a.id===skip) continue;
        const e=energy[a.id];
        const alpha=opacity*(1-.62*(impulse-e));
        fibre(home,a,t,alpha,e);
        drawModel(a,t,alpha,e,0);
      }
      ctx.restore();
    },
    drawModel,
    sprites,
    get busy(){return focus!==null || impulse>.01;},
  };
}
