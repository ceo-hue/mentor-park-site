"""Run after next build with Python Playwright and Chrome installed.

python scripts/benchmark-motion.py --journey --canvas-only --shots .next/cache/baseline
python scripts/benchmark-motion.py --journey --require-webgl --shots .next/cache/journey
Counts draw submissions. Device display rate and thermals require a real phone.
"""
import argparse
import collections
import socket
import subprocess
import time
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--port", type=int, default=3327)
parser.add_argument("--shots", type=Path)
parser.add_argument("--repeat", type=int, default=2)
parser.add_argument("--journey", action="store_true", help="Sample the home journey at eight scroll positions")
mode = parser.add_mutually_exclusive_group()
mode.add_argument("--canvas-only", action="store_true", help="Run the same journey on the original Canvas2D path")
mode.add_argument("--require-webgl", action="store_true", help="Fail on missing GPU draws, context loss or shader errors")
args = parser.parse_args()
host = "127.0.0.1"
base = f"http://{host}:{args.port}"
init = """
performance.setResourceTimingBufferSize(1000);
window.framesDrawn = [];
window.gpuFrames = 0;
const gpu = window.WebGL2RenderingContext?.prototype;
if (gpu) {
  const clearGPU = gpu.clear;
  gpu.clear = function(...args) {
    if (this.canvas.isConnected) gpuFrames++;
    return clearGPU.apply(this,args);
  };
}
const clear = CanvasRenderingContext2D.prototype.clearRect;
CanvasRenderingContext2D.prototype.clearRect = function(...args) {
  if (this.canvas.isConnected) framesDrawn.push(performance.now());
  return clear.apply(this,args);
};
"""


def open_page(browser, path):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3,
                              is_mobile=True, has_touch=True, locale="ko-KR",
                              user_agent="Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36")
    page = ctx.new_page()
    page.on("worker", lambda w: print("worker", urlsplit(w.url).path.split("/")[-1], flush=True))
    page.on("pageerror", lambda e: print("page error:", e))
    cdp = ctx.new_cdp_session(page)
    cdp.send("Network.enable")
    cdp.send("Network.setBlockedURLs", {"urls": ["*/mentoring/visit*"]})
    page.add_init_script(init)
    if args.canvas_only:
        page.add_init_script("""
            const original = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(type, ...args) {
                return type === "webgl2" ? null : original.call(this, type, ...args);
            };
        """)
    assert page.goto(base + path, wait_until="domcontentloaded").ok
    page.wait_for_function("framesDrawn.length >= 2")
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(2400)
    sizes = collections.Counter()
    for url, size in page.evaluate("""()=>['navigation','resource'].flatMap(k=>
        performance.getEntriesByType(k).map(x=>[x.name,x.transferSize]))"""):
        sizes[urlsplit(url).path.split(".")[-1]] += size
    print(path, "cold kB", round(sum(sizes.values()) / 1000), "fonts kB", round(sizes["woff2"] / 1000), flush=True)
    return ctx, page, cdp


def counts(page, label, ms=2200):
    page.evaluate("framesDrawn=[];gpuFrames=0")
    page.wait_for_timeout(ms)
    stamps = page.evaluate("framesDrawn")
    deltas = sorted(b-a for a, b in zip(stamps, stamps[1:]))
    fps = round(len(deltas)*1000/(stamps[-1]-stamps[0]), 1) if deltas else 0
    print(label, len(stamps), "draws", fps, "fps", "p95 ms",
          round(deltas[int(.95*len(deltas))]) if deltas else "-", flush=True)
    return len(stamps)


def return_home(page):
    # Scroll jumps precede the eased camera. Wait for the actual landing.
    # Stop momentum from a synthetic swipe before jumping to the top.
    page.evaluate("""() => new Promise(resolve => {
      let timer;
      function done() { removeEventListener('scroll', wait); resolve(); }
      function wait() { clearTimeout(timer); timer = setTimeout(done, 220); }
      addEventListener('scroll', wait);
      wait();
    })""")
    page.evaluate("scrollTo({top:0, behavior:'instant'})")
    page.wait_for_function("""() => {
      const node = document.querySelector('button[data-world]');
      if (scrollY !== 0 || !node) return false;
      for (let el = node.parentElement; el; el = el.parentElement) {
        if (el.inert || Number(getComputedStyle(el).opacity) < .99) return false;
      }
      return true;
    }""")
    page.wait_for_timeout(500)


