import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/ui/LogoMark";
import { MentoringShell } from "./mentoring/MentoringShell";

export const metadata: Metadata = {
  title: "페이지를 찾을 수 없어요 | 온에어플래닛",
  robots: { index: false, follow: false },
};

/**
 * 없는 주소, 그리고 notFound()로 닫은 화면(숨긴 멘토 · 지난 링크)에서 보인다.
 * 왜 안 열리는지는 나누어 말하지 않는다: 숨긴 페이지가 있다는 것을 알리지 않기 위해서다.
 */
export default function NotFound() {
  return (
    <MentoringShell>
      <main className="mx-auto max-w-xl px-5 pt-8 md:pt-14">
        <section className="motion-surface overflow-hidden text-center" aria-labelledby="not-found-heading">
          <div className="holo relative flex h-44 items-center justify-center gap-3 overflow-hidden md:h-52" aria-hidden="true">
            <span className="dots absolute inset-0 opacity-40" />
            <span className="relative font-display text-[6.5rem] leading-none text-white/90 drop-shadow-[0_8px_20px_rgba(40,80,160,0.25)] md:text-[8rem]">4</span>
            <LogoMark className="relative h-auto w-28 md:w-36" />
            <span className="relative font-display text-[6.5rem] leading-none text-white/90 drop-shadow-[0_8px_20px_rgba(40,80,160,0.25)] md:text-[8rem]">4</span>
          </div>
          <div className="px-6 pb-8 pt-7">
            <h1 id="not-found-heading" className="text-2xl font-black tracking-tight sm:text-3xl">페이지를 찾을 수 없어요</h1>
            <p className="mt-3 text-balance break-keep text-[15px] leading-relaxed text-mute">주소가 잘못됐거나, 지금은 열 수 없는 페이지예요.</p>
            <Link href="/onair" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-planet-ink px-6 text-[15px] font-bold text-white hover:brightness-110">
              온에어 광장으로 가기 <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>
      </main>
    </MentoringShell>
  );
}
