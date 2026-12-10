"use client";

import { MAX_SLOT_CAPACITY, MEETING_MODES, MEETING_MODE_LABEL, SPLIT_CHOICES, slotLabel, type MeetingMode } from "@/lib/mentoring/config";
import { MEETING_MODE_COLORS } from "../MeetingModeBadge";

export function MeetingModeCheckboxes({ hour, modes, disabled, onChange }: {
  hour: number; modes: MeetingMode[]; disabled: boolean; onChange: (mode: MeetingMode, enabled: boolean) => void;
}) {
  return (
    <fieldset disabled={disabled} className="mt-1.5 min-w-0 disabled:opacity-50">
      <legend className="sr-only">{slotLabel(hour)} 멘토링 방식</legend>
      <div className="flex flex-wrap gap-1">
        {MEETING_MODES.map((mode) => {
          const checked = modes.includes(mode);
          return (
            <label key={mode} className={`inline-flex min-h-6 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-md border px-1 text-[11px] font-bold ${checked ? MEETING_MODE_COLORS[mode] : "border-ink/10 bg-white text-mute"}`}>
              <input type="checkbox" checked={checked} onChange={(event) => onChange(mode, event.target.checked)} className={`size-3 shrink-0 ${mode === "in_person" ? "accent-[#204b83]" : "accent-[#59368f]"}`} />
              {MEETING_MODE_LABEL[mode]}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** 진행 방식: 1:1 한 시간 · 1:1 나누기(30분×2 · 20분×3 · 15분×4) · 그룹(같은 시간에 여러 명, 2~10명) */
export type SlotFormat = { capacity: number; split: number };
const FORMAT_GROUP = "#b7831f";

export function SlotFormatField({ hour, format, disabled, onChange }: {
  hour: number; format: SlotFormat; disabled: boolean; onChange: (format: SlotFormat) => void;
}) {
  const value = format.split > 1 ? `s${format.split}` : format.capacity > 1 ? `g${format.capacity}` : "one";
  const tone = format.split > 1 ? "border-[#9fc7ec] bg-[#eaf4ff] text-[#1f4f86]" : format.capacity > 1 ? "border-[#e0b04c]/60 bg-[#fff6df] text-[#7a5410]" : "border-ink/10 bg-white text-mute";
  return (
    <label className={`mt-1 flex min-w-0 items-center gap-1 rounded-md border px-1 py-0.5 text-[11px] font-bold ${tone} ${disabled ? "opacity-50" : ""}`}>
      <span className="shrink-0">진행</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const v = event.target.value;
          onChange(v.startsWith("s") ? { capacity: 1, split: Number(v.slice(1)) } : v.startsWith("g") ? { capacity: Number(v.slice(1)), split: 1 } : { capacity: 1, split: 1 });
        }}
        aria-label={`${slotLabel(hour)} 진행 방식`}
        className="min-h-6 min-w-0 flex-1 rounded border border-current/20 bg-white px-0.5 text-[11px] font-bold text-ink"
        style={{ accentColor: FORMAT_GROUP }}
      >
        <option value="one">1:1 · 1시간</option>
        <optgroup label="1:1 · 시간 나누기">
          {SPLIT_CHOICES.map((n) => <option key={n} value={`s${n}`}>1:1 · {60 / n}분씩 {n}명</option>)}
        </optgroup>
        <optgroup label="그룹 · 같은 시간에 함께">
          {Array.from({ length: MAX_SLOT_CAPACITY - 1 }, (_, i) => i + 2).map((n) => <option key={n} value={`g${n}`}>그룹 · 최대 {n}명</option>)}
        </optgroup>
      </select>
    </label>
  );
}

/** 진행 방식 짧은 이름 (칸 아래 표시용) */
export const slotFormatLabel = (format: SlotFormat) => (format.split > 1 ? `1:1 ${60 / format.split}분×${format.split}` : format.capacity > 1 ? `그룹 ${format.capacity}명` : "1:1");
