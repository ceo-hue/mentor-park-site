"use client";

import { Orb } from "@/components/ui/Orb";
import { Constellation } from "@/components/ui/toggles/Constellation";
import { Saturn } from "@/components/ui/toggles/Marks";
import fx from "@/components/ui/toggles/toggles.module.css";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useOnChange } from "../useOnChange";
import { DOW, MAX_DECK, MAX_FACTS, MAX_PLANS, blankOffer, sampleOffer, type Offer, type OfferData, type OfferPlan } from "@/lib/mentoring/offer";
import { deleteOffer, duplicateOffer, previewOffer, saveOffer } from "./offer-actions";

const input = "mt-1 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-planet-ink";
const btn = "inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-3.5 text-xs font-bold hover:border-planet-ink disabled:opacity-50";
const dark = "inline-flex min-h-9 items-center rounded-full bg-planet-ink px-3.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50";
const small = "text-[11px] font-bold text-mute hover:text-[#b33d3d]";
const shortDay = (iso: string) => iso.slice(0, 10).replace(/-/g, ".");

type Draft = { id?: string; title: string; data: OfferData; profiles: string[] };

/**
 * 고객 탭 · 제안서: 제안서 목록(편집·복제·문서 보기·삭제)과 보낼 제안서 고르기.
 * 제안서 문서는 [제안 내용] 탭 + 고른 멘토마다 [멘토 프로필] 탭으로 열린다.
 */
