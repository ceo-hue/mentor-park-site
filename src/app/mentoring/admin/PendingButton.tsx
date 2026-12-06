"use client";

import { useTransition, type ButtonHTMLAttributes, type ReactNode } from "react";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "onClick"> & {
  /** 누르면 부를 저장 (서버 액션 등) */
  action: (form: FormData) => Promise<unknown>;
  /** 함께 보낼 값 */
  fields?: Record<string, string>;
  /** 함께 보낼 값 (입력 칸으로) */
  inputs?: ReactNode;
  /** 누르기 전에 물어볼 말 */
  confirm?: string;
  pendingText?: string;
  formClassName?: string;
};

/** 한 번 누르면 바로 저장되는 버튼. 저장이 끝날 때까지 '처리 중'으로 바뀌고 다시 눌리지 않는다 */
export function PendingButton({ action, fields = {}, inputs, confirm, pendingText = "처리 중…", formClassName, children, disabled, ...button }: Props) {
  const [pending, start] = useTransition();
  return (
    <form
      className={formClassName}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || (confirm && !window.confirm(confirm))) return;
        const form = new FormData(event.currentTarget);
        start(async () => { await action(form); });
      }}
    >
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {inputs}
      <button type="submit" {...button} disabled={disabled || pending} aria-busy={pending || undefined}>
        {pending ? pendingText : children}
      </button>
    </form>
  );
}
