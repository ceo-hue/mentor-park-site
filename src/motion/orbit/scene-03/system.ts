import { gpuFor } from "../scene-02/gpu/layer";
import type { FieldModels } from "../scene-02/discovery";
import { lightSprite, seeded } from "@/app/support/sculptures";
import { ease, mix, type Center } from "../scene-02/passage";
import { planetPose, type Shot } from "../scene-04/camera";
import { destinations, landing, legs } from "../scene-04/route";

const { sin, cos, PI, min, max, sqrt } = Math;
const tau=2*PI;
const radii=[1.42,1.82,2.24,2.64];
const tilt=[-.39,.63,-1.03,.08];
const nodeAngle=[.5,2.8,2.36,.78];
export type Framing = Center & { bank:number; turn:number; tilt:number };
// Per service planet (support, mentor, event, pmf): resting tilt, model scale, dust bank and tilt, dust layers.
const rest=[-.32,.46,-.72,.3];
const scaleOf=[1.14,1.06,1.16,1.1];
const bankOf=[1.13,-.25,.83,-.6];
const dustTilt=[.24,.24,.46,.3];
const layers=[2,3,3,3];
const sun=4;
// The PMF wave from the hero settles into the PMF planet of the journey.
const pmfStop=destinations.findIndex(d=>d.world==="pmf");

