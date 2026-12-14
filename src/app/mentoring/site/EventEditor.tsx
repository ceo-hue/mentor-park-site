"use client";

import { useState, useTransition, type ReactNode } from "react";
import { CenterDialog } from "@/app/mentoring/admin/CenterDialog";
import { EVENT_LIMITS, type EventDraft } from "@/lib/site/custom-events";
import { deleteCustomEvent, saveCustomEvent, type SiteActionResult } from "./actions";

/**
 * 사이트 관리 → 행사: 새 행사 만들기 · 만든 행사 고치기 (가운데 창).
 * 저장하면 화면이 새 값으로 다시 그려진다. 새 행사는 '준비 중'(닫힘)으로 만들어진다.
 */
export type MentorOption = { slug: string; name: string };

const field = "mt-1 min-h-10 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-planet-ink";
const label = "block text-xs font-bold text-ink/80";
const outline = "inline-flex min-h-10 items-center justify-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink disabled:opacity-50";
const primary = "inline-flex min-h-10 items-center justify-center rounded-xl bg-planet-ink px-5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60";
const box = "rounded-2xl border border-ink/10 bg-white p-4";

export function EventEditor({ initial, isNew, mentors, onClose, onSaved }: { initial: EventDraft; isNew: boolean; mentors: MentorOption[]; onClose: () => void; onSaved: (r: SiteActionResult) => void }) {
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
        const r = await saveCustomEvent(isNew ? null : initial.slug, d);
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
      label={isNew ? "새 행사 만들기" : `${initial.title} 고치기`}
      title={<><span aria-hidden="true">🎟️ </span>{isNew ? "새 행사 만들기" : "행사 내용 고치기"}</>}
      hint={isNew ? "만든 행사는 '준비 중'(닫힘)으로 시작합니다. 내용을 확인한 뒤 행사 카드에서 공개해 주세요." : "저장하면 행사 페이지에 바로 반영됩니다."}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {error && <p role="alert" className="mr-auto text-xs font-semibold text-[#9a3030]">{error}</p>}
          <button type="button" onClick={onClose} className={outline}>취소</button>
          <button type="button" onClick={save} disabled={pending} className={primary}>{pending ? "저장 중…" : isNew ? "행사 만들기" : "저장"}</button>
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
            <textarea value={d.tagline} onChange={(e) => set("tagline", e.target.value)} maxLength={EVENT_LIMITS.tagline} rows={2} placeholder="행사 첫 화면에 제목 아래로 보입니다." className={field} />
          </label>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <label className={label}>날짜 <Req /><input type="date" value={d.date} onChange={(e) => set("date", e.target.value)} className={field} /></label>
            <label className={label}>시작 <Req /><input type="time" value={d.start} onChange={(e) => set("start", e.target.value)} step={300} className={field} /></label>
            <label className={label}>끝 <Req /><input type="time" value={d.end} onChange={(e) => set("end", e.target.value)} step={300} className={field} /></label>
          </div>
          {isNew && (
            <label className={`mt-3 ${label}`}>행사 주소 <Opt /> <span className="font-normal text-mute">onairplanet.com/events/<b>여기</b> · 영문 소문자 · 숫자 · - (비우면 날짜로 자동)</span>
              <input value={d.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} maxLength={EVENT_LIMITS.slug} placeholder="예: restartup-camp-2027" className={field} />
            </label>
          )}
        </Section>

        <Section title="프로그램" hint="첫 화면에 작은 꼬리표로 보입니다 (예: 🎤 특강, 🤝 1:1 멘토링).">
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

        <Section title="연사 · 멘토" hint="고른 멘토의 카드가 행사 페이지에 보입니다.">
          <PeoplePicker label="연사" mentors={mentors} picked={d.speakers} onToggle={(s) => togglePerson("speakers", s)} />
          <PeoplePicker label="멘토단" mentors={mentors} picked={d.mentors} onToggle={(s) => togglePerson("mentors", s)} />
          <label className={`mt-3 ${label}`}>멘토단 한 줄 <Opt />
            <input value={d.mentorsNote} onChange={(e) => set("mentorsNote", e.target.value)} maxLength={EVENT_LIMITS.mentorsNote} placeholder="예: 행사 뒤 1:1 멘토링을 이어 갑니다" className={field} />
          </label>
        </Section>

        <Section title="시간표" hint="시작 시간 순서로 정리해 보여 줍니다.">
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

        <Section title="장소" hint="장소 이름을 비워 두면 장소 칸과 오시는 길이 숨겨집니다.">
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

        <Section title="제출 · 설문" hint="설문은 행사 카드의 '사이트 설문'을 그대로 씁니다. 사업계획서 등을 메일로 받으려면 주소를 적어 주세요.">
          <label className={label}>제출 받을 메일 <Opt />
            <input type="email" value={d.submitEmail} onChange={(e) => set("submitEmail", e.target.value)} maxLength={EVENT_LIMITS.email} placeholder="예: contact@onairplanet.com" className={field} />
          </label>
        </Section>
      </div>
    </CenterDialog>
  );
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

function PeoplePicker({ label: text, mentors, picked, onToggle }: { label: string; mentors: MentorOption[]; picked: string[]; onToggle: (slug: string) => void }) {
  return (
    <fieldset className="mt-2 first:mt-0">
      <legend className="text-xs font-bold text-ink/80">{text} <span className="font-normal text-mute">{picked.length ? `${picked.length}명` : "고르지 않음"}</span></legend>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {mentors.map((m) => {
          const on = picked.includes(m.slug);
          return (
            <button key={m.slug} type="button" aria-pressed={on} onClick={() => onToggle(m.slug)} className={`min-h-9 rounded-full border px-3 text-xs font-bold ${on ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white text-ink/70 hover:border-planet-ink"}`}>
              {on && <span aria-hidden="true">✓ </span>}{m.name}
            </button>
          );
        })}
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
