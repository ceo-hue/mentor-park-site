import { ease, mix, type Center } from "../scene-02/passage";
import { landing, legs, route } from "./route";

export type Shot = { from:number; to:number; blend:number; travel:number };

export function voyageCamera(track:HTMLElement) {
  const area=track.querySelector<HTMLElement>("[data-voyage]")!;
  const messages=track.querySelector<HTMLElement>("[data-messages]")!;
  const landing=track.querySelector<HTMLElement>("[data-landing]")!;
  const scenes=Array.from(messages.querySelectorAll("section"));
  const links=Array.from(messages.querySelectorAll("nav a"));
  let start=0, length=1, position=0;
  let shortcut:{from:number;to:number}|undefined;
  let current=-1;
  const shot:Shot={from:0,to:1,blend:0,travel:0};

  // A direct planet choice has its own camera path. Intermediate messages
  // stay out of frame even if a smooth anchor scroll crosses their stops.
  function choose(e:MouseEvent) {
    const link=(e.target as Element).closest<HTMLAnchorElement>("a[href^='#']");
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const to=route.indexOf(link.hash.slice(1));
    const from=Math.round(position);
    shortcut=to>=0 && Math.abs(from-to)>1 ? {from,to} : undefined;
  }
  function interrupt() { shortcut=undefined; }
  track.addEventListener("click",choose,true);
  window.addEventListener("wheel",interrupt,{passive:true});
  window.addEventListener("touchstart",interrupt,{passive:true});

  function update(value:number, reduced:boolean) {
    position=value*legs;
    let from=Math.min(legs-1,Math.floor(position)), to=from+1;
    if(shortcut) {
      const p=(position-shortcut.from)/(shortcut.to-shortcut.from);
      if (p>=.999 || p<-.01) shortcut=undefined;
      else ({from,to}=shortcut);
    }
    const f=(position-from)/(to-from);
    const blend=reduced ? Number(f>=.5) : ease(.105,.895,f);
    const active=blend<.5 ? from : to;
    const travel=mix(from,to,blend);
    Object.assign(shot,{from,to,blend,travel});
    const port=from===0 ? 1-blend : to===0 ? blend : 0;
    const arrival=to===legs ? blend : from===legs ? 1-blend : 0;
    const readable=1-ease(.04,.48,Math.min(blend,1-blend));
    messages.style.opacity=String(ease(.09,.55,1-port)*(1-ease(.15,.56,arrival)));
    const inactive=port>.58 || arrival>.39;
    if(messages.inert!==inactive)messages.inert=inactive;
    landing.style.opacity=String(ease(.59,.94,arrival));
    landing.style.setProperty("--arrived",String(ease(.75,.985,arrival)));
    landing.style.setProperty("--rise",24*(1-arrival)+"px");
    if(landing.inert!==(arrival<.84))landing.inert=arrival<.84;
    if (current!==active) {
      current=active;
      messages.style.setProperty("--side",active>0 && (active-1)%2===1?"-1":"1");
      links.forEach((link,i)=>{
        if(i===active)link.setAttribute("aria-current","step");
        else link.removeAttribute("aria-current");
      });
      scenes.forEach((scene,i)=>{ scene.inert=active!==i+1; });
    }
    scenes.forEach((scene,i)=>{
      scene.style.opacity=active===i+1 ? String(readable) : "0";
      if(active===i+1)scene.style.setProperty("--offset",(blend<.5 ? -1:1)*(1-readable)*18+"px");
    });
    return {port,arrival};
  }

  return {
    measure() { start=area.offsetTop; length=Math.max(1,area.offsetHeight); },
    fraction:(y:number)=>Math.min(1,Math.max(0,(y-start)/length)),
    update,shot,
    dispose(){
      track.removeEventListener("click",choose,true);
      window.removeEventListener("wheel",interrupt);
      window.removeEventListener("touchstart",interrupt);
    },
  };
}

type Pose = Center & {opacity:number; angle:number; detail:number};
const angles=[-.32,.46,-.72,.3];
const sideOf=(i:number)=>i%2 ? -1 : 1;

// Dolly into a planet, bank around its near ring, then cross the atmosphere.
// The unfocused bodies drift out of frame rather than following a flat zoom.
export function planetPose(dest:Center, i:number, shot:Shot, w:number,h:number):Pose {
  const portrait=w<=h;
  function at(stop:number):Pose {
    if(stop===0)return {...dest,angle:angles[i],opacity:1,detail:0};
    const active=stop===i+1;
    const side=sideOf(i);
    // A planet the camera already passed on the same side slips out past the far edge.
    const crosses=stop>0 && i<stop-1 && sideOf(stop-1)===side;
    const r=portrait ? Math.min(w*.248,h*.151) : Math.min(w*(i===1?.145:.154),h*.277);
    const x=portrait ? w*.5 : w*(.5+side*.242);
    const y=h*(portrait?.253:.452);
    return {
      x:active?x:crosses?(side>0?-w*.03:w*1.03):x+side*w*(portrait?.46:.21), y:active?y:y+h*(portrait?.42:-.08),
      r:r*(active?1:.32), angle:[-.54,.34,-.79,.25][i], opacity:active?1:0, detail:active?1:0,
    };
  }
  const a=at(shot.from),b=at(shot.to);
  const u=shot.blend;
  const arc=Math.sin(u*Math.PI);
  const landingLeg=shot.from===legs || shot.to===legs;
  const detail=mix(a.detail,b.detail,u);
  if(landingLeg && i===landing) {
    const fall=shot.to===legs ? u : 1-u;
    const origin=shot.to===legs ? a:b;
    const zoom=ease(.05,.92,fall);
    const r=mix(origin.r,Math.max(w*1.36,h*1.23),zoom**1.65);
    const rim=mix(origin.y-origin.r,h*.66,ease(.15,.77,fall));
    return {
      x:mix(origin.x,w*.5,ease(0,.7,fall)), y:rim+r,r,
      angle:mix(origin.angle,0,zoom), opacity:mix(origin.opacity,1,zoom), detail,
    };
  }
  return {
    x:mix(a.x,b.x,u)+sideOf(i)*w*.012*arc,
    y:mix(a.y,b.y,u)-h*arc*.035,
    r:mix(a.r,b.r,u)*(1+.46*arc),
    angle:mix(a.angle,b.angle,u)+arc*(sideOf(i)<0?-.46:.42),
    opacity:mix(a.opacity,b.opacity,u),
    detail,
  };
}
