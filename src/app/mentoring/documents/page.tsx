import type { Metadata } from "next";

export const metadata: Metadata = { title: "서류 내려받기 | 온에어플래닛", robots: { index: false, follow: false } };

/** 서류 메일의 다운로드 링크가 기한이 지났거나 맞지 않을 때 */
export default async function DocumentLinkPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const expired = (await searchParams).state === "expired";
  return (
    <main className="mx-auto max-w-xl px-5 py-12">
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
          <span className="font-display text-5xl leading-none text-white/90">DOCUMENTS</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="p-6 sm:p-8">
          <h1 className="text-2xl font-black">{expired ? "다운로드 기한이 지났습니다" : "서류를 찾을 수 없습니다"}</h1>
          <p className="mt-3 text-sm leading-relaxed text-mute">
            {expired
              ? "메일의 다운로드 버튼은 보낸 날부터 30일 동안 쓸 수 있습니다. 같은 서류는 메일 아래쪽 첨부 파일로도 받으실 수 있습니다."
              : "링크가 잘못되었거나 서류가 내려졌습니다. 메일 아래쪽 첨부 파일로 받으실 수 있습니다."}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-mute">다시 필요하시면 받으신 메일에 회신해 주세요. 새로 보내 드리겠습니다.</p>
        </div>
      </section>
    </main>
  );
}
