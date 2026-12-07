"use client";

import { useActionState, useState, useTransition } from "react";
import { MEETING_MODE_LABEL, type GroupMode, type MeetingMode } from "@/lib/mentoring/config";
import { joinGroups, type GroupSignupState } from "./group-actions";

export type SheetGroup = {
  id: string;
  name: string;
  capacity: number;
  taken: number;
  when: string;
  mode?: MeetingMode;
  place: string;
  note: string;
  mentors: string[];
};

const MODE_TONE = {
  remote: "bg-[#f0e8ff] text-[#59368f] border-[#c9b8ec]",
  in_person: "bg-[#e5efff] text-[#204b83] border-[#a5c6f2]",
} as const;
const INPUT = "mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-base outline-none focus:border-planet-ink";
const isLink = (s: string) => /^https?:\/\//i.test(s);

/**
 * 그룹 멘토링 신청: 명단이 있으면 본인 이름을 고르고, 없으면 직접 입력한 뒤 그룹을 골라 신청한다.
 * 정원 안이면 바로 확정되고, 확정 메일이 나간다.
 */
export function GroupSignup({
  mentor,
  projectId,
  projectName,
  groupMode,
  pick,
  names,
  joined,
  groups,
  initialPerson = null,
}: {
  mentor: string;
  projectId: string;
  projectName: string;
  groupMode: GroupMode;
  /** 1인당 신청할 수 있는 그룹 수 */
  pick: number;
  /** 참가자 명단의 이름 (없으면 null: 직접 입력) */
  names: string[] | null;
  /** 명단 사람마다 이미 들어간 그룹 id */
  joined: string[][];
  groups: SheetGroup[];
  /** 참가 등록·로그인으로 이미 알게 된 본인 (명단 순번) */
  initialPerson?: number | null;
}) {
  const [person, setPerson] = useState<number | null>(names && initialPerson !== null && names[initialPerson] !== undefined ? initialPerson : null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [state, action, pending] = useActionState<GroupSignupState, FormData>(joinGroups, {});
  const [, start] = useTransition();
  const roster = names !== null;
  const mine = roster && person !== null ? joined[person] ?? [] : [];
  const left = Math.max(0, pick - mine.length);
  const step = (n: number) => `STEP ${String(n).padStart(2, "0")}`;
  const word = groupMode === "team" ? "팀" : "그룹";

  if (state.joined?.length && !state.error) {
    const done = groups.filter((g) => state.joined!.includes(g.name));
    return (
      <section className="rounded-3xl border border-[#cae5d8] bg-white p-6 sm:p-8">
        <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-[#1d6a45]">JOINED · 신청 확정</p>
        <h2 className="mt-1 text-2xl font-black tracking-tight">그룹 멘토링 신청이 확정되었습니다</h2>
        <ul className="mt-4 grid gap-2">
          {done.map((g) => (
            <li key={g.id} className="rounded-2xl border border-ink/10 bg-sky-0 px-4 py-3">
              <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-black text-white">{g.name}</span>
              {g.when && <b className="ml-2 text-sm">{g.when}</b>}
              {g.mentors.length > 0 && <p className="mt-1 text-xs text-mute">담당 멘토 {g.mentors.join(", ")}</p>}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm leading-relaxed text-mute">
          {state.mailed ? "확정 안내 메일을 보냈습니다. " : ""}일정 변경이나 취소가 필요하면 멘토에게 연락해 주세요.
        </p>
      </section>
    );
  }

  const canPickGroups = roster ? person !== null : true;
  const ready = canPickGroups && chosen.length > 0 && consent;
  const toggle = (id: string) =>
    setChosen((x) => (x.includes(id) ? x.filter((y) => y !== id) : left === 1 ? [id] : x.length < left ? [...x, id] : x));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
      className="space-y-4"
    >
      <input type="hidden" name="mentor" value={mentor} />
      <input type="hidden" name="project" value={projectId} />

      {/* 1. 신청자 */}
      <section className="rounded-3xl border border-ink/10 bg-white p-4 sm:p-6">
        <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-planet-ink">{step(1)} · {roster ? "본인 이름 선택" : "신청자 정보"}</p>
        <h2 className="mt-1 text-xl font-black tracking-tight">{roster ? `${projectName} 참가자 명단에서 본인 이름에 체크해 주세요` : "신청하시는 분의 정보를 입력해 주세요"}</h2>
        {roster ? (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {names.map((n, i) => {
              const on = person === i;
              const count = joined[i]?.length ?? 0;
              return (
                <label key={`${n}-${i}`} className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3 py-3 transition-colors ${on ? "border-ink bg-ink text-white" : "border-ink/10 bg-white hover:border-planet-ink"}`}>
                  <input
                    type="radio"
                    name="person"
                    value={i}
                    checked={on}
                    onChange={() => {
                      setPerson(i);
                      setChosen([]);
                    }}
                    className="sr-only"
                  />
                  <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-md border-2 text-xs font-black ${on ? "border-white bg-white text-ink" : "border-ink/25"}`}>
                    {on ? "✓" : ""}
                  </span>
                  <span className="min-w-0">
                    <b className="block truncate">{n}</b>
                    <span className={`text-[11px] font-semibold ${on ? "text-planet-soft" : "text-mute"}`}>
                      {count >= pick ? "신청 완료" : count ? `${count}/${pick}개 신청함` : "미신청"}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-bold">
              이름 *
              <input name="name" required maxLength={40} autoComplete="name" className={INPUT} />
            </label>
            <label className="block text-sm font-bold">
              회사명(소속) *
              <input name="company" required maxLength={120} autoComplete="organization" className={INPUT} />
            </label>
            <label className="block text-sm font-bold">
              이메일 *
              <input name="email" type="email" required maxLength={120} autoComplete="email" className={INPUT} />
            </label>
            <label className="block text-sm font-bold">
              연락처 *
              <input name="phone" type="tel" required maxLength={30} autoComplete="tel" placeholder="010-0000-0000" className={INPUT} />
            </label>
            <label className="block text-sm font-bold sm:col-span-2">
              아이템명
              <input name="item" maxLength={120} placeholder="예: AI 기반 IR 자료 작성 서비스" className={INPUT} />
            </label>
          </div>
        )}
      </section>

      {/* 2. 그룹 */}
      {canPickGroups && (
        <section className="rounded-3xl border border-ink/10 bg-white p-4 sm:p-6">
          <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-planet-ink">{step(2)} · {word} 선택</p>
          <h2 className="mt-1 text-xl font-black tracking-tight">
            {roster && person !== null ? `${names![person]} 대표님, ` : ""}참여할 {word}을 골라 주세요
          </h2>
          <p className="mt-1 text-sm text-mute">
            {pick > 1 ? `1인당 ${pick}개 ${word}까지 신청할 수 있습니다.` : `한 ${word}만 신청할 수 있습니다.`} 정원이 차면 마감됩니다.
            {mine.length > 0 && <b className="ml-1 text-[#1d6a45]">이미 {mine.length}개 신청함</b>}
          </p>
          <div className="mt-4 grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {groups.map((g) => {
              const isMine = mine.includes(g.id);
              const full = g.taken >= g.capacity;
              const on = chosen.includes(g.id);
              const can = !isMine && !full && left > 0;
              const seats = Math.max(0, g.capacity - g.taken);
              return (
                <label
                  key={g.id}
                  className={`flex flex-col rounded-2xl border p-4 transition-colors ${
                    on ? "border-ink bg-ink text-white" : isMine ? "border-[#cae5d8] bg-[#edf8f1]" : can ? "cursor-pointer border-ink/10 bg-white hover:border-planet-ink" : "cursor-not-allowed border-ink/5 bg-sky-0 text-mute"
                  }`}
                >
                  <input type="checkbox" name="group" value={g.id} checked={on} disabled={!can && !on} onChange={() => toggle(g.id)} className="sr-only" />
                  <span className="flex items-center justify-between gap-2">
                    <b className="text-lg">{g.name}</b>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black tabular-nums ${isMine ? "bg-[#1d6a45] text-white" : full ? "bg-[#fdecec] text-[#b33d3d]" : on ? "bg-white text-ink" : "bg-sky-1 text-planet-ink"}`}>
                      {isMine ? "신청 완료" : full ? "마감" : `남은 자리 ${seats}`}
                    </span>
                  </span>
                  <span className={`mt-1 text-xs font-semibold tabular-nums ${on ? "text-planet-soft" : "text-mute"}`}>
                    정원 {g.capacity}명 · 신청 {g.taken}명
                  </span>
                  {(g.when || g.mode) && (
                    <span className="mt-2 flex flex-wrap items-center gap-1.5 text-sm font-bold">
                      {g.mode && <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${MODE_TONE[g.mode]}`}>{MEETING_MODE_LABEL[g.mode]}</span>}
                      {g.when && <span>{g.when.replace(/ · (대면|비대면)$/, "")}</span>}
                    </span>
                  )}
                  {g.place && <span className={`mt-1 text-xs ${on ? "text-planet-soft" : "text-mute"}`}>{isLink(g.place) ? "접속 링크는 확정 메일로 안내합니다" : `장소 ${g.place}`}</span>}
                  {g.mentors.length > 0 && <span className={`mt-1 text-xs font-semibold ${on ? "text-white" : "text-planet-ink"}`}>담당 멘토 {g.mentors.join(", ")}</span>}
                  {g.note && <span className={`mt-2 whitespace-pre-wrap text-xs leading-relaxed ${on ? "text-planet-soft" : "text-mute"}`}>{g.note}</span>}
                </label>
              );
            })}
          </div>
          {left === 0 && <p className="mt-3 text-sm font-semibold text-[#1d6a45]">신청할 수 있는 {word}을 모두 신청했습니다.</p>}
        </section>
      )}

      {/* 3. 신청 */}
      {canPickGroups && left > 0 && (
        <section className="rounded-3xl border border-ink/10 bg-white p-4 sm:p-6">
          <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-planet-ink">{step(3)} · 신청 완료</p>
          {chosen.length > 0 ? (
            <ul className="mt-3 grid gap-1.5 text-sm">
              {groups
                .filter((g) => chosen.includes(g.id))
                .map((g) => (
                  <li key={g.id} className="rounded-xl bg-gradient-to-br from-[#3a74e0] to-[#5a63e6] px-3.5 py-2.5 font-bold text-white">
                    {g.name}
                    {g.when ? ` · ${g.when}` : ""}
                  </li>
                ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-mute">위에서 {word}을 골라 주세요.</p>
          )}
          <label className="mt-4 flex items-start gap-2.5 text-xs leading-relaxed text-mute">
            <input type="checkbox" name="consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-planet-ink" />
            <span>
              {roster ? "멘토링 진행 안내를 위해 참가자 명단의 이름, 연락처, 이메일을 이용하는 데 동의합니다." : "멘토링 진행 안내를 위해 입력한 이름, 회사명, 연락처, 이메일을 이용하는 데 동의합니다."} 멘토링 종료 후 1년이 지나면 파기합니다.
            </span>
          </label>
          {state.error && (
            <p role="alert" className="mt-3 rounded-xl bg-[#fdecec] px-3 py-2 text-sm font-semibold text-[#b33d3d]">
              {state.error}
              {state.joined?.length ? ` (${state.joined.join(", ")}은(는) 신청되었습니다)` : ""}
            </p>
          )}
          <button type="submit" disabled={!ready || pending} className="mt-4 w-full rounded-xl bg-planet-ink px-4 py-3.5 text-sm font-bold text-white transition-colors hover:bg-ink disabled:opacity-50">
            {pending ? "신청하는 중…" : `${word} 신청하기`}
          </button>
          <p className="mt-2 text-center text-xs text-mute">정원 안이면 바로 확정되고 안내 메일이 나갑니다.</p>
        </section>
      )}
    </form>
  );
}
