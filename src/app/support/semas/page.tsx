import type { Metadata } from "next";
import Link from "next/link";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { semasSource } from "@/lib/support/semas";
import { smallBusinessFeed } from "@/lib/support/sbiz24";
import { koreaMinute } from "../catalog";
import Notices from "./Notices";
import styles from "../spaces/spaces.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "소상공인 공고 | 온에어플래닛",
  description: "소상공인24의 소진공, 지방정부, 유관기관 지원사업을 공고명, 지역, 모집 유형과 접수 연도로 찾아보세요.",
  alternates: { canonical: "/support/semas" },
};

export default async function SemasPage() {
  const { notices, sources, archiveCount } = await smallBusinessFeed();
  const minute = koreaMinute();
  const kst = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  return <main className={styles.page}>
    <ScrollUnlock />
    <header>
      <Link href="/?tab=support">← 지원사업</Link>
      <h1>소상공인 공고</h1>
    </header>
    <p>소상공인24의 공고를 자동으로 가져옵니다. 신청 전 원문에서 접수 기간과 자격을 확인해 주세요.</p>
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[#53627b]">
      {sources.map(s => <a key={s.board} href={"https://www.sbiz24.kr/#/" + s.board} target="_blank" rel="noreferrer">
        {s.label} · {s.at ? kst.format(s.at) + " 확인" : "불러오기 실패"} ↗
      </a>)}
    </div>
    {notices.length ? <Notices notices={notices} minute={minute} /> :
      <p role="alert">공고를 불러오지 못했어요. <a href="/support/semas">다시 시도</a></p>}
    <footer><a href="https://www.data.go.kr/data/15173368/fileData.do" target="_blank" rel="noreferrer">{semasSource} ↗</a>
      <br />{archiveCount ? "기존 " + archiveCount + "건 중 소상공인24와 겹치는 공고는 최신 내용으로 표시합니다." : "기존 공공데이터 자료를 불러오지 못했어요."}</footer>
  </main>;
}
