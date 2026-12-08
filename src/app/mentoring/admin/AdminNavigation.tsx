"use client";

import Link from "next/link";
import { createContext, useContext, useRef, useState, type ComponentProps, type ReactNode } from "react";

/**
 * 관리 화면 탭을 누르면 서버에서 새 화면이 올 때까지 잠깐(0.1~0.3초) 걸린다.
 * 그사이에도 바로 반응하도록:
 * - 누른 탭에 곧바로 불이 들어오고
 * - 조금 더 걸리면(0.1초 넘게) 아래 내용이 흐려지고 위에 가는 진행 막대가 흐른다
 * 탭에 마우스를 올리면 그 화면을 미리 받아 둔다 (unstable_dynamicOnHover).
 *
 * 화면 이름(where)은 "projects", "settings:mail"처럼 쓴다.
 * "settings"를 누르면 "settings:meeting"이 와도 도착으로 본다.
 */

type Nav = { here: string; going: string | null; go: (to: string) => void };

const NavContext = createContext<Nav>({ here: "", going: null, go: () => {} });

// 마우스를 올리면 그 화면 전체를 미리 받는다. 앱 라우터 Link에는 있지만 next/link 타입에는 아직 빠져 있다
const hoverPrefetch = { unstable_dynamicOnHover: true } as object;

const arrived = (here: string, to: string) => here === to || here.startsWith(`${to}:`);

export function AdminNavProvider({ here, children }: { here: string; children: ReactNode }) {
  const [going, setGoing] = useState<string | null>(null);
  const [shownHere, setShownHere] = useState(here);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // 화면이 바뀌면(도착했거나, 뒤로 가기 등으로 다른 곳에 갔으면) 더는 기다리는 중이 아니다
  if (shownHere !== here) {
    setShownHere(here);
    setGoing(null);
  }
  const waiting = shownHere === here ? going : null;

  const go = (to: string) => {
    if (arrived(here, to)) return;
    setGoing(to);
    // 응답이 끝내 오지 않아도 화면이 흐린 채로 남지 않게
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setGoing(null), 10_000);
  };

  return <NavContext.Provider value={{ here, going: waiting, go }}>{children}</NavContext.Provider>;
}

export const useAdminNav = () => useContext(NavContext);

/**
 * 관리 화면 탭 링크: 누르면 바로 '가는 중'으로 표시하고, 마우스를 올리면 미리 받아 둔다.
 * look을 주면 켜짐·꺼짐 모양을 여기서 고른다 (누른 탭이 새 화면보다 먼저 켜진다).
 */
export function AdminTabLink({ to, on, look, onClick, className, ...props }: ComponentProps<typeof Link> & { to: string; on?: boolean; look?: { on: string; off: string } }) {
  const { go, going } = useAdminNav();
  const active = going ? going === to : on;
  return (
    <Link
      {...props}
      aria-current={look ? (active ? "page" : undefined) : props["aria-current"]}
      className={look ? `${className ?? ""} ${active ? look.on : look.off}` : className}
      scroll={false}
      {...hoverPrefetch}
      onClick={(e) => {
        onClick?.(e);
        // 새 탭으로 열기(ctrl·cmd·shift·가운데 버튼)는 이 화면을 바꾸지 않는다
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        go(to);
      }}
    />
  );
}

/** 탭 아래 내용: 새 화면을 받는 동안 흐리게 하고 위에 진행 막대를 띄운다 */
export function AdminBody({ className, children }: { className?: string; children: ReactNode }) {
  const { going } = useAdminNav();
  return (
    <div className={`relative ${className ?? ""}`} aria-busy={going ? true : undefined}>
      {going && (
        <div role="status" aria-label="불러오는 중" className="admin-loading absolute inset-x-0 -top-3 z-10 h-0.5 overflow-hidden rounded-full bg-sky-1 sm:-top-3.5">
          <span className="admin-loading-bar block h-full w-1/3 rounded-full bg-planet-ink" />
        </div>
      )}
      <div className={`transition-opacity ${going ? "pointer-events-none opacity-50 delay-100 duration-200" : "duration-0"}`}>{children}</div>
    </div>
  );
}
