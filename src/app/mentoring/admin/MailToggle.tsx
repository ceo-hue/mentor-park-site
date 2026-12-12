"use client";

/** 메일 받을 사람 고르기: 속은 체크박스, 겉은 봉투. 고르면 프로젝트 머리처럼 홀로그램 바탕이 돈다. */
export function MailToggle({ label, checked, onChange, mixed, all, disabled, className = "" }: { label: string; checked: boolean; onChange: () => void; mixed?: boolean; all?: boolean; /** 수신거부처럼 고를 수 없을 때: 봉투 대신 금지 표시 */ disabled?: boolean; className?: string }) {
  const on = checked || mixed;
  if (disabled)
    return (
      <span title={label} className={`grid size-9 shrink-0 place-items-center ${className || "relative"}`}>
        <span role="img" aria-label={label} className="grid size-9 place-items-center rounded-xl border border-dashed border-ink/15 text-ink/30">
          <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M6.5 17.5l11-11" /></svg>
        </span>
      </span>
    );
  return (
    <label title={checked ? `${label} (선택됨)` : label} className={`group grid size-9 shrink-0 cursor-pointer place-items-center ${className || "relative"}`}>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = !!mixed;
        }}
        onChange={onChange}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`grid size-9 place-items-center rounded-xl border transition-[transform,background-color,border-color,color] duration-150 active:scale-90 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-planet-ink ${
          checked ? "holo border-white text-planet-ink shadow-sm" : mixed ? "border-planet-ink/30 bg-sky-0 text-planet-ink" : "border-ink/15 bg-white text-ink/35 group-hover:border-planet-ink group-hover:text-planet-ink"
        }`}
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={on ? 2.1 : 1.8} strokeLinecap="round" strokeLinejoin="round">
          {all ? (
            <>
              <path d="M4 15V7a2 2 0 0 1 2-2h11" />
              <rect x="7.5" y="8" width="13.5" height="11" rx="2" />
              <path d="M7.5 10l6.75 4.5L21 10" />
            </>
          ) : checked ? (
            <>
              <path d="M11 19H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6" />
              <path d="M3 7l9 6 9-6" />
              <path d="M15 19l2 2 4-4" />
            </>
          ) : (
            <EnvelopeLines />
          )}
        </svg>
      </span>
    </label>
  );
}

/** 참가자 카드와 같은 봉투 그림 */
function EnvelopeLines() {
  return (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </>
  );
}

/** 봉투 아이콘 (메일 종류 버튼 등). 크기는 className으로 */
export function EnvelopeIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <EnvelopeLines />
    </svg>
  );
}
