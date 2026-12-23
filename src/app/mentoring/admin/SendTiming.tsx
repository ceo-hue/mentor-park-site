"use client";

/**
 * 메일 보내는 곳마다 붙는 '지금 보내기 / 예약 발송'.
 * 값: ""(지금) 또는 "YYYY-MM-DDTHH:MM"(한국 시간). name을 주면 폼에 hidden으로 함께 간다.
 */
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const kstNow = () => new Date(Date.now() + 9 * 3_600_000);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const plusDays = (n: number) => ymd(new Date(kstNow().getTime() + n * 86_400_000));
/** 다음 월요일 (오늘이 월요일이면 다음 주) */
const nextMonday = () => {
  const dow = kstNow().getUTCDay();
  return plusDays(((8 - dow) % 7) || 7);
};
const TIMES = Array.from({ length: 34 }, (_, i) => {
  const h = 6 + Math.floor(i / 2);
  return `${String(h).padStart(2, "0")}:${i % 2 ? "30" : "00"}`;
});
const timeLabel = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시${m ? ` ${m}분` : ""}`;
};
/** "12. 10.(수) 오전 9시" */
export function scheduleLabel(v: string) {
  const [date, time] = v.split("T");
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}. ${d.getUTCDate()}.(${DOW[d.getUTCDay()]}) ${timeLabel(time)}`;
}
/** 보내기 단추 글자 */
export const sendButtonLabel = (v: string, now: string) => (v ? `${scheduleLabel(v)} 예약` : now);

const chip = (on: boolean) =>
  `rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${on ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white text-mute hover:border-planet-ink hover:text-ink"}`;
const CELL = "rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-planet-ink";

/** 예약을 켰을 때 날짜·시각 고르는 줄 (꺼져 있으면 아무것도 안 보인다) */
export function ScheduleFields({ value, onChange, disabled = false }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  if (!value) return null;
  const [date, time] = value.split("T");
  const quick: [string, string][] = [
    ["내일 오전 9시", `${plusDays(1)}T09:00`],
    ["모레 오전 9시", `${plusDays(2)}T09:00`],
    ["다음 주 월요일 9시", `${nextMonday()}T09:00`],
  ];
  return (
    <fieldset disabled={disabled} className="grid gap-2 rounded-xl border border-planet-ink/20 bg-sky-0/60 p-2.5">
      <legend className="sr-only">예약 보낼 때</legend>
      <p className="text-xs font-semibold text-planet-ink">⏰ {scheduleLabel(value)}에 자동으로 보냅니다</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <input type="date" aria-label="보낼 날짜" value={date} min={plusDays(0)} max={plusDays(180)} onChange={(e) => e.target.value && onChange(`${e.target.value}T${time || "09:00"}`)} className={CELL} />
        <select aria-label="보낼 시각" value={time} onChange={(e) => onChange(`${date}T${e.target.value}`)} className={CELL}>
          {!TIMES.includes(time) && <option value={time}>{time}</option>}
          {TIMES.map((t) => (
            <option key={t} value={t}>
              {timeLabel(t)}
            </option>
          ))}
        </select>
        {quick.map(([label, v]) => (
          <button key={label} type="button" onClick={() => onChange(v)} className="rounded-full px-2 py-1 text-[11px] font-bold text-planet-ink hover:bg-sky-1">
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * 보내기 단추 줄 끝에 붙는 '⏰ 예약 발송'. 누르면 예약이 켜지고(아래에 날짜·시각 줄), 다시 누르면 꺼져 지금 보내기가 된다.
 * shape: 옆 단추들과 같은 크기·모서리 (색은 여기서 정한다)
 */
export function ScheduleToggle({ value, onChange, disabled = false, shape }: { value: string; onChange: (v: string) => void; disabled?: boolean; shape: string }) {
  const on = Boolean(value);
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={on}
      data-fx="moon"
      title={on ? "다시 누르면 예약을 끄고 바로 보냅니다" : "보낼 날짜와 시각을 정합니다"}
      onClick={() => onChange(on ? "" : `${plusDays(1)}T09:00`)}
      className={`${shape} border transition-colors disabled:opacity-50 ${on ? "border-planet-ink bg-sky-1 text-planet-ink" : "border-ink/15 bg-white text-ink hover:border-planet-ink hover:text-planet-ink"}`}
    >
      <span aria-hidden="true">⏰</span>&nbsp;예약 발송
    </button>
  );
}

/** 지금/예약 두 단추 + 날짜 줄을 한 묶음으로 (보내기 단추가 따로 없는 곳: 예약 메일 시각 바꾸기 등) */
export function SendTiming({ value, onChange, name, disabled = false, compact = false }: { value: string; onChange: (v: string) => void; name?: string; disabled?: boolean; compact?: boolean }) {
  const [date, time] = value ? value.split("T") : ["", ""];
  const quick: [string, string][] = [
    ["내일 오전 9시", `${plusDays(1)}T09:00`],
    ["모레 오전 9시", `${plusDays(2)}T09:00`],
    ["다음 주 월요일 9시", `${nextMonday()}T09:00`],
  ];
  return (
    <fieldset disabled={disabled} className={`grid gap-2 ${compact ? "" : "rounded-xl border border-ink/10 bg-sky-0/60 p-2.5"}`}>
      <legend className="sr-only">보낼 때</legend>
      {name && <input type="hidden" name={name} value={value} />}
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={chip(!value)} aria-pressed={!value} onClick={() => onChange("")}>
          지금 보내기
        </button>
        <button type="button" className={chip(Boolean(value))} aria-pressed={Boolean(value)} data-fx="moon" onClick={() => !value && onChange(`${plusDays(1)}T09:00`)}>
          ⏰ 예약 발송
        </button>
        {value && <span className="text-xs font-semibold text-planet-ink">{scheduleLabel(value)}에 자동으로 보냅니다</span>}
      </div>
      {value && (
        <div className="flex flex-wrap items-center gap-1.5">
          <input type="date" aria-label="보낼 날짜" value={date} min={plusDays(0)} max={plusDays(180)} onChange={(e) => e.target.value && onChange(`${e.target.value}T${time || "09:00"}`)} className={CELL} />
          <select aria-label="보낼 시각" value={time} onChange={(e) => onChange(`${date}T${e.target.value}`)} className={CELL}>
            {!TIMES.includes(time) && <option value={time}>{time}</option>}
            {TIMES.map((t) => (
              <option key={t} value={t}>
                {timeLabel(t)}
              </option>
            ))}
          </select>
          {quick.map(([label, v]) => (
            <button key={label} type="button" onClick={() => onChange(v)} className="rounded-full px-2 py-1 text-[11px] font-bold text-planet-ink hover:bg-sky-1">
              {label}
            </button>
          ))}
        </div>
      )}
    </fieldset>
  );
}
