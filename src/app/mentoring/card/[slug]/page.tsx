import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findMentor } from "@/content/mentors";
import { mentorPageClosed } from "@/lib/site/mentor-closed";
import { specialties } from "@/content/site";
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
  if (!m || (await mentorPageClosed(m.slug))) return { title: "명함 | 온에어플래닛", robots: { index: false, follow: false } };
  const card = cardOf(m);
  const title = `${card.name} ${card.role || card.title} · 명함`;
  const description = [card.org, card.title, card.summary].filter(Boolean).join(" · ").slice(0, 160);
  return { title: `${title} | 온에어플래닛`, description, openGraph: { title, description, images: [card.photo] }, robots: { index: false } };
}

const action = "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl border border-ink/10 bg-white text-xs font-bold text-ink hover:border-planet-ink hover:text-planet-ink";

export default async function CardPage({ params }: { params: Promise<{ slug: string }> }) {
  await mentorsReady();
  const m = findMentor((await params).slug);
  if (!m || (await mentorPageClosed(m.slug))) notFound();
  const card = cardOf(m);
  const tel = telDigits(card.phone);

  return (
    <main className="mx-auto max-w-md px-5 pb-6 pt-6">
      {/* 명함: 관리 화면 머리띠와 같은 홀로그램 파스텔 + 도트 (사이트 상징) */}
      <section
        aria-label={`${card.name} 명함`}
        className="holo holo-dots overflow-hidden rounded-[1.75rem] p-6 text-ink shadow-[0_22px_44px_-22px_rgba(33,90,152,0.55)] ring-1 ring-ink/10"
      >
        <div className="flex items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.photo} alt="" width={600} height={800} className="h-24 w-[4.5rem] shrink-0 rounded-2xl object-cover shadow-[0_8px_18px_-10px_rgba(10,15,28,0.5)] ring-2 ring-white" />
          <div className="min-w-0 pt-1">
            <p className="text-xs font-bold tracking-[0.2em] text-planet-ink">{card.org || "ONAIR PLANET"}</p>
            <h1 className="mt-1 text-3xl font-black leading-tight">
              {card.name}
              {card.role && <span className="ml-2 text-base font-bold text-ink/70">{card.role}</span>}
            </h1>
            {(card.hanja || card.en) && <p className="mt-0.5 text-xs text-mute">{[card.hanja, card.en].filter(Boolean).join(" · ")}</p>}
            <p className="mt-2 text-sm font-semibold text-ink/80">{card.title}</p>
          </div>
        </div>
        <dl className="mt-5 space-y-1.5 rounded-2xl bg-white/60 px-4 py-3.5 text-sm ring-1 ring-white/80 backdrop-blur-sm">
          {card.phone && <div className="flex gap-3"><dt className="w-12 shrink-0 text-mute">휴대폰</dt><dd className="font-bold">{card.phone}</dd></div>}
          {card.email && (card.siteEmail ? (
            <div className="flex gap-3"><dt className="w-12 shrink-0 text-mute">문의</dt><dd className="min-w-0 break-all"><span className="font-bold">{card.email}</span><span className="mt-0.5 block text-xs text-mute">온에어플래닛 사이트 문의 메일 · 멘토에게 전해 드립니다</span></dd></div>
          ) : (
            <div className="flex gap-3"><dt className="w-12 shrink-0 text-mute">이메일</dt><dd className="min-w-0 break-all font-bold">{card.email}</dd></div>
          ))}
          {card.web && <div className="flex gap-3"><dt className="w-12 shrink-0 text-mute">웹</dt><dd className="min-w-0 break-all font-bold">{card.web.replace(/^https?:\/\//, "")}</dd></div>}
        </dl>
      </section>

      {/* 바로 연락 */}
      <nav aria-label="바로 연락하기" className="mt-4 grid grid-cols-4 gap-2">
        {tel && <a href={`tel:${tel}`} className={action}><span aria-hidden="true" className="text-lg">📞</span>전화</a>}
        {tel && <a href={`sms:${tel}`} className={action}><span aria-hidden="true" className="text-lg">💬</span>문자</a>}
        {card.email && <a href={`mailto:${card.email}${card.siteEmail ? `?subject=${encodeURIComponent(`[멘토링 문의] ${card.name} 멘토`)}` : ""}`} className={action}><span aria-hidden="true" className="text-lg">✉️</span>{card.siteEmail ? "문의 메일" : "메일"}</a>}
        {card.web && <a href={card.web} target="_blank" rel="noopener noreferrer" className={action}><span aria-hidden="true" className="text-lg">🌐</span>웹사이트</a>}
      </nav>

      <a href={vcardPath(card.slug)} className="holo holo-dots mt-3 flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-black text-planet-ink shadow-[0_10px_22px_-14px_rgba(33,90,152,0.7)] ring-1 ring-ink/10 hover:ring-planet-ink/40">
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

      {/* 전문 분야 3가지 (멘토 프로필의 EXPERTISE와 같다). 보여 주지 않는 멘토는 소개 글 */}
      {m.profile?.specialties ? (
        <section aria-label="전문 분야" className="mt-5">
          <h2 className="px-1 font-display text-lg tracking-wide text-planet-ink">EXPERTISE</h2>
          <ul className="mt-2 grid grid-cols-3 gap-2">
            {specialties.map((s, i) => (
              <li key={s.id} className="overflow-hidden rounded-2xl border border-ink/10 bg-white">
                <div className="holo holo-dots flex h-8 items-end px-3 pb-1" aria-hidden="true">
                  <span className="font-display text-sm text-planet-ink/80">0{i + 1}</span>
                </div>
                <div className="px-3 pb-3 pt-2">
                  <p className="text-[13px] font-black leading-snug">{s.title}</p>
                  <p className="mt-1 text-[11px] leading-snug text-mute">{s.outcome}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        card.summary && <p className="mt-5 rounded-2xl bg-white px-4 py-3.5 text-sm leading-relaxed text-ink/80">{card.summary}</p>
      )}

      {/* 명함 교환 */}
      <CardExchangeForm slug={card.slug} mentorName={card.name} />
    </main>
  );
}
