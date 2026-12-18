"use client";

import { useActionState, useState } from "react";
import { COMPANY_LIMITS, type CompanyFields } from "@/lib/mentoring/company";
import { joinWithPassword, requestCompanyLink, saveCompanyInfo, type CompanyState } from "./actions";
import { signupApplication, type MemberState } from "../member-actions";
import { T, Tag } from "../ui";

const INPUT = "w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-base leading-snug outline-none focus:border-planet-ink";
const PRIMARY = `rounded-full bg-gradient-to-r from-[#3a74e0] to-[#5a63e6] px-6 py-2.5 text-white disabled:opacity-50 ${T.strong}`;

function Message({ state }: { state: CompanyState }) {
  if (state.error) return <p role="alert" className={`rounded-xl bg-[#fdecec] px-3.5 py-2.5 ${T.small} font-semibold text-[#b33d3d]`}>{state.error}</p>;
  if (state.message) return <p role="status" className={`rounded-xl bg-[#e7f6ee] px-3.5 py-2.5 ${T.small} text-[#1d6a45]`}>{state.message}</p>;
  return null;
}

/** 로그인: 이메일을 적으면 로그인 링크를 메일로 보낸다 */
export function CompanyLinkForm() {
  const [state, action, pending] = useActionState<CompanyState, FormData>(requestCompanyLink, {});
  return (
    <form action={action} className="mt-5 grid gap-3">
      {/* 자동 입력 방지 */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <label className="block">
        <span className="flex items-baseline gap-2"><Tag>EMAIL</Tag><span className={`${T.small} text-mute`}>멘토링을 신청한 이메일</span></span>
        <input name="email" type="email" required maxLength={120} autoComplete="email" placeholder="name@company.com" className={`mt-2 ${INPUT}`} />
      </label>
      <div><button type="submit" disabled={pending} className={PRIMARY}>{pending ? "보내는 중…" : "로그인 링크 받기"}</button></div>
      <Message state={state} />
    </form>
  );
}

const FIELDS: { key: keyof CompanyFields; en: string; label: string; placeholder?: string; type?: string; wide?: boolean; area?: boolean }[] = [
  { key: "company", en: "COMPANY", label: "회사 이름", placeholder: "예비창업이면 비워 두세요" },
  { key: "person", en: "NAME", label: "담당자 이름" },
  { key: "title", en: "TITLE", label: "직함", placeholder: "예: 대표" },
  { key: "phone", en: "PHONE", label: "휴대폰", type: "tel" },
  { key: "item", en: "ITEM", label: "아이템", placeholder: "무엇을 만드는지 한 줄", wide: true },
  { key: "target", en: "TARGET", label: "타깃 고객", placeholder: "누구의 어떤 문제를 푸는지", wide: true },
  { key: "website", en: "WEB", label: "웹사이트", placeholder: "https://", wide: true },
  { key: "intro", en: "ABOUT", label: "회사 소개", placeholder: "멘토가 미리 알면 좋은 내용을 적어 주세요", wide: true, area: true },
];

/** 기업 정보: 담당 멘토의 고객 카드에도 반영된다 */
export function CompanyInfoForm({ initial }: { initial: CompanyFields }) {
  const [state, action, pending] = useActionState<CompanyState, FormData>(saveCompanyInfo, {});
  // 저장에 실패해도 적은 값이 지워지지 않도록 직접 들고 있는다
  const [v, setV] = useState(initial);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {FIELDS.map((f) => (
        <label key={f.key} className={`block ${f.wide ? "sm:col-span-2" : ""}`}>
          <span className="flex items-baseline gap-2"><Tag>{f.en}</Tag><span className={`${T.small} text-mute`}>{f.label}</span></span>
          {f.area ? (
            <textarea name={f.key} rows={4} maxLength={COMPANY_LIMITS[f.key]} value={v[f.key]} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} className={`mt-2 resize-y ${INPUT}`} />
          ) : (
            <input name={f.key === "website" ? "website_url" : f.key} type={f.type ?? "text"} maxLength={COMPANY_LIMITS[f.key]} value={v[f.key]} placeholder={f.placeholder} required={f.key === "person"} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} className={`mt-2 ${INPUT}`} />
          )}
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? "저장 중…" : "기업 정보 저장"}</button>
        <Message state={state} />
      </div>
    </form>
  );
}

