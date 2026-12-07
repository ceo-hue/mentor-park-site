"use client";

import { useActionState, useState, useTransition } from "react";
import { GROUP_MODE_HINT, GROUP_MODE_LABEL, MAX_GROUP_CAPACITY, MAX_GROUPS, nextGroupName, type GroupMode, type ProjectGroup, type ProjectMentor } from "@/lib/mentoring/config";
import { saveCrew, saveGroups } from "../group-actions";
import type { FormState } from "@/lib/mentoring/form";

const INPUT = "mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";
const CELL = "min-w-0 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-planet-ink";
const newKey = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 10)}`;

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

function Status({ state, ok }: { state: FormState; ok: string }) {
  if (state.error) return <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</span>;
  if (state.ok) return <span role="status" className="text-xs font-semibold text-planet-ink">{ok}</span>;
  return null;
}

/** 프로젝트 멘토진: 그룹마다 이 명단에서 담당 멘토를 고른다 */
export function CrewForm({ id, crew }: { id: string; crew: ProjectMentor[] }) {
  const { state, pending, onSubmit } = useKeepForm(saveCrew);
  const [rows, setRows] = useState<ProjectMentor[]>(() => (crew.length ? crew : [{ id: "", name: "" }]).map((c) => ({ ...c, id: c.id || newKey("m") })));
  const set = (key: string, field: keyof ProjectMentor, value: string) => setRows((x) => x.map((r) => (r.id === key ? { ...r, [field]: value } : r)));
  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-3">
      <input type="hidden" name="id" value={id} />
      <p className="text-xs text-mute">이 프로젝트에 참여하는 멘토 명단입니다. 그룹 탭에서 그룹마다 담당 멘토를 배정하면, 신청 페이지와 확정 메일에 이름·소속이 보입니다 (연락처는 보이지 않습니다).</p>
      <div className="grid gap-1.5">
        <div className="hidden grid-cols-[2rem_1fr_1.2fr_1.4fr_1fr_2.25rem] gap-1.5 px-1 text-[11px] font-bold text-mute md:grid">
          <span>#</span>
          <span>이름 *</span>
          <span>소속·직함</span>
          <span>이메일</span>
          <span>연락처</span>
          <span />
        </div>
        {rows.map((r, i) => (
          <div key={r.id} className="grid grid-cols-2 gap-1.5 rounded-xl bg-sky-0 p-2 md:grid-cols-[2rem_1fr_1.2fr_1.4fr_1fr_2.25rem] md:items-center md:bg-transparent md:p-0">
            <span className="col-span-2 font-mono text-xs font-bold text-mute md:col-span-1">{i + 1}</span>
            <input type="hidden" name="cid" value={r.id} />
            <input name="cname" value={r.name} onChange={(e) => set(r.id, "name", e.target.value)} placeholder="이름" maxLength={40} className={CELL} aria-label={`${i + 1}번 멘토 이름`} />
            <input name="corg" value={r.org ?? ""} onChange={(e) => set(r.id, "org", e.target.value)} placeholder="예: 온에어플래닛 대표" maxLength={80} className={CELL} aria-label={`${i + 1}번 멘토 소속`} />
            <input name="cemail" type="email" value={r.email ?? ""} onChange={(e) => set(r.id, "email", e.target.value)} placeholder="이메일" maxLength={120} className={CELL} aria-label={`${i + 1}번 멘토 이메일`} />
            <input name="cphone" value={r.phone ?? ""} onChange={(e) => set(r.id, "phone", e.target.value)} placeholder="010-0000-0000" maxLength={30} className={CELL} aria-label={`${i + 1}번 멘토 연락처`} />
            <button type="button" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))} aria-label={`${i + 1}번 멘토 빼기`} title="멘토진에서 빼기 (그룹 배정에서도 빠집니다)" className="grid size-9 place-items-center rounded-lg text-mute hover:bg-white hover:text-[#b33d3d]">
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setRows((x) => [...x, { id: newKey("m"), name: "" }])} className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink">
          + 멘토 추가
        </button>
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-5 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
          {pending ? "저장 중…" : "멘토진 저장"}
        </button>
        <Status state={state} ok="저장했습니다. 그룹 탭에서 담당 멘토를 배정할 수 있습니다." />
      </div>
    </form>
  );
}

type GroupRow = ProjectGroup;

/** 운영 방식과 그룹 목록: 그룹 이름·정원·담당 멘토 (세션형은 날짜·시간·장소까지) */
export function GroupsForm({
  id,
  oneOnOne,
  groupMode,
  groups,
  groupPick,
  crew,
  taken,
}: {
  id: string;
  oneOnOne: boolean;
  groupMode: GroupMode | null;
  groups: ProjectGroup[];
  groupPick: number;
  crew: ProjectMentor[];
  /** 그룹별 확정 신청 수 */
  taken: Record<string, number>;
}) {
  const { state, pending, onSubmit } = useKeepForm(saveGroups);
  const [mode, setMode] = useState<GroupMode | "">(groupMode ?? "");
  const [rows, setRows] = useState<GroupRow[]>(groups);
  const [bulk, setBulk] = useState({ count: 4, capacity: 6 });
  const set = (key: string, patch: Partial<GroupRow>) => setRows((x) => x.map((r) => (r.id === key ? { ...r, ...patch } : r)));
  const add = (n: number, capacity: number) =>
    setRows((x) => {
      const next = [...x];
      for (let k = 0; k < n && next.length < MAX_GROUPS; k++) {
        const base = next[next.length - 1];
        // 이미 있는 이름은 건너뛴다 (그룹 A·B가 있으면 그룹 C부터)
        let n = next.length;
        while (next.some((r) => r.name === nextGroupName(n))) n++;
        next.push({ id: newKey("g"), name: nextGroupName(n), capacity, mentors: [], ...(base?.mode ? { mode: base.mode } : {}), ...(base?.date ? { date: base.date } : {}), ...(base?.place ? { place: base.place } : {}) });
      }
      return next;
    });
  const totalCap = rows.reduce((n, r) => n + (Number(r.capacity) || 0), 0);

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 rounded-2xl bg-sky-0 p-3 md:grid-cols-[1fr_1fr_auto]">
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" name="one_on_one" defaultChecked={oneOnOne} className="size-4 accent-planet-ink" />
          1:1 회차 예약도 받기
        </label>
        <label className="block text-xs font-bold">
          그룹 멘토링
          <select name="group_mode" value={mode} onChange={(e) => setMode(e.target.value as GroupMode | "")} className={INPUT}>
            <option value="">사용 안 함</option>
            <option value="session">{GROUP_MODE_LABEL.session} · 그룹마다 날짜·시간</option>
            <option value="team">{GROUP_MODE_LABEL.team} · 프로젝트 내내 같은 팀</option>
          </select>
        </label>
        <label className="block text-xs font-bold">
          1인당 신청 그룹 수
          <input name="group_pick" type="number" min={1} max={20} defaultValue={groupPick} className={`${INPUT} w-24`} />
        </label>
        {mode && <p className="text-xs text-mute md:col-span-3">{GROUP_MODE_HINT[mode]}</p>}
      </div>

      {mode && (
        <>
          <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-dashed border-ink/15 p-3">
            <p className="w-full text-xs font-bold">그룹 한 번에 만들기</p>
            <label className="text-xs font-semibold text-mute">
              그룹 수
              <input type="number" min={1} max={MAX_GROUPS} value={bulk.count} onChange={(e) => setBulk((b) => ({ ...b, count: Number(e.target.value) }))} className={`${CELL} ml-1.5 w-20`} />
            </label>
            <label className="text-xs font-semibold text-mute">
              그룹당 정원
              <input type="number" min={1} max={MAX_GROUP_CAPACITY} value={bulk.capacity} onChange={(e) => setBulk((b) => ({ ...b, capacity: Number(e.target.value) }))} className={`${CELL} ml-1.5 w-20`} />
            </label>
            <button type="button" onClick={() => add(Math.max(1, Math.min(bulk.count, MAX_GROUPS)), Math.max(1, Math.min(bulk.capacity, MAX_GROUP_CAPACITY)))} className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink">
              {bulk.count}개 추가
            </button>
            <span className="ml-auto text-xs font-bold tabular-nums text-mute">
              그룹 {rows.length}개 · 총 정원 {totalCap}명
            </span>
          </div>

          {crew.length === 0 && <p className="rounded-xl bg-[#fff5e4] px-3 py-2 text-xs font-semibold text-[#865510]">담당 멘토를 배정하려면 먼저 멘토진 탭에서 멘토를 등록해 주세요.</p>}

          <div className="grid gap-2.5">
            {rows.map((r) => {
              const count = taken[r.id] ?? 0;
              const full = count >= r.capacity;
              return (
                <div key={r.id} className="rounded-2xl border border-ink/10 bg-white p-3">
                  <input type="hidden" name="gid" value={r.id} />
                  <div className="grid gap-2 sm:grid-cols-[1fr_7rem_auto] sm:items-end">
                    <label className="block text-[11px] font-bold text-mute">
                      그룹 이름
                      <input name="gname" value={r.name} onChange={(e) => set(r.id, { name: e.target.value })} maxLength={30} required className={`${CELL} mt-1 w-full font-bold text-ink`} />
                    </label>
                    <label className="block text-[11px] font-bold text-mute">
                      정원
                      <input name="gcap" type="number" min={Math.max(1, count)} max={MAX_GROUP_CAPACITY} value={r.capacity} onChange={(e) => set(r.id, { capacity: Number(e.target.value) })} required className={`${CELL} mt-1 w-full`} />
                    </label>
                    <span className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${full ? "bg-[#fdecec] text-[#b33d3d]" : count ? "bg-[#e7f6ee] text-[#1d6a45]" : "bg-sky-0 text-mute"}`}>
                        신청 {count}/{r.capacity}
                      </span>
                      <button
                        type="button"
                        disabled={count > 0}
                        onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))}
                        title={count > 0 ? "신청자가 있는 그룹은 지울 수 없습니다" : "그룹 지우기"}
                        aria-label={`${r.name} 지우기`}
                        className="grid size-8 place-items-center rounded-lg text-mute hover:bg-sky-0 hover:text-[#b33d3d] disabled:opacity-30"
                      >
                        ×
                      </button>
                    </span>
                  </div>
                  <div className={`mt-2 grid gap-2 ${mode === "session" ? "sm:grid-cols-[9rem_6rem_6rem_7rem_1fr]" : "sm:grid-cols-[7rem_1fr]"}`}>
                    {mode === "session" && (
                      <>
                        <input type="date" name="gdate" value={r.date ?? ""} onChange={(e) => set(r.id, { date: e.target.value })} aria-label={`${r.name} 날짜`} className={CELL} />
                        <input type="time" name="gstart" value={r.start ?? ""} onChange={(e) => set(r.id, { start: e.target.value })} aria-label={`${r.name} 시작`} className={CELL} />
                        <input type="time" name="gend" value={r.end ?? ""} onChange={(e) => set(r.id, { end: e.target.value })} aria-label={`${r.name} 끝`} className={CELL} />
                      </>
                    )}
                    {mode !== "session" && (
                      <>
                        <input type="hidden" name="gdate" value="" />
                        <input type="hidden" name="gstart" value="" />
                        <input type="hidden" name="gend" value="" />
                      </>
                    )}
                    <select name="gmode" value={r.mode ?? ""} onChange={(e) => set(r.id, { mode: (e.target.value || undefined) as GroupRow["mode"] })} aria-label={`${r.name} 방식`} className={CELL}>
                      <option value="">방식 미정</option>
                      <option value="in_person">대면</option>
                      <option value="remote">비대면</option>
                    </select>
                    <input name="gplace" value={r.place ?? ""} onChange={(e) => set(r.id, { place: e.target.value })} maxLength={300} placeholder={r.mode === "remote" ? "접속 링크 (https://…)" : "장소 (예: 센터 3층 세미나실)"} aria-label={`${r.name} 장소`} className={CELL} />
                  </div>
                  <textarea name="gnote" value={r.note ?? ""} onChange={(e) => set(r.id, { note: e.target.value })} rows={1} maxLength={500} placeholder="참가자에게 보일 안내 (주제·준비물 등, 선택)" aria-label={`${r.name} 안내`} className={`${CELL} mt-2 w-full`} />
                  {crew.length > 0 && (
                    <fieldset className="mt-2">
                      <legend className="text-[11px] font-bold text-mute">담당 멘토</legend>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {crew.map((c) => {
                          const on = r.mentors.includes(c.id);
                          return (
                            <label key={c.id} className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-bold ${on ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white text-mute hover:border-planet-ink hover:text-ink"}`}>
                              <input
                                type="checkbox"
                                name={`gmentors_${r.id}`}
                                value={c.id}
                                checked={on}
                                onChange={() => set(r.id, { mentors: on ? r.mentors.filter((m) => m !== c.id) : [...r.mentors, c.id] })}
                                className="sr-only"
                              />
                              {on ? "✓ " : ""}
                              {c.name}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  )}
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => add(1, rows[rows.length - 1]?.capacity ?? 6)} disabled={rows.length >= MAX_GROUPS} className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink disabled:opacity-50">
            + 그룹 하나 추가
          </button>
        </>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-ink/10 pt-3">
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-5 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
          {pending ? "저장 중…" : "운영 방식·그룹 저장"}
        </button>
        <Status state={state} ok="저장했습니다. 신청 페이지에 바로 반영됩니다." />
      </div>
    </form>
  );
}