export function OfferStudio({ mentor, offers: initial, mentorOptions, selected, onSelect }: {
  mentor: string;
  offers: Offer[];
  mentorOptions: { slug: string; name: string }[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [offers, setOffers] = useState(initial);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  useOnChange(initial, setOffers);
  // 하나뿐이면 바로 고른다
  useEffect(() => {
    if (!selected && offers.length) onSelect(offers[0].id);
  }, [offers, selected, onSelect]);
  const nameOf = (slug: string) => mentorOptions.find((m) => m.slug === slug)?.name ?? slug;

  function act(run: () => Promise<{ error?: string; offer?: Offer }>, after?: (o?: Offer) => void) {
    setError("");
    start(async () => {
      try {
        const r = await run();
        if (r.error) return setError(r.error);
        after?.(r.offer);
      } catch {
        setError("처리하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.");
      }
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-black text-mute">보낼 제안서 ({offers.length})</p>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setEditing({ title: "IR 덱 멘토링 일정 제안", data: sampleOffer(), profiles: [mentor] })} className={btn}>+ IR 덱 일정 제안 견본</button>
          <button type="button" onClick={() => setEditing({ title: "", data: blankOffer(), profiles: [mentor] })} className={btn}>+ 빈 제안서</button>
        </div>
      </div>
      {offers.length === 0 ? (
        <p className="rounded-xl bg-sky-0 px-3 py-3 text-xs leading-relaxed text-mute">
          아직 제안서가 없습니다. &lsquo;IR 덱 일정 제안 견본&rsquo;으로 시작하면 처음 만든 제안서와 같은 내용이 채워집니다. 대상·인원·방식·가능일만 바꿔 저장하세요.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {offers.map((o) => {
            const on = o.id === selected;
            return (
              <li key={o.id} className={`rounded-xl border p-2.5 ${on ? "border-planet-ink bg-sky-0" : "border-ink/10 bg-white"}`}>
                <label className="flex cursor-pointer items-start gap-2">
                  <input type="radio" name="offer-pick" checked={on} onChange={() => onSelect(o.id)} className="mt-1 size-4 accent-planet-ink" />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm">{o.title}</b>
                    <span className="mt-0.5 flex flex-wrap gap-1 text-[11px] font-bold text-mute">
                      <span className="rounded-full bg-white px-2 py-0.5 ring-1 ring-ink/10">제안 내용</span>
                      {o.profiles.map((s) => <span key={s} className="rounded-full bg-white px-2 py-0.5 ring-1 ring-ink/10">프로필 · {nameOf(s)}</span>)}
                      <span className="px-1 py-0.5 font-normal">고친 날 {shortDay(o.updated_at)}</span>
                    </span>
                  </span>
                </label>
                <div className="mt-2 flex flex-wrap gap-1.5 pl-6">
                  <button type="button" onClick={() => setEditing({ id: o.id, title: o.title, data: { ...blankOffer(), ...o.data }, profiles: o.profiles })} className={btn}>편집</button>
                  <a href={`/mentoring/offer/${o.token}`} target="_blank" rel="noopener" className={btn}>문서 보기<Orb small /></a>
                  <button type="button" disabled={busy} onClick={() => act(() => duplicateOffer(mentor, o.id), (n) => n && setOffers((l) => [n, ...l]))} className={btn}>복제</button>
                  <button type="button" disabled={busy} onClick={() => window.confirm(`'${o.title}' 제안서를 지울까요?\n이미 보낸 문서 링크도 더 이상 열리지 않습니다.`) && act(() => deleteOffer(mentor, o.id), () => { setOffers((l) => l.filter((x) => x.id !== o.id)); if (on) onSelect(""); })} className={`${btn} text-[#9a3030]`}>삭제</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{error}</p>}
      {editing && (
        <OfferEditor
          mentor={mentor}
          mentorOptions={mentorOptions}
          draft={editing}
          onClose={() => setEditing(null)}
          onSaved={(o) => {
            setOffers((l) => [o, ...l.filter((x) => x.id !== o.id)]);
            onSelect(o.id);
            setEditing({ id: o.id, title: o.title, data: o.data, profiles: o.profiles });
          }}
        />
      )}
    </div>
  );
}

/* ---------- 편집기 ---------- */

function Section({ title, hint, open = false, children }: { title: string; hint?: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group rounded-2xl border border-ink/10 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-black [&::-webkit-details-marker]:hidden">
        <span>{title}{hint && <span className="ml-2 text-[11px] font-bold text-mute">{hint}</span>}</span>
        <Saturn size={20} />
      </summary>
      <div className="space-y-2.5 border-t border-ink/10 px-3.5 py-3">{children}</div>
    </details>
  );
}
const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="block text-xs font-bold">{label}{children}</label>;

function OfferEditor({ mentor, mentorOptions, draft, onClose, onSaved }: {
  mentor: string;
  mentorOptions: { slug: string; name: string }[];
  draft: Draft;
  onClose: () => void;
  onSaved: (o: Offer) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [d, setD] = useState<Draft>(draft);
  const [html, setHtml] = useState("");
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [dirty, setDirty] = useState(false);
  const [busy, start] = useTransition();
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  // 미리보기: 고치고 잠깐 멈추면 다시 그린다
  useEffect(() => {
    const id = setTimeout(() => {
      previewOffer(mentor, d).then((r) => r.html && setHtml(r.html)).catch(() => undefined);
    }, 500);
    return () => clearTimeout(id);
  }, [mentor, d]);

  const data = d.data;
  const set = (patch: Partial<OfferData>) => { setD((x) => ({ ...x, data: { ...x.data, ...patch } })); setDirty(true); };
  const list = <K extends "info" | "facts" | "deck" | "plans" | "tables">(key: K, items: OfferData[K]) => set({ [key]: items } as Partial<OfferData>);
  const putAt = <T,>(arr: T[], i: number, patch: Partial<T>) => arr.map((x, j) => (j === i ? { ...x, ...patch } : x));
  const move = <T,>(arr: T[], i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= arr.length) return arr;
    const n = [...arr];
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  };
  const lastDay = new Date(data.year, data.month, 0).getDate();
  const firstDow = new Date(data.year, data.month - 1, 1).getDay();

  function save() {
    setMsg({});
    start(async () => {
      try {
        const r = await saveOffer(mentor, d);
        if (r.error || !r.offer) return setMsg({ error: r.error ?? "저장하지 못했습니다." });
        setDirty(false);
        setMsg({ ok: "저장했습니다. 보낼 제안서로 골라 두었습니다." });
        onSaved(r.offer);
      } catch {
        setMsg({ error: "저장하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요." });
      }
    });
  }
  function close() {
    if (dirty && !window.confirm("저장하지 않은 내용이 있습니다. 닫을까요?")) return;
    dialog.current?.close();
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onCancel={(e) => { if (dirty && !window.confirm("저장하지 않은 내용이 있습니다. 닫을까요?")) e.preventDefault(); }}
      aria-label="제안서 편집"
      className="m-auto h-[calc(100dvh-1.5rem)] max-h-none w-[min(96rem,calc(100%-1rem))] max-w-none overflow-hidden rounded-3xl border border-ink/10 bg-[#f6f8ff] p-0 text-ink shadow-xl backdrop:bg-ink/45"
    >
      <div className="flex h-full flex-col">
        <header className="holo holo-dots flex flex-wrap items-center gap-2 border-b border-ink/10 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-planet-ink">제안서 편집 · 디자인은 그대로, 내용만 바꿉니다</p>
            <input value={d.title} onChange={(e) => { setD((x) => ({ ...x, title: e.target.value })); setDirty(true); }} placeholder="목록에 보일 이름 (예: 관악S밸리 IR 덱 일정 제안)" maxLength={120} aria-label="제안서 이름" className="mt-1 w-full max-w-xl rounded-xl border border-ink/15 bg-white/90 px-3 py-1.5 text-base font-black outline-none focus:border-planet-ink" />
          </div>
          {msg.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{msg.error}</p>}
          {msg.ok && !dirty && <p role="status" className="text-xs font-semibold text-[#1d6a45]">✓ {msg.ok}</p>}
          <button type="button" disabled={busy} onClick={save} className={dark}>{busy ? "저장 중…" : d.id ? "저장" : "새 제안서로 저장"}</button>
          <button type="button" onClick={close} className={btn}>닫기</button>
        </header>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <div className="min-h-0 space-y-2 overflow-y-auto p-3">
            <Section title="문서 탭 · 멘토 프로필" hint={`제안 내용 + 프로필 ${d.profiles.length}개`} open>
              <p className="text-xs text-mute">고른 멘토마다 &lsquo;멘토 프로필&rsquo; 탭이 하나씩 붙습니다. 프로필은 사이트 프로필 그대로 들어가며 생년월일·주소·서명은 넣지 않습니다.</p>
              <div className={`flex flex-wrap gap-1.5 ${fx.sky}`}>
                {mentorOptions.map((m) => {
                  const on = d.profiles.includes(m.slug);
                  return (
                    <button key={m.slug} type="button" aria-pressed={on} onClick={() => { setD((x) => ({ ...x, profiles: on ? x.profiles.filter((s) => s !== m.slug) : [...x.profiles, m.slug] })); setDirty(true); }} className={`inline-flex min-h-9 items-center rounded-full px-3 text-xs font-bold ${on ? "bg-planet-ink text-white" : "bg-sky-0 ring-1 ring-ink/10"}`}>
                      {on ? "✓ " : "+ "}{m.name} 멘토 프로필
                    </button>
                  );
                })}
                <Constellation />
              </div>
            </Section>

            <Section title="머리 · 제목" open={!d.id}>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="오른쪽 위 문서 표시"><input value={data.docTag} onChange={(e) => set({ docTag: e.target.value })} placeholder="IR DECK MENTORING" maxLength={40} className={input} /></Field>
                <Field label="띠의 큰 영문"><input value={data.bandWord} onChange={(e) => set({ bandWord: e.target.value.toUpperCase() })} placeholder="SCHEDULE" maxLength={16} className={input} /></Field>
              </div>
              <Field label="작은 제목"><input value={data.kicker} onChange={(e) => set({ kicker: e.target.value })} placeholder="일정 조율 제안" maxLength={40} className={input} /></Field>
              <Field label="제목 첫 줄"><input value={data.titleLine} onChange={(e) => set({ titleLine: e.target.value })} placeholder="IR DECK 오프라인 멘토링" maxLength={80} className={input} /></Field>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="둘째 줄 강조(파란색)"><input value={data.titleEm} onChange={(e) => set({ titleEm: e.target.value })} placeholder="진행 방식과 일정" maxLength={60} className={input} /></Field>
                <Field label="둘째 줄 나머지"><input value={data.titleTail} onChange={(e) => set({ titleTail: e.target.value })} placeholder="을 제안드립니다" maxLength={60} className={input} /></Field>
              </div>
              <Field label="소개 문단"><textarea value={data.lead} onChange={(e) => set({ lead: e.target.value })} rows={3} maxLength={1200} className={input} /></Field>
            </Section>

            <Section title="한눈에 보기 (오른쪽 표)" hint="멘토 줄은 자동">
              {data.info.map((r, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <input value={r.label} onChange={(e) => list("info", putAt(data.info, i, { label: e.target.value }))} placeholder="항목" maxLength={12} aria-label={`항목 ${i + 1}`} className={`${input} mt-0 w-24 shrink-0`} />
                  <input value={r.value} onChange={(e) => list("info", putAt(data.info, i, { value: e.target.value }))} placeholder="내용" maxLength={80} aria-label={`내용 ${i + 1}`} className={`${input} mt-0`} />
                  <button type="button" onClick={() => list("info", data.info.filter((_, j) => j !== i))} className={small} aria-label="빼기">✕</button>
                </div>
              ))}
              {data.info.length < 10 && <button type="button" onClick={() => list("info", [...data.info, { label: "", value: "" }])} className={btn}>+ 줄 추가</button>}
            </Section>

            <Section title="숫자 칩" hint={`최대 ${MAX_FACTS}개`}>
              {data.facts.map((f, i) => (
                <div key={i} className="grid grid-cols-[4.5rem_3.5rem_minmax(0,1fr)_auto] items-center gap-1.5">
                  <input value={f.num} onChange={(e) => list("facts", putAt(data.facts, i, { num: e.target.value }))} placeholder="16" maxLength={8} aria-label="숫자" className={`${input} mt-0`} />
                  <input value={f.unit} onChange={(e) => list("facts", putAt(data.facts, i, { unit: e.target.value }))} placeholder="명" maxLength={6} aria-label="단위" className={`${input} mt-0`} />
                  <input value={f.label} onChange={(e) => list("facts", putAt(data.facts, i, { label: e.target.value }))} placeholder="참여자" maxLength={40} aria-label="설명" className={`${input} mt-0`} />
                  <button type="button" onClick={() => list("facts", data.facts.filter((_, j) => j !== i))} className={small} aria-label="빼기">✕</button>
                </div>
              ))}
              {data.facts.length < MAX_FACTS && <button type="button" onClick={() => list("facts", [...data.facts, { num: "", unit: "", label: "" }])} className={btn}>+ 칩 추가</button>}
            </Section>

            <Section title="구성 카드" hint={`최대 ${MAX_DECK}장 · 번호는 자동`}>
              <Field label="묶음 제목"><input value={data.deckTitle} onChange={(e) => set({ deckTitle: e.target.value })} placeholder="1인 5장 덱 구성" maxLength={40} className={input} /></Field>
              {data.deck.map((s, i) => (
                <div key={i} className="rounded-xl bg-sky-0 p-2">
                  <div className="flex items-center justify-between text-[11px] font-black text-planet-ink">{String(i + 1).padStart(2, "0")}
                    <span className="flex gap-2">
                      <button type="button" onClick={() => list("deck", move(data.deck, i, -1))} className={small} aria-label="위로">↑</button>
                      <button type="button" onClick={() => list("deck", move(data.deck, i, 1))} className={small} aria-label="아래로">↓</button>
                      <button type="button" onClick={() => list("deck", data.deck.filter((_, j) => j !== i))} className={small}>빼기</button>
                    </span>
                  </div>
                  <input value={s.t} onChange={(e) => list("deck", putAt(data.deck, i, { t: e.target.value }))} placeholder="제목 (예: 문제)" maxLength={30} className={input} />
                  <input value={s.d} onChange={(e) => list("deck", putAt(data.deck, i, { d: e.target.value }))} placeholder="한 줄 설명" maxLength={80} className={input} />
                </div>
              ))}
              {data.deck.length < MAX_DECK && <button type="button" onClick={() => list("deck", [...data.deck, { t: "", d: "" }])} className={btn}>+ 카드 추가</button>}
            </Section>

            <Section title="진행 방식 (안)" hint={`최대 ${MAX_PLANS}안`}>
              <Field label="묶음 제목"><input value={data.plansTitle} onChange={(e) => set({ plansTitle: e.target.value })} placeholder="진행 방식 3안" maxLength={40} className={input} /></Field>
              {data.plans.map((p, i) => {
                const put = (patch: Partial<OfferPlan>) => list("plans", putAt(data.plans, i, patch));
                return (
                  <div key={i} className="space-y-1.5 rounded-xl bg-sky-0 p-2.5">
                    <div className="flex items-center justify-between text-xs font-black text-planet-ink">{i + 1}안
                      <span className="flex gap-2">
                        <button type="button" onClick={() => list("plans", move(data.plans, i, -1))} className={small} aria-label="위로">↑</button>
                        <button type="button" onClick={() => list("plans", move(data.plans, i, 1))} className={small} aria-label="아래로">↓</button>
                        <button type="button" onClick={() => list("plans", data.plans.filter((_, j) => j !== i))} className={small}>빼기</button>
                      </span>
                    </div>
                    <div className="grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_7rem]">
                      <Field label="이름"><input value={p.name} onChange={(e) => put({ name: e.target.value })} placeholder="4인 그룹 멘토링" maxLength={40} className={input} /></Field>
                      <Field label="띠 표시"><input value={p.badge} onChange={(e) => put({ badge: e.target.value })} placeholder="그룹 · 4일" maxLength={20} className={input} /></Field>
                    </div>
                    <Field label="구성"><input value={p.groups} onChange={(e) => put({ groups: e.target.value })} placeholder="4명 × 4그룹" maxLength={60} className={input} /></Field>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      <Field label="진행일"><input value={p.days} onChange={(e) => put({ days: e.target.value })} placeholder="4일 (회당 14:00 ~ 18:00)" maxLength={60} className={input} /></Field>
                      <Field label="1인당"><input value={p.perPerson} onChange={(e) => put({ perPerson: e.target.value })} placeholder="약 50분" maxLength={60} className={input} /></Field>
                    </div>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      <Field label="장점 (+, 한 줄에 하나)"><textarea value={p.good} onChange={(e) => put({ good: e.target.value })} rows={2} maxLength={400} className={input} /></Field>
                      <Field label="주의 (–, 한 줄에 하나)"><textarea value={p.watch} onChange={(e) => put({ watch: e.target.value })} rows={2} maxLength={400} className={input} /></Field>
                    </div>
                    <p className="pt-1 text-[11px] font-bold text-mute">추천 날짜 배치 · 날짜(일)를 쉼표로 (예: 4, 8, 15) · 비우면 배치표에서 빠집니다</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Field label="A 날짜"><input value={p.setA} onChange={(e) => put({ setA: e.target.value })} maxLength={60} inputMode="numeric" className={input} /></Field>
                      <Field label="A 예비일"><input value={p.reserveA} onChange={(e) => put({ reserveA: e.target.value })} maxLength={60} inputMode="numeric" className={input} /></Field>
                      <Field label="B 날짜"><input value={p.setB} onChange={(e) => put({ setB: e.target.value })} maxLength={60} inputMode="numeric" className={input} /></Field>
                      <Field label="B 예비일"><input value={p.reserveB} onChange={(e) => put({ reserveB: e.target.value })} maxLength={60} inputMode="numeric" className={input} /></Field>
                    </div>
                  </div>
                );
              })}
              {data.plans.length < MAX_PLANS && <button type="button" onClick={() => list("plans", [...data.plans, { name: "", badge: "", groups: "", days: "", perPerson: "", good: "", watch: "", setA: "", reserveA: "", setB: "", reserveB: "" }])} className={btn}>+ 안 추가</button>}
            </Section>

            <Section title="일정 · 가능일 · 시간표" hint={`${data.year}년 ${data.month}월 · 가능일 ${data.available.length}일`}>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="작은 제목"><input value={data.scheduleKicker} onChange={(e) => set({ scheduleKicker: e.target.value })} placeholder="12월 일정" maxLength={40} className={input} /></Field>
                <Field label="제목"><input value={data.scheduleTitle} onChange={(e) => set({ scheduleTitle: e.target.value })} placeholder="멘토 가능일과 추천 배치" maxLength={60} className={input} /></Field>
              </div>
              <div className="grid grid-cols-[6rem_5rem_minmax(0,1fr)] gap-2">
                <Field label="연도"><input type="number" value={data.year} min={2020} max={2100} onChange={(e) => set({ year: Number(e.target.value) || data.year, available: [] })} className={input} /></Field>
                <Field label="월">
                  <select value={data.month} onChange={(e) => set({ month: Number(e.target.value), available: [] })} className={input}>
                    {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}월</option>)}
                  </select>
                </Field>
                <Field label="하루 시간"><input value={data.timeLabel} onChange={(e) => set({ timeLabel: e.target.value })} placeholder="14:00 ~ 18:00" maxLength={40} className={input} /></Field>
              </div>
              <div>
                <p className="text-xs font-bold">멘토 가능일 <span className="font-normal text-mute">(눌러서 켜고 끕니다)</span></p>
                <div className="mt-1 grid grid-cols-7 gap-1 text-center">
                  {DOW.map((w, i) => <span key={w} className={`text-[10px] font-bold ${i === 0 ? "text-[#c95b5b]" : i === 6 ? "text-[#4a6fb5]" : "text-mute"}`}>{w}</span>)}
                  {Array.from({ length: firstDow }, (_, i) => <span key={`e${i}`} />)}
                  {Array.from({ length: lastDay }, (_, i) => {
                    const day = i + 1;
                    const on = data.available.includes(day);
                    return (
                      <button key={day} type="button" data-fx="moon" aria-pressed={on} onClick={() => set({ available: on ? data.available.filter((x) => x !== day) : [...data.available, day].sort((a, b) => a - b) })} className={`min-h-9 rounded-lg text-xs font-bold ${on ? "bg-planet-ink text-white" : "bg-white ring-1 ring-ink/10 hover:ring-planet-ink"}`}>
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
              {data.tables.map((t, ti) => (
                <div key={ti} className="space-y-1.5 rounded-xl bg-sky-0 p-2.5">
                  <div className="flex items-center gap-2">
                    <input value={t.title} onChange={(e) => list("tables", putAt(data.tables, ti, { title: e.target.value }))} placeholder="시간표 제목 (예: 그룹 멘토링)" maxLength={60} aria-label="시간표 제목" className={`${input} mt-0 font-bold`} />
                    <button type="button" onClick={() => list("tables", data.tables.filter((_, j) => j !== ti))} className={small}>빼기</button>
                  </div>
                  {t.rows.map((r, ri) => {
                    const putRow = (patch: Partial<typeof r>) => list("tables", putAt(data.tables, ti, { rows: putAt(t.rows, ri, patch) }));
                    return (
                      <div key={ri} className="grid grid-cols-[4.2rem_minmax(0,1fr)_4.2rem_auto] items-center gap-1">
                        <input value={r.time} onChange={(e) => putRow({ time: e.target.value })} placeholder="14:00" maxLength={12} aria-label="시각" className={`${input} mt-0 px-2`} />
                        <input value={r.what} onChange={(e) => putRow({ what: e.target.value })} placeholder="내용" maxLength={80} aria-label="내용" className={`${input} mt-0`} />
                        <input value={r.len} onChange={(e) => putRow({ len: e.target.value })} placeholder="20분" maxLength={16} aria-label="길이" className={`${input} mt-0 px-2`} />
                        <button type="button" onClick={() => list("tables", putAt(data.tables, ti, { rows: t.rows.filter((_, j) => j !== ri) }))} className={small} aria-label="줄 빼기">✕</button>
                      </div>
                    );
                  })}
                  {t.rows.length < 12 && <button type="button" onClick={() => list("tables", putAt(data.tables, ti, { rows: [...t.rows, { time: "", what: "", len: "" }] }))} className={btn}>+ 줄</button>}
                </div>
              ))}
              {data.tables.length < 4 && <button type="button" onClick={() => list("tables", [...data.tables, { title: "", rows: [{ time: "", what: "", len: "" }] }])} className={btn}>+ 시간표 추가</button>}
              <Field label="시간표 아래 메모"><textarea value={data.tableNote} onChange={(e) => set({ tableNote: e.target.value })} rows={2} maxLength={400} className={input} /></Field>
              <Field label="배치표 아래 메모"><textarea value={data.planNote} onChange={(e) => set({ planNote: e.target.value })} rows={2} maxLength={400} className={input} /></Field>
            </Section>

            <Section title="회신 요청">
              <p className="text-xs text-mute">진행 방식·가능일 체크박스와 멘토 연락처(전화·이메일)는 자동으로 들어갑니다.</p>
              <Field label="안내 문장"><textarea value={data.reply} onChange={(e) => set({ reply: e.target.value })} rows={3} maxLength={600} className={input} /></Field>
            </Section>
          </div>

          <Preview html={html} />
        </div>
      </div>
    </dialog>
  );
}

/** 문서 미리보기: A4 너비로 그린 뒤 칸에 맞게 줄인다 (탭도 눌러 볼 수 있다) */
function Preview({ html }: { html: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const W = 900;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, (el.clientWidth - 24) / W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="hidden min-h-0 overflow-hidden border-l border-ink/10 bg-[#e9edf6] p-3 lg:block">
      <p className="mb-2 text-[11px] font-bold text-mute">미리보기 · 위쪽 탭으로 프로필도 볼 수 있습니다 (저장 전 내용)</p>
      <div style={{ width: W * scale, height: `calc(100% - 1.5rem)` }} className="overflow-hidden rounded-xl bg-white shadow">
        {html ? (
          <iframe title="제안서 미리보기" srcDoc={html} sandbox="allow-scripts allow-same-origin allow-modals" style={{ width: W, height: `${100 / scale}%`, transform: `scale(${scale})`, transformOrigin: "0 0" }} className="block border-0" />
        ) : (
          <p className="p-6 text-sm text-mute">미리보기를 그리는 중…</p>
        )}
      </div>
    </div>
  );
}
