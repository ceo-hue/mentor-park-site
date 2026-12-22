import { createSpace, seeded, type Frame, type Projected, type V3 } from "@/app/universe/space";
import { corners, dock, edges, lattice } from "@/app/universe/coreGeometry";
import { packages } from "./packages";

const tau = Math.PI * 2;
const origin = {x:0,y:0,z:0};
const points = lattice();
const faces = [[0,1,3,2],[4,5,7,6],[0,4,5,1],[2,6,7,3],[0,2,6,4],[1,3,7,5]];
const slots = [2,6,7,5,1,0];
const clamp = (x:number) => Math.min(1,Math.max(0,x));
const smooth = (x:number) => clamp(x)**2*(3-2*clamp(x));
const mix = (a:number,b:number,k:number) => a+(b-a)*k;
const scaled = (p:V3,k:number) => ({x:p.x*k,y:p.y*k,z:p.z*k});
const palette = ["#9baaff","#6be3ff","#93aaff"];
const random = seeded(1783);
const dust = Array.from({length:620},()=>({
  angle:random()*tau, radius:1.94+(random()-.5)*.34, height:(random()-.5)*.16,
  weight:random()**4, speed:.065+random()*.095,
}));

// A translucent shell over the project cube's existing corner and lattice geometry.
function crystal(f:Frame, at:V3, r:number, tone:string, light:number) {
  const {ctx,project,glow,fibre}=f;
  const local=(v:V3)=>project({x:at.x+r*v.x,y:at.y+r*v.y,z:at.z+r*v.z});
  const nodes=corners.map(local);
  const middle=project(at);
  const density=Math.min(1,Math.max(.54,f.unit/105));
  ctx.fillStyle=tone;
  for(const face of faces) {
    const [a,b,c,d]=face.map(i=>nodes[i]);
    if (a.depth+c.depth < 2*middle.depth) continue;
    const sheen=ctx.createLinearGradient(a.x,a.y,c.x,c.y);
    sheen.addColorStop(0,tone+"b0");
    sheen.addColorStop(.28,tone+"27");
    sheen.addColorStop(.72,tone+"11");
    sheen.addColorStop(1,tone+"82");
    ctx.fillStyle=sheen;
    ctx.globalAlpha=.44+light*.22;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    for (const v of [b,c,d]) ctx.lineTo(v.x,v.y);
    ctx.closePath();
    ctx.fill();
    // Subdivisions stay in perspective as the lens moves.
    for(let n=1;n<=7;n++) {
      const t=n/8;
      const u=corners[face[0]],v=corners[face[1]],w=corners[face[2]],z=corners[face[3]];
      fibre(local(dock(u,v,t)),local(dock(z,w,t)),tone,(n%2?.14:.32)*density,.64);
      fibre(local(dock(u,z,t)),local(dock(v,w,t)),tone,(n%2?.14:.32)*density,.64);
    }
  }
  ctx.fillStyle=tone;
  for (const point of points) {
    const p=local(point);
    ctx.globalAlpha=(p.depth>middle.depth?.85:.3)*density;
    ctx.fillRect(p.x-.8,p.y-.8,1.6,1.6);
  }
  for(const [i,j] of edges){
    const a=nodes[i], b=nodes[j];
    const bright=(a.depth+b.depth)/2>middle.depth;
    fibre(a,b,tone,(bright?.18:.08)*density,4.5);
    fibre(a,b,tone,bright?.86:.39,bright?1.15:.75);
    const t=(f.t*.26+i*.26+j*.12)%1;
    const spark=f.along(a,b,t);
    if(bright) glow(tone,spark.x,spark.y,5, .8);
  }
  for (const p of nodes) glow(tone,p.x,p.y,9*p.scale*density,p.depth>middle.depth?.92:.42);
  glow(tone,middle.x,middle.y,f.unit*r*1.95,.22+.26*light);
}

