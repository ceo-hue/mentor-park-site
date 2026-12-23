"use client";

import { Orb } from "@/components/ui/Orb";
import { Saturn } from "@/components/ui/toggles/Marks";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { DEAL_STAGES, DEAL_STAGE_LABEL, OPEN_STAGES, WON_STAGES, monthLabel, nextStage, won, type Deal, type DealStage } from "@/lib/mentoring/deals";
import { shortDate, type Contact } from "@/lib/mentoring/contacts";
import type { Offer } from "@/lib/mentoring/offer";
import { deleteDeal, moveDeal, saveDeal } from "./deal-actions";
import { FollowUpBox, followTone } from "./ContactBits";

/** 영업 카드 편집 창: id가 있으면 고치고, 없으면 prefill로 새로 만든다 */
export type DealDraft = { id?: string; prefill?: Partial<Pick<Deal, "title" | "org" | "contact" | "stage">> };
export type ProjectLite = { id: string; name: string; status: "active" | "completed" };

const input = "mt-1 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";
const STAGE_TONE = Object.fromEntries(DEAL_STAGES.map((s) => [s.stage, s.tone])) as Record<DealStage, string>;
const sum = (list: Deal[]) => list.reduce((n, d) => n + (d.amount ?? 0), 0);
const personLabel = (c: Contact) => [c.org, c.person].filter(Boolean).join(" ") || c.email;
/** 단어 뒤 '으로/로' (받침이 없거나 ㄹ이면 '로') */
const ro = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const tail = code >= 0 && code <= 11171 ? code % 28 : 0;
  return `${word}${tail === 0 || tail === 8 ? "로" : "으로"}`;
};
/** 계약 단계에 처음 들어간 때 */
const wonAt = (d: Deal) => (d.history ?? []).find((h) => WON_STAGES.includes(h.stage))?.at ?? d.created_at;

