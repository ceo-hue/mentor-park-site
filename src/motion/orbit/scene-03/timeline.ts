import type { FieldModels } from "../scene-02/discovery";
import { ease, mix, type Center } from "../scene-02/passage";
import { solarSystem } from "./system";
import type { Shot } from "../scene-04/camera";

export const stops = [.20, .38, .56, .74];
// The colours of the four services (support, mentor, event, pmf), also used for the four method steps.
export const tones = ["#8fe3ff", "#6fffe1", "#ffd09a", "#d9a8ff"];

export function methodTimeline(track:HTMLElement, ctx:CanvasRenderingContext2D, globe:HTMLImageElement, drawField:FieldModels) {
  const journey = track.querySelector<HTMLElement>("[data-journey]");
  if (!journey) return null;
  const find = (name:string) => track.querySelector<HTMLElement>("[data-"+name+"]")!;
  const system = find("system"), team = find("team");
  const process = find("process"), fields = find("fields");
  const pages = Array.from(process.querySelectorAll<HTMLElement>("article"));
  const steps = Array.from(process.querySelectorAll("nav a"));
  const planets = Array.from(fields.querySelectorAll<HTMLElement>("[data-planet]"));
  const draw = solarSystem(ctx,globe,tones,stops,drawField);
  const links = Array.from(fields.querySelectorAll("a"));
  const hover = links.map(()=>0);
  let lastTime=0;
  let start=0, length=1, focus:Center={x:0,y:0,r:0}, destinations:Center[]=[];
  let previous=-1, lastStep=-1, previousPort=-1;
  let width=0,height=0;
  let target:Center={x:0,y:0,r:0};
  function measure(view:DOMRect) {
    width=view.width;
    height=view.height;
    start=journey!.offsetTop;
    length=Math.max(1,journey!.offsetHeight);
    function center(el:HTMLElement,scale:number) {
      const rect=el.getBoundingClientRect();
      return {x:rect.left-view.left+rect.width/2, y:rect.top-view.top+rect.height/2, r:Math.min(rect.width,rect.height)*scale};
    }
    focus=center(system,.173);
    destinations=planets.map(planet=>center(planet,.308));
    previous=-1;
  }

  function update(q:number,port:number) {
    if(q!==previous || port!==previousPort) {
      fields.style.opacity=String(ease(.874,.974,q)*ease(.52,1,port));
      const inactive=q<.927 || port<.74;
      if(fields.inert!==inactive)fields.inert=inactive;
      previousPort=port;
    }
    if (q===previous) return;
    previous=q;
    const visibility=ease(.111,.173,q)*(1-ease(.798,.872,q));
    // Let the fragments gather mid-frame, then reframe the planet for the copy.
    const move=ease(.064,.182,q);
    target={...focus,x:mix(width*.5,focus.x,move),y:mix(height*.48,focus.y,move)};
    team.style.transform="translate("+(target.x-focus.x)+"px,"+(target.y-focus.y)+"px)";
    process.style.opacity=String(visibility);
    if(process.inert!==(visibility<.42))process.inert=visibility<.42;
    team.style.opacity=String(1-ease(.79,.835,q));
    const active=Math.min(3,stops.filter(stop=>q>=stop+.09).length);
    if(active===lastStep) return;
    lastStep=active;
    process.style.setProperty("--active",tones[active]);
    pages.forEach((page,i)=>{
      page.setAttribute("aria-hidden",String(i!==active));
      if (i===active) steps[i].setAttribute("aria-current","step");
      else steps[i].removeAttribute("aria-current");
    });
  }

  return {
    measure, update,
    get focus(){return target;},
    fraction:(y:number)=>Math.max(0,Math.min(1,(y-start)/length)),
    draw(q:number,t:number,mx:number,my:number,shot?:Shot,followPmf=false) {
      if(q<=0)return;
      const smoothing=1-Math.exp(-Math.min(.052,Math.max(0,t-lastTime))*9);
      lastTime=t;
      links.forEach((link,i)=>{
        const active=!fields.inert && link.matches(":hover, :focus-visible");
        hover[i]=mix(hover[i],active?1:0,smoothing);
      });
      return draw(target,destinations,q,t,mx,my,width,height,hover,shot,followPmf);
    },
  };
}

export function reducedStep(q:number) {
  if(q<.105)return 0;
  if(q>=.85)return 1;
  return stops[Math.min(3,Math.round((q-.2)/.18))];
}
