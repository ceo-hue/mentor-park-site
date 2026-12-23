"use client";

import fx from "@/components/ui/toggles/toggles.module.css";
import { useActionState, useState, useTransition } from "react";
import { useOnChange } from "../useOnChange";
import { GROUP_MODE_HINT, GROUP_MODE_LABEL, MAX_PROJECT_SESSIONS, SCHEDULE_PASSWORD_MIN_LENGTH, type GroupMode } from "@/lib/mentoring/config";
import { createProject, resetProjectPassword, setPasswordInMail } from "../project-actions";
import type { FormState } from "@/lib/mentoring/form";

const INPUT = "mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-base outline-none focus:border-planet-ink";

/** 폼 초기화 없이 보내서 실패해도 입력이 남게 한다 */
function useKeepForm(fn: (prev: FormState, form: FormData) => Promise<FormState>) {
  const [state, action, pending] = useActionState<FormState, FormData>(fn, {});
  const [, start] = useTransition();
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    start(() => action(data));
  };
  return { state, pending, onSubmit };
}

export function CreateProjectForm({ mentor }: { mentor: string }) {
  const { state, pending, onSubmit } = useKeepForm(createProject);
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<"one" | "group" | "both">("one");
  const [groupMode, setGroupMode] = useState<GroupMode>("session");
  if (!open) {
    return (
      // 멘토링 줄과 같은 모양의 빈 칸: 점선 테두리, 가운데 + 상자만 (글자 없음, 화면 읽기용 이름은 유지)
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="멘토링 추가"
        className="group/add flex min-h-[4.125rem] w-full items-center justify-center gap-3 rounded-[1.75rem] border-2 border-dashed border-planet-ink/30 bg-white/50 px-4 py-2 text-planet-ink transition-colors hover:border-planet-ink hover:bg-sky-0"
      >
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg border-2 border-dashed border-planet-ink/40 bg-white text-xl font-black leading-none transition-colors group-hover/add:border-solid group-hover/add:border-planet-ink group-hover/add:bg-planet-ink group-hover/add:text-white">
          +
        </span>
      </button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="rounded-2xl border border-ink/10 bg-white p-4">
      <input type="hidden" name="mentor" value={mentor} />
      <fieldset>
        <legend className="text-sm font-bold">운영 방식</legend>
        <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
          {(
            [
              ["one", "1:1 회차 예약", "팀마다 회차별 시간을 골라 예약합니다."],
              ["group", "그룹 멘토링", "그룹 A·B…를 만들고 정원만큼 신청을 받습니다."],
              ["both", "둘 다", "1:1 회차 예약과 그룹 멘토링을 함께 운영합니다."],
            ] as const
          ).map(([value, label, hint]) => (
            <label key={value} className={`cursor-pointer rounded-xl border px-3 py-2.5 ${method === value ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white hover:border-planet-ink"}`}>
              <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} className="sr-only" />
              <b className="block text-sm">{label}</b>
              <span className={`text-xs ${method === value ? "text-white/80" : "text-mute"}`}>{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {method !== "one" && (
        <fieldset className="mt-3">
          <legend className="text-sm font-bold">그룹 방식</legend>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
            {(["session", "team"] as const).map((value) => (
              <label key={value} className={`cursor-pointer rounded-xl border px-3 py-2.5 ${groupMode === value ? "border-planet-ink bg-sky-1" : "border-ink/15 bg-white hover:border-planet-ink"}`}>
                <input type="radio" name="group_mode" value={value} checked={groupMode === value} onChange={() => setGroupMode(value)} className="sr-only" />
                <b className="block text-sm">{GROUP_MODE_LABEL[value]}</b>
                <span className="text-xs text-mute">{GROUP_MODE_HINT[value]}</span>
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-mute">만든 뒤 멘토링 설정 → 그룹에서 그룹 수·정원·담당 멘토를 정합니다.</p>
        </fieldset>
      )}
      <div className={`mt-3 grid gap-3 ${method === "group" ? "md:grid-cols-[1.4fr_1fr]" : "md:grid-cols-[1.4fr_0.6fr_1fr]"}`}>
        <label className="block text-sm font-bold">
          멘토링 이름
          <input name="name" required maxLength={60} placeholder="예: IR DECK 멘토링 (○○센터)" className={INPUT} />
        </label>
        {method !== "group" && (
          <label className="block text-sm font-bold">
            팀당 회차
            <input name="sessions" type="number" required min={1} max={MAX_PROJECT_SESSIONS} defaultValue={3} className={INPUT} />
          </label>
        )}
        <label className="block text-sm font-bold">
          시트 비밀번호
          <input name="password" type="password" required minLength={SCHEDULE_PASSWORD_MIN_LENGTH} autoComplete="new-password" className={INPUT} />
          <span className="mt-1 block text-xs font-normal text-mute">이 멘토링 참가자에게만 알려 주세요.</span>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-5 py-2.5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60">
          {pending ? "만드는 중…" : "멘토링 만들기"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-full px-4 py-2.5 text-sm font-bold text-mute hover:text-ink">
          닫기
        </button>
        {state.error && <p role="alert" className="text-sm font-semibold text-[#b33d3d]">{state.error}</p>}
        {state.ok && <p role="status" className="text-sm font-semibold text-planet-ink">만들었습니다. 멘토 페이지에 새 시트가 생겼습니다.</p>}
      </div>
    </form>
  );
}

/** 시트 비밀번호: 저장하면 눈에 보이게 잠기고, 바꿀 때만 잠금을 풀어 새로 쓴다. 메일에 넣을지는 체크박스로 */
export function ProjectPasswordForm({ id, password, inMail }: { id: string; password: string | null; inMail: boolean }) {
  const [editing, setEditing] = useState(!password);
  const [state, action, pending] = useActionState<FormState, FormData>(resetProjectPassword, {});
  const [, start] = useTransition();
  const [mailOn, setMailOn] = useState(inMail);
  const [mailState, setMailState] = useState<FormState>({});
  const [toggling, startToggle] = useTransition();

  // 저장에 성공하면 다시 잠근다
  useOnChange(state, (r) => { if (r.ok) setEditing(false); });
  useOnChange(inMail, setMailOn);

  function toggleMail(next: boolean) {
    setMailOn(next);
    setMailState({});
    startToggle(async () => {
      const r = await setPasswordInMail(id, next);
      if (!r.ok) setMailOn(!next);
      setMailState(r);
    });
  }

  if (!editing && password) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-ink/15 bg-ink/[0.06] p-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-planet-ink text-lg text-white">🔒</span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-mute">시트 비밀번호 · 잠김</p>
            <p className="font-mono text-xl font-black tracking-widest text-ink/70 wrap-anywhere">{password}</p>
          </div>
          <button type="button" onClick={() => setEditing(true)} className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink hover:text-planet-ink">
            🔓 잠금 해제 · 변경
          </button>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={mailOn} disabled={toggling} onChange={(e) => toggleMail(e.target.checked)} className={fx.sunBox} />
          안내 메일 2단계에 이 비밀번호 넣기
        </label>
        <p className={`text-xs font-semibold ${mailOn ? "text-[#1d6a45]" : "text-[#865510]"}`}>
          {mailState.error ?? (mailOn ? "안내 메일에 이 비밀번호가 들어갑니다." : "안내 메일에는 '따로 안내드린 비밀번호를 입력해 주세요'로 나갑니다.")}
        </p>
        {state.ok && <p role="status" className="text-xs font-semibold text-planet-ink">저장하고 잠갔습니다. 비밀번호를 바꿨다면 참가자에게 새 비밀번호를 알려 주세요.</p>}
      </div>
    );
  }

  return (
    <form
      className="space-y-2.5 rounded-2xl border border-planet-ink/40 bg-white p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
    >
      <input type="hidden" name="id" value={id} />
      <p className="text-xs font-semibold text-mute">
        {password
          ? "🔓 잠금을 풀었습니다. 새 비밀번호를 쓰고 저장하면 다시 잠깁니다."
          : "아직 이 화면에 보일 비밀번호가 없습니다. 지금 쓰는 비밀번호(또는 새 비밀번호)를 입력해 저장하면 여기에 보이고 잠깁니다."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          name="password"
          type="text"
          required
          minLength={SCHEDULE_PASSWORD_MIN_LENGTH}
          autoComplete="off"
          defaultValue={password ?? ""}
          placeholder="시트 비밀번호"
          aria-label="시트 비밀번호"
          className="min-w-0 flex-1 basis-48 rounded-xl border border-ink/15 bg-white px-3 py-2 font-mono text-base tracking-wider outline-none focus:border-planet-ink"
        />
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
          {pending ? "저장 중…" : "🔒 저장하고 잠그기"}
        </button>
        {password && (
          <button type="button" onClick={() => setEditing(false)} className="rounded-full px-3 py-2 text-xs font-bold text-mute hover:text-ink">
            취소
          </button>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="in_mail" defaultChecked={password ? inMail : true} className="size-4 accent-planet-ink" />
        안내 메일 2단계에 이 비밀번호 넣기
      </label>
      {state.error && <p role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</p>}
    </form>
  );
}
