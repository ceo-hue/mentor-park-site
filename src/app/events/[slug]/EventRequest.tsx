"use client";

import Link from "next/link";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { INQUIRY_FIELDS, INQUIRY_MESSAGE_LIMIT } from "@/lib/mentoring/inquiries";
import { GoldenTicket, TicketRow } from "./GoldenTicket";
import { requestEventMentoring, type EventRequestState } from "./request-actions";

/** 행사 화면에 보이는 멘토 정보 (프로필 페이지에 공개된 것만. 연락처는 넣지 않는다) */
export type RequestMentor = {
  slug: string;
  name: string;
  title: string;
  photo: string;
  summary: string;
  tags: string[];
  career: { org: string; pos: string; period: string }[];
  education: { name: string; note: string }[];
};

const CYAN = "text-[#3fc8f4]";
const fieldClass = "mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-[15px] font-normal text-white placeholder:text-white/35 focus:border-[#3fc8f4] focus:outline-2 focus:outline-[#3fc8f4]/30";

/** 신청자 정보 칸: 소속은 예비창업자면 '예비창업자', 창업했다면 기업명 */
const FIELDS = INQUIRY_FIELDS.map((f) =>
  f.name === "organization"
    ? { ...f, label: "소속", required: true, placeholder: "예: 예비창업자 또는 ○○주식회사", hint: "예비창업자는 ‘예비창업자’, 이미 창업했다면 기업명을 적어 주세요." }
    : { ...f, placeholder: f.name === "phone" ? "010-0000-0000" : "",
        hint: f.name === "email" ? "로그인할 때 쓰는 이메일을 입력하면 ‘내 일정’에 신청 내역이 표시됩니다." : "" },
);

/** 취소 메일의 '다른 멘토 고르기'로 들어온 분 (잡아 둔 티켓 · 처음 고른 멘토 · 적어 둔 정보) */
export type RedoRequest = { id: string; ticket: number; position: number; from: string; name: string; organization: string; email: string; phone: string; message: string };

/**
 * 행사 페이지의 멘토 고르기 · 요청.
 * 1) 멘토단 카드에서 이력을 보고 '이 멘토 선택' → 2) 아래에 신청자 정보 → 요청하기.
 * 이력은 창으로 열어 다른 카드 자리가 움직이지 않는다. 남은 티켓은 30초마다 새로 읽는다 (요청하는 순간 서버에서 센다).
 */
