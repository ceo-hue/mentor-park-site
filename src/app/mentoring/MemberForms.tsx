"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { requestLogin, signupApplication, signupCompany, type MemberState } from "./member-actions";
import { T, Tag } from "./ui";

const INPUT = "w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-base leading-snug outline-none focus:border-planet-ink";
const PRIMARY = `rounded-full bg-gradient-to-r from-[#3a74e0] to-[#5a63e6] px-6 py-2.5 text-white disabled:opacity-50 ${T.strong}`;

function Message({ state }: { state: MemberState }) {
  if (state.error) return (
    <p role="alert" className={`rounded-xl bg-[#fdecec] px-3.5 py-2.5 ${T.small} font-semibold text-[#b33d3d]`}>
      {state.error}
      {state.unknown && <> <Link href="/mentoring/signup" className="underline underline-offset-2">회원가입 하기 →</Link></>}
    </p>
  );
  if (state.message) return <p role="status" className={`rounded-xl bg-[#e8f3ec] px-3.5 py-2.5 ${T.small} font-semibold text-[#23663c]`}>{state.message}</p>;
  return null;
}

function Field({ name, en, label, type = "text", required, placeholder, max, area, auto }: {
  name: string; en: string; label: string; type?: string; required?: boolean; placeholder?: string; max: number; area?: boolean; auto?: string;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline gap-2"><Tag>{en}</Tag><span className={`${T.small} text-mute`}>{label}{required ? "" : " (선택)"}</span></span>
      {area
        ? <textarea name={name} rows={4} maxLength={max} required={required} placeholder={placeholder} className={`mt-2 ${INPUT}`} />
        : <input name={name} type={type} maxLength={max} required={required} placeholder={placeholder} autoComplete={auto} className={`mt-2 ${INPUT}`} />}
    </label>
  );
}

const Honeypot = () => <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />;
const Agree = () => (
  <label className={`flex items-start gap-2 ${T.small} text-mute`}>
    <input type="checkbox" name="agree" required className="mt-0.5 size-4 accent-[#3a74e0]" />
    <span>이름·이메일·연락처를 회원 확인과 서비스 안내에만 쓰는 데 동의합니다. 탈퇴를 요청하면 지웁니다.</span>
  </label>
);

/** 하나의 로그인 문: 이메일만 적으면 역할에 맞는 워크스페이스 링크가 간다 */
export function LoginForm() {
  const [state, action, pending] = useActionState<MemberState, FormData>(requestLogin, {});
  return (
    <form action={action} className="mt-5 grid gap-3">
      <Honeypot />
      <Field name="email" en="EMAIL" label="가입한 이메일" type="email" required max={120} placeholder="name@company.com" auto="email" />
      <div><button type="submit" disabled={pending} className={PRIMARY}>{pending ? "보내는 중…" : "로그인 링크 받기"}</button></div>
      <Message state={state} />
    </form>
  );
}

const KINDS = [
  { id: "company", label: "기업 · 예비창업", note: "지원사업·투자자·멘토 찾기와 내 멘토링" },
  { id: "mentor", label: "멘토", note: "승인 후 멘토 워크스페이스" },
  { id: "org", label: "기관 담당자", note: "승인 후 기관 워크스페이스" },
] as const;
type Kind = (typeof KINDS)[number]["id"];

/** 회원가입: 기업은 바로 가입, 멘토·기관은 가입 신청(승인제) */
export function SignupForms({ initial = "company" }: { initial?: Kind }) {
  const [kind, setKind] = useState<Kind>(initial);
  return (
    <div className="mt-5">
      <div role="tablist" aria-label="가입 구분" className="grid gap-2 sm:grid-cols-3">
        {KINDS.map((k) => (
          <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} onClick={() => setKind(k.id)}
            className={`rounded-2xl border px-4 py-3 text-left transition ${kind === k.id ? "border-planet-ink bg-[#eef3ff]" : "border-ink/12 bg-white hover:border-ink/30"}`}>
            <span className={`block ${T.strong}`}>{k.label}</span>
            <span className={`mt-0.5 block ${T.small} text-mute`}>{k.note}</span>
          </button>
        ))}
      </div>
      {kind === "company" ? <CompanySignup /> : <ApplicationSignup key={kind} kind={kind} />}
    </div>
  );
}

function CompanySignup() {
  const [state, action, pending] = useActionState<MemberState, FormData>(signupCompany, {});
  return (
    <form action={action} className="mt-6 grid gap-4 sm:grid-cols-2">
      <Honeypot />
      <div className="sm:col-span-2"><Field name="email" en="EMAIL" label="이메일 (로그인에 씁니다)" type="email" required max={120} auto="email" placeholder="name@company.com" /></div>
      <Field name="person" en="NAME" label="이름" required max={40} auto="name" />
      <Field name="phone" en="PHONE" label="휴대폰" type="tel" max={30} auto="tel" />
      <Field name="company" en="COMPANY" label="회사 이름" max={80} placeholder="예비창업이면 비워 두세요" auto="organization" />
      <Field name="item" en="ITEM" label="아이템 한 줄" max={200} placeholder="무엇을 만드는지" />
      <div className="sm:col-span-2 grid gap-3">
        <p className={`${T.small} text-mute`}>멘토링을 신청한 적이 있다면 그때 적은 이메일로 가입하세요. 지난 멘토링 기록이 그대로 이어집니다. 비밀번호는 없습니다. 로그인할 때마다 메일로 링크를 받습니다.</p>
        <Agree />
        <div><button type="submit" disabled={pending} className={PRIMARY}>{pending ? "보내는 중…" : "가입하기"}</button></div>
        <Message state={state} />
      </div>
    </form>
  );
}

function ApplicationSignup({ kind }: { kind: "mentor" | "org" }) {
  const [state, action, pending] = useActionState<MemberState, FormData>(signupApplication, {});
  const mentor = kind === "mentor";
  return (
    <form action={action} className="mt-6 grid gap-4 sm:grid-cols-2">
      <Honeypot />
      <input type="hidden" name="kind" value={kind} />
      <div className="sm:col-span-2"><Field name="email" en="EMAIL" label="이메일 (로그인에 씁니다)" type="email" required max={120} auto="email" placeholder="name@company.com" /></div>
      <Field name="name" en="NAME" label="이름" required max={40} auto="name" />
      <Field name="phone" en="PHONE" label="휴대폰" type="tel" max={30} auto="tel" />
      <Field name="org" en={mentor ? "COMPANY" : "AGENCY"} label={mentor ? "소속" : "기관명"} required max={80} auto="organization" />
      <Field name="title" en="TITLE" label="직책" max={40} />
      <div className="sm:col-span-2"><Field name="note" en={mentor ? "EXPERTISE" : "PROGRAM"} label={mentor ? "전문 분야와 간단한 소개" : "맡고 계신 사업·프로그램"} area max={1000} /></div>
      <div className="sm:col-span-2 grid gap-3">
        <p className={`${T.small} text-mute`}>{mentor
          ? "운영자가 확인하고 멘토로 등록하면, 로그인 화면에서 이 이메일로 멘토 워크스페이스에 들어올 수 있습니다."
          : "운영자가 확인하고 맡으신 프로젝트의 담당자로 등록하면, 로그인 화면에서 이 이메일로 진행 현황과 보고서를 볼 수 있습니다."}</p>
        <Agree />
        <div><button type="submit" disabled={pending} className={PRIMARY}>{pending ? "보내는 중…" : "가입 신청하기"}</button></div>
        <Message state={state} />
      </div>
    </form>
  );
}
