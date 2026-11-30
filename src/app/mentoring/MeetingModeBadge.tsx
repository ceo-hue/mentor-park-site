import { meetingModeLabel, type MeetingMode } from "@/lib/mentoring/config";

export const MEETING_MODE_COLORS: Record<MeetingMode, string> = {
  in_person: "border-[#a5c6f2] bg-[#e5efff] text-[#204b83]",
  remote: "border-[#c9b8ec] bg-[#f0e8ff] text-[#59368f]",
};

export function MeetingModeBadge({ mode }: { mode: MeetingMode | null }) {
  return (
    <span className={`inline-flex w-fit items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold ${mode ? MEETING_MODE_COLORS[mode] : "border-ink/10 bg-sky-0 text-mute"}`}>
      {meetingModeLabel(mode)}
    </span>
  );
}
