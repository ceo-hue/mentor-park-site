"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { context, drafts, lastNotice, pmfQuestions } from "../support/journey";

// Only capture the visible, editable fields. Each mentor and the project form
// have separate drafts. Never restore consent, honeypots or submission IDs.
function fields(form: HTMLFormElement) {
  return Array.from(form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'input[name]:not([type="hidden"]):not([name="website"]):not([name="consent"]):not([name="optionalConsent"]), textarea[name]'
  ));
}

function choice(field: HTMLInputElement | HTMLTextAreaElement): field is HTMLInputElement {
  return field instanceof HTMLInputElement && ["radio", "checkbox"].includes(field.type);
}

export function useInquiryDraft(sent?: boolean) {
  const path = usePathname();
  const ref = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    if (sent) { drafts.delete(path); return; }
    const form = ref.current;
    if (!form) return;
    const saved = drafts.get(path);
    if (saved) for (const field of fields(form)) {
      const values = saved.get(field.name) ?? [];
      if (choice(field)) field.checked = values.includes(field.value);
      // Not in the draft: keep what the page filled in (a member's own contact details).
      else if (saved.has(field.name)) field.value = values[0] ?? "";
    }
    function save() {
      const values = new Map<string, string[]>();
      for (const field of fields(form!)) {
        if (!field.value || (choice(field) ? !field.checked : field.value === field.defaultValue)) continue;
        values.set(field.name, [...(values.get(field.name) ?? []), field.value]);
      }
      if (values.size) drafts.set(path, values);
      else drafts.delete(path);
    }
    form.addEventListener("input", save);
    form.addEventListener("change", save);
    return () => {
      form.removeEventListener("input", save);
      form.removeEventListener("change", save);
    };
  }, [path, sent]);
  return ref;
}

const noSubscribe = () => () => {};
export function InquiryContext() {
  const [feedback, setFeedback] = useState("");
  const question = useSyncExternalStore(noSubscribe, () => pmfQuestions[context.question] ?? "", () => "");
  const notice = useSyncExternalStore(noSubscribe, lastNotice, () => "");
  const items = [question && "PMF 질문 · " + question, notice && "관심 공고 · " + notice].filter(Boolean);
  if (!items.length) return null;
  return <div className="grid gap-2 rounded-2xl bg-sky-1 p-4 text-sm">
    <p className="font-bold text-planet-ink">문의에 함께 남길 내용</p>
    {items.map(text => <button key={text} type="button" className="flex items-center justify-between gap-3 py-1 text-left hover:underline"
      onClick={e => {
        const field = e.currentTarget.form?.querySelector<HTMLTextAreaElement>('textarea[name="message"]');
        if (!field) return;
        const value = [field.value, text].filter(Boolean).join("\n\n");
        if (field.value.includes(text)) setFeedback("이미 포함된 내용이에요.");
        else if (value.length > field.maxLength) setFeedback("입력 가능한 글자 수를 초과합니다.");
        else {
          field.value = value;
          field.dispatchEvent(new Event("input", { bubbles: true }));
          setFeedback("내용을 추가했습니다. 전송 전에 자유롭게 수정하세요.");
          field.focus();
        }
      }}><span>{text}</span><b className="shrink-0 text-planet-ink">＋ 추가</b></button>)}
    <span className="text-xs text-mute" role="status">{feedback}</span>
  </div>;
}
