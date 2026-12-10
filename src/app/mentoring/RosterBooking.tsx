"use client";

import Link from "next/link";
import { useActionState, useMemo, useState, useTransition } from "react";
import { MEETING_MODE_LABEL, bookingTimeLabel, splitStarts, timeLabel, dateLabel, sessionPlaces, sessionModes, slotFitsSession, slotLabel, type MeetingMode, type SessionPlan, type Slot } from "@/lib/mentoring/config";
import { rosterBook, type RosterState } from "./schedule-actions";

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const shortDate = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}(${DOW[new Date(`${d}T00:00:00`).getDay()]})`;
const periodLabel = (p: SessionPlan) =>
  p.from && p.until ? (p.from === p.until ? shortDate(p.from) : `${shortDate(p.from)} ~ ${shortDate(p.until)}`) : p.until ? `${shortDate(p.until)}까지` : p.from ? `${shortDate(p.from)}부터` : "";
const MODE_TONE = {
  remote: "bg-[#f0e8ff] text-[#59368f] border-[#c9b8ec]",
  in_person: "bg-[#e5efff] text-[#204b83] border-[#a5c6f2]",
} as const;

type Booked = { no: number; date: string; hour: number; minute?: number | null; minutes?: number | null };

/** 그룹 칸이면 남은 자리 ("그룹 · 3자리 남음"), 1:1 칸이면 빈 문자열 */
const seatsLeft = (s: Slot) => (s.split === 1 && s.capacity > 1 ? `그룹 · ${Math.max(0, s.capacity - s.taken)}자리 남음` : "");

/** 고를 수 있는 시간 버튼: 1:1 나누기 칸은 나눈 시간마다 한 개 */
type Choice = { value: string; label: string; open: boolean; slot: Slot };
/** 이 칸이 이 회차에서 쓰는 방식 (회차가 허용하고 멘토가 그 시간에 연 방식) */
const slotModes = (s: Slot, p: SessionPlan): MeetingMode[] => sessionModes(p).filter((m) => s.modes?.includes(m));
const modesText = (modes: MeetingMode[]) => modes.map((m) => MEETING_MODE_LABEL[m]).join("·");

function choicesOf(s: Slot): Choice[] {
  if (s.split <= 1) return [{ value: `${s.date}|${s.hour}`, label: slotLabel(s.hour), open: s.state === "open", slot: s }];
  const len = 60 / s.split;
  return splitStarts(s.split).map((x) => ({ value: `${s.date}|${s.hour}|${x}`, label: timeLabel(s.hour, x, len), open: s.state === "open" && !s.parts.includes(x), slot: s }));
}
/** 고른 값 → 날짜·시·시작 분·길이 */
function parsePick(raw: string, slots: Slot[]) {
  const [d, h, m] = raw.split("|");
  const slot = slots.find((s) => s.date === d && s.hour === Number(h));
  return { date: d, hour: Number(h), minute: m ? Number(m) : 0, minutes: m && slot ? 60 / slot.split : 60 };
}

/** 정해진 참가자가 본인 이름을 고르고 회차별 시간을 골라 바로 신청하는 화면 */
export function RosterBooking({
  mentor,
  projectId,
  projectName,
  names,
  booked,
  plan,
  slots,
  place,
  initialPerson = null,
}: {
  mentor: string;
  projectId: string;
  projectName: string;
  names: string[];
  booked: Booked[][];
  plan: SessionPlan[];
  slots: Slot[];
  place: string;
  /** 참가 등록·로그인으로 이미 알게 된 본인 (명단 순번) */
  initialPerson?: number | null;
}) {
  const [person, setPerson] = useState<number | null>(initialPerson !== null && names[initialPerson] !== undefined ? initialPerson : null);
  const [picks, setPicks] = useState<Record<number, string>>({});
  // 대면·비대면을 고를 수 있는 회차에서 참가자가 고른 방식
  const [modePick, setModePick] = useState<Record<number, MeetingMode>>({});
  // 대면 장소가 여러 곳이면 회차마다 고른 장소
  // 멘토가 회차 장소를 정했으면 그 한 곳만
  const placesOf = (p: SessionPlan) => {
    // 고른 시간에 멘토가 정한 장소가 있으면 그 장소만
    const raw = picks[p.no];
    const picked = raw ? parsePick(raw, slots) : null;
    const fixed = picked ? slots.find((s) => s.date === picked.date && s.hour === picked.hour)?.place : null;
    return fixed ? [fixed] : sessionPlaces(place, p);
  };
  const [placePick, setPlacePick] = useState<Record<number, string>>({});
  const chosenPlace = (p: SessionPlan) => (placePick[p.no] && placesOf(p).includes(placePick[p.no]) ? placePick[p.no] : placesOf(p)[0] ?? "");
  const [day, setDay] = useState<Record<number, string>>({});
  const [consent, setConsent] = useState(false);
  const [state, action, pending] = useActionState<RosterState, FormData>(rosterBook, {});
  const [, start] = useTransition();

  const bySession = useMemo(() => plan.map((p) => slots.filter((s) => slotFitsSession({ date: s.date, modes: s.state === "open" ? s.modes : sessionModes(p) }, p) || (s.state !== "open" && (!p.from || s.date >= p.from) && (!p.until || s.date <= p.until)))), [plan, slots]);
  /** 고른 칸에서 이 회차가 쓸 수 있는 방식 */
  const modesFor = (p: SessionPlan) => {
    const raw = picks[p.no];
    if (!raw) return sessionModes(p);
    const { date: d, hour: h } = parsePick(raw, slots);
    const slot = slots.find((s) => s.date === d && s.hour === h);
    return sessionModes(p).filter((m) => !slot || slot.modes.includes(m));
  };
  const chosenMode = (p: SessionPlan): MeetingMode => {
    const can = modesFor(p);
    return modePick[p.no] && can.includes(modePick[p.no]) ? modePick[p.no] : can[0] ?? p.mode;
  };
  const mine = person === null ? [] : booked[person] ?? [];
  const todo = plan.filter((p) => !mine.some((b) => b.no === p.no));

  if (state.booked?.length && !state.error) {
    return (
      <section className="rounded-3xl border border-[#cae5d8] bg-white p-6 sm:p-8">
        <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-[#1d6a45]">BOOKED · 신청 완료</p>
        <h2 className="mt-1 text-2xl font-black tracking-tight">{person !== null && names[person]} 대표님, 신청이 완료되었습니다</h2>
        <ul className="mt-4 grid gap-2">
          {state.booked.map((b) => {
            return (
              <li key={b.no} className="flex flex-wrap items-center gap-3 rounded-2xl border border-ink/10 bg-sky-0 px-4 py-3">
                <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-black text-white">{b.no}회차</span>
                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${MODE_TONE[b.mode]}`}>{MEETING_MODE_LABEL[b.mode]}</span>
                <b>{dateLabel(b.date)}</b>
                <span className="font-mono text-sm text-planet-ink">{bookingTimeLabel(b)}</span>
                <Link href={`/mentoring/request/${b.token}`} className="ml-auto text-xs font-bold text-planet-ink underline underline-offset-4">
                  확인 페이지 ↗
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-sm leading-relaxed text-mute">
          확인 페이지 주소를 보관해 두세요. 비대면 접속 링크와 대면 장소는 확인 페이지와 메일로 안내됩니다. 일정 변경이 필요하면 멘토에게 연락해 주세요.
        </p>
      </section>
    );
  }

  const ready = person !== null && Object.keys(picks).length > 0 && consent;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
      className="space-y-4"
    >
      <input type="hidden" name="mentor" value={mentor} />
      <input type="hidden" name="project" value={projectId} />

      {/* 1. 이름 */}
      <section className="rounded-3xl border border-ink/10 bg-white p-4 sm:p-6">
        <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-planet-ink">STEP 01 · 본인 이름 선택</p>
        <h2 className="mt-1 text-xl font-black tracking-tight">{projectName} 참가자 명단에서 본인 이름에 체크해 주세요</h2>
        {names.length === 0 && <p className="mt-3 rounded-2xl bg-sky-0 px-4 py-3 text-sm text-mute">아직 등록한 참가자가 없습니다. 위에서 참가 등록을 먼저 해 주세요.</p>}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {names.map((n, i) => {
            const on = person === i;
            const doneCount = booked[i]?.length ?? 0;
            return (
              <label
                key={`${n}-${i}`}
                className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3 py-3 transition-colors ${on ? "border-ink bg-ink text-white" : "border-ink/10 bg-white hover:border-planet-ink"}`}
              >
                <input
                  type="radio"
                  name="person"
                  value={i}
                  checked={on}
                  onChange={() => {
                    setPerson(i);
                    setPicks({});
                  }}
                  className="sr-only"
                />
                <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-md border-2 text-xs font-black ${on ? "border-white bg-white text-ink" : "border-ink/25"}`}>
                  {on ? "✓" : ""}
                </span>
                <span className="min-w-0">
                  <b className="block truncate">{n}</b>
                  <span className={`text-[11px] font-semibold ${on ? "text-planet-soft" : "text-mute"}`}>
                    {doneCount >= plan.length ? "모두 신청함" : doneCount ? `${doneCount}/${plan.length}회 신청함` : "미신청"}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {/* 2. 회차별 시간 */}
      {person !== null && (
        <section className="rounded-3xl border border-ink/10 bg-white p-4 sm:p-6">
          <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-planet-ink">STEP 02 · 회차별 시간 선택</p>
          <h2 className="mt-1 text-xl font-black tracking-tight">{names[person]} 대표님, 원하는 시간을 골라 주세요</h2>
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {plan.map((p, k) => {
              const already = mine.find((b) => b.no === p.no);
              const list = bySession[k];
              const dates = [...new Set(list.map((s) => s.date))].sort();
              const activeDay = day[p.no] && dates.includes(day[p.no]) ? day[p.no] : dates.find((d) => list.some((s) => s.date === d && s.state === "open")) ?? dates[0];
              const hours = list.filter((s) => s.date === activeDay);
              // 시간마다 장소가 정해져 있으면 회차 머리에는 그 장소들을 보여 준다
              const inPersonOpen = list.filter((s) => s.state === "open" && slotModes(s, p).includes("in_person"));
              const fixedPlaces = inPersonOpen.length && inPersonOpen.every((s) => s.place) ? [...new Set(inPersonOpen.map((s) => s.place as string))] : [];
              const mixed = sessionModes(p).length > 1;
              return (
                <div key={p.no} className="overflow-hidden rounded-2xl border border-ink/10">
                  <div className="flex flex-wrap items-center gap-2 bg-sky-0 px-4 py-3">
                    <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-black text-white">{p.no}회차</span>
                    {sessionModes(p).map((m) => (
                      <span key={m} className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${MODE_TONE[m]}`}>{MEETING_MODE_LABEL[m]}</span>
                    ))}
                    {sessionModes(p).length > 1 && <span className="text-[11px] font-bold text-mute">중 선택</span>}
                    <span className="font-mono text-[11px] font-semibold text-mute">{periodLabel(p)}</span>
                    <p className="w-full text-sm font-bold">{p.title}</p>
                    {p.note && <p className="w-full whitespace-pre-line rounded-lg bg-[#fff6df] px-2.5 py-1.5 text-xs font-semibold text-[#6b4a0c]">📌 {p.note}</p>}
                    {mixed && <p className="w-full text-xs text-mute">시간마다 대면·비대면이 정해져 있습니다. 시간 아래 표시를 확인하세요.</p>}
                    {fixedPlaces.length > 0 ? (
                      <p className="w-full text-xs text-mute">대면 장소: {fixedPlaces.join(" / ")}{fixedPlaces.length > 1 ? " (시간마다 다름)" : ""}</p>
                    ) : (
                      sessionModes(p).includes("in_person") && placesOf(p).length > 0 && <p className="w-full text-xs text-mute">대면 장소: {placesOf(p).length > 1 ? `${placesOf(p).length}곳 중 선택` : placesOf(p)[0]}</p>
                    )}
                  </div>
                  <div className="p-4">
                    {already ? (
                      <p className="rounded-xl border border-[#cae5d8] bg-[#edf8f1] px-3 py-2.5 text-sm font-bold text-[#1d6a45]">
                        신청 완료 · {dateLabel(already.date)} {bookingTimeLabel(already)}
                      </p>
                    ) : !dates.length ? (
                      <p className="text-sm text-mute">아직 열린 시간이 없습니다. 멘토가 시간을 열면 이곳에 표시됩니다.</p>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {dates.map((d) => {
                            const open = list.filter((s) => s.date === d).flatMap(choicesOf).filter((c) => c.open).length;
                            const on = d === activeDay;
                            // 그날 열린 시간의 방식 (한 가지뿐이면 날짜에 붙인다)
                            const dayModes = sessionModes(p).filter((m) => list.some((s) => s.date === d && s.state === "open" && slotModes(s, p).includes(m)));
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() => setDay((x) => ({ ...x, [p.no]: d }))}
                                className={`rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                                  on ? "bg-ink text-white" : open ? "bg-gradient-to-br from-[#3a74e0] to-[#5a63e6] text-white hover:brightness-110" : "bg-sky-1 text-mute"
                                }`}
                              >
                                {shortDate(d)}{mixed && dayModes.length === 1 ? ` ${MEETING_MODE_LABEL[dayModes[0]]}` : ""} <span className="opacity-80">{open ? `${open}칸` : "마감"}</span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {hours.flatMap(choicesOf).map(({ value, label, open: can, slot: s }) => {
                            const on = picks[p.no] === value;
                            return (
                              <button
                                key={value}
                                type="button"
                                disabled={!can}
                                onClick={() => setPicks((x) => (on ? Object.fromEntries(Object.entries(x).filter(([key]) => Number(key) !== p.no)) : { ...x, [p.no]: value }))}
                                className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                                  on ? "border-ink bg-ink text-white" : can ? "border-planet/35 bg-white hover:border-planet-ink hover:bg-sky-0" : "cursor-not-allowed border-ink/5 bg-sky-0 text-mute/60"
                                }`}
                              >
                                <span className="block font-mono text-xs font-semibold">{label}</span>
                                <span className="text-[11px] font-bold">{on ? "선택됨" : can ? "신청 가능" : "마감"}</span>
                                {seatsLeft(s) && <span className={`ml-1 text-[10px] font-bold ${on ? "text-planet-soft" : "text-planet-ink"}`}>· {seatsLeft(s)}</span>}
                                {slotModes(s, p).length > 0 && (
                                  <span className={`mt-0.5 block truncate text-[10px] font-bold ${on ? "text-white/85" : slotModes(s, p).length > 1 ? "text-mute" : slotModes(s, p)[0] === "remote" ? "text-[#59368f]" : "text-[#204b83]"}`}>
                                    {modesText(slotModes(s, p))}{slotModes(s, p).includes("in_person") && s.place ? ` · ${s.place}` : ""}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {picks[p.no] && <input type="hidden" name={`slot_${p.no}`} value={picks[p.no]} />}
                        {picks[p.no] && modesFor(p).length > 1 && (
                          <fieldset className="mt-3 rounded-xl border border-ink/10 bg-sky-0 px-3 py-2.5">
                            <legend className="px-1 text-xs font-black">이 회차 진행 방식</legend>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {modesFor(p).map((m) => {
                                const sel = chosenMode(p) === m;
                                return (
                                  <button
                                    key={m}
                                    type="button"
                                    aria-pressed={sel}
                                    onClick={() => setModePick((x) => ({ ...x, [p.no]: m }))}
                                    className={`min-h-9 rounded-full border px-3.5 text-xs font-extrabold transition-colors ${sel ? "border-ink bg-ink text-white" : `${MODE_TONE[m]} hover:brightness-95`}`}
                                  >
                                    {sel ? "✓ " : ""}{MEETING_MODE_LABEL[m]}
                                  </button>
                                );
                              })}
                            </div>
                          </fieldset>
                        )}
                        {picks[p.no] && <input type="hidden" name={`mode_${p.no}`} value={chosenMode(p)} />}
                        {picks[p.no] && chosenMode(p) === "in_person" && placesOf(p).length > 1 && (
                          <fieldset className="mt-3 rounded-xl border border-ink/10 bg-sky-0 px-3 py-2.5">
                            <legend className="px-1 text-xs font-black">대면 장소</legend>
                            <div className="mt-1 grid gap-1.5">
                              {placesOf(p).map((x) => {
                                const sel = chosenPlace(p) === x;
                                return (
                                  <button
                                    key={x}
                                    type="button"
                                    aria-pressed={sel}
                                    onClick={() => setPlacePick((v) => ({ ...v, [p.no]: x }))}
                                    className={`min-h-10 rounded-lg border px-3 py-2 text-left text-xs font-bold transition-colors ${sel ? "border-ink bg-ink text-white" : "border-ink/10 bg-white hover:border-planet-ink"}`}
                                  >
                                    {sel ? "✓ " : ""}{x}
                                  </button>
                                );
                              })}
                            </div>
                          </fieldset>
                        )}
                        {picks[p.no] && chosenMode(p) === "in_person" && placesOf(p).length > 0 && <input type="hidden" name={`place_${p.no}`} value={chosenPlace(p)} />}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {todo.length === 0 && <p className="mt-3 text-sm font-semibold text-[#1d6a45]">모든 회차를 신청했습니다.</p>}
        </section>
      )}

      {/* 3. 신청 */}
      {person !== null && todo.length > 0 && (
        <section className="rounded-3xl border border-ink/10 bg-white p-4 sm:p-6">
          <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-planet-ink">STEP 03 · 신청 완료</p>
          {Object.keys(picks).length > 0 ? (
            <ul className="mt-3 grid gap-1.5 text-sm">
              {plan
                .filter((p) => picks[p.no])
                .map((p) => {
                  const picked = parsePick(picks[p.no], slots);
                  return (
                    <li key={p.no} className="rounded-xl bg-gradient-to-br from-[#3a74e0] to-[#5a63e6] px-3.5 py-2.5 font-bold text-white">
                      {p.no}회차 · {MEETING_MODE_LABEL[chosenMode(p)]} · {dateLabel(picked.date)} {bookingTimeLabel(picked)}
                      {chosenMode(p) === "in_person" && chosenPlace(p) && <span className="block text-xs font-semibold opacity-85">장소: {chosenPlace(p)}</span>}
                    </li>
                  );
                })}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-mute">위에서 회차별 시간을 골라 주세요. 한 회차만 먼저 신청해도 됩니다.</p>
          )}
          <label className="mt-4 flex items-start gap-2.5 text-xs leading-relaxed text-mute">
            <input type="checkbox" name="consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-planet-ink" />
            <span>멘토링 일정 조율과 진행 안내를 위해 참가자 명단의 이름, 연락처, 이메일을 이용하는 데 동의합니다. 멘토링 종료 후 1년이 지나면 파기합니다.</span>
          </label>
          {state.error && (
            <p role="alert" className="mt-3 rounded-xl bg-[#fdecec] px-3 py-2 text-sm font-semibold text-[#b33d3d]">
              {state.error}
            </p>
          )}
          <button
            type="submit"
            disabled={!ready || pending}
            className="mt-4 w-full rounded-xl bg-planet-ink px-4 py-3.5 text-sm font-bold text-white transition-colors hover:bg-ink disabled:opacity-50"
          >
            {pending ? "신청하는 중…" : "신청 완료하기"}
          </button>
          <p className="mt-2 text-center text-xs text-mute">신청하면 바로 확정됩니다.</p>
        </section>
      )}
    </form>
  );
}
