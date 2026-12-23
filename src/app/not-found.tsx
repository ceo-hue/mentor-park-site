import type { Metadata } from "next";
import Link from "next/link";
import { Orb } from "@/components/ui/Orb";
import planet from "@/components/ui/planet.module.css";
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
          <div className="night-head flex h-44 items-center justify-center gap-3 md:h-52" aria-hidden="true">
            <span className="night-word font-display text-[6.5rem] leading-none md:text-[8rem]">4</span>
            <LogoMark className="h-auto w-28 brightness-0 invert md:w-36" />
            <span className="night-word font-display text-[6.5rem] leading-none md:text-[8rem]">4</span>
          </div>
          <div className="px-6 pb-8 pt-7">
            <h1 id="not-found-heading" className="text-2xl font-black tracking-tight sm:text-3xl">페이지를 찾을 수 없어요</h1>
            <p className="mt-3 text-balance break-keep text-[15px] leading-relaxed text-mute">주소가 잘못됐거나, 지금은 열 수 없는 페이지예요.</p>
            <Link href="/onair" className={`mt-6 ${planet.light}`}>
              온에어 광장으로 가기<Orb />
            </Link>
          </div>
        </section>
      </main>
    </MentoringShell>
  );
}
