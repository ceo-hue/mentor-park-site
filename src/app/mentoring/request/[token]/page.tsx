import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getStore } from "@/lib/mentoring/store";
import { STATUS_LABEL, dateLabel, slotLabel } from "@/lib/mentoring/config";
import { defaultMentor, findMentor } from "@/content/mentors";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "멘토링 신청 상태 | 온에어플래닛", robots: { index: false, follow: false } };

const STEPS = ["신청 접수", "멘토 확인", "예약 확정"];

export default async function RequestStatusPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = getStore();
  const b = store ? await store.getBookingByToken(token) : null;
  if (!b) notFound();
  const mentor = findMentor(b.mentor) ?? defaultMentor;

  const step = b.status === "confirmed" ? 3 : b.status === "requested" ? 1 : 0;
  const tone =
    b.status === "confirmed"
      ? "bg-[#e7f6ee] text-[#1d7a4a]"
      : b.status === "requested"
        ? "bg-sky-1 text-planet-ink"
        : "bg-[#fdecec] text-[#b33d3d]";

  return (
    <main className="mx-auto max-w-2xl px-5 pt-10 md:px-8">
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
          <span className="font-display text-5xl leading-none text-white/90">REQUEST</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="p-6 md:p-8">
          <p className="motion-kicker">멘토링 신청 상태</p>
          <p className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-black ${tone}`}>{STATUS_LABEL[b.status]}</p>
          <h1 className="mt-4 text-2xl font-black">
            {dateLabel(b.date)} · {slotLabel(b.hour)}
          </h1>
          <p className="mt-1 text-sm text-mute">
            <b className="text-ink">{mentor.name} 멘토</b> · {b.name} · {b.org}
          </p>

          {(b.status === "requested" || b.status === "confirmed") && (
            <ol className="mt-6 grid grid-cols-3 gap-2">
              {STEPS.map((s, i) => (
                <li key={s} className={`rounded-xl px-3 py-2.5 text-center text-xs font-bold ${i < step || (i === 1 && step >= 1) ? "bg-ink text-white" : "bg-sky-0 text-mute"}`}>
                  <span className="block font-display text-lg leading-none">0{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          )}

          {b.status === "requested" && <p className="mt-5 text-sm leading-relaxed text-mute">멘토가 일정을 확인하고 있습니다. 확정되면 {b.email}로 알려 드립니다.</p>}
          {b.status === "confirmed" && <p className="mt-5 text-sm leading-relaxed">예약이 확정되었습니다. 이 시간에 뵙겠습니다.</p>}
          {b.status === "declined" && <p className="mt-5 text-sm leading-relaxed">신청하신 시간에는 진행이 어렵습니다. 다른 가능한 시간으로 다시 신청해 주세요.</p>}
          {b.mentor_note && <p className="mt-4 whitespace-pre-wrap rounded-xl bg-sky-0 p-4 text-sm">{b.mentor_note}</p>}

          {b.message && (
            <div className="mt-6 border-t border-ink/10 pt-4">
              <p className="motion-kicker">신청 내용</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-mute">{b.message}</p>
            </div>
          )}

          <Link href={`/mentoring/schedule?mentor=${mentor.slug}`} className="mt-6 inline-block text-sm font-bold text-planet-ink underline underline-offset-4">
            멘토링 일정 보기
          </Link>
        </div>
      </section>
      <p className="mt-3 text-center text-xs text-mute">이 페이지 주소는 신청하신 분만 아는 확인 링크입니다. 다른 사람과 공유하지 마세요.</p>
    </main>
  );
}
