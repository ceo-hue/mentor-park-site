"use client";

import Link from "next/link";
import { useId, useMemo, useState, useTransition } from "react";
import { CANCEL_REASON_LIMIT, CANCEL_REASONS, INQUIRY_STATUS_LABEL } from "@/lib/mentoring/inquiries";
import { removeEventRequest, type SiteActionResult } from "./actions";
import { T, Tag } from "@/app/mentoring/ui";
import type { EventRequestRow, EventRow } from "./types";

type Requests = NonNullable<EventRow["requests"]>;

const when = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

/**
 * 사이트 관리 → 행사: 멘토 요청 모아 보기. 들어온 차례(티켓 번호)대로, 멘토별로 걸러 볼 수 있다.
 * 요청 하나하나는 고른 멘토의 문의함에 있고, 상태(새 문의 · 확인함 · 완료)도 거기서 바꾼다.
 * 요청을 지울 때는 재신청 안내 메일을 먼저 보내고 지운다 (RemoveRequest).
 */
export function EventRequests({ slug, name, requests }: { slug: string; name: string; requests: Requests }) {
  const headingId = useId();
  const [mentor, setMentor] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [result, setResult] = useState<SiteActionResult | null>(null);
  const list = requests.list;
  const used = list ? Math.min(list.length, requests.total) : 0;
  const waiting = list ? list.filter((r) => r.waitlist).length : 0;
  const byMentor = useMemo(() => {
    const m = new Map<string, { name: string; count: number }>();
    for (const r of list ?? []) m.set(r.mentor, { name: r.mentorName, count: (m.get(r.mentor)?.count ?? 0) + 1 });
    return [...m.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [list]);
  const shown = (list ?? []).filter((r) => !mentor || r.mentor === mentor);
  const orphans = (list ?? []).filter((r) => r.outOfCrew);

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

      {result && (
        <p role="status" className={`mt-3 rounded-xl px-3 py-2 text-sm font-semibold ${result.error ? "bg-[#fdecec] text-[#a32d2d]" : "bg-[#e3f5ea] text-[#1d6a45]"}`}>
          {result.error ?? result.message}
        </p>
      )}

      {orphans.length > 0 && (
        <p className="mt-3 rounded-xl border border-[#f0d49a] bg-[#fff8e6] px-3 py-2 text-sm leading-relaxed text-[#6b4a10]">
          <b>멘토단에서 빠진 멘토에게 들어온 요청 {orphans.length}건</b>이 남아 있어요 ({[...new Set(orphans.map((r) => r.mentorName))].join(" · ")}). 요청을 열어 &lsquo;요청 삭제&rsquo;로 사유를 적어 안내하고 정리해 주세요.
        </p>
      )}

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
                    <span className="truncate text-xs text-mute max-sm:col-start-2 max-sm:row-start-2">
                      {r.outOfCrew && <span className="mr-1 rounded-full bg-[#fff4dc] px-1.5 py-0.5 text-[10px] font-bold text-[#865510]">멘토단에서 빠짐</span>}
                      {[r.organization, `${r.mentorName} 멘토`].filter(Boolean).join(" · ")}
                    </span>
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
                      <RemoveRequest
                        slug={slug}
                        row={r}
                        after={list.filter((q) => q.ticket > r.ticket).length}
                        promotes={!r.waitlist && list.some((q) => q.waitlist)}
                        onDone={(res) => {
                          setResult(res);
                          if (res.ok) setOpen(null);
                        }}
                      />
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

/**
 * 요청 삭제: 먼저 확인 상자를 열고, 지우면 생기는 일(티켓 번호 당김 · 대기자 승격)과 받는 주소를 보여 준다.
 * 기본은 재신청 안내 메일을 보낸 뒤 지운다. 내부 테스트 요청이면 메일을 끄고 지울 수 있다.
 */
function RemoveRequest({ slug, row, after, promotes, onDone }: { slug: string; row: EventRequestRow; after: number; promotes: boolean; onDone: (r: SiteActionResult) => void }) {
  const [asking, setAsking] = useState(false);
  const [notify, setNotify] = useState(true);
  // 멘토단에서 빠진 멘토에게 온 요청이면 그 사유를 먼저 넣어 둔다 (고쳐 쓸 수 있다)
  const [reason, setReason] = useState<string>(row.outOfCrew ? CANCEL_REASONS[0] : "");
  const [pending, start] = useTransition();
  const reasonId = useId();
  const missing = notify && reason.trim().length < 2;
  const label = row.waitlist ? "대기" : `#${row.ticket}`;

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="justify-self-start rounded-xl border border-[#e3b3b3] bg-white px-3 py-1.5 text-xs font-bold text-[#a32d2d] hover:border-[#a32d2d]">
        요청 삭제…
      </button>
    );
  }
  return (
    <div role="group" aria-label={`${row.name} 요청 삭제`} className="grid gap-2.5 rounded-2xl border border-[#e3b3b3] bg-white p-3.5">
      <p className="text-sm font-bold text-[#a32d2d]">
        {label} {row.name} 님의 요청을 지웁니다. 지우면 되돌릴 수 없어요.
      </p>
      <ul className="list-disc space-y-0.5 pl-5 text-xs leading-relaxed text-ink/75">
        <li>{row.mentorName} 멘토 문의함에서도 함께 사라집니다.</li>
        {after > 0 && <li>뒤에 들어온 요청 {after}건의 티켓 번호가 하나씩 당겨집니다.</li>}
        {promotes && <li>대기 중인 첫 번째 분이 티켓을 받게 됩니다. 그분께는 따로 메일이 가지 않아요.</li>}
      </ul>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-1" />
        <span>
          <b>재신청 안내 메일 보내기</b>
          <span className="block text-xs text-mute">받는 곳 {row.email} · 적어 주신 삭제 사유와 행사 페이지에서 다시 요청하는 버튼이 갑니다. 내부 테스트 요청이면 끄고 지워도 됩니다.</span>
        </span>
      </label>
      {notify && (
        <div className="grid gap-1.5">
          <label htmlFor={reasonId} className="text-xs font-bold text-ink/75">
            삭제 사유 <span className="font-normal text-mute">메일의 &lsquo;취소 사유&rsquo; 칸에 그대로 들어가요</span>
          </label>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="사유 예시 넣기">
            {CANCEL_REASONS.map((text) => (
              <button key={text} type="button" onClick={() => setReason(text)} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${reason === text ? "border-planet-ink bg-sky-1 text-planet-ink" : "border-ink/15 bg-white text-ink/70 hover:border-planet-ink"}`}>
                {text.split(/[,.]/)[0]}
              </button>
            ))}
          </div>
          <textarea id={reasonId} value={reason} required maxLength={CANCEL_REASON_LIMIT} rows={3} onChange={(e) => setReason(e.target.value)} placeholder="요청한 분이 읽을 사유를 적어 주세요." aria-invalid={missing} className="rounded-xl border border-ink/15 px-3 py-2 text-sm" />
          <p className="text-right text-[11px] text-mute">{reason.length} / {CANCEL_REASON_LIMIT}</p>
          <div className="rounded-xl bg-sky-0 px-3 py-2.5 text-xs leading-relaxed text-ink/80">
            <p className="font-bold text-ink">받는 분이 보게 될 메일</p>
            <p className="mt-1">제목: {row.eventName} 멘토 요청이 취소되었습니다 · 다시 신청해 주세요</p>
            <p className="mt-1">{row.name} 대표님, 안녕하세요. {row.eventName}에 보내 주신 멘토 요청이 아래 사유로 취소되어 신청 목록에서 정리되었습니다.</p>
            <p className="mt-1 whitespace-pre-wrap border-l-2 border-planet-ink pl-2">취소 사유: {reason.trim() || "(아직 적지 않음)"}</p>
            <p className="mt-1">+ 요청 정보 카드 · &lsquo;멘토 다시 요청하기&rsquo; 버튼</p>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || missing}
          onClick={() =>
            start(async () => {
              const res = await removeEventRequest(slug, row.id, { notify, reason });
              onDone(res);
              if (res.ok) setAsking(false);
            })
          }
          className="inline-flex min-h-10 items-center rounded-xl bg-[#a32d2d] px-4 text-sm font-bold text-white disabled:opacity-60"
        >
          {pending ? "처리하는 중…" : notify ? "안내 메일 보내고 삭제" : "메일 없이 삭제"}
        </button>
        <button type="button" disabled={pending} onClick={() => setAsking(false)} className="inline-flex min-h-10 items-center rounded-xl border border-ink/15 bg-white px-4 text-sm font-bold text-ink/75">
          취소
        </button>
      </div>
    </div>
  );
}
