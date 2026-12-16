import type { Framing } from "../scene-03/system";
import { worlds } from "@/app/support/worlds";
import { seeded } from "@/app/support/sculptures";
import { constellation, type Anchor, type Model } from "./constellation";
import { ease, mix, type Center } from "./passage";

export function approach(ctx:CanvasRenderingContext2D) {
  const models=constellation(ctx);
  const random=seeded(1382);
  const sparks=Array.from({length:245},()=>{
    const a=random()*Math.PI*2;
    return {x:Math.cos(a),y:Math.sin(a),d:random(),power:random()**4};
  });
  let panX=0,panY=0;

  let energy=0;

  function begin(id:Model) {
    energy=models.strength(id);
  }

  // Keep the original hover offset at take-off. Track the sculpture along
  // a shallow arc, then ease the lens back to the exact live destination.
  function pose(w:number,h:number,source:Anchor,f:number,end?:Framing) {
    const {id}=source;
    const mentor=id==="mentor",pmf=id==="pmf";
    const r=Math.min(w,h)*(mentor?.195:pmf?.272:.238);
    const out=ease(0,.5,f),into=mentor?ease(.415,.84,f):ease(.5,.935,f);
    const curve=Math.sin(Math.PI*ease(0,mentor?.855:1,f));
    const drift=(f-.5)*curve;
    const portrait=w<=h;
    const cx=w*(pmf && !portrait?.56:.5),cy=h*(portrait?.438:.47);
    const x=mix(mix(source.x+panX,cx,out),end?.x??cx,into);
    const y=mix(mix(source.y+panY,cy,out),end?.y??cy,into);
    const glide=ease(.025,.845,f);
    return {
      x:mentor && end ? mix(source.x+panX,end.x,glide) : x+drift*w*(pmf&&!portrait?.28:0),
      y:mentor && end ? mix(source.y+panY,end.y,glide)-h*curve*.135 :
        y-h*curve*(pmf?.035:0)+drift*h*(pmf&&portrait?-.32:0),
      r:mix(mix(source.r,r,out),end?.r??r,into),
      bank:curve*(mentor?-.13:.12)+(end?.bank??0)*into,
      turn:curve*(mentor?-.26:pmf?.31:-.18)+(end?.turn??0)*into,
      tilt:curve*.09+(end?.tilt??0)*into,
      strength:mix(energy,.45,ease(.03,.5,f))*(1-ease(.5,mentor?.84:.94,f)),
    };
  }

  function draw(w:number,h:number,home:Center,anchors:Anchor[],t:number,dt:number,
    animate:boolean,p:number,id:Model|null,f:number,background:()=>void,end?:Framing) {
    const key=models.step(dt,animate,id);
    const focus=anchors.find(a=>a.id===key);
    if(!id){
      const weight=animate?1-Math.exp(-dt*6):1;
      panX=mix(panX,animate&&focus?(home.x-focus.x)*.034:0,weight);
      panY=mix(panY,animate&&focus?(home.y-focus.y)*.034:0,weight);
    }
    const visible=1-ease(.006,.128,p);
    ctx.save();
    if(id && focus){
      const aim=pose(w,h,focus,f,end);
      const push=ease(.015,.56,f);
      ctx.translate(aim.x,aim.y);
      ctx.rotate(push*(focus.x>home.x?.1:-.1));
      ctx.scale(1+push*1.8,1+push*1.8);
      ctx.translate(-focus.x,-focus.y);
    }else ctx.translate(panX*visible,panY*visible);
    background();
    if(visible>0 && f<.33)models.draw(home,anchors,t,visible*(1-ease(0,.33,f)),id??undefined);
    ctx.restore();
  }

  function follow(w:number,h:number,source:Anchor,t:number,f:number,end?:Framing,alpha=1,output=ctx) {
    const {id}=source;
    const a=pose(w,h,source,f,end);
    const speed=Math.sin(Math.PI*ease(.015,.95,f))**2;
    const length=Math.hypot(w,h)*.64;
    output.save();
    output.translate(a.x,a.y);
    output.globalCompositeOperation="lighter";
    output.rotate(a.bank);
    // Only the nearest grains stretch, with an unobstructed centre.
    output.strokeStyle=worlds[id].tone;
    for(const s of sparks){
      const phase=(s.d+f*.64+t*.08)%1;
      const r=length*phase**2;
      const tail=r*(1-(.026+.093*s.power)*speed);
      output.globalAlpha=alpha*speed*(.14+s.power*.46)*Math.sin(phase*Math.PI)*ease(a.r*.77,a.r*1.45,r);
      output.lineWidth=.52+s.power*.84;
      output.beginPath();output.moveTo(tail*s.x,tail*s.y);output.lineTo(r*s.x,r*s.y);output.stroke();
    }
    const align=(id==="support"||id==="event")?ease(.5,.89,f):0;
    models.drawModel({id,x:0,y:0,r:a.r},t,alpha,a.strength,.055*speed,a.turn,a.tilt,output,align);
    output.restore();
  }

  // On a Next route change carry the live geometry, including its clock,
  // until the destination canvas has measured its actual framing.
  function carry(source:Anchor,time:number) {
    const layer=document.createElement("canvas");
    layer.setAttribute("aria-hidden","true");
    Object.assign(layer.style,{position:"fixed",inset:"0",width:"100%",height:"100%",
      zIndex:"1000",pointerEvents:"none"});
    const output=layer.getContext("2d")!;
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    const start=performance.now();
    let frame=0,ready=0,w=0,h=0;
    let receiver:HTMLCanvasElement|null=null;
    const stop=()=>{
      cancelAnimationFrame(frame);
      layer.remove();
      receiver?.style.removeProperty("opacity");
      for(const name of interrupts)window.removeEventListener(name,stop);
    };
    const interrupts=["pointerdown","wheel","keydown","pagehide"];
    function render(now:number){
      const elapsed=Math.max(0,now-start);
      if(reduce.matches||elapsed>2500){stop();return;}
      if(w!==innerWidth||h!==innerHeight){
        w=innerWidth;h=innerHeight;
        const dpi=Math.min(2,devicePixelRatio,2150/Math.max(w,h));
        layer.width=Math.round(w*dpi);layer.height=Math.round(h*dpi);
        output.setTransform(dpi,0,0,dpi,0,0);
      }
      const canvas=document.querySelector<HTMLCanvasElement>('[data-arrival-model="'+source.id+'"]');
      const rect=canvas?.getBoundingClientRect();
      const r=Number(canvas?.dataset.arrivalRadius);
      const target=rect?.width&&r>0?{x:rect.left+rect.width/2,y:rect.top+rect.height/2,
        r:r/(source.id==="event"?1.17:.93),turn:0,tilt:0,bank:0}:undefined;
      if(!ready && (target||elapsed>1100))ready=now;
      const u=ready?Math.min(1,(now-ready)/830):0;
      if(u>=1){stop();return;}
      output.clearRect(0,0,w,h);
      output.fillStyle="#040919";
      output.globalAlpha=1-ease(.18,.86,u);
      output.fillRect(0,0,w,h);
      const reveal=ease(.68,1,u);
      if(target && canvas){
        receiver=canvas;
        receiver.style.opacity=String(reveal);
      }
      follow(w,h,source,time+elapsed*.001,.5+u*.5,target,1-reveal,output);
      frame=requestAnimationFrame(render);
    }
    document.body.appendChild(layer);
    for(const name of interrupts)window.addEventListener(name,stop,{passive:true});
    render(start);
  }
  return {begin,draw,follow,carry,drawModel:models.drawModel,hover:models.hover,get busy(){return models.busy;}};
}
