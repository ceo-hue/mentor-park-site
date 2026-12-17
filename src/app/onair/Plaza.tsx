"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { PlazaEvent, PlazaMentor } from "@/lib/site/onair";

/**
 * 광장의 움직이는 부분: 행사를 고르면 그 행사의 멘토가, 멘토를 고르면 그 멘토의 행사가 밝아진다.
 * 멘토마다 '어디서 만날 수 있는지'를 지금 열린 행사 → 다가올 행사 순으로 알려 준다.
 */
export default function Plaza({ events, mentors }: { events: PlazaEvent[]; mentors: PlazaMentor[] }) {
  const [event, setEvent] = useState<string>();
  const [mentor, setMentor] = useState<string>();
  const live = events.filter((e) => e.state === "live");
  const next = events.filter((e) => e.state === "upcoming").sort((a, b) => a.date.localeCompare(b.date));
  const past = events.filter((e) => e.state === "past").sort((a, b) => b.date.localeCompare(a.date));
  const names = useMemo(() => new Map(mentors.map((m) => [m.slug, m])), [mentors]);
  const eventsOf = useMemo(() => {
    const map = new Map<string, PlazaEvent[]>();
    for (const e of events) for (const s of e.mentors) map.set(s, [...(map.get(s) ?? []), e]);
    return map;
  }, [events]);
  // 멘토단 위에 놓을 행사 고르기: 멘토가 있는 행사만, 열린 것부터
  const chips = [...live, ...next, ...past].filter((e) => e.mentors.length > 0);
  const picked = event ? events.find((e) => e.key === event) : undefined;
  const lit = (slug: string) => (picked ? picked.mentors.includes(slug) : mentor ? mentor === slug : true);
  const litEvent = (e: PlazaEvent) => (mentor ? e.mentors.includes(mentor) : event ? e.key === event : true);
  const choose = (key?: string) => { setMentor(undefined); setEvent((k) => (k === key ? undefined : key)); };
  const chooseMentor = (slug: string) => { setEvent(undefined); setMentor((s) => (s === slug ? undefined : slug)); };

  const faces = (e: PlazaEvent, n = 6) => e.mentors.length > 0 && (
    <div className="mt-4 flex items-center gap-2">
      <div className="flex -space-x-2">
        {e.mentors.slice(0, n).map((s) => names.get(s) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={s} src={names.get(s)!.photo} alt="" width={32} height={32} loading="lazy"
            className={`size-8 rounded-full border-2 object-cover transition ${mentor === s ? "border-[#ffd27a]" : "border-[#0b1222]"}`} />
        ))}
      </div>
      <span className="text-xs text-[#b9c8df]">멘토 {e.mentors.length}명{e.mentors.length > n ? ` (+${e.mentors.length - n})` : ""}</span>
    </div>
  );

  return (
    <>
      {/* 1. 지금 ON AIR */}
      <section id="live" aria-labelledby="live-title" className="scroll-mt-24 py-10">
        <Heading id="live-title" tag="NOW ON AIR" title="지금 ON AIR" note="지금 참여하거나 멘토 요청을 보낼 수 있는 행사예요." />
        {live.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-sm text-[#b9c8df]">지금 열린 행사는 없어요. 아래 다가올 일정을 확인해 주세요.</p>
        ) : (
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {live.map((e) => (
              <article key={e.key} data-on={litEvent(e)}
                className="group relative overflow-hidden rounded-3xl border border-[#ff5a6e]/40 bg-[linear-gradient(140deg,rgba(255,90,110,0.12),rgba(11,18,34,0.9)_45%)] p-5 transition-opacity data-[on=false]:opacity-35 sm:p-6">
                <div className="flex items-start gap-4">
                  {e.poster && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.poster} alt="" width={88} height={120} loading="lazy" className="hidden h-[120px] w-[88px] shrink-0 rounded-xl object-cover sm:block" />
                  )}
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1.5 rounded-full bg-[#ff5a6e] px-2.5 py-0.5 text-[11px] font-black tracking-wider text-white">
                      <span className="size-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none" />ON AIR
                    </p>
                    <h3 className="mt-2 break-keep text-xl font-bold leading-snug sm:text-2xl">{e.name}</h3>
                    <p className="mt-1 break-keep text-sm text-[#c1cde1]">{e.line}</p>
                    <p className="mt-2 text-xs text-[#93a6c4]">{[e.when, e.place].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
                {e.tickets && (
                  <div className="mt-5">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-bold text-[#ffd27a]">멘토 요청 티켓</span>
                      <span className="text-[#dfe8f6]">
                        {e.tickets.left === null ? `${e.tickets.total}장` : <><b className="text-lg text-white">{e.tickets.left}</b> / {e.tickets.total}장 남음</>}
                        <span className="ml-2 text-xs text-[#93a6c4]">{e.tickets.until.slice(5).replace("-", ".")} 마감</span>
                      </span>
                    </div>
                    {e.tickets.left !== null && (
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                        <div className="h-full rounded-full bg-[linear-gradient(90deg,#ffd27a,#ff9b6a)]" style={{ width: `${(e.tickets.left / e.tickets.total) * 100}%` }} />
                      </div>
                    )}
                  </div>
                )}
                {faces(e)}
                <div className="mt-5 flex flex-wrap gap-2">
                  <Link href={e.href} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-5 text-sm font-black text-[#0b1222] hover:bg-[#ffd27a]">
                    {e.tickets?.open ? "멘토 고르고 요청하기" : "행사 참여하기"} <span aria-hidden="true">→</span>
                  </Link>
                  {e.mentors.length > 0 && (
                    <button type="button" onClick={() => { choose(e.key); document.getElementById("crew")?.scrollIntoView({ behavior: "smooth" }); }}
                      className="inline-flex min-h-11 items-center rounded-full border border-white/25 px-4 text-sm font-bold text-[#dfe8f6] hover:border-white">
                      이 행사 멘토단 보기
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 2. 다가올 일정 */}
      {next.length > 0 && (
        <section id="next" aria-labelledby="next-title" className="scroll-mt-24 border-t border-white/10 py-10">
          <Heading id="next-title" tag="COMING UP" title="다가올 일정" note="곧 열리는 행사예요. 날짜가 가까운 순서예요." />
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {next.map((e) => (
              <li key={e.key} data-on={litEvent(e)} className="transition-opacity data-[on=false]:opacity-35">
                <Link href={e.href} className="block h-full rounded-2xl border border-dashed border-[#ffd27a]/45 bg-white/[0.03] p-5 hover:border-[#ffd27a]">
                  <p className="font-mono text-xs text-[#ffd27a]">{e.when}</p>
                  <h3 className="mt-2 break-keep font-bold">{e.name}</h3>
                  <p className="mt-1 line-clamp-2 break-keep text-sm text-[#b9c8df]">{e.line}</p>
                  {faces(e, 5)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. 멘토단: 어디서 만날 수 있는지 */}
      <section id="crew" aria-labelledby="crew-title" className="scroll-mt-24 border-t border-white/10 py-10">
        <Heading id="crew-title" tag="MENTOR CREW" title="멘토단" note="행사를 고르면 그 행사의 멘토가, 멘토를 고르면 그 멘토의 행사가 밝아져요. 만나고 싶은 멘토가 있다면 그 멘토가 함께하는 행사에 참여하세요." />
        {chips.length > 0 && (
          <div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="행사로 멘토 보기">
            <Chip on={!event && !mentor} onClick={() => { setEvent(undefined); setMentor(undefined); }}>전체</Chip>
            {chips.map((e) => (
              <Chip key={e.key} on={event === e.key} onClick={() => choose(e.key)} live={e.state === "live"}>{e.name}</Chip>
            ))}
          </div>
        )}
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mentors.map((m) => {
            const mine = eventsOf.get(m.slug) ?? [];
            const meet = mine.find((e) => e.state === "live") ?? mine.find((e) => e.state === "upcoming");
            return (
              <li key={m.slug} data-on={lit(m.slug)} className="transition-opacity data-[on=false]:opacity-30">
                <article className={`flex h-full flex-col rounded-2xl border p-4 ${mentor === m.slug ? "border-[#ffd27a]" : "border-white/12"} bg-white/[0.04]`}>
                  <button type="button" onClick={() => chooseMentor(m.slug)} aria-pressed={mentor === m.slug}
                    className="flex items-center gap-3 text-left">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.photo} alt="" width={56} height={56} loading="lazy" className="size-14 shrink-0 rounded-2xl object-cover" />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <b className="text-base">{m.name}</b>
                        {meet?.state === "live" && <span className="rounded-full bg-[#ff5a6e]/20 px-2 py-0.5 text-[10px] font-bold text-[#ff9aa6]">지금 만날 수 있어요</span>}
                      </span>
                      <span className="mt-0.5 block line-clamp-2 text-xs text-[#a9b9d2]">{m.title}</span>
                    </span>
                  </button>
                  {m.tags.length > 0 && (
                    <p className="mt-3 flex flex-wrap gap-1">{m.tags.map((t) => <span key={t} className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-[#c9d7ec]">{t}</span>)}</p>
                  )}
                  {mine.length > 0 && (
                    <p className="mt-3 text-[11px] leading-relaxed text-[#8fa3c2]">
                      함께한 행사 · {mine.map((e) => e.name).join(", ")}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-4 text-sm font-bold">
                    {meet && <Link href={meet.href} className="text-[#ffd27a] hover:underline">{meet.name}에서 만나기 →</Link>}
                    <Link href={`/mentoring/mentors/${m.slug}`} className="text-[#c9d7ec] hover:text-white">멘토 소개 →</Link>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </section>

      {/* 4. 지나온 기록 */}
      {past.length > 0 && (
        <section id="record" aria-labelledby="record-title" className="scroll-mt-24 border-t border-white/10 py-10">
          <Heading id="record-title" tag="ARCHIVE" title="지나온 기록" note="온에어플래닛이 함께해 온 행사와 강의예요." />
          <ul className="mt-6 border-t border-white/10">
            {past.map((e) => (
              <li key={e.key} data-on={litEvent(e)} className="border-b border-white/10 transition-opacity data-[on=false]:opacity-35">
                <Link href={e.href} target={e.external ? "_blank" : undefined} rel={e.external ? "noopener noreferrer" : undefined}
                  className="grid gap-1 py-4 hover:text-[#ffd27a] sm:grid-cols-[9rem_1fr_auto] sm:items-center sm:gap-4">
                  <span className="font-mono text-xs text-[#93a6c4]">{e.when}</span>
                  <span className="min-w-0"><b className="break-keep">{e.name}</b><span className="mt-0.5 block truncate text-sm text-[#a9b9d2]">{e.line}</span></span>
                  <span className="text-xs text-[#93a6c4]">{e.mentors.length > 0 ? `멘토 ${e.mentors.length}명 · ` : ""}{e.external ? "기록 보기 ↗" : "기록 보기 →"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Heading({ id, tag, title, note }: { id: string; tag: string; title: string; note: string }) {
  return (
    <div>
      <p className="font-mono text-[11px] tracking-[.25em] text-[#ffd27a]">{tag}</p>
      <h2 id={id} className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">{title}</h2>
      <p className="mt-2 max-w-2xl break-keep text-sm text-[#b9c8df]">{note}</p>
    </div>
  );
}

function Chip({ on, live, onClick, children }: { on: boolean; live?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition ${
        on ? "border-[#ffd27a] bg-[#ffd27a] text-[#0b1222]" : "border-white/20 text-[#c9d7ec] hover:border-white/50"}`}>
      {live && <span aria-hidden="true" className="size-1.5 rounded-full bg-[#ff5a6e]" />}
      {children}
    </button>
  );
}
