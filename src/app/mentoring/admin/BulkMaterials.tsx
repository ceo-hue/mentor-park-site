"use client";

import { useState, useTransition } from "react";
import { DOCUMENT_KINDS, fileSize, kindOf, MAX_INVITE_DOCUMENTS, type MentorDocument } from "@/lib/mentoring/documents";

/**
 * 자료 넣기: 자료함 자료를 체크한 참가자들의 자료(메모·자료)에 한 번에 넣는다.
 * 멘티용 자료 화면과 담당자 보고에 나온다. 사람마다 복사해 두므로 큰 파일은 메일 다운로드 버튼이 가볍다.
 */
export function BulkMaterials({ projectId, mentor, library, people, onDone }: { projectId: string; mentor: string; library: MentorDocument[] | null; people: { name: string; email: string }[]; onDone?: () => void }) {
  const [ids, setIds] = useState<string[]>([]);
  const [shared, setShared] = useState(true);
  const [busy, start] = useTransition();
  const [result, setResult] = useState<{ text?: string; error?: string }>({});
  if (library === null) return <p className="text-xs text-mute">자료함을 불러오지 못했습니다.</p>;
  if (!library.length)
    return (
      <p className="text-xs text-mute">
        자료함이 비어 있습니다. <a href={`/mentoring/admin?mentor=${mentor}&tab=settings&sub=meeting`} className="font-bold text-planet-ink underline underline-offset-2">설정 → 자료함</a>에 먼저 올려 두세요.
      </p>
    );
  const size = library.filter((d) => ids.includes(d.id)).reduce((n, d) => n + d.size, 0);

  function run() {
    if (!ids.length || !people.length) return;
    if (!window.confirm(`자료 ${ids.length}개를 ${people.length}명의 자료에 넣을까요?${shared ? " (해당 멘티와 공유)" : " (멘토만 보기)"}`)) return;
    setResult({});
    start(async () => {
      const failed: string[] = [];
      for (const p of people) {
        try {
          const r = await fetch(`/mentoring/admin/participant-files/${projectId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ participant: p.email, ids, visibility: shared ? "shared" : "private" }) });
          if (!r.ok) failed.push(p.name);
        } catch {
          failed.push(p.name);
        }
      }
      const ok = people.length - failed.length;
      setResult(failed.length ? { error: `${ok}명에게 넣었고, ${failed.join(", ")}에게는 넣지 못했습니다.` } : { text: `${ok}명의 자료에 ${ids.length}개씩 넣었습니다. 각 참가자 카드 → 메모·자료에서 볼 수 있습니다.` });
      if (!failed.length) {
        setIds([]);
        onDone?.();
      }
    });
  }

  return (
    <div className="space-y-2.5">
      <p className="text-xs text-mute">
        자료함 자료를 체크한 {people.length}명의 <b>메모·자료</b>에 한 번에 넣습니다. 멘티용 자료 화면과 담당자 보고에 나옵니다. 메일로 보내려면 &lsquo;메일 보내기 → 일반 안내 · 자료&rsquo;를 쓰세요.
      </p>
      {[...DOCUMENT_KINDS].reverse().map((k) => ({ ...k, docs: library.filter((d) => kindOf(d) === k.kind) })).filter((g) => g.docs.length).map((g) => (
        <div key={g.kind}>
          <p className="text-[11px] font-bold text-mute">{g.label}</p>
          <ul className="mt-1 space-y-1">
            {g.docs.map((d) => (
              <li key={d.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-sm">
                  <input type="checkbox" checked={ids.includes(d.id)} disabled={!ids.includes(d.id) && ids.length >= MAX_INVITE_DOCUMENTS} onChange={() => setIds((x) => (x.includes(d.id) ? x.filter((y) => y !== d.id) : [...x, d.id]))} className="size-4 accent-planet-ink" />
                  <b className="min-w-0 flex-1 truncate">{d.name}</b>
                  <span className="shrink-0 text-xs text-mute">{fileSize(d.size)}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
        <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="size-4 accent-planet-ink" />
        해당 멘티와 공유 <span className="font-semibold text-mute">(끄면 멘토만 보기)</span>
      </label>
      {ids.length > 0 && people.length > 1 && size * people.length > 8 * 1024 * 1024 && (
        <p className="rounded-lg bg-[#fff5e4] px-2.5 py-1.5 text-xs font-semibold text-[#865510]">사람마다 복사되어 저장 공간을 약 {fileSize(size * people.length)} 씁니다. 큰 파일은 메일 다운로드 버튼으로 보내는 편이 가볍습니다.</p>
      )}
      <button type="button" disabled={busy || !ids.length || !people.length} onClick={run} className="inline-flex min-h-9 items-center rounded-lg bg-planet-ink px-3 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
        {busy ? "넣는 중…" : `${people.length}명에게 자료 ${ids.length}개 넣기`}
      </button>
      {result.text && <p role="status" className="text-xs font-semibold text-[#1d6a45]">✓ {result.text}</p>}
      {result.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{result.error}</p>}
    </div>
  );
}
