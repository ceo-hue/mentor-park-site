import { useEffect, useRef, type CSSProperties } from "react";
import { sculptures } from "@/app/support/sculptures";
import s from "./plaza.module.css";


export function Shape({ id }: { id: "event" | "mentor" | "pmf" }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const render = sculptures(ctx);
    ctx.clearRect(0,0,640,420);
    ctx.globalCompositeOperation = "lighter";
    render(id,320,210,175,1.4,0,0,1);
  }, [id]);
  return <canvas width={640} height={420} ref={ref} aria-hidden="true"/>;
}

const paths = {
  search: "M20.5 20.5 16 16 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0",
  heart: "M12 21 3.5 12.4C-2 5.9 6.1-.8 12 5.6 17.9-.8 26 5.9 20.5 12.4Z",
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7.5 3v4m9-4v4M3 10h18m-13 5 3 3 5-5",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0",
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1Z",
  cube:"M12 2 2.8 7v10L12 22l9.2-5V7ZM12 12 2.8 7m9.2 5 9.2-5M12 12v10M7 4.8l9 5",
  next:"m9 6 6 6-6 6", prev:"m15 6-6 6 6 6", close:"m6 6 12 12M6 18 18 6",
  arrow:"M4 12h16m-6-6 6 6-6 6", down:"m6 9 6 6 6-6", check:"m4 13 5 5L20 6",
  pin:"M19.5 10Q19.5 15 12 22 4.5 15 4.5 10a7.5 7.5 0 0 1 15 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
};
export function Icon({name, size=20, filled=false}:{name:keyof typeof paths; size?:number;filled?:boolean}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={filled?"currentColor":"none"} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"><path d={paths[name]} /></svg>;
}

/** 포스터가 없는 행사: 행사 이름·일시·장소로 포스터 모양을 그린다 (색은 행사마다 고정) */
export function PosterSkin({ event }: { event: { key: string; name: string; when: string; place: string } }) {
  const [main, ...rest] = event.name.split(" · ");
  const hue = [226, 258, 204, 284, 214, 240][[...event.key].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 6];
  return (
    <div className={s.skin} style={{ "--hue": hue } as CSSProperties} aria-hidden="true">
      <strong>{main}</strong>
      {rest.length > 0 && <em>{rest.join(" · ")}</em>}
      <p>{event.when}{event.place && <><br />{event.place}</>}</p>
      <small>ONAIR PLANET</small>
    </div>
  );
}
