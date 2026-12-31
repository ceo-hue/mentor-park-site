import type { Metadata } from "next";
import Link from "next/link";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { buildings } from "@/lib/support/spaces";
import Finder from "./Finder";
import styles from "./spaces.module.css";

export const metadata: Metadata = {
  title: "창업 공간 찾기 | 온에어플래닛",
  description: "지역별 창업보육센터와 입주 공간을 검색하고 건물별 호실과 임대료, 보증금을 확인하세요.",
  alternates: { canonical: "/support/spaces" },
};

type Props = { searchParams: Promise<{ region?: string }> };

export default async function SpacesPage({ searchParams }: Props) {
  const { region } = await searchParams;
  const items = await buildings().catch(() => null);
  const selected = items?.find(item => item.region === region)?.region ?? "";
  return <main className={styles.page}>
    <ScrollUnlock />
    <header>
      <Link href="/?tab=support">← 지원사업</Link>
      <h1>창업 공간 찾기</h1>
    </header>
    {items ? <Finder items={items} initialRegion={selected} /> :
      <p role="alert">센터 목록을 불러오지 못했어요. <a href="/support/spaces">다시 시도</a></p>}
    <footer>자료 제공 · <a href="https://www.data.go.kr/data/15125365/openapi.do" target="_blank" rel="noreferrer">창업진흥원 창업공간플랫폼 ↗</a></footer>
  </main>;
}
