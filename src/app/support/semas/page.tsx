import type { Metadata } from "next";
import Link from "next/link";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { semasNotices, semasSource } from "@/lib/support/semas";
import Notices from "./Notices";
import styles from "../spaces/spaces.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "소상공인 공고 | 온에어플래닛",
  description: "소상공인시장진흥공단의 지원사업을 공고명, 모집 유형과 접수 연도로 찾아보세요.",
  alternates: { canonical: "/support/semas" },
};

export default async function SemasPage() {
  const notices = await semasNotices().catch(() => null);
  return <main className={styles.page}>
    <ScrollUnlock />
    <header>
      <Link href="/?tab=support">← 지원사업</Link>
      <h1>소상공인 공고</h1>
    </header>
    <p><a href="https://www.data.go.kr/data/15173368/fileData.do" target="_blank" rel="noreferrer">{semasSource} ↗</a>
      <br />접수 기간은 공고 당시 일정입니다. 변경 사항과 마감 시각은 소상공인24 원문에서 확인해 주세요.</p>
    {notices ? <Notices notices={notices} /> :
      <p role="alert">공고를 불러오지 못했어요. <a href="/support/semas">다시 시도</a></p>}
  </main>;
}
