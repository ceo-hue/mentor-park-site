import { lightSprite, seeded } from "@/app/support/sculptures";
import { ease, mix } from "../scene-02/passage";

const { cos, sin, PI, min, max } = Math;
const tones = ["#84fbea", "#c6aaff", "#83caff"];

export function sunrise(canvas: HTMLCanvasElement) {
  const sky = canvas.parentElement!;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const seed = seeded(37261);
  const glow = tones.map(lightSprite);
  const stars = Array.from({length:1040},()=>({
    x:seed(),y:seed(),z:seed(),power:seed()**6,phase:seed()*2*PI,
  }));
  const grains = Array.from({length:2240},(_,i)=>({
    a:(seed()-.5)*PI, band:i%3, scatter:(seed()-.5)**3, power:seed()**6,
  }));
  const planet = new Image();
  const surface = document.createElement("canvas");
  let w=0,h=0,dpr=1,ground=0,visible=false,frame=0,time=0,previous=0,dirty=true;
  let travel=0,target=0;
  const request = () => {
    if(visible && !frame && !document.hidden) frame=requestAnimationFrame(draw);
  };

  // Keep the large hemisphere, the atmospheric gradient and the rim on one cached layer.
  function bake() {
    const c=surface.getContext("2d")!;
    surface.width=canvas.width;
    surface.height=Math.ceil(h*.64*dpr);
    c.setTransform(dpr,0,0,dpr,w*dpr*.5,h*dpr*.34);
    const sag=min(w*.14,h*.142);
    const r=w*w/(8*sag)+sag*.5;
    const gradient=c.createRadialGradient(0,r,max(0,r-h*.26),0,r,r+h*.32);
    gradient.addColorStop(0,"#060b22");
    gradient.addColorStop(.39,"#3d7fff");
    gradient.addColorStop(.45,"#b6efff");
    gradient.addColorStop(.475,"#579affd6");
    gradient.addColorStop(.57,"#4d5cff61");
    gradient.addColorStop(.75,"#3928aa1e");
    gradient.addColorStop(1,"#3315a000");
    c.fillStyle=gradient;
    c.fillRect(-w*.5,-h*.34,w,h*.64);
    c.save();
    c.beginPath();c.arc(0,r,r,0,PI*2);c.clip();
    c.fillStyle="#091637";c.fillRect(-w*.5,0,w,h*.34);
    if(planet.naturalWidth) {
      c.globalAlpha=.6;
      c.drawImage(planet,-r,0,2*r,2*r);
      c.globalAlpha=1;
    }
    const haze=c.createRadialGradient(0,r,max(0,r-h*.23),0,r,r);
    haze.addColorStop(0,"#03081af0");haze.addColorStop(.55,"#0b163183");
    haze.addColorStop(.81,"#363bc23d");haze.addColorStop(.965,"#6199ff93");haze.addColorStop(1,"#d6fdff");
    c.fillStyle=haze;c.fillRect(-w*.5,0,w,h*.35);
    const cities=seeded(836);
    for(let i=0;i<5200;i++){
      const a=(cities()-.5)*w/r*1.1;
      const cluster=.45+.2*sin(52*a)+.34*cos(85*a);
      const radius=r-(.009+.14*cities()**2*cluster)*h;
      c.globalAlpha=.12+cities()**5*.8;
      c.fillStyle=i%4?"#9fdfff":"#ffdaab";
      const size=.3+cities()**6*1.1;
      c.fillRect(radius*sin(a),r-radius*cos(a),size,size*.61);
    }
    c.restore();
    c.strokeStyle="#dbfbff";c.lineWidth=1.5;c.stroke();
    const dark=c.createLinearGradient(0,0,0,h*.235);
    dark.addColorStop(0,"#04091700");dark.addColorStop(.47,"#0409174d");dark.addColorStop(1,"#040917");
    c.fillStyle=dark;c.fillRect(-w*.5,0,w,h*.35);
  }

  function resize() {
    w=sky.clientWidth; h=sky.clientHeight;
    if(!w || !h)return;
    dpr=min(2,devicePixelRatio,2380/max(w,h));
    canvas.width=Math.ceil(w*dpr); canvas.height=Math.ceil(h*dpr);
    ctx!.setTransform(dpr,0,0,dpr,0,0);
    ground=h-parseFloat(getComputedStyle(sky).paddingBottom)*.66;
    bake();
    changed();
  }
  function changed() { dirty=true;request(); }

  function draw(now:number) {
    frame=0;
    if(!visible || !w || !h)return;
    const fixed=motion.matches;
    if(dirty){
      const rect=sky.getBoundingClientRect();
      target=fixed?1:ease(0,1,(innerHeight-rect.top)/min(innerHeight,h));
      dirty=false;
    }
    if(!fixed && Math.abs(target-travel)<.001 && now-previous<32) {request();return;}
    const dt=min(.06,(now-previous)*.001);
    if(!previous || fixed)travel=target;
    else travel=mix(travel,target,1-Math.exp(-dt*14));
    previous=now;
    if(!fixed)time+=dt;
    const g=ctx!;
    const compact=w<660;
    const horizon=ground+(1-travel)*h*.145;
    sky.style.setProperty("--rise",((1-travel)*22).toFixed(2)+"px");
    g.clearRect(0,0,w,h);
    g.save();
    g.globalCompositeOperation="lighter";
    for(const star of stars) {
      const x=(star.x-.5)*w*(1+travel*star.z*.11)+w*.5;
      const y=h*(star.y-travel*star.z*.1);
      if(y<0 || y>h)continue;
      const edge=ease(0,.38,Math.abs(x/w-.5));
      const size=.42+star.power*1.35;
      g.globalAlpha=(.32+star.z*.41+.13*sin(time+star.phase))*(.27+.73*edge)*ease(0,.18,y/h);
      g.fillStyle="#d1e5ff";g.fillRect(x,y,size,size);
      if(star.power>.84)g.drawImage(glow[2],x-7,y-7,14,14);
    }

    // The near arc of each tilted elliptical path is projected through a
    // perspective camera. The horizon masks the portions behind the planet.
    const bank=(1-travel)*.18+sin(time*.113)*.018;
    const radius=w*(compact?.58:.585);
    const depth=h*(compact?.42:.68);
    const orbit=(angle:number,band:number,scatter=0)=>{
      const z=cos(angle);
      const scale=1/(1-.126*z);
      const x=sin(angle)*radius*scale;
      const y=horizon+h*.045+(z*scale-1.145)*depth+x*(bank+(band-1)*.062)
        +h*((band-1)*.018+scatter*.38);
      return {x:x+w*.5,y,scale};
    };
    for(let i=0;i<3;i++){
      const lane=g.createLinearGradient(0,0,w,0);
      lane.addColorStop(0,tones[i]+"ac");lane.addColorStop(.32,tones[i]+"24");
      lane.addColorStop(.68,tones[i]+"24");lane.addColorStop(1,tones[i]+"ac");
      g.strokeStyle=lane;
      for(let j=-2;j<=2;j++){
        g.globalAlpha=j===0?.6:.14;
        g.lineWidth=j===0?1.1:.65;
        g.beginPath();
        for(let k=0;k<=150;k++){
          const p=orbit((k/150-.5)*PI,i,j*.014);
          g.lineTo(p.x,p.y);
        }
        g.stroke();
      }
    }
    for(const grain of grains) {
      const a=(grain.a+PI*.5+travel*.48+time*(.014+grain.band*.004))%PI-PI*.5;
      const p=orbit(a,grain.band,grain.scatter);
      if(p.x<0||p.x>w||p.y>horizon+h*.16)continue;
      const size=(.4+grain.power*1.36)*p.scale;
      g.globalAlpha=(.27+grain.power*.68)*(compact?.6:1);
      g.fillStyle=tones[grain.band];g.fillRect(p.x,p.y,size,size);
      if(grain.power>.78)g.drawImage(glow[grain.band],p.x-7,p.y-7,14,14);
    }
    for(let i=0;i<3;i++){
      const a=[-.75,.72,-.53][i]+.027*sin(time*.25+i)+(1-travel)*.11;
      const {x,y}=orbit(a,i);
      const r=min(w*.016,h*.033)*[.87,1.18,.42][i];
      g.globalAlpha=.86;
      g.drawImage(glow[i],x-4*r,y-4*r,8*r,8*r);
      g.save();
      g.globalCompositeOperation="source-over";
      const moon=g.createRadialGradient(x-Math.sign(a)*r*.7,y+r*.56,0,x,y,r);
      moon.addColorStop(0,"#efffff");moon.addColorStop(.24,tones[i]);moon.addColorStop(.76,"#081333");moon.addColorStop(1,"#131533");
      g.beginPath();g.arc(x,y,r,0,PI*2);g.fillStyle=moon;g.fill();
      g.strokeStyle=tones[i];g.lineWidth=1;g.stroke();
      g.restore();
    }
    g.restore();
    g.drawImage(surface,0,horizon-h*.34,surface.width/dpr,surface.height/dpr);

    // The light source comes into view at the crest of the planet.
    g.save();g.translate(w*.5,horizon);g.globalCompositeOperation="lighter";
    const dawn=ease(.24,.99,travel);
    const flare=(width:number,height:number,color:string,opacity:number)=>{
      g.save();g.scale(width,height);
      const light=g.createRadialGradient(0,0,0,0,0,1);
      light.addColorStop(0,color);light.addColorStop(.18,color+"97");
      light.addColorStop(.56,color+"2b");light.addColorStop(1,color+"00");
      g.globalAlpha=opacity;g.fillStyle=light;g.fillRect(-1,-1,2,2);g.restore();
    };
    flare(w*.44,h*.15,"#355bff",dawn*.82);
    flare(w*.23,h*.063,"#68d0ff",dawn*.63);
    flare(w*.38,2.4,"#c8fcff",dawn*.92);
    const source=min(w*.102,h*.092);
    flare(source,source*.82,"#fff6e0",dawn*(.79+.08*cos(time*.8)));
    flare(source*.54,source*.34,"#ffffff",dawn);
    g.restore();
    if(!fixed)request();
  }
  planet.onload=()=>{bake();request();};
  planet.src="/orbit/planet.webp";
  const watcher=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible){previous=0;changed();}
  });
  const sizing=new ResizeObserver(resize);
  resize();sizing.observe(sky);watcher.observe(sky);
  window.addEventListener("scroll",changed,{passive:true});
  document.addEventListener("visibilitychange",changed);
  motion.addEventListener("change",changed);
  return ()=>{
    planet.onload=null;
    watcher.disconnect();sizing.disconnect();cancelAnimationFrame(frame);
    window.removeEventListener("scroll",changed);
    document.removeEventListener("visibilitychange",changed);
    motion.removeEventListener("change",changed);
  };
}
