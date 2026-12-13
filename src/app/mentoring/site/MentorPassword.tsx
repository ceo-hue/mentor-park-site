"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { CopyButton } from "@/app/events/CopyButton";
import { T } from "@/app/mentoring/ui";
import type { SiteActionResult } from "./actions";
import { kstDot } from "./format";
import { clearMentorPassword, setMentorPassword } from "./password-actions";
import type { MentorRow } from "./types";

/** 헷갈리는 글자(0 O 1 l I)를 뺀 글자로 비밀번호를 만든다 */
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makePassword(length = 10) {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/**
 * 멘토 카드 안의 '로그인 비밀번호'.
 * 정한 비밀번호는 저장한 직후 한 번만 보여 준다 (서버에는 알아볼 수 없게 바꾼 값만 남는다).
 */
export function MentorPassword({ row }: { row: MentorRow }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [msg, setMsg] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();
  const inputId = useId();
  const helpId = useId();
  const p = row.password;

  const statusText =
    p.source === "site" ? `사이트 관리에서 정함 · ${kstDot(p.updatedAt)}` : p.source === "env" ? "Vercel 설정에 있음" : "없음 · 아직 로그인할 수 없습니다";

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pw = value;
    setMsg(null);
    start(async () => {
      try {
        const r = await setMentorPassword(row.slug, pw);
        setMsg(r);
        if (r.ok) {
          setSaved(pw);
          setValue("");
          setOpen(false);
        }
      } catch {
        setMsg({ error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." });
      }
    });
  }

  function clear() {
    if (!window.confirm(`${row.name} 멘토의 사이트 관리 비밀번호를 지울까요?\nVercel 설정에 비밀번호가 있으면 그것으로, 없으면 로그인할 수 없게 됩니다.`)) return;
    setMsg(null);
    setSaved(null);
    start(async () => {
      try {
        setMsg(await clearMentorPassword(row.slug));
      } catch {
        setMsg({ error: "지우지 못했습니다. 잠시 뒤 다시 해 주세요." });
      }
    });
  }

  const btn = `inline-flex min-h-10 items-center justify-center rounded-full px-4 ${T.strong} disabled:cursor-not-allowed disabled:opacity-50`;

  return (
    <section aria-label={`${row.name} 멘토 로그인 비밀번호`} className="mt-3 rounded-2xl border border-ink/10 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1">
        <p className="min-w-0">
          <span className={`block ${T.strong}`}>로그인 비밀번호</span>
          <span className={`block ${T.caption} ${p.source ? "text-mute" : "text-[#b33d3d]"}`}>{statusText}</span>
        </p>
        {!open && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setOpen(true);
                setSaved(null);
                setMsg(null);
              }}
              className={`${btn} border border-planet-ink/25 bg-sky-1 text-planet-ink hover:border-planet-ink`}
            >
              {p.source ? "새로 정하기" : "정하기"}
            </button>
            {p.source === "site" && (
              <button type="button" disabled={pending} onClick={clear} className={`${btn} px-3 text-mute hover:text-[#b33d3d]`}>
                지우기
              </button>
            )}
          </div>
        )}
      </div>

      {open && (
        <form onSubmit={save} className="mt-3 grid gap-2 px-1">
          <label htmlFor={inputId} className="text-[13px] font-bold">
            새 비밀번호
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={inputId}
              type="text"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="off"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setMsg(null);
              }}
              aria-describedby={helpId}
              maxLength={72}
              className={`min-h-10 min-w-0 flex-1 basis-40 rounded-xl border border-ink/15 bg-white px-3 font-mono ${T.body} outline-none focus:border-planet-ink`}
            />
            <button type="button" onClick={() => setValue(makePassword())} className={`${btn} border border-ink/15 bg-white text-ink hover:border-planet-ink`}>
              자동으로 만들기
            </button>
          </div>
          <p id={helpId} className={`${T.caption} text-mute`}>
            8자 이상. 저장하면 이 멘토가 쓰던 로그인은 풀리고, 새 비밀번호로 다시 들어와야 합니다.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending || value.length < 8} className={`${btn} bg-planet-ink px-5 text-white hover:brightness-110`}>
              {pending ? "저장 중…" : "저장"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                setValue("");
                setMsg(null);
              }}
              className={`${btn} border border-ink/15 bg-white text-ink`}
            >
              취소
            </button>
          </div>
        </form>
      )}

      {saved && (
        <div className="mt-3 rounded-xl border border-planet-ink/25 bg-sky-0 p-3">
          <p className={`${T.small} text-ink`}>새 비밀번호 (이 화면을 벗어나면 다시 볼 수 없습니다)</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <code className={`min-w-0 break-all rounded-lg bg-white px-3 py-1.5 font-mono ${T.strong}`}>{saved}</code>
            <CopyButton text={saved} label="복사" className={`${btn} min-h-9 border border-ink/15 bg-white px-3 text-ink hover:border-planet-ink`} />
          </div>
        </div>
      )}

      <p role="status" className={msg?.ok ? `${T.small} mt-2 px-1 text-planet-ink` : "sr-only"}>
        {msg?.ok ? msg.message : ""}
      </p>
      {msg?.error && (
        <p role="alert" className={`${T.small} mt-2 px-1 text-[#b33d3d]`}>
          {msg.error}
        </p>
      )}
    </section>
  );
}
