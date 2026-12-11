"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { canPreviewMaterial, MAX_PARTICIPANT_FILE_BYTES, MAX_PARTICIPANT_FILES_AT_ONCE, PARTICIPANT_FILE_ACCEPT, type ParticipantMaterial } from "@/lib/mentoring/participants";
import { saveParticipantNote, removeParticipantMaterial, updateParticipantVisibility } from "./participant-actions";
import { CameraButton } from "./CameraButton";
import { DOCUMENT_KINDS, fileSize, kindOf, MAX_INVITE_DOCUMENTS, type MentorDocument } from "@/lib/mentoring/documents";

const secondary = "inline-flex min-h-9 items-center rounded-lg border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink disabled:opacity-60";
const primary = "inline-flex min-h-9 items-center rounded-lg bg-planet-ink px-3 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60";
const input = "mt-1 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-base font-normal outline-none focus:border-planet-ink";
type Notice = { error?: string; text?: string };

export function ParticipantPreparation({ project, email, note, files, sharePath, setFiles, library = null, mentor = "" }: {
  project: string; email: string; note: string; files: ParticipantMaterial[]; sharePath: string;
  /** 설정 → 자료함 (가져오기 목록). null이면 숨긴다 */
  library?: MentorDocument[] | null; mentor?: string;
  setFiles: (update: (current: ParticipantMaterial[]) => ParticipantMaterial[]) => void;
}) {
  const [value, setValue] = useState(note);
  const [saved, setSaved] = useState(note);
  const [noteNotice, setNoteNotice] = useState<Notice>({});
  const [fileNotice, setFileNotice] = useState<Notice>({});
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryIds, setLibraryIds] = useState<string[]>([]);
  const [libraryShared, setLibraryShared] = useState(true);
  const [preview, setPreview] = useState<ParticipantMaterial | null>(null);
  const [noteBusy, startNote] = useTransition();
  const [fileBusy, startFile] = useTransition();
  const path = `/mentoring/admin/participant-files/${project}`;

  function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNoteNotice({});
    const draft = value.trim();
    startNote(async () => {
      try {
        const result = await saveParticipantNote(project, email, draft);
        if (result.ok) {
          setSaved(draft);
          setNoteNotice({ text: "메모를 저장했습니다." });
        } else setNoteNotice({ error: result.error });
      } catch { setNoteNotice({ error: "메모를 저장하지 못했습니다." }); }
    });
  }

  /** 자료함에서 고른 자료를 이 참가자 자료로 복사 */
  function importLibrary() {
    if (!libraryIds.length) return setFileNotice({ error: "가져올 자료를 골라 주세요." });
    setFileNotice({});
    startFile(async () => {
      try {
        const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ participant: email, ids: libraryIds, visibility: libraryShared ? "shared" : "private" }) });
        const result: { error?: string; materials?: ParticipantMaterial[] } = await response.json();
        if (!response.ok || !result.materials?.length) return setFileNotice({ error: result.error ?? "자료를 가져오지 못했습니다." });
        const added = result.materials;
        setFiles((current) => [...[...added].reverse(), ...current]);
        setFileNotice({ text: `자료함에서 ${added.length}개를 가져왔습니다${libraryShared ? " (해당 멘티와 공유)" : ""}.` });
        setLibraryIds([]);
        setLibraryOpen(false);
      } catch { setFileNotice({ error: "자료를 가져오지 못했습니다. 다시 시도해 주세요." }); }
    });
  }

  function uploadFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFileNotice({});
    const data = new FormData(event.currentTarget);
    const picked = data.getAll("document").filter((x): x is File => x instanceof File && x.size > 0);
    if (!picked.length) return setFileNotice({ error: "파일을 선택해 주세요." });
    if (picked.length > MAX_PARTICIPANT_FILES_AT_ONCE) return setFileNotice({ error: `한 번에 ${MAX_PARTICIPANT_FILES_AT_ONCE}개까지 올릴 수 있습니다.` });
    const big = picked.find((x) => x.size > MAX_PARTICIPANT_FILE_BYTES);
    if (big) return setFileNotice({ error: `${big.name}: 파일 한 개는 4MB까지 올릴 수 있습니다.` });
    const visibility = String(data.get("visibility") ?? "private");
    // 파일마다 한 번씩 차례로 올린다 (요청 하나에 4MB 한도)
    startFile(async () => {
      const done: ParticipantMaterial[] = [];
      const failed: string[] = [];
      for (const file of picked) {
        try {
          const one = new FormData();
          one.set("document", file);
          one.set("visibility", visibility);
          one.set("participant", email);
          const response = await fetch(path, { method: "POST", body: one });
          const result: { error?: string; material?: ParticipantMaterial } = await response.json();
          if (!response.ok || !result.material) failed.push(`${file.name} (${result.error ?? "올리지 못함"})`);
          else done.push(result.material);
        } catch { failed.push(`${file.name} (올리지 못함)`); }
      }
      if (done.length) setFiles((current) => [...done.reverse(), ...current]);
      if (failed.length) setFileNotice({ error: `${done.length ? `${done.length}개는 올렸고, ` : ""}${failed.length}개를 올리지 못했습니다: ${failed.join(", ")}` });
      else {
        setFileNotice({ text: picked.length > 1 ? `자료 ${done.length}개를 올렸습니다.` : "자료를 올렸습니다." });
        setUploadOpen(false);
      }
    });
  }

  function changeVisibility(file: ParticipantMaterial, shared: boolean) {
    setFileNotice({});
    startFile(async () => {
      try {
        const result = await updateParticipantVisibility(project, email, file.id, shared);
        if (!result.ok) return setFileNotice({ error: result.error });
        setFiles((current) => current.map((entry) => entry.id === file.id ? { ...entry, shared } : entry));
        setFileNotice({ text: "공유 범위를 변경했습니다." });
      } catch { setFileNotice({ error: "공유 범위를 변경하지 못했습니다." }); }
    });
  }

  function removeFile(file: ParticipantMaterial) {
    if (!window.confirm(`'${file.name}' 자료를 지울까요?\n멘티 자료 화면과 담당자 보고에서도 사라지며, 되돌릴 수 없습니다.`)) return;
    setFileNotice({});
    startFile(async () => {
      try {
        const result = await removeParticipantMaterial(project, email, file.id);
        if (!result.ok) return setFileNotice({ error: result.error });
        setFiles((current) => current.filter((entry) => entry.id !== file.id));
        setPreview((current) => (current?.id === file.id ? null : current));
        setFileNotice({ text: `'${file.name}' 자료를 지웠습니다.` });
      } catch { setFileNotice({ error: "자료를 지우지 못했습니다." }); }
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(sharePath, window.location.origin).href);
      setFileNotice({ text: "멘티에게 보낼 자료 링크를 복사했습니다." });
    } catch { setFileNotice({ error: "링크를 복사하지 못했습니다. 자료 화면 열기에서 주소를 복사해 주세요." }); }
  }

  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <section aria-label="멘토 메모" className="min-w-0 rounded-2xl border border-ink/10 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-black">멘토 메모</h4><span className="rounded-md bg-sky-0 px-2 py-1 text-xs font-bold text-mute">멘토만 보기</span></div>
        <form onSubmit={saveNote} className="mt-3">
          <label className="block text-xs font-bold">멘토링 준비 사항<textarea className={input} value={value} onChange={(event) => { setValue(event.target.value); setNoteNotice({}); }} placeholder="다음 회차에서 확인할 내용을 적어 두세요." rows={6} maxLength={2000} /></label>
          <div className="mt-2 flex flex-wrap items-center gap-2"><button className={primary} type="submit" disabled={noteBusy || value.trim() === saved}>{noteBusy ? "저장 중…" : "메모 저장"}</button><Feedback notice={noteNotice} /></div>
        </form>
      </section>

      <section aria-label="첨부 자료" className="min-w-0 rounded-2xl border border-ink/10 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-black">첨부 자료</h4><span className="flex flex-wrap gap-1.5">{library !== null && <button type="button" className={secondary} aria-expanded={libraryOpen} onClick={() => { setLibraryOpen(!libraryOpen); setUploadOpen(false); }} disabled={fileBusy}>{libraryOpen ? "자료함 닫기" : "자료함에서 가져오기"}</button>}<button type="button" className={secondary} aria-expanded={uploadOpen} onClick={() => { setUploadOpen(!uploadOpen); setLibraryOpen(false); }} disabled={fileBusy}>{uploadOpen ? "자료 추가 닫기" : "자료 추가"}</button></span></div>
        {libraryOpen && library !== null && <div className="mt-3 space-y-2.5 rounded-xl bg-sky-0 p-3">
          {library.length === 0 ? <p className="text-xs text-mute">자료함이 비어 있습니다. <a href={`/mentoring/admin?mentor=${mentor}&tab=settings&sub=meeting`} className="font-bold text-planet-ink underline underline-offset-2">설정 → 자료함</a>에 먼저 올려 두세요.</p> : <>
            {DOCUMENT_KINDS.map((k) => ({ ...k, docs: library.filter((d) => kindOf(d) === k.kind) })).filter((g) => g.docs.length).reverse().map((g) => <div key={g.kind}>
              <p className="text-[11px] font-bold text-mute">{g.label}</p>
              <ul className="mt-1 space-y-1">{g.docs.map((d) => <li key={d.id}><label className="flex cursor-pointer items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-sm">
                <input type="checkbox" checked={libraryIds.includes(d.id)} disabled={!libraryIds.includes(d.id) && libraryIds.length >= MAX_INVITE_DOCUMENTS} onChange={() => setLibraryIds((x) => (x.includes(d.id) ? x.filter((y) => y !== d.id) : [...x, d.id]))} className="size-4 accent-planet-ink" />
                <b className="min-w-0 flex-1 truncate">{d.name}</b><span className="shrink-0 text-xs text-mute">{fileSize(d.size)}</span>
              </label></li>)}</ul>
            </div>)}
            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold"><input type="checkbox" checked={libraryShared} onChange={(e) => setLibraryShared(e.target.checked)} className="size-4 accent-planet-ink" />해당 멘티와 공유 <span className="font-semibold text-mute">(끄면 멘토만 보기)</span></label>
            <button type="button" className={primary} disabled={fileBusy || !libraryIds.length} onClick={importLibrary}>{fileBusy ? "가져오는 중…" : `선택한 ${libraryIds.length}개 가져오기`}</button>
          </>}
        </div>}
        {uploadOpen && <form onSubmit={uploadFile} className="mt-3 space-y-2.5 rounded-xl bg-sky-0 p-3">
          <label className="block text-xs font-bold">파일 선택<input ref={fileInput} className={`${input} text-sm`} type="file" name="document" accept={PARTICIPANT_FILE_ACCEPT} multiple required /></label>
          <CameraButton
            label="찍어서 넣기"
            disabled={fileBusy}
            className={secondary}
            onPhoto={(file) => {
              // 찍은 사진을 위 '파일 선택' 칸에 넣는다 (공유 범위를 고른 뒤 '자료 올리기')
              const box = new DataTransfer();
              box.items.add(file);
              if (fileInput.current) fileInput.current.files = box.files;
              setFileNotice({});
            }}
          />
          <p className="text-xs text-mute">PDF, 한글, 워드, 파워포인트, 엑셀, 마크다운(.md), PNG, JPG · 파일당 4MB · 한 번에 {MAX_PARTICIPANT_FILES_AT_ONCE}개까지 (Ctrl 또는 Shift를 누른 채 여러 개 선택)</p>
          <label className="block text-xs font-bold">공유 범위<select name="visibility" className={input}><option value="private">멘토만 보기</option><option value="shared">해당 멘티와 공유</option></select></label>
          <button className={primary} type="submit" disabled={fileBusy}>{fileBusy ? "저장 중…" : "자료 올리기"}</button>
        </form>}
        <div className="mt-2"><Feedback notice={fileNotice} /></div>
        {files.length ? <ul className="mt-2 divide-y divide-ink/10">
          {files.map((file) => <li key={file.id} className="space-y-1.5 py-2.5">
            <p className="wrap-anywhere text-sm font-bold">{file.name} <small className="font-normal text-mute">{Math.ceil(file.size / 1024)}KB</small></p>
            <div className="flex flex-wrap items-center gap-1.5">
              <select aria-label={`${file.name} 공유 범위`} value={file.shared ? "shared" : "private"} disabled={fileBusy} onChange={(event) => changeVisibility(file, event.target.value === "shared")} className="min-h-9 rounded-lg border border-ink/15 bg-sky-0 px-1.5 text-xs font-semibold text-planet-ink"><option value="private">멘토만 보기</option><option value="shared">해당 멘티와 공유</option></select>
              {canPreviewMaterial(file.mime) && <button type="button" className={secondary} onClick={() => setPreview(file)}>미리 보기</button>}
              <a className={secondary} href={`${path}/${file.id}?download=1`}>다운로드</a>
              <button type="button" disabled={fileBusy} onClick={() => removeFile(file)} className="ml-auto inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-bold text-[#9a3030] hover:bg-[#fdecec] disabled:opacity-60">지우기</button>
            </div>
          </li>)}
        </ul> : <p className="mt-2 text-sm text-mute">첨부한 자료가 없습니다.</p>}
        {sharePath && files.some((file) => file.shared) && <div className="mt-3 flex flex-wrap gap-1.5 border-t border-ink/10 pt-3"><button type="button" className={secondary} onClick={copyLink}>멘티용 자료 링크 복사</button><a className={secondary} href={sharePath} target="_blank" rel="noreferrer">자료 화면 열기</a></div>}
        {preview && <div className="mt-3 rounded-xl border border-ink/10 bg-sky-0 p-2.5">
          <p className="wrap-anywhere text-xs font-bold">{preview.name}</p>
          <div className="my-2 flex flex-wrap gap-1.5"><a href={`${path}/${preview.id}`} target="_blank" rel="noreferrer" className={secondary}>새 탭에서 열기</a><button className={secondary} type="button" onClick={() => setPreview(null)}>미리 보기 닫기</button></div>
          <iframe title={`${preview.name} 미리 보기`} src={`${path}/${preview.id}`} referrerPolicy="no-referrer" className="h-[40dvh] min-h-44 w-full rounded-lg border border-ink/10 bg-white" />
        </div>}
      </section>
    </div>
  );
}

function Feedback({ notice }: { notice: Notice }) {
  if (notice.error) return <p role="alert" className="text-xs font-semibold text-[#9a3030]">{notice.error}</p>;
  return notice.text ? <p role="status" className="text-xs font-semibold text-[#1d6a45]">{notice.text}</p> : null;
}