export function EventRequest({ slug, title, subtitle, total, used, until, untilLabel, closed, mentors, submissionId, redo = null, invalidRedo = false }: { invalidRedo?: boolean; slug: string; /** 티켓에 새길 행사 이름 · 부제 */ title: string; subtitle: string; total: number; used: number | null; until: string; untilLabel: string; closed: boolean; mentors: RequestMentor[]; submissionId: string; redo?: RedoRequest | null }) {
  const router = useRouter();
  const [state, submit, pending] = useActionState<EventRequestState, FormData>(requestEventMentoring.bind(null, slug), {});
  const [picked, setPicked] = useState("");
  const [viewing, setViewing] = useState<RequestMentor | null>(null);
  const [needPick, setNeedPick] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const crewRef = useRef<HTMLFieldSetElement>(null);
  const infoRef = useRef<HTMLFieldSetElement>(null);

  // 다른 신청자의 티켓도 보이도록 30초마다 새로 (화면이 보일 때만, 이력 창을 보는 동안은 쉬었다가)
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible" && !dialog.current?.open) router.refresh();
    }, 30_000);
    return () => clearInterval(id);
  }, [router]);

  useEffect(() => {
    if (viewing && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [viewing]);

  const left = Math.max(0, Math.min(used === null ? 0 : total - used, total));
  const soldOut = left <= 0;
  const meta = [subtitle, `마감 ${Number(until.slice(5, 7))}.${until.slice(8, 10)}`].filter(Boolean).join(" · ");
  // 취소된 요청은 티켓을 잡아 두었으니 티켓이 다 나갔어도 다시 고를 수 있다
  const selling = !invalidRedo && !closed && !soldOut && !redo;
  const open = selling || (!closed && !!redo && mentors.length > 0);
  const done = state.ok;
  const doneMentor = done ? mentors.find((m) => m.slug === done.mentor) : undefined;
  const pickedMentor = mentors.find((m) => m.slug === picked);

  function choose(m: RequestMentor, fromDialog = false) {
    setPicked(m.slug);
    setNeedPick(false);
    if (fromDialog) {
      dialog.current?.close();
      // 창에서 고르면 바로 신청자 정보로
      requestAnimationFrame(() => infoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  return (
    <div className="overflow-hidden rounded-3xl bg-white/[0.05] ring-1 ring-white/10">
      {/* 남은 티켓 */}
      <div className="border-b border-white/10 bg-[radial-gradient(120%_90%_at_20%_0%,rgba(255,215,122,0.10),transparent_60%)] p-5 sm:p-6" aria-live="polite">
        {/* 작은 티켓 + 오른쪽에 남은 장수 · 상태 · 마감을 한 묶음으로, 티켓 가운데 높이에 맞춘다 */}
        <div className="flex items-center gap-x-4 sm:gap-x-6">
          <div className="w-[136px] shrink-0 sm:w-[220px]">
            <GoldenTicket
              kind={selling ? "left" : "soldout"}
              number={used === null ? null : left}
              total={total}
              title={title}
              meta={meta}
              stack={selling ? left - 1 : 0}
              width={220}
              label={used === null ? `티켓 ${total}장` : `남은 티켓 ${left}장 / ${total}장${selling ? "" : closed ? ", 요청 기간 끝" : ", 티켓 마감"}`}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="whitespace-nowrap text-sm font-black text-[#ffd77a]">남은 티켓</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="font-display text-4xl leading-none tracking-tight text-[#ffe9a8] sm:text-5xl">{used === null ? "–" : left}</span>
                <span className="text-base font-black text-white/60">/ {total}장</span>
              </p>
              <span className={`inline-flex min-h-8 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-black sm:min-h-9 sm:px-4 sm:text-sm ${open ? "bg-[linear-gradient(125deg,#c8961e,#f7da7a_45%,#fff1b8_60%,#d9ac3a)] text-[#3a2706]" : "bg-white/10 text-white/70"}`}>
                {selling ? "지금 요청 가능" : used === null ? "조회 불가" : invalidRedo && !done ? "변경 불가" : done ? "처리 완료" : redo ? "신청 #" + redo.ticket + " · 멘토 변경" : closed ? "요청 기간 끝" : "티켓 마감"}
              </span>
            </div>
            <p className="mt-2 text-[13px] font-semibold text-white/60">
              <span className="whitespace-nowrap">요청 마감</span> <span className="whitespace-nowrap">{untilLabel}</span>
            </p>
          </div>
        </div>
        <div className="mt-4">
          <TicketRow left={left} total={total} />
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-white/60">{used === null ? "신청 현황을 불러오지 못했습니다. 새로고침해 주세요." : invalidRedo && !state.ok ? "이미 처리되었거나 기한이 지난 멘토 변경 링크입니다." : redo ? "기존 신청번호와 배정 상태는 유지됩니다." : "멘토링을 요청하면 티켓 한 장이 배정됩니다. 이메일 주소당 한 번만 신청할 수 있습니다."}</p>
      </div>

      {done ? (
        <div role="status" className="grid items-center gap-6 p-5 sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)] sm:p-8">
          <GoldenTicket
            kind={done.waitlist ? "waitlist" : "issued"}
            number={done.waitlist ? done.position : done.ticket}
            total={total}
            title={title}
            meta={meta}
            issue={!done.again}
            width={320}
            label={"신청 #" + done.ticket + (done.waitlist ? " · 대기 " + done.position + "번" : " · 티켓 배정")}
            />
          <div>
          <p className={`text-sm font-black ${done.waitlist ? "text-[#c9d1dc]" : "text-[#ffd77a]"}`}>{done.moved ? "멘토를 다시 골랐습니다" : done.waitlist ? "대기 접수" : done.again ? "이미 요청하셨습니다" : "요청 완료"}</p>
          <p className="mt-2 text-2xl font-black leading-snug sm:text-3xl">
            신청 #{done.ticket} · {done.waitlist ? "대기 " + done.position + "번" : "티켓 배정"}
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-white/75">
            {doneMentor ? `${doneMentor.name} 멘토` : "고른 멘토"}가 요청을 확인한 뒤, 남겨 주신 연락처로 비대면 멘토링 일정을 안내드립니다.
            {done.waitlist && " 자리가 생기면 먼저 연락드립니다."}
          </p>
          <Link className="mt-4 inline-flex rounded-full bg-white px-4 py-2 text-sm font-bold text-[#16134d]" href="/onair?tab=calendar">내 일정 보기 →</Link>
          <p className="mt-2 text-xs text-white/75">신청한 이메일로 로그인하면 요청 내역을 볼 수 있습니다.</p>
          </div>
        </div>
      ) : (
        <form
          className="grid gap-8 p-5 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending || !open) return;
            if (!picked) {
              setNeedPick(true);
              crewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              return;
            }
            const form = new FormData(event.currentTarget);
            startTransition(() => submit(form));
          }}
        >
          <input type="hidden" name="submission_id" value={submissionId} />
          {redo && <input type="hidden" name="redo" value={redo.id} />}
          {redo && !closed && (
            <p className="rounded-2xl bg-[#ffd77a]/10 px-4 py-3 text-sm leading-relaxed text-[#ffe9a8] ring-1 ring-[#ffd77a]/35">
              <b>{redo.name} 님 · 신청 #{redo.ticket} · {redo.position ? "대기 " + redo.position + "번" : "티켓 유지"}</b><br />
              {mentors.length ? "기존 신청 정보로 다른 멘토를 선택해 주세요." : "현재 변경할 수 있는 멘토가 없습니다. 운영자에게 문의해 주세요."}
            </p>
          )}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
            <label>웹사이트<input name="website" tabIndex={-1} autoComplete="off" /></label>
          </div>

          {/* 1. 멘토단에서 고르기: 이력 보기는 창으로 (카드 자리가 움직이지 않는다) */}
          <fieldset ref={crewRef} disabled={!open || pending} className="scroll-mt-24">
            <legend className="text-base font-black">
              <span className={CYAN}>1.</span> 멘토에게 멘토링 요청하기 <span className="text-[13px] font-semibold text-white/55">이력을 보고 멘토링 받고 싶은 멘토 한 분을 선택해 주세요</span>
            </legend>
            {needPick && <p role="alert" className="mt-2 text-sm font-bold text-[#ff9b9b]">먼저 요청할 멘토를 골라 주세요.</p>}
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {mentors.map((m) => {
                const on = picked === m.slug;
                return (
                  <article key={m.slug} className={`flex flex-col rounded-2xl p-4 transition-colors sm:p-5 ${on ? "bg-[#3fc8f4]/[0.13] ring-2 ring-[#3fc8f4]" : "bg-[#1f1c63]/80 ring-1 ring-white/10"}`}>
                    <div className="flex items-center gap-3.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={m.photo} alt={`${m.name} 사진`} width={600} height={800} className="h-20 w-[3.75rem] shrink-0 rounded-xl object-cover object-top ring-1 ring-white/15" />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-xl font-black tracking-tight">
                          {m.name}
                          {on && <span className={`text-sm ${CYAN}`}>✓ 선택됨</span>}
                        </p>
                        <p className={`mt-0.5 line-clamp-2 text-[13px] font-bold leading-snug ${CYAN}`}>{m.title}</p>
                      </div>
                    </div>
                    <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-white/75">{m.summary}</p>
                    <ul className="mt-3 flex flex-wrap gap-1.5">
                      {m.tags.slice(0, 3).map((t) => (
                        <li key={t} className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-xs font-bold text-white/85 ring-1 ring-white/10">{t}</li>
                      ))}
                    </ul>
                    <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                      <button type="button" onClick={() => setViewing(m)} aria-haspopup="dialog" className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl text-sm font-bold ring-1 ring-white/20 hover:bg-white/10">
                        이력 보기
                      </button>
                      <label className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-xl text-sm font-black has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#3fc8f4] ${on ? "bg-[#3fc8f4] text-[#16134d]" : "bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/15"}`}>
                        <input type="radio" name="mentor" value={m.slug} checked={on} onChange={() => choose(m)} className="sr-only" />
                        {on ? "✓ 선택됨" : "이 멘토 선택"}
                      </label>
                    </div>
                  </article>
                );
              })}
            </div>
          </fieldset>

          {/* 2. 신청자 정보 */}
          <fieldset ref={infoRef} disabled={!open || pending} className="grid scroll-mt-24 gap-4">
            <legend className="text-base font-black">
              <span className={CYAN}>2.</span> 신청자 정보
            </legend>
            <p className={`mt-2 rounded-xl px-3.5 py-2.5 text-sm font-bold ring-1 ${pickedMentor ? "bg-[#3fc8f4]/10 ring-[#3fc8f4]/40" : "bg-white/[0.04] text-white/60 ring-white/10"}`}>
              {pickedMentor ? <>요청할 멘토: <span className={CYAN}>{pickedMentor.name}</span> · {pickedMentor.title}</> : "위 멘토단에서 요청할 멘토를 먼저 골라 주세요."}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map(({ name, label, type, autoComplete, maxLength, required, placeholder, hint }) => (
                <label key={name} className="text-sm font-bold">
                  {label} {!required && <span className="font-normal text-white/50">(선택)</span>}
                  <input className={fieldClass} name={name} type={type} autoComplete={autoComplete} maxLength={maxLength} required={required} placeholder={placeholder} readOnly={!!redo} defaultValue={redo?.[name] ?? ""} />
                  {hint && <span className="mt-1 block text-xs font-semibold leading-snug text-white/55">{hint}</span>}
                </label>
              ))}
            </div>
            <label className="text-sm font-bold">
              멘토링 받고 싶은 내용
              <textarea name="message" required maxLength={INQUIRY_MESSAGE_LIMIT} rows={4} readOnly={!!redo} defaultValue={redo?.message ?? ""} placeholder="현재 상황과 이번 멘토링에서 함께 보고 싶은 것(사업계획서 보완, 재창업 준비 등)을 적어 주세요." className={`${fieldClass} min-h-28 resize-y`} />
            </label>
            <label className="flex items-start gap-2.5 text-[13px] leading-relaxed text-white/70">
              <input name="consent" type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-[#3fc8f4]" />
              입력한 정보를 멘토링 요청 확인과 일정 안내 연락에 사용하는 데 동의합니다.
            </label>
          </fieldset>

          {state.error && <p role="alert" className="text-sm font-bold text-[#ff9b9b]">{state.error}</p>}
          <button
            type="submit"
            disabled={!open || pending}
            className="inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-[#3fc8f4] px-6 text-base font-black text-[#16134d] shadow-[0_10px_30px_-10px_rgba(63,200,244,0.8)] hover:brightness-110 disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/50 disabled:shadow-none sm:justify-self-end"
          >
            {pending ? "요청하는 중…" : invalidRedo || used === null ? "신청 불가" : redo ? "멘토 변경하기" : open ? <>요청하기 <span className="text-sm font-bold opacity-75">(티켓 1장)</span></> : closed ? "요청 기간이 끝났습니다" : "티켓이 모두 나갔습니다"}
          </button>
          <p className="sr-only">요청 마감일 {until}</p>
        </form>
      )}

      {/* 이력 창: 카드를 펼치지 않고 창으로 열어 다른 멘토 카드가 움직이지 않는다 */}
      <dialog
        ref={dialog}
        aria-labelledby="career-title"
        onClose={() => setViewing(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        className="m-auto w-[min(36rem,calc(100vw-1.5rem))] max-h-[min(42rem,calc(100svh-2rem))] overflow-hidden rounded-3xl bg-[#1b1863] p-0 text-white shadow-2xl ring-1 ring-white/15 backdrop:bg-[#0b0a2a]/75 backdrop:backdrop-blur-sm"
      >
        {viewing && (
          <div className="flex max-h-[min(42rem,calc(100svh-2rem))] flex-col">
            <div className="flex items-center gap-4 border-b border-white/10 p-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={viewing.photo} alt="" width={600} height={800} className="h-20 w-[3.75rem] shrink-0 rounded-xl object-cover object-top ring-1 ring-white/15" />
              <div className="min-w-0 flex-1">
                <h3 id="career-title" className="text-2xl font-black tracking-tight">{viewing.name}</h3>
                <p className={`mt-0.5 text-sm font-bold leading-snug ${CYAN}`}>{viewing.title}</p>
              </div>
              <button type="button" onClick={() => dialog.current?.close()} aria-label="이력 창 닫기" className="grid h-10 w-10 shrink-0 place-items-center self-start rounded-full text-xl text-white/70 hover:bg-white/10 hover:text-white">
                ×
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
              <p className="text-[15px] leading-relaxed text-white/80">{viewing.summary}</p>
              {viewing.tags.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {viewing.tags.map((t) => (
                    <li key={t} className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-xs font-bold text-white/85 ring-1 ring-white/10">{t}</li>
                  ))}
                </ul>
              )}
              {viewing.career.length > 0 && (
                <>
                  <p className={`mt-5 text-xs font-black tracking-[0.12em] ${CYAN}`}>CAREER · 경력</p>
                  <ul className="mt-2 space-y-2.5 text-sm leading-snug">
                    {viewing.career.map((c, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="mt-[0.45em] h-1 w-1 shrink-0 rounded-full bg-[#3fc8f4]" />
                        <span>
                          <b>{c.org}</b> <span className="text-white/70">{c.pos}</span>
                          {c.period && <span className="block text-xs text-white/45">{c.period}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {viewing.education.length > 0 && (
                <>
                  <p className={`mt-5 text-xs font-black tracking-[0.12em] ${CYAN}`}>EDUCATION · 학력</p>
                  <ul className="mt-2 space-y-2 text-sm leading-snug text-white/75">
                    {viewing.education.map((x, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="mt-[0.45em] h-1 w-1 shrink-0 rounded-full bg-white/40" />
                        <span>
                          {x.name} {x.note && <span className="text-white/50">· {x.note}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <a href={`/mentoring/mentors/${viewing.slug}`} target="_blank" rel="noopener" className={`mt-5 inline-flex min-h-10 items-center gap-1 text-sm font-bold ${CYAN} hover:underline`}>
                프로필 전체 보기 <span aria-hidden="true">↗</span>
              </a>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-white/10 p-4">
              <button type="button" onClick={() => dialog.current?.close()} className="inline-flex min-h-12 items-center justify-center rounded-xl text-sm font-bold ring-1 ring-white/20 hover:bg-white/10">
                닫기
              </button>
              <button
                type="button"
                disabled={!open || pending || Boolean(done)}
                onClick={() => choose(viewing, true)}
                className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#3fc8f4] text-sm font-black text-[#16134d] hover:brightness-110 disabled:bg-white/15 disabled:text-white/50"
              >
                {picked === viewing.slug ? "✓ 선택됨 · 정보 적기" : "이 멘토 선택"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
