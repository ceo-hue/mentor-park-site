import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicPostById } from "@/lib/pmf/showroom-server";
import { hueOf, MET, SWITCH, type Met, type Switch } from "@/lib/pmf/showroom";
import { Cover, Gauge } from "../_ui/Cover";
import { Shell, tone } from "../_ui/Shell";
import { Respond } from "./Respond";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const post = await publicPostById((await params).id);
  return post ? { title: `${post.title} | PMF 쇼룸`, description: post.tagline } : { title: "PMF 쇼룸" };
}

/** 아이디어 상세페이지: 위는 상품 상세처럼, 아래는 경험 응답과 공명 */
export default async function IdeaPage({ params }: { params: Promise<{ id: string }> }) {
  const post = await publicPostById((await params).id);
  if (!post) notFound();
  const s = post.summary;
  const hue = hueOf(post.id);
  const share = (n: number) => (s.responses ? Math.round((n / s.responses) * 100) : 0);
  return (
    <Shell back={{ href: "/pmf", label: "PMF 쇼룸" }}>
      <article className="py-10">
        <Cover id={post.id} stage={post.stage} region={post.region} title={post.title} big />
        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,.8fr)]">
          <div>
            <p className="text-xs font-bold" style={{ color: tone }}>{post.author} · v{post.version}</p>
            <h1 className="mt-2 text-2xl font-black leading-snug md:text-3xl">{post.tagline}</h1>
            <dl className="mt-6 grid gap-4 rounded-3xl border border-white/15 bg-white/[.04] p-5 sm:grid-cols-3">
              <div><dt className="text-xs text-[#a9b2cf]">이런 분께</dt><dd className="mt-1 font-semibold">{post.who}</dd></div>
              <div><dt className="text-xs text-[#a9b2cf]">이럴 때</dt><dd className="mt-1 font-semibold">{post.when}</dd></div>
              <div><dt className="text-xs text-[#a9b2cf]">예상 가격</dt><dd className="mt-1 font-semibold">{post.price || "정하는 중"}</dd></div>
            </dl>
            <h2 className="mt-8 text-lg font-bold">이렇게 해결해요</h2>
            <p className="mt-2 whitespace-pre-line leading-relaxed text-[#d5dbef]">{post.how}</p>

            {!!post.notes.length && (
              <section aria-labelledby="notes" className="mt-10">
                <h2 id="notes" className="text-lg font-bold">멘토 한마디</h2>
                <ul className="mt-3 space-y-3">
                  {post.notes.map(n => (
                    <li key={n.mentor} className="rounded-2xl border border-[#94f4e3]/30 bg-[#94f4e3]/[.06] p-4 text-sm">
                      <b className="text-[#94f4e3]">{n.name} 멘토</b>
                      <p className="mt-1 leading-relaxed text-[#d5dbef]">{n.text}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside aria-label="공명" className="lg:sticky lg:top-6 lg:self-start">
            <div className="rounded-3xl border border-white/15 bg-white/[.04] p-5">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-xs text-[#a9b2cf]">공명</p>
                  <p className="text-4xl font-black" style={{ color: tone }}>{s.responses ? `${s.resonance}%` : "–"}</p>
                </div>
                <p className="text-right text-xs text-[#a9b2cf]">경험 응답 {s.responses}<br />살래요 {s.switch.buy}</p>
              </div>
              <div className="mt-3"><Gauge value={s.resonance} hue={hue} /></div>
              <dl className="mt-5 space-y-3 text-sm">
                <div>
                  <dt className="font-semibold">01 이런 상황을 겪어 봤나요?</dt>
                  <dd className="mt-1 flex flex-wrap gap-x-3 text-[#c9cfe6]">{(Object.keys(MET) as Met[]).map(k => <span key={k}>{MET[k]} {share(s.met[k])}%</span>)}</dd>
                </div>
                <div>
                  <dt className="font-semibold">02 지금은 어떻게 해결하나요?</dt>
                  <dd className="mt-1 text-[#c9cfe6]">{s.told}명이 지금 쓰는 방법을 알려 줬어요</dd>
                </div>
                <div>
                  <dt className="font-semibold">03 이 제품이면 바꾸시겠어요?</dt>
                  <dd className="mt-1 flex flex-wrap gap-x-3 text-[#c9cfe6]">{(Object.keys(SWITCH) as Switch[]).map(k => <span key={k}>{SWITCH[k]} {share(s.switch[k])}%</span>)}</dd>
                </div>
              </dl>
            </div>
            <Respond id={post.id} />
          </aside>
        </div>
      </article>
    </Shell>
  );
}
