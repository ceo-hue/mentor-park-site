"use client";

import { Constellation } from "@/components/ui/toggles/Constellation";
import fx from "@/components/ui/toggles/toggles.module.css";
import { useState, useTransition } from "react";
import type { ProfileRecord } from "@/lib/mentoring/profileData";
import { RECORD_KIND_LABEL, inRecords, type RecordDraft, type RecordKind } from "@/lib/mentoring/records";
import { addProfileRecord } from "./profile-actions";

const input = "mt-1 block min-h-10 w-full min-w-0 rounded-lg border border-ink/15 bg-white px-3 text-sm font-normal outline-none focus:border-planet-ink";

/**
 * '이력에 올리기': 누르면 미리 채운 확인 양식이 열리고, 저장하면 멘토 프로필(공개)의 활동 이력에 한 줄이 더해진다.
 * 강의와 멘토링을 함께 했으면 두 이력에 모두 올린다.
 * 고른 이력에 이미 같은 해 같은 프로그램이 있으면 '이력에 있음'으로 보여 준다.
 */
export function RecordButton({ mentor, kinds: initialKinds, draft, records, chooseKind = false, className = "" }: {
  mentor: string;
  kinds: RecordKind[];
  draft: RecordDraft;
  records: { mentoring: ProfileRecord[]; lecture: ProfileRecord[] };
  /** 강의·멘토링 이력을 고르게 할지 (개인 일정, 둘 다 고를 수 있다) */
  chooseKind?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [kinds, setKinds] = useState(initialKinds);
  const [d, setD] = useState(draft);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const already = done || (initialKinds.length > 0 && initialKinds.every((k) => inRecords(records[k], draft)));

  if (already && !open) {
    return <span className={`inline-flex min-h-9 items-center rounded-full bg-[#e7f6ee] px-3 text-xs font-bold text-[#1d7a4a] ${className}`}>✓ 프로필 이력에 있음</span>;
  }
  if (!open) {
    return (
      <button type="button" onClick={() => { setD(draft); setKinds(initialKinds); setError(""); setOpen(true); }} className={`inline-flex min-h-9 items-center rounded-full border border-planet-ink/30 bg-white px-3 text-xs font-bold text-planet-ink hover:border-planet-ink ${className}`}>
        이력에 올리기
      </button>
    );
  }

  const save = () => {
    setError("");
    if (!kinds.length) return setError("올릴 이력을 하나 이상 골라 주세요.");
    start(async () => {
      // 고른 이력마다 한 줄씩 (이미 있는 이력은 서버가 건너뛴다)
      for (const k of kinds) {
        const r = await addProfileRecord(mentor, k, d);
        if (r.error) return setError(r.error);
      }
      setDone(true);
      setOpen(false);
    });
  };
  const toggle = (k: RecordKind) => setKinds((list) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]));
  const title = kinds.length ? kinds.map((k) => RECORD_KIND_LABEL[k]).join(" · ") : "프로필 이력";
  const field = (key: keyof RecordDraft, label: string, placeholder: string, extra = "") => (
    <label className={`text-xs font-bold ${extra}`}>
      {label}
      <input value={d[key]} onChange={(e) => setD({ ...d, [key]: e.target.value })} placeholder={placeholder} maxLength={key === "date" ? 40 : 200} className={input} />
    </label>
  );

  return (
    <div role="group" aria-label="프로필 이력에 올리기" className={`w-full rounded-xl border border-planet-ink/25 bg-sky-0 p-3 text-left ${className}`}>
      <p className="text-xs font-black text-planet-ink">{title}에 올리기</p>
      <p className="mt-0.5 text-[11px] leading-relaxed text-mute">저장하면 멘토 프로필(공개)의 활동 이력에 바로 보입니다. 나중에 설정 › 프로필 관리에서 고치거나 지울 수 있습니다.</p>
      {chooseKind && (
        <div className={`mt-2 flex flex-wrap gap-1.5 ${fx.sky}`} role="group" aria-label="올릴 이력 (둘 다 고를 수 있습니다)">
          {(["lecture", "mentoring"] as const).map((k) => (
            <button key={k} type="button" onClick={() => toggle(k)} aria-pressed={kinds.includes(k)} className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-bold ${kinds.includes(k) ? "bg-planet-ink text-white" : "border border-ink/15 bg-white text-mute hover:text-ink"}`}>
              <span aria-hidden="true">{kinds.includes(k) ? "✓" : "+"}</span>{RECORD_KIND_LABEL[k]}
            </button>
          ))}
          <Constellation />
        </div>
      )}
      <div className="mt-2 grid gap-2 sm:grid-cols-[7rem_1fr]">
        {field("date", "날짜", "2026.11")}
        {field("org", "기관 *", "예: 관악중소벤처진흥원")}
        {field("program", "프로그램 *", "예: 관악S밸리 IR 컨설팅", "sm:col-span-2")}
        {field("role", "역할", kinds.includes("lecture") ? "예: 강사" : "예: IR 멘토", "sm:col-span-2")}
      </div>
      {error && <p role="alert" className="mt-2 text-xs font-semibold text-[#9a3030]">{error}</p>}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button type="button" disabled={pending} onClick={save} className="min-h-10 flex-1 rounded-lg bg-planet-ink px-4 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 sm:flex-none">{pending ? "올리는 중…" : "프로필에 올리기"}</button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-10 rounded-lg border border-ink/15 bg-white px-3 text-xs font-bold text-mute hover:text-ink">취소</button>
      </div>
    </div>
  );
}