export function solarSystem(ctx:CanvasRenderingContext2D, globe:HTMLImageElement, colors:string[], stops:number[], drawField:FieldModels) {
  // The service planets share the four service colours; the extra light is the sunrise.
  const lights=[...colors,"#ffce93"].map(lightSprite);
  const fieldLights=lights;
  const fieldTones=colors;
  const rnd=seeded(1703);
  const dust=radii.map(()=>Array.from({length:670},()=>({
    angle:rnd()*tau, offset:(rnd()-.5)**3*.45, power:rnd()**5, speed:rnd()*.045,
  })));
  gpuFor(ctx)?.bands.prepare(dust);
  const data=Array.from({length:220},()=>({
    a:rnd()*tau,phase:rnd(), speed:.12+rnd()*.17, power:rnd()**3
  }));
  function flare(i:number,x:number,y:number,r:number,power:number,field=false) {
    if(power<=0)return;
    ctx.globalAlpha=min(1,power);
    ctx.drawImage(field?fieldLights[i]:lights[i],x-r,y-r,2*r,2*r);
  }

  function sphere(x:number,y:number,r:number,alpha:number,t:number) {
    if(r<.3||alpha<=0)return;
    const color="#90dcff";
    ctx.save();
    ctx.translate(x,y);
    ctx.globalAlpha=alpha;
    const halo=ctx.createRadialGradient(0,0,r*.95,0,0,r*2.2);
    halo.addColorStop(0,color+"ad");halo.addColorStop(.12,color+"48");
    halo.addColorStop(.42,color+"14");halo.addColorStop(1,color+"00");
    ctx.fillStyle=halo;
    ctx.fillRect(-r*2.2,-r*2.2,r*4.4,r*4.4);
    ctx.globalCompositeOperation="source-over";
    if(globe.naturalWidth)ctx.drawImage(globe,-r,-r,2*r,2*r);
    const shade=ctx.createRadialGradient(-.35*r,-.73*r,0,0,0,1.08*r);
    shade.addColorStop(0,color+"59");shade.addColorStop(.44,"#03152e19");
    shade.addColorStop(.82,"#03091bc2");shade.addColorStop(1,color+"9f");
    ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fillStyle=shade;ctx.fill();
    ctx.lineWidth=max(.68,r*.012);
    ctx.strokeStyle=color;ctx.stroke();
    ctx.globalCompositeOperation="lighter";
    {
      // Tiny points on the near hemisphere rotate at a different speed from the satellites.
      for(const d of data){
        const a=d.a+t*.083;
        if(sin(a)<0)continue;
        const b=d.phase*2-1;
        const x=cos(a)*sqrt(1-b*b)*r;
        ctx.fillStyle=color;ctx.globalAlpha=alpha*(.14+d.power*.49);
        ctx.fillRect(x,b*r,1,1);
      }
    }
    flare(0,-.48*r,-.875*r,r*.65,alpha*.72);
    ctx.restore();
  }

  function satellite(x:number,y:number,size:number,index:number,power:number,active:number,t:number,field=false){
    const tone=field?fieldTones[index]:colors[index];
    ctx.save();
    ctx.translate(x,y);
    ctx.globalCompositeOperation="lighter";
    flare(index,0,0,size*6,power*.68,field);
    ctx.strokeStyle=tone;
    ctx.lineWidth=1;
    if(!field && index===3) {
      for(let i=0;i<3;i++){
        const k=(t*.37+i/3)%1;
        ctx.globalAlpha=power*active*(1-k)**2;
        ctx.beginPath();ctx.arc(0,0,size*(1.22+6*k),0,tau);ctx.stroke();
      }
    }
    if(!field && index===2) {
      const u=t*.44;
      const vertices=Array.from({length:8},(_,i)=>{
        const a=i&1?1:-1,b=i&2?1:-1,c=i&4?1:-1;
        return [(a*cos(u)+c*sin(u))*size,(b*.9+(c*cos(u)-a*sin(u))*.43)*size];
      });
      ctx.globalAlpha=power;
      vertices.forEach(([x,y],i)=>{
        for(const bit of [1,2,4]) if(!(i&bit)){
          const [a,b]=vertices[i|bit];
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();
        }
        flare(index,x,y,size*.52,power);
      });
    } else {
      const g=ctx.createRadialGradient(-size*.5,-size*.6,0,0,0,size);
      g.addColorStop(0,"white");g.addColorStop(.37,tone);g.addColorStop(.9,"#101935");g.addColorStop(1,tone);
      ctx.globalCompositeOperation="source-over";ctx.globalAlpha=power;
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,size,0,tau);ctx.fill();ctx.stroke();
      if(!field && index===1){
        ctx.globalCompositeOperation="lighter";
        ctx.beginPath();ctx.ellipse(0,0,size*2,size*.53,-.57,0,tau);ctx.stroke();
      }
    }
    ctx.restore();
  }

  return (focus:Center,worlds:Center[],q:number,t:number,mx:number,my:number,width:number,height:number,hover:number[],voyage?:Shot,followPmf=false)=>{
    let framing:Framing|undefined;
    const gpu=gpuFor(ctx);
    const assembled=ease(.075,.166,q);
    const retreat=ease(.8,.957,q);
    const opacity=assembled*(1-ease(.861,.953,q));
    const shot=ease(.13,.79,q);
    const r=focus.r*(1.35-.39*shot)*(1-.9*retreat);
    const x=mix(focus.x,width*.5,retreat);
    const y=mix(focus.y,height*.47,retreat);
    ctx.save();
    ctx.globalCompositeOperation="lighter";
    if(opacity>0){
      ctx.save();
      ctx.translate(x,y);
      const camera=.2*sin(shot*4.6)+.053*mx+.034*sin(t*.24);
      function ring(i:number,front:boolean) {
        const amount=ease(stops[i]-.085,stops[i]-.002,q);
        if(!amount)return;
        const active=1-ease(.06,.13,Math.abs(q-stops[i]));
        const a=tilt[i]+camera;
        const u=cos(a),v=sin(a);
        const incline=.43+.12*sin(i*3.4+shot*5)+my*.045;
        const depth=sqrt(1-incline**2);
        // Plane inclination, orbital rotation and camera depth are independent.
        function point(angle:number,offset=0){
          const radius=radii[i]+offset;
          const k=9/(9-sin(angle)*radius*depth);
          const dx=radius*cos(angle)*r*k,dy=radius*sin(angle)*r*incline*k;
          return {x:u*dx-v*dy,y:u*dy+v*dx,k};
        }
        const start=front?0:PI;
        const end=min(start+PI,tau*amount);
        if(end<=start)return;
        const power=opacity*(front?1:.66);
        const tone=colors[i];
        // The foreground arcs cross the opaque globe on the 2D layer.
        if (gpu && !front) {
          const matrix=ctx.getTransform().rotateSelf(a*180/PI);
          gpu.bands.draw(matrix,{ service:false,index:i,t,start,end,radius:r,tilt:incline,
            orbit:radii[i],phase:shot*.85,power,color:tone,emphasis:active });
        } else {
          ctx.strokeStyle=tone;
          for(let j=-2;j<=2;j++) {
            ctx.beginPath();
            for(let s=0;s<=94;s++){
              const p=point(mix(start,end,s/94),j*.021);
              ctx.lineTo(p.x,p.y);
            }
            ctx.globalAlpha=power*(j===0?.46+.44*active:.06+.07*active);
            ctx.lineWidth=j===0?1.22:.75;
            ctx.stroke();
          }
          ctx.fillStyle=tone;
          for(const d of dust[i]){
            const angle=(d.angle+t*(.062+d.speed)+shot*.85)%tau;
            if(angle<start||angle>end)continue;
            const p=point(angle,d.offset);
            const size=(.6+1.3*d.power)*p.k*min(1.3,r/62);
            ctx.globalAlpha=power*(.22+.55*d.power)*(.54+.46*active);
            ctx.fillRect(p.x,p.y,size,size);
            if(d.power>.82)flare(i,p.x,p.y,size*4,power*(.3+.5*active));
          }
        }
        const edge=point(end);
        flare(i,edge.x,edge.y,r*.44,power*sin(amount*PI));
        const angle=nodeAngle[i]+.19*sin(t*.26+i)+.42*(shot-.5);
        if(angle>=start&&angle<end){
          const p=point(angle);
          const reveal=ease(0,.36,end-angle);
          satellite(p.x,p.y,max(2.5,r*.092*p.k)*(1+active*.68),i,power*reveal,active,t);
          if(i===1||i===2){
            for(let j=0;j<50;j++){
              const f=j/50;
              const tail=point(angle-f*1.25);
              flare(i,tail.x,tail.y,r*.08,active*power*(1-f)**2*.58);
            }
          }
        }
      }
      const stream=opacity*(1-ease(.235,.315,q));
      if(stream>0)for(const d of data) {
        const k=(d.phase+d.speed*t+q*3)%1;
        const angle=d.a+.54*k;
        const distance=(2.68-k*1.74)*r;
        flare(0,cos(angle)*distance,sin(angle)*distance*.69,(.04+d.power*.1)*r,stream*sin(PI*k));
      }
      for(let i=0;i<4;i++)ring(i,false);
      sphere(0,0,r*mix(.52,1,assembled),opacity,t);
      for(let i=0;i<4;i++)ring(i,true);
      ctx.restore();
    }
    const poses=voyage && voyage.travel>0 ? worlds.map((p,i)=>planetPose(p,i,voyage,width,height)) : null;
    if(voyage && poses && voyage.blend>0 && voyage.blend<1){
      const a=poses[voyage.from-1], b=poses[voyage.to-1];
      if(a && b) {
        // These paths are reversible. The head follows camera travel, not elapsed time.
        const u=voyage.blend;
        const power=sin(u*PI)**2;
        const track=ctx.createLinearGradient(a.x,a.y,b.x,b.y);
        track.addColorStop(0,fieldTones[voyage.from-1]);
        track.addColorStop(.5,"#f3fbff");
        track.addColorStop(1,fieldTones[voyage.to-1]);
        const bend=min(width,height)*.23;
        ctx.save();
        ctx.strokeStyle=track;
        for(let k=-4;k<=4;k++) {
          const offset=bend*(1+k*.044);
          ctx.beginPath();
          ctx.moveTo(a.x,a.y);
          ctx.bezierCurveTo(mix(a.x,b.x,.31),a.y-offset,mix(a.x,b.x,.69),b.y+offset,b.x,b.y);
          ctx.lineWidth=k===0?1.6:.65;
          ctx.globalAlpha=power*(k===0?.84:.17);
          ctx.stroke();
        }
        for(let n=0;n<120;n++){
          const f=u-n*.0022;
          if(f<=0)break;
          const dx=mix(a.x,b.x,3*(1-f)**2*f*.31+3*(1-f)*f*f*.69+f**3);
          const dy=mix(a.y,b.y,f*f*(3-2*f))+3*bend*(1-f)*f*(2*f-1);
          flare(voyage.to-1,dx,dy,n===0?54:9,power*(1-n/120)**3,true);
        }
        ctx.restore();
      }
    }
    const port=1-ease(0,.8,voyage?.travel??0);
    const overview=ease(.89,.994,q)*port;
    if(overview>0){
      for(let i=0;i<worlds.length-1;i++){
        const a=worlds[i],b=worlds[i+1];
        const vertical=Math.abs(a.x-b.x)<5;
        const line=ctx.createLinearGradient(a.x,a.y,b.x,b.y);
        line.addColorStop(0,fieldTones[i]);line.addColorStop(1,fieldTones[i+1]);
        ctx.strokeStyle=line;
        for(let j=-3;j<=3;j++){
          const offset=j*a.r*.07;
          ctx.beginPath();
          ctx.moveTo(a.x,a.y);
          ctx.quadraticCurveTo((a.x+b.x)*.5+(vertical?offset:0),(a.y+b.y)*.5+(vertical?0:offset),b.x,b.y);
          ctx.globalAlpha=overview*(j===0?.48:.105);ctx.lineWidth=.85;ctx.stroke();
        }
        const phase=(t*.33+i*.35)%1;
        flare(i,mix(a.x,b.x,phase),mix(a.y,b.y,phase),18,overview,true);
      }
    }
    const strongest=Math.max(...hover);
    worlds.forEach((dest,i)=>{
      const pose=poses?.[i];
      const reveal=ease(.849+i*.014,.966+i*.014,q)*(pose?.opacity??1);
      if(!reveal)return;
      const detail=pose?.detail??0;
      const cx=(pose?.x??mix(x,dest.x,reveal))+detail*mx*6;
      const cy=(pose?.y??mix(y,dest.y,reveal))+detail*my*6;
      const radius=pose?.r??dest.r*(.25+.75*reveal);
      const angle=(pose?.angle??rest[i])+detail*(.041*sin(t*.28)+.04*mx);
      const descent=voyage ? ease(.09,.47,voyage.to===legs?voyage.blend:voyage.from===legs?1-voyage.blend:0) : 0;
      const emphasis=hover[i]*port;
      const visible=reveal*(1-descent)*(1-.45*(strongest-hover[i])*port);
      const orbitLight=visible*detail;
      for(const front of [false,true]){
        if(front && visible>0) {
          const scale=scaleOf[i]*(1+.13*emphasis);
          const bank=(angle-rest[i])*.28;
          const turn=detail*.16*mx,tilt=detail*.13*my;
          if(followPmf && i===pmfStop) {
            // The travelling wave occupies this pose until it settles.
            framing={x:cx,y:cy,r:radius*scale,bank,turn,tilt};
          } else {
            ctx.save();
            ctx.translate(cx,cy);
            ctx.rotate(bank);
            drawField(i,{x:0,y:0,r:radius*scale},t,visible,emphasis,turn,tilt);
            ctx.restore();
          }
        }
        if(front && i===landing && descent>0) {
          // Bring the atmospheric limb to the same altitude as the sun in the city.
          const top=cy-radius;
          const depth=min(height,radius*3);
          const sky=ctx.createRadialGradient(cx,cy,radius-depth*.3,cx,cy,radius+depth*.34);
          sky.addColorStop(0,"#04091d");sky.addColorStop(.38,"#0a1d4b");
          sky.addColorStop(.45,"#477cbc");sky.addColorStop(.468,"#ffe2bc");
          sky.addColorStop(.48,"#fcac7c");sky.addColorStop(.52,"#926ea5");
          sky.addColorStop(.65,"#3463a871");sky.addColorStop(1,"#10225400");
          ctx.save();
          ctx.globalCompositeOperation="source-over";
          ctx.globalAlpha=descent;
          ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
          ctx.globalCompositeOperation="lighter";
          flare(sun,cx,top,height*.165,descent);
          flare(sun,cx,top,height*.044,descent);
          ctx.restore();
        }
        if(!orbitLight)continue;
        ctx.save();ctx.translate(cx,cy);ctx.rotate(angle);
        const a=front?0:PI;
        if(detail>.01) {
          // Project independent dust bands on both sides of the planet.
          const power=orbitLight;
          for(let layer=0;layer<layers[i];layer++) {
            ctx.save();
            const bank=bankOf[i]*layer+.055*sin(.27*t+layer);
            ctx.rotate(bank);
            const tilt=dustTilt[i]+.032*my+.028*cos(t*.29+layer);
            function project(a:number,drift=0) {
              const depth=sin(a);
              const k=1/(1-.154*depth);
              const size=radius*(1.52+layer*.155+drift)*k;
              return {x:cos(a)*size,y:depth*size*tilt,k};
            }
            if (gpu) {
              gpu.bands.draw(ctx.getTransform(),{ service:true,index:layer,t,start:a,end:a+PI,
                radius,tilt,orbit:1.52+layer*.155,phase:layer,power,color:fieldTones[i],emphasis:0 });
            } else {
              ctx.beginPath();
              for(let n=0;n<=116;n++){
                const p=project(a+PI*n/116);
                ctx.lineTo(p.x,p.y);
              }
              ctx.strokeStyle=fieldTones[i];ctx.lineWidth=.85;
              ctx.globalAlpha=power*(front?.24:.13);
              ctx.stroke();
              for(const particle of dust[layer]){
                const rad=(particle.angle+t*(.054+particle.speed)+layer)%tau;
                if((sin(rad)>0)!==front)continue;
                const p=project(rad,particle.offset*3);
                const size=(.57+particle.power*1.4)*p.k;
                ctx.globalAlpha=power*(.13+.36*particle.power);
                ctx.fillStyle=fieldTones[i];
                ctx.fillRect(p.x,p.y,size,size);
                if(particle.power>.88)flare(i,p.x,p.y,size*4,power*.5,true);
              }
            }
            const azimuth=(t*.135+1+layer*2.38)%tau;
            if((sin(azimuth)>0)===front) {
              const p=project(azimuth);
              satellite(p.x,p.y,radius*.048*p.k,i,power,1,t,true);
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }
    });
    ctx.restore();
    return framing;
  };
}
