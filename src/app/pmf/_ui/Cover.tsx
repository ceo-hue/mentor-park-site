import { hueOf, STAGES, type Stage } from "@/lib/pmf/showroom";

/** 카드용 표지 배경 (요소 없이 배경만: 광장 카드에 쓴다) */
export function coverBackground(id: string) {
  const hue = hueOf(id);
  return `radial-gradient(circle at 78% 62%, hsl(${hue + 20} 80% 72%) 0, hsl(${hue} 60% 34%) 23%, transparent 24%), radial-gradient(120% 90% at 85% 0%, hsl(${hue + 40} 90% 70% / .55), transparent 60%), linear-gradient(160deg, hsl(${hue} 60% 30%), hsl(${hue + 25} 65% 12%))`;
}

/** 아이디어 대표 그림: 이름으로 정해지는 색의 행성 표지 (사진을 올리지 않아도 상세페이지처럼 보인다) */
export function Cover({ id, stage, region, title, big = false }: { id: string; stage: Stage; region?: string; title?: string; big?: boolean }) {
  const hue = hueOf(id);
  return (
    <div className={`relative isolate overflow-hidden ${big ? "aspect-[2.2] rounded-3xl md:aspect-[3]" : "aspect-[1.6] rounded-2xl"}`}
      style={{ background: `radial-gradient(120% 90% at 85% 0%, hsl(${hue + 40} 90% 70% / .55), transparent 60%), linear-gradient(160deg, hsl(${hue} 60% 30%), hsl(${hue + 25} 65% 12%))` }}>
      <span aria-hidden="true" className="absolute -right-[18%] top-[28%] aspect-square w-[62%] rounded-full"
        style={{ background: `radial-gradient(circle at 35% 30%, hsl(${hue + 20} 80% 75%), hsl(${hue} 60% 28%) 70%)`, boxShadow: `0 0 60px hsl(${hue + 30} 90% 60% / .35)` }} />
      <span aria-hidden="true" className="absolute -right-[30%] top-[52%] h-[22%] w-[90%] -rotate-12 rounded-[50%] border border-white/40" />
      <span className="absolute left-3 top-3 rounded-full border border-white/30 bg-black/30 px-2.5 py-1 text-[11px] font-bold backdrop-blur">
        {STAGES[stage]}{region ? ` · ${region}` : ""}
      </span>
      {title && <b className={`absolute bottom-4 left-4 right-[38%] font-black leading-tight tracking-tight ${big ? "text-[clamp(22px,4vw,44px)]" : "text-lg"}`}>{title}</b>}
    </div>
  );
}

/** 공명 막대 */
export function Gauge({ value, hue }: { value: number; hue: number }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-ink/10" role="img" aria-label={`공명 ${value}%`}>
      <i className="block h-full rounded-full" style={{ width: `${Math.max(value, 2)}%`, background: `hsl(${hue + 30} 65% 52%)` }} />
    </div>
  );
}
