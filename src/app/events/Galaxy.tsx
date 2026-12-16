"use client";

import { useEffect, useRef } from "react";
import { sculptures } from "@/app/support/sculptures";

export default function Galaxy() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current!;
    const ctx = element.getContext("2d")!;
    const draw = sculptures(ctx);
    const resize = new ResizeObserver(() => {
      const w = element.clientWidth, h = element.clientHeight;
      const dpi = Math.min(2, devicePixelRatio);
      element.width = w * dpi;
      element.height = h * dpi;
      ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
      ctx.globalCompositeOperation = "lighter";
      const radius = Math.min(w * .45, h * .6);
      draw("event", w / 2, h / 2, radius, 0, 0, .12, 1);
      // the home hero carries its galaxy onto this one
      element.dataset.arrivalModel = "event";
      element.dataset.arrivalRadius = String(radius);
    });
    resize.observe(element);
    return () => resize.disconnect();
  }, []);
  return <canvas aria-hidden="true" ref={canvas} className="absolute inset-y-0 right-0 -z-10 h-full w-[45%]" />;
}
