"use client";

import { Satellite } from "@/components/ui/toggles/Satellite";
import { Saturn } from "@/components/ui/toggles/Marks";
import Link from "next/link";
import { useId, useMemo, useState, useTransition } from "react";
import { CANCEL_REASON_LIMIT, CANCEL_REASONS, INQUIRY_STATUS_LABEL, MATCH_REASONS } from "@/lib/mentoring/inquiries";
import { changeEventTicket, type TicketAction, type SiteActionResult } from "./actions";
import { HOLO_BAND, T, Tag } from "@/app/mentoring/ui";
import type { EventRequestRow, EventRow } from "./types";

type Requests = NonNullable<EventRow["requests"]>;

const when = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

/** 멘토별 보기 칩의 '처리할 일' 자리 (멘토 slug와 겹치지 않는 값) */
const TODO = "__todo";

export function EventRequests({ slug, name, requests }: { slug: string; name: string; requests: Requests }) {
  const headingId = useId();
  const [mentor, setMentor] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [result, setResult] = useState<SiteActionResult | null>(null);
  const all = requests.list;
  const [pending, start] = useTransition();
  const list = useMemo(() => all?.filter(r => !r.cancelled && !r.released) ?? null, [all]);
  const held = all?.filter(r => r.cancelled && !r.released) ?? [];
  const released = all?.filter(r => r.released) ?? [];
  const used = all?.filter(r => !r.released && !r.waitlist).length ?? 0;
  const waiting = all?.filter(r => r.waitlist) ?? [];
  const heldSeats = held.filter(r => !r.waitlist).length;
  const stats = [
    ["전체 티켓", requests.total + "장"], ["멘토 배정", used - heldSeats + "명"], ["변경 대기", heldSeats + "명"],
    ["남은 티켓", Math.max(0, requests.total - used) + "장"], ["티켓 대기", waiting.length + "명"], ["신청 취소", released.length + "명"],
  ];

  // 매칭할 멘토를 고를 때 지금 몇 명을 맡고 있는지 함께 보여 준다
  const crew = requests.crew.map(m => ({ ...m, count: list?.filter(r => r.mentor === m.slug).length ?? 0 }));

  function controls(row: EventRequestRow) {
    return <TicketControls key={row.id + "-" + row.version} row={row} first={waiting[0]} crew={crew} pending={pending} run={input => {
      setResult(null);
      start(async () => {
        try {
          const res = await changeEventTicket(slug, row.id, input);
          setResult(res);
          if (res.ok) { setOpen(null); setMentor(""); }
        } catch { setResult({ error: "처리 결과를 확인하지 못했습니다. 새로고침 후 확인해 주세요." }); }
      });
    }} />;
  }
  const byMentor = useMemo(() => {
    const m = new Map<string, { name: string; count: number }>();
    for (const r of list ?? []) m.set(r.mentor, { name: r.mentorName, count: (m.get(r.mentor)?.count ?? 0) + 1 });
    return [...m.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [list]);
  // '처리할 일': 아직 답하지 않은 새 문의만 (멘토 변경 대기는 아래 칸)
  const todo = (list ?? []).filter((r) => r.status === "requested").length;
  const shown = (list ?? []).filter((r) => !mentor || (mentor === TODO ? r.status === "requested" : r.mentor === mentor));
  const orphans = (list ?? []).filter((r) => r.outOfCrew);

  function exportCsv() {
    // 엑셀에서 수식으로 읽히지 않게 = + - @ 로 시작하는 칸은 앞에 '를 붙인다
    const cell = (v: string | number) => {
      const s = String(v);
      return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
    };
    const head = ["신청번호", "티켓 상태", "요청 시각", "멘토", "이름", "소속", "이메일", "전화번호", "상태", "멘토링 받고 싶은 내용", "처리 사유"];
    const rows = (all ?? []).filter(r => !mentor || r.mentor === mentor).map(r =>
      [r.ticket, seatLabel(r), when(r.created_at), r.mentorName, r.name, r.organization, r.email, r.phone,
        r.released ? "신청 취소" : r.cancelled ? "멘토 변경 대기" : INQUIRY_STATUS_LABEL[r.status],
        r.message, r.released?.reason ?? r.cancelled?.reason ?? ""].map(cell).join(","),
    );
    const blob = new Blob(["﻿" + [head.map(cell).join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `멘토요청-${slug}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <section aria-labelledby={headingId} className="min-w-0 border-t border-ink/10 p-4 sm:p-5">
      <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 ${HOLO_BAND}`}>
        <h4 id={headingId} className="flex flex-wrap items-baseline gap-x-2">
          <Tag>REQUESTS</Tag>
          <span className={T.heading}>멘토 요청</span>
          <span className={`${T.small} text-mute`}>
            신청번호 고정 · 마감 {requests.until.slice(5).replace("-", ".")}
          </span>
        </h4>
        {all && all.length > 0 && (
          <button type="button" onClick={exportCsv} title={`${name} 멘토 요청을 엑셀용 CSV로 내려받기`} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold text-planet-ink hover:border-planet-ink">
            CSV 받기
          </button>
        )}
      </div>

      {all && <dl className="mt-3 grid grid-cols-3 gap-2 lg:grid-cols-6">
        {stats.map(([label, value]) => <div key={label} className="rounded-xl border border-ink/10 bg-sky-0 p-3">
          <dt className="text-xs font-semibold text-mute">{label}</dt>
          <dd className="mt-1 text-lg font-black tabular-nums text-planet-ink">{value}</dd>
        </div>)}
      </dl>}
      {held.length > heldSeats && <p className="mt-2 text-xs text-mute">티켓 대기 중인 {held.length - heldSeats}명도 멘토를 변경하고 있습니다.</p>}
      {result && (
        <p role="status" className={`sticky top-24 z-10 mt-3 rounded-xl px-3 py-2 text-sm font-semibold ${result.error || result.message?.includes("실패") ? "bg-[#fdecec] text-[#a32d2d]" : "bg-[#e3f5ea] text-[#1d6a45]"}`}>
          {result.error ?? result.message}
        </p>
      )}

      {orphans.length > 0 && (
        <p className="mt-3 rounded-xl border border-[#f0d49a] bg-[#fff8e6] px-3 py-2 text-sm leading-relaxed text-[#6b4a10]">
          <b>멘토단에서 빠진 멘토에게 들어온 요청 {orphans.length}건</b>이 남아 있어요 ({[...new Set(orphans.map((r) => r.mentorName))].join(" · ")}). 신청 내역에서 &lsquo;다른 멘토 매칭&rsquo;으로 직접 연결하거나, &lsquo;멘토 변경 요청&rsquo;으로 신청자가 다시 고르게 해 주세요.
        </p>
      )}

      {!list ? (
        <p className={`mt-3 ${T.small} text-mute`}>요청을 읽지 못했습니다. 잠시 뒤 새로고침해 주세요.</p>
      ) : list.length === 0 ? (
        <p className={`mt-3 ${T.small} text-mute`}>{all?.length ? "진행 중인 멘토 요청이 없습니다." : "아직 들어온 요청이 없습니다."}</p>
      ) : (
        <>
          {/* 멘토별 요청 수: 누르면 그 멘토 요청만 */}
          <div className="relative mt-3 flex flex-wrap gap-1.5" role="group" aria-label="멘토별로 보기">
            {[["", { name: "전체", count: list.length }] as const, ...(todo ? [[TODO, { name: "처리할 일", count: todo }] as const] : []), ...byMentor].map(([slugKey, m]) => {
              const on = mentor === slugKey;
              return (
                <button key={slugKey || "all"} type="button" aria-pressed={on} onClick={() => setMentor(slugKey)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold ${on ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white text-ink/75 hover:border-planet-ink"}`}>
                  {m.name} <span className={on ? "text-white/75" : "text-mute"}>{m.count}</span>
                </button>
              );
            })}
            <Satellite at={mentor || "all"} track tone="#f5a524" />
          </div>

          {/* 카드 격자: 누른 카드의 상세는 그 줄 바로 아래에 넓게 열리고, 뒤 카드는 빈칸을 채운다 (grid-flow dense) */}
          <ol className="mt-3 grid grid-flow-row-dense grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {shown.flatMap((r) => {
              const expanded = open === r.id;
              const fresh = r.status === "requested";
              const detailId = `${headingId}-q-${r.id}`;
              const card = (
                <li key={r.id} className="min-w-0">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={expanded ? detailId : undefined}
                    onClick={() => setOpen(expanded ? null : r.id)}
                    className={`flex h-full w-full flex-col rounded-2xl border px-3 py-2.5 text-left transition-colors ${expanded ? "border-planet-ink bg-white ring-2 ring-planet-ink/15" : fresh ? "border-[#f1d9a8] bg-[#fffbf2] hover:border-[#d9a74a]" : "border-ink/10 bg-white hover:border-planet-ink"}`}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className={`text-sm font-black tabular-nums ${r.waitlist ? "text-[#865510]" : "text-planet-ink"} flex items-center gap-1.5`}>#{r.ticket}<Saturn size={18} /></span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${fresh ? "bg-[#fff4dc] text-[#865510]" : r.status === "done" ? "bg-[#e3f5ea] text-[#1d6a45]" : "bg-sky-1 text-planet-ink"}`}>{INQUIRY_STATUS_LABEL[r.status]}</span>
                    </span>
                    <span className="mt-1.5 truncate text-[15px] font-bold">
                      {r.name}
                      {r.movedFrom && <span title={`${r.movedFrom} 멘토에서 변경`} className="ml-1 rounded-full bg-sky-1 px-1.5 py-0.5 align-middle text-[10px] font-bold text-planet-ink">변경 완료</span>}
                    </span>
                    <span className="mt-0.5 truncate text-xs text-mute">{r.organization || "\u00a0"}</span>
                    <span className="truncate text-xs font-semibold text-ink/75">{r.mentorName} 멘토</span>
                    {(r.waitlist || r.outOfCrew) && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {r.waitlist && <span className="rounded-full bg-[#fff4dc] px-1.5 py-0.5 text-[10px] font-bold text-[#865510]">{seatLabel(r)}</span>}
                        {r.outOfCrew && <span className="rounded-full bg-[#fff4dc] px-1.5 py-0.5 text-[10px] font-bold text-[#865510]">멘토단에서 빠짐</span>}
                      </span>
                    )}
                    <span className="mt-auto flex w-full items-center justify-between pt-1.5 text-[11px] text-mute">
                      {when(r.created_at)}
                      <span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
                    </span>
                  </button>
                </li>
              );
              if (!expanded) return [card];
              return [
                card,
                <li key={`${r.id}-detail`} id={detailId} className="col-span-full grid gap-2 rounded-2xl border border-planet-ink/25 bg-sky-0 px-4 py-3 text-sm">
                  <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <b className="text-planet-ink">#{r.ticket} {r.name}</b>
                    <a href={`mailto:${r.email}`} className="font-semibold text-planet-ink underline underline-offset-2">{r.email}</a>
                    <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="font-semibold text-planet-ink underline underline-offset-2">{r.phone}</a>
                  </p>
                  <p className="whitespace-pre-wrap leading-relaxed">{r.message}</p>
                  <Link href={`/mentoring/admin?tab=inquiries&mentor=${encodeURIComponent(r.mentor)}`} className="justify-self-start text-xs font-bold text-planet-ink hover:underline">
                    {r.mentorName} 멘토 문의함에서 상태 바꾸기 · 메모 →
                  </Link>
                  {controls(r)}
                </li>,
              ];
            })}
          </ol>
        </>
      )}

      {[held, released].map((rows, i) => rows.length > 0 && (
        <section key={i} className="mt-6">
          <h5 className="text-sm font-black">{i ? "신청 취소 내역" : "멘토 변경 대기"} · {rows.length}명</h5>
          <p className="mt-1 text-xs text-mute">{i ? "신청번호와 기록은 남고, 기존 멘토 변경 링크는 만료됩니다." : "신청자가 다른 멘토를 선택하거나 관리자가 매칭하면 같은 신청번호로 위 목록에 돌아옵니다."}</p>
          <ul className="mt-3 grid gap-2">
            {rows.map(r => {
              const action = r.released ?? r.cancelled!;
              const lastMail = r.history.findLast(h => !!h.mail)?.mail;
              return <li key={r.id} className="rounded-2xl border border-ink/10 bg-sky-0 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <b>#{r.ticket}　{r.name}</b><strong className="rounded-full bg-white px-3 py-1 text-xs text-planet-ink">{seatLabel(r)}</strong>
                  <span className="text-xs text-mute">{r.organization} · {r.mentorName} 멘토 · {r.email}</span>
                </div>
                <p className="my-2 wrap-anywhere">{when(action.at)} · {action.reason}</p>
                <p className="text-xs font-semibold text-mute">{lastMail ? mailLabels[lastMail] : r.cancelled?.mailed ? "메일 발송 완료" : r.cancelled?.quiet ? "메일 미발송" : "메일 발송 실패"}</p>
                {controls(r)}
              </li>;
            })}
          </ul>
        </section>
      ))}
    </section>
  );
}

const mailLabels = { sent: "메일 발송 완료", pending: "메일 발송 확인 중", failed: "메일 발송 실패", skip: "메일 미발송" };
const labels = { hold: "멘토 변경 요청", move: "멘토 변경 완료", release: "신청 취소", promote: "대기자 티켓 배정", resend: "안내 메일 발송 요청", match: "멘토 매칭" };
function seatLabel(row: EventRequestRow) {
  if (row.released) return row.released.waitlist ? "대기 신청 취소" : "티켓 반환 완료";
  return row.position ? "티켓 대기 " + row.position + "번" : row.cancelled ? "티켓 유지" : "티켓 배정";
}

function TicketControls({ row, first, crew, pending, run }: {
  row: EventRequestRow; first?: EventRequestRow; crew: { slug: string; name: string; count: number }[]; pending: boolean; run: (action: TicketAction) => void;
}) {
  const [kind, setKind] = useState<TicketAction["kind"] | null>(null);
  const [notify, setNotify] = useState(false);
  const [reason, setReason] = useState("");
  const [mentor, setMentor] = useState("");
  const cancelLabel = row.waitlist ? "대기 신청 취소" : "신청 취소 및 티켓 반환";
  const btn = "min-h-10 rounded-xl border bg-white px-3 text-sm font-bold disabled:opacity-50 ";
  const release = kind === "release";
  const resend = kind === "resend";
  const match = kind === "match";
  const others = crew.filter(m => m.slug !== row.mentor);
  const picked = others.find(m => m.slug === mentor);
  const matchedMail = resend && !row.cancelled && !row.released;
  const effects = row.waitlist ? "대기 명단에서 제외됩니다. 반환할 티켓은 없습니다."
    : first ? "티켓 1장을 반환하면 대기 1번(신청 #" + first.ticket + ")에게 자동 배정됩니다." : "티켓 1장을 반환해 남은 티켓이 한 장 늘어납니다.";
  return <fieldset disabled={pending} className="mt-2 min-w-0">
    {!!row.history.length && <details className="mb-2 text-xs leading-6 text-mute">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 font-bold [&::-webkit-details-marker]:hidden">처리 이력 {row.history.length}건<Saturn size={18} /></summary>
      {row.history.map((h, i) => <p key={i} className="wrap-anywhere">
        {when(h.at)} · {h.kind === "move" && h.by !== "applicant" ? "관리자 멘토 매칭" : labels[h.kind]} · {h.mentor} 멘토 · {h.by === "admin" ? "사이트 관리자" : h.by === "applicant" ? "신청자" : h.by === "system" ? "자동 배정" : h.by}
        {h.reason && " · " + h.reason}{h.mail && " · " + mailLabels[h.mail]}
      </p>)}
    </details>}
    {!kind ? <div className="flex flex-wrap gap-2">
      {!row.released && <button type="button" className={btn + "border-planet-ink bg-sky-1 text-planet-ink"} onClick={() => { setKind("match"); setNotify(true); }}>다른 멘토 매칭</button>}
      {row.matched && !row.cancelled && !row.released && <button type="button" className={btn + "border-ink/15 text-planet-ink"} onClick={() => setKind("resend")}>매칭 안내 메일 다시 보내기</button>}
      {row.cancelled || row.released
        ? <button type="button" className={btn + "border-ink/15 text-planet-ink"} onClick={() => setKind("resend")}>{row.released ? "취소 안내 메일 보내기" : "멘토 변경 링크 보내기"}</button>
        : <button type="button" className={btn + "border-ink/15 text-planet-ink"} onClick={() => setKind("hold")}>멘토 변경 요청</button>}
      {!row.released && <button type="button" className={btn + "border-red-200 text-red-800"} onClick={() => setKind("release")}>{cancelLabel}</button>}
    </div> : <div className="grid gap-3 rounded-xl border border-ink/15 bg-white p-4 text-sm">
      <strong>#{row.ticket} {row.name} · {match ? "다른 멘토 매칭" : resend ? "안내 메일 보내기" : release ? cancelLabel : "멘토 변경 요청"}</strong>
      <p className={release ? "text-red-800" : "text-planet-ink"}>{resend ? row.email + " 주소로 " + (row.released ? "신청 취소 안내를" : matchedMail ? row.mentorName + " 멘토와 매칭되었다는 안내를" : "멘토 변경 링크를") + " 보냅니다. 신청 상태는 유지됩니다."
        : match ? "신청자가 다시 고르지 않아도 바로 새 멘토에게 연결됩니다. " + (row.waitlist ? "대기 순번" : "신청번호와 티켓") + "은 그대로이고, " + row.mentorName + " 멘토의 문의함에서는 빠집니다."
        : release ? effects + " 신청번호와 기록은 남습니다. 취소 후에는 멘토를 변경할 수 없습니다. 별도로 확정된 상담 예약은 유지됩니다."
        : (row.waitlist ? "대기 순번" : "기존 티켓") + "을 유지합니다. 신청자가 다른 멘토를 선택할 때까지 기존 멘토의 문의함에서 제외됩니다."}</p>
      {match && (others.length ? <label className="grid gap-1 font-bold">새 멘토
          <select className="min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 font-normal sm:max-w-sm" value={mentor} onChange={e => setMentor(e.target.value)}>
            <option value="">멘토를 골라 주세요</option>
            {others.map(m => <option key={m.slug} value={m.slug}>{m.name} 멘토 · 현재 {m.count}명</option>)}
          </select>
          <span className="text-xs font-normal text-mute">신청자의 이름 · 연락처 · 요청 내용이 새 멘토에게 전달됩니다. 신청자에게 먼저 물어본 뒤 매칭해 주세요.</span>
        </label> : <p className="text-[#865510]">매칭할 수 있는 다른 멘토가 없습니다. 멘토단에 멘토를 넣거나 숨긴 멘토를 다시 켜 주세요.</p>)}
      {!resend && <>
        <div className="flex flex-wrap gap-2">{(match ? MATCH_REASONS : CANCEL_REASONS.filter((_, i) => release ? i !== 0 : i === 0 || i === 2)).map(text => <button key={text} type="button" className="rounded-lg bg-sky-0 px-2 py-1.5 text-left text-xs text-planet-ink" onClick={() => setReason(text)}>{text}</button>)}</div>
        <label className="grid gap-1 font-bold">처리 사유
          <textarea rows={2} maxLength={CANCEL_REASON_LIMIT} className="w-full rounded-xl border border-ink/20 p-3 font-normal" placeholder={match ? "신청자와 새 멘토가 받는 메일에 같은 내용이 표시됩니다." : "안내 메일에도 같은 내용이 표시됩니다."} value={reason} onChange={e => setReason(e.target.value)} />
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} />{match ? "신청자와 새 멘토에게 매칭 안내를" : release ? "신청 취소 안내를" : "멘토 변경 링크를"} 이메일로 보내기</label>
      </>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending || (!resend && reason.trim().length < 2) || (match && !picked)} className={"min-h-11 rounded-xl px-4 font-bold text-white disabled:opacity-50 " + (release ? "bg-red-800" : "bg-planet-ink")}
          onClick={() => run({ kind, mentor: match ? mentor : undefined, version: row.version, position: row.position, firstWaiting: first?.ticket ?? null, reason, notify })}>{pending ? "처리 중…" : match ? (picked ? picked.name + " 멘토와 매칭하기" : "매칭하기") : resend ? "메일 보내기" : release ? cancelLabel : "멘토 변경 대기로 이동"}</button>
        <button type="button" className={btn + "border-ink/15"} onClick={() => { setKind(null); setReason(""); setNotify(false); setMentor(""); }}>돌아가기</button>
      </div>
    </div>}
  </fieldset>;
}
