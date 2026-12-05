"use client";

import { useActionState } from "react";
import { cancelBooking, saveMeetingDetails, type NotifyState } from "../actions";

/** 확정된 예약: 진행 정보 저장 + "멘토가 일정을 최종 확인했습니다" 안내. 보내기 전에 묻고, 보내는 중·결과를 바로 보여 준다 (children: 버튼 바로 아래 안내 상태) */
export function NotifyButton({ name, children }: { name: string; children?: React.ReactNode }) {
  const [state, action, pending] = useActionState<NotifyState, FormData>(saveMeetingDetails, {});
  return (
    <div className="flex min-w-[13rem] flex-1 flex-col gap-1.5">
      <button
        formAction={action}
        disabled={pending}
        onClick={(e) => {
          if (!window.confirm(`${name} 대표님께 "멘토가 일정을 최종 확인했습니다" 안내 메일을 보낼까요?\n장소·접속 링크·메모가 함께 저장되고 메일에 들어갑니다.`)) e.preventDefault();
        }}
        className="rounded-full bg-ink py-2 text-sm font-bold text-white hover:bg-planet-ink disabled:opacity-60"
      >
        {pending ? "저장하고 메일 보내는 중…" : "일정 최종 확인 · 멘티에게 안내"}
      </button>
      {children}
      {state.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</p>}
      {state.message && <p role="status" className="text-xs font-semibold text-[#1d6a45]">✓ {state.message}</p>}
    </div>
  );
}

/** 확정된 예약 취소: 실수로 누르지 않게 묻고, 멘티에게 취소 안내 메일이 간다는 것을 알린다 */
export function CancelButton({ name }: { name: string }) {
  return (
    <button
      formAction={cancelBooking}
      formNoValidate
      onClick={(e) => {
        if (!window.confirm(`${name} 대표님의 예약을 취소할까요?\n멘티에게 "멘토링 일정이 취소되었습니다" 메일이 갑니다. 적어 둔 메모도 메일에 들어갑니다.`)) e.preventDefault();
      }}
      className="shrink-0 rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-bold text-mute hover:text-[#b33d3d]"
    >
      예약 취소
    </button>
  );
}
