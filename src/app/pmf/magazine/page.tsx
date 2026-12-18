import type { Metadata } from "next";
import Link from "next/link";
import SupportReturn from "@/app/support/SupportReturn";
import PrimaryNav from "@/app/support/PrimaryNav";
import { defaultMentor } from "@/content/mentors";
import Edition from "./Edition";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { consult } from "@/app/support/hierarchy";
import styles from "./MomentumReader.module.css";

export const metadata: Metadata = {
  title: "MOMENTUM 04 | 고객은 어떤 순간에 제품을 선택하는가",
  description: "고객은 어떤 순간에 제품을 선택할까요? 온에어플래닛 PMF 매거진 MOMENTUM.",
  alternates: { canonical: "/pmf/magazine" },
  robots: { index: false, follow: true },
};

export default function MomentumReader() {
  return (
    <main className={styles.reader}>
      <ScrollUnlock />
      <div className={styles.toolbar}>
        <SupportReturn className={styles.returnLink}>
          <Link href="/pmf" className={styles.returnLink}>
            <span aria-hidden="true">←</span>
            PMF 참여
          </Link>
        </SupportReturn>
        <div className="ml-auto flex items-center gap-3 sm:gap-5">
          {/* 휴대폰에서는 ON AIR · 로그인만 */}
          <span className="hidden items-center gap-5 sm:flex">
            <Link href="/universe/pmf" className={styles.returnLink}>3D 자가 진단 ✦</Link>
            <Link href={consult.href} className={styles.returnLink}>{consult.label} →</Link>
          </span>
          <PrimaryNav dark />
        </div>
      </div>
      <div className={styles.binding}>
        <Edition mentor={defaultMentor.slug} />
      </div>
    </main>
  );
}
