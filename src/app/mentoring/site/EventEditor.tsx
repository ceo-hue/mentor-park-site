"use client";

import { Constellation } from "@/components/ui/toggles/Constellation";
import fx from "@/components/ui/toggles/toggles.module.css";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PosterTile } from "@/app/mentoring/events/PosterTile";
import { CenterDialog } from "@/app/mentoring/admin/CenterDialog";
import { EVENT_BACKDROPS } from "@/content/events";
import { EVENT_LIMITS, type EventDraft } from "@/lib/site/custom-events";
import { deleteCustomEvent, removeEventPoster, saveCustomEvent, uploadEventPoster, type SiteActionResult } from "./actions";

/**
 * 사이트 관리 → 행사: 새 행사 만들기 · 만든 행사 고치기 (가운데 창).
 * 저장하면 화면이 새 값으로 다시 그려진다. 새 행사는 '준비 중'(닫힘)으로 만들어진다.
 */
export type MentorOption = { slug: string; name: string };
/** 저장 · 포스터를 누가 하는지 (기본은 사이트 관리. 기관 워크스페이스는 기관 동작을 넘긴다) */
export type EditorApi = {
  save: (slug: string | null, draft: EventDraft) => Promise<SiteActionResult>;
  uploadPoster: (slug: string, form: FormData) => Promise<SiteActionResult & { poster?: string }>;
  removePoster: (slug: string) => Promise<SiteActionResult>;
};
const ADMIN_API: EditorApi = { save: saveCustomEvent, uploadPoster: uploadEventPoster, removePoster: removeEventPoster };

const field = "mt-1 min-h-10 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-planet-ink";
const label = "block text-xs font-bold text-ink/80";
const outline = "inline-flex min-h-10 items-center justify-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink disabled:opacity-50";
const primary = "inline-flex min-h-10 items-center justify-center rounded-xl bg-planet-ink px-5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60";
const box = "rounded-2xl border border-ink/10 bg-white p-4";

