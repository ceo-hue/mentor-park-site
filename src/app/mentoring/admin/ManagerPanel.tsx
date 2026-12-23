"use client";

import { Orb } from "@/components/ui/Orb";
import { Saturn } from "@/components/ui/toggles/Marks";
import { useActionState, useEffect, useState, useTransition } from "react";
import { managerCall } from "@/lib/mentoring/config";
import { listReportFiles, renewManagerLink, saveManagers, sendReport } from "./report-actions";
import { ScheduleFields, ScheduleToggle, scheduleLabel, sendButtonLabel } from "./SendTiming";

type ManagerView = { name: string; title: string; org: string; email: string; path: string };
type Row = { key: number; name: string; title: string; org: string; email: string };
const btn = "inline-flex min-h-9 items-center rounded-lg border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink hover:text-planet-ink disabled:opacity-50";
const dark = "inline-flex min-h-9 items-center rounded-lg bg-planet-ink px-3 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50";
const cell = "w-full min-w-0 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-planet-ink";

/** 멘토 관리: 기관 담당자 등록 · 진행 현황 링크 · 보고 메일 */
export function ManagerPanel({ projectId, managers, mailReady, mentorEmail, embedded = false }: { projectId: string; managers: ManagerView[]; mailReady: boolean; mentorEmail: string; embedded?: boolean }) {
  const [editing, setEditing] = useState(managers.length === 0);
  const body = (
    <div className={embedded ? "space-y-3" : "space-y-3 border-t border-ink/10 p-4"}>
      <div className="flex flex-wrap gap-1.5">
        <a href={`/mentoring/report/${projectId}/preview`} target="_blank" rel="noreferrer" className={btn}>보고서 미리 보기<Orb small /></a>
        <button type="button" className={btn} onClick={() => setEditing(!editing)}>{editing ? "담당자 편집 닫기" : "담당자 추가·수정"}</button>
      </div>
      {editing && <ManagerForm projectId={projectId} managers={managers} onSaved={() => setEditing(false)} />}
      {managers.length > 0 && (
        <ul className="grid gap-2">
          {managers.map((m) => <ManagerRow key={m.email} projectId={projectId} manager={m} mailReady={mailReady} mentorEmail={mentorEmail} />)}
        </ul>
      )}
    </div>
  );
  if (embedded) return body;
  return (
    <details className="rounded-2xl border border-ink/10 bg-white" open={managers.length > 0 || undefined}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="text-sm font-black">담당자 진행 보고 <span className="font-semibold text-mute">({managers.length}명)</span></span>
        <span className="text-xs font-semibold text-mute">담당자는 참가자별 회차 현황과 보고 메일에 고른 자료만 봅니다 · 연락처·메모는 보이지 않습니다</span>
        <Saturn size={22} />
      </summary>
      {body}
    </details>
  );
}

