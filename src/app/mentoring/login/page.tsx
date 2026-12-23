import { Dawn } from "@/components/ui/toggles/Marks";
import { returnPath } from "@/lib/mentoring/return-path";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { mentorLoginOptions } from "@/content/mentors";
import { currentMember } from "@/lib/mentoring/member";
import { mentorsReady } from "@/lib/mentoring/store";
import { LoginForm } from "../MemberForms";
import { MentorLoginForm } from "../MentorLoginForm";
import { T } from "../ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "로그인 · 회원가입 | 온에어플래닛", robots: { index: false, follow: false } };

/** 하나의 로그인 문: 기업 · 멘토 · 기관 모두 이메일로 들어온다. 로그인한 사람은 자기 워크스페이스로 간다 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string; join?: string; next?: string }> }) {
  const { expired, join, next: destination } = await searchParams;
  const next = returnPath(destination);
  if (await currentMember()) redirect(next ?? "/universe");
  await mentorsReady();
  return (
    <main className="mx-auto max-w-xl px-5 pt-8 md:px-8">
      <section className="motion-surface overflow-hidden">
        <header className="night-head px-5 pb-5 pt-7 sm:px-7">
          <span aria-hidden="true" className="night-word inline-block font-display text-[44px] leading-none tracking-[0.01em]">ACCOUNT</span>
          <h1 className="mt-2 text-lg font-bold">로그인 · 회원가입</h1>
        </header>
        <div className="p-5 pt-1 sm:p-7 sm:pt-2">
        <p className={`mt-4 ${T.body} text-mute`}>이메일 주소가 아이디입니다. 메일로 받은 링크를 열어 본인 인증을 완료해 주세요.</p>
        {expired && <p role="alert" className={`mt-3 rounded-xl bg-[#fdecec] px-3.5 py-2.5 ${T.small} text-[#9a3030]`}>링크가 만료되었거나 올바르지 않습니다. 새 링크를 받아 주세요.</p>}
        {next && <p className="mt-2 text-sm text-planet-ink">로그인하면 보시던 화면으로 돌아갑니다.</p>}
        <LoginForm join={join === "1"} next={next} />
        <details className="mt-4">
          <summary className={`flex min-h-10 w-fit cursor-pointer list-none items-center gap-2 ${T.small} font-bold text-mute [&::-webkit-details-marker]:hidden`}>멘토 비밀번호로 로그인<Dawn size={22} /></summary>
          <div className="mt-4"><MentorLoginForm mentors={mentorLoginOptions} space next={next} /></div>
        </details>
        </div>
      </section>
    </main>
  );
}