function orbit(f:Frame,front:boolean,color:string) {
  const {sin,cos}=Math;
  const point=(a:number,r:number,h=0)=>{
    const x=r*cos(a), z=r*sin(a);
    return f.project({x,y:h-.22*x+.17*z,z});
  };
  for (let i=0;i<3;i++) {
    let prev=point(0,1.88+i*.065);
    for (let n=1;n<=144;n++) {
      const next=point(n/144*tau,1.88+i*.065);
      if ((next.depth>0)===front) f.fibre(prev,next,color,i===1?.43:.2,i===1?1:.55);
      prev=next;
    }
  }
  const ctx=f.ctx;
  ctx.fillStyle=color;
  for (const d of dust) {
    const p=point(d.angle+f.t*d.speed,d.radius,d.height);
    if ((p.depth>0)!==front) continue;
    const size=(.5+d.weight*1.25)*p.scale;
    ctx.globalAlpha=.25+.72*d.weight;
    ctx.fillRect(p.x,p.y,size,size);
    if(d.weight>.92) f.glow(color,p.x,p.y,6*p.scale,.9);
  }
  for(let n=0;n<4;n++) {
    const p=point(n*1.57+f.t*.31,1.945);
    if ((p.depth>0)===front) f.glow(color,p.x,p.y,15*p.scale,.94);
  }
}

function flare(f:Frame,p:Projected,color:string,r:number,power:number) {
  f.glow(color,p.x,p.y,r,power);
  const ctx=f.ctx;
  ctx.save();
  ctx.translate(p.x,p.y);
  ctx.scale(3,.045);
  f.glow(color,0,0,r,power*.65);
  ctx.restore();
}

