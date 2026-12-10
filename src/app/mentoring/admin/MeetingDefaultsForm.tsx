"use client";

import { useActionState, useState } from "react";
import { MAX_MEETING_PLACES, meetingPlaces, type MeetingDefaults } from "@/lib/mentoring/config";
import { MEETING_MODE_COLORS } from "../MeetingModeBadge";
import { saveMeetingDefaults } from "../booking-actions";
import type { FormState } from "@/lib/mentoring/form";

const INPUT = "mt-1.5 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-base outline-none focus:border-planet-ink";

/** 멘토 관리: 대면 장소 · 비대면 접속 링크 등록 */
export function MeetingDefaultsForm({ mentor, defaults }: { mentor: string; defaults: MeetingDefaults }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveMeetingDefaults, {});
  // 저장에 실패해도 입력한 값이 지워지지 않도록 직접 들고 있는다
  const [places, setPlaces] = useState(() => {
    const list = meetingPlaces(defaults.place);
    return list.length ? list : [""];
  });
  const setPlace = (i: number, value: string) => setPlaces((x) => x.map((p, j) => (j === i ? value : p)));
  const [link, setLink] = useState(defaults.link);

  return (
    <form action={action} className="mt-4 space-y-3">
      <input type="hidden" name="mentor" value={mentor} />
      <div className="grid gap-3">
        <fieldset className="block rounded-2xl border border-ink/10 bg-white p-3.5">
          <legend className="sr-only">대면 장소</legend>
          <span className="flex items-center gap-2 text-sm font-bold">
            <span className={`rounded-full border px-2 py-0.5 text-[11px] ${MEETING_MODE_COLORS.in_person}`}>대면</span>
            만날 장소
            <span className="text-xs font-semibold text-mute">최대 {MAX_MEETING_PLACES}곳</span>
          </span>
          <ol className="mt-1.5 space-y-2">
            {places.map((p, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-5 shrink-0 text-center font-mono text-xs font-bold text-mute">{i + 1}</span>
                <input
                  name="place"
                  maxLength={300}
                  value={p}
                  onChange={(e) => setPlace(i, e.target.value)}
                  placeholder={i === 0 ? "예: 서울 성북구 ○○로 12, 3층 회의실" : "예: 의정부 ○○센터 2층 상담실"}
                  aria-label={`대면 장소 ${i + 1}`}
                  className={INPUT.replace("mt-1.5 ", "")}
                />
                {places.length > 1 && (
                  <button type="button" onClick={() => setPlaces((x) => x.filter((_, j) => j !== i))} aria-label={`대면 장소 ${i + 1} 지우기`} className="grid size-9 shrink-0 place-items-center rounded-full border border-ink/10 text-mute hover:border-[#b33d3d]/40 hover:text-[#b33d3d]">
                    ×
                  </button>
                )}
              </li>
            ))}
          </ol>
          {places.length < MAX_MEETING_PLACES && (
            <button type="button" onClick={() => setPlaces((x) => [...x, ""])} className="mt-2 ml-7 rounded-full border border-dashed border-planet-ink/40 px-3 py-1.5 text-xs font-bold text-planet-ink hover:bg-sky-0">
              + 장소 추가
            </button>
          )}
          <span className="mt-1.5 block text-xs text-mute">두 곳 이상이면 멘티가 대면으로 신청할 때 장소를 고릅니다. 확정 메일에 지도 링크와 함께 갑니다.</span>
        </fieldset>
        <label className="block rounded-2xl border border-ink/10 bg-white p-3.5">
          <span className="flex items-center gap-2 text-sm font-bold">
            <span className={`rounded-full border px-2 py-0.5 text-[11px] ${MEETING_MODE_COLORS.remote}`}>비대면</span>
            접속 링크
          </span>
          <input name="link" type="url" maxLength={500} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://zoom.us/j/… 또는 https://meet.google.com/…" className={INPUT} />
          <span className="mt-1.5 block text-xs text-mute">확정된 멘티에게만 보입니다.</span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-5 py-2.5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60">
          {pending ? "저장 중…" : "진행 정보 저장"}
        </button>
        {state.error && <p role="alert" className="text-sm font-semibold text-[#b33d3d]">{state.error}</p>}
        {state.ok && <p role="status" className="text-sm font-semibold text-planet-ink">저장했습니다. 새 신청부터 자동으로 붙습니다.</p>}
      </div>
    </form>
  );
}
