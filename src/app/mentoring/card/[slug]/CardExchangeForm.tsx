"use client";

import { useActionState, useState } from "react";
import { leaveCard, type CardExchangeState } from "../../card-actions";
import { CARD_LIMITS } from "@/lib/mentoring/card";

const INPUT = "mt-1.5 w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-base leading-snug outline-none focus:border-planet-ink";

const FIELDS: { name: keyof typeof CARD_LIMITS; label: string; type?: string; required?: boolean; placeholder?: string; autoComplete?: string }[] = [
  { name: "name", label: "이름", required: true, autoComplete: "name" },
  { name: "org", label: "회사·기관", placeholder: "예비창업이면 비워 두세요", autoComplete: "organization" },
  { name: "title", label: "직함", placeholder: "예: 대표, 팀장", autoComplete: "organization-title" },
  { name: "phone", label: "휴대폰", type: "tel", placeholder: "010-0000-0000", autoComplete: "tel" },
  { name: "email", label: "이메일", type: "email", required: true, placeholder: "name@company.com", autoComplete: "email" },
];

/** '내 명함도 남기기': 받은 사람이 자기 연락처를 남기면 멘토의 고객관리에 저장된다 */
export function CardExchangeForm({ slug, mentorName }: { slug: string; mentorName: string }) {
  const [state, action, pending] = useActionState<CardExchangeState, FormData>(leaveCard.bind(null, slug), {});
  const [opened] = useState(() => Date.now());
  const [open, setOpen] = useState(false);

  if (state.ok) {
    return (
      <section className="mt-6 rounded-3xl border border-[#bfe3cc] bg-[#effaf3] px-5 py-5 text-center">
        <p className="text-lg font-black text-[#1d7a4a]">명함을 전했습니다 ✓</p>
        <p className="mt-1 text-sm text-ink/75">{mentorName} 멘토에게 바로 전달되었습니다. 위의 &lsquo;내 휴대폰 연락처에 저장&rsquo;도 잊지 마세요.</p>
      </section>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-6 flex w-full flex-col items-center gap-1 rounded-3xl border border-dashed border-planet-ink/40 bg-white px-5 py-5 text-center hover:border-planet-ink">
        <span className="text-base font-black text-planet-ink">🤝 내 명함도 남기기</span>
        <span className="text-xs text-mute">이름과 연락처를 남기면 {mentorName} 멘토에게 바로 전달됩니다.</span>
      </button>
    );
  }

  return (
    <section aria-label="내 명함 남기기" className="mt-6 rounded-3xl border border-ink/10 bg-white px-5 py-5">
      <h2 className="text-lg font-black">🤝 내 명함 남기기</h2>
      <p className="mt-1 text-xs text-mute">남겨 주신 정보는 {mentorName} 멘토에게만 전달됩니다.</p>
      <form action={action} className="mt-3 space-y-3">
        <input type="hidden" name="opened" value={opened} />
        {/* 자동 입력 방지: 사람에게는 보이지 않는 칸 */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        {FIELDS.map((f) => (
          <label key={f.name} className="block text-sm font-bold">
            {f.label}
            {f.required && <span className="ml-1 text-[#b33d3d]">*</span>}
            <input name={f.name} type={f.type ?? "text"} required={f.required} maxLength={CARD_LIMITS[f.name]} placeholder={f.placeholder} autoComplete={f.autoComplete} className={INPUT} />
          </label>
        ))}
        <label className="block text-sm font-bold">
          한마디 <span className="font-normal text-mute">(선택)</span>
          <textarea name="memo" rows={2} maxLength={CARD_LIMITS.memo} placeholder="예: 오늘 IR 설명회에서 만났습니다" className={INPUT} />
        </label>
        <label className="flex items-start gap-2 text-xs text-ink/75">
          <input type="checkbox" name="consent" required className="mt-0.5 size-4 shrink-0 accent-planet-ink" />
          <span>남긴 이름·연락처는 {mentorName} 멘토가 연락과 멘토링 안내에만 쓰는 데 동의합니다.</span>
        </label>
        {state.error && <p role="alert" className="text-sm font-semibold text-[#b33d3d]">{state.error}</p>}
        <button type="submit" disabled={pending} className="flex min-h-12 w-full items-center justify-center rounded-full bg-gradient-to-r from-[#3a74e0] via-[#5a63e6] to-[#7454f0] px-5 text-[15px] font-bold text-white shadow-[0_10px_22px_-12px_rgba(90,99,230,0.9)] hover:brightness-110 disabled:opacity-60">
          {pending ? "보내는 중…" : "명함 보내기"}
        </button>
      </form>
    </section>
  );
}
