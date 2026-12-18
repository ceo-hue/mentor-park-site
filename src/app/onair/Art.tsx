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

export { Icon } from "./Icon";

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