def swipe(page, cdp):
    return_home(page)
    page.evaluate("""()=>{window.framesDrawn=[];window.gpuFrames=0;window.trace=[];window.off=false;
      function cb(tm){trace.push([tm,scrollY]);if(!off)requestAnimationFrame(cb)}
      requestAnimationFrame(cb)}""")
    for _ in range(4):
        for i in range(23):
            kind = "touchEnd" if i == 22 else "touchStart" if not i else "touchMove"
            cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints":
                     [] if i == 22 else [{"x": 25, "y": 690-25*i, "id": 0}]})
            time.sleep(.012)
        page.wait_for_timeout(180)
    page.wait_for_timeout(400)
    data = page.evaluate("()=>{off=true;return trace}")
    gaps = sorted(b-a for (a, y), (b, z) in zip(data, data[1:]) if y != z)
    stamps = page.evaluate("framesDrawn")
    frame_rate = (len(stamps)-1)*1000 / (stamps[-1]-stamps[0]) if len(stamps)>1 else 0
    print("canvas fps", round(frame_rate, 1), "swipe", round(data[-1][1]), "px", round(1000*len(gaps)/sum(gaps), 1),
          "fps", "p95 ms", round(gaps[int(.95*len(gaps))]), "over 50ms",
          sum(g > 50.1 for g in gaps), "/", len(gaps), flush=True)


def verify_gpu(page):
    if args.canvas_only:
        assert page.evaluate("gpuFrames") == 0
    if not args.require_webgl:
        return
    frames, draws, error = page.evaluate("""()=>{
      const canvas=document.querySelector('[data-orbit-gpu]');
      return [gpuFrames,framesDrawn.length,canvas?.getContext("webgl2")?.getError()];
    }""")
    assert frames > 0 and abs(frames-draws) <= 2 and error == 0, (frames, draws, error)


def measure(browser):
    paths = ["/"] if args.journey else ["/support", "/support/investors", "/"]
    for path in paths:
        ctx, page, cdp = open_page(browser, path)
        if path == "/":
            cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
            for _ in range(args.repeat):
                swipe(page, cdp)
                verify_gpu(page)
            if args.journey:
                for y in [0, 1050, 1800, 2760, 3750, 5800, 9000, 12000]:
                    if y == 0:
                        return_home(page)
                    else:
                        page.evaluate("y=>scrollTo(0,y)", y)
                        page.wait_for_timeout(2200)
                    counts(page, f"y={y}", 2000)
                    verify_gpu(page)
                    if args.shots:
                        args.shots.mkdir(parents=True, exist_ok=True)
                        page.screenshot(path=args.shots / f"{y}.png", scale="css")
            cdp.send("Emulation.setCPUThrottlingRate", {"rate": 1})
        else:
            for _ in range(args.repeat):
                counts(page, "visible")
            page.evaluate("scrollTo(0,2200)")
            page.wait_for_timeout(750)
            assert page.evaluate("scrollY > 700")
            assert counts(page, "covered") == 0
            page.evaluate("scrollTo(0,0)")
            page.wait_for_timeout(900)
            assert counts(page, "restored", 1000) > 0
        if args.shots:
            args.shots.mkdir(parents=True, exist_ok=True)
            if path == "/":
                return_home(page)
                page.screenshot(path=args.shots / "hero-motion.png", scale="css")
            page.emulate_media(reduced_motion="reduce")
            for y in ([0, 1700, 3500, 6900, 10500] if path == "/" else [0]):
                page.evaluate("y=>scrollTo(0,y)", y)
                page.wait_for_timeout(600)
                page.screenshot(path=args.shots / f"{path.split('/')[-1] or 'home'}-{y}.png", scale="css")
        ctx.close()


with socket.socket() as sock:
    sock.bind((host, args.port))
server = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "-H", host,
                           "-p", str(args.port)], cwd=ROOT)
try:
    for attempt in range(120):
        if server.poll() is not None:
            raise RuntimeError("Local Next server exited")
        with socket.socket() as sock:
            if sock.connect_ex((host, args.port)) == 0:
                break
        time.sleep(.1)
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(channel="chrome", headless=True)
        measure(chrome)
        chrome.close()
finally:
    server.terminate()
    server.wait(timeout=10)
