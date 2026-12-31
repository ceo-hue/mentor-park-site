import type { Metadata } from "next";
import Link from "next/link";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { fanfanFeed } from "@/lib/support/fanfandaero";
import { koreaMinute } from "../catalog";
import Notices from "./Notices";
import styles from "../spaces/spaces.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "판판대로 공고 | 온에어플래닛",
  description: "중소기업과 소상공인을 위한 판판대로 지원사업을 대상, 지역, 모집 기간별로 찾아보세요.",
  alternates: { canonical: "/support/fanfandaero" },
};

export default async function FanfandaeroPage() {
  const { notices, at, count, archiveCount } = await fanfanFeed();
  const checked = at && new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(at);
  return <main className={styles.page}>
    <ScrollUnlock />
    <header>
      <Link href="/?tab=support">← 지원사업</Link>
      <h1>판판대로 공고</h1>
    </header>
    <p><a href="https://fanfandaero.kr/portal/v2/preSprtBizPbanc.do" target="_blank" rel="noreferrer">
      판판대로 지원사업 게시판 ↗</a> · {checked ? checked + " 확인 · " + count + "건" : "최신 공고를 불러오지 못했어요."}
      <br />게시판 공고를 먼저 보여드립니다. 지난 자료의 모집 기간은 공고 당시 일정입니다.</p>
    {notices.length ? <Notices notices={notices} minute={koreaMinute()} /> :
      <p role="alert">표시할 공고가 없어요. <a href="/support/fanfandaero">다시 확인</a></p>}
    <footer><a href="https://www.data.go.kr/data/15162294/fileData.do" target="_blank" rel="noreferrer">
      판판대로 지원사업 안내 정보 (2026. 8. 24. 기준) ↗</a>
      <br />{archiveCount ? "공개 자료 " + archiveCount + "건 중 게시판과 겹치는 사업은 최신 공고로 표시합니다." : "지난 자료를 불러오지 못했어요."}</footer>
  </main>;
}
