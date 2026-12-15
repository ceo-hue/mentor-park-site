import { seeded, lightSprite } from "@/app/support/sculptures";
import { worlds, type World } from "@/app/support/worlds";

const tau = 2 * Math.PI;
const { sin, cos, min } = Math;
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
export function makePlanet(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const space = canvas.parentElement!;
  const globe = new Image();
  globe.onload = request;
  globe.src = "/orbit/planet.webp";
  const rand = seeded(2819);
  const stars = Array.from({length: 1300}, () => ({
    x:rand(), y:rand(), depth:rand(), power:rand()**6,
  }));
  const rocks = Array.from({length: 3100}, (_,i) => ({
    orbit: (i%4 === 0 ? 1.5 : i%3 ? 1.69 : 1.82) + (rand()-.5)*.13,
    angle: rand()*tau, z:(rand()-.5)**3*.13, size:.4+rand()**6*1.8,
  }));
  const grains = Array.from({length:1350}, () => ({
    angle:rand()*tau, latitude:Math.asin(2*rand()-1), size:.25+rand()**6*1.65,
  }));
  const lights = [lightSprite("#82eeff"), lightSprite("#ddc4ff"),lightSprite("#8ab0ff")];
  let active: World = "support", bar = false, paused = false;
  let width = 0, height = 0, cx = 0, cy = 0, r = 0;
  let frame = 0, time = 0, previous = 0, visible = true;
  let mx = 0, my = 0, px = 0, py = 0;
  let anchors: { id: string; endX: number; endY: number }[] = [];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  function resize() {
    const box = canvas.getBoundingClientRect(), field = space.getBoundingClientRect();
    width = box.width; height = box.height;
    const ratio = Math.min(2, devicePixelRatio, 2600 / Math.max(width,height));
    canvas.width = Math.round(width*ratio);
    canvas.height = Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    cx = field.left - box.left + field.width*.5;
    cy = field.top - box.top + field.height*(bar ? .417 : .494);
    r = min(field.width*(field.width < 450 && !bar ? .204 : .221), field.height*(bar ? .272 : .286));
    anchors = Array.from(space.querySelectorAll<HTMLElement>("[data-world]"), node => {
      const rect = node.getBoundingClientRect();
      return { id: node.dataset.world!, endX: rect.left - box.left + rect.width/2, endY: rect.top - box.top + rect.height/2 };
    });
    request();
  }
  function request() {
    if (!frame && visible) frame = requestAnimationFrame(render);
  }
  function render(now: number) {
    frame = 0;
    if (!visible || !r) return;
    const moving = !paused && !motion.matches;
    if (moving && now - previous < 28) { request(); return; }
    if (moving) {
      time += min(60,now-previous)*.001;
      px = mix(px,mx,.1); py = mix(py,my,.1);
    }
    previous = now;
    const color = worlds[active].tone;
    const x = cx + px*r*.046, y = cy + (sin(time*.57)*.019+py*.04)*r;
    ctx.clearRect(0,0,width,height);
    ctx.globalCompositeOperation = "lighter";
    for (const star of stars) {
      const sx = width*star.x+star.depth*px*15, sy = height*star.y+star.depth*py*15;
      const a = .5+star.power*1.35;
      ctx.globalAlpha = (.2+.56*star.power+.15*sin(time*.8+star.x*75))*(sx<cx-r*2 || Math.abs(sy-cy)>r*1.85 ? .35 : 1);
      ctx.fillStyle = "#adcfff";
      ctx.fillRect(sx,sy,a,a);
      if (star.power>.87) ctx.drawImage(lights[2],sx-6,sy-6,13,13);
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(x,y);
    const halo = ctx.createRadialGradient(0,0,r*.89,0,0,r*2.28);
    halo.addColorStop(0,color+"8f");
    halo.addColorStop(.11,color+"3c");
    halo.addColorStop(.4,"#536aff19");
    halo.addColorStop(1,"#1439a000");
    ctx.fillStyle = halo;
    ctx.fillRect(-r*2.3,-r*2.3,r*4.6,r*4.6);
    const tilt = -.391 + py*.047 + sin(time*.11)*.033;
    const depth = .248+px*.027;
    function rings(front: boolean) {
      ctx.save();
      ctx.rotate(tilt);
      const start = front ? 0 : Math.PI;
      for (let i=0; i<42; i++) {
        const radius = (1.41 + i*.0119)*r;
        ctx.beginPath();
        ctx.ellipse(0,0,radius,radius*depth,0,start,start+Math.PI);
        ctx.globalAlpha = i===24 || i===39 ? .79 : .04+.073*(.5+.5*sin(i*43));
        ctx.lineWidth = i===24 ? 1.7 : .66;
        ctx.strokeStyle = i<16 ? "#cdacff" : color;
        ctx.stroke();
      }
      ctx.fillStyle = color;
      for (const p of rocks) {
        const a = (p.angle + time*.2/p.orbit) % tau;
        if ((a < Math.PI) !== front) continue;
        const sx = r*cos(a)*p.orbit, sy = r*(sin(a)*p.orbit*depth+p.z);
        ctx.globalAlpha = .3 + .24*p.size;
        ctx.fillRect(sx,sy,p.size,p.size);
        if (p.size>2.06) ctx.drawImage(lights[1],sx-8,sy-8,16,16);
      }
      for (let j=0; j<4; j++) {
        const angle = (time*.42 + j*1.56) % tau;
        if ((angle<Math.PI)!==front) continue;
        ctx.globalAlpha = .88;
        const sx = cos(angle)*r*1.69, sy = sin(angle)*depth*r*1.69;
        ctx.drawImage(lights[j%2],sx-20,sy-20,40,40);
      }
      ctx.restore();
    }
    rings(false);
    ctx.globalCompositeOperation = "source-over";
    if (globe.complete && globe.naturalWidth) ctx.drawImage(globe,-r,-r,2*r,2*r);
    else {
      const fallback = ctx.createRadialGradient(-r*.55,-r*.67,0,0,0,r);
      fallback.addColorStop(0, color);
      fallback.addColorStop(.43, "#39467c");
      fallback.addColorStop(1, "#040817");
      ctx.fillStyle = fallback;
      ctx.beginPath();
      ctx.arc(0,0,r,0,tau);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "lighter";
    ctx.beginPath();
    ctx.arc(0,0,r,0,tau);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.35;
    ctx.shadowBlur = 14;
    ctx.shadowColor = color;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.save();
    ctx.rotate(tilt);
    ctx.fillStyle = "#cfecff";
    for (const p of grains) {
      const a = p.angle+time*.095+px*.13;
      const z = cos(p.latitude)*cos(a);
      if (z < 0) continue;
      const sx = sin(a)*cos(p.latitude)*r, sy = (sin(p.latitude)*.991 - z*.13)*r;
      ctx.globalAlpha = .23+.31*(1-z);
      ctx.fillRect(sx,sy,p.size,p.size);
      if (p.size>1.82) ctx.drawImage(lights[0],sx-6,sy-6,13,13);
    }
    ctx.restore();
    rings(true);
    // Two small satellites echo the silhouette of the On Air Planet mark. In the orbit layout
    // the four services are the satellites (HTML moons), so these stay out of the way.
    ctx.globalCompositeOperation = "source-over";
    for (const [u,v,ratio] of bar ? [[1.48,-.92,.087],[-.59,1.14,.071]] : []) {
      const sx = r*(u-px*.035), sy = r*(v+.024*sin(time*.41+u)), radius = r*ratio;
      const light = ctx.createRadialGradient(sx-radius*.58, sy-radius*.56, 0,sx,sy,radius);
      light.addColorStop(0,"#e8f6ff");
      light.addColorStop(.41,color);
      light.addColorStop(.75,"#53639d");
      light.addColorStop(1,"#0e173e");
      ctx.beginPath();
      ctx.arc(sx,sy,radius,0,tau);
      ctx.fillStyle=light;
      ctx.shadowColor=color;
      ctx.shadowBlur=radius;
      ctx.fill();
      ctx.shadowBlur=0;
      ctx.strokeStyle=color+"af";
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha=1;
    if (!bar) {
      anchors.forEach(({ id, endX, endY },i) => {
        const angle = Math.atan2(endY-y,endX-x);
        const startX = x+cos(angle)*r, startY = y+sin(angle)*r;
        const selected = id===active;
        const line = ctx.createLinearGradient(startX,startY,endX,endY);
        line.addColorStop(0,selected ? color : "#bcd3ff2a");
        line.addColorStop(1,selected ? "#ffffff" : "#c5d8ff88");
        ctx.beginPath();
        ctx.moveTo(startX,startY);
        ctx.lineTo(endX,endY);
        ctx.lineWidth=selected ? 1.5 : .8;
        ctx.strokeStyle=line;
        ctx.stroke();
        const k = (time*.35 + i*.23)%1;
        const pulse = selected ? 23 : 8;
        ctx.drawImage(lights[0],mix(startX,endX,k)-pulse,mix(startY,endY,k)-pulse,2*pulse,2*pulse);
      });
    }
    ctx.globalCompositeOperation = "source-over";
    if (moving) request();
  }
  function pointer(e: PointerEvent) {
    mx = e.clientX / innerWidth * 2 - 1;
    my = e.clientY / innerHeight * 2 - 1;
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resizeObserver.observe(space);
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; request(); });
  observer.observe(canvas);
  window.addEventListener("pointermove",pointer);
  motion.addEventListener("change", request);
  return {
    select(id:World, horizontal:boolean, stop:boolean) {
      active=id; paused=stop;
      if (horizontal!==bar || !r) { bar=horizontal; resize(); }
      else request();
    },
    dispose() {
      globe.onload = null;
      resizeObserver.disconnect(); observer.disconnect();
      window.removeEventListener("pointermove",pointer);
      motion.removeEventListener("change",request);
      cancelAnimationFrame(frame);
    },
  };
}
