import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentMember } from "@/lib/mentoring/member";
import { SignupForms } from "../MemberForms";
import { T, Tag } from "../ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "회원가입 | 온에어플래닛", description: "기업·예비창업은 바로 가입하고, 멘토와 기관 담당자는 가입 신청 후 승인됩니다." };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const member = await currentMember();
  if (member) redirect(member.home);
  const as = (await searchParams).as;
  const initial = as === "mentor" || as === "org" ? as : "company";
  return (
    <main className="mx-auto max-w-3xl px-5 pt-8 md:px-8">
      <div className="holo relative flex min-h-24 items-end overflow-hidden rounded-2xl px-5 pb-3 pt-4 md:min-h-28 md:px-7">
        <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />
        <span aria-hidden="true" className="relative font-display text-[clamp(2.75rem,7vw,5rem)] leading-none text-white/90">SIGN UP</span>
      </div>
      <section className="motion-surface mt-4 p-5 sm:p-7">
        <div className="flex items-baseline gap-2"><Tag>MEMBER</Tag><span className={`${T.small} text-mute`}>회원가입</span></div>
        <h1 className="mt-2 text-xl font-bold">온에어플래닛 회원가입</h1>
        <div className="mt-3 h-1 w-9 rounded-full bg-gradient-to-r from-[#3a74e0] to-[#5a63e6]" />
        <p className={`mt-4 ${T.body} text-mute`}>기업과 예비창업자는 바로 가입하고, 멘토와 기관 담당자는 가입을 신청하면 운영자가 확인한 뒤 열어 드립니다.</p>
        <SignupForms initial={initial} />
        <p className={`mt-6 border-t border-ink/10 pt-4 ${T.small} text-mute`}>
          이미 회원이신가요? <Link href="/mentoring/login" className="font-bold text-planet-ink">로그인 →</Link>
        </p>
      </section>
    </main>
  );
}
