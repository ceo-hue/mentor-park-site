import Link from "next/link";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { koccaFeed } from "@/lib/support/kocca";
import { koreaMinute } from "../catalog";
import Notices from "./Notices";
import styles from "../spaces/spaces.module.css";

export default async function KoccaPage() {
  const feed = await koccaFeed().catch(() => null);
  const checked = feed && new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(feed.at);
  return <main className={styles.page}>
    <ScrollUnlock />
    <header>
      <Link href="/?tab=support">← 지원사업</Link>
      <h1>한국콘텐츠진흥원 공고</h1>
    </header>
    <p><a href="https://www.kocca.kr/kocca/pims/list.do?menuNo=204104" target="_blank" rel="noreferrer">
      한국콘텐츠진흥원 지원사업 ↗</a>{checked && " · " + checked + " 확인"}
      <br />현재 공식 RSS에 올라온 공고입니다. 신청하기 전에 원문에서 자격과 마감 시각을 확인해 주세요.</p>
    {feed ? <Notices notices={feed.notices} minute={koreaMinute()} /> :
      <p role="alert">공고를 불러오지 못했어요. <Link href="/mentoring/site/old/kocca" prefetch={false}>다시 확인</Link></p>}
    <footer><a href="https://www.kocca.kr/kocca/subPage.do?menuNo=204917" target="_blank" rel="noreferrer">
      자료 출처 · 한국콘텐츠진흥원 지원사업 RSS 및 공고 원문 ↗</a></footer>
  </main>;
}
