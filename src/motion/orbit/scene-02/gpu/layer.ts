import { bandPass } from "./bands";
import type { Paint } from "../passage";
import { modelPass } from "./models";
import { orbitPass } from "./orbit";
import { particlePass } from "./particles";
import { pipeline } from "./pipeline";

function passes(gl: WebGL2RenderingContext, pipe: ReturnType<typeof pipeline>) {
  // The same compositing operations as flight.ts, applied to the GPU layer
  // on either side of a camera cut. No pixel readback or bitmap round trip.
  const veil=pipe.program(`
    void main(){ gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.,0.,1.); }
  `, `
    uniform vec4 shade;
    out vec4 color;
    void main(){ color=shade; }
  `);
  function cut(matrix: DOMMatrixReadOnly, amount: number) {
    veil.use(matrix);
    gl.blendFunc(gl.ZERO,gl.ONE_MINUS_SRC_ALPHA);
    veil.four("shade",0,0,0,amount);
    veil.quad();
    gl.blendFunc(gl.ONE_MINUS_DST_ALPHA,gl.ONE);
  }
  function foreground(matrix: DOMMatrixReadOnly, amount: number) {
    if(amount>0) {
      veil.use(matrix);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      veil.four("shade",amount*4/255,amount*9/255,amount*25/255,amount);
      veil.quad();
    }
    gl.blendFunc(gl.ONE,gl.ONE);
  }
  return { cut, foreground, bands:bandPass(pipe), models:modelPass(pipe),
    orbit:orbitPass(gl,pipe), particles:particlePass(pipe) };
}

type Passes = ReturnType<typeof passes>;
const active = new WeakMap<Paint, Passes>();
export const gpuFor = (ctx: Paint) => active.get(ctx);

// Keep the existing Canvas2D scene for compositing detailed annotations and
// the unsupported/context-lost path. Both canvases use the same camera matrix.
export function createLayer(ctx:CanvasRenderingContext2D, map:HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    alpha:true, antialias:false, premultipliedAlpha:true, depth:false, stencil:false,
    preserveDrawingBuffer:false,
  });
  if (!context) return;
  const gl = context;
  const pipe=pipeline(gl);
  let renderer: Passes;
  let ready=false, disposed=false;
  function dispose() {
    if(disposed)return;
    disposed=true;
    active.delete(ctx);
    canvas.removeEventListener("webglcontextlost", dispose);
    canvas.remove();
    pipe.dispose();
    if(!gl.isContextLost())gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  try {
    renderer=passes(gl,pipe);
    // Factories upload their own seeded geometry, once, before the first frame.
    active.set(ctx,renderer);
    canvas.setAttribute("aria-hidden","true");
    canvas.dataset.orbitGpu="";
    canvas.addEventListener("webglcontextlost",dispose);
    ctx.canvas.before(canvas);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
  } catch (error) {
    console.warn("WebGL unavailable, using Canvas2D",error);
    dispose();
    return;
  }
  function hide() {
    active.delete(ctx);
    if(!canvas.hidden)canvas.hidden=true;
  }
  return {
    get available() { return !disposed; },
    resize() {
      if(disposed)return;
      canvas.style.cssText=ctx.canvas.style.cssText;
      canvas.width=ctx.canvas.width;
      canvas.height=ctx.canvas.height;
      gl.viewport(0,0,canvas.width,canvas.height);
    },
    // Still waiting for the shaders: a stopped scene has to ask for one more frame.
    get pending() { return !disposed && !ready && map.naturalWidth>0; },
    begin() {
      if (disposed || !map.naturalWidth || gl.isContextLost()) return hide();
      if(!ready) {
        try {
          if(!pipe.ready())return hide();
          pipe.texture(map);
          ready=true;
        } catch (error) {
          console.warn("WebGL unavailable, using Canvas2D",error);
          dispose();
          return;
        }
      }
      if(canvas.hidden)canvas.hidden=false;
      active.set(ctx,renderer);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    dispose,
  };
}
