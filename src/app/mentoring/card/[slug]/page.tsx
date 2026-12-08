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

const action = "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl border border-ink/10 bg-white text-xs font-bold text-ink hover:border-planet-ink hover:text-planet-ink";

export default async function CardPage({ params }: { params: Promise<{ slug: string }> }) {
  await mentorsReady();
  const m = findMentor((await params).slug);
  if (!m) notFound();
  const card = cardOf(m);
  const tel = telDigits(card.phone);

  return (
    <main className="mx-auto max-w-md px-5 pb-6 pt-6">
      {/* 명함 */}
      <section aria-label={`${card.name} 명함`} className="overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#0f1b33] via-[#1c3a6b] to-[#215a98] p-6 text-white shadow-[0_18px_40px_-18px_rgba(15,27,51,0.6)]">
        <div className="flex items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.photo} alt="" width={600} height={800} className="h-24 w-[4.5rem] shrink-0 rounded-2xl object-cover ring-2 ring-white/25" />
          <div className="min-w-0 pt-1">
            <p className="text-xs font-bold tracking-[0.2em] text-white/60">{card.org || "ONAIR PLANET"}</p>
            <h1 className="mt-1 text-3xl font-black leading-tight">
              {card.name}
              {card.role && <span className="ml-2 text-base font-bold text-white/80">{card.role}</span>}
            </h1>
            {(card.hanja || card.en) && <p className="mt-0.5 text-xs text-white/60">{[card.hanja, card.en].filter(Boolean).join(" · ")}</p>}
            <p className="mt-2 text-sm font-semibold text-white/85">{card.title}</p>
          </div>
        </div>
        <dl className="mt-5 space-y-1.5 border-t border-white/15 pt-4 text-sm">
          {card.phone && <div className="flex gap-3"><dt className="w-12 shrink-0 text-white/55">휴대폰</dt><dd className="font-semibold">{card.phone}</dd></div>}
          {card.email && <div className="flex gap-3"><dt className="w-12 shrink-0 text-white/55">이메일</dt><dd className="min-w-0 break-all font-semibold">{card.email}</dd></div>}
          {card.web && <div className="flex gap-3"><dt className="w-12 shrink-0 text-white/55">웹</dt><dd className="min-w-0 break-all font-semibold">{card.web.replace(/^https?:\/\//, "")}</dd></div>}
        </dl>
      </section>

      {/* 바로 연락 */}
      <nav aria-label="바로 연락하기" className="mt-4 grid grid-cols-4 gap-2">
        {tel && <a href={`tel:${tel}`} className={action}><span aria-hidden="true" className="text-lg">📞</span>전화</a>}
        {tel && <a href={`sms:${tel}`} className={action}><span aria-hidden="true" className="text-lg">💬</span>문자</a>}
        {card.email && <a href={`mailto:${card.email}`} className={action}><span aria-hidden="true" className="text-lg">✉️</span>메일</a>}
        {card.web && <a href={card.web} target="_blank" rel="noopener noreferrer" className={action}><span aria-hidden="true" className="text-lg">🌐</span>웹사이트</a>}
      </nav>

      <a href={vcardPath(card.slug)} className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-full bg-planet-ink px-5 text-[15px] font-bold text-white hover:brightness-110">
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
