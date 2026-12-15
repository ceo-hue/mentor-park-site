import { lightSprite, seeded, sculptures } from "@/app/support/sculptures";
import { ease, mix, type Center } from "./passage";

const tau = 2 * Math.PI;
const { sin, cos, min, max } = Math;
const colors = ["#69ffe2","#c2a3ff","#86caff"];

export function discovery(ctx: CanvasRenderingContext2D) {
  const random=seeded(1213);
  const lights=colors.map(lightSprite);
  const drawModel=sculptures(ctx);
  const particles=Array.from({length:2220},(_,i)=>{
    const id=i%3, angle=tau*random(), b=Math.acos(2*random()-1);
    let x=sin(b)*cos(angle),y=sin(b)*sin(angle),z=cos(b);
    if(id===0) {
      const side=i%2?1:-1;
      const radius=random()**2;
      x=side*(.46+radius*(.33+.44*cos(angle)));
      y=.71*radius*sin(angle)-.19*side;
      z*=.5;
    }
    if(id===2) {
      const k=.62/max(Math.abs(x),Math.abs(y),Math.abs(z));
      x*=k;y*=k;z*=k;
    }
    return { id, x, y, z, angle, u:random(), v:random(), speed:.35+random()*.65, power:random()**5 };
  });
  // The violet sphere is built from rotating, corrugated lines of latitude.
  function energy(c:Center, t:number, opacity:number) {
    ctx.save();
    ctx.translate(c.x,c.y);
    ctx.rotate(-.38);
    const r=c.r*.88;
    for(let i=1;i<44;i++){
      const a=Math.PI*i/44;
      ctx.beginPath();
      for(let j=0;j<=100;j++) {
        const b=tau*j/100;
        const wave=1+.092*sin(b*4+a*5+t*.82)*sin(a)+.035*cos(3*a-b*7+t*.5);
        const x=r*wave*sin(a)*cos(b);
        const y=r*wave*(cos(a)*.85+sin(a)*sin(b)*.48);
        ctx.lineTo(x,y);
      }
      ctx.globalAlpha=opacity*(.25+.12*cos(i*.8));
      ctx.strokeStyle=i%3===0 ? "#ffb7fb" : "#b990ff";
      ctx.lineWidth=.85;
      ctx.stroke();
    }
    for(let i=0;i<3;i++){
      const a=t*.35+i*tau/3;
      ctx.globalAlpha=.6*opacity;
      ctx.strokeStyle="#d8cbff";
      ctx.beginPath();ctx.ellipse(0,0,r*1.22,r*.27,.3*i,0,tau);ctx.stroke();
      const x=r*1.22*cos(a), y=r*.27*sin(a);
      ctx.drawImage(lights[1],x-15,y-15,30,30);
    }
    ctx.globalAlpha=opacity;
    ctx.drawImage(lights[1],-r,-r,2*r,2*r);
    ctx.restore();
  }

  return (w:number,h:number,centers:Center[],p:number,t:number,q=0,focus?:Center) => {
    if(p<.286 || q>=.175) return;
    const dissolve=1-ease(.004,.08,q);
    const flight=ease(.337,.461,p);
    const approach=ease(.306,.546,p);
    const settle=ease(.63,.915,p);
    const flash=ease(.363,.439,p)*(1-ease(.439,.553,p));
    const veil=ease(.45,.568,p)*(1-ease(.646,.79,p));
    const startX=w*.5, startY=h*.5;
    ctx.save();
    ctx.globalCompositeOperation="lighter";
    if(flash>0) {
      ctx.save();
      ctx.translate(startX,startY);
      ctx.rotate(-.08);
      ctx.scale(1,.24+.6*flash);
      const r=max(w,h)*.64;
      const glow=ctx.createRadialGradient(0,0,0,0,0,r);
      glow.addColorStop(0,"#a3f8ff");glow.addColorStop(.21,"#558effb2");
      glow.addColorStop(.55,"#532baa59");glow.addColorStop(1,"#345aff00");
      ctx.globalAlpha=flash*.48;ctx.fillStyle=glow;
      ctx.fillRect(-r,-r,2*r,2*r);
      ctx.restore();
    }

    centers.forEach((center,i)=>{
      const reveal=ease(.664+i*.023,.828+i*.024,p)*dissolve;
      if(!reveal) return;
      const r=center.r*1.96;
      const glow=ctx.createRadialGradient(center.x,center.y,0,center.x,center.y,r);
      glow.addColorStop(0,colors[i]+"63");glow.addColorStop(.55,colors[i]+"15");glow.addColorStop(1,colors[i]+"00");
      ctx.globalAlpha=reveal;ctx.fillStyle=glow;
      ctx.fillRect(center.x-r,center.y-r,r*2,r*2);
    });
    for(const dot of particles){
      const k=dot.id;
      const dest=centers[k];
      const lock=ease(.63+.045*dot.speed+.015*k,.828+.08*dot.speed+.02*k,p);
      // Fly out of the ring, drift, then converge into a fixed local model.
      // Every sample has a stable destination for a reversible scroll.
      const zoom=.16+approach**1.8*(.48+.76*dot.speed);
      const spin=(1-approach)*.36+sin(t*.19+dot.angle)*.025;
      const a=(dot.u-.5)*w*1.25;
      const b=(dot.v-.5)*h*1.23;
      const sx=startX+(a*cos(spin)-b*sin(spin))*zoom+sin(t*.31+dot.angle)*9;
      const sy=startY+(b*cos(spin)+a*sin(spin))*zoom+cos(t*.24+dot.angle)*9;
      const yaw=k===2 ? .72+t*.19 : k===1 ? t*.14 : .14*sin(t*.46);
      const u=dot.x*cos(yaw)+dot.z*sin(yaw);
      const v=dot.z*cos(yaw)-dot.x*sin(yaw);
      const size=dest.r*(k===1 ? .89 : k===2 ? .82 : .95);
      const dx=dest.x+size*u;
      const dy=dest.y+size*(k===2 ? dot.y*.86+v*.51 : dot.y);
      const bend=sin(lock*Math.PI)*min(w,h)*.16;
      let x=mix(sx,dx,lock)+bend*cos(dot.angle);
      let y=mix(sy,dy,lock)+bend*sin(dot.angle);
      if(q>0 && focus) {
        // Keep the same grain as it leaves its sculpture and spirals onto the globe.
        const f=ease(.006+.032*dot.u,.115+.051*dot.speed,q);
        const a=dot.angle+f*3.8+k*tau/3;
        const latitude=2*dot.v-1;
        const spread=sin(f*Math.PI)*min(w,h)*(.08+.16*dot.speed);
        x=mix(x,focus.x+focus.r*1.34*cos(a)*Math.sqrt(1-latitude**2),f)+spread*cos(a);
        y=mix(y,focus.y+focus.r*1.34*latitude,f)+spread*sin(a)*.72;
      }
      if(x<0||x>w||y<0||y>h) continue;
      const value=(.35+dot.power*.8)*flight*(1-veil*.67)*(1-lock*.56);
      const diameter=(.5+dot.power*1.65)*(1+flash*1.5)*min(1.2,w/740+.32);
      ctx.globalAlpha=min(1,value*(1+2.3*(1-dissolve)))*(1-ease(.119,.175,q));
      if(flash>.035){
        const trail=flash*dot.speed**3*.11;
        ctx.beginPath();
        ctx.moveTo(x+(startX-x)*trail,y+(startY-y)*trail);
        ctx.lineTo(x,y);
        ctx.strokeStyle=colors[k];ctx.lineWidth=diameter*.48;
        ctx.stroke();
      }
      if(dot.power>.74) {
        const s=diameter*4.5;
        ctx.drawImage(lights[k],x-s,y-s,s*2,s*2);
      }else{
        ctx.fillStyle=colors[k];ctx.fillRect(x,y,diameter,diameter);
      }
    }

    if(settle>0) {
      for(let i=0;i<2;i++){
        const a=centers[i], b=centers[i+1];
        const vertical=Math.abs(a.x-b.x)<5;
        const line=ctx.createLinearGradient(a.x,a.y,b.x,b.y);
        line.addColorStop(0,colors[i]);line.addColorStop(1,colors[i+1]);
        for(let j=-3;j<=3;j++){
          const offset=j*a.r*.09;
          ctx.beginPath();
          ctx.moveTo(a.x,a.y);
          ctx.quadraticCurveTo((a.x+b.x)*.5+(vertical?offset:0),(a.y+b.y)*.5+(vertical?0:offset),b.x,b.y);
          ctx.strokeStyle=line;
          ctx.globalAlpha=(j===0 ? .54 : .1)*ease(.819,.977,p)*dissolve;
          ctx.lineWidth=.8;ctx.stroke();
        }
        const phase=(t*.33+settle+i*.34)%1;
        ctx.globalAlpha=ease(.82,.96,p)*dissolve;
        ctx.drawImage(lights[i],mix(a.x,b.x,phase)-14,mix(a.y,b.y,phase)-14,28,28);
      }
      centers.forEach((c,i)=>{
        const alpha=ease(.73+i*.027,.885+i*.026,p)*mix(.68,1,ease(33,78,c.r))*dissolve;
        if(!alpha) return;
        const r=c.r*mix(.7,1,alpha);
        if(i===1) energy({...c,r},t,alpha);
        else drawModel(i===0?'mentor':'project',c.x,c.y,r,t,0,0,alpha);
      });
    }
    ctx.restore();
  };
}
