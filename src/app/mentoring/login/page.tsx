import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { mentorLoginOptions } from "@/content/mentors";
import { currentMember } from "@/lib/mentoring/member";
import { mentorsReady } from "@/lib/mentoring/store";
import { LoginForm } from "../MemberForms";
import { MentorLoginForm } from "../MentorLoginForm";
import { T, Tag } from "../ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "로그인 | 온에어플래닛", robots: { index: false, follow: false } };

/** 하나의 로그인 문: 기업 · 멘토 · 기관 모두 이메일로 들어온다. 로그인한 사람은 자기 워크스페이스로 간다 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const member = await currentMember();
  if (member) redirect(member.home);
  const expired = (await searchParams).expired;
  await mentorsReady();
  return (
    <main className="mx-auto max-w-xl px-5 pt-8 md:px-8">
      <div className="holo relative flex min-h-24 items-end overflow-hidden rounded-2xl px-5 pb-3 pt-4 md:min-h-28 md:px-7">
        <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />
        <span aria-hidden="true" className="relative font-display text-[clamp(2.75rem,7vw,5rem)] leading-none text-white/90">LOGIN</span>
      </div>
      <section className="motion-surface mt-4 p-5 sm:p-7">
        <div className="flex items-baseline gap-2"><Tag>MEMBER</Tag><span className={`${T.small} text-mute`}>기업 · 멘토 · 기관</span></div>
        <h1 className="mt-2 text-xl font-bold">로그인</h1>
        <div className="mt-3 h-1 w-9 rounded-full bg-gradient-to-r from-[#3a74e0] to-[#5a63e6]" />
        <p className={`mt-4 ${T.body} text-mute`}>가입한 이메일을 적으면 로그인 링크를 메일로 보내 드립니다. 비밀번호는 없습니다. 기업, 멘토, 기관 중 이메일에 맞는 워크스페이스로 바로 들어갑니다.</p>
        {expired && <p role="alert" className={`mt-3 rounded-xl bg-[#fdecec] px-3.5 py-2.5 ${T.small} text-[#9a3030]`}>링크가 만료되었거나 올바르지 않습니다. 새 링크를 받아 주세요.</p>}
        <LoginForm />
        <p className={`mt-6 border-t border-ink/10 pt-4 ${T.small} text-mute`}>
          아직 회원이 아니신가요? <Link href="/mentoring/signup" className="font-bold text-planet-ink">회원가입 →</Link>
        </p>
        <details className="mt-4">
          <summary className={`w-fit cursor-pointer ${T.small} font-bold text-mute`}>멘토 비밀번호로 로그인</summary>
          <div className="mt-4"><MentorLoginForm mentors={mentorLoginOptions} /></div>
        </details>
      </section>
    </main>
  );
}
