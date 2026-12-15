import type { makePlanet } from "@/motion/orbit/planet";
import { lightSprite, seeded } from "@/app/support/sculptures";
import { worlds, type World } from "@/app/support/worlds";
import { passage, ease, mix, type Anchor, type Center } from "./passage";
import { discovery } from "./discovery";
import { methodTimeline, reducedStep } from "../scene-03/timeline";
import { voyageCamera } from "../scene-04/camera";
import { destinations } from "../scene-04/route";
import hero from "@/motion/orbit/orbit.module.css";
import styles from "./scene.module.css";

export const fly: typeof makePlanet = (canvas) => {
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
  const jump=element(styles.action), tools=element(styles.tools);
  const next=tools.querySelector("a"), fields=tools.querySelectorAll("a")[1];
  const counter=tools.querySelector("span")!;
  const narration=element(styles.narration);
  const labels=Array.from(stage.querySelectorAll<HTMLElement>("."+styles.tracks+" li"));
  const first=[intro,info,menu,footer,hint];
  const buttons=Array.from(menu.querySelectorAll<HTMLElement>('[data-world]'));
  const globe=new Image();
  const drawOrbit=passage(ctx,globe);
  const drawCloud=discovery(ctx);
  const method=methodTimeline(track,ctx,globe);
  const voyage=method ? voyageCamera(track) : null;
  let port=1,arrivalLight=0;
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const random=seeded(4964);
  const spark=lightSprite("#91ccff");
  const stars=Array.from({length:1150},()=>({
    x:random(),y:random(),z:random(),power:random()**6,
  }));
  const fragments=buttons.flatMap((_,i)=>Array.from({length:50},()=>({
    i,x:random()-.5,y:random()-.5,delay:random()*.03,d:random()*1.5+.55,
  })));
  let w=0,h=0,range=0,frame=0,previous=0,t=0,progress=0,target=0,velocity=0;
  let mx=0,my=0,px=0,py=0, current:World="support", paused=false, disposed=false;
  let tour:number|null=null, lastUI=-1;
  let origin:Center={x:0,y:0,r:0};
  let anchors:Anchor[]=[],centers:Center[]=[];
  const set=(prop:string,n:number)=>stage.style.setProperty("--"+prop,n.toFixed(5));
  let inView=true, returnHeader=0;
  function updateHeader(p:number) {
    const opacity=Math.max(returnHeader,1-ease(.005,.123,p),ease(.82,.98,arrivalLight));
    header.style.opacity=String(opacity);
    header.inert=opacity<.45;
  }
  function read() {
    const rect=track.getBoundingClientRect();
    const returning=ease(.65,.91,1-rect.bottom/h);
    const visible=rect.bottom>0 && rect.top<h;
    if(visible!==inView) {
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
      progress=rect.bottom<=0 ? (method ? 3 : 1) : 0;
      velocity=0;
      lastUI=-1;
      tour=null;
    }
    return Math.max(0,Math.min(1,-rect.top/range))+(method?.fraction(-rect.top)??0)+(voyage?.fraction(-rect.top)??0);
  }
  function request() { if(inView && !disposed && !frame && !document.hidden) frame=requestAnimationFrame(render); }
  function measure() {
    const view=stage.getBoundingClientRect();
    w=view.width; h=view.height;
    range=Math.max(1,arrival.offsetTop);
    method?.measure(view);
    voyage?.measure();
    const field=space.getBoundingClientRect();
    const dpi=Math.min(2,devicePixelRatio,2150/Math.max(w,h));
    Object.assign(canvas.style,{left:view.left-field.left+"px",top:view.top-field.top+"px",width:w+"px",height:h+"px"});
    canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi);
    ctx.setTransform(dpi,0,0,dpi,0,0);
    origin={
      x:field.left-view.left+field.width*.5, y:field.top-view.top+field.height*.494,
      r:Math.min(field.width*(field.width<450 ? .204:.221),field.height*.286),
    };
    anchors=buttons.map(button=>{
      const box=button.getBoundingClientRect();
      return {x:box.left-view.left+box.width*.5,y:box.top-view.top+box.height*.5,id:button.dataset.world!};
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

  function render(now:number) {
    frame=0;
    if(!inView) return;
    const dt=Math.min(.048,Math.max(.001,(now-previous)*.001));
    const moving=!reduce.matches&&!paused;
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
    if(!tracking && moving && now-previous<29) { request(); return; }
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
    if(arrivalLight>=.99) {
      if(tracking || progress!==target)request();
      return;
    }
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.globalCompositeOperation="lighter";
    const travel=voyage?.shot.travel??0;
    const advance=reduce.matches?0:ease(.07,.585,p)-.68*ease(.01,.18,q)+.13*Math.sin(q*7)-.32*ease(.815,.97,q)+.33*travel;
    const factor=1-ease(.41,.52,p)*.38;
    drawStars(p,advance,factor);
    ctx.restore();
    drawOrbit(w,h,origin,anchors,p,t,worlds[current].tone,current,px,py);
    drawCloud(w,h,centers,p,t,q,method?.focus);
    method?.draw(q,t,px,py,voyage?.shot);
    if(moving||tracking||tour!==null)request();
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
    set("journey-progress",q);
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
    for(const el of first) el.inert=departure<.45;
    for(const el of [intro,info,footer]) el.style.opacity=String(departure);
    intro.style.transform="translateY("+(-25*(1-departure))+"px)";
    info.style.transform="translateY("+(28*(1-departure))+"px)";
    menu.style.opacity=String(1-ease(.008,.09,p));
    tools.inert=controls<.5;
    narration.inert=remaining<.6;
    jump.inert=finish<.6;
    if(next) next.inert=finish<.6;
    caption.setAttribute("aria-hidden",String(question<.2));
    answer.setAttribute("aria-hidden",String(p<.72));
    labels.forEach((el,i)=>el.style.setProperty("--show",String(ease(.805+.033*i,.89+.033*i,p))));
  }

  function drawStars(p:number,advance:number,factor:number){
    for(const star of stars){
      const k=1+advance*star.z*1.48;
      const x=w*(.5+(star.x-.5)*k)+star.z*px*15;
      const y=h*(.5+(star.y-.5)*k)+star.z*py*15;
      if(x<0||x>w||y<0||y>h)continue;
      const size=.5+star.power*1.31;
      ctx.globalAlpha=(.25+.49*star.power+.13*Math.sin(t*.8+star.x*75))*factor;
      ctx.fillStyle="#bedbff";ctx.fillRect(x,y,size,size);
      if(star.power>.89)ctx.drawImage(spark,x-6,y-6,13,13);
    }
    if(!reduce.matches&&p>.006&&p<.2){
      for(const f of fragments) {
        const a=anchors[f.i];
        const k=ease(.006+f.delay,.163+f.delay,p);
        const x=mix(a.x+f.x*100,origin.x,k)+f.y*k*190;
        const y=mix(a.y+f.y*40,origin.y,k)+f.x*k*230;
        ctx.globalAlpha=Math.sin(k*Math.PI)*.88;
        ctx.fillStyle=worlds[a.id as World].tone;
        ctx.fillRect(x,y,f.d,f.d);
      }
    }
  }
  function startTour(){tour=target;request();}
  function stopTour(){tour=null;}
  const interrupts=["wheel","pointerdown","touchstart","keydown"];
  hint.addEventListener("click",startTour);
  for(const event of interrupts) window.addEventListener(event,stopTour,{passive:true});
  function scroll(){target=read();request();}
  function point(e:PointerEvent){mx=e.clientX/w*2-1;my=e.clientY/h*2-1;}
  globe.onload=request;
  globe.src="/orbit/planet.webp";
  const observer=new ResizeObserver(measure);
  observer.observe(stage);observer.observe(space);observer.observe(track);
  window.addEventListener("scroll",scroll,{passive:true});
  window.addEventListener("pointermove",point);
  document.addEventListener("visibilitychange",scroll);
  function preference(){lastUI=-1;measure();}
  reduce.addEventListener("change",preference);
  measure();
  return {
    select(id,_bar,stop){current=id;paused=stop;request();},
    dispose(){
      disposed=true;globe.onload=null;
      voyage?.dispose();
      observer.disconnect();cancelAnimationFrame(frame);
      window.removeEventListener("scroll",scroll);
      window.removeEventListener("pointermove",point);
      document.removeEventListener("visibilitychange",scroll);
      reduce.removeEventListener("change",preference);
      hint.removeEventListener("click",startTour);
      for(const event of interrupts) window.removeEventListener(event,stopTour);
    },
  };
};
