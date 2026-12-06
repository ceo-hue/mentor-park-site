import Link from "next/link";
import { mentorSheetPath } from "@/lib/mentoring/access";
import type { SheetTone } from "@/lib/mentoring/palette";

/** "profile" | "schedule" | "p-<프로젝트 id>" */
export type Sheet = string;
export type SheetInfo = { id: Sheet; label: string; en: string; tone: SheetTone; done?: boolean };

/** 엑셀 시트 탭처럼 멘토 창 안에서 프로필 | 멘토링 일정 | 프로젝트 일정을 번갈아 본다 */
export function SheetTabs({ mentor, mentorName, sheets, active }: { mentor: string; mentorName: string; sheets: SheetInfo[]; active: Sheet }) {
  const index = sheets.findIndex((s) => s.id === active);
  return (
    <div className="sticky top-16 z-30 -mx-5 bg-sky-0/90 px-5 pt-2 backdrop-blur-md md:top-20 md:-mx-8 md:px-8">
      <nav aria-label={`${mentorName} 멘토 시트`} className="flex items-end gap-1.5 overflow-x-auto [scrollbar-width:none]">
        {sheets.map((s, i) => {
          const on = s.id === active;
          const c = s.tone;
          return (
            <Link
              key={s.id}
              href={mentorSheetPath(mentor, s.id)}
              scroll={false}
              aria-current={on ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-t-xl px-4 text-[15px] font-bold transition-all sm:px-5 ${
                on ? `h-12 ${c.solid} text-white shadow-[0_-6px_16px_-10px_rgba(20,30,80,0.6)]` : `h-10 ${c.soft} ${c.text} opacity-80 hover:h-11 hover:opacity-100`
              }`}
            >
              <span aria-hidden="true" className={`grid h-5 w-5 place-items-center rounded-[5px] font-display text-[13px] font-normal leading-none ${on ? `bg-white ${c.text}` : `${c.solid} text-white`}`}>
                {i + 1}
              </span>
              {s.label}
              {s.done && <span className={`rounded-full px-2 py-0.5 text-xs ${on ? "bg-white/25" : "bg-white"}`}>완료</span>}
              <span className={`hidden font-display text-[13px] font-normal tracking-[0.06em] sm:inline ${on ? "text-white/75" : "opacity-70"}`}>{s.en}</span>
            </Link>
          );
        })}
        <span className="ml-auto hidden shrink-0 pb-2.5 pl-3 text-xs text-mute md:inline">
          {mentorName} 멘토 · 시트 {index + 1}/{sheets.length}
        </span>
      </nav>
    </div>
  );
}
