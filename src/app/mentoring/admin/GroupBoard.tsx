"use client";

import { useActionState, useState, useTransition } from "react";
import { addGroupMember, cancelGroupSignup, moveGroupSignup } from "../group-actions";
import type { FormState } from "@/lib/mentoring/form";
import { dialable } from "./PhoneLinks";

export type BoardMember = { id: string; name: string; company: string; item: string; email: string; phone: string; mailed: boolean };
export type BoardGroup = { id: string; name: string; capacity: number; when: string; place: string; note: string; mentors: string[]; members: BoardMember[] };

const CELL = "min-w-0 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-planet-ink";

/** 멘토 관리: 그룹별 신청 현황. 신청자를 다른 그룹으로 옮기거나 취소하고, 직접 넣을 수 있다 */
export function GroupBoard({
  projectId,
  modeLabel,
  groups,
  roster,
  waiting,
  mailReady,
  done,
  title = true,
}: {
  projectId: string;
  modeLabel: string;
  /** 카드 머리에 이미 '그룹 멘토링'이 있으면 false */
  title?: boolean;
  groups: BoardGroup[];
  /** 명단 이름 (직접 추가할 때 고른다). 명단이 없으면 빈 배열 */
  roster: string[];
  /** 명단에 있지만 아직 그룹을 고르지 않은 사람 */
  waiting: string[];
  mailReady: boolean;
  done: boolean;
}) {
  const total = groups.reduce((n, g) => n + g.capacity, 0);
  const taken = groups.reduce((n, g) => n + g.members.length, 0);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black">
          {title && "그룹 멘토링 "}
          <span className="rounded-full bg-sky-1 px-2 py-0.5 text-[11px] font-bold text-planet-ink">{modeLabel}</span>
        </h3>
        <span className="text-xs font-bold tabular-nums text-mute">
          그룹 {groups.length}개 · 신청 {taken}/{total}명
        </span>
      </div>
      <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => (
          <GroupCard key={g.id} projectId={projectId} group={g} others={groups.filter((o) => o.id !== g.id)} roster={roster} mailReady={mailReady} done={done} />
        ))}
      </div>
      {waiting.length > 0 && (
        <p className="mt-2 rounded-xl bg-[#fff5e4] px-3 py-2 text-xs leading-relaxed text-[#865510]">
          <b>아직 그룹을 고르지 않은 참가자 {waiting.length}명</b> · {waiting.join(", ")}
        </p>
      )}
    </div>
  );
}

