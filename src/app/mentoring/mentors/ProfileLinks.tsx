import type { ReactNode } from "react";

/**
 * 프로필 연락처 아래 아이콘 줄: 프로필 PDF 받기 + SNS 채널.
 * 마우스를 올리면(키보드로 고르면) 위에 이름표가 뜬다.
 */

type Channel = { name: string; icon: ReactNode };

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const letters = (text: string, size = 10) => (
  <text x="12" y="12" dy=".36em" textAnchor="middle" fontSize={size} fontWeight={800} fill="currentColor" fontFamily="Pretendard, sans-serif">
    {text}
  </text>
);

const ICON = {
  pdf: (
    <>
      <path d="M5.5 2.5h9l5 5v14h-14z" {...stroke} />
      <path d="M14.5 2.5v5h5" {...stroke} />
      <text x="12.5" y="17.6" textAnchor="middle" fontSize={7} fontWeight={900} fill="currentColor" fontFamily="Pretendard, sans-serif">PDF</text>
    </>
  ),
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" {...stroke} />
      <circle cx="12" cy="12" r="4.2" {...stroke} />
      <circle cx="17.2" cy="6.8" r="1.2" fill="currentColor" />
    </>
  ),
  youtube: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="4" {...stroke} />
      <path d="M10 8.8v6.4l5.4-3.2z" fill="currentColor" />
    </>
  ),
  blog: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" {...stroke} />
      {letters("b", 14)}
    </>
  ),
  linkedin: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="4" {...stroke} />
      {letters("in", 11)}
    </>
  ),
  facebook: (
    <>
      <circle cx="12" cy="12" r="9.5" {...stroke} />
      {letters("f", 14)}
    </>
  ),
  kakao: (
    <>
      <path d="M12 3.5c-5.5 0-10 3.4-10 7.6 0 2.7 1.9 5.1 4.7 6.4l-.9 3.6 4-2.6c.7.1 1.4.2 2.2.2 5.5 0 10-3.4 10-7.6S17.5 3.5 12 3.5z" {...stroke} />
      <text x="12" y="11.1" dy=".36em" textAnchor="middle" fontSize={6} fontWeight={900} fill="currentColor" fontFamily="Pretendard, sans-serif">TALK</text>
    </>
  ),
  threads: <>{letters("@", 18)}</>,
  x: <>{letters("X", 16)}</>,
  web: (
    <>
      <circle cx="12" cy="12" r="9" {...stroke} />
      <path d="M3 12h18M12 3c2.4 2.4 3.4 5.2 3.4 8.5s-1 6.1-3.4 8.5c-2.4-2.4-3.4-5.2-3.4-8.5s1-6.1 3.4-8.5z" {...stroke} />
    </>
  ),
};

/** 주소를 보고 채널 이름·아이콘을 고른다 */
function channelOf(url: string): Channel {
  let host = "";
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {}
  const is = (...names: string[]) => names.some((n) => host === n || host.endsWith(`.${n}`));
  if (is("instagram.com")) return { name: "인스타그램", icon: ICON.instagram };
  if (is("youtube.com", "youtu.be")) return { name: "유튜브", icon: ICON.youtube };
  if (is("blog.naver.com", "tistory.com", "brunch.co.kr", "velog.io", "medium.com")) return { name: "블로그", icon: ICON.blog };
  if (is("linkedin.com")) return { name: "링크드인", icon: ICON.linkedin };
  if (is("facebook.com", "fb.com")) return { name: "페이스북", icon: ICON.facebook };
  if (is("pf.kakao.com", "open.kakao.com")) return { name: "카카오톡 채널", icon: ICON.kakao };
  if (is("threads.net", "threads.com")) return { name: "스레드", icon: ICON.threads };
  if (is("x.com", "twitter.com")) return { name: "X", icon: ICON.x };
  return { name: host || "링크", icon: ICON.web };
}

function IconLink({ href, label, icon, download }: { href: string; label: string; icon: ReactNode; download?: boolean }) {
  return (
    <li className="group/tip relative">
      <a
        href={href}
        aria-label={label}
        {...(download ? { download: true } : { target: "_blank", rel: "noopener noreferrer" })}
        className="flex size-11 items-center justify-center rounded-full border border-planet-ink/25 bg-white text-planet-ink shadow-sm transition-colors hover:border-planet-ink hover:bg-planet-ink hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-planet-ink/40"
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">{icon}</svg>
      </a>
      {/* 이름표: 마우스를 올리거나 키보드로 골랐을 때 */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1 text-xs font-bold text-white opacity-0 shadow-md transition-opacity group-hover/tip:opacity-100 group-focus-within/tip:opacity-100"
      >
        {label}
      </span>
    </li>
  );
}

export function ProfileLinks({ slug, sns }: { slug: string; sns: { url: string }[] }) {
  return (
    <ul aria-label="프로필 받기 · SNS" className="mt-5 flex flex-wrap gap-2">
      <IconLink href={`/mentoring/mentors/${slug}/pdf?download=1`} label="프로필 받기 (PDF)" icon={ICON.pdf} download />
      {sns.map((x) => {
        const c = channelOf(x.url);
        return <IconLink key={x.url} href={x.url} label={c.name} icon={c.icon} />;
      })}
    </ul>
  );
}
