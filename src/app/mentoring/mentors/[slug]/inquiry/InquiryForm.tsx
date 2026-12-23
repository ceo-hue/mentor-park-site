"use client";

import { Orb } from "@/components/ui/Orb";
import planet from "@/components/ui/planet.module.css";
import { Consent } from "@/components/Consent";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { INQUIRY_FIELDS, INQUIRY_MESSAGE_LIMIT } from "@/lib/mentoring/inquiries";
import { submitMentoringInquiry } from "../../../inquiry-actions";
import { InquiryContext, useInquiryDraft } from "../../../InquiryContext";

const fieldClass = "w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-ink focus:border-planet focus:outline-2 focus:outline-planet/30";

export function InquiryForm({ mentor, mentorName, submissionId }: { mentor: string; mentorName: string; submissionId: string }) {
  const [state, submitAction, pending] = useActionState(submitMentoringInquiry.bind(null, mentor), {});
  const formRef = useInquiryDraft(state.ok);

  if (state.ok) {
    return (
      <>
        <div role="status">
          <h2 className="text-lg font-black">상담 신청을 접수했습니다.</h2>
          <p className="mt-2 text-sm leading-relaxed text-mute">멘토가 요청사항을 확인한 뒤 입력하신 연락처로 안내합니다.</p>
        </div>
        <Link href={`/mentoring/mentors/${mentor}`} className="mt-5 inline-flex rounded-full bg-planet-ink px-5 py-2.5 text-sm font-bold text-white hover:brightness-110">
          프로필 보기
        </Link>
      </>
    );
  }

  return (
    <form ref={formRef} className="grid gap-5" onSubmit={(event) => {
      event.preventDefault();
      if (pending) return;
      const form = new FormData(event.currentTarget);
      startTransition(() => submitAction(form));
    }}>
      <input type="hidden" name="submission_id" value={submissionId} />
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>웹사이트<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <p className="text-sm leading-relaxed text-mute">멘토가 요청을 확인하고 연락할 수 있도록 멘티 정보와 상담받고 싶은 내용을 작성해 주세요.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {INQUIRY_FIELDS.map(({ name, label, type, autoComplete, maxLength, required }) => (
          <label key={name} className="grid content-start gap-1.5">
            <span className="text-sm font-bold">{label} {!required && <span className="font-normal text-mute">(선택)</span>}</span>
            <input className={fieldClass} name={name} type={type} autoComplete={autoComplete} maxLength={maxLength} required={required} />
          </label>
        ))}
      </div>
      <InquiryContext />
      <label className="grid gap-1.5">
        <span className="text-sm font-bold">요청사항</span>
        <textarea
          name="message"
          required
          maxLength={INQUIRY_MESSAGE_LIMIT}
          rows={5}
          placeholder="현재 상황과 멘토링에서 함께 이야기하고 싶은 내용을 알려 주세요."
          className={`${fieldClass} min-h-28 resize-y`}
        />
      </label>
      <Consent kind="mentor" recipient={mentorName+" 멘토와 운영 담당자"} />
      {state.error && <p role="alert" className="text-sm font-bold text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className={`${planet.light} max-sm:w-full max-sm:justify-between sm:justify-self-end`}>
        {pending ? "접수 중…" : "상담 신청 보내기"}<Orb />
      </button>
    </form>
  );
}
