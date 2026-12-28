"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { PhoneMenu } from "@/components/ui/PhoneMenu";

/** 아직 공개하지 않은 시안. 사이트 관리자만 열 수 있고 새 창에서 전체 화면으로 본다 */
const PREVIEWS = [["/mentoring/site/design", "새 디자인"], ["/mentoring/site/dive", "새 광장"], ["/mentoring/site/dive/plan/platform.html", "광장 플랫폼"]] as const;

/**
 * 사이트 관리 탭. 누르는 순간 그 탭이 켜지고 위에 '불러오는 중' 줄이 흐른다
 * 휴대폰에서는 메뉴가 토글 한 줄로 접힌다.
 * (휴대폰에서 새 화면을 받는 동안 멈춘 것처럼 보이지 않게). 아래 내용은 새 화면이 올 때까지 흐리게 둔다.
 */
export function SiteTabs({ tabs, current, children }: { tabs: readonly (readonly [string, string])[]; current: string; children: ReactNode }) {
  const [pending, setPending] = useState<string | null>(null);
  // 새 화면이 도착하면(현재 탭이 바뀌면) 불러오는 표시를 끈다
  const [shown, setShown] = useState(current);
  if (shown !== current) {
    setShown(current);
    setPending(null);
  }
  // 뒤로 가기 등으로 화면이 안 바뀌고 멈춘 경우를 대비해 10초 뒤에는 끈다
  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => setPending(null), 10_000);
    return () => clearTimeout(id);
  }, [pending]);

  const active = pending ?? current;
  return (
    <>
      <div className="relative mt-5">
      <PhoneMenu name="사이트 관리 메뉴" label={tabs.find(([id]) => id === active)?.[1] ?? "메뉴"}>
      <nav aria-label="사이트 관리 메뉴" aria-busy={pending ? true : undefined} className="relative grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-2 sm:border-b sm:border-ink/10 sm:pb-2">
        {tabs.map(([id, label]) => {
          const on = id === active;
          return (
            <Link
              key={id}
              href={id === "events" ? "/mentoring/site" : `/mentoring/site?tab=${id}`}
              aria-current={on ? "page" : undefined}
              scroll={false}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                if (id !== current) setPending(id);
              }}
              className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-bold transition-colors sm:px-4 ${on ? "holo text-planet-ink" : "text-mute hover:bg-sky-1 hover:text-ink"}`}
            >
              {label}
              {pending === id && <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-planet-ink/25 border-t-planet-ink" />}
            </Link>
          );
        })}
        {PREVIEWS.map(([href, label]) => (
          <a key={href} href={href} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-xl px-3 text-sm font-bold text-mute transition-colors hover:bg-sky-1 hover:text-ink sm:px-4">
            {label} ↗
          </a>
        ))}
      </nav>
      </PhoneMenu>
        {pending && (
          <span aria-hidden="true" className="absolute inset-x-0 -bottom-1 sm:-bottom-px h-0.5 overflow-hidden">
            <span className="block h-full w-1/3 animate-[site-tab-load_1s_ease-in-out_infinite] rounded-full bg-planet-ink" />
          </span>
        )}
        {pending && <span className="sr-only" role="status">불러오는 중</span>}
      </div>

      <div className={`mt-5 transition-opacity sm:mt-6 ${pending ? "pointer-events-none opacity-50" : ""}`}>{children}</div>
    </>
  );
}
