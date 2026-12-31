import type { Metadata } from "next";
import Link from "next/link";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { msitFeed } from "@/lib/support/msit";
import Notices from "./Notices";
import styles from "../spaces/spaces.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "과학기술정보통신부 사업공고 | 온에어플래닛",
  description: "과학기술정보통신부의 연구개발과 지원사업 공고를 공고명, 게시 연도, 담당 부서로 찾아보세요.",
  alternates: { canonical: "/support/msit" },
};

export default async function MsitPage() {
  const { records, at, complete } = await msitFeed();
  const checked = at && new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(at);
  return <main className={styles.page}>
    <ScrollUnlock />
    <header>
      <Link href="/?tab=support">← 지원사업</Link>
      <h1>과학기술정보통신부 사업공고</h1>
    </header>
    <p>{checked ? "최근 확인 · " + checked : "최신 공고를 불러오지 못해 2026년 12월 31일에 저장한 자료를 표시합니다."}
      {at && !complete && " · 일부 공고를 불러오지 못했습니다."}
      <br />날짜는 공고를 올린 날입니다. 접수 기간과 신청 자격은 원문과 첨부파일에서 확인해 주세요.</p>
    <Notices records={records} />
    <footer><a href="https://www.data.go.kr/data/15074634/openapi.do" target="_blank" rel="noreferrer">
      자료 출처 · 과학기술정보통신부 사업공고 API ↗</a></footer>
  </main>;
}
