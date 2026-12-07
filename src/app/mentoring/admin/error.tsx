"use client";

import { useEffect } from "react";

/** 관리 화면을 불러오다 저장소 오류가 나면: 빈 목록 대신 알리고 다시 시도하게 한다 */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error("[mentoring admin]", error), [error]);
  return (
    <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 md:px-8">
      <div role="alert" className="motion-surface mx-auto max-w-md p-8 text-center">
        <p className="text-lg font-black">화면을 불러오지 못했습니다</p>
        <p className="mt-2 text-sm leading-relaxed text-mute">저장소 연결이 잠깐 끊겼을 수 있습니다. 입력해 둔 내용은 그대로 있습니다. 잠시 후 다시 시도해 주세요.</p>
        <button type="button" onClick={reset} className="mt-5 rounded-full bg-planet-ink px-5 py-2.5 text-sm font-bold text-white hover:brightness-110">다시 불러오기</button>
      </div>
    </main>
  );
}
