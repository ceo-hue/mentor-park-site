import type { Anchor } from "./constellation";
import type { Center } from "./passage";

export type Shot = {
  w: number; h: number; origin: Center; anchors: Anchor[]; centers: Center[];
  p: number; t: number; advance: number; factor: number; tone: string; px: number; py: number;
};
export type Job = Shot & { width: number; height: number; dpi: number };
export type RenderMessage = { globe: ImageBitmap } | Job;

/** The main canvas stays on the main thread so clicks, reduced motion, route
 * transitions and browsers with no worker canvas can use the original renderer.
 * Never queue frames behind a slow GPU or paint a stale bitmap over a flight. */
export function mobileRenderer(ctx: CanvasRenderingContext2D, globe: HTMLImageElement) {
  let worker: Worker | undefined;
  let ready = false, pending = false, stale = false, stopped = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  function dispose() {
    stopped = true;
    clearTimeout(timeout);
    worker?.terminate();
    worker = undefined;
  }

  function start() {
    if (!("OffscreenCanvas" in window && "Worker" in window && "createImageBitmap" in window)) {
      dispose();
      return;
    }
    try {
      const thread = new Worker(new URL("./orbit.worker.ts", import.meta.url), { type: "module" });
      worker = thread;
      thread.onerror = thread.onmessageerror = dispose;
      thread.onmessage = ({ data }: MessageEvent<ImageBitmap | "ready">) => {
        if (data === "ready") {
          ready = true;
          return;
        }
        clearTimeout(timeout);
        pending = false;
        try {
          if (!stopped && !stale && !document.hidden) {
            ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
            ctx.drawImage(data, 0, 0, data.width / ctx.getTransform().a, data.height / ctx.getTransform().d);
          }
        } finally {
          data.close();
        }
      };
      createImageBitmap(globe).then(bitmap => {
        if (stopped) bitmap.close();
        else thread.postMessage({ globe: bitmap }, [bitmap]);
      }).catch(dispose);
    } catch {
      dispose();
    }
  }

  return {
    paint(shot: Shot) {
      if (stopped || !globe.naturalWidth) return false;
      if (!worker) start();
      if (!worker || !ready) return false;
      if (!pending) {
        const { width, height } = ctx.canvas;
        const job: Job = { ...shot, width, height, dpi: ctx.getTransform().a };
        pending = true;
        stale = false;
        worker.postMessage(job);
        timeout = setTimeout(dispose, 1000);
      }
      return true;
    },
    invalidate() { stale = true; },
    dispose,
  };
}
