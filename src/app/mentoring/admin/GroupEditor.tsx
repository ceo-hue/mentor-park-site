"use client";

import { Constellation } from "@/components/ui/toggles/Constellation";
import { Saturn } from "@/components/ui/toggles/Marks";
import fx from "@/components/ui/toggles/toggles.module.css";
import { useActionState, useState, useTransition } from "react";
import { MAX_GROUP_CAPACITY, MAX_GROUPS, nextGroupName, type ProjectGroup, type ProjectMentor } from "@/lib/mentoring/config";
import { saveCrew, type SaveState } from "../group-actions";
import { KeptDialog } from "./CenterDialog";

const CELL = "min-w-0 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-planet-ink";
const newKey = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 10)}`;

function useKeepForm(fn: (prev: SaveState, form: FormData) => Promise<SaveState>) {
  const [state, action, pending] = useActionState<SaveState, FormData>(fn, {});
  const [, start] = useTransition();
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    start(() => action(data));
  };
  const send = (data: FormData) => start(() => action(data));
  return { state, pending, onSubmit, send };
}

/** 신청자가 있는 그룹에 영향이 가는 저장 전에 묻는 창: 무엇이 바뀌는지 보여 주고, 저장하거나 돌아간다 */
export function ChangeConfirm({ lines, onSave, onClose }: { lines: string[] | null; onSave: (notify: boolean) => void; onClose: () => void }) {
  const [notify, setNotify] = useState(true);
  return (
    <KeptDialog
      open={Boolean(lines)}
      onClose={onClose}
      label="저장 전 확인"
      title="신청자가 있는 그룹이 바뀝니다"
      hint="저장하면 신청 페이지와 앞으로 나갈 일정 알림 메일에 바로 반영됩니다"
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => onSave(notify)} className="rounded-full bg-planet-ink px-5 py-2 text-xs font-bold text-white hover:brightness-110">{notify ? "저장하고 안내 메일 보내기" : "메일 없이 저장"}</button>
          <button type="button" onClick={onClose} className="rounded-full border border-ink/15 bg-white px-5 py-2 text-xs font-bold hover:border-planet-ink">취소하고 돌아가기</button>
        </div>
      }
    >
      <ul className="space-y-1.5">
        {(lines ?? []).map((l) => (
          <li key={l} className="rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm font-semibold">{l}</li>
        ))}
      </ul>
      <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-ink/10 bg-sky-0 px-3 py-2.5">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-planet-ink" />
        <span className="text-sm">
          <span className="block font-bold">이 그룹 신청자에게 변경 안내 메일 보내기</span>
          <span className="mt-0.5 block text-xs text-mute">바뀐 칸과 새 그룹 정보(일정·장소·담당 멘토)를 한 사람에게 한 통씩 보냅니다. 보낸 기록은 신청자 메일 기록에 남습니다.</span>
        </span>
      </label>
      {!notify && (
        <p className="mt-2 rounded-xl bg-[#fffaf4] px-3 py-2 text-xs font-semibold leading-relaxed text-[#9a4b14]">
          메일을 보내지 않으면, 이미 받은 신청 확인 메일에는 예전 내용이 남아 있습니다. 다음 일정 알림 메일부터는 새 내용으로 나갑니다.
        </p>
      )}
    </KeptDialog>
  );
}

/** 저장된 멘토진과 비교해 신청자가 있는 그룹의 담당 멘토에게 생기는 변화 */
function crewChanges(saved: ProjectMentor[], rows: ProjectMentor[], busy: Record<string, string[]>) {
  const lines: string[] = [];
  for (const c of saved) {
    const groups = busy[c.id];
    if (!groups?.length) continue;
    const now = rows.find((r) => r.id === c.id);
    if (!now || !now.name.trim()) lines.push(`${c.name} 멘토가 빠집니다 → ${groups.join(", ")} 담당에서도 빠집니다`);
    else if (now.name.trim() !== c.name || (now.org ?? "").trim() !== (c.org ?? "")) lines.push(`${c.name} 멘토의 이름·소속이 바뀝니다 → ${groups.join(", ")} 신청 페이지에 새 이름·소속이 보입니다`);
  }
  return lines;
}

/** 저장 뒤 알림 글: 안내 메일을 보냈는지까지 */
export const savedText = (state: SaveState, plain: string) =>
  state.mailFailed ? "저장했습니다. 다만 변경 안내 메일은 보내지 못했습니다. 신청자에게 따로 알려 주세요."
    : state.notified ? `저장했고, 신청자 ${state.notified}명에게 변경 안내 메일을 보냅니다.`
    : plain;

function Status({ state, ok }: { state: SaveState; ok: string }) {
  if (state.error) return <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</span>;
  if (state.ok) return <span role="status" className="text-xs font-semibold text-planet-ink">{ok}</span>;
  return null;
}

/** 사이트에 등록한 멘토 (멘토진에 바로 고를 수 있다) */
export type PoolMentor = { slug: string; name: string; org: string; email: string; phone: string; photo: string };
/** 등록 멘토가 이미 멘토진에 있나: 이름으로 본다 (행사 멘토는 운영 메일을 함께 써서 이메일로는 가릴 수 없다) */
const samePerson = (r: ProjectMentor, m: PoolMentor) => r.name.trim() === m.name;

/** 멘토링 멘토단: 등록한 멘토단에서 누르거나 직접 적는다. 그룹마다 이 명단에서 담당 멘토를 고른다 */
export function CrewForm({ id, crew, pool = [], busy = {} }: { id: string; crew: ProjectMentor[]; pool?: PoolMentor[]; busy?: Record<string, string[]> }) {
  const { state, pending, send } = useKeepForm(saveCrew);
  const [ask, setAsk] = useState<{ data: FormData; lines: string[] } | null>(null);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const lines = crewChanges(crew, rows, busy);
    if (lines.length) setAsk({ data, lines });
    else send(data);
  };
  // 등록 멘토단이 있으면 빈 줄 없이 시작한다 (아래에서 누르면 들어온다)
  const [rows, setRows] = useState<ProjectMentor[]>(() => (crew.length || pool.length ? crew : [{ id: "", name: "" }]).map((c) => ({ ...c, id: c.id || newKey("m") })));
  const set = (key: string, field: keyof ProjectMentor, value: string) => setRows((x) => x.map((r) => (r.id === key ? { ...r, [field]: value } : r)));
  const pick = (m: PoolMentor) => setRows((x) => (x.some((r) => samePerson(r, m)) ? x.filter((r) => !samePerson(r, m)) : [...x.filter((r) => r.name.trim() || r.email || r.org), crew.find((c) => samePerson(c, m)) ?? { id: newKey("m"), name: m.name, org: m.org, email: m.email, ...(m.phone ? { phone: m.phone } : {}) }]));
  const inCrew = pool.filter((m) => rows.some((r) => samePerson(r, m))).length;
  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-3">
      <input type="hidden" name="id" value={id} />
      <p className="text-xs text-mute">이 멘토링에 참여하는 멘토 명단입니다. 운영 방식의 팀·시간대 그룹 설정에서 그룹마다 담당 멘토를 배정하면, 신청 페이지와 확정 메일에 이름·소속이 보입니다 (연락처는 보이지 않습니다).</p>
      {pool.length > 0 && (
        <div className="rounded-2xl border border-ink/10 bg-white p-3">
          <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
            <p className="text-sm font-black">멘토단에서 고르기</p>
            <p className="text-[11px] text-mute">누르면 멘토진에 들어오고, 한 번 더 누르면 빠집니다 · {pool.length}명 중 {inCrew}명</p>
          </div>
          <div className={`grid grid-cols-1 gap-1.5 min-[420px]:grid-cols-2 md:grid-cols-3 ${fx.sky}`}>
            {pool.map((m) => {
              const on = rows.some((r) => samePerson(r, m));
              return (
                <button key={m.slug} type="button" aria-pressed={on} onClick={() => pick(m)} className={`flex min-w-0 items-center gap-2 rounded-xl border p-1.5 pr-2.5 text-left transition-colors ${on ? "border-planet-ink bg-sky-0" : "border-ink/10 hover:border-planet-ink/50"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.photo} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{m.name}</span>
                    <span className="block truncate text-[11px] text-mute">{m.org}</span>
                  </span>
                  <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-black ${on ? "bg-planet-ink text-white" : "border border-ink/20 text-transparent"}`}>✓</span>
                </button>
              );
            })}
            <Constellation />
          </div>
        </div>
      )}
      {rows.length > 0 && <p className="pt-1 text-xs font-black">이 멘토링의 멘토진 <span className="tabular-nums text-mute">{rows.length}명</span></p>}
      {rows.some((r) => r.name.trim() && !r.email) && (
        <p className="rounded-xl bg-[#fffaf4] px-3 py-2 text-[11px] font-semibold text-[#9a4b14]">
          이메일이 빈 멘토가 있습니다. 행사 멘토는 등록 정보에 운영 메일만 있어 개인 이메일이 비어 있습니다. 칸에 적고 저장하면, 다음 멘토링에서 같은 멘토를 고를 때 자동으로 채워집니다.
        </p>
      )}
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
            <input name="cemail" type="email" value={r.email ?? ""} onChange={(e) => set(r.id, "email", e.target.value)} placeholder="개인 이메일" maxLength={120} className={`${CELL} ${!r.email && r.name.trim() ? "border-[#e0a36a] bg-[#fffaf4]" : ""}`} aria-label={`${i + 1}번 멘토 이메일`} />
            <input name="cphone" value={r.phone ?? ""} onChange={(e) => set(r.id, "phone", e.target.value)} placeholder="010-0000-0000" maxLength={30} className={CELL} aria-label={`${i + 1}번 멘토 연락처`} />
            <button type="button" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))} aria-label={`${i + 1}번 멘토 빼기`} title="멘토진에서 빼기 (그룹 배정에서도 빠집니다)" className="grid size-9 place-items-center rounded-lg text-mute hover:bg-white hover:text-[#b33d3d]">
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setRows((x) => [...x, { id: newKey("m"), name: "" }])} className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink">
          + {pool.length ? "멘토단에 없는 멘토 직접 추가" : "멘토 추가"}
        </button>
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-5 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
          {pending ? "저장 중…" : "멘토진 저장"}
        </button>
        <Status state={state} ok={savedText(state, "저장했습니다. 운영 방식의 팀·그룹 설정에서 담당 멘토를 배정할 수 있습니다.")} />
      </div>
      <ChangeConfirm key={ask ? "ask" : "idle"} lines={ask?.lines ?? null} onClose={() => setAsk(null)} onSave={(notify) => { if (ask) { if (notify) ask.data.set("notify", "on"); send(ask.data); } setAsk(null); }} />
    </form>
  );
}

export type GroupRow = ProjectGroup;
/** 이 줄이 어디에 속하는지: 회차 번호(시간대 그룹) 또는 0(팀) */
export const roundOf = (r: Pick<GroupRow, "round">) => r.round ?? 0;

/** 팀 또는 한 회차의 시간대 그룹 목록 편집 (설정 창 위에 뜨는 가운데 창 안).
 *  rows는 멘토링의 모든 팀·그룹이고, 이 편집기는 round가 같은 줄만 보여 준다.
 *  칸 이름(gid·gname…·ground)은 saveProjectSettings가 읽는다: 바깥 설정 폼 안에 있어 접혀 있거나 창이 닫혀 있어도 함께 저장된다 */
export function GroupRowsEditor({
  round = 0,
  rows: all,
  setRows,
  crew,
  taken,
}: {
  /** 시간대 그룹을 고칠 회차 번호. 0이면 팀 */
  round?: number;
  rows: GroupRow[];
  setRows: (rows: GroupRow[]) => void;
  crew: ProjectMentor[];
  /** 그룹별 확정 신청 수 */
  taken: Record<string, number>;
}) {
  const slot = round > 0;
  const noun = slot ? "그룹" : "팀";
  const rows = all.filter((r) => roundOf(r) === round);
  const [bulk, setBulk] = useState({ count: 4, capacity: 6 });
  const [bulkOpen, setBulkOpen] = useState(false);
  // 펼친 줄 (평소엔 한 줄 요약, 누르면 그 줄만 고친다. 하나만 새로 만들면 펼쳐서 보여 준다)
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const toggle = (key: string) => setOpened((x) => { const n = new Set(x); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const set = (key: string, patch: Partial<GroupRow>) => setRows(all.map((r) => (r.id === key ? { ...r, ...patch } : r)));
  const nameAt = (n: number) => nextGroupName(n).replace("그룹", noun);
  const add = (n: number, capacity: number) => {
    const mine = [...rows];
    const made: GroupRow[] = [];
    for (let k = 0; k < n && all.length + made.length < MAX_GROUPS; k++) {
      const base = mine[mine.length - 1];
      // 이미 있는 이름은 건너뛴다 (그룹 A·B가 있으면 그룹 C부터)
      let i = mine.length;
      while (mine.some((r) => r.name === nameAt(i))) i++;
      const row: GroupRow = { id: newKey("g"), name: nameAt(i), capacity, mentors: [], ...(slot ? { round } : {}), ...(base?.mode ? { mode: base.mode } : {}), ...(slot && base?.date ? { date: base.date } : {}), ...(base?.place ? { place: base.place } : {}) };
      mine.push(row);
      made.push(row);
    }
    setRows([...all, ...made]);
    if (made.length === 1) setOpened((o) => new Set(o).add(made[0].id));
  };
  const totalCap = rows.reduce((n, r) => n + (Number(r.capacity) || 0), 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold tabular-nums text-mute">{noun} {rows.length}개 · 총 정원 {totalCap}명</span>
        <span className="ml-auto flex flex-wrap gap-1.5">
          <button type="button" onClick={() => add(1, rows[rows.length - 1]?.capacity ?? 6)} disabled={all.length >= MAX_GROUPS} className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink disabled:opacity-50">
            + {noun} 추가
          </button>
          <button type="button" aria-expanded={bulkOpen} onClick={() => setBulkOpen(!bulkOpen)} className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink">
            여러 개 한 번에 <Saturn size={16} />
          </button>
        </span>
      </div>
      {bulkOpen && (
        <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-dashed border-ink/15 p-3">
          <label className="text-xs font-semibold text-mute">
            {noun} 수
            <input type="number" min={1} max={MAX_GROUPS} value={bulk.count} onChange={(e) => setBulk((b) => ({ ...b, count: Number(e.target.value) }))} className={`${CELL} ml-1.5 w-20`} />
          </label>
          <label className="text-xs font-semibold text-mute">
            {noun}당 정원
            <input type="number" min={1} max={MAX_GROUP_CAPACITY} value={bulk.capacity} onChange={(e) => setBulk((b) => ({ ...b, capacity: Number(e.target.value) }))} className={`${CELL} ml-1.5 w-20`} />
          </label>
          <button type="button" onClick={() => { add(Math.max(1, Math.min(bulk.count, MAX_GROUPS)), Math.max(1, Math.min(bulk.capacity, MAX_GROUP_CAPACITY))); setBulkOpen(false); }} className="rounded-full bg-planet-ink px-4 py-2 text-xs font-bold text-white hover:brightness-110">
            {bulk.count}개 추가
          </button>
        </div>
      )}

      {crew.length === 0 && rows.length > 0 && <p className="text-[11px] font-semibold text-[#865510]">담당 멘토를 배정하려면 먼저 멘토진 탭에서 멘토를 등록해 주세요.</p>}

      {rows.length === 0 && <p className="rounded-xl bg-sky-0 px-3 py-4 text-center text-xs font-semibold text-mute">아직 {noun}이 없습니다. &lsquo;+ {noun} 추가&rsquo;나 &lsquo;여러 개 한 번에&rsquo;로 만들어 주세요.</p>}
      <div className="grid gap-1.5">
      {rows.map((r) => {
        const count = taken[r.id] ?? 0;
        const full = count >= r.capacity;
        const open = opened.has(r.id);
        const when = slot && r.date ? `${Number(r.date.slice(5, 7))}/${Number(r.date.slice(8, 10))}${r.start ? ` ${r.start}` : ""}${r.end ? `~${r.end}` : ""}` : "";
        const who = crew.filter((c) => r.mentors.includes(c.id)).map((c) => c.name).join("·");
        const summary = [when, r.mode === "remote" ? "비대면" : r.mode === "in_person" ? "대면" : "방식 미정", r.place, who ? `담당 ${who}` : ""].filter(Boolean).join(" · ");
        return (
          <div key={r.id} className={`rounded-xl border ${open ? "border-planet-ink/40 bg-sky-0" : "border-ink/10 bg-white"}`}>
            <input type="hidden" name="gid" value={r.id} />
            <input type="hidden" name="ground" value={r.round ?? ""} />
            <div className="flex items-center gap-1 pr-1.5">
              <button type="button" aria-expanded={open} onClick={() => toggle(r.id)} className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-sky-0">
                <span className="max-w-[40%] shrink-0 truncate font-bold">{r.name || "이름 없음"}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${full ? "bg-[#fdecec] text-[#b33d3d]" : count ? "bg-[#e7f6ee] text-[#1d6a45]" : "bg-sky-0 text-mute"}`}>신청 {count}/{r.capacity}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-mute">{summary}</span>
                {r.note && <span aria-label="안내 있음" className="shrink-0 text-xs">📝</span>}
                <span aria-hidden="true" className="flex shrink-0 items-center gap-1 text-xs text-mute">{open ? "접기" : "✎"}<Saturn size={18} /></span>
              </button>
              <button
                type="button"
                disabled={count > 0}
                onClick={() => setRows(all.filter((y) => y.id !== r.id))}
                title={count > 0 ? `신청자가 있는 ${noun}은 지울 수 없습니다` : `${noun} 지우기`}
                aria-label={`${r.name} 지우기`}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-mute hover:bg-white hover:text-[#b33d3d] disabled:opacity-30"
              >
                ×
              </button>
            </div>
            <div hidden={!open} className="border-t border-ink/10 p-3">
              <div className="grid gap-2 sm:grid-cols-[1fr_7rem]">
                <label className="block text-[11px] font-bold text-mute">
                  {noun} 이름
                  <input name="gname" value={r.name} onChange={(e) => set(r.id, { name: e.target.value })} maxLength={30} className={`${CELL} mt-1 w-full font-bold text-ink`} />
                </label>
                <label className="block text-[11px] font-bold text-mute">
                  정원{count > 0 ? ` (신청 ${count}명 이상)` : ""}
                  <input name="gcap" type="number" value={r.capacity} onChange={(e) => set(r.id, { capacity: Number(e.target.value) })} className={`${CELL} mt-1 w-full`} />
                </label>
              </div>
              <div className={`mt-2 grid gap-2 ${slot ? "sm:grid-cols-[9rem_6rem_6rem_7rem_1fr]" : "sm:grid-cols-[7rem_1fr]"}`}>
                {slot ? (
                  <>
                    <input type="date" name="gdate" value={r.date ?? ""} onChange={(e) => set(r.id, { date: e.target.value })} aria-label={`${r.name} 날짜`} className={CELL} />
                    <input type="time" name="gstart" value={r.start ?? ""} onChange={(e) => set(r.id, { start: e.target.value })} aria-label={`${r.name} 시작`} className={CELL} />
                    <input type="time" name="gend" value={r.end ?? ""} onChange={(e) => set(r.id, { end: e.target.value })} aria-label={`${r.name} 끝`} className={CELL} />
                  </>
                ) : (
                  <>
                    {/* 팀은 날짜가 없다. 예전 세션형 그룹의 날짜는 그대로 남긴다 */}
                    <input type="hidden" name="gdate" value={r.date ?? ""} />
                    <input type="hidden" name="gstart" value={r.start ?? ""} />
                    <input type="hidden" name="gend" value={r.end ?? ""} />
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
          </div>
        );
      })}
      </div>
    </div>
  );
}
