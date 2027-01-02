"use client";

import { useActionState } from "react";
import { cancelBooking, saveMeetingDetails, type NotifyState } from "../booking-actions";

/**
 * 확정된 예약: 진행 정보 저장 + "멘토가 일정을 최종 확인했습니다" 안내. 보내기 전에 묻고, 보내는 중·결과를 바로 보여 준다.
 * 버튼 줄(flex-wrap) 안에 그대로 놓인다: 버튼은 맨 앞, children(안내 상태)과 결과 문구는 다음 줄 전체 폭으로.
 */
export function NotifyButton({ name, children }: { name: string; children?: React.ReactNode }) {
  const [state, action, pending] = useActionState<NotifyState, FormData>(saveMeetingDetails, {});
  return (
    <>
      <button
        formAction={action}
        disabled={pending}
        onClick={(e) => {
          if (!window.confirm(`${name} 대표님께 "멘토가 일정을 최종 확인했습니다" 안내 메일을 보낼까요?\n장소·접속 링크·메모가 메일에 포함됩니다.`)) e.preventDefault();
        }}
        className="min-w-fit grow basis-full whitespace-nowrap rounded-full bg-planet-ink @min-[23rem]:basis-0 px-3 py-2 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60"
      >
        {pending ? "보내는 중…" : "일정 확정 메일"}
      </button>
      {children && <div className="order-3 basis-full">{children}</div>}
      {state.error && <p role="alert" className="order-4 basis-full text-xs font-semibold text-[#9a3030]">{state.error}</p>}
      {state.message && <p role="status" className="order-4 basis-full text-xs font-semibold text-[#1d6a45]">✓ {state.message}</p>}
    </>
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
      className="order-2 grow whitespace-nowrap @min-[23rem]:grow-0 rounded-full border border-[#f1c4c4] bg-[#fdecec] px-3 py-2 text-sm font-bold text-[#b33d3d] hover:border-[#b33d3d] hover:bg-[#fbdcdc] sm:px-4"
    >
      예약 취소
    </button>
  );
}
