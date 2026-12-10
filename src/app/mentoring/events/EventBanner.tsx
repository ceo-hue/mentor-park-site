import Link from "next/link";
import { eventName, type MentorEvent } from "@/content/events";
import { eventDate, eventStatus, liveSession } from "./format";

/** 멘토 목록 맨 위의 행사 안내 (누르면 행사 페이지로) */
export function EventBanner({ event: e, href }: { event: MentorEvent; href: string }) {
  const status = eventStatus(e);
  const live = liveSession(e);
  return (
    <Link
      href={href}
      className="holo holo-dots group relative flex items-center gap-4 overflow-hidden rounded-[1.75rem] p-4 text-ink ring-1 ring-ink/10 transition-[filter] hover:brightness-105 sm:gap-6 sm:p-5"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={e.poster} alt="" width={874} height={1240} className="relative h-32 w-[5.6rem] shrink-0 rounded-xl object-cover shadow-[0_12px_24px_-14px_rgba(20,30,80,0.7)] sm:h-40 sm:w-28" />
      <div className="relative min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex min-h-6 items-center rounded-full px-2.5 text-xs font-black ${status.kind === "done" ? "bg-ink/10 text-ink/70" : "bg-planet-ink text-white"}`}>
            {status.kind === "today" && <span aria-hidden="true" className="mr-1.5 h-1.5 w-1.5 animate-pulse rounded-full bg-white" />}
            {status.label}
          </span>
          <span className="font-display text-[13px] tracking-[0.08em] text-planet-ink">EVENT</span>
        </p>
        <p className="mt-2 text-2xl font-black leading-tight tracking-tight sm:text-3xl">{eventName(e)}</p>
        <p className="text-sm font-bold text-planet-ink sm:text-base">{e.subtitle}</p>
        <p className="mt-2 text-[13px] font-semibold leading-snug text-ink/75">
          {eventDate(e.date)} {e.start}–{e.end}
          {e.venue && (
            <>
              <br className="sm:hidden" />
              <span className="max-sm:hidden"> · </span>
              {e.venue.name.replace(/\s*\(.*\)$/, "")}
            </>
          )}
        </p>
        {live && <p className="mt-1.5 text-[13px] font-bold text-planet-ink">지금: {live.title}</p>}
        <span className="mt-3 inline-flex min-h-10 items-center gap-1 rounded-full bg-planet-ink px-4 text-sm font-bold text-white group-hover:brightness-110">
          행사 안내 보기 <span aria-hidden="true">→</span>
        </span>
      </div>
    </Link>
  );
}
