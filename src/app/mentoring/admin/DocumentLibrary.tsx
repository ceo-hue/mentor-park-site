"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DOCUMENT_ACCEPT, fileSize, MAX_DOCUMENT_BYTES, MAX_DOCUMENTS, type MentorDocument } from "@/lib/mentoring/documents";
import { CameraButton } from "./CameraButton";

const btn = "inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-3.5 text-xs font-bold hover:border-planet-ink disabled:opacity-50";

/** 설정 탭: 보낼 서류. 여기 올려 둔 서류를 고객 탭 '고객에게 보내기 → 서류'에서 골라 첨부한다 */
export function DocumentLibrary({ mentor, documents }: { mentor: string; documents: MentorDocument[] | null }) {
  const [list, setList] = useState(documents ?? []);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ error?: string; text?: string }>({});
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const base = `/mentoring/admin/documents/${mentor}`;

  async function upload(files: FileList | File[] | null) {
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
      const r = await fetch(base, { method: "POST", body: form }).catch(() => null);
      const data = r ? await r.json().catch(() => ({})) : {};
      if (!r?.ok || !data.document) {
        error = `${file.name}: ${data.error ?? "올리지 못했습니다. 다시 시도해 주세요."}`;
        break;
      }
      added.push(data.document);
    }
    setBusy("");
    if (input.current) input.current.value = "";
    if (added.length) {
      setList((x) => [...x, ...added]);
      router.refresh();
    }
    setMessage(error ? { error } : { text: `${added.length}개를 올렸습니다. 고객관리 탭에서 골라 보낼 수 있습니다.` });
  }

  async function remove(doc: MentorDocument) {
    if (!window.confirm(`'${doc.name}'을(를) 지울까요? 이미 보낸 메일에는 영향이 없습니다.`)) return;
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
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-black">
          보낼 서류 <span className="ml-1 text-sm font-bold text-mute">{list.length}/{MAX_DOCUMENTS}</span>
        </h2>
        {documents !== null && (
          <label className={`${btn} cursor-pointer ${busy || list.length >= MAX_DOCUMENTS ? "pointer-events-none opacity-50" : ""}`}>
            + 서류 올리기
            <input ref={input} type="file" multiple accept={DOCUMENT_ACCEPT} className="sr-only" disabled={Boolean(busy) || list.length >= MAX_DOCUMENTS} onChange={(e) => upload(e.target.files)} />
          </label>
        )}
        {documents !== null && <CameraButton label="찍어서 올리기" onPhoto={(file) => upload([file])} disabled={Boolean(busy) || list.length >= MAX_DOCUMENTS} className={btn} />}
      </div>
      <p className="mt-1 text-sm text-mute">
        기관·기업이 자료를 요청할 때 보낼 서류(회사 소개서, 멘토 이력서, 사업자등록증 등)를 미리 올려 두세요. 고객관리 탭 &lsquo;고객에게 보내기 → 서류&rsquo;에서 골라 메일에 첨부하고, 멘토 프로필 링크가 함께 붙습니다.
      </p>
      {documents === null ? (
        <p className="mt-3 rounded-xl bg-[#fff5e4] px-3 py-2 text-xs font-semibold text-[#865510]">서류를 저장할 표가 아직 없습니다. Supabase에서 mentor_documents.sql을 먼저 실행해 주세요.</p>
      ) : list.length === 0 ? (
        <p className="mt-3 rounded-xl bg-sky-0 px-3 py-3 text-sm text-mute">아직 올린 서류가 없습니다. PDF, 한글, 워드, 파워포인트, 엑셀, 이미지 파일을 한 개당 4MB까지 올릴 수 있습니다.</p>
      ) : (
        <ul className="mt-3 divide-y divide-ink/10 rounded-xl border border-ink/10">
          {list.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
              <span aria-hidden="true">📎</span>
              <b className="min-w-0 flex-1 wrap-anywhere text-sm">{d.name}</b>
              <span className="text-xs text-mute">
                {fileSize(d.size)} · {d.created_at.slice(0, 10)}
              </span>
              <span className="flex gap-3 text-xs font-bold">
                {["application/pdf", "image/png", "image/jpeg"].includes(d.mime) && (
                  <a href={`${base}/${d.id}`} target="_blank" rel="noreferrer" className="text-planet-ink">
                    보기
                  </a>
                )}
                <a href={`${base}/${d.id}?download=1`} className="text-planet-ink">
                  내려받기
                </a>
                <button type="button" disabled={Boolean(busy)} onClick={() => remove(d)} className="text-mute hover:text-[#b33d3d] disabled:opacity-50">
                  지우기
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {busy && <p role="status" className="mt-2 text-xs font-semibold text-mute">{busy}</p>}
      {message.error && <p role="alert" className="mt-2 text-xs font-semibold text-[#9a3030]">{message.error}</p>}
      {message.text && <p role="status" className="mt-2 text-xs font-semibold text-[#1d6a45]">✓ {message.text}</p>}
    </div>
  );
}