function ManagerRow({ projectId, manager, mailReady, mentorEmail }: { projectId: string; manager: ManagerView; mailReady: boolean; mentorEmail: string }) {
  const [compose, setCompose] = useState(false);
  const [note, setNote] = useState("");
  const [sendAt, setSendAt] = useState("");
  const [notice, setNotice] = useState<{ error?: string; text?: string }>({});
  const [busy, start] = useTransition();
  const [files, setFiles] = useState<string[]>([]);
  const url = () => new URL(manager.path, window.location.origin).href;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      setNotice({ text: "담당자 링크를 복사했습니다." });
    } catch {
      setNotice({ error: "복사하지 못했습니다. 링크 열기에서 주소를 복사해 주세요." });
    }
  }
  function renew() {
    if (!window.confirm(`${managerCall(manager)}의 링크를 새로 만들까요?\n이전 링크는 더 이상 열리지 않습니다.`)) return;
    setNotice({});
    start(async () => {
      const r = await renewManagerLink(projectId, manager.email);
      setNotice(r.ok ? { text: "새 링크를 만들었습니다. 다시 복사해 보내 주세요." } : { error: r.error });
    });
  }
  function send(test: boolean) {
    const later = !test && sendAt;
    const withFiles = files.length ? `\n참가자 자료 ${files.length}개의 내려받기 링크가 함께 갑니다.` : "";
    if (!test && !window.confirm((later ? `${managerCall(manager)}께 ${scheduleLabel(sendAt)}에 진행 현황 메일을 보내도록 예약할까요? 그때의 최신 현황이 담깁니다.` : `${managerCall(manager)}(${manager.email})께 진행 현황 메일을 보낼까요?`) + withFiles)) return;
    setNotice({});
    start(async () => {
      const r = await sendReport(projectId, manager.email, note, test, later ? sendAt : undefined, files);
      setNotice(r.ok ? { text: test ? `${mentorEmail}로 테스트 메일을 보냈습니다.` : r.scheduled ? `${managerCall(manager)}께 ${r.scheduled}에 보내도록 예약했습니다.` : `${managerCall(manager)}께 보고 메일을 보냈습니다.` } : { error: r.error });
      if (r.ok && later) setSendAt("");
    });
  }

  return (
    <li className="rounded-xl bg-sky-0 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm">
          <b>{manager.name}{manager.title && ` ${manager.title}`}</b> <span className="text-mute">{[manager.org, manager.email].filter(Boolean).join(" · ")}</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={btn} onClick={copy}>링크 복사</button>
          <a href={manager.path} target="_blank" rel="noreferrer" className={btn}>링크 열기<Orb small /></a>
          <button type="button" className={dark} onClick={() => setCompose(!compose)} aria-expanded={compose}>보고 메일</button>
          <button type="button" className={btn} onClick={renew} disabled={busy}>링크 새로 만들기</button>
        </div>
      </div>
      {compose && (
        <div className="mt-3 space-y-2 rounded-xl bg-white p-3">
          <label className="block text-xs font-bold">
            덧붙일 말 (선택)
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={3} placeholder="예: 1회차가 마무리되어 진행 현황 공유드립니다." className={`${cell} mt-1`} />
          </label>
          <ReportFilePicker projectId={projectId} picked={files} onChange={setFiles} />
          <p className="text-xs text-mute">요약 수치와 참가자별 회차 상태, 진행 현황 링크{files.length ? `, 고른 자료 ${files.length}개의 내려받기 링크` : ""}가 함께 갑니다.</p>
          {!mailReady && <p className="text-xs font-semibold text-[#9a3030]">이 서버에 메일 발송 설정이 필요합니다.</p>}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={btn} disabled={busy || !mailReady} onClick={() => send(true)}>나에게 보내기</button>
            <button type="button" className={dark} disabled={busy || !mailReady} onClick={() => send(false)}>{busy ? "보내는 중…" : sendButtonLabel(sendAt, "담당자에게 보내기")}</button>
            {mailReady && <ScheduleToggle value={sendAt} onChange={setSendAt} disabled={busy} shape="inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-bold" />}
          </div>
          {mailReady && <ScheduleFields value={sendAt} onChange={setSendAt} disabled={busy} />}
          {sendAt && <p className="text-xs text-mute">예약한 보고 메일은 보내는 순간의 최신 진행 현황으로 나갑니다.</p>}
        </div>
      )}
      {notice.error && <p role="alert" className="mt-2 text-xs font-semibold text-[#9a3030]">{notice.error}</p>}
      {notice.text && <p role="status" className="mt-2 text-xs font-semibold text-[#1d6a45]">{notice.text}</p>}
    </li>
  );
}

