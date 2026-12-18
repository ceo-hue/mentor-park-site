/** One outstanding frame per scene. An intersecting fixed canvas can still be
 * hidden by the mobile results sheet, so track both kinds of visibility. */
export function sceneLoop(canvas: HTMLCanvasElement, paint: FrameRequestCallback) {
  let frame = 0, inView = true, covered = false, disposed = false;

  function visible() {
    return !disposed && inView && !covered && !document.hidden;
  }

  function run(time: number) {
    frame = 0;
    if (visible()) paint(time);
  }

  function wake() {
    if (!frame && visible()) frame = requestAnimationFrame(run);
  }

  function sync() {
    if (visible()) wake();
    else if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  document.addEventListener("visibilitychange", sync);

  return {
    wake,
    setCovered(value: boolean) {
      if (covered === value) return;
      covered = value;
      sync();
    },
    dispose() {
      disposed = true;
      sync();
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    },
  };
}
