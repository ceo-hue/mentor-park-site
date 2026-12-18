import { gpuFor } from "./gpu/layer";
import { lightSprite, seeded } from "@/app/support/sculptures";
import { worlds } from "@/app/support/worlds";
import type { Anchor } from "./constellation";
import { ease, mix, type Center, type Paint } from "./passage";

export function starfield(ctx:Paint, count:number) {
  const random=seeded(4964);
  const spark=lightSprite("#91ccff");
  const stars=Array.from({length:1150},()=>({
    x:random(),y:random(),z:random(),power:random()**6,
  }));
  gpuFor(ctx)?.particles.prepareStars(stars);
  const fragments=Array.from({length:count}).flatMap((_,i)=>Array.from({length:50},()=>({
    i,x:random()-.5,y:random()-.5,delay:random()*.03,d:random()*1.5+.55,
  })));
  function drawStars(p:number,advance:number,factor:number,w:number,h:number,t:number,px:number,py:number,origin:Center,anchors:Anchor[],reduced:boolean){
    ctx.fillStyle="#bedbff";
    const gpu=gpuFor(ctx);
    if(gpu)gpu.particles.stars(ctx.getTransform(),w,h,t,px,py,advance,factor);
    else for(const star of stars){
      const k=1+advance*star.z*1.48;
      const x=w*(.5+(star.x-.5)*k)+star.z*px*15;
      const y=h*(.5+(star.y-.5)*k)+star.z*py*15;
      if(x<0||x>w||y<0||y>h)continue;
      const size=.5+star.power*1.31;
      ctx.globalAlpha=(.25+.49*star.power+.13*Math.sin(t*.8+star.x*75))*factor;
      ctx.fillRect(x,y,size,size);
      if(star.power>.89)ctx.drawImage(spark,x-6,y-6,13,13);
    }
    if(!reduced&&p>.006&&p<.2){
      for(const f of fragments) {
        const a=anchors[f.i];
        const k=ease(.006+f.delay,.163+f.delay,p);
        const x=mix(a.x+f.x*100,origin.x,k)+f.y*k*190;
        const y=mix(a.y+f.y*40,origin.y,k)+f.x*k*230;
        ctx.globalAlpha=Math.sin(k*Math.PI)*.88;
        ctx.fillStyle=worlds[a.id].tone;
        ctx.fillRect(x,y,f.d,f.d);
      }
    }
  }
  return drawStars;
}
