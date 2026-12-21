import type { ReactNode } from "react";

/**
 * 멘토링 화면의 글자·강조 규칙 (메일 디자인과 같은 규칙).
 * - 글꼴은 두 가지: 영문 장식 글꼴(font-display, Anton)과 본문 글꼴(Pretendard). 고정폭 글꼴은 쓰지 않는다.
 * - 본문 글꼴 굵기는 400·700 두 가지, 크기는 T 의 여섯 단계만 쓴다.
 * - 영문 글꼴 크기: 섹션 제목 28 · 큰 숫자 28 · 꼬리표 13 (머리 띠 큰 단어는 따로).
 * - 강조는 굵기·색을 더하지 않고 알약(Pill)으로 한다.
 */
export const T = {
  title: "text-4xl font-bold tracking-tight", // 36 · 사람 이름 같은 페이지 제목
  heading: "text-lg font-bold leading-snug", // 18 · 카드 제목 · 항목 제목
  strong: "text-[15px] font-bold leading-snug", // 15 · 목록 항목 이름 · 버튼
  body: "text-[15px] font-normal leading-relaxed", // 15 · 본문 · 값
  small: "text-[13px] font-normal leading-relaxed", // 13 · 설명 · 보조 글
  caption: "text-xs font-normal tabular-nums", // 12 · 날짜 · 기간
} as const;

/** 섹션 제목 띠: 사이트 관리 탭과 같은 홀로그램 배경 + 옅은 도트 (프로그램 카드 안 섹션 구분) */
export const HOLO_BAND = "holo-band holo-dots rounded-xl px-3.5 py-2.5";

/** 영문 꼬리표 (Anton 13, 파랑) */
export function Tag({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`font-display text-[13px] font-normal leading-none tracking-[0.06em] text-planet-ink ${className}`}>{children}</span>;
}

/**
 * 섹션 제목: 영문(Anton 28, 파랑)이 제목, 옆 한글은 작은 안내 글. 같은 기준선.
 * enOnly: 한글은 화면 읽기용으로만 두고 영문만 보인다. inset: 아래 카드 안 글자 첫 줄(16px)에 맞춰 들인다
 */
export function SectionLabel({ en, ko, id, aside, enOnly = false, inset = false }: { en: string; ko: string; id?: string; aside?: ReactNode; enOnly?: boolean; inset?: boolean }) {
  return (
    <div className={`flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 ${inset ? "px-4" : ""}`}>
      <h2 id={id} className="flex flex-wrap items-baseline gap-x-2.5">
        <span className="font-display text-[28px] leading-none tracking-[0.02em] text-planet-ink">{en}</span>
        <span className={enOnly ? "sr-only" : `${T.small} text-mute`}>{ko}</span>
      </h2>
      {aside}
    </div>
  );
}

/** 카드 머리: 영문 꼬리표 + 한글 이름. enOnly면 한글은 화면 읽기용으로만 */
export function CardLabel({ en, ko, enOnly = false }: { en: string; ko: string; enOnly?: boolean }) {
  return (
    <h3 className="flex items-baseline gap-2">
      <Tag>{en}</Tag>
      <span className={enOnly ? "sr-only" : `${T.small} text-mute`}>{ko}</span>
    </h3>
  );
}

const PILL = {
  soft: "border border-ink/10 bg-sky-0 text-ink",
  blue: "border border-[#a5c6f2] bg-[#e5efff] text-[#204b83]",
  violet: "border border-[#c9b8ec] bg-[#f0e8ff] text-[#59368f]",
  ink: "bg-ink text-white",
} as const;

/** 알약: 강조는 이것 하나로 한다 (12 · 굵게) */
export function Pill({ children, tone = "soft", className = "" }: { children: ReactNode; tone?: keyof typeof PILL; className?: string }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold leading-5 ${PILL[tone]} ${className}`}>{children}</span>;
}

/** 큰 숫자 (Anton 28) */
export function Num({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`font-display text-[28px] font-normal leading-none ${className}`}>{children}</span>;
}
