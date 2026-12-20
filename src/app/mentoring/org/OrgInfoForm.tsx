"use client";

import { useActionState, useState } from "react";
import { saveOrgInfo, type OrgInfoState } from "./actions";
import { T, Tag } from "../ui";

const INPUT = "w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-base leading-snug outline-none focus:border-planet-ink";
const PRIMARY = `rounded-full bg-gradient-to-r from-[#3a74e0] to-[#5a63e6] px-6 py-2.5 text-white disabled:opacity-50 ${T.strong}`;

type Fields = { name: string; org: string; title: string };
const FIELDS: { key: keyof Fields; en: string; label: string; max: number; placeholder?: string }[] = [
  { key: "name", en: "NAME", label: "담당자 이름", max: 40 },
  { key: "org", en: "AGENCY", label: "기관 이름", max: 80, placeholder: "예: 관악중소벤처진흥원" },
  { key: "title", en: "TITLE", label: "직함", max: 40, placeholder: "예: 팀장" },
];

/** 기관 담당자 내 정보: 맡은 프로젝트 보고서의 담당자 이름에도 쓰인다 */
export function OrgInfoForm({ initial }: { initial: Fields }) {
  const [state, action, pending] = useActionState<OrgInfoState, FormData>(saveOrgInfo, {});
  const [v, setV] = useState(initial);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-3">
      {FIELDS.map((f) => (
        <label key={f.key} className="block">
          <span className="flex items-baseline gap-2"><Tag>{f.en}</Tag><span className={`${T.small} text-mute`}>{f.label}</span></span>
          <input name={f.key} maxLength={f.max} value={v[f.key]} placeholder={f.placeholder} required={f.key === "name"}
            onChange={(e) => setV({ ...v, [f.key]: e.target.value })} className={`mt-2 ${INPUT}`} />
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? "저장 중…" : "내 정보 저장"}</button>
        {state.error && <p role="alert" className={`rounded-xl bg-[#fdecec] px-3.5 py-2.5 ${T.small} font-semibold text-[#b33d3d]`}>{state.error}</p>}
        {state.message && <p role="status" className={`rounded-xl bg-[#e7f6ee] px-3.5 py-2.5 ${T.small} text-[#1d6a45]`}>{state.message}</p>}
      </div>
    </form>
  );
}
