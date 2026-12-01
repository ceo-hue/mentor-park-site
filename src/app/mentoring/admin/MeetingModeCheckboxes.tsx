"use client";

import { MEETING_MODES, MEETING_MODE_LABEL, slotLabel, type MeetingMode } from "@/lib/mentoring/config";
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
