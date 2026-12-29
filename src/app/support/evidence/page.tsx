import Link from "next/link";
import { notFound } from "next/navigation";
import Preview from "./Preview";
import { findEvidence } from "./find";

export const metadata = { title:"지원사업 공고문 | 온에어플래닛", robots:{index:false} };
export default async function EvidencePage({searchParams}: {searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const k of ["notice","file","page"]) if (typeof params[k]==="string") query.set(k,params[k]);
  const result = await findEvidence(query);
  if (!result) notFound();
  const {notice,source} = result;
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center justify-between text-sm font-bold text-blue-700">
        <Link href="/?tab=support">← 지원사업</Link>
        <a href={notice.url} target="_blank" rel="noopener noreferrer">원 공고 열기 ↗</a>
      </div>
      <h1 className="mt-6 text-xl font-extrabold sm:text-3xl">{notice.name}</h1>
      <p className="mt-3 break-words text-sm text-slate-600">{source.file}</p>
      <section className="mt-5 rounded-xl border border-blue-100 bg-blue-50 px-5 py-4">
        <h2 className="font-bold text-blue-800">{source.page}쪽 · {source.scanned ? "이미지 판독 결과" : "공고문 내용"}</h2>
        {source.quotes.map(q=><p key={q} className="mt-2 text-sm leading-relaxed">{q}</p>)}
        {/\.hwpx?$/i.test(source.file) && <p className="mt-3 text-xs text-slate-600">한글 파일은 미리보기 기준 쪽수입니다. 사용 환경에 따라 줄바꿈과 쪽수가 달라질 수 있습니다.</p>}
      </section>
      <Preview src={"/support/evidence/image?"+query} alt={source.file+" "+source.page+"쪽"}/>
    </div>
  </main>;
}
