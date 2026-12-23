"use client";

import { Orb } from "@/components/ui/Orb";
import planet from "@/components/ui/planet.module.css";
import { Consent } from "@/components/Consent";
import { useActionState, useState } from "react";
import { requestLogin, signupCompany, type MemberState } from "./member-actions";
import { T, Tag } from "./ui";

const INPUT = "w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-base leading-snug outline-none focus:border-planet-ink";
const LINK = "font-bold text-planet-ink underline-offset-4 hover:underline";

function Message({ state, onJoin }: { state: MemberState; onJoin?: () => void }) {
  if (state.error) return (
    <p role="alert" className={`rounded-xl bg-[#fdecec] px-3.5 py-2.5 ${T.small} font-semibold text-[#b33d3d]`}>
      {state.error}
      {state.unknown && onJoin && <> <button type="button" onClick={onJoin} className="underline underline-offset-2">이 이메일로 가입하기<Orb small /></button></>}
    </p>
  );
  if (state.message) return <p role="status" className={`rounded-xl bg-[#e8f3ec] px-3.5 py-2.5 ${T.small} font-semibold text-[#23663c]`}>{state.message}</p>;
  return null;
}

const Honeypot = () => <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />;

/**
 * 하나의 문: 이메일이 곧 아이디.
 * 회원은 로그인 링크를 받고, 처음인 사람은 같은 칸에서 이메일만으로 가입한다(기업·예비창업).
 * 회사 정보와 멘토·기관 신청은 가입 뒤 워크스페이스에서 한다.
 */
export function LoginForm({ join = false, next }: { join?: boolean; next?: string }) {
  const [joining, setJoining] = useState(join);
  const [email, setEmail] = useState("");
  const [loginState, loginAction, loginPending] = useActionState<MemberState, FormData>(requestLogin, {});
  const [joinState, joinAction, joinPending] = useActionState<MemberState, FormData>(signupCompany, {});
  const state = joining ? joinState : loginState;
  const pending = joining ? joinPending : loginPending;
  return (
    <div className="mt-5">
      <form action={joining ? joinAction : loginAction} className="grid gap-3">
        <Honeypot />
        {next && <input type="hidden" name="next" value={next} />}
        <label className="block">
          <span className="flex items-baseline gap-2"><Tag>EMAIL</Tag><span className={`${T.small} text-mute`}>이메일 · 아이디</span></span>
          <input name="email" type="email" required maxLength={120} placeholder="name@company.com" autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} className={`mt-2 ${INPUT}`} />
        </label>
        {joining ? <Consent kind="signup" /> : (
          <p className="text-sm leading-relaxed text-mute">
            로그인 링크 발송과 계정 확인에 이메일 주소를 사용합니다.{" "}
            <a href="/privacy#signup" target="_blank" rel="noopener noreferrer" className={LINK}>개인정보처리방침 보기 ↗</a>
          </p>
        )}
        <div><button type="submit" disabled={pending} className={planet.light}>{pending ? "보내는 중…" : joining ? "이메일로 가입하기" : "로그인 링크 받기"}<Orb /></button></div>
        <Message state={state} onJoin={joining ? undefined : () => setJoining(true)} />
      </form>
      <p className={`mt-5 border-t border-ink/10 pt-4 ${T.small} text-mute`}>
        {joining
          ? <>이미 회원이신가요? <button type="button" onClick={() => setJoining(false)} className={`${LINK} inline-flex min-h-10 items-center`}>로그인 링크 받기</button></>
          : <>처음이신가요? <button type="button" onClick={() => setJoining(true)} className={`${LINK} inline-flex min-h-10 items-center`}>이메일로 회원가입</button></>}
      </p>
    </div>
  );
}
