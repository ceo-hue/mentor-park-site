"use client";

import { useActionState, useMemo, useState } from "react";
import { requestBooking, type FormState } from "./actions";
import { SLOT_HOURS, dateLabel, slotLabel, type Slot } from "@/lib/mentoring/config";

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const STATE_LABEL = { open: "신청 가능", pending: "신청 중", booked: "예약 완료" } as const;

export function BookingPanel({ mentor, mentorName, slots }: { mentor: string; mentorName: string; slots: Slot[] }) {
  // 날짜별 칸
  const byDate = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of slots) m.set(s.date, [...(m.get(s.date) ?? []), s]);
    return m;
  }, [slots]);
  const months = useMemo(() => Array.from(new Set(slots.map((s) => s.date.slice(0, 7)))).sort(), [slots]);
  const firstOpenDate = slots.find((s) => s.state === "open")?.date ?? slots[0]?.date ?? null;

  const [month, setMonth] = useState(firstOpenDate?.slice(0, 7) ?? months[0] ?? "");
  const [date, setDate] = useState<string | null>(firstOpenDate);
  const [hour, setHour] = useState<number | null>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(requestBooking, {});

  if (!months.length) {
    return (
      <div className="motion-surface p-8 text-center">
        <p className="text-lg font-black">지금은 {mentorName} 멘토의 열린 일정이 없습니다</p>
        <p className="mt-2 text-sm text-mute">새 일정이 열리면 이 페이지에 표시됩니다.</p>
      </div>
    );
  }

  const [y, m] = month.split("-").map(Number);
  const firstDow = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  const daySlots = date ? (byDate.get(date) ?? []) : [];

  return (
    <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
      {/* 달력 */}
      <div className="motion-surface p-5 md:p-6">
        <div className="flex items-center justify-between">
          <p className="font-display text-3xl leading-none text-planet">
            {y}. {String(m).padStart(2, "0")}
          </p>
          {months.length > 1 && (
            <div className="flex gap-1.5">
              {months.map((mo) => (
                <button
                  key={mo}
                  type="button"
                  onClick={() => setMonth(mo)}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${mo === month ? "bg-ink text-white" : "border border-ink/15 bg-white text-mute"}`}
                >
                  {Number(mo.slice(5))}월
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center font-mono text-[11px] text-mute">
          {DOW.map((d, i) => (
            <div key={d} className={i === 0 ? "text-[#c95b5b]" : i === 6 ? "text-[#4a6fb5]" : ""}>
              {d}
            </div>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstDow }, (_, i) => (
            <div key={`e${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const d = `${month}-${String(i + 1).padStart(2, "0")}`;
            const s = byDate.get(d);
            const open = s?.filter((x) => x.state === "open").length ?? 0;
            const selected = d === date;
            if (!s)
              return (
                <div key={d} className="grid h-14 place-items-start rounded-xl bg-white/60 p-1.5 font-mono text-xs text-mute/60">
                  {i + 1}
                </div>
              );
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDate(d);
                  setHour(null);
                }}
                className={`relative h-14 rounded-xl p-1.5 text-left transition ${
                  selected
                    ? "bg-ink text-white shadow-lg"
                    : open
                      ? "bg-gradient-to-br from-[#3a74e0] to-[#5a63e6] text-white shadow-[0_8px_16px_-10px_rgba(58,116,224,0.9)] hover:brightness-110"
                      : "bg-sky-1 text-mute"
                }`}
              >
                <span className="font-mono text-xs font-semibold">{i + 1}</span>
                <span className="absolute bottom-1.5 left-1.5 text-[10px] font-bold opacity-90">{open ? `${open}칸` : "마감"}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-4 text-xs text-mute">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#3a74e0]" /> 신청 가능한 날
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-sky-1" /> 모두 신청됨
          </span>
          <span>하루 4칸 · 14:00 ~ 18:00 · 1시간 단위</span>
        </p>
      </div>

      {/* 시간과 신청서 */}
      <div className="motion-surface p-5 md:p-6">
        {date ? (
          <>
            <p className="motion-kicker">시간 선택</p>
            <p className="mt-1 text-xl font-black">{dateLabel(date)}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {SLOT_HOURS.map((h) => {
                const s = daySlots.find((x) => x.hour === h);
                const st = s?.state;
                const can = st === "open";
                const on = hour === h;
                return (
                  <button
                    key={h}
                    type="button"
                    disabled={!can}
                    onClick={() => setHour(h)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      on ? "border-ink bg-ink text-white" : can ? "border-planet/40 bg-white hover:border-planet-ink" : "border-ink/5 bg-sky-1/70 text-mute/70"
                    }`}
                  >
                    <span className="block font-mono text-sm font-semibold">{slotLabel(h)}</span>
                    <span className={`text-[11px] font-bold ${on ? "text-planet-soft" : can ? "text-planet-ink" : ""}`}>{st ? STATE_LABEL[st] : "운영 안 함"}</span>
                  </button>
                );
              })}
            </div>

            {hour !== null && (
              <form action={action} className="mt-5 space-y-3 border-t border-ink/10 pt-5">
                <input type="hidden" name="mentor" value={mentor} />
                <input type="hidden" name="date" value={date} />
                <input type="hidden" name="hour" value={hour} />
                {/* 자동 입력 방지 (사람에게는 보이지 않음) */}
                <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
                <p className="motion-kicker">매칭 신청서</p>
                <p className="text-sm font-bold text-planet-ink">
                  {mentorName} 멘토 · {dateLabel(date)} · {slotLabel(hour)}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field name="name" label="이름" required autoComplete="name" />
                  <Field name="org" label="소속 (회사·팀)" required autoComplete="organization" />
                  <Field name="email" label="이메일" type="email" required autoComplete="email" />
                  <Field name="phone" label="연락처" type="tel" required autoComplete="tel" placeholder="010-0000-0000" />
                </div>
                <label className="block">
                  <span className="text-xs font-bold text-mute">신청 내용</span>
                  <textarea
                    name="message"
                    rows={4}
                    maxLength={2000}
                    placeholder="사업 소개, 현재 단계, 멘토링에서 다루고 싶은 내용 (예: IR 덱 5장 피드백)"
                    className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink"
                  />
                </label>
                <label className="flex items-start gap-2 text-xs text-mute">
                  <input type="checkbox" name="consent" required className="mt-0.5" />
                  <span>
                    멘토링 일정 조율과 진행 안내를 위해 이름, 소속, 이메일, 연락처, 신청 내용을 수집·이용하는 데 동의합니다. 멘토링 종료 후 1년이 지나면 파기합니다.
                  </span>
                </label>
                {state.error && <p className="rounded-xl bg-[#fdecec] px-3 py-2 text-sm font-semibold text-[#b33d3d]">{state.error}</p>}
                <button
                  type="submit"
                  disabled={pending}
                  className="w-full rounded-full bg-ink py-3 text-sm font-bold text-white transition-colors hover:bg-planet-ink disabled:opacity-60"
                >
                  {pending ? "신청하는 중…" : "매칭 신청하기 →"}
                </button>
                <p className="text-center text-[11px] text-mute">멘토가 확정하면 예약이 완료되고 메일로 알려 드립니다.</p>
              </form>
            )}
            {hour === null && <p className="mt-5 text-sm text-mute">신청할 시간을 선택하면 신청서가 열립니다.</p>}
          </>
        ) : (
          <p className="text-sm text-mute">달력에서 날짜를 선택해 주세요.</p>
        )}
      </div>
    </div>
  );
}

function Field({ name, label, ...rest }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-mute">
        {label}
        {rest.required && <span className="text-planet-ink"> *</span>}
      </span>
      <input
        name={name}
        maxLength={120}
        {...rest}
        className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink"
      />
    </label>
  );
}
