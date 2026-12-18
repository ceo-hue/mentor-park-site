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

const SIGNUP = [
  { as: "company", label: "기업 회원가입", note: "예비창업 포함 · 바로 가입" },
  { as: "mentor", label: "멘토 가입 신청", note: "승인 후 이용" },
  { as: "org", label: "기관 가입 신청", note: "승인 후 이용" },
] as const;

/** 하나의 로그인 문: 기업 · 멘토 · 기관 모두 이메일로 들어온다. 로그인한 사람은 자기 워크스페이스로 간다 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const member = await currentMember();
  if (member) redirect("/universe");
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
        {/* 로그인이 안 되는 사람(아직 회원이 아닌 사람)은 여기서 회원가입으로 */}
        <div className="mt-6 rounded-2xl border border-ink/10 bg-[#f4f7ff] p-4 sm:p-5">
          <div className="flex items-baseline gap-2"><Tag>SIGN UP</Tag><span className={`${T.small} text-mute`}>처음이신가요?</span></div>
          <p className={`mt-2 ${T.strong}`}>로그인이 안 되면 먼저 회원가입을 해 주세요.</p>
          <p className={`mt-1 ${T.small} text-mute`}>기업·예비창업은 바로 가입되고, 멘토와 기관 담당자는 신청하면 운영자가 확인한 뒤 열어 드립니다.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {SIGNUP.map((x) => (
              <Link key={x.as} href={`/mentoring/signup${x.as === "company" ? "" : `?as=${x.as}`}`}
                className={`rounded-xl border px-3.5 py-2.5 transition hover:border-planet-ink ${x.as === "company" ? "border-transparent bg-gradient-to-r from-[#3a74e0] to-[#5a63e6] text-white" : "border-ink/15 bg-white"}`}>
                <span className={`block ${T.strong}`}>{x.label} →</span>
                <span className={`block ${T.small} ${x.as === "company" ? "text-white/80" : "text-mute"}`}>{x.note}</span>
              </Link>
            ))}
          </div>
        </div>
        <details className="mt-4">
          <summary className={`w-fit cursor-pointer ${T.small} font-bold text-mute`}>멘토 비밀번호로 로그인</summary>
          <div className="mt-4"><MentorLoginForm mentors={mentorLoginOptions} space /></div>
        </details>
      </section>
    </main>
  );
}
