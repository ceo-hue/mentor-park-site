import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readUnsubscribeToken } from "@/lib/mentoring/unsubscribe";
import { unsubscribe } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "메일 수신거부 | 온에어플래닛", robots: { index: false, follow: false } };

/** 앞 한두 글자만 보이게 가린다 (예: ab***@gmail.com, a***@example.com) */
const mask = (email: string) => {
  const [local, domain] = email.split("@");
  return `${local.slice(0, local.length > 3 ? 2 : 1)}***@${domain ?? ""}`;
};

/** 고객 메일의 수신거부: 한 번 누르면 이후 웹진·제안서 등 고객 메일을 보내지 않는다 */
export default async function UnsubscribePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string }> }) {
  const { token } = await params;
  const who = readUnsubscribeToken(token);
  if (!who) notFound();
  const done = (await searchParams).done === "1";
  return (
    <main className="mx-auto max-w-xl px-5 py-12">
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
          <span className="font-display text-5xl leading-none text-white/90">MAIL</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="p-6 sm:p-8">
          <h1 className="text-2xl font-black">메일 수신거부</h1>
          {done ? (
            <p className="mt-3 text-sm leading-relaxed text-mute">
              {mask(who.email)} 주소로는 앞으로 온에어플래닛의 소식·홍보 메일을 보내지 않습니다. 진행 중인 멘토링의 일정 안내는 계속 받으실 수 있습니다.
            </p>
          ) : (
            <>
              <p className="mt-3 text-sm leading-relaxed text-mute">
                {mask(who.email)} 주소로 보내는 온에어플래닛의 웹진·제안서 등 소식·홍보 메일을 더 이상 받지 않으시겠어요?
              </p>
              <form action={unsubscribe} className="mt-5">
                <input type="hidden" name="token" value={token} />
                <button type="submit" className="rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-planet-ink">수신거부하기</button>
              </form>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
