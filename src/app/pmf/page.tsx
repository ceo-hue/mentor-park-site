import type { Metadata } from "next";
import Link from "next/link";
import SpaceLink from "@/app/universe/SpaceLink";
import { publicPosts } from "@/lib/pmf/showroom-server";
import { hueOf, SORTS, sortPosts, type Sort } from "@/lib/pmf/showroom";
import { Cover, Gauge } from "./_ui/Cover";
import { Shell, tone } from "./_ui/Shell";
import { MyPosts } from "./MyPosts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "PMF 쇼룸 | 온에어플래닛",
  description: "창업자가 아이디어를 상품 상세페이지처럼 올리고, 실제로 겪어 본 사람들이 자기 경험으로 답하는 PMF 커뮤니티예요.",
  alternates: { canonical: "/pmf" },
};

/** PMF 쇼룸: 아이디어 상세페이지 목록. 응답은 각 상세페이지에서 */
export default async function PmfPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const raw = (await searchParams).sort;
  const sort: Sort = raw && raw in SORTS ? (raw as Sort) : "new";
  const { posts } = await publicPosts();
  const list = sortPosts(posts, sort);
  return (
    <Shell>
      <section className="flex flex-col gap-6 py-14 sm:py-16 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-xs tracking-[.25em]" style={{ color: tone }}>RESONANCE · PMF SHOWROOM</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight md:text-6xl">PMF 쇼룸</h1>
          <p className="mt-5 max-w-2xl break-keep text-sm leading-relaxed text-[#c9cfe6] md:text-lg">
            아이디어를 상품 상세페이지처럼 올리면, 실제로 그 상황을 겪어 본 사람들이 자기 경험으로 답해요. 사는 대신 공감과 바꿀 이유로 방향을 잡아 보세요.
          </p>
        </div>
        <Link href="/pmf/new" className="inline-flex min-h-12 shrink-0 items-center gap-2 self-start rounded-full px-6 text-sm font-bold text-[#0b0820] md:self-auto" style={{ background: tone }}>
          내 아이디어 올리기 <span aria-hidden="true">→</span>
        </Link>
      </section>

      <MyPosts />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <h2 className="text-lg font-bold">아이디어 {list.length}개</h2>
        <nav aria-label="정렬" className="flex flex-wrap gap-1.5 text-sm">
          {(Object.keys(SORTS) as Sort[]).map(key => (
            <Link key={key} href={key === "new" ? "/pmf" : `/pmf?sort=${key}`} aria-current={sort === key ? "page" : undefined}
              className={`rounded-full px-3.5 py-1.5 font-semibold ${sort === key ? "bg-white text-[#0b0820]" : "border border-white/20 text-[#c9cfe6] hover:border-white/50"}`}>
              {SORTS[key]}
            </Link>
          ))}
        </nav>
      </div>

      {list.length ? (
        <ul className="mt-6 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {list.map(p => (
            <li key={p.id}>
              <Link href={`/pmf/${p.id}`} className="group block">
                <div className="transition group-hover:-translate-y-1"><Cover id={p.id} stage={p.stage} region={p.region} /></div>
                <h3 className="mt-3 text-lg font-bold leading-snug">{p.title}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-[#b8c0dc]">{p.tagline}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-[#a9b2cf]">
                  <span className="font-bold" style={{ color: tone }}>공명 {p.summary.responses ? `${p.summary.resonance}%` : "–"}</span>
                  <span>경험 {p.summary.responses} · 살래요 {p.summary.switch.buy}</span>
                </div>
                <div className="mt-1.5"><Gauge value={p.summary.resonance} hue={hueOf(p.id)} /></div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6 rounded-3xl border border-dashed border-white/25 p-8 text-center">
          <p className="text-lg font-bold">첫 아이디어를 올려 보세요</p>
          <p className="mt-2 text-sm text-[#b8c0dc]">빈칸을 채우면 상세페이지가 만들어지고, 운영자가 확인하면 공개돼요.</p>
          <Link href="/pmf/new" className="mt-5 inline-flex min-h-10 items-center rounded-full border border-white/30 px-5 text-sm font-bold hover:border-white">아이디어 올리기 →</Link>
        </div>
      )}

      <section aria-labelledby="pmf-self" className="mt-16 flex flex-col gap-4 rounded-3xl border border-white/15 bg-white/[.04] p-6 md:flex-row md:items-center md:justify-between md:p-8">
        <div>
          <p className="text-xs font-bold" style={{ color: tone }}>올리기 전에 · 3분</p>
          <h2 id="pmf-self" className="mt-1 text-xl font-black">PMF 자가 진단</h2>
          <p className="mt-1 text-sm text-[#c9cfe6]">세 질문으로 내 아이디어가 어디까지 확인됐는지 먼저 짚어 보세요. 답은 저장되지 않아요.</p>
        </div>
        <SpaceLink to="pmf" label="3D로 진단하기" dark className="self-start md:self-auto" />
      </section>
    </Shell>
  );
}
