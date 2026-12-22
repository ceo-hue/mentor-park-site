"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./flip.module.css";

const sides = {
  programs: { face: "지원", name: "지원사업 찾기", href: "/support" },
  investors: { face: "투자", name: "투자자 찾기", href: "/support/investors" },
};

const Swap = () => <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
  <path d="M2.5 5.5h10M10 3l2.5 2.5M13.5 10.5h-10M6 13l-2.5-2.5" />
</svg>;

/** 좁은 화면의 결과 건수 옆 (넓은 화면은 같은 자리에 탭): 얇은 양면 유리 조각. 앞면은 누르면 갈 곳이고, 뒤집히며 지원사업 찾기 ↔ 투자자 찾기로 바뀐다 */
export function FlipSwitch({ current }: { current: keyof typeof sides }) {
  const router = useRouter();
  const [flipped, setFlipped] = useState(false);
  const here = sides[current];
  const there = sides[current === "programs" ? "investors" : "programs"];
  useEffect(() => { router.prefetch(there.href); }, [router, there.href]);

  function flip() {
    if (flipped) return;
    setFlipped(true);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => router.push(there.href), still ? 0 : 420);
  }

  return (
    <button type="button" className={styles.flip} data-flipped={flipped || undefined} onClick={flip}
      aria-label={`지금 ${here.name} · 눌러서 ${there.name}로 바꾸기`} title={`${there.name}로 바꾸기`}>
      <span className={styles.inner} aria-hidden="true">
        <span className={styles.face} data-side={current === "programs" ? "investors" : "programs"}><Swap />{there.face}</span>
        <span className={styles.face} data-back data-side={current}><Swap />{here.face}</span>
      </span>
    </button>
  );
}
