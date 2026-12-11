"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DOCUMENT_ACCEPT, DOCUMENT_KINDS, fileSize, kindOf, MAX_DOCUMENT_BYTES, MAX_DOCUMENTS, type DocumentKind, type MentorDocument } from "@/lib/mentoring/documents";
import { CameraButton } from "./CameraButton";

const btn = "inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-3.5 text-xs font-bold hover:border-planet-ink disabled:opacity-50";
const TONE: Record<DocumentKind, string> = { personal: "bg-[#e5efff] text-[#204b83]", content: "bg-[#f0e8ff] text-[#59368f]" };

/**
 * 설정 탭: 자료함. 개인자료(이력서·소개서 등)와 멘토 콘텐츠(가이드·템플릿 등)로 나눠 한 번 올려 두면
 * 고객관리 탭 '고객에게 보내기 → 서류'(기관·기업)와 프로젝트 '참가자 안내 메일'(멘티)에서 골라 보낸다.
 */
export function DocumentLibrary({ mentor, documents }: { mentor: string; documents: MentorDocument[] | null }) {
  const [list, setList] = useState(documents ?? []);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ error?: string; text?: string }>({});
  const inputs = useRef<Partial<Record<DocumentKind, HTMLInputElement | null>>>({});
  const router = useRouter();
  const base = `/mentoring/admin/documents/${mentor}`;

  async function upload(kind: DocumentKind, files: FileList | File[] | null) {
    if (!files?.length) return;
    setMessage({});
    const added: MentorDocument[] = [];
    let error = "";
    for (const file of Array.from(files)) {
      if (file.size > MAX_DOCUMENT_BYTES) {
        error = `${file.name}: 파일 한 개는 4MB까지 올릴 수 있습니다.`;
        continue;
      }
      setBusy(`${file.name} 올리는 중…`);
      const form = new FormData();
      form.append("document", file);
      form.append("kind", kind);
      const r = await fetch(base, { method: "POST", body: form }).catch(() => null);
      const data = r ? await r.json().catch(() => ({})) : {};
      if (!r?.ok || !data.document) {
        error = `${file.name}: ${data.error ?? "올리지 못했습니다. 다시 시도해 주세요."}`;
        break;
      }
      added.push(data.document);
    }
    setBusy("");
    const box = inputs.current[kind];
    if (box) box.value = "";
    if (added.length) {
      setList((x) => [...x, ...added]);
      router.refresh();
    }
    setMessage(error ? { error } : { text: `${added.length}개를 올렸습니다. 고객관리 탭(기관·기업)과 프로젝트의 참가자 안내 메일(멘티)에서 골라 보낼 수 있습니다.` });
  }

  async function move(doc: MentorDocument, kind: DocumentKind) {
    setMessage({});
    setBusy(`${doc.name} 옮기는 중…`);
    const r = await fetch(`${base}/${doc.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind }) }).catch(() => null);
    const data = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) return setMessage({ error: data.error ?? "옮기지 못했습니다. 다시 시도해 주세요." });
    setList((x) => x.map((d) => (d.id === doc.id ? { ...d, kind } : d)));
    setMessage({ text: `${DOCUMENT_KINDS.find((k) => k.kind === kind)!.label}로 옮겼습니다.` });
    router.refresh();
  }

  async function remove(doc: MentorDocument) {
    if (!window.confirm(`'${doc.name}'을(를) 지울까요? 이미 보낸 메일의 첨부에는 영향이 없지만, 메일 속 다운로드 버튼은 더 이상 열리지 않습니다.`)) return;
    setBusy(`${doc.name} 지우는 중…`);
    const r = await fetch(`${base}/${doc.id}`, { method: "DELETE" }).catch(() => null);
    setBusy("");
    if (!r?.ok) return setMessage({ error: "지우지 못했습니다. 다시 시도해 주세요." });
    setList((x) => x.filter((d) => d.id !== doc.id));
    setMessage({ text: "지웠습니다." });
    router.refresh();
  }

  return (
    <div className="motion-surface min-w-0 p-4 sm:p-5">
      <h2 className="text-lg font-black">자료함</h2>
      <p className="mt-1 text-sm text-mute">
        한 번 올려 두면 고객관리 탭 &lsquo;고객에게 보내기 → 서류&rsquo;(기관·기업)와 프로젝트 &lsquo;참가자 안내 메일&rsquo;(멘티)에서 골라 보낼 수 있습니다. PDF, 한글, 워드, 파워포인트, 엑셀, 마크다운(.md), 이미지 · 한 개당 4MB.
      </p>
      {documents === null ? (
        <p className="mt-3 rounded-xl bg-[#fff5e4] px-3 py-2 text-xs font-semibold text-[#865510]">자료를 저장할 표가 아직 없습니다. Supabase에서 mentor_documents.sql을 먼저 실행해 주세요.</p>
      ) : (
        <div className="mt-3 space-y-3">
          {DOCUMENT_KINDS.map(({ kind, label, hint }) => {
            const mine = list.filter((d) => kindOf(d) === kind);
            const other = DOCUMENT_KINDS.find((k) => k.kind !== kind)!;
            const full = mine.length >= MAX_DOCUMENTS;
            return (
              <section key={kind} aria-label={label} className="min-w-0 rounded-2xl border border-ink/10 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black">
                    <span className={`mr-1.5 rounded-full px-2 py-0.5 text-[11px] ${TONE[kind]}`}>{label}</span>
                    <span className="text-xs font-bold text-mute">{mine.length}/{MAX_DOCUMENTS}</span>
                  </h3>
                  <span className="flex flex-wrap gap-1.5">
                    <label className={`${btn} cursor-pointer ${busy || full ? "pointer-events-none opacity-50" : ""}`}>
                      + 올리기
                      <input
                        ref={(el) => {
                          inputs.current[kind] = el;
                        }}
                        type="file"
                        multiple
                        accept={DOCUMENT_ACCEPT}
                        className="sr-only"
                        disabled={Boolean(busy) || full}
                        onChange={(e) => upload(kind, e.target.files)}
                      />
                    </label>
                    <CameraButton label="찍어서" onPhoto={(file) => upload(kind, [file])} disabled={Boolean(busy) || full} className={btn} />
                  </span>
                </div>
                <p className="mt-1 text-xs text-mute">{hint}</p>
                {mine.length === 0 ? (
                  <p className="mt-2 rounded-xl bg-sky-0 px-3 py-3 text-sm text-mute">아직 올린 자료가 없습니다.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-ink/10 rounded-xl border border-ink/10">
                    {mine.map((d) => (
                      <li key={d.id} className="px-3 py-2.5">
                        <b className="block wrap-anywhere text-sm">📎 {d.name}</b>
                        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold">
                          <span className="font-normal text-mute">
                            {fileSize(d.size)} · {d.created_at.slice(0, 10)}
                          </span>
                          {["application/pdf", "image/png", "image/jpeg"].includes(d.mime) && (
                            <a href={`${base}/${d.id}`} target="_blank" rel="noreferrer" className="text-planet-ink">
                              보기
                            </a>
                          )}
                          <a href={`${base}/${d.id}?download=1`} className="text-planet-ink">
                            내려받기
                          </a>
                          <button type="button" disabled={Boolean(busy)} onClick={() => move(d, other.kind)} className="text-planet-ink disabled:opacity-50">
                            {other.label}로 옮기기
                          </button>
                          <button type="button" disabled={Boolean(busy)} onClick={() => remove(d)} className="text-mute hover:text-[#b33d3d] disabled:opacity-50">
                            지우기
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
      {busy && <p role="status" className="mt-2 text-xs font-semibold text-mute">{busy}</p>}
      {message.error && <p role="alert" className="mt-2 text-xs font-semibold text-[#9a3030]">{message.error}</p>}
      {message.text && <p role="status" className="mt-2 text-xs font-semibold text-[#1d6a45]">✓ {message.text}</p>}
    </div>
  );
}
