"use client";

import { MAX_SLOT_CAPACITY, MEETING_MODES, MEETING_MODE_LABEL, slotLabel, type MeetingMode } from "@/lib/mentoring/config";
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

/** 동시 신청: 체크하면 이 시간에 여러 명(2~10명)이 함께 신청할 수 있다. 체크를 풀면 1:1 */
export function SlotCapacityField({ hour, capacity, disabled, onChange }: {
  hour: number; capacity: number; disabled: boolean; onChange: (capacity: number) => void;
}) {
  const group = capacity > 1;
  return (
    <fieldset disabled={disabled} className="mt-1 min-w-0 disabled:opacity-50">
      <legend className="sr-only">{slotLabel(hour)} 동시 신청 인원</legend>
      <div className={`flex flex-wrap items-center gap-1 rounded-md border px-1 py-0.5 text-[11px] font-bold ${group ? "border-[#e0b04c]/60 bg-[#fff6df] text-[#7a5410]" : "border-ink/10 bg-white text-mute"}`}>
        <label className="inline-flex min-h-6 cursor-pointer items-center gap-0.5 whitespace-nowrap">
          <input type="checkbox" checked={group} onChange={(event) => onChange(event.target.checked ? MAX_SLOT_CAPACITY : 1)} className="size-3 shrink-0 accent-[#b7831f]" />
          동시 신청
        </label>
        {group && (
          <select
            value={capacity}
            onChange={(event) => onChange(Number(event.target.value))}
            aria-label={`${slotLabel(hour)} 최대 인원`}
            className="min-h-6 rounded border border-[#e0b04c]/60 bg-white px-0.5 text-[11px] font-bold tabular-nums"
          >
            {Array.from({ length: MAX_SLOT_CAPACITY - 1 }, (_, i) => i + 2).map((n) => (
              <option key={n} value={n}>최대 {n}명</option>
            ))}
          </select>
        )}
      </div>
    </fieldset>
  );
}