export function EventEditor({ initial, isNew, poster = "", mentors, requests = {}, onClose, onSaved, api = ADMIN_API, invites }: { initial: EventDraft; isNew: boolean; poster?: string; mentors: MentorOption[]; /** 멘토별 행사 요청 수 */ requests?: Record<string, number>; onClose: () => void; onSaved: (r: SiteActionResult) => void; api?: EditorApi; /** 기관 프로그램: 'speaker:<멘토>' · 'mentor:<멘토>'별 초대 상태 (있으면 고른 멘토는 초대가 된다) */ invites?: Record<string, string> }) {
  const org = Boolean(invites);
  const [d, setD] = useState<EventDraft>(initial);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const set = <K extends keyof EventDraft>(k: K, v: EventDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setVenue = (k: keyof EventDraft["venue"], v: string) => setD((x) => ({ ...x, venue: { ...x.venue, [k]: v } }));
  const togglePerson = (k: "speakers" | "mentors", slug: string) =>
    setD((x) => ({ ...x, [k]: x[k].includes(slug) ? x[k].filter((s) => s !== slug) : [...x[k], slug] }));

  function save() {
    setError("");
    start(async () => {
      try {
        const r = await api.save(isNew ? null : initial.slug, d);
        if (r.error) setError(r.error);
        else onSaved(r);
      } catch {
        setError("저장하지 못했습니다. 잠시 뒤 다시 해 주세요.");
      }
    });
  }

  return (
    <CenterDialog
      wide
      label={isNew ? (org ? "새 프로그램 만들기" : "새 행사 만들기") : `${initial.title} 고치기`}
      title={<><span aria-hidden="true">🎟️ </span>{isNew ? (org ? "새 프로그램 만들기" : "새 행사 만들기") : org ? "프로그램 내용 고치기" : "행사 내용 고치기"}</>}
      hint={org ? "저장 시 멘토에게 초대 발송" : isNew ? "비공개로 저장" : "저장 즉시 반영"}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {error && <p role="alert" className="mr-auto text-xs font-semibold text-[#9a3030]">{error}</p>}
          <button type="button" onClick={onClose} className={outline}>취소</button>
          <button type="button" onClick={save} disabled={pending} className={primary}>{pending ? "저장 중…" : isNew ? (org ? "프로그램 만들기" : "행사 만들기") : "저장"}</button>
        </div>
      }
    >
      <div className="grid gap-4">
        <Section title="기본 정보">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <label className={label}>앞말 <Opt />
              <input value={d.titleLead} onChange={(e) => set("titleLead", e.target.value)} maxLength={EVENT_LIMITS.titleLead} placeholder="예: 입주·졸업기업" className={field} />
            </label>
            <label className={label}>행사 이름 <Req />
              <input value={d.title} onChange={(e) => set("title", e.target.value)} maxLength={EVENT_LIMITS.title} placeholder="예: 재창업 성장 캠프" className={field} />
            </label>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className={label}>부제 <Opt />
              <input value={d.subtitle} onChange={(e) => set("subtitle", e.target.value)} maxLength={EVENT_LIMITS.subtitle} placeholder="예: IR · 투자 유치 실전" className={field} />
            </label>
            <label className={label}>주최 <span className="font-normal text-mute">(쉼표로 나눠 적기)</span>
              <input value={d.hosts.join(", ")} onChange={(e) => set("hosts", e.target.value.split(/[,，]/).map((s) => s.trimStart()))} placeholder="예: 온에어플래닛, 한성대학교" className={field} />
            </label>
          </div>
          <label className={`mt-3 ${label}`}>한 줄 소개 <Opt />
            <textarea value={d.tagline} onChange={(e) => set("tagline", e.target.value)} maxLength={EVENT_LIMITS.tagline} rows={2} placeholder="제목 아래 한 줄 소개" className={field} />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className={label}>날짜 (첫날) <Req /><input type="date" value={d.date} onChange={(e) => set("date", e.target.value)} className={field} /></label>
            <label className={label}>마지막 날 <span className="font-normal text-mute">(여러 날 행사만)</span><input type="date" value={d.until} min={d.date} onChange={(e) => set("until", e.target.value)} className={field} /></label>
          </div>
          {d.until && d.until > d.date ? (
            <p className="mt-2 text-xs text-mute">시간 표시 없음</p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className={label}>시작 <Req /><input type="time" value={d.start} onChange={(e) => set("start", e.target.value)} step={300} className={field} /></label>
              <label className={label}>끝 <Req /><input type="time" value={d.end} onChange={(e) => set("end", e.target.value)} step={300} className={field} /></label>
            </div>
          )}
          <label className="mt-3 flex min-h-10 items-center gap-2 text-sm font-bold">
            <input type="checkbox" checked={d.online} onChange={(e) => set("online", e.target.checked)} className="size-4 accent-planet-ink" />
            비대면 온라인 행사
          </label>
          <label className={`mt-3 ${label}`}>강조 안내 <Opt />
            <textarea value={d.highlight} onChange={(e) => set("highlight", e.target.value)} maxLength={EVENT_LIMITS.highlight} rows={2} placeholder="예: 2027년 재창업을 돕기 위해 OO이 마련한 프로그램입니다." className={field} />
          </label>
          {isNew && (
            <label className={`mt-3 ${label}`}>행사 주소 <Opt /> <span className="font-normal text-mute">onairplanet.com/events/<b>여기</b> · 영문 소문자 · 숫자 · - (비우면 날짜로 자동)</span>
              <input value={d.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} maxLength={EVENT_LIMITS.slug} placeholder="예: restartup-camp-2027" className={field} />
            </label>
          )}
        </Section>

        <Section title="배경">
          <div role="radiogroup" aria-label="행사 페이지 배경" className="grid gap-2 sm:grid-cols-3">
            {EVENT_BACKDROPS.map((b) => {
              const on = d.backdrop === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set("backdrop", b.id)}
                  className={`overflow-hidden rounded-2xl border-2 text-left transition ${on ? "border-planet-ink shadow-[0_8px_20px_-12px_rgba(22,72,144,0.7)]" : "border-ink/10 hover:border-ink/30"}`}
                >
                  <span
                    aria-hidden="true"
                    className="relative block aspect-[16/9] bg-cover bg-center"
                    style={
                      b.id === "navy"
                        ? { backgroundImage: "radial-gradient(rgba(120,170,255,0.25) 1px, transparent 1.4px), radial-gradient(ellipse at 50% -10%, #2f2f9e 0%, #1b1863 42%, #16134d 75%)", backgroundSize: "10px 10px, cover" }
                        : { backgroundImage: `url(${b.thumb})` }
                    }
                  >
                    {b.id === "space" && <span className="absolute -bottom-[70%] -right-[25%] block aspect-square w-[85%] rounded-full bg-[url(/orbit/planet.webp)] bg-cover shadow-[0_0_24px_6px_rgba(80,160,255,0.35)]" />}
                    {on && <span className="absolute right-2 top-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-black text-planet-ink">✓ 선택</span>}
                  </span>
                  <span className="block bg-white px-3 py-2">
                    <span className="block text-sm font-bold text-ink">{b.label}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-mute">{b.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </Section>

        {isNew ? (
          <Section title="포스터" hint="행사를 만든 뒤 등록 가능">
            <span />
          </Section>
        ) : (
          <PosterUpload slug={initial.slug} title={d.title || initial.title} date={d.date} poster={poster} api={api} />
        )}

        <Section title="멘토 요청 티켓" hint="요청 1건 = 티켓 1장">
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>티켓 수 <span className="font-normal text-mute">(0이면 받지 않음)</span>
              <input type="number" min={0} max={EVENT_LIMITS.tickets} value={d.tickets} onChange={(e) => set("tickets", Math.max(0, Math.min(EVENT_LIMITS.tickets, Math.floor(Number(e.target.value) || 0))))} className={field} />
            </label>
            <label className={label}>요청 마감일 <span className="font-normal text-mute">(비우면 행사 마지막 날)</span>
              <input type="date" value={d.ticketsUntil} min={d.date} onChange={(e) => set("ticketsUntil", e.target.value)} disabled={!d.tickets} className={field} />
            </label>
          </div>
          {d.tickets > 0 && d.mentors.length === 0 && <p className="mt-2 text-xs font-semibold text-[#9a3030]">멘토단에 멘토가 없습니다.</p>}
        </Section>

        <Section title="프로그램" hint="예: 🎤 특강, 🤝 1:1 멘토링">
          <ul className="grid gap-2">
            {d.program.map((p, i) => (
              <li key={i} className="grid grid-cols-[4rem_minmax(0,1fr)_2.5rem] gap-2">
                <input aria-label={`${i + 1}번 꼬리표 그림`} value={p.icon} onChange={(e) => set("program", d.program.map((x, j) => (j === i ? { ...x, icon: e.target.value } : x)))} maxLength={EVENT_LIMITS.programIcon} placeholder="✦" className={`${field} mt-0 text-center`} />
                <input aria-label={`${i + 1}번 꼬리표 이름`} value={p.label} onChange={(e) => set("program", d.program.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} maxLength={EVENT_LIMITS.programLabel} placeholder="예: IR 특강" className={`${field} mt-0`} />
                <RemoveButton label={`${i + 1}번 꼬리표 지우기`} onClick={() => set("program", d.program.filter((_, j) => j !== i))} />
              </li>
            ))}
          </ul>
          {d.program.length < EVENT_LIMITS.programs && <button type="button" onClick={() => set("program", [...d.program, { icon: "", label: "" }])} className={`mt-2 ${outline}`}>+ 꼬리표 추가</button>}
        </Section>

        <Section title="연사 · 멘토" hint={org ? "저장 시 초대 메일 발송 · 수락한 멘토만 공개" : undefined}>
          <PeoplePicker label={org ? "초대할 연사" : "연사"} mentors={mentors} picked={d.speakers} onToggle={(s) => togglePerson("speakers", s)} status={invites && ((s) => invites[`speaker:${s}`])} />
          <PeoplePicker label={org ? "초대할 멘토단" : "멘토단"} mentors={mentors} picked={d.mentors} onToggle={(s) => togglePerson("mentors", s)} status={invites && ((s) => invites[`mentor:${s}`])} />
          {(() => {
            // 멘토단에서 빼는 멘토에게 이미 들어온 요청: 저장해도 남으니, 요청한 분들께 안내하고 정리하도록 알린다
            const leaving = initial.mentors.filter((s) => !d.mentors.includes(s) && (requests[s] ?? 0) > 0);
            if (!leaving.length) return null;
            const nameOf = (s: string) => mentors.find((m) => m.slug === s)?.name ?? s;
            return (
              <p role="status" className="mt-2 rounded-xl border border-[#f0d49a] bg-[#fff8e6] px-3 py-2 text-xs leading-relaxed text-[#6b4a10]">
                <b>멘토단에서 빠지는 멘토의 기존 요청</b> {leaving.map((s) => `${nameOf(s)} ${requests[s]}건`).join(" · ")}.
                <br />
                기존 요청은 그대로 남습니다. 저장 후 &lsquo;멘토 요청&rsquo;에서 다른 멘토를 매칭해 주세요.
              </p>
            );
          })()}
          <label className={`mt-3 ${label}`}>멘토단 한 줄 <Opt />
            <input value={d.mentorsNote} onChange={(e) => set("mentorsNote", e.target.value)} maxLength={EVENT_LIMITS.mentorsNote} placeholder="예: 행사 뒤 1:1 멘토링을 이어 갑니다" className={field} />
          </label>
        </Section>

        <Section title="시간표">
          <ul className="grid gap-3">
            {d.sessions.map((s, i) => {
              const up = (k: keyof EventDraft["sessions"][number], v: string) => set("sessions", d.sessions.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
              return (
                <li key={i} className="grid gap-2 rounded-xl bg-sky-0 p-3">
                  <div className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,6.5rem)_minmax(0,1fr)_2.5rem] gap-2">
                    <input type="time" aria-label={`${i + 1}번 순서 시작`} value={s.start} onChange={(e) => up("start", e.target.value)} step={300} className={`${field} mt-0`} />
                    <input type="time" aria-label={`${i + 1}번 순서 끝`} value={s.end} onChange={(e) => up("end", e.target.value)} step={300} className={`${field} mt-0`} />
                    <input aria-label={`${i + 1}번 순서 제목`} value={s.title} onChange={(e) => up("title", e.target.value)} maxLength={EVENT_LIMITS.sessionTitle} placeholder="순서 제목" className={`${field} mt-0`} />
                    <RemoveButton label={`${i + 1}번 순서 지우기`} onClick={() => set("sessions", d.sessions.filter((_, j) => j !== i))} />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
                    <select aria-label={`${i + 1}번 순서 연사`} value={s.speaker} onChange={(e) => up("speaker", e.target.value)} className={`${field} mt-0`}>
                      <option value="">연사 없음</option>
                      {mentors.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}
                    </select>
                    <input aria-label={`${i + 1}번 순서 설명`} value={s.detail} onChange={(e) => up("detail", e.target.value)} maxLength={EVENT_LIMITS.sessionDetail} placeholder="설명 (선택)" className={`${field} mt-0`} />
                  </div>
                </li>
              );
            })}
          </ul>
          {d.sessions.length < EVENT_LIMITS.sessions && (
            <button
              type="button"
              onClick={() => {
                const last = d.sessions.at(-1);
                set("sessions", [...d.sessions, { start: last?.end ?? d.start, end: "", title: "", detail: "", speaker: "" }]);
              }}
              className={`mt-2 ${outline}`}
            >
              + 순서 추가
            </button>
          )}
        </Section>

        <Section title="장소" hint="비우면 숨김">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>장소 이름<input value={d.venue.name} onChange={(e) => setVenue("name", e.target.value)} maxLength={EVENT_LIMITS.venueName} placeholder="예: 한성대학교 창업보육센터" className={field} /></label>
            <label className={label}>호실 <Opt /><input value={d.venue.room} onChange={(e) => setVenue("room", e.target.value)} maxLength={EVENT_LIMITS.venueRoom} placeholder="예: 3층 세미나실" className={field} /></label>
          </div>
          <label className={`mt-3 ${label}`}>주소<input value={d.venue.address} onChange={(e) => setVenue("address", e.target.value)} maxLength={EVENT_LIMITS.venueAddress} className={field} /></label>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className={label}>오시는 길<textarea value={d.venue.transit} onChange={(e) => setVenue("transit", e.target.value)} maxLength={EVENT_LIMITS.venueTransit} rows={2} placeholder="예: 4호선 한성대입구역 2번 출구 도보 5분" className={field} /></label>
            <label className={label}>체크인 안내<textarea value={d.venue.checkin} onChange={(e) => setVenue("checkin", e.target.value)} maxLength={EVENT_LIMITS.venueCheckin} rows={2} placeholder="예: 1층 안내 데스크에서 이름 확인" className={field} /></label>
            <label className={label}>주차 <Opt /><textarea value={d.venue.parking} onChange={(e) => setVenue("parking", e.target.value)} maxLength={EVENT_LIMITS.venueParking} rows={2} className={field} /></label>
            <label className={label}>지도 링크 <Opt /> <span className="font-normal text-mute">(https://로 시작)</span><input value={d.venue.map} onChange={(e) => setVenue("map", e.target.value)} maxLength={EVENT_LIMITS.venueMap} placeholder="네이버 · 카카오 지도 주소" className={field} /></label>
          </div>
        </Section>

        <Section title="제출 · 설문" hint="사업계획서 등 제출받을 메일">
          <label className={label}>제출 받을 메일 <Opt />
            <input type="email" value={d.submitEmail} onChange={(e) => set("submitEmail", e.target.value)} maxLength={EVENT_LIMITS.email} placeholder="예: contact@onairplanet.com" className={field} />
          </label>
        </Section>
      </div>
    </CenterDialog>
  );
}

/** 포스터 올리기: 고른 그림을 화면에서 줄여(긴 변 1400px, JPG) 바로 올린다 */
function PosterUpload({ slug, title, date, poster, api }: { slug: string; title: string; date: string; poster: string; api: EditorApi }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState(poster);
  const [msg, setMsg] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();

  function pick(file: File | undefined) {
    if (!file) return;
    setMsg(null);
    start(async () => {
      try {
        const blob = await shrink(file);
        const form = new FormData();
        form.append("poster", blob, "poster.jpg");
        const r = await api.uploadPoster(slug, form);
        if (r.poster) setCurrent(r.poster);
        setMsg(r);
        if (r.ok) router.refresh();
      } catch {
        setMsg({ error: "그림을 읽지 못했습니다. JPG · PNG만 가능합니다." });
      }
      if (input.current) input.current.value = "";
    });
  }

  return (
    <Section title="포스터" hint="세로 A4 비율 권장">
      <div className="flex flex-wrap items-end gap-4">
        <PosterTile poster={current} title={title} date={date} />
        <div className="grid gap-2">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id={`poster-${slug}`} onChange={(e) => pick(e.target.files?.[0])} disabled={pending} />
          <label htmlFor={`poster-${slug}`} className={`${primary} cursor-pointer ${pending ? "pointer-events-none opacity-60" : ""}`}>{pending ? "올리는 중…" : current ? "포스터 바꾸기" : "포스터 올리기"}</label>
          {current && (
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => {
                const r = await api.removePoster(slug).catch(() => ({ error: "내리지 못했습니다. 잠시 뒤 다시 해 주세요." }) as SiteActionResult);
                if (r.ok) { setCurrent(""); router.refresh(); }
                setMsg(r);
              })}
              className={outline}
            >
              포스터 내리기
            </button>
          )}
        </div>
      </div>
      {msg && <p role={msg.error ? "alert" : "status"} className={`mt-2 text-xs font-semibold ${msg.error ? "text-[#9a3030]" : "text-[#1d6a45]"}`}>{msg.error ?? msg.message}</p>}
    </Section>
  );
}

/** 긴 변 1400px 안쪽 JPG로 줄인다 (900KB 안에 들 때까지 화질을 낮춘다) */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  let blob: Blob | null = null;
  for (const q of [0.88, 0.8, 0.7, 0.6, 0.5]) {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", q));
    if (blob && blob.size <= 880_000) return blob;
  }
  if (!blob) throw new Error("no blob");
  return blob;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className={box}>
      <h4 className="text-sm font-black">{title}</h4>
      {hint && <p className="mt-0.5 text-xs text-mute">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

const Req = () => <span className="text-[#b33d3d]" aria-label="필수">*</span>;
const Opt = () => <span className="font-normal text-mute">(선택)</span>;

function RemoveButton({ label: text, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-label={text} className="grid min-h-10 place-items-center rounded-xl text-lg text-mute hover:bg-white hover:text-[#b33d3d]">×</button>;
}

const STATUS_TEXT: Record<string, string> = { invited: "수락 대기", accepted: "수락", declined: "거절함 · 저장하면 다시 초대" };

function PeoplePicker({ label: text, mentors, picked, onToggle, status }: { label: string; mentors: MentorOption[]; picked: string[]; onToggle: (slug: string) => void; /** 기관 프로그램: 고른 멘토의 초대 상태 */ status?: (slug: string) => string | undefined }) {
  return (
    <fieldset className="mt-2 first:mt-0">
      <legend className="text-xs font-bold text-ink/80">{text} <span className="font-normal text-mute">{picked.length ? `${picked.length}명` : "고르지 않음"}</span></legend>
      <div className={`mt-1.5 flex flex-wrap gap-1.5 ${fx.sky}`}>
        {mentors.map((m) => {
          const on = picked.includes(m.slug);
          return (
            <button key={m.slug} type="button" aria-pressed={on} onClick={() => onToggle(m.slug)} className={`min-h-9 rounded-full border px-3 text-xs font-bold ${on ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white text-ink/70 hover:border-planet-ink"}`}>
              {on && <span aria-hidden="true">✓ </span>}{m.name}
              {on && status && <span className="ml-1 font-normal opacity-80">· {STATUS_TEXT[status(m.slug) ?? ""] ?? "저장하면 초대"}</span>}
            </button>
          );
        })}
        <Constellation />
      </div>
    </fieldset>
  );
}

/** 여기에서 만든 행사 지우기 (닫혀 있고 기록이 없을 때만 서버가 허락한다) */
export function DeleteEventButton({ slug, name, onDone }: { slug: string; name: string; onDone: (r: SiteActionResult) => void }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`'${name}' 행사를 지울까요? 되돌릴 수 없습니다.`)) return;
        start(async () => {
          try {
            onDone(await deleteCustomEvent(slug));
          } catch {
            onDone({ error: "지우지 못했습니다. 잠시 뒤 다시 해 주세요." });
          }
        });
      }}
      className="inline-flex min-h-10 items-center rounded-full px-3 text-[13px] font-bold text-[#9a3030] hover:bg-[#fdecec] disabled:opacity-50"
    >
      {pending ? "지우는 중…" : "지우기"}
    </button>
  );
}
