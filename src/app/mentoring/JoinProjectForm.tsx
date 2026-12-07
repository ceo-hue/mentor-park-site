"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { selfJoinProject, type JoinState } from "./join-actions";
import { T, Tag } from "./ui";

const INPUT = "mt-2 w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-base leading-snug outline-none focus:border-planet-ink";

export type JoinPrefill = { name: string; email: string; phone: string; company: string; item: string };

const FIELDS: { key: keyof JoinPrefill; en: string; label: string; type?: string; required?: boolean; placeholder?: string; max: number }[] = [
  { key: "name", en: "NAME", label: "이름", required: true, max: 40 },
  { key: "company", en: "COMPANY", label: "회사명", placeholder: "예비창업이면 비워 두세요", max: 120 },
  { key: "email", en: "EMAIL", label: "이메일", type: "email", required: true, placeholder: "name@company.com", max: 120 },
  { key: "phone", en: "PHONE", label: "연락처", type: "tel", required: true, placeholder: "010-0000-0000", max: 30 },
  { key: "item", en: "ITEM", label: "아이템", placeholder: "무엇을 만드는지 한 줄", max: 120 },
];

/** 공개 참가 프로젝트: 명단에 이름이 없으면 여기서 직접 등록한다. 등록하면 명단에서 내 이름이 골라진다 */
export function JoinProjectForm({ mentor, projectId, startOpen, prefill }: { mentor: string; projectId: string; startOpen: boolean; prefill?: JoinPrefill }) {
  const [open, setOpen] = useState(startOpen);
  const [v, setV] = useState<JoinPrefill>(prefill ?? { name: "", email: "", phone: "", company: "", item: "" });
  const [consent, setConsent] = useState(false);
  const [state, action, pending] = useActionState<JoinState, FormData>(selfJoinProject, {});
  const [moving, go] = useTransition();
  const router = useRouter();

  // 등록되면 내 이름이 골라진 시트로 바꾼다
  useEffect(() => {
    if (state.index === undefined) return;
    go(() => router.replace(`/mentoring/mentors/${mentor}?sheet=p-${projectId}&me=${state.index}`, { scroll: false }));
  }, [state, mentor, projectId, router]);

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-3xl border border-dashed border-ink/20 bg-white px-5 py-4 sm:px-6">
        <Tag>JOIN</Tag>
        <span className={`min-w-0 flex-1 ${T.body} text-mute`}>명단에 내 이름이 없나요? 직접 참가 등록하면 바로 신청할 수 있습니다.</span>
        <button type="button" onClick={() => setOpen(true)} className={`rounded-full border border-ink/15 bg-white px-4 py-2 text-planet-ink hover:border-planet-ink ${T.strong}`}>참가 등록</button>
      </div>
    );
  }

  return (
    <section className="rounded-3xl border border-ink/10 bg-white p-4 sm:p-6">
      <div className="flex items-baseline gap-2"><Tag>JOIN</Tag><span className={`${T.small} text-mute`}>참가 등록</span></div>
      <h2 className={`mt-1 ${T.heading}`}>참가자 명단에 직접 등록해 주세요</h2>
      <p className={`mt-1 ${T.small} text-mute`}>등록하면 명단에 이름이 올라가고, 바로 아래에서 일정을 고를 수 있습니다. 신청 페이지에는 이름만 보입니다.</p>
      <form action={action} className="mt-4 grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="mentor" value={mentor} />
        <input type="hidden" name="project" value={projectId} />
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        {FIELDS.map((f) => (
          <label key={f.key} className={`block ${f.key === "item" ? "sm:col-span-2" : ""}`}>
            <span className="flex items-baseline gap-2"><Tag>{f.en}</Tag><span className={`${T.small} text-mute`}>{f.label}{f.required ? " *" : ""}</span></span>
            <input name={f.key} type={f.type ?? "text"} required={f.required} maxLength={f.max} value={v[f.key]} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} className={INPUT} />
          </label>
        ))}
        <label className={`flex items-start gap-2.5 sm:col-span-2 ${T.small} text-mute`}>
          <input type="checkbox" name="consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-planet-ink" />
          <span>멘토링 진행 안내를 위해 입력한 이름, 회사명, 연락처, 이메일, 아이템을 이용하는 데 동의합니다. 멘토링 종료 후 1년이 지나면 파기합니다.</span>
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={!consent || pending || moving} className={`rounded-full bg-gradient-to-r from-[#3a74e0] to-[#5a63e6] px-6 py-2.5 text-white disabled:opacity-50 ${T.strong}`}>
            {pending || moving ? "등록 중…" : "참가 등록"}
          </button>
          {!startOpen && <button type="button" onClick={() => setOpen(false)} className={`${T.small} text-mute hover:text-ink`}>닫기</button>}
          {state.error && <p role="alert" className={`${T.small} text-[#b33d3d]`}>{state.error}</p>}
        </div>
      </form>
    </section>
  );
}
