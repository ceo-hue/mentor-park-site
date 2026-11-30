import Link from "next/link";
import { mentorSheetPath } from "@/lib/mentoring/access";

export type Sheet = "profile" | "schedule";

/** 시트마다 고유 색 (엑셀 시트 탭 색처럼). 패널 윗선도 같은 색으로 이어진다 */
export const SHEET_COLOR: Record<Sheet, { solid: string; soft: string; text: string; line: string }> = {
  profile: { solid: "bg-[#3a74e0]", soft: "bg-[#e5efff]", text: "text-[#204b83]", line: "border-t-[#3a74e0]" },
  schedule: { solid: "bg-[#7454f0]", soft: "bg-[#f0e8ff]", text: "text-[#4f30b8]", line: "border-t-[#7454f0]" },
};

const SHEETS: { id: Sheet; label: string; en: string }[] = [
  { id: "profile", label: "프로필", en: "PROFILE" },
  { id: "schedule", label: "멘토링 일정", en: "SCHEDULE" },
];

/** 엑셀 시트 탭처럼 멘토 창 안에서 프로필 | 멘토링 일정을 번갈아 본다 */
export function SheetTabs({ mentor, mentorName, active }: { mentor: string; mentorName: string; active: Sheet }) {
  return (
    <div className="sticky top-16 z-30 -mx-5 bg-sky-0/90 px-5 pt-2 backdrop-blur-md md:top-20 md:-mx-8 md:px-8">
      <nav aria-label={`${mentorName} 멘토 시트`} className="flex items-end gap-1.5">
        {SHEETS.map((s, i) => {
          const on = s.id === active;
          const c = SHEET_COLOR[s.id];
          return (
            <Link
              key={s.id}
              href={mentorSheetPath(mentor, s.id)}
              scroll={false}
              aria-current={on ? "page" : undefined}
              className={`flex items-center gap-2 rounded-t-xl px-4 text-sm font-black transition-all sm:px-5 ${
                on ? `h-12 ${c.solid} text-white shadow-[0_-6px_16px_-10px_rgba(20,30,80,0.6)]` : `h-10 ${c.soft} ${c.text} opacity-80 hover:h-11 hover:opacity-100`
              }`}
            >
              <span aria-hidden="true" className={`grid h-5 w-5 place-items-center rounded-[5px] font-mono text-[10px] ${on ? `bg-white ${c.text}` : `${c.solid} text-white`}`}>
                {i + 1}
              </span>
              {s.label}
              <span className={`hidden font-mono text-[10px] tracking-[0.18em] sm:inline ${on ? "text-white/75" : "opacity-70"}`}>{s.en}</span>
            </Link>
          );
        })}
        <span className="ml-auto hidden pb-2.5 font-mono text-[11px] tracking-wider text-mute md:inline">
          {mentorName} 멘토 · 시트 {SHEETS.findIndex((s) => s.id === active) + 1}/2
        </span>
      </nav>
    </div>
  );
}
