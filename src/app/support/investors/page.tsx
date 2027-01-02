import type { Metadata } from "next";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { shareImage } from "@/content/site";
import { firmPath, titled } from "@/app/onair/names";
import { branded, Ld, trail } from "@/lib/site/ld";
import { siteUrl } from "@/lib/site-url";
import investors from "../../../../public/support/investors.json";
import { kindLabel, type Firm } from "./finder";
import Investors from "./Investors";
import { stageOf } from "./profile";

const title = "투자자 찾기 | 온에어플래닛 Support Brain";
const description = "액셀러레이터, TIPS 운영사, 벤처캐피탈 900여 곳을 분야와 지역으로 찾아보세요. 창업진흥원과 한국벤처투자의 공개 자료를 기준으로 합니다.";

type Props = { searchParams: Promise<{ firm?: string | string[] }> };

async function firmOf(searchParams: Props["searchParams"]) {
  const { firm } = await searchParams;
  return typeof firm === "string" ? (investors.firms as Firm[]).find(f => String(f.id) === firm) : undefined;
}
/** 공개 자료에서 확인한 것만 한 줄로 */
const about = (f: Firm) => [
  [f.region, f.kinds.map(k => kindLabel[k]).join(", ")].filter(Boolean).join(" "),
  f.fields?.length && "투자 분야: " + f.fields.join(", "),
  stageOf(f).source && "투자 단계: " + stageOf(f).label,
  f.vc?.live && `운용 펀드 ${f.vc.live}개`,
].filter(Boolean).join(". ");

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const f = await firmOf(searchParams);
  const shown = f ? { title: f.name + " 투자 분야와 프로그램", description: about(f) + ". 온에어플래닛 정리" } : { title, description };
  return {
    ...shown, title: f ? titled(shown.title) : title,
    // 목록은 광장의 투자사와 같다. 검색에는 광장의 주소 하나로 싣는다
    alternates: { canonical: f ? firmPath(f.id) : "/?tab=support&group=investors" },
    openGraph: { ...shown, url: f ? firmPath(f.id) : "/support/investors", images: [shareImage] },
    twitter: { card: "summary_large_image", ...shown },
  };
}

export default async function InvestorsPage({ searchParams }: Props) {
  const f = await firmOf(searchParams), full = (path: string) => new URL(path, siteUrl).href;
  return (
    <>
      {f && <Ld data={[
        { "@type": "Organization", name: f.name, description: about(f), ...(f.home ? { url: f.home } : {}), ...(f.region ? { address: { "@type": "PostalAddress", addressRegion: f.region, addressCountry: "KR" } } : {}) },
        trail(full("/"), [["투자사", full("/?tab=support&group=investors")], [f.name, full(firmPath(f.id))]]),
        ...branded(f.name + " 투자 분야와 프로그램", about(f), firmPath(f.id)),
      ]}/>}
      <ScrollUnlock />
      <Investors />
    </>
  );
}