/** 고객 탭 · 영업 보드: 기관과의 일감을 단계별 칸에 놓고 옮긴다 */
export function DealBoard({ mentor, deals, contacts, offers, projects, today, editing, onEdit, onOpenContact }: {
  mentor: string;
  deals: Deal[];
  contacts: Contact[];
  offers: Offer[];
  projects: ProjectLite[];
  today: string;
  editing: DealDraft | null;
  onEdit: (draft: DealDraft | null) => void;
  onOpenContact: (key: string) => void;
}) {
  const [showLost, setShowLost] = useState(false);
  const byEmail = useMemo(() => new Map(contacts.map((c) => [c.email.toLowerCase(), c])), [contacts]);
  const year = today.slice(0, 4);
  const open = deals.filter((d) => OPEN_STAGES.includes(d.stage));
  const wonYear = deals.filter((d) => WON_STAGES.includes(d.stage) && wonAt(d).slice(0, 4) === year);
  const live = deals.filter((d) => d.stage !== "done" && d.stage !== "lost");
  const due = live.filter((d) => {
    const at = byEmail.get(d.contact)?.nextAt;
    return at && at <= today;
  });
  const noNext = live.filter((d) => !byEmail.get(d.contact)?.nextAt);
  const lost = deals.filter((d) => d.stage === "lost");
  const editingDeal = editing?.id ? deals.find((d) => d.id === editing.id) : undefined;

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        <Stat label="열린 영업" value={`${open.length}건`} sub={sum(open) ? `예상 ${won(sum(open))}` : "금액 미입력"} />
        <Stat label={`${year}년 계약`} value={`${wonYear.length}건`} sub={sum(wonYear) ? won(sum(wonYear)) : "금액 미입력"} />
        <Stat
          label="연락할 영업"
          value={`${due.length}건`}
          sub={!live.length ? "진행 중인 영업 없음" : noNext.length ? `다음 연락 없는 영업 ${noNext.length}건` : "모두 다음 연락 있음"}
          warn={due.length > 0}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-mute">카드를 누르면 고치고, &lsquo;다음 단계&rsquo;로 옮깁니다. 담당자의 다음 연락일이 카드에 함께 보입니다.</p>
        <button type="button" onClick={() => onEdit({})} className="inline-flex min-h-9 items-center rounded-full bg-planet-ink px-3.5 text-xs font-bold text-white hover:brightness-110">+ 영업 카드</button>
      </div>

      {deals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink/20 bg-white px-4 py-8 text-center">
          <p className="text-sm font-black">아직 영업 카드가 없습니다</p>
          <p className="mt-1 text-sm text-mute">기관과 이야기가 오가면 카드를 만들어 두세요. 제안 → 협의 → 계약까지 어디쯤인지, 예상 금액과 시기를 한눈에 봅니다.</p>
          <button type="button" onClick={() => onEdit({})} className="mt-3 inline-flex min-h-9 items-center rounded-full bg-planet-ink px-4 text-xs font-bold text-white hover:brightness-110">첫 영업 카드 만들기</button>
        </div>
      ) : (
        <div className="grid auto-cols-[minmax(12.5rem,1fr)] grid-flow-col gap-2 overflow-x-auto pb-2">
          {DEAL_STAGES.filter((s) => s.stage !== "lost").map((s) => {
            const list = deals.filter((d) => d.stage === s.stage);
            return (
              <section key={s.stage} aria-label={`${s.label} 단계`} className="flex min-w-0 flex-col gap-1.5 rounded-2xl bg-sky-0 p-2">
                <header className="px-1">
                  <p className="flex items-center justify-between gap-1">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-black ${s.tone}`}>{s.label}</span>
                    <span className="text-xs font-bold tabular-nums text-mute">{list.length}건</span>
                  </p>
                  <p className="mt-1 truncate text-[11px] text-mute">{sum(list) ? won(sum(list)) : s.hint}</p>
                </header>
                {list.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-ink/15 px-2 py-3 text-center text-[11px] text-mute">없음</p>
                ) : (
                  list.map((d) => (
                    <DealCard key={d.id} mentor={mentor} d={d} contact={byEmail.get(d.contact)} offers={offers} projects={projects} today={today} onOpen={() => onEdit({ id: d.id })} onRenew={() => onEdit({ prefill: { title: `${d.title} (재계약)`, org: d.org, contact: d.contact, stage: "lead" } })} />
                  ))
                )}
              </section>
            );
          })}
        </div>
      )}

      {lost.length > 0 && (
        <div>
          <button type="button" onClick={() => setShowLost((v) => !v)} aria-expanded={showLost} className="inline-flex items-center gap-1.5 text-xs font-bold text-mute hover:text-ink">
            무산·보류 {lost.length}건 {showLost ? "접기" : "보기"} <Saturn size={18} />
          </button>
          {showLost && (
            <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {lost.map((d) => (
                <li key={d.id}>
                  <button type="button" onClick={() => onEdit({ id: d.id })} className="w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-left text-sm hover:border-planet-ink">
                    <b>{d.title}</b> <span className="text-xs text-mute">· {d.org}</span>
                    <span className="block truncate text-xs text-mute">{d.lost_reason || "사유 미입력"} · {shortDate(d.updated_at)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {editing && (
        <DealDialog
          key={editing.id ?? "new"}
          mentor={mentor}
          deal={editingDeal}
          prefill={editing.prefill}
          contacts={contacts}
          offers={offers}
          projects={projects}
          today={today}
          onClose={() => onEdit(null)}
          onOpenContact={onOpenContact}
        />
      )}
    </div>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <div className={`min-w-0 rounded-2xl border px-2.5 py-2 sm:px-3.5 sm:py-2.5 ${warn ? "border-[#f1d9c4] bg-[#fffaf5]" : "border-ink/10 bg-white"}`}>
      <p className="truncate text-[11px] font-bold text-mute">{label}</p>
      <p className={`text-lg font-black tabular-nums sm:text-xl ${warn ? "text-[#9a4b14]" : ""}`}>{value}</p>
      <p className="line-clamp-2 text-[10px] leading-snug text-mute sm:text-[11px]">{sub}</p>
    </div>
  );
}

function DealCard({ mentor, d, contact, offers, projects, today, onOpen, onRenew }: {
  mentor: string; d: Deal; contact?: Contact; offers: Offer[]; projects: ProjectLite[]; today: string; onOpen: () => void; onRenew: () => void;
}) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const next = nextStage(d.stage);
  const offer = d.offer ? offers.find((o) => o.id === d.offer) : undefined;
  const project = d.project ? projects.find((p) => p.id === d.project) : undefined;
  const projectDone = project?.status === "completed" && (d.stage === "won" || d.stage === "running");
  const follow = contact?.nextAt ? followTone(contact.nextAt, today) : null;
  const move = (stage: DealStage) => {
    setError("");
    const data = new FormData();
    data.set("mentor", mentor);
    data.set("id", d.id);
    data.set("stage", stage);
    start(async () => {
      const r = await moveDeal(data);
      if (r.error) setError(r.error);
    });
  };
  return (
    <article className={`rounded-xl border border-ink/10 bg-white text-sm shadow-[0_1px_0_rgba(0,0,0,0.03)] ${busy ? "opacity-60" : ""}`}>
      <button type="button" onClick={onOpen} aria-haspopup="dialog" className="block w-full rounded-t-xl p-2.5 text-left hover:bg-sky-0">
        <span className="block font-black leading-snug wrap-anywhere">{d.title}</span>
        <span className="mt-0.5 block truncate text-xs text-mute">{[d.org, contact?.person].filter(Boolean).join(" · ") || "기관 미입력"}</span>
        {(d.amount != null || d.expected) && (
          <span className="mt-1 block text-xs font-bold tabular-nums">
            {won(d.amount)}
            {d.amount != null && d.expected ? " · " : ""}
            <span className="font-semibold text-mute">{monthLabel(d.expected)}</span>
          </span>
        )}
        {(offer || project) && (
          <span className="mt-1 flex flex-wrap gap-1">
            {offer && <span className="max-w-full truncate rounded-md bg-[#f0e8ff] px-1.5 py-0.5 text-[10px] font-bold text-[#4f30b8]">제안서 · {offer.title}</span>}
            {project && <span className="max-w-full truncate rounded-md bg-sky-1 px-1.5 py-0.5 text-[10px] font-bold text-planet-ink">{project.name}{project.status === "completed" ? " · 완료" : ""}</span>}
          </span>
        )}
        {d.stage !== "done" && d.stage !== "lost" && (
          <span className="mt-1.5 block truncate text-[11px]">
            {follow ? (
              <>
                <span className={`mr-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${follow.tone}`}>연락 {follow.label}</span>
                <span className="text-mute">{contact?.nextText}</span>
              </>
            ) : (
              <span className="text-mute">{d.contact ? "다음 연락 없음" : "담당자 미지정"}</span>
            )}
          </span>
        )}
      </button>
      <div className="flex flex-wrap items-center gap-1 border-t border-ink/10 px-2 py-1.5">
        {projectDone ? (
          <button type="button" disabled={busy} onClick={() => move("done")} className="rounded-full bg-[#e7f6ee] px-2 py-1 text-[11px] font-bold text-[#1d6a45] hover:bg-[#d5efe1]">멘토링 완료 → 완료로</button>
        ) : next ? (
          <button type="button" disabled={busy} onClick={() => move(next)} className="rounded-full px-2 py-1 text-[11px] font-bold text-planet-ink hover:bg-sky-1">
            {ro(DEAL_STAGE_LABEL[next])}<Orb small />
          </button>
        ) : d.stage === "done" ? (
          <button type="button" onClick={onRenew} className="rounded-full px-2 py-1 text-[11px] font-bold text-planet-ink hover:bg-sky-1">+ 재계약 영업</button>
        ) : null}
        <span className="ml-auto text-[10px] tabular-nums text-mute">{shortDate(d.updated_at).slice(5)}</span>
      </div>
      {error && <p role="alert" className="px-2 pb-1.5 text-[11px] font-semibold text-[#9a3030]">{error}</p>}
    </article>
  );
}

function DealDialog({ mentor, deal, prefill, contacts, offers, projects, today, onClose, onOpenContact }: {
  mentor: string; deal?: Deal; prefill?: DealDraft["prefill"]; contacts: Contact[]; offers: Offer[]; projects: ProjectLite[]; today: string; onClose: () => void; onOpenContact: (key: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const contact = deal?.contact ? contacts.find((c) => c.email.toLowerCase() === deal.contact.toLowerCase()) : undefined;
  return (
    <dialog ref={dialog} onClose={onClose} aria-label={deal ? `${deal.title} 영업 카드` : "새 영업 카드"} className="m-auto max-h-[calc(100dvh-2rem)] w-[min(52rem,calc(100%-1.5rem))] max-w-none overflow-y-auto rounded-3xl border border-ink/10 bg-white p-0 text-ink shadow-xl backdrop:bg-ink/45">
      <header className="holo holo-dots flex items-start justify-between gap-3 rounded-t-[inherit] border-b border-ink/10 px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="text-xs font-bold text-planet-ink">영업 카드{deal ? ` · ${DEAL_STAGE_LABEL[deal.stage]}` : ""}</p>
          <h3 className="mt-1 text-xl font-black wrap-anywhere">{deal?.title ?? "새 영업 카드"}</h3>
        </div>
        <button type="button" onClick={() => dialog.current?.close()} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink">닫기</button>
      </header>
      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <DealForm mentor={mentor} deal={deal} prefill={prefill} contacts={contacts} offers={offers} projects={projects} onDone={() => dialog.current?.close()} />
        <aside className="min-w-0 space-y-3">
          {contact ? (
            <>
              <div className="rounded-xl bg-sky-0 px-3 py-2 text-sm">
                <p className="text-xs font-black text-mute">담당자</p>
                <p className="mt-0.5"><b>{contact.person || contact.email}</b>{contact.title && <span className="text-mute"> {contact.title}</span>}</p>
                <p className="truncate text-xs text-mute">{[contact.org, contact.phone, contact.email].filter(Boolean).join(" · ")}</p>
                <button type="button" onClick={() => { dialog.current?.close(); onOpenContact(contact.key); }} className="mt-1.5 text-xs font-bold text-planet-ink hover:underline">고객 정보·기록 열기<Orb small /></button>
              </div>
              <FollowUpBox key={`${contact.key}-${contact.nextAt}`} mentor={mentor} c={contact} today={today} />
            </>
          ) : (
            <p className="rounded-xl bg-sky-0 px-3 py-2 text-xs leading-relaxed text-mute">
              담당자를 정해 저장하면 여기서 <b>다음 연락</b>을 잡을 수 있습니다. 날짜가 되면 일정 탭 &lsquo;처리할 일&rsquo;에 뜹니다.
            </p>
          )}
          {deal && deal.history?.length > 0 && (
            <div>
              <p className="text-xs font-black text-mute">단계 기록</p>
              <ol className="mt-1 grid gap-0.5 text-xs">
                {[...deal.history].reverse().map((h, i) => (
                  <li key={`${h.at}-${i}`}>
                    <span className="font-mono tabular-nums text-mute">{shortDate(h.at)}</span> <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${STAGE_TONE[h.stage]}`}>{DEAL_STAGE_LABEL[h.stage]}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </aside>
      </div>
    </dialog>
  );
}

function DealForm({ mentor, deal, prefill, contacts, offers, projects, onDone }: {
  mentor: string; deal?: Deal; prefill?: DealDraft["prefill"]; contacts: Contact[]; offers: Offer[]; projects: ProjectLite[]; onDone: () => void;
}) {
  const [state, action, pending] = useActionState(saveDeal, {});
  const [, start] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState("");
  const base = deal ?? prefill ?? {};
  const [stage, setStage] = useState<DealStage>(base.stage ?? "lead");
  const [org, setOrg] = useState(base.org ?? "");
  const [who, setWho] = useState((base.contact ?? "").toLowerCase());
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  // 기관 담당자를 먼저, 그다음 기업. 같은 구분 안에서는 기관명 순서
  const people = useMemo(
    () => [...contacts].sort((a, b) => (a.kind === b.kind ? (a.org || a.person).localeCompare(b.org || b.person, "ko") : a.kind === "org" ? -1 : 1)),
    [contacts]
  );
  const orgNames = useMemo(() => [...new Set(contacts.filter((c) => c.kind === "org" && c.org).map((c) => c.org))].sort((a, b) => a.localeCompare(b, "ko")), [contacts]);
  // 같은 이름이 둘 이상이면 이메일을 붙여 구분한다
  const dupes = useMemo(() => {
    const seen = new Map<string, number>();
    for (const c of people) seen.set(personLabel(c), (seen.get(personLabel(c)) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
  }, [people]);
  const known = !who || who === "__new" || people.some((c) => c.email.toLowerCase() === who);

  function pickContact(value: string) {
    setWho(value);
    const c = people.find((x) => x.email.toLowerCase() === value);
    if (c?.org && !org.trim()) setOrg(c.org);
  }
  function remove() {
    if (!deal || !window.confirm(`'${deal.title}' 영업 카드를 지울까요? 담당자 고객 정보와 기록은 그대로 남습니다.`)) return;
    const data = new FormData();
    data.set("mentor", mentor);
    data.set("id", deal.id);
    startDelete(async () => {
      const r = await deleteDeal(data);
      if (r.error) setDeleteError(r.error);
      else onDone();
    });
  }

  return (
    <form
      className="grid min-w-0 gap-2.5 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
    >
      <input type="hidden" name="mentor" value={mentor} />
      {deal && <input type="hidden" name="id" value={deal.id} />}
      <label className="text-xs font-bold sm:col-span-2">영업 이름 *
        <input name="title" required maxLength={120} defaultValue={base.title} placeholder="예: 2027 관악S밸리 IR 컨설팅" className={input} />
      </label>
      <label className="text-xs font-bold">기관명 *
        <input name="org" required maxLength={120} value={org} onChange={(e) => setOrg(e.target.value)} list="deal-org-names" placeholder="예: 관악중소벤처진흥원" className={input} />
        <datalist id="deal-org-names">
          {orgNames.map((n) => <option key={n} value={n} />)}
        </datalist>
      </label>
      <label className="text-xs font-bold">담당자
        <select name="contact" value={who} onChange={(e) => pickContact(e.target.value)} className={input}>
          <option value="">담당자 없음</option>
          {!known && <option value={who}>{who}</option>}
          {people.map((c) => (
            <option key={c.key} value={c.email.toLowerCase()}>
              {c.kind === "org" ? "[기관] " : "[기업] "}{personLabel(c)}{dupes.has(personLabel(c)) ? ` · ${c.email}` : ""}
            </option>
          ))}
          <option value="__new">+ 새 담당자 직접 입력</option>
        </select>
      </label>
      {who === "__new" && (
        <fieldset className="grid gap-2 rounded-xl bg-sky-0 p-2.5 sm:col-span-2 sm:grid-cols-2">
          <legend className="sr-only">새 담당자</legend>
          <p className="text-[11px] font-semibold text-mute sm:col-span-2">새 담당자는 고객 목록에 기관 담당자로 함께 들어갑니다.</p>
          <label className="text-xs font-bold">이름 *<input name="cperson" required maxLength={60} className={input} /></label>
          <label className="text-xs font-bold">이메일 *<input name="cemail" type="email" required maxLength={120} className={input} /></label>
          <label className="text-xs font-bold">직책<input name="ctitle" maxLength={30} placeholder="예: 팀장" className={input} /></label>
          <label className="text-xs font-bold">연락처<input name="cphone" maxLength={30} className={input} /></label>
        </fieldset>
      )}
      <label className="text-xs font-bold">단계
        <select name="stage" value={stage} onChange={(e) => setStage(e.target.value as DealStage)} className={input}>
          {DEAL_STAGES.map((s) => (
            <option key={s.stage} value={s.stage}>{s.label} · {s.hint}</option>
          ))}
        </select>
      </label>
      <label className="text-xs font-bold">금액 (만원)
        <input name="amount" inputMode="numeric" maxLength={12} defaultValue={deal?.amount != null ? String(deal.amount / 10_000) : ""} placeholder="예: 1200 (= 1,200만원)" className={input} />
      </label>
      <label className="text-xs font-bold">예상 시기
        <input name="expected" type="month" defaultValue={deal?.expected} className={input} />
      </label>
      <label className="text-xs font-bold">보낸 제안서
        <select name="offer" defaultValue={deal?.offer ?? ""} className={input}>
          <option value="">없음</option>
          {offers.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
        </select>
      </label>
      <label className="text-xs font-bold sm:col-span-2">이어진 멘토링
        <select name="project" defaultValue={deal?.project ?? ""} className={input}>
          <option value="">없음 (계약 뒤 멘토링을 만들면 골라 주세요)</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status === "completed" ? " (완료)" : ""}</option>)}
        </select>
      </label>
      {stage === "lost" && (
        <label className="text-xs font-bold sm:col-span-2">무산·보류 사유
          <input name="lost_reason" maxLength={200} defaultValue={deal?.lost_reason} placeholder="예: 예산 미편성, 다른 업체 선정, 내년으로 연기" className={input} />
        </label>
      )}
      <label className="text-xs font-bold sm:col-span-2">메모
        <textarea name="note" rows={3} maxLength={2000} defaultValue={deal?.note} placeholder="예: 3월 공고 예정, 예산 규모, 결정권자, 경쟁 업체" className={input} />
      </label>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">{pending ? "저장 중…" : deal ? "저장" : "영업 카드 만들기"}</button>
        <button type="button" onClick={onDone} className="rounded-full px-3 py-2 text-xs font-bold text-mute hover:text-ink">취소</button>
        {(state.error || deleteError) && <span role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error || deleteError}</span>}
        {deal && (
          <button type="button" disabled={deleting} onClick={remove} className="ml-auto rounded-full px-3 py-2 text-xs font-bold text-mute hover:text-[#b33d3d]">
            {deleting ? "지우는 중…" : "영업 카드 지우기"}
          </button>
        )}
      </div>
    </form>
  );
}
