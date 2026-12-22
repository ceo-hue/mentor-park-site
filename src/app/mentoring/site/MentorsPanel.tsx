"use client";

import Link from "next/link";
import { useId, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { Pill, SectionLabel, T } from "@/app/mentoring/ui";
import { setMentorBlacklist, setMentorHidden } from "./actions";
import { FoldOrb } from "@/components/ui/PhoneMenu";
import { MentorPassword } from "./MentorPassword";
import { ago, num, shortTime } from "./format";
import type { MentorRow, MentorsData } from "./types";

/**
 * 사이트 관리 → 멘토 탭.
 * 멘토마다 카드 하나. 처음에는 접혀 있어 사진·이름·상태·연락처만 보이고, 펼치면 활동 숫자, 공개 스위치, 비밀번호, 바로 가기가 나온다.
 * 스위치는 누르는 즉시 바뀌어 보이고(저장은 뒤에서), 저장하지 못하면 원래대로 돌아간다.
 */

type Change = { slug: string; hidden: boolean };

export function MentorsPanel({ data }: { data: MentorsData }) {
  const { rows, settingsReady, trafficReady } = data;
  // 서버 값 위에 '지금 저장 중인 값'을 얹어 보인다. 저장이 끝나면 서버가 새로 보낸 값으로 돌아온다
  const [hiddenNow, addChange] = useOptimistic<Record<string, boolean>, Change>(
    Object.fromEntries(rows.map((r) => [r.slug, r.hidden])),
    (state, change) => ({ ...state, [change.slug]: change.hidden }),
  );
  const hiddenCount = rows.filter((r) => hiddenNow[r.slug] ?? r.hidden).length;
  const shownCount = rows.length - hiddenCount;

  return (
    <section aria-labelledby="site-mentors-heading">
      <SectionLabel
        en="MENTORS"
        ko="멘토 공개 설정과 활동"
        id="site-mentors-heading"
        aside={
          <p className={`${T.small} text-mute`}>
            멘토 {num(rows.length)}명 · 목록에 보임 {num(shownCount)} · 숨김 {num(hiddenCount)}
          </p>
        }
      />

      {(!settingsReady || !trafficReady) && (
        <div className="mt-4 grid gap-2">
          {!settingsReady && (
            <p className={`${T.small} rounded-2xl border border-[#f1d9a8] bg-[#fff4e0] px-4 py-3 text-[#865510]`}>
              공개 설정 저장은 준비가 끝나면 쓸 수 있습니다. 그때까지는 모든 멘토가 멘토 목록에 보이고, 아래 스위치는 잠겨 있습니다.
            </p>
          )}
          {!trafficReady && (
            <p className={`${T.small} rounded-2xl border border-ink/10 bg-sky-0 px-4 py-3 text-mute`}>
              방문 기록은 준비가 끝나면 그때부터 쌓입니다. 그전까지 프로필 방문과 마지막 접속은 비어 있습니다.
            </p>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="motion-surface mt-4 p-8 text-center">
          <p className={T.heading}>등록된 멘토가 없습니다</p>
          <p className={`${T.small} mt-1 text-mute`}>멘토가 등록되면 이곳에 카드로 보입니다.</p>
        </div>
      ) : (
        <ul className="mt-4 grid items-start gap-2.5 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
          {rows.map((row) => (
            <li key={row.slug} className="min-w-0">
              <MentorAdminCard row={row} hidden={hiddenNow[row.slug] ?? row.hidden} locked={!settingsReady} trafficReady={trafficReady} onChange={addChange} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const FAILED = "저장하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.";

function MentorAdminCard({ row, hidden, locked, trafficReady, onChange }: { row: MentorRow; hidden: boolean; locked: boolean; trafficReady: boolean; onChange: (c: Change) => void }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [open, setOpen] = useState(false);
  const headingId = useId();
  const bodyId = useId();
  const noteId = useId();
  const shown = !hidden;

  const [black, setBlack] = useState(row.blacklist);
  const toggleBlack = () => {
    if (locked || pending) return;
    const next = !black;
    if (next && !window.confirm(`${row.name} 멘토에 블랙리스트 딱지를 붙일까요?\n바로 숨겨지고, 딱지를 풀기 전에는 공개할 수 없어요. 딱지는 관리자에게만 보여요.`)) return;
    setMsg({});
    start(async () => {
      try {
        const r = await setMentorBlacklist(row.slug, next);
        if (r.error) setMsg({ error: r.error });
        else {
          setBlack(next);
          if (next) onChange({ slug: row.slug, hidden: true });
          setMsg({ ok: r.message });
        }
      } catch {
        setMsg({ error: FAILED });
      }
    });
  };

  const toggle = () => {
    if (locked || pending || black) return;
    const next = !hidden;
    setMsg({});
    start(async () => {
      onChange({ slug: row.slug, hidden: next });
      try {
        const r = await setMentorHidden(row.slug, next);
        if (r.error) setMsg({ error: r.error });
        else setMsg({ ok: r.message ?? (next ? "숨겼습니다. 새 신청을 받지 않습니다." : "다시 공개했습니다. 신청을 받습니다.") });
      } catch {
        setMsg({ error: FAILED });
      }
    });
  };

  const slug = encodeURIComponent(row.slug);
  const who = <span className="sr-only">{row.name} 멘토 </span>;
  const link = `inline-flex min-h-10 grow items-center justify-center gap-1 whitespace-nowrap rounded-full px-3 ${T.strong}`;
  const status = pending ? "저장 중…" : (msg.ok ?? "");

  return (
    <article aria-labelledby={headingId} className="motion-surface min-w-0 overflow-hidden">
      {/* 접혀 있어도 보이는 줄: 사진 · 이름 · 상태. 누르면 펼치고 접는다 */}
      <button type="button" onClick={() => setOpen((x) => !x)} aria-expanded={open} aria-controls={bodyId} className="flex w-full min-w-0 items-center gap-3 px-4 pt-3.5 text-left hover:bg-sky-0/60 sm:px-5">
        {row.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.photo} alt="" width={600} height={800} loading="lazy" className={`h-16 w-12 shrink-0 rounded-lg object-cover transition ${hidden ? "opacity-60 grayscale" : ""}`} />
        ) : (
          <span aria-hidden="true" className={`flex h-16 w-12 shrink-0 items-center justify-center rounded-lg bg-sky-1 text-planet-ink ${T.heading}`}>
            {row.name.slice(0, 1)}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span id={headingId} className={`block break-all ${T.heading}`}>{row.name}</span>
          {row.title && <span className={`block ${T.caption} text-planet-ink ${open ? "break-words" : "truncate"}`}>{row.title}</span>}
          <span className="mt-1.5 flex flex-wrap gap-1">
            {row.blacklist && <span className="inline-block whitespace-nowrap rounded-full bg-[#2b1216] px-2.5 py-0.5 text-xs font-black leading-5 text-[#ffb3be]">블랙리스트</span>}
            {hidden ? <Pill tone="ink">숨김</Pill> : <Pill>공개</Pill>}
            {row.siteAdmin && <Pill tone="violet">사이트 관리자</Pill>}
            {row.bookings.pending > 0 && <Pill tone="blue">예약 확인 {num(row.bookings.pending)}건</Pill>}
            {(open || !row.loginReady) && <Pill>{row.loginReady ? "로그인 준비됨" : "비밀번호 없음"}</Pill>}
            {open && row.profileEdited && <Pill>프로필 수정함</Pill>}
          </span>
        </span>
        <FoldOrb open={open} />
      </button>

      {/* 연락처 (관리자만 본다): 접혀 있어도 바로 전화하고 메일을 쓸 수 있게 */}
      <p className={`flex flex-wrap gap-x-4 px-4 pb-2 pt-1.5 sm:px-5 ${T.small}`}>
        {row.contact.phone && (
          <a href={`tel:${row.contact.phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-8 items-center whitespace-nowrap font-bold text-planet-ink underline-offset-2 hover:underline">
            <span className="sr-only">{row.name} 휴대폰 </span>{row.contact.phone}
          </a>
        )}
        {row.contact.email && (
          <a href={`mailto:${row.contact.email}`} className="inline-flex min-h-8 min-w-0 items-center break-all font-bold text-planet-ink underline-offset-2 hover:underline">
            <span className="sr-only">{row.name} 이메일 </span>{row.contact.email}
          </a>
        )}
        {!row.contact.phone && !row.contact.email && <span className="inline-flex min-h-8 items-center text-mute">연락처 없음</span>}
      </p>

      <div id={bodyId}>
      {open && (
      <div className="border-t border-ink/10 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
      {(!row.contact.email || !row.contact.phone) && (
        <p className={`${T.caption} text-mute`}>
          <Link href={`/mentoring/admin?mentor=${slug}&tab=settings&sub=channel`} className="font-bold text-planet-ink underline-offset-2 hover:underline">
            내 채널 → 내 연락처
          </Link>
          에 적으면 여기에 보여요 (비공개로 두어도 돼요)
        </p>
      )}

      {/* 활동 숫자 */}
      <dl className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="진행 중 멘토링">
          <span className={T.strong}>{num(row.projects.active)}</span>
          <span className={`${T.caption} text-mute`}> / 전체 {num(row.projects.total)}</span>
        </Stat>
        <Stat label="확인 대기 예약">{row.bookings.pending > 0 ? <Pill tone="blue">{num(row.bookings.pending)}건</Pill> : <span className={`${T.strong} text-mute`}>0건</span>}</Stat>
        <Stat label="다가오는 예약">
          <span className={T.strong}>{num(row.bookings.upcoming)}건</span>
        </Stat>
        <Stat label="완료한 회차">
          <span className={T.strong}>{num(row.bookings.done)}회</span>
        </Stat>
        <Stat label="함께하는 행사">
          <span className={T.strong}>{num(row.events)}개</span>
        </Stat>
        <Stat label="최근 30일 프로필 방문">
          {!trafficReady ? (
            <span className={`${T.small} text-mute`}>준비 전</span>
          ) : row.profileViews.views === 0 ? (
            <span className={`${T.small} text-mute`}>아직 없음</span>
          ) : (
            <span className={T.strong}>
              {num(row.profileViews.visitors)}명 · {num(row.profileViews.views)}회
            </span>
          )}
        </Stat>
        <Stat label="마지막 접속" wide>
          {row.lastSeen ? (
            <time dateTime={row.lastSeen} title={shortTime(row.lastSeen)} className={T.strong} suppressHydrationWarning>
              {ago(row.lastSeen)}
            </time>
          ) : (
            <span className={`${T.small} text-mute`}>기록 없음</span>
          )}
        </Stat>
      </dl>

      {/* 멘토 목록 공개 스위치 */}
      <div className="mt-4 rounded-2xl border border-ink/10 bg-sky-0 p-3">
        <button
          type="button"
          role="switch"
          aria-checked={shown}
          aria-describedby={noteId}
          disabled={locked || pending || black}
          onClick={toggle}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-1 text-left disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span className={T.strong}>공개하고 신청 받기</span>
          <span aria-hidden="true" className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors ${shown ? "bg-planet-ink" : "bg-ink/25"}`}>
            <span className={`absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform ${shown ? "translate-x-5" : "translate-x-0"}`} />
          </span>
        </button>
        <p id={noteId} className={`${T.caption} mt-1 px-1 text-mute`}>
          끄면 광장 · 행사 · 멘토 목록에서 빠지고, 멘토 페이지는 그 멘토와 관리자만 볼 수 있어요. 새 멘토링 신청 · 일정 예약 · 행사 요청도 받지 않아요. 이미 들어온 신청과 잡힌 일정은 그대로예요. 숨긴 멘토는 멘토 목록 맨 아래 &lsquo;멘토 로그인&rsquo;으로 들어옵니다.
        </p>
        <button
          type="button"
          onClick={toggleBlack}
          disabled={locked || pending}
          aria-pressed={black}
          className={`mt-2 min-h-9 rounded-full border px-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-60 ${black ? "border-[#2b1216] bg-[#2b1216] text-[#ffb3be]" : "border-ink/15 bg-white text-mute hover:border-[#c8243f] hover:text-[#c8243f]"}`}
        >
          {black ? "블랙리스트 풀기" : "블랙리스트로 표시"}
        </button>
        <p role="status" className={status ? `${T.small} mt-2 px-1 text-planet-ink` : ""}>
          {status}
        </p>
        {msg.error && (
          <p role="alert" className={`${T.small} mt-2 px-1 text-[#b33d3d]`}>
            {msg.error}
          </p>
        )}
      </div>

      <MentorPassword row={row} />

      {/* 바로 가기 */}
      <div className="flex flex-wrap gap-2 pt-4">
        <Link href={`/mentoring/admin?mentor=${slug}`} className={`${link} bg-planet-ink text-white hover:brightness-110`}>
          {who}관리페이지
        </Link>
        <Link href={`/mentoring/mentors/${slug}`} target="_blank" rel="noopener" className={`${link} border border-planet-ink/25 bg-sky-1 text-planet-ink hover:border-planet-ink`}>
          {who}공개 페이지 <span aria-hidden="true">↗</span>
          <span className="sr-only">(새 창)</span>
        </Link>
        <Link
          href={`/mentoring/site?tab=traffic&period=30&user=${encodeURIComponent(`mentor:${row.slug}`)}`}
          className={`${link} border border-ink/15 bg-white text-ink hover:border-planet-ink hover:text-planet-ink`}
        >
          {who}방문 기록
        </Link>
      </div>
      </div>
      )}
      </div>
    </article>
  );
}

function Stat({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 rounded-xl bg-sky-0 px-3 py-2.5 ${wide ? "col-span-2" : ""}`}>
      <dt className={`${T.caption} text-mute`}>{label}</dt>
      <dd className="mt-1 flex flex-wrap items-baseline gap-x-0.5">{children}</dd>
    </div>
  );
}
