import { gpuFor } from "./gpu/layer";
import { ringDensity, ringHue } from "./gpu/saturn";
import { lightSprite, seeded } from "@/app/support/sculptures";

export const mix = (a: number, b: number, t: number) => a+(b-a)*t;
export function ease(a: number, b: number, x: number) {
  const t = Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*t*(10+t*(6*t-15));
}
export type Paint = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Center = { x: number; y: number; r: number };
const {PI, sin, cos, sqrt, min, max} = Math;
const tau = PI*2;

export function passage(ctx: Paint, globe: HTMLImageElement | ImageBitmap) {
  const random = seeded(6762);
  const sparks = [lightSprite("#80faff"),lightSprite("#d6abff"),lightSprite("#7aa1ff")];
  const bands = [1.47,1.51,1.685,1.72,1.85];
  const rocks = Array.from({length:7400}, (_,i) => {
    const close = i >= 3200;
    return {
      a:close ? 2.38+(random()+random()-1)*.86 : random()*tau,
      ring:bands[i%5]+(random()-.5)*.064,
      lift:(random()+random()-1)*(close ? .094 : .025),
      power:random()**5, color:i%3, close,
    };
  });
  // The Canvas2D version of the ring's bands, from the same densities.
  const lines = Array.from({length:56},(_,i) => {
    const ring=1.37+i*.015;
    return { ring, power:ringDensity(ring)*.55, violet:ringHue(ring)>.5 };
  });

  gpuFor(ctx)?.orbit.prepare(rocks);

  // The angular grid is fixed. Reuse its samples across all the bands.
  function grid(n: number) {
    return Array.from({length:n+1},(_,i)=>({s:sin(PI*i/n), c:cos(PI*i/n)}));
  }
  const distant=grid(84), near=grid(180);
  // During the entire shot drift / ring lies in [-.05, .15]. Only rocks
  // near the horizon can change sides. Keep the original order and seed.
  const frontRocks=rocks.filter(r=>r.a<=PI+.05 || r.a>=tau-.15);
  const backRocks=rocks.filter(r=>r.a>=PI-.15 || r.a<=.05);

  return function draw(w:number, h:number, home:Center, p:number, t:number,
    color:string, mx:number, my:number) {
    if (p>=.555) return;
    const focus = ease(.01,.28,p);
    const bank = ease(.095,.455,p);
    const arrival = ease(.22,.448,p);
    const leave = ease(.391,.57,p);
    const theta = 2.38;
    // All lengths in planet radii. The camera crosses the near side at
    // radius 1.60, between the two densest bands. The ring plane is inclined
    // to the image plane; each grain has its own distance to the camera.
    const incline = .248 + .027*mx*(1-focus);
    const depth = sqrt(1-incline*incline);
    const camX = cos(theta)*1.60*ease(.085,.435,p)-.74*leave;
    const camY = sin(theta)*1.60*incline*arrival + .43*leave;
    const roll = mix(-.391 + my*.045+sin(t*.11)*.028,-.065,bank);
    const perspective = ease(.045,.29,p);
    const travel = Math.max(0,(p-.035)/.39);
    const distance = 5-(5-sin(theta)*1.60*depth)*travel**1.65;
    const focal = home.r*5;
    const cx = mix(home.x + mx*home.r*.04,w/2,focus);
    const cy = mix(home.y + (my*.035+.018*sin(t*.57))*home.r,h/2,focus);
    const opacity = 1-ease(.40,.555,p);
    const exposure = mix(.43,1,ease(48,144,home.r));
    const radius = focal/max(.38,distance);
    const x0 = -camX*radius, y0 = -camY*radius;
    const drift = (1-focus)*.07*sin(t*.24) + p*.21;
    ctx.save();
    ctx.translate(cx,cy);
    ctx.rotate(roll);
    ctx.globalCompositeOperation="lighter";

    function ring(front:boolean) {
      const samples=p<.18 ? distant : near;
      const sign=front?1:-1;
      const side = front ? 1 : 1-ease(.24,.355,p);
      if(!side) return;
      const fade = (1-ease(.276,.424,p))*side;
      if (fade>0) {
        for(const line of lines) {
          ctx.beginPath();
          let first=true;
          const ringRadius=line.ring*sign;
          for(const sample of samples) {
            const v = sample.s*ringRadius;
            const d = distance-v*perspective*depth;
            if(d<.07) { first=true; continue; }
            const x=(sample.c*ringRadius-camX)*focal/d;
            const y=(v*incline-camY)*focal/d;
            if(first) ctx.moveTo(x,y); else ctx.lineTo(x,y);
            first=false;
          }
          ctx.strokeStyle=line.violet ? "#b3a6d2" : "#d8c4ae";
          ctx.lineWidth=Math.max(.8,home.r*.008);
          ctx.globalAlpha=line.power*fade;
          ctx.stroke();
        }
      }
      const dense = ease(.185,.354,p)*.74;
      const extent = Math.hypot(w,h);
      const rollCos=cos(roll), rollSin=sin(roll);
      for(const rock of front ? frontRocks : backRocks) {
        if(rock.close && !dense) break;
        const a=rock.a+drift/rock.ring;
        const v=sin(a)*rock.ring;
        if((v>=0)!==front) continue;
        const d=distance-perspective*(v*depth-rock.lift*incline);
        if(d<.026) continue;
        const magnify=5/d;
        const x=(cos(a)*rock.ring-camX)*home.r*magnify;
        const y=(v*incline+rock.lift*depth-camY)*home.r*magnify;
        if(Math.abs(x)>extent || Math.abs(y)>extent) continue;
        // Reject offscreen grains before changing paint state. Allow for
        // the glow, trailing streak and camera pan during the approach.
        if(p>=.128) {
          const screenX=x*rollCos-y*rollSin+cx, screenY=x*rollSin+y*rollCos+cy;
          const pad=magnify>6?70+extent*.19:26;
          if(screenX < -pad || screenX>w+pad || screenY < -pad || screenY>h+pad)continue;
        }
        const size=min(16,(.55+1.65*rock.power)*magnify**.54);
        ctx.globalAlpha=opacity*side*exposure*(rock.close?dense:1)*(.35+.54*rock.power)*min(1,d*6);
        const tint=rock.color===1 ? "#c1a3ff" : color;
        if (magnify>6) {
          // Short projected trails grow with proximity, not scroll velocity.
          const trail=min(.19,(magnify-6)*.004);
          ctx.beginPath();
          ctx.moveTo(x*(1-trail),y*(1-trail));
          ctx.lineTo(x,y);
          ctx.strokeStyle=tint;
          ctx.lineWidth=size*.48;
          ctx.stroke();
        }
        if(rock.power>.77 || magnify>13) {
          const r=size*4.1;
          ctx.drawImage(sparks[rock.color],x-r,y-r,2*r,2*r);
        } else {ctx.fillStyle=tint;ctx.fillRect(x,y,size,size);}
      }
      for(let i=0;i<4 && fade>0;i++) {
        const a=t*.39+i*1.57;
        const v=sin(a)*1.69;
        if((v>=0)!==front) continue;
        const d=distance-perspective*v*depth;
        if(d<.12) continue;
        const x=(cos(a)*1.69-camX)*focal/d;
        const y=(v*incline-camY)*focal/d;
        const b=21*min(2,5/d);
        ctx.globalAlpha=fade;
        ctx.drawImage(sparks[i%2],x-b,y-b,b*2,b*2);
      }
    }
    const gpu=gpuFor(ctx);
    if(gpu) {
      gpu.orbit.draw(ctx.getTransform(),{
        camX,camY,distance,focal,incline,depth,perspective,drift,roll,opacity,exposure,
        // From afar only a sparkle on the ring, all of it by the dive.
        dust:mix(.42,1,ease(.04,.2,p)),
        dense:ease(.185,.354,p)*.74,back:1-ease(.24,.355,p),fade:1-ease(.276,.424,p),
        globe:{x:x0,y:y0,r:radius},alpha:1-ease(.32,.476,p),color,t,
      });
    } else {
      ring(false);
      if(distance>.01 && p<.49) {
        ctx.save();
        ctx.translate(x0,y0);
        ctx.rotate(-roll);
        const a=1-ease(.32,.476,p);
        ctx.globalAlpha=a;
        const halo=ctx.createRadialGradient(0,0,radius*.93,0,0,radius*1.9);
        halo.addColorStop(0,"#5fb4ff4d");
        halo.addColorStop(.13,"#4f9cff1f");
        halo.addColorStop(1,"#2552ab00");
        ctx.fillStyle=halo;
        ctx.fillRect(-radius*2,-radius*2,radius*4,radius*4);
        ctx.globalCompositeOperation="source-over";
        if("naturalWidth" in globe ? globe.naturalWidth : globe.width) ctx.drawImage(globe,-radius,-radius,radius*2,radius*2);
        ctx.restore();
      }
      ring(true);
    }
    ctx.restore();

    // The two small moons belong to the planet, independent of service links.
    const ui=1-ease(.006,.128,p);
    if(ui<=0) return;
    ctx.save();
    ctx.globalAlpha=ui;
    for(const [i,[u,v,q]] of [[1.48,-.92,.087],[-.59,1.14,.071]].entries()) {
      const sx=cx+u*radius,sy=cy+v*radius,r=radius*q;
      if(gpu) {
        gpu.orbit.moon(ctx.getTransform(),{x:sx,y:sy,r},ui,i);
        continue;
      }
      const light=ctx.createRadialGradient(sx-.5*r,sy-.58*r,0,sx,sy,r);
      light.addColorStop(0,"#cdeeec");light.addColorStop(.5,"#5f9ca3");light.addColorStop(1,"#0a1626");
      ctx.beginPath();ctx.arc(sx,sy,r,0,tau);ctx.fillStyle=light;ctx.fill();
    }
    ctx.restore();
  };
}
