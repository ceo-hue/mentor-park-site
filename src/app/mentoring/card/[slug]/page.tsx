import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findMentor } from "@/content/mentors";
import { cardOf, telDigits, vcardPath } from "@/lib/mentoring/card";
import { mentorsReady } from "@/lib/mentoring/store";
import { CardExchangeForm } from "./CardExchangeForm";

/**
 * 디지털 명함 (공개): 만난 자리에서 QR로, 또는 카카오톡·문자로 건넨다.
 * 받은 사람은 전화·문자·메일을 바로 하고, '연락처에 저장'으로 휴대폰에 저장하고, 자기 명함도 남길 수 있다.
 */

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  await mentorsReady();
  const m = findMentor((await params).slug);
  if (!m) return { title: "명함 | 온에어플래닛" };
  const card = cardOf(m);
  const title = `${card.name} ${card.role || card.title} · 명함`;
  const description = [card.org, card.title, card.summary].filter(Boolean).join(" · ").slice(0, 160);
  return { title: `${title} | 온에어플래닛`, description, openGraph: { title, description, images: [card.photo] }, robots: { index: false } };
}

/** 사이트 제목 글씨와 같은 색 (파랑 → 보라 → 청록)으로 겹겹이 칠한 명함 배경 */
const CARD_BG = [
  "radial-gradient(120% 80% at 100% 0%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 45%)",
  "radial-gradient(90% 70% at 0% 100%, rgba(21,149,173,0.85) 0%, rgba(21,149,173,0) 60%)",
  "radial-gradient(70% 60% at 85% 85%, rgba(116,84,240,0.9) 0%, rgba(116,84,240,0) 65%)",
  "linear-gradient(135deg, #1f4f9a 0%, #3a74e0 45%, #5a63e6 75%, #7454f0 100%)",
].join(", ");

const GRADIENT_BTN = "bg-gradient-to-r from-[#3a74e0] via-[#5a63e6] to-[#7454f0] shadow-[0_10px_22px_-12px_rgba(90,99,230,0.9)] hover:brightness-110";

const action = "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl border border-ink/10 bg-white text-xs font-bold text-ink hover:border-planet-ink hover:text-planet-ink";

export default async function CardPage({ params }: { params: Promise<{ slug: string }> }) {
  await mentorsReady();
  const m = findMentor((await params).slug);
  if (!m) notFound();
  const card = cardOf(m);
  const tel = telDigits(card.phone);

  return (
    <main className="mx-auto max-w-md bg-[radial-gradient(90%_40%_at_50%_0%,rgba(156,196,255,0.45),transparent)] px-5 pb-6 pt-6">
      {/* 명함 */}
      <section
        aria-label={`${card.name} 명함`}
        style={{ backgroundImage: CARD_BG }}
        className="relative isolate overflow-hidden rounded-[1.75rem] p-6 text-white shadow-[0_24px_48px_-20px_rgba(58,84,224,0.75)] ring-1 ring-white/20"
      >
        {/* 행성 궤도 장식 */}
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 -z-10 size-56 rounded-full border border-white/15" />
        <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-10 -z-10 size-36 rounded-full border border-white/10" />
        <span aria-hidden="true" className="pointer-events-none absolute right-10 top-6 -z-10 size-2 rounded-full bg-white/70 shadow-[0_0_12px_4px_rgba(255,255,255,0.45)]" />
        <div className="flex items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.photo} alt="" width={600} height={800} className="h-24 w-[4.5rem] shrink-0 rounded-2xl object-cover shadow-[0_8px_18px_-8px_rgba(10,15,28,0.6)] ring-2 ring-white/40" />
          <div className="min-w-0 pt-1">
            <p className="text-xs font-bold tracking-[0.2em] text-white/75">{card.org || "ONAIR PLANET"}</p>
            <h1 className="mt-1 text-3xl font-black leading-tight">
              {card.name}
              {card.role && <span className="ml-2 text-base font-bold text-white/80">{card.role}</span>}
            </h1>
            {(card.hanja || card.en) && <p className="mt-0.5 text-xs text-white/75">{[card.hanja, card.en].filter(Boolean).join(" · ")}</p>}
            <p className="mt-2 text-sm font-semibold text-white/85">{card.title}</p>
          </div>
        </div>
        <dl className="mt-5 space-y-1.5 rounded-2xl bg-white/10 px-4 py-3.5 text-sm ring-1 ring-white/15 backdrop-blur-sm">
          {card.phone && <div className="flex gap-3"><dt className="w-12 shrink-0 text-white/70">휴대폰</dt><dd className="font-semibold">{card.phone}</dd></div>}
          {card.email && <div className="flex gap-3"><dt className="w-12 shrink-0 text-white/70">이메일</dt><dd className="min-w-0 break-all font-semibold">{card.email}</dd></div>}
          {card.web && <div className="flex gap-3"><dt className="w-12 shrink-0 text-white/70">웹</dt><dd className="min-w-0 break-all font-semibold">{card.web.replace(/^https?:\/\//, "")}</dd></div>}
        </dl>
      </section>

      {/* 바로 연락 */}
      <nav aria-label="바로 연락하기" className="mt-4 grid grid-cols-4 gap-2">
        {tel && <a href={`tel:${tel}`} className={action}><span aria-hidden="true" className="text-lg">📞</span>전화</a>}
        {tel && <a href={`sms:${tel}`} className={action}><span aria-hidden="true" className="text-lg">💬</span>문자</a>}
        {card.email && <a href={`mailto:${card.email}`} className={action}><span aria-hidden="true" className="text-lg">✉️</span>메일</a>}
        {card.web && <a href={card.web} target="_blank" rel="noopener noreferrer" className={action}><span aria-hidden="true" className="text-lg">🌐</span>웹사이트</a>}
      </nav>

      <a href={vcardPath(card.slug)} className={`mt-3 flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold text-white ${GRADIENT_BTN}`}>
        <span aria-hidden="true">＋</span> 내 휴대폰 연락처에 저장
      </a>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Link href={`/mentoring/mentors/${card.slug}`} className="flex min-h-11 items-center justify-center rounded-full border border-planet-ink/40 bg-white px-4 text-sm font-bold text-planet-ink hover:border-planet-ink">
          멘토 프로필 보기
        </Link>
        <a href={`/mentoring/mentors/${card.slug}/pdf`} className="flex min-h-11 items-center justify-center rounded-full border border-planet-ink/40 bg-white px-4 text-sm font-bold text-planet-ink hover:border-planet-ink">
          프로필 PDF
        </a>
      </div>

      {card.summary && <p className="mt-5 rounded-2xl bg-white px-4 py-3.5 text-sm leading-relaxed text-ink/80">{card.summary}</p>}

      {/* 명함 교환 */}
      <CardExchangeForm slug={card.slug} mentorName={card.name} />
    </main>
  );
}
