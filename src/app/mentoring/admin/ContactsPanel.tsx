"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { CONTACT_KIND_LABEL, CONTACT_SOURCE_LABEL, CONTACT_STATUS_LABEL, type Contact, type ContactKind, type ContactStatus } from "@/lib/mentoring/contacts";
import { deleteContact, saveContact } from "./contact-actions";

const STATUS_TONE: Record<ContactStatus, string> = { lead: "bg-[#efe9ff] text-[#4f30b8]", active: "bg-sky-1 text-planet-ink", done: "bg-[#e7f6ee] text-[#1d6a45]" };
const chipBtn = (on: boolean) => `inline-flex min-h-9 items-center gap-1 rounded-full px-3.5 text-xs font-bold ${on ? "bg-ink text-white" : "border border-ink/15 bg-white text-mute hover:text-ink"}`;
const input = "mt-1 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";
const dateFmt = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "numeric", day: "numeric" });

/** 멘토 관리 · 고객: 거래처(기관 담당자)와 멘토링 받은 기업을 한곳에서 본다 */
export function ContactsPanel({ mentor, contacts }: { mentor: string; contacts: Contact[] }) {
  const [kind, setKind] = useState<"all" | ContactKind>("all");
  const [status, setStatus] = useState<"all" | ContactStatus>("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null); // key, 또는 "new"

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter(
      (c) =>
        (kind === "all" || c.kind === kind) &&
        (status === "all" || c.status === status) &&
        (!q || [c.org, c.person, c.title, c.email, c.item, c.phone, ...c.tags, ...c.projects.map((p) => p.name)].some((v) => v.toLowerCase().includes(q)))
    );
  }, [contacts, kind, status, query]);
  const count = (k: "all" | ContactKind) => contacts.filter((c) => k === "all" || c.kind === k).length;

  function exportCsv() {
    const head = ["구분", "기관·회사", "이름", "직책", "이메일", "연락처", "아이템", "상태", "태그", "프로젝트", "문의", "메모"];
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = shown.map((c) => [
      CONTACT_KIND_LABEL[c.kind], c.org, c.person, c.title, c.email, c.phone, c.item, CONTACT_STATUS_LABEL[c.status], c.tags.join(" "),
      c.projects.map((p) => `${p.name}(${p.role === "manager" ? "담당" : `${p.booked}/${p.sessions}회`})`).join(" / "), c.inquiries, c.note,
    ].map(cell).join(","));
    const blob = new Blob(["﻿" + [head.map(cell).join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `온에어플래닛-고객-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <section aria-labelledby="contacts-heading" className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="contacts-heading" className="text-lg font-black">고객 관리</h2>
          <p className="mt-1 text-sm text-mute">프로젝트 담당자·참가자 명단·문의함·예약에서 자동으로 모입니다. 같은 이메일은 한 명으로 합칩니다. 메모·태그·상태는 직접 적어 두세요.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={exportCsv} disabled={!shown.length} className="inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-3.5 text-xs font-bold hover:border-planet-ink disabled:opacity-50">CSV 내려받기</button>
          <button type="button" onClick={() => setEditing(editing === "new" ? null : "new")} className="inline-flex min-h-9 items-center rounded-full bg-ink px-3.5 text-xs font-bold text-white hover:bg-planet-ink">+ 직접 추가</button>
        </div>
      </div>

      {editing === "new" && <ContactForm mentor={mentor} onDone={() => setEditing(null)} />}

      <div className="flex flex-wrap items-center gap-1.5">
        {(["all", "org", "company"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} className={chipBtn(kind === k)}>
            {k === "all" ? "전체" : CONTACT_KIND_LABEL[k]} <span className="tabular-nums opacity-70">{count(k)}</span>
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-ink/10" aria-hidden="true" />
        {(["all", "active", "lead", "done"] as const).map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)} aria-pressed={status === s} className={chipBtn(status === s)}>
            {s === "all" ? "모든 상태" : CONTACT_STATUS_LABEL[s]}
          </button>
        ))}
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이름·기관·이메일·태그 검색" aria-label="고객 검색" className="ml-auto min-h-9 w-full rounded-full border border-ink/15 bg-white px-3.5 text-sm outline-none focus:border-planet-ink sm:w-64" />
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm text-mute">{contacts.length ? "조건에 맞는 고객이 없습니다." : "아직 모인 고객이 없습니다. 프로젝트 명단이나 담당자를 등록하면 자동으로 들어옵니다."}</p>
      ) : (
        <ul className="grid gap-2">
          {shown.map((c) => (
            <li key={c.key} className="min-w-0 rounded-2xl border border-ink/10 bg-white p-3.5 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-sky-0 px-2 py-0.5 text-[11px] font-black text-mute">{c.kind === "org" ? "기관" : "기업"}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-black ${STATUS_TONE[c.status]}`}>{CONTACT_STATUS_LABEL[c.status]}</span>
                    {c.tags.map((t) => <span key={t} className="rounded-full border border-ink/10 px-2 py-0.5 text-[11px] font-bold text-planet-ink">#{t}</span>)}
                  </div>
                  <p className="mt-1.5 text-base font-black wrap-anywhere">
                    {c.org || c.person}
                    {c.org && c.person && <span className="ml-1.5 text-sm font-semibold text-mute">{c.person}{c.title && ` ${c.title}`}</span>}
                  </p>
                  {c.item && <p className="text-xs text-mute">{c.item}</p>}
                  <p className="mt-1 flex flex-wrap gap-x-3 text-sm">
                    <a href={`mailto:${c.email}`} className="font-bold text-planet-ink wrap-anywhere">{c.email}</a>
                    {c.phone && <a href={`tel:${c.phone.replace(/[^+\d]/g, "")}`} className="font-bold text-planet-ink">{c.phone}</a>}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                  <span className="text-[11px] text-mute">최근 {dateFmt.format(new Date(c.lastActivity))}</span>
                  <button type="button" onClick={() => setEditing(editing === c.key ? null : c.key)} className="rounded-full border border-ink/15 bg-white px-3 py-1 text-xs font-bold hover:border-planet-ink">
                    {editing === c.key ? "닫기" : "수정·메모"}
                  </button>
                </div>
              </div>
              {(c.projects.length > 0 || c.inquiries > 0) && (
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
                  {c.projects.map((p) => (
                    <span key={`${p.id}-${p.role}`} className="rounded-lg bg-sky-0 px-2 py-1">
                      {p.name} · {p.role === "manager" ? "담당자" : `신청 ${p.booked}/${p.sessions}회 · 완료 ${p.done}회`}
                    </span>
                  ))}
                  {c.inquiries > 0 && <span className="rounded-lg bg-[#fff5e4] px-2 py-1 text-[#865510]">문의 {c.inquiries}건</span>}
                </div>
              )}
              {c.note && editing !== c.key && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-sky-0 px-3 py-2 text-sm text-ink/80">{c.note}</p>}
              <p className="mt-2 text-[11px] text-mute">출처: {c.sources.map((s) => CONTACT_SOURCE_LABEL[s]).join(" · ")}</p>
              {editing === c.key && <ContactForm mentor={mentor} contact={c} onDone={() => setEditing(null)} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ContactForm({ mentor, contact, onDone }: { mentor: string; contact?: Contact; onDone: () => void }) {
  const [state, action, pending] = useActionState(saveContact, {});
  const [, start] = useTransition();
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form
      className="mt-3 grid gap-2.5 rounded-2xl bg-sky-0 p-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
    >
      <input type="hidden" name="mentor" value={mentor} />
      <input type="hidden" name="id" value={contact?.id ?? ""} />
      <label className="text-xs font-bold">구분
        <select name="kind" defaultValue={contact?.kind ?? "company"} className={input}>
          <option value="company">기업(멘티)</option>
          <option value="org">기관(거래처)</option>
        </select>
      </label>
      <label className="text-xs font-bold">상태
        <select name="status" defaultValue={contact?.status ?? "lead"} className={input}>
          <option value="lead">잠재</option>
          <option value="active">진행 중</option>
          <option value="done">완료</option>
        </select>
      </label>
      <label className="text-xs font-bold">기관·회사명<input name="org" defaultValue={contact?.org} maxLength={120} className={input} /></label>
      <label className="text-xs font-bold">이름<input name="person" defaultValue={contact?.person} maxLength={60} className={input} /></label>
      <label className="text-xs font-bold">직책<input name="title" defaultValue={contact?.title} maxLength={30} placeholder="예: 팀장, 대표" className={input} /></label>
      <label className="text-xs font-bold">이메일 *<input name="email" type="email" required defaultValue={contact?.email} readOnly={Boolean(contact)} maxLength={120} className={`${input} ${contact ? "bg-sky-1 text-mute" : ""}`} /></label>
      <label className="text-xs font-bold">연락처<input name="phone" defaultValue={contact?.phone} maxLength={30} className={input} /></label>
      <label className="text-xs font-bold">아이템·사업 분야<input name="item" defaultValue={contact?.item} maxLength={120} className={input} /></label>
      <label className="text-xs font-bold sm:col-span-2">태그 (쉼표로 구분)<input name="tags" defaultValue={contact?.tags.join(", ")} placeholder="예: IR, 예비창업, 관악" className={input} /></label>
      <label className="text-xs font-bold sm:col-span-2">메모 (나만 보기)<textarea name="note" defaultValue={contact?.note} maxLength={2000} rows={3} placeholder="미팅 내용, 다음 연락 시점 등" className={input} /></label>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <button type="submit" disabled={pending} className="rounded-full bg-ink px-4 py-2 text-xs font-bold text-white hover:bg-planet-ink disabled:opacity-60">{pending ? "저장 중…" : "저장"}</button>
        <button type="button" onClick={onDone} className="rounded-full px-3 py-2 text-xs font-bold text-mute hover:text-ink">취소</button>
        {state.error && <span role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</span>}
        {contact?.id && (
          <button
            type="submit"
            formAction={deleteContact}
            formNoValidate
            onClick={(e) => {
              if (!window.confirm(contact.sources.includes("manual") ? "이 고객을 목록에서 지울까요?" : "직접 적은 메모·태그·상태를 지울까요?\n자동으로 모인 정보는 그대로 남습니다.")) e.preventDefault();
            }}
            className="ml-auto rounded-full px-3 py-2 text-xs font-bold text-mute hover:text-[#b33d3d]"
          >
            {contact.sources.includes("manual") ? "고객 지우기" : "직접 적은 정보 지우기"}
          </button>
        )}
      </div>
    </form>
  );
}
