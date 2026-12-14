"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { INQUIRY_STATUS_LABEL } from "@/lib/mentoring/inquiries";
import { T, Tag } from "@/app/mentoring/ui";
import type { EventRow } from "./types";

type Requests = NonNullable<EventRow["requests"]>;

const when = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

/**
 * 사이트 관리 → 행사: 멘토 요청 모아 보기. 들어온 차례(티켓 번호)대로, 멘토별로 걸러 볼 수 있다.
 * 요청 하나하나는 고른 멘토의 문의함에 있고, 상태(새 문의 · 확인함 · 완료)도 거기서 바꾼다.
 */
export function EventRequests({ slug, name, requests }: { slug: string; name: string; requests: Requests }) {
  const headingId = useId();
  const [mentor, setMentor] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const list = requests.list;
  const used = list ? Math.min(list.length, requests.total) : 0;
  const waiting = list ? list.filter((r) => r.waitlist).length : 0;
  const byMentor = useMemo(() => {
    const m = new Map<string, { name: string; count: number }>();
    for (const r of list ?? []) m.set(r.mentor, { name: r.mentorName, count: (m.get(r.mentor)?.count ?? 0) + 1 });
    return [...m.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [list]);
  const shown = (list ?? []).filter((r) => !mentor || r.mentor === mentor);

  function exportCsv() {
    // 엑셀에서 수식으로 읽히지 않게 = + - @ 로 시작하는 칸은 앞에 '를 붙인다
    const cell = (v: string | number) => {
      const s = String(v);
      return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
    };
    const head = ["티켓", "대기", "요청 시각", "멘토", "이름", "소속", "이메일", "전화번호", "상태", "멘토링 받고 싶은 내용"];
    const rows = shown.map((r) => [r.ticket, r.waitlist ? "대기" : "", when(r.created_at), r.mentorName, r.name, r.organization, r.email, r.phone, INQUIRY_STATUS_LABEL[r.status], r.message].map(cell).join(","));
    const blob = new Blob(["﻿" + [head.map(cell).join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `멘토요청-${slug}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <section aria-labelledby={headingId} className="min-w-0 border-t border-ink/10 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h4 id={headingId} className="flex flex-wrap items-baseline gap-x-2">
          <Tag>REQUESTS</Tag>
          <span className={T.heading}>멘토 요청</span>
          <span className={`${T.small} text-mute`}>
            티켓 {used} / {requests.total}장 사용 · 남은 {Math.max(0, requests.total - used)}장{waiting > 0 && ` · 대기 ${waiting}명`} · 마감 {requests.until.slice(5).replace("-", ".")}
          </span>
        </h4>
        {list && list.length > 0 && (
          <button type="button" onClick={exportCsv} title={`${name} 멘토 요청을 엑셀용 CSV로 내려받기`} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold text-planet-ink hover:border-planet-ink">
            CSV 받기
          </button>
        )}
      </div>

      {!list ? (
        <p className={`mt-3 ${T.small} text-mute`}>요청을 읽지 못했습니다. 잠시 뒤 새로고침해 주세요.</p>
      ) : list.length === 0 ? (
        <p className={`mt-3 ${T.small} text-mute`}>아직 들어온 요청이 없습니다. 신청자가 &lsquo;요청하기&rsquo;를 누르면 여기와 고른 멘토의 문의함에 함께 보입니다.</p>
      ) : (
        <>
          {/* 멘토별 요청 수: 누르면 그 멘토 요청만 */}
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="멘토별로 보기">
            {[["", { name: "전체", count: list.length }] as const, ...byMentor].map(([slugKey, m]) => {
              const on = mentor === slugKey;
              return (
                <button key={slugKey || "all"} type="button" aria-pressed={on} onClick={() => setMentor(slugKey)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold ${on ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white text-ink/75 hover:border-planet-ink"}`}>
                  {m.name} <span className={on ? "text-white/75" : "text-mute"}>{m.count}</span>
                </button>
              );
            })}
          </div>

          <ol className="mt-3 divide-y divide-ink/10 overflow-hidden rounded-2xl border border-ink/10">
            {shown.map((r) => {
              const expanded = open === r.id;
              return (
                <li key={r.id} className="bg-white">
                  <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : r.id)} className="grid w-full grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2.5 text-left hover:bg-sky-0 sm:grid-cols-[3rem_6rem_minmax(0,1fr)_7rem_5rem_auto]">
                    <span className={`row-span-2 text-center text-sm font-black sm:row-span-1 ${r.waitlist ? "text-[#865510]" : "text-planet-ink"}`}>{r.waitlist ? "대기" : `#${r.ticket}`}</span>
                    <span className="truncate text-sm font-bold sm:order-none">{r.name}</span>
                    <span className="truncate text-xs text-mute max-sm:col-start-2 max-sm:row-start-2">{[r.organization, `${r.mentorName} 멘토`].filter(Boolean).join(" · ")}</span>
                    <span className="hidden truncate text-xs text-mute sm:block">{when(r.created_at)}</span>
                    <span className={`hidden rounded-full px-2 py-0.5 text-center text-[11px] font-bold sm:block ${r.status === "requested" ? "bg-[#fff4dc] text-[#865510]" : r.status === "done" ? "bg-[#e3f5ea] text-[#1d6a45]" : "bg-sky-1 text-planet-ink"}`}>{INQUIRY_STATUS_LABEL[r.status]}</span>
                    <span aria-hidden="true" className="row-span-2 text-mute sm:row-span-1">{expanded ? "▴" : "▾"}</span>
                  </button>
                  {expanded && (
                    <div className="grid gap-2 border-t border-ink/5 bg-sky-0 px-4 py-3 text-sm sm:pl-[4.75rem]">
                      <p className="flex flex-wrap gap-x-4 gap-y-1">
                        <a href={`mailto:${r.email}`} className="font-semibold text-planet-ink underline underline-offset-2">{r.email}</a>
                        <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="font-semibold text-planet-ink underline underline-offset-2">{r.phone}</a>
                        <span className="text-mute sm:hidden">{when(r.created_at)} · {INQUIRY_STATUS_LABEL[r.status]}</span>
                      </p>
                      <p className="whitespace-pre-wrap leading-relaxed">{r.message}</p>
                      <Link href={`/mentoring/admin?tab=inquiries&mentor=${encodeURIComponent(r.mentor)}`} className="justify-self-start text-xs font-bold text-planet-ink hover:underline">
                        {r.mentorName} 멘토 문의함에서 상태 바꾸기 · 메모 →
                      </Link>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
