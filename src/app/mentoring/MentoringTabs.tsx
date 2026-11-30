"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/mentoring/mentors", label: "멘토 소개", en: "MENTORS" },
  { href: "/mentoring/schedule", label: "일정 예약", en: "SCHEDULE" },
];

/** 멘토링 하위 메뉴: 멘토 소개 | 일정 예약 */
export function MentoringTabs() {
  const path = usePathname();
  if (path === "/mentoring/login" || path.startsWith("/mentoring/admin") || path.startsWith("/mentoring/request")) return null;
  return (
    <nav className="mx-auto flex max-w-6xl gap-2 px-5 pt-5 md:px-8" aria-label="멘토링 메뉴">
      {TABS.map((t) => {
        const on = path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`group flex items-baseline gap-2 rounded-full px-5 py-2.5 text-sm font-black transition-colors ${
              on ? "bg-ink text-white shadow-lg" : "border border-ink/10 bg-white text-mute hover:border-planet-ink hover:text-planet-ink"
            }`}
          >
            {t.label}
            <span className={`font-mono text-[10px] tracking-[0.18em] ${on ? "text-planet-soft" : "text-mute/70"}`}>{t.en}</span>
          </Link>
        );
      })}
    </nav>
  );
}
