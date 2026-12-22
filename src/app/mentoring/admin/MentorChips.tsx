"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setMentorHidden } from "@/app/mentoring/site/actions";
import { PhoneMenu } from "@/components/ui/PhoneMenu";

export type MentorChip = {
  slug: string;
  name: string;
  photo: string;
  /** 사이트 관리 → 멘토의 '멘토 목록에 보이기'를 끈 멘토 */
  hidden: boolean;
  /** 블랙리스트 딱지 (관리자에게만 보인다). 풀기 전에는 다시 보이게 할 수 없다 */
  blacklist?: boolean;
  /** 처리할 새 신청: 예약 신청 · 시간 변경 요청 · 새 문의 */
  waiting: number;
};

type Change = { slug: string; hidden: boolean };

/**
 * 관리페이지 위 멘토 줄 (사이트 관리자만). 칩을 누르면 그 멘토의 관리 화면으로 간다.
 * - 칩의 빨간 숫자: 그 멘토에게 처리할 새 신청
 * - 지금 보는 멘토만 보이는 토글 한 줄 (휴대폰 · PC 모두). 누르면 멘토 전체가 펼쳐진다. 다른 멘토의 새 신청 수는 접혀 있어도 보인다
 * - 숨긴 멘토: 흐리게 + '숨김'
 * - '편집'을 누르면 칩마다 숨기기 · 다시 보이기. 사이트 관리 → 멘토의 스위치와 같은 값이다.
 */
export function MentorChips({ chips, current, tabQuery }: { chips: MentorChip[]; current: string; tabQuery: string }) {
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [, start] = useTransition();
  const [hiddenNow, change] = useOptimistic<Record<string, boolean>, Change>(
    Object.fromEntries(chips.map((c) => [c.slug, c.hidden])),
    (state, c) => ({ ...state, [c.slug]: c.hidden }),
  );
  const now = chips.find((c) => c.slug === current);
  const waitingElsewhere = chips.reduce((n, c) => n + (c.slug === current ? 0 : c.waiting), 0);
  const hiddenCount = chips.filter((c) => hiddenNow[c.slug]).length;

  function toggle(c: MentorChip) {
    const hidden = !hiddenNow[c.slug];
    if (hidden && !window.confirm(`${c.name} 멘토를 숨길까요?\n광장과 멘토 목록에서 빠지고, 창업자가 새로 신청할 수 없어요. 기록은 그대로 남고 언제든 다시 보이게 할 수 있어요.`)) return;
    start(async () => {
      change({ slug: c.slug, hidden });
      const r = await setMentorHidden(c.slug, hidden);
      setMessage(r.error ? { text: r.error, error: true } : { text: r.message ?? "저장했어요." });
    });
  }

  return (
    <section className="mt-5" aria-label="관리할 멘토">
      <PhoneMenu
        foldWide
        name="관리할 멘토"
        // eslint-disable-next-line @next/next/no-img-element
        icon={now && <img src={now.photo} alt="" width={600} height={800} className="h-9 w-7 shrink-0 rounded-md object-cover" />}
        label={now ? `${now.name} 멘토` : "멘토 고르기"}
        note={`${chips.length}명 중`}
        badge={waitingElsewhere}
        badgeLabel={`다른 멘토의 새 신청 ${waitingElsewhere}건`}
      >
      <div className="grid grid-flow-dense grid-cols-2 items-center gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
        {chips.map((c) => {
          const on = c.slug === current;
          const hidden = hiddenNow[c.slug];
          const look = on
            ? "border-planet-ink bg-planet-ink text-white"
            : hidden
              ? "border-dashed border-ink/20 bg-white/60 text-mute/70 hover:text-ink"
              : "border-ink/10 bg-white text-mute hover:text-ink";
          return (
            <div key={c.slug} className={`relative ${c.blacklist ? "max-sm:col-span-2" : ""}`}>
              <a
                href={`?mentor=${c.slug}${tabQuery}`}
                aria-current={on ? "page" : undefined}
                className={`flex items-center gap-1.5 rounded-2xl border sm:gap-2.5 py-1.5 pl-1.5 pr-2 text-sm font-bold sm:pr-4 ${look}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.photo} alt="" width={600} height={800} className={`h-9 w-7 rounded-md object-cover ${hidden ? "opacity-45 grayscale" : ""}`} />
                <span className="whitespace-nowrap">{c.name}<span className="max-sm:sr-only"> 멘토</span></span>
                {c.blacklist ? (
                  <span className="rounded-full bg-[#2b1216] px-1.5 py-0.5 text-[11px] font-black text-[#ffb3be]">블랙리스트</span>
                ) : (
                  hidden && <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${on ? "bg-white/20 text-white" : "bg-ink/[.06] text-mute"}`}>숨김</span>
                )}
                {c.waiting > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#ff3d61] px-1.5 text-[11px] font-black text-white" aria-label={`새 신청 ${c.waiting}건`}>
                    {c.waiting}
                  </span>
                )}
              </a>
              {editing && !c.blacklist && (
                <button
                  type="button"
                  onClick={() => toggle(c)}
                  className={`absolute -right-1.5 -top-2 rounded-full border px-2 py-0.5 text-[11px] font-black shadow-sm ${hidden ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white text-[#c8243f]"}`}
                  aria-label={`${c.name} 멘토 ${hidden ? "다시 보이기" : "숨기기"}`}
                >
                  {hidden ? "보이기" : "숨기기"}
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => { setEditing((x) => !x); setMessage(null); }}
          aria-pressed={editing}
          className={`inline-flex min-h-12 items-center justify-center rounded-2xl border px-4 text-sm font-bold ${editing ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white text-planet-ink hover:border-planet-ink"}`}
        >
          {editing ? "편집 끝내기" : "편집"}
        </button>
      </div>
      {(editing || message) && (
        <p className={`mt-2 text-xs ${message?.error ? "text-[#c8243f]" : "text-mute"}`} role="status">
          {message?.text ?? `멘토 ${chips.length}명 · 공개 ${chips.length - hiddenCount} · 숨김 ${hiddenCount}. 숨긴 멘토는 광장과 멘토 목록에서 빠지고 새 신청을 받지 않아요. 사이트 관리 → 멘토의 스위치와 같은 값이에요.`}
        </p>
      )}
      </PhoneMenu>
    </section>
  );
}