function GroupCard({ projectId, group, others, roster, mailReady, done }: { projectId: string; group: BoardGroup; others: BoardGroup[]; roster: string[]; mailReady: boolean; done: boolean }) {
  const [adding, setAdding] = useState(false);
  const count = group.members.length;
  const full = count >= group.capacity;
  const pct = Math.min(100, Math.round((count / group.capacity) * 100));
  return (
    <div className="overflow-hidden rounded-2xl border border-ink/10 bg-white">
      <div className="bg-sky-0 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <b className="truncate">{group.name}</b>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black tabular-nums ${full ? "bg-[#fdecec] text-[#b33d3d]" : "bg-white text-planet-ink"}`}>
            {count}/{group.capacity}명{full ? " · 마감" : ""}
          </span>
        </div>
        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white" aria-hidden="true">
          <span className={`block h-full ${full ? "bg-[#d9534f]" : "bg-planet-ink"}`} style={{ width: `${pct}%` }} />
        </span>
        {group.when && <p className="mt-1.5 text-xs font-semibold text-ink">{group.when}</p>}
        {group.place && <p className="truncate text-xs text-mute">{group.place}</p>}
        <p className={`mt-1 text-xs font-semibold ${group.mentors.length ? "text-planet-ink" : "text-[#865510]"}`}>{group.mentors.length ? `담당 ${group.mentors.join(", ")}` : "담당 멘토 미배정"}</p>
      </div>
      {count === 0 ? (
        <p className="px-3.5 py-3 text-xs text-mute">아직 신청한 사람이 없습니다.</p>
      ) : (
        <ul className="divide-y divide-ink/10">
          {group.members.map((m) => (
            <MemberRow key={m.id} projectId={projectId} member={m} others={others} />
          ))}
        </ul>
      )}
      {!done && (
        <div className="border-t border-ink/10 px-3.5 py-2">
          {adding ? (
            <AddMember projectId={projectId} groupId={group.id} roster={roster} mailReady={mailReady} onClose={() => setAdding(false)} />
          ) : (
            <button type="button" disabled={full} onClick={() => setAdding(true)} className="text-xs font-bold text-planet-ink hover:underline disabled:text-mute disabled:no-underline">
              {full ? "정원이 찼습니다" : "+ 직접 추가"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function MemberRow({ projectId, member, others }: { projectId: string; member: BoardMember; others: BoardGroup[] }) {
  const [moveState, moveAction, moving] = useActionState<FormState, FormData>(moveGroupSignup, {});
  const [cancelState, cancelAction, cancelling] = useActionState<FormState, FormData>(cancelGroupSignup, {});
  const [, start] = useTransition();
  const [target, setTarget] = useState("");
  const send = (fn: (d: FormData) => void, extra: Record<string, string> = {}) => {
    const data = new FormData();
    data.set("project", projectId);
    data.set("signup", member.id);
    Object.entries(extra).forEach(([k, v]) => data.set(k, v));
    start(() => fn(data));
  };
  const error = moveState.error ?? cancelState.error;
  return (
    <li className="px-3.5 py-2 text-sm">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <b>{member.name}</b>
          {(member.company || member.item) && <span className="text-xs text-mute"> · {[member.company, member.item].filter(Boolean).join(" · ")}</span>}
          {/* 휴대폰에서는 이메일과 연락처를 두 줄로 (한 줄이면 연락처가 잘린다) */}
          <span className="block text-[11px] text-mute sm:truncate">
            <span className="block truncate sm:inline">{member.email}</span>
            {member.phone && <span className="block sm:inline"><span className="hidden sm:inline"> · </span><a href={`tel:${dialable(member.phone)}`} className="font-semibold text-planet-ink">{member.phone}</a></span>}
            {member.mailed && <span className="block sm:inline"><span className="hidden sm:inline"> · </span>✉ 확정 메일</span>}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {others.length > 0 && (
            <select
              value={target}
              disabled={moving}
              onChange={(e) => {
                setTarget(e.target.value);
                if (e.target.value) send(moveAction, { group: e.target.value });
              }}
              aria-label={`${member.name} 다른 그룹으로 옮기기`}
              className="max-w-24 rounded-md border border-ink/15 bg-white px-1.5 py-1 text-[11px] font-bold text-mute"
            >
              <option value="">옮기기</option>
              {others.map((o) => (
                <option key={o.id} value={o.id} disabled={o.members.length >= o.capacity}>
                  {o.name}
                  {o.members.length >= o.capacity ? " (마감)" : ""}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={cancelling}
            onClick={() => {
              if (window.confirm(`${member.name} 님의 그룹 신청을 취소할까요? 자리가 다시 열립니다.`)) send(cancelAction);
            }}
            className="rounded-md px-1.5 py-1 text-[11px] font-bold text-mute hover:bg-[#fdecec] hover:text-[#b33d3d]"
          >
            취소
          </button>
        </span>
      </div>
      {error && <p role="alert" className="mt-1 text-[11px] font-semibold text-[#b33d3d]">{error}</p>}
    </li>
  );
}

function AddMember({ projectId, groupId, roster, mailReady, onClose }: { projectId: string; groupId: string; roster: string[]; mailReady: boolean; onClose: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addGroupMember, {});
  const [, start] = useTransition();
  const [person, setPerson] = useState(roster.length ? "0" : "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
      className="grid gap-1.5"
    >
      <input type="hidden" name="project" value={projectId} />
      <input type="hidden" name="group" value={groupId} />
      {roster.length > 0 && (
        <select name="person" value={person} onChange={(e) => setPerson(e.target.value)} aria-label="명단에서 고르기" className={CELL}>
          {roster.map((n, i) => (
            <option key={i} value={i}>
              {n}
            </option>
          ))}
          <option value="">명단에 없는 사람 직접 입력</option>
        </select>
      )}
      {person === "" && (
        <>
          <input name="name" required maxLength={40} placeholder="이름" aria-label="이름" className={CELL} />
          <input name="email" type="email" required maxLength={120} placeholder="이메일" aria-label="이메일" className={CELL} />
          <input name="phone" maxLength={30} placeholder="연락처" aria-label="연락처" className={CELL} />
          <input name="company" maxLength={120} placeholder="회사명" aria-label="회사명" className={CELL} />
        </>
      )}
      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-mute">
        <input type="checkbox" name="mail" defaultChecked={mailReady} disabled={!mailReady} className="size-3.5 accent-planet-ink" />
        확정 메일 보내기
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-3.5 py-1.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
          {pending ? "넣는 중…" : "그룹에 넣기"}
        </button>
        <button type="button" onClick={onClose} className="text-xs font-bold text-mute hover:text-ink">
          닫기
        </button>
        {state.error && <span role="alert" className="text-[11px] font-semibold text-[#b33d3d]">{state.error}</span>}
        {state.ok && <span role="status" className="text-[11px] font-semibold text-planet-ink">넣었습니다.</span>}
      </div>
    </form>
  );
}
