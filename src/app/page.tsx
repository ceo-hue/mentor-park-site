import type { Metadata } from "next";
import { cache } from "react";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { Ld } from "@/lib/site/ld";
import { plaza, unlistedNotice } from "@/lib/site/onair";
import { publicPostOf } from "@/lib/talk/listed";
import Plaza from "./onair/Plaza";
import { directory } from "./onair/directory";
import { firmOf, firstOf } from "./onair/first-lists";
import { plazaPage, type Query } from "./onair/pages";
import { examples } from "./onair/talk-examples";
import investors from "../../public/support/investors.json";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Query> };
// 검색 정보와 화면이 같은 자료를 한 번만 읽는다
const load = cache(plaza), postOf = cache(publicPostOf);

const asideOf = cache(async (id: string) => {
  const data = await load();
  return directory(data, data.minute).support.some(i => i.id === "support:" + id) ? undefined : unlistedNotice(id);
});
const aside = ({ tab, group, notice }: Query) => tab === "support" && !group && typeof notice === "string" ? asideOf(notice) : undefined;

async function pageOf(query: Query) {
  const [data, other, firm, post] = await Promise.all([load(), aside(query), firmOf(query).catch(() => undefined), query.tab === "talk" && typeof query.post === "string" ? postOf(query.post) : null]);
  return plazaPage(query, { data, investorCount: investors.firms.length, post, firm, other });
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return (await pageOf(await searchParams)).metadata;
}

/** 첫 주소: ON AIR 광장. 기존 홈은 사이트 관리의 개발 페이지 */
export default async function Home({ searchParams }: Props) {
  const query = await searchParams, [{ ld }, data, first, other] = await Promise.all([pageOf(query), load(), firstOf(query), aside(query)]);
  return <><ScrollUnlock /><Ld data={ld}/><Plaza data={data} first={first} other={other}
    samples={process.env.NODE_ENV === "production" ? undefined : examples} /></>;
}