/** 프로젝트 참가: 안내받은 프로젝트 비밀번호를 넣으면 그 프로젝트 신청 화면으로 간다 */
export function JoinProjectCard() {
  const [state, action, pending] = useActionState<CompanyState, FormData>(joinWithPassword, {});
  return (
    <form action={action} className="motion-surface flex flex-wrap items-end gap-3 p-4 sm:p-6">
      <label className="block min-w-0 flex-1 basis-60">
        <span className="flex items-baseline gap-2"><Tag>JOIN</Tag><span className={`${T.small} text-mute`}>새 프로젝트 참가 · 안내받은 프로젝트 비밀번호</span></span>
        <input name="password" type="password" required maxLength={128} autoComplete="off" placeholder="프로젝트 비밀번호" className={`mt-2 ${INPUT}`} />
      </label>
      <button type="submit" disabled={pending} className={PRIMARY}>{pending ? "확인 중…" : "참가하기"}</button>
      <div className="basis-full empty:hidden"><Message state={state} /></div>
    </form>
  );
}

const ROLES = [
  { id: "mentor", label: "멘토 신청", note: "멘토단으로 활동하고 멘토 오피스를 써요" },
  { id: "org", label: "기관 담당자 신청", note: "맡은 사업의 진행 현황과 보고서를 봐요" },
] as const;

/** 멘토·기관 신청: 가입한 이메일 그대로 신청하고, 운영자가 승인하면 오피스가 열린다 */
export function RoleApply() {
  const [kind, setKind] = useState<"mentor" | "org" | null>(null);
  return (
    <div className="motion-surface p-4 sm:p-6">
      <div className="grid gap-2 sm:grid-cols-2">
        {ROLES.map((r) => (
          <button key={r.id} type="button" aria-pressed={kind === r.id} onClick={() => setKind(kind === r.id ? null : r.id)}
            className={`rounded-2xl border px-4 py-3 text-left transition ${kind === r.id ? "border-planet-ink bg-[#eef3ff]" : "border-ink/12 bg-white hover:border-ink/30"}`}>
            <span className={`block ${T.strong}`}>{r.label} →</span>
            <span className={`mt-0.5 block ${T.small} text-mute`}>{r.note}</span>
          </button>
        ))}
      </div>
      {kind && <RoleForm key={kind} kind={kind} />}
    </div>
  );
}

function RoleForm({ kind }: { kind: "mentor" | "org" }) {
  const [state, action, pending] = useActionState<MemberState, FormData>(signupApplication, {});
  const mentor = kind === "mentor";
  const field = (name: string, en: string, label: string, max: number, required = false) => (
    <label className="block">
      <span className="flex items-baseline gap-2"><Tag>{en}</Tag><span className={`${T.small} text-mute`}>{label}{required ? "" : " (선택)"}</span></span>
      <input name={name} maxLength={max} required={required} className={`mt-2 ${INPUT}`} />
    </label>
  );
  return (
    <form action={action} className="mt-5 grid gap-4 border-t border-ink/10 pt-5 sm:grid-cols-2">
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <input type="hidden" name="kind" value={kind} />
      {field("name", "NAME", "이름", 40, true)}
      {field("phone", "PHONE", "휴대폰", 30)}
      {field("org", mentor ? "COMPANY" : "AGENCY", mentor ? "소속" : "기관명", 80, true)}
      {field("title", "TITLE", "직책", 40)}
      <label className="block sm:col-span-2">
        <span className="flex items-baseline gap-2"><Tag>{mentor ? "EXPERTISE" : "PROGRAM"}</Tag><span className={`${T.small} text-mute`}>{mentor ? "전문 분야와 간단한 소개" : "맡고 계신 사업·프로그램"} (선택)</span></span>
        <textarea name="note" rows={4} maxLength={1000} className={`mt-2 ${INPUT}`} />
      </label>
      <div className="grid gap-3 sm:col-span-2">
        <p className={`${T.small} text-mute`}>가입한 이메일로 신청돼요. 운영자가 확인하고 승인하면 메일로 알려 드리고, 그다음 로그인하면 {mentor ? "멘토" : "기관"} 오피스가 열려요.</p>
        <label className={`flex items-start gap-2 ${T.small} text-mute`}>
          <input type="checkbox" name="agree" required className="mt-0.5 size-4 accent-[#3a74e0]" />
          <span>이름·연락처·소속을 신청 확인과 안내에만 쓰는 데 동의합니다.</span>
        </label>
        <div><button type="submit" disabled={pending} className={PRIMARY}>{pending ? "보내는 중…" : mentor ? "멘토 신청하기" : "기관 담당자 신청하기"}</button></div>
        <Message state={state} />
      </div>
    </form>
  );
}
