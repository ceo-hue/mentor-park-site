import type { Metadata } from "next";
import Link from "next/link";
import SupportReturn from "@/app/support/SupportReturn";
import ServiceMenu from "@/app/support/ServiceMenu";
import { defaultMentor } from "@/content/mentors";
import Edition from "./Edition";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import styles from "./MomentumReader.module.css";

export const metadata: Metadata = {
  title: "MOMENTUM 04 | 고객은 어떤 순간에 제품을 선택하는가",
  robots: { index: false, follow: true },
};

export default function MomentumReader() {
  return (
    <main className={styles.reader}>
      <ScrollUnlock />
      <div className={styles.toolbar}>
        <SupportReturn className={styles.returnLink}>
          <Link href="/#m-guides" className={styles.returnLink}>
            <span aria-hidden="true">←</span>
            실무 가이드
          </Link>
        </SupportReturn>
        <div className="ml-auto flex items-center gap-3 sm:gap-5">
          <Link href="/universe/pmf" className={styles.returnLink}>3D PMF 자가 진단 ✦</Link>
          <Link href="/mentoring/mentors" className={`${styles.returnLink} hidden sm:inline-flex`}>멘토와 상담하기 →</Link>
          <ServiceMenu dark />
        </div>
      </div>
      <div className={styles.binding}>
        <Edition mentor={defaultMentor.slug} />
      </div>
    </main>
  );
}
