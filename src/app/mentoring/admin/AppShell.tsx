"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { deviceSnapshot, registerWorker, serverDevice, subscribeDevice, watchInstallPrompt } from "./appDevice";

/**
 * 관리 화면에 늘 붙어 있는 스마트폰 앱 도우미.
 * - 알림을 받는 서비스 워커를 등록하고, 안드로이드의 '앱 설치' 창을 붙잡아 둔다
 * - 홈 화면 아이콘에 처리할 일 수를 띄운다 (지원하는 기기만)
 * - 스마트폰 브라우저로 열었으면 '홈 화면에 추가' 안내를 한 줄 보여 준다 (닫으면 다시 안 뜬다)
 */

const HIDE_KEY = "onair-admin-app-tip";

export function AppShell({ mentor, badge, tip = true }: { mentor: string; badge: number; /** false: 안내 줄을 숨긴다 (앱·알림 화면 자체) */ tip?: boolean }) {
  const device = useSyncExternalStore(subscribeDevice, deviceSnapshot, serverDevice);
  const hidden = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(HIDE_KEY) === "1",
    () => true
  );
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    void registerWorker();
    return watchInstallPrompt();
  }, []);

  // 홈 화면 아이콘 숫자 (아이폰 홈 화면 앱, 안드로이드 일부, PC 설치 앱)
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (badge > 0) nav.setAppBadge?.(badge).catch(() => {});
    else nav.clearAppBadge?.().catch(() => {});
  }, [badge]);

  if (!tip || !device || device.platform === "desktop" || device.standalone || hidden || closed) return null;
  return (
    <div className="mt-4 flex items-center gap-3 rounded-2xl border border-planet-ink/20 bg-sky-0 px-3.5 py-2.5 text-sm">
      <span aria-hidden="true" className="text-lg">📱</span>
      <p className="min-w-0 flex-1 text-xs leading-relaxed text-ink sm:text-sm">
        홈 화면에 추가하면 앱처럼 열고 <b>새 신청 알림</b>을 받을 수 있습니다.
      </p>
      <Link href={`/mentoring/admin?mentor=${mentor}&tab=settings&sub=app`} className="inline-flex min-h-9 shrink-0 items-center rounded-full bg-planet-ink px-3.5 text-xs font-bold text-white hover:brightness-110">
        {device.canInstall ? "앱 설치" : "방법 보기"}
      </Link>
      <button
        type="button"
        aria-label="안내 닫기"
        onClick={() => {
          localStorage.setItem(HIDE_KEY, "1");
          setClosed(true);
        }}
        className="grid size-9 shrink-0 place-items-center rounded-full text-mute hover:bg-white hover:text-ink"
      >
        ×
      </button>
    </div>
  );
}
