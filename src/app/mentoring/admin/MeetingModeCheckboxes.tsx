"use client";

import { useOptimistic, useState, useTransition } from "react";
import { MEETING_MODES, MEETING_MODE_LABEL, slotLabel, type MeetingMode } from "@/lib/mentoring/config";
import { MEETING_MODE_COLORS } from "../MeetingModeBadge";
import { toggleMeetingMode } from "../actions";

export function MeetingModeCheckboxes({ mentor, date, hour, modes }: { mentor: string; date: string; hour: number; modes: MeetingMode[] }) {
  const [selected, setSelected] = useOptimistic(modes, (current, change: { mode: MeetingMode; enabled: boolean }) =>
    MEETING_MODES.filter((option) => option === change.mode ? change.enabled : current.includes(option)));
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function changeMode(mode: MeetingMode, enabled: boolean) {
    setError("");
    startTransition(async () => {
      setSelected({ mode, enabled });
      const form = new FormData();
      form.set("mentor", mentor);
      form.set("date", date);
      form.set("hour", String(hour));
      form.set("mode", mode);
      form.set("enabled", enabled ? "1" : "0");
      try {
        const state = await toggleMeetingMode(form);
        setError(state.error ?? "");
      } catch {
        setError("저장하지 못했습니다. 다시 시도해 주세요.");
      }
    });
  }

  return (
    <fieldset disabled={pending} className="mt-1.5 min-w-0">
      <legend className="sr-only">{slotLabel(hour)} 멘토링 방식</legend>
      <div className="flex flex-wrap gap-1">
        {MEETING_MODES.map((mode) => {
          const checked = selected.includes(mode);
          return (
            <label key={mode} className={`inline-flex min-h-6 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-md border px-1 text-[11px] font-bold ${checked ? MEETING_MODE_COLORS[mode] : "border-ink/10 bg-white text-mute"}`}>
              <input type="checkbox" checked={checked} onChange={(event) => changeMode(mode, event.target.checked)} className={`size-3 shrink-0 ${mode === "in_person" ? "accent-[#204b83]" : "accent-[#59368f]"}`} />
              {MEETING_MODE_LABEL[mode]}
            </label>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-1 text-[11px] leading-snug text-[#9a3030]">{error}</p>}
    </fieldset>
  );
}