type FileGroup = { name: string; company: string; files: { id: string; name: string; size: number }[] };
const fileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`);

/** 보고 메일에 함께 보낼 참가자 자료 고르기: 전체 · 멘티별 · 파일별 체크 */
function ReportFilePicker({ projectId, picked, onChange }: { projectId: string; picked: string[]; onChange: (ids: string[]) => void }) {
  const [groups, setGroups] = useState<FileGroup[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    listReportFiles(projectId).then((r) => {
      if (!live) return;
      if (r.error) setError(r.error);
      else setGroups(r.groups ?? []);
    });
    return () => {
      live = false;
    };
  }, [projectId]);

  if (error) return <p role="alert" className="text-xs font-semibold text-[#9a3030]">{error}</p>;
  if (!groups) return <p className="text-xs text-mute">참가자 자료를 불러오는 중…</p>;
  if (!groups.length) return <p className="rounded-lg bg-sky-0 px-3 py-2 text-xs text-mute">함께 보낼 참가자 자료가 아직 없습니다. 참가자 카드에서 자료를 올리면 여기서 골라 보낼 수 있습니다.</p>;

  const all = groups.flatMap((g) => g.files.map((f) => f.id));
  const has = new Set(picked);
  const set = (ids: string[], on: boolean) => {
    const next = new Set(picked);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    onChange(all.filter((id) => next.has(id)));
  };
  const allOn = picked.length === all.length;
  return (
    <div className="rounded-xl border border-ink/10">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 px-3 py-2">
        <p className="text-xs font-bold">
          함께 보낼 참가자 자료 <span className={picked.length ? "text-planet-ink" : "text-mute"}>{picked.length ? `${picked.length}/${all.length}개 선택` : `${all.length}개 중 선택 안 함`}</span>
        </p>
        <div className="flex gap-1.5">
          <button type="button" aria-pressed={allOn} onClick={() => set(all, true)} className={`rounded-full px-3 py-1 text-xs font-bold ${allOn ? "bg-planet-ink text-white" : "border border-ink/15 bg-white hover:border-planet-ink"}`}>
            모두 보내기
          </button>
          <button type="button" onClick={() => set(all, false)} disabled={!picked.length} className="rounded-full border border-ink/15 bg-white px-3 py-1 text-xs font-bold hover:border-planet-ink disabled:opacity-50">
            선택 해제
          </button>
        </div>
      </div>
      <ul className="max-h-72 divide-y divide-ink/10 overflow-y-auto">
        {groups.map((g) => {
          const ids = g.files.map((f) => f.id);
          const on = ids.filter((id) => has.has(id)).length;
          return (
            <li key={`${g.name}-${ids[0]}`} className="px-3 py-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={on === ids.length}
                  ref={(el) => {
                    if (el) el.indeterminate = on > 0 && on < ids.length;
                  }}
                  onChange={(e) => set(ids, e.target.checked)}
                  className="size-4 accent-planet-ink"
                />
                <b>{g.name}</b>
                {g.company && <span className="min-w-0 truncate text-xs text-mute">{g.company}</span>}
                <span className="ml-auto shrink-0 text-xs text-mute">{on}/{ids.length}</span>
              </label>
              <ul className="mt-1 grid gap-1 pl-6">
                {g.files.map((f) => (
                  <li key={f.id}>
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <input type="checkbox" checked={has.has(f.id)} onChange={(e) => set([f.id], e.target.checked)} className="size-3.5 accent-planet-ink" />
                      <span className="min-w-0 truncate">{f.name}</span>
                      <span className="shrink-0 text-mute">{fileSize(f.size)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ManagerForm({ projectId, managers, onSaved }: { projectId: string; managers: ManagerView[]; onSaved: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => (managers.length ? managers : [{ name: "", title: "", org: "", email: "" }]).map((m, i) => ({ key: i, name: m.name, title: m.title, org: m.org, email: m.email })));
  const [state, action, pending] = useActionState(async (prev: { error?: string; ok?: boolean }, data: FormData) => {
    const result = await saveManagers(prev, data);
    if (result.ok) onSaved();
    return result;
  }, {});
  const set = (key: number, field: "name" | "title" | "org" | "email", value: string) => setRows((all) => all.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  return (
    <form action={action} className="space-y-2 rounded-xl bg-sky-0 p-3">
      <input type="hidden" name="id" value={projectId} />
      <div className="grid gap-1.5">
        {rows.map((r, i) => (
          <div key={r.key} className="grid grid-cols-2 gap-1.5 md:grid-cols-[1fr_0.8fr_1.2fr_1.5fr_2.25rem] md:items-center">
            <input name="name" value={r.name} onChange={(e) => set(r.key, "name", e.target.value)} placeholder="이름" maxLength={40} className={cell} aria-label={`${i + 1}번 담당자 이름`} />
            <input name="title" value={r.title} onChange={(e) => set(r.key, "title", e.target.value)} placeholder="직책 (예: 팀장)" maxLength={30} className={cell} aria-label={`${i + 1}번 직책`} />
            <input name="org" value={r.org} onChange={(e) => set(r.key, "org", e.target.value)} placeholder="기관·부서" maxLength={80} className={cell} aria-label={`${i + 1}번 기관`} />
            <input name="email" type="email" value={r.email} onChange={(e) => set(r.key, "email", e.target.value)} placeholder="이메일" maxLength={120} className={`${cell} col-span-2 md:col-span-1`} aria-label={`${i + 1}번 이메일`} />
            <button type="button" onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))} className="col-span-2 rounded-lg border border-ink/15 bg-white py-1.5 text-xs font-bold text-mute hover:text-ink md:col-span-1" aria-label={`${i + 1}번 담당자 빼기`}>×</button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={btn} onClick={() => setRows((all) => [...all, { key: Math.max(-1, ...all.map((x) => x.key)) + 1, name: "", title: "", org: "", email: "" }])}>+ 담당자 추가</button>
        <button type="submit" className={dark} disabled={pending}>{pending ? "저장 중…" : "담당자 저장"}</button>
        {state.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</p>}
      </div>
      <p className="text-xs text-mute">메일과 보고서에는 &lsquo;이름 + 직책 + 님&rsquo;(예: 양효정 팀장님)으로 표시됩니다. 직책을 비우면 &lsquo;이름 + 님&rsquo;입니다. 이메일이 같으면 기존 링크가 유지되고, 담당자를 빼면 그 링크는 열리지 않습니다.</p>
    </form>
  );
}