export function projectScene(canvas:HTMLCanvasElement, container:HTMLElement) {
  const nodes=Array.from(container.querySelectorAll<HTMLButtonElement>("[data-module]"));
  let width=0;
  const pins=nodes.map(()=>({x:0,y:0}));
  function measure(){
    width=container.clientWidth;
    nodes.forEach((el,i)=>{
      pins[i]={x:el.offsetLeft,y:el.offsetTop};
    });
  }
  const ro=new ResizeObserver(measure);
  ro.observe(container);
  measure();

  let mode=1, selected:number[]=[], review=false, hot=-1;
  let clock=0, start=-10, active=-1, joining=false;
  let shot=0, shotYaw=0, slide=0;
  let yaw=0, pitch=0, zoom=1, turn=0, tilt=0, orbitAngle=0, magnify=0;
  let pointerX=0, pointerY=0;
  const amounts=packages.map(()=>0);
  const shades=packages.map(()=>0);
  const highlights=packages.map(()=>0);
  const space=createSpace(canvas,container,{
    fit:2.62,yaw:0,pitch:0,starTone:"#a2cfff",
    pose(t,dt,reduced){
      clock=t;
      const enter=reduced?1:smooth(t/1.9);
      const k=reduced?1:1-Math.exp(-dt/.34);
      const pulse=reduced?0:Math.sin(Math.PI*smooth((clock-start)/1.45));
      const side=active<0?0:Math.sign(pins[active].x-width/2);
      if(!reduced && hot===-1) orbitAngle+=dt*.21;
      yaw=mix(yaw,turn+(mode-1)*.23+(review?.22:0)+pointerX*.095,k);
      pitch=mix(pitch,tilt+(mode-1)*.085+pointerY*.06,k);
      zoom=mix(zoom,(review?1.06:1)+magnify,k);
      const direction=joining?1:-1;
      shot=mix(shot,pulse,reduced?1:1-Math.exp(-dt/.12));
      shotYaw=mix(shotYaw,side*direction*pulse,k);
      slide=mix(slide,side*pulse,k);
      return {
        yaw:.74+yaw+.25*Math.sin(orbitAngle)-(1-enter)*.92+shotYaw*.31,
        pitch:.46+pitch-(1-enter)*.32+.045*shot,
        zoom:zoom*(.54+.46*enter)*(1+.13*shot)*(width<=360?.88:1),
        focus:{x:.17*slide,y:0,z:0},
      };
    },
    draw(f){
      const {project,glow,fibre,t,dt,reduced,unit}=f;
      const tone=palette[mode];
      const center=project(origin);
      const damp=reduced?1:1-Math.exp(-dt/.24);
      const beat=.94+.06*Math.cos(t*2.5);
      const energy=selected.length/6;
      const expansion=(reduced?0:1-smooth(t/1.75))*.39;
      const split=.433+expansion+(1-mode)*.025;
      const radius=.321+(mode-1)*.025;
      glow(tone,center.x,center.y,unit*2.25,.29);
      orbit(f,false,tone);

      const blocks=corners.map((corner,i)=>({i,at:scaled(corner,split)}));
      const pc=corners.map(c=>project(scaled(c,.86+expansion)));
      for(const [i,j] of edges) fibre(pc[i],pc[j],"#a3dfff",.44,.86);
      for(const v of pc) glow("#adf6ff",v.x,v.y,13*v.scale,.92);

      // Each selected point travels along its own arc; rapid changes reverse in place.
      for(let i=0;i<6;i++){
        const chosen=selected.includes(i);
        const v=amounts[i]=reduced?Number(chosen):clamp(amounts[i]+(chosen?dt:-dt)/.95);
        const e=smooth(v);
        shades[i]=smooth((e-.58)/.42);
        const light=highlights[i]=mix(highlights[i],hot===i?1:0,damp);
        const c=packages[i].color;
        const pin=pins[i];
        const slot=project(blocks[slots[i]].at);
        const edge={...center,x:pin.x,y:pin.y};
        const inset=Math.min(.58,Math.max(.31,(f.width<550?57:102)/Math.max(1,Math.hypot(pin.x-center.x,pin.y-center.y))));
        const source={...edge,x:mix(pin.x,center.x,inset),y:mix(pin.y,center.y,inset)};
        const target=f.along(source,slot,e,i%2?.26:-.26);
        const weight=.15+light*.31+e*.42;
        fibre(edge,slot,c,weight,.85,i%2?.05:-.05);
        const glint=f.along(edge,slot,(t*.28+i*.17)%1,i%2?.05:-.05);
        glow(c,glint.x,glint.y,7,weight+.14);
        if(e<.995){
          const length=(f.width<550?3:6)*(1+light*.46+Math.sin(e*Math.PI)*1.32)*(1-shades[i]);
          const a=t*.57+i;
          const vertices=corners.map(({x,y,z})=>{
            const dx=Math.cos(a)*x+Math.sin(a)*z;
            const dz=-Math.sin(a)*x+Math.cos(a)*z;
            return {...slot,x:target.x+dx*length,y:target.y+(y*.88+dz*.48)*length};
          });
          for(const [a,b] of edges)fibre(vertices[a],vertices[b],c,.9-shades[i]*.85,.85);
          glow(c,target.x,target.y,22+light*14,.82);
        }
      }
      blocks.sort((a,b)=>project(a.at).depth-project(b.at).depth);
      for(const {i,at} of blocks) {
        const id=slots.indexOf(i);
        const power=id>=0?shades[id]:0;
        const color=power>.1?packages[id].color:i%3===0?"#80acff":tone;
        crystal(f,at,radius*(1+.045*power),color,power);
        if(power>0){
          const pos=project(at);
          glow(color,pos.x,pos.y,unit*.39,power*.55);
        }
        if(id>=0 && power>.04) fibre(center,project(at),color,power*.9,1.5);
      }
      flare(f,center,"#76dfff",unit*(.72-energy*.19)*beat,.84-.25*energy);
      flare(f,center,"#e0ffff",unit*.23,.86);
      orbit(f,true,tone);
    }
  });
  return {
    update(next:number[],level:number,summary:boolean) {
      const change=next.find(i=>!selected.includes(i))??selected.find(i=>!next.includes(i));
      if (change!==undefined) {
        active=change;
        joining=next.includes(change);
        start=clock;
      }
      selected=next;
      mode=level;
      review=summary;
      space.touch();
    },
    hover(i:number){hot=i;space.touch();},
    rotate(dx:number,dy:number){turn+=dx*.009;tilt=Math.min(.62,Math.max(-1.08,tilt+dy*.007));space.touch();},
    pointer(x:number,y:number){pointerX=x;pointerY=y;space.touch();},
    zoom(by:number){magnify=Math.min(.24,Math.max(-.23,magnify+by));space.touch();},
    reset(){turn=tilt=pointerX=pointerY=magnify=0;space.touch();},
    covered:space.setCovered,
    dispose(){ro.disconnect();space.dispose();},
  };
}
