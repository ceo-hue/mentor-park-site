import { afterEach, expect, it, vi } from "vitest";
import { sceneLoop } from "./sceneLoop";

afterEach(() => vi.unstubAllGlobals());

function setup() {
  let next = 0;
  const frames = new Map<number, FrameRequestCallback>();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  let intersect!: (entries: { isIntersecting: boolean }[]) => void;
  const disconnect = vi.fn();
  vi.stubGlobal("document", doc);
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: typeof intersect) { intersect = callback; }
    observe() {}
    disconnect = disconnect;
  });
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    frames.set(++next, cb);
    return next;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  const paint = vi.fn();
  const loop = sceneLoop({} as HTMLCanvasElement, paint);
  return {
    loop, paint, frames, disconnect,
    tick() {
      const pending = Array.from(frames.values());
      frames.clear();
      for (const run of pending) run(42);
    },
    view(isIntersecting: boolean) { intersect([{ isIntersecting }]); },
    hide(hidden: boolean) {
      doc.hidden = hidden;
      doc.dispatchEvent(new Event("visibilitychange"));
    },
  };
}

it("cancels fixed scenes behind a sheet and resumes once after all blockers clear", () => {
  const { loop, frames, paint, tick, view, hide } = setup();
  paint.mockImplementation(loop.wake);
  loop.wake();
  loop.wake();
  tick();
  expect(paint).toHaveBeenCalledTimes(1);
  loop.setCovered(true);
  view(true);
  loop.wake();
  tick();
  expect(paint).toHaveBeenCalledTimes(1);
  hide(true);
  loop.setCovered(false);
  view(false);
  hide(false);
  expect(frames.size).toBe(0);
  view(true);
  loop.wake();
  expect(frames.size).toBe(1);
  tick();
  expect(paint).toHaveBeenCalledTimes(2);
  loop.dispose();
});

it("does not continuously redraw still scenes or wake disposed scenes", () => {
  const { loop, frames, paint, tick, view, hide, disconnect } = setup();
  loop.wake();
  tick();
  expect(frames.size).toBe(0);
  loop.wake();
  loop.dispose();
  view(true);
  hide(false);
  loop.wake();
  tick();
  expect(paint).toHaveBeenCalledTimes(1);
  expect(disconnect).toHaveBeenCalledOnce();
});
