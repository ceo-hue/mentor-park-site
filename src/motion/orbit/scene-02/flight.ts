import { createLayer, gpuFor } from "./gpu/layer";
import type { Framing } from "../scene-03/system";
import type Lenis from "lenis";
import { approach } from "./approach";
import type { Anchor, Model } from "./constellation";
import { starfield } from "./starfield";
import { mobileRenderer } from "./mobileRenderer";
import { worlds, type World } from "@/app/support/worlds";
import { passage, ease, mix, type Center } from "./passage";
import { discovery, fieldModels } from "./discovery";
import { methodTimeline, reducedStep } from "../scene-03/timeline";
import { voyageCamera } from "../scene-04/camera";
import { destinations } from "../scene-04/route";
import hero from "@/motion/orbit/orbit.module.css";
import styles from "./scene.module.css";

export const fly = (canvas: HTMLCanvasElement) => {
  const ctx=canvas.getContext("2d")!;
  const stage=canvas.closest<HTMLElement>("[data-stage]")!;
  const track=stage.parentElement!;
  const space=canvas.parentElement!;
  const element=(name:string)=>stage.querySelector<HTMLElement>("."+name)!;
  const intro=element(hero.intro), info=element(hero.discover), menu=element(hero.nodes);
  const header=track.querySelector("header")!;
  const arrival=track.querySelector<HTMLElement>("#m-problem")!;
  const footer=element(hero.bottom), hint=element(styles.start);
  const caption=element(styles.question), answer=element(styles.resolve);
  const jump=stage.querySelector<HTMLElement>("[data-jump]")!, tools=element(styles.tools);
  const next=tools.querySelector("a"), fields=tools.querySelectorAll("a")[1];
  const counter=tools.querySelector("span")!;
  const narration=element(styles.narration);
  const labels=Array.from(stage.querySelectorAll<HTMLElement>("."+styles.tracks+" li"));
  const first=[intro,info,menu,footer,hint];
  const buttons=Array.from(menu.querySelectorAll<HTMLElement>('[data-world]'));
  // The lit still for Canvas2D, and the map the GPU wraps around the planet.
  const globe=new Image(), map=new Image();
  const gpu=createLayer(ctx,map);
  const camera=approach(ctx);
  const drawOrbit=passage(ctx,globe);
  const drawField=fieldModels(ctx,camera.drawModel);
  const drawCloud=discovery(ctx,drawField);
  // The journey planets are the four services, drawn as their own sculptures.
  const serviceField:typeof drawField=(index,c,t,opacity,activity=0,turn=0,tilt=0)=>
    camera.drawModel({...c,id:destinations[index].world},t,opacity,activity*.48,0,turn,tilt);
  const method=methodTimeline(track,ctx,globe,serviceField);
  const voyage=method ? voyageCamera(track) : null;
  const messages=stage.querySelector<HTMLElement>("[data-messages]");
  const process=stage.querySelector<HTMLElement>("[data-process]");
  const mark=process?.querySelector<HTMLElement>("[data-mentor-mark]");
  let synapse:Anchor|undefined;
  let flight:{id:Model;anchor?:string;navigate:()=>void;start:number;arrived:boolean}|null=null;
  let port=1,arrivalLight=0;
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const drawStars=starfield(ctx,buttons.length);
  const mobile=mobileRenderer(ctx,globe);
  let w=0,h=0,range=0,frame=0,previous=0,t=0,progress=0,target=0,velocity=0;
  let mx=0,my=0,px=0,py=0, current:World="support", paused=false, disposed=false;
  let tour:number|null=null, lastUI=-1;
  let origin:Center={x:0,y:0,r:0};
  let anchors:Anchor[]=[],centers:Center[]=[];
  // Limit inherited properties to their consumers. Changing them on the sticky
  // stage invalidates the styles of every later chapter during a swipe.
  const sky = stage.querySelector<HTMLElement>("[data-orbit-sky]")!;
  const bar = tools.querySelector("i")!;
  const targets = { departure: hint, tools, remaining: narration, question: caption,
    scale: caption, exit: caption, answer, finish: tools };
  const values = new Map<string, string>();
  function set(prop: keyof typeof targets | "drift" | "dusk" | "progress", n: number) {
    const value = n.toFixed(5);
    if (values.get(prop) === value) return;
    values.set(prop, value);
    if (prop === "drift") sky.style.transform = `translateX(${4*n}%) scale(${1+.37*n})`;
    else if (prop === "dusk") sky.style.opacity = String(1-.69*n);
    else if (prop === "progress") bar.style.transform = `scaleX(${value})`;
    else {
      targets[prop].style.setProperty("--"+prop, value);
      if (prop === "finish") jump.style.setProperty("--finish", value);
    }
  }
  function inert(el: HTMLElement, value: boolean) {
    if (el.inert !== value) el.inert = value;
  }
  let trackTop=0, trackHeight=0;
  let inView=true, returnHeader=0;
  function updateHeader(p:number) {
    const opacity=Math.max(returnHeader,1-ease(.005,.123,p),ease(.82,.98,arrivalLight));
    header.style.opacity=String(opacity);
    inert(header,opacity<.45);
  }
  function read() {
    const top=trackTop-window.scrollY, bottom=top+trackHeight;
    const returning=ease(.65,.91,1-bottom/h);
    const visible=bottom>0 && top<h;
    if(visible!==inView) {
      if(!visible)mobile.invalidate();
      inView=visible;
      stage.inert=!visible;
    }
    if(returning!==returnHeader) {
      returnHeader=returning;
      updateHeader(progress);
    }
    if(!inView) {
      // A navigation link can jump entirely over the sticky scene.
      // Re-enter on the correct frame without rendering under later sections.
      progress=bottom<=0 ? (method ? 3 : 1) : 0;
      velocity=0;
      lastUI=-1;
      tour=null;
    }
    return Math.max(0,Math.min(1,-top/range))+(method?.fraction(-top)??0)+(voyage?.fraction(-top)??0);
  }
  function request() { if(inView && !disposed && !frame && !document.hidden) frame=requestAnimationFrame(render); }
  function measure() {
    const view=stage.getBoundingClientRect();
    // Next can hide the outgoing tree before the effect cleanup runs.
    if(!view.width||!view.height)return;
    const bounds=track.getBoundingClientRect();
    trackTop=bounds.top+window.scrollY;
    trackHeight=bounds.height;
    w=view.width; h=view.height;
    range=Math.max(1,arrival.offsetTop);
    method?.measure(view);
    if(mark){
      const rect=mark.getBoundingClientRect();
      synapse={id:"mentor",x:rect.left-view.left+rect.width/2,
        y:rect.top-view.top+rect.height/2,r:rect.width*.41};
    }
    voyage?.measure();
    const field=space.getBoundingClientRect();
    const dpi=Math.min(2,devicePixelRatio,2150/Math.max(w,h));
    Object.assign(canvas.style,{visibility:"visible",left:view.left-field.left+"px",top:view.top-field.top+"px",width:w+"px",height:h+"px"});
    mobile.invalidate();
    canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi);
    ctx.setTransform(dpi,0,0,dpi,0,0);
    gpu?.resize();
    origin={
      x:field.left-view.left+field.width*.5, y:field.top-view.top+field.height*.494,
      r:Math.min(field.width*(field.width<450 ? .204:.221),field.height*.286),
    };
    anchors=buttons.map(button=>{
      const box=button.querySelector<HTMLElement>("[data-model]")!.getBoundingClientRect();
      return {x:box.left-view.left+box.width*.5,y:box.top-view.top+box.height*.5,r:box.width*.5,id:button.dataset.world as Model};
    });
    const vertical=getComputedStyle(element(styles.tracks)).gridTemplateColumns.split(" ").length===1;
    centers=labels.map(label=>{
      const box=label.getBoundingClientRect();
      return {x:box.left-view.left+box.width*(vertical ? .192:.5),y:box.top-view.top+box.height*(vertical ? .50:.34),
        r:vertical?Math.min(box.width*.131,box.height*.319):Math.min(box.width*.232,box.height*.246)};
    });
    target=read();
    lastUI=-1;
    if(!previous || reduce.matches) progress=target;
    request();
  }

  function finish() {
    flight=null;
    lastUI=-1;
    for(const el of [process,messages,tools]){
      el?.style.removeProperty("visibility");
      el?.style.removeProperty("translate");
      el?.style.removeProperty("filter");
    }
    hint.style.removeProperty("opacity");
    camera.hover(null);
    request();
  }
  function land(anchor:string|undefined,navigate:()=>void) {
    const el=anchor && document.getElementById(anchor);
    if(!el){navigate();return;}
    const lenis=(window as Window & {__lenis?:Lenis}).__lenis;
    if(lenis&&!reduce.matches)lenis.scrollTo(el,{immediate:true,force:true});
    else window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY,behavior:"instant"});
    progress=target=read();
    velocity=0;
    lastUI=-1;
    request();
  }
  function enter(id:Model,anchor:string|undefined,navigate:()=>void) {
    if(flight)return;
    tour=null;
    if(reduce.matches||paused){
      land(anchor,navigate);
      return;
    }
    camera.begin(id);
    flight={id,anchor,navigate,start:performance.now(),arrived:false};
    request();
  }
  function render(now:number) {
    frame=0;
    if(!inView) return;
    const dt=Math.min(.048,Math.max(.001,(now-previous)*.001));
    const moving=!reduce.matches&&!paused;
    let phase=0;
    if(flight) {
      const elapsed=Math.max(0,now-flight.start);
      phase=moving?Math.min(1,elapsed/(flight.anchor?1880:1580)):1;
      if(phase>=.5 && !flight.arrived){
        flight.arrived=true;
        land(flight.anchor,flight.navigate);
      }
      // Hold the live model at the midpoint until the service route mounts.
      if(!flight.anchor && moving && elapsed<5500)phase=Math.min(phase,.5);
      if(phase===1) {
        finish();
        phase=0;
      }
    }
    if(tour!==null) {
      // Slow down for the ring crossing and give the question time to read.
      const crossing=ease(.23,.385,tour)*(1-ease(.44,.51,tour));
      const reading=ease(.49,.56,tour)*(1-ease(.675,.756,tour));
      tour=reduce.matches ? 1 : Math.min(1,tour+dt*(.185-.072*crossing-.124*reading));
      window.scrollTo({top:range*tour,behavior:"instant"});
      target=tour;
      if(tour===1) tour=null;
    }
    const tracking=Math.abs(progress-target)>.00012 || Math.abs(velocity)>.001;
    // Leave headroom on high-refresh displays without running an idle scene
    // at 120/165 Hz. Never slow down interactive camera movement.
    const interval=flight || (progress<.128 && camera.busy) ? 14 : gpu?.available ? 22 : 29;
    if(moving && tour===null && now-previous<(tracking ? 14 : interval)) { request(); return; }
    previous=now;
    // Exact critically damped step. Limit speed when a wheel or scrollbar
    // jumps a long way, without hijacking the native scroll position.
    if(reduce.matches||!tracking) {
      progress=target;velocity=0;
    } else {
      const k=18,delta=progress-target,decay=Math.exp(-k*dt);
      const next=target+(delta+(velocity+k*delta)*dt)*decay;
      const v=(velocity-k*(velocity+k*delta)*dt)*decay;
      const speed=progress>=2 && target>=2 ? Math.max(.39,Math.abs(delta)*2.4) :
        1.06-.54*ease(.20,.35,progress)*(1-ease(.475,.59,progress));
      velocity=Math.max(-speed,Math.min(speed,v));
      progress=Math.max(0,Math.min(method?3:1,progress+Math.max(-speed*dt,Math.min(speed*dt,next-progress))));
    }
    if(moving) {
      t+=dt;
      px=mix(px,mx,.11);py=mix(py,my,.11);
    }
    const p=reduce.matches ? (progress<.28 ? 0 : progress<.66 ? .6 : 1) : Math.min(1,progress);
    const raw=Math.min(1,Math.max(0,progress-1));
    const q=reduce.matches ? reducedStep(raw) : raw;
    if(lastUI!==progress){
      if(voyage && (progress>=2 || lastUI>=2 || lastUI===-1)){
        const visible=voyage.update(Math.max(0,progress-2),reduce.matches);
        port=visible.port;
        arrivalLight=visible.arrival;
      }
      method?.update(q,port);
      updateUI(p,q);
      lastUI=progress;
    }
    if(flight){
      if(!flight.arrived) {
        const fade=1-ease(0,.19,phase);
        for(const el of [...first,header]) {
          el.style.opacity=String(fade);
          el.inert=fade<.5;
        }
      } else if(flight.anchor){
        const destination=flight.anchor==="m-method"?process:messages;
        const reveal=ease(flight.id==="mentor"?.787:.69,.975,phase);
        for(const el of [destination,tools]) {
          if(!el)continue;
          el.style.visibility=reveal===0?"hidden":"visible";
          el.style.filter="opacity("+reveal+")";
          if(el!==process)el.style.translate="0 "+((1-reveal)*12)+"px";
        }
      }
    }
    if(arrivalLight>=.99) {
      mobile.invalidate();
      if(tracking || progress!==target)request();
      return;
    }
    const travel=voyage?.shot.travel??0;
    const advance=reduce.matches?0:ease(.07,.585,p)-.68*ease(.01,.18,q)+.13*Math.sin(q*7)-.32*ease(.815,.97,q)+.33*travel;
    const factor=1-ease(.41,.52,p)*.38;
    // Keep the same camera, input clock and UI in all renderers. The worker
    // is only needed on the fallback path for non-interactive opening shots.
    gpu?.begin();
    if(!gpu?.available && w<=900 && moving && !flight && !camera.busy && q===0 && mobile.paint({
      w,h,origin,anchors,centers,p,t,advance,factor,tone:worlds[current].tone,px,py,
    })) {
      request();
      return;
    }
    mobile.invalidate();
    ctx.clearRect(0,0,w,h);
    const source=flight && anchors.find(a=>a.id===flight?.id);
    let destination:Framing|undefined=source?.id==="mentor" && synapse
      ? {...synapse,bank:0,turn:0,tilt:0}:undefined;
    const background=()=>{
      if(!source){
        ctx.save();
        ctx.globalCompositeOperation="lighter";
        drawStars(p,advance,factor,w,h,t,px,py,origin,anchors,reduce.matches);
        ctx.restore();
      }
      drawOrbit(w,h,origin,p,t,worlds[current].tone,px,py);
    };
    if(p<.128) {
      if(phase<.5)camera.draw(w,h,origin,anchors,t,dt,moving,p,flight?.id??null,phase,background,destination);
    } else {
      background();
      drawCloud(w,h,centers,p,t,q,method?.focus);
      destination=method?.draw(q,t,px,py,voyage?.shot,source?.id==="pmf")??destination;
      if(synapse && process && q>.11 && q<.88 && source?.id!=="mentor") {
        ctx.save();
        ctx.globalCompositeOperation="lighter";
        camera.drawModel(synapse,t,Number(process.style.opacity),0,0);
        ctx.restore();
      }
    }
    if(source && flight){
      // Only the scenery changes at the scroll cut. The star field and
      // foreground sculpture stay in one coordinate system throughout.
      const depart=ease(.11,.49,phase),arrive=ease(.5,.84,phase);
      const transit=depart-(source.id==="pmf"?ease(.63,.92,phase):arrive);
      ctx.save();
      ctx.globalCompositeOperation="destination-out";
      ctx.globalAlpha=transit;
      ctx.fillStyle="#000";
      ctx.fillRect(0,0,w,h);
      const mid=flight.id==="mentor"?.89:.59;
      const drift=phase<.5?mid*depart:mix(mid,.21+.22*travel,arrive);
      set("drift",drift);
      set("dusk",phase<.5?.54*depart:mix(.54,1-.36*ease(.015,.19,q),arrive));
      const fx=gpuFor(ctx);
      fx?.cut(ctx.getTransform(),transit);
      ctx.globalCompositeOperation="destination-over";
      drawStars(0,phase<.5?.58*depart:mix(.58,advance,arrive),mix(1,.62,ease(0,.9,phase)),w,h,t,px,py,origin,anchors,reduce.matches);
      ctx.restore();
      fx?.foreground(ctx.getTransform(),flight.anchor?0:depart);
      if(!flight.anchor){
        ctx.save();
        if(fx)ctx.globalCompositeOperation="destination-out";
        ctx.globalAlpha=depart;
        ctx.fillStyle="#040919";ctx.fillRect(0,0,w,h);
        ctx.restore();
      }
      camera.follow(w,h,source,t,phase,destination);
    }
    if(moving||tracking||tour!==null||flight||gpu?.pending)request();
  }

  function updateUI(p:number,q:number) {
    const departure=1-ease(.005,.123,p);
    const controls=ease(.104,.189,p)*(1-ease(.01,.06,q)+ease(.06,.125,q))*ease(.6,1,port);
    const exit=ease(.674,.752,p);
    const question=ease(.477,.556,p)*(1-exit);
    const finish=ease(.915,.986,p);
    const third=q>=.06;
    const remaining=1-ease(0,.058,q);
    set("remaining",remaining);
    set("progress",third?q:Math.min(1,progress));set("departure",departure);set("tools",controls);
    if(fields && next && fields.hidden===third) {
      fields.hidden=!third;
      next.hidden=third;
      counter.textContent=third?"SCENE 03":"SCENE 02";
    }
    if(fields && third) {
      const href=q<.927?"#m-fields":"#"+destinations[0].id;
      if(fields.getAttribute("href")!==href) {
        fields.setAttribute("href",href);
        fields.textContent=q<.927?"서비스 ↓":"여정 이어가기 ↓";
      }
    }
    set("question",question);set("scale",reduce.matches?1:mix(.936,1.062,ease(.475,.75,p)));
    set("exit",exit);set("answer",ease(.68,.765,p));set("finish",finish);
    set("dusk",ease(.23,.58,p)-.36*ease(.015,.19,q));
    set("drift",reduce.matches?0:ease(.05,.56,p)-.79*ease(0,.98,q)+.22*(voyage?.shot.travel??0));
    updateHeader(p);
    if (p < .128 || lastUI < .128 || flight) {
      for(const el of first) inert(el,departure<.45);
      for(const el of [intro,info,footer]) el.style.opacity=String(departure);
      intro.style.transform="translateY("+(-25*(1-departure))+"px)";
      info.style.transform="translateY("+(28*(1-departure))+"px)";
      menu.style.opacity=String(1-ease(.008,.09,p));
    }
    inert(tools,controls<.5);
    inert(narration,remaining<.6);
    inert(jump,finish<.6);
    if(next) inert(next,finish<.6);
    if(caption.ariaHidden!==String(question<.2))caption.ariaHidden=String(question<.2);
    if(answer.ariaHidden!==String(p<.72))answer.ariaHidden=String(p<.72);
    if (p>.805 || lastUI>.805 || lastUI<0) labels.forEach((el,i)=>el.style.setProperty("--show",String(ease(.805+.033*i,.89+.033*i,p))));
  }

  function startTour(){tour=target;request();}
  function stopTour(e:Event){
    tour=null;
    if(flight && (e.type==="wheel"||e.type==="touchstart"||e.type==="keydown"&&(e as KeyboardEvent).key==="Escape")) finish();
  }
  const interrupts=["wheel","pointerdown","touchstart","keydown"];
  hint.addEventListener("click",startTour);
  for(const event of interrupts) window.addEventListener(event,stopTour,{passive:true});
  function scroll(){target=read();request();}
  function point(e:PointerEvent){mx=e.clientX/w*2-1;my=e.clientY/h*2-1;}
  globe.onload=map.onload=request;
  map.onerror=()=>gpu?.dispose();
  globe.src="/orbit/saturn.webp";
  if(gpu)map.src="/orbit/saturn-map.webp";
  const observer=new ResizeObserver(measure);
  observer.observe(stage);observer.observe(space);observer.observe(track);
  window.addEventListener("scroll",scroll,{passive:true});
  window.addEventListener("pointermove",point);
  document.addEventListener("visibilitychange",scroll);
  function preference(){lastUI=-1;measure();}
  reduce.addEventListener("change",preference);
  measure();
  return {
    enter,
    hover(id:World|null){if(!flight){camera.hover(id);request();}},
    select(id:World,_bar:boolean,stop:boolean){current=id;paused=stop;request();},
    dispose(){
      disposed=true;globe.onload=map.onload=map.onerror=null;
      gpu?.dispose();
      mobile.dispose();
      voyage?.dispose();
      observer.disconnect();cancelAnimationFrame(frame);
      window.removeEventListener("scroll",scroll);
      window.removeEventListener("pointermove",point);
      document.removeEventListener("visibilitychange",scroll);
      reduce.removeEventListener("change",preference);
      hint.removeEventListener("click",startTour);
      for(const event of interrupts) window.removeEventListener(event,stopTour);
      if(flight?.arrived && !flight.anchor && !reduce.matches){
        const source=anchors.find(a=>a.id===flight?.id);
        if(source)camera.carry(source,t);
      }
      if(flight)finish();
    },
  };
};
