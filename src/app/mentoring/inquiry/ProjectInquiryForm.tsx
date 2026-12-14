"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { INQUIRY_FIELDS, INQUIRY_LINK_LIMIT, INQUIRY_MESSAGE_LIMIT, PROJECT_STAGES, PROJECT_TOPICS } from "@/lib/mentoring/inquiries";
import { submitProjectInquiry } from "../inquiry-actions";
import { InquiryContext, useInquiryDraft } from "../InquiryContext";

const fieldClass = "w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-ink focus:border-planet focus:outline-2 focus:outline-planet/30";
const pill = "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-ink/15 bg-white px-3.5 text-sm font-semibold has-[:checked]:border-planet-ink has-[:checked]:bg-sky-1 has-[:checked]:text-planet-ink";

export function ProjectInquiryForm({ submissionId }: { submissionId: string }) {
  const [state, submitAction, pending] = useActionState(submitProjectInquiry, {});
  const formRef = useInquiryDraft(state.ok);

  if (state.ok) {
    return (
      <div role="status">
        <p className="inline-flex rounded-full bg-[#e7f6ee] px-3 py-1 text-sm font-black text-[#1d6a45]">접수 완료</p>
        <h2 className="mt-3 text-xl font-black">프로젝트 문의를 잘 받았습니다.</h2>
        <p className="mt-2 text-sm leading-relaxed text-mute">내용을 확인한 뒤 남겨 주신 연락처로 안내드리겠습니다. 입력하신 이메일로 접수 확인 메일이 발송됩니다.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/" className="inline-flex rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-planet-ink">홈으로</Link>
          <Link href="/mentoring/mentors" className="inline-flex rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-bold hover:border-planet-ink">멘토 소개 보기</Link>
        </div>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const form = new FormData(event.currentTarget);
        startTransition(() => submitAction(form));
      }}
    >
      <input type="hidden" name="submission_id" value={submissionId} />
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>웹사이트<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <p className="text-sm leading-relaxed text-mute">현재 단계와 가장 막히는 일을 알려 주세요. 인터뷰 기록, IR 덱, 데모 링크가 있다면 함께 남겨 주세요.</p>

      <div className="grid gap-4 sm:grid-cols-2">
        {INQUIRY_FIELDS.map(({ name, label, type, autoComplete, maxLength, required }) => (
          <label key={name} className="grid content-start gap-1.5">
            <span className="text-sm font-bold">{label} {!required && <span className="font-normal text-mute">(선택)</span>}</span>
            <input className={fieldClass} name={name} type={type} autoComplete={autoComplete} maxLength={maxLength} required={required} />
          </label>
        ))}
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-bold">현재 단계</legend>
        <div className="flex flex-wrap gap-2">
          {PROJECT_STAGES.map((stage, i) => (
            <label key={stage} className={pill}>
              <input type="radio" name="stage" value={stage} required={i === 0} className="size-4 accent-planet-ink" />
              {stage}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-bold">관심 분야 <span className="font-normal text-mute">(여러 개 선택)</span></legend>
        <div className="flex flex-wrap gap-2">
          {PROJECT_TOPICS.map((topic) => (
            <label key={topic} className={pill}>
              <input type="checkbox" name="topics" value={topic} className="size-4 accent-planet-ink" />
              {topic}
            </label>
          ))}
        </div>
      </fieldset>

      <InquiryContext />
      <label className="grid gap-1.5">
        <span className="text-sm font-bold">문의 내용</span>
        <textarea
          name="message"
          required
          maxLength={INQUIRY_MESSAGE_LIMIT}
          rows={6}
          placeholder="지금 하고 있는 일, 가장 막히는 부분, 기대하는 도움을 알려 주세요."
          className={`${fieldClass} min-h-32 resize-y`}
        />
      </label>

      <label className="grid gap-1.5">
        <span className="text-sm font-bold">참고 링크 <span className="font-normal text-mute">(선택 · IR 덱, 데모, 서비스 주소)</span></span>
        <input className={fieldClass} name="link" type="url" inputMode="url" maxLength={INQUIRY_LINK_LIMIT} placeholder="https://" />
      </label>

      <label className="flex items-start gap-2.5 text-sm leading-relaxed text-mute">
        <input name="consent" type="checkbox" required className="mt-1 size-4 shrink-0 accent-planet" />
        입력한 정보를 프로젝트 문의 확인과 연락에 사용하는 데 동의합니다.
      </label>
      {state.error && <p role="alert" className="text-sm font-bold text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="rounded-full bg-ink px-6 py-3 text-sm font-black text-white transition-colors hover:bg-planet-ink disabled:opacity-60 sm:justify-self-end">
        {pending ? "접수 중…" : "프로젝트 문의 보내기"}
      </button>
    </form>
  );
}
