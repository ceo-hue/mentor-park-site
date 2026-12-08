"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useOnChange } from "../useOnChange";
import { CONTACT_KIND_LABEL, CONTACT_KIND_SHORT, CONTACT_SOURCE_LABEL, contactOrg, shortDate, type Contact, type ContactKind, type ContactProject } from "@/lib/mentoring/contacts";
import { DEAL_STAGES, DEAL_STAGE_LABEL, won, type Deal, type DealStage } from "@/lib/mentoring/deals";
import { addContactLog, deleteContact, deleteContactLog, saveContact } from "./contact-actions";
import { CampaignTools } from "./CampaignTools";
import { PopMenu, menuItem } from "./PopMenu";
import { PendingButton } from "./PendingButton";
import { ContactHidden as Hidden, FollowUpBox, followTone } from "./ContactBits";
import { DealBoard, type DealDraft, type ProjectLite } from "./DealBoard";
import type { Offer } from "@/lib/mentoring/offer";
import type { MentorDocument } from "@/lib/mentoring/documents";
import { PhoneLinks } from "./PhoneLinks";

/** 고객 카드를 한 번에 그리는 수 */
const PAGE = 60;

const field = "min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";
const input = `mt-1 w-full ${field}`;
const todayKst = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const period = (from: string, until: string | null) => `${shortDate(from)} ~ ${until ? shortDate(until) : "진행 중"}`;
const STAGE_TONE = Object.fromEntries(DEAL_STAGES.map((s) => [s.stage, s.tone])) as Record<DealStage, string>;
/** 프로젝트 칸 아래 줄: 담당 · 1:1 회차 진행 · 그룹 */
const projectLine = (p: ContactProject) =>
  p.role === "manager" ? "담당" : p.oneOnOne ? `${p.done}/${p.sessions}회 완료${p.groups.length ? ` · ${p.groups.join(", ")}` : ""}` : p.groups.join(", ") || "그룹 신청 취소";

/** 멘토 관리 · 고객: 기관(운영사) 담당자와 멘토링 받은 기업. 만난 곳·함께한 프로젝트·주요 특징·기록으로 대상을 이해한다 */
export function ContactsPanel({ mentor, contacts, mailReady, offers, documents, mentorOptions, deals, projects, today, initialContact, initialView }: {
  mentor: string;
  contacts: Contact[];
  mailReady: boolean;
  offers: Offer[];
  /** 설정 탭에 올려 둔 보낼 서류 (표가 없으면 null) */
  documents: MentorDocument[] | null;
  mentorOptions: { slug: string; name: string }[];
  deals: Deal[];
  projects: ProjectLite[];
  today: string;
  /** 처리할 일에서 누른 고객 (이메일) */
  initialContact?: string;
  initialView: "contacts" | "deals";
}) {
  const [screen, setScreen] = useState<"contacts" | "deals">(initialView);
  const [dealEdit, setDealEdit] = useState<DealDraft | null>(null);
  const [follow, setFollow] = useState(false);
  const [kind, setKind] = useState<"all" | ContactKind>("all");
  const [tag, setTag] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(() => (initialContact ? contacts.find((c) => c.email.toLowerCase() === initialContact.toLowerCase())?.key ?? null : null)); // 펼친 고객 key, 또는 "new"
  const [tagsOpen, setTagsOpen] = useState(false);
  const [allTags, setAllTags] = useState(false);
  // 고른 구분(기관/기업)의 태그만, 많이 쓴 순서로
  const tags = useMemo(() => {
    if (kind === "all") return [] as [string, number][];
    const n = new Map<string, number>();
    for (const c of contacts) if (c.kind === kind) for (const t of c.tags) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
  }, [contacts, kind]);
  const TAG_LIMIT = 24;
  function pickKind(k: "all" | ContactKind) {
    if (k === kind && k !== "all") return setTagsOpen((o) => !o); // 같은 구분을 다시 누르면 태그만 접고 펼친다
    setKind(k);
    setTag(null);
    setAllTags(false);
    setTagsOpen(k !== "all");
  }

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = contacts.filter(
      (c) =>
        (!follow || c.nextAt) &&
        (kind === "all" || c.kind === kind) &&
        (!tag || c.tags.includes(tag)) &&
        (!q || [c.org, c.person, c.title, c.email, c.item, c.phone, c.met, c.traits, c.relation, c.address, c.expertise, c.nextText, ...c.tags, ...c.projects.map((p) => p.name), ...c.deals.map((d) => d.title)].some((v) => v.toLowerCase().includes(q)))
    );
    // '다음 연락'을 고르면 가까운 날짜부터
    return follow ? list.sort((a, b) => (a.nextAt ?? "").localeCompare(b.nextAt ?? "")) : list;
  }, [contacts, kind, tag, query, follow]);
  // 카드는 처음에 PAGE명만 그린다 (수백 명을 한 번에 그리면 화면이 무거워진다). 검색·필터·CSV·메일은 전체 대상
  const [limit, setLimit] = useState(PAGE);
  // 검색·필터를 바꿀 때만 처음으로 (저장해서 목록이 새로 와도 펼친 만큼 그대로)
  useOnChange(`${kind}|${tag}|${query}|${follow}`, () => setLimit(PAGE));
  const followCount = contacts.filter((c) => c.nextAt).length;
  const dueCount = contacts.filter((c) => c.nextAt && c.nextAt <= today).length;
  function openDeal(draft: DealDraft) {
    setOpen(null);
    setScreen("deals");
    setDealEdit(draft);
  }
  const count = (k: "all" | ContactKind) => contacts.filter((c) => k === "all" || c.kind === k).length;
  const selected = open && open !== "new" ? contacts.find((c) => c.key === open) ?? null : null;

  function exportCsv() {
    const head = ["구분", "관계", "기관·회사", "이름", "직책", "이메일", "연락처", "내선번호", "주소", "아이템", "전문분야", "수신거부", "만난 곳", "주요 특징", "함께한 프로젝트", "문의", "영업", "다음 연락", "태그", "최근 기록"];
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = shown.map((c) => [
      CONTACT_KIND_LABEL[c.kind], c.relation, c.org, c.person, c.title, c.email, c.phone, c.extension, c.address, c.item, c.expertise, c.unsubscribed ? "예" : "", c.met, c.traits,
      c.projects.map((p) => `${p.name}(${p.role === "manager" ? "담당" : p.oneOnOne ? `${p.booked}/${p.sessions}회` : p.groups.join(" ") || "그룹"}, ${period(p.from, p.until)})`).join(" / "),
      c.inquiries,
      c.deals.map((d) => `${d.title}(${DEAL_STAGE_LABEL[d.stage]}${d.amount != null ? `, ${won(d.amount)}` : ""})`).join(" / "),
      c.nextAt ? `${c.nextAt} ${c.nextText}`.trim() : "",
      c.tags.join(" "), c.events[0] ? `${shortDate(c.events[0].at)} ${c.events[0].text}` : "",
    ].map(cell).join(","));
    const blob = new Blob(["﻿" + [head.map(cell).join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `온에어플래닛-고객-${todayKst()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // 영업 보드에 걸린 건수 (놓친 건 빼고)
  const liveDeals = deals.filter((d) => d.stage !== "lost").length;

  return (
    <section aria-labelledby="contacts-heading" className="grid gap-3">
      {/* 제목은 화면 읽기용으로만 (탭 이름 '고객관리'가 이미 알려 준다) */}
      <h2 id="contacts-heading" className="sr-only">고객관리</h2>

      {screen === "deals" && (
        <>
          <button type="button" onClick={() => setScreen("contacts")} className="inline-flex min-h-10 w-fit items-center gap-1 rounded-xl bg-sky-0 px-3.5 text-sm font-bold text-planet-ink hover:bg-sky-1">
            <span aria-hidden="true">‹</span> 고객 목록으로
          </button>
          <DealBoard mentor={mentor} deals={deals} contacts={contacts} offers={offers} projects={projects} today={today} editing={dealEdit} onEdit={setDealEdit} onOpenContact={(key) => setOpen(key)} />
        </>
      )}

      {screen === "contacts" && (<>
      {dueCount > 0 && (
        <div>
          <button type="button" onClick={() => setFollow(true)} className="rounded-full bg-[#fdf0e6] px-3 py-1.5 text-xs font-bold text-[#9a4b14] hover:bg-[#fbe3cf]">
            오늘 연락할 고객 {dueCount}명 · 지난 날짜 포함 ›
          </button>
        </div>
      )}

      {/* 검색 (구분·다음 연락은 아래 '고객리스트' 메뉴, 영업 보드는 그 옆 버튼) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {tag && (
          <button type="button" onClick={() => setTag(null)} className="inline-flex min-h-9 w-fit items-center gap-1 rounded-full bg-planet-ink px-3 text-xs font-bold text-white" aria-label={`태그 ${tag} 해제`}>
            #{tag} <span aria-hidden="true">×</span>
          </button>
        )}
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이름·기관·특징·태그 검색" aria-label="고객 검색" className="min-h-10 min-w-0 flex-1 rounded-full border border-ink/15 bg-white px-3.5 text-sm outline-none focus:border-planet-ink" />
      </div>
      {kind !== "all" && tagsOpen && (
        <div className="rounded-2xl border border-ink/10 bg-white p-3">
          <p className="mb-2 text-xs font-bold text-mute">
            {CONTACT_KIND_LABEL[kind]} 태그 {tags.length}개 · 많이 쓴 순서 · 누르면 그 태그만 봅니다
          </p>
          {tags.length === 0 ? (
            <p className="text-xs text-mute">이 구분에는 아직 태그가 없습니다.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {(allTags ? tags : tags.slice(0, TAG_LIMIT)).map(([t, n]) => (
                <button key={t} type="button" onClick={() => setTag(tag === t ? null : t)} aria-pressed={tag === t} className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-xs font-bold ${tag === t ? "bg-planet-ink text-white" : "bg-sky-0 text-ink hover:bg-sky-1"}`}>
                  #{t} <span className="tabular-nums opacity-60">{n}</span>
                </button>
              ))}
              {tags.length > TAG_LIMIT && (
                <button type="button" onClick={() => setAllTags((v) => !v)} className="inline-flex min-h-8 items-center rounded-full border border-ink/15 px-3 text-xs font-bold text-planet-ink">
                  {allTags ? "접기" : `+ ${tags.length - TAG_LIMIT}개 더 보기`}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <CampaignTools
        mentor={mentor}
        contacts={shown}
        mailReady={mailReady}
        offers={offers}
        documents={documents}
        mentorOptions={mentorOptions}
        after={
          <>
          <PopMenu
            active={kind !== "all" || follow}
            menuLabel="고객리스트 고르기"
            width="sm:w-64"
            label={
              <>
                <span aria-hidden="true" className="hidden sm:inline">👥</span>
                {kind === "all" && !follow ? (
                  <>
                    {/* 휴대폰에서는 짧게 */}
                    <span className="sm:hidden">고객</span>
                    <span className="hidden sm:inline">고객리스트</span>
                  </>
                ) : (
                  <span>{kind === "all" ? "다음 연락" : CONTACT_KIND_LABEL[kind]}</span>
                )}
                {kind !== "all" && follow && <span className="hidden sm:inline">· 다음 연락</span>}
                <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[11px] leading-none tabular-nums">{shown.length}</span>
              </>
            }
          >
            {(close) => (
              <>
                {(["all", "pre", "company", "org"] as const).map((k) => (
                  <button key={k} type="button" role="menuitemradio" aria-checked={kind === k} onClick={() => { pickKind(k); close(); }} className={menuItem(kind === k)}>
                    <span className="flex-1 text-sm font-bold">{k === "all" ? "전체" : CONTACT_KIND_LABEL[k]}</span>
                    <span className="text-xs tabular-nums text-mute">{count(k)}명</span>
                  </button>
                ))}
                <div role="separator" className="my-1 h-px bg-ink/10" />
                <button type="button" role="menuitemcheckbox" aria-checked={follow} onClick={() => { setFollow((v) => !v); close(); }} className={menuItem(follow)}>
                  <span aria-hidden="true" className={`grid size-4 shrink-0 place-items-center rounded border text-[10px] ${follow ? "border-planet-ink bg-planet-ink text-white" : "border-ink/25"}`}>{follow ? "✓" : ""}</span>
                  <span className="flex-1 text-sm font-bold">다음 연락이 잡힌 고객만</span>
                  <span className="text-xs tabular-nums text-mute">{followCount}명</span>
                </button>
                <div role="separator" className="my-1 h-px bg-ink/10" />
                {/* 지금 보이는 목록(구분·검색 반영)을 엑셀용 파일로 */}
                <button type="button" role="menuitem" disabled={!shown.length} onClick={() => { exportCsv(); close(); }} className={`${menuItem(false)} disabled:opacity-50`}>
                  <span aria-hidden="true" className="grid size-4 shrink-0 place-items-center text-xs">⬇</span>
                  <span className="flex-1 text-sm font-bold">이 목록 CSV 내려받기</span>
                  <span className="text-xs tabular-nums text-mute">{shown.length}명</span>
                </button>
              </>
            )}
          </PopMenu>
          <button type="button" onClick={() => setScreen("deals")} className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-0 px-3 text-sm font-bold text-ink hover:bg-sky-1 sm:px-3.5">
            <span aria-hidden="true" className="hidden sm:inline">📊</span>
            <span className="sm:hidden">영업</span>
            <span className="hidden sm:inline">영업 보드</span>
            <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[11px] leading-none tabular-nums">{liveDeals}</span>
          </button>
          </>
        }
        actions={
          <>
            <button type="button" onClick={() => setOpen(open === "new" ? null : "new")} aria-expanded={open === "new"} className="inline-flex min-h-10 items-center rounded-xl bg-planet-ink px-3 text-xs font-bold text-white hover:brightness-110 sm:px-3.5">+&nbsp;<span className="hidden sm:inline">직접&nbsp;</span>추가</button>
          </>
        }
      />

      {open === "new" && (
        <div className="rounded-2xl border border-ink/10 bg-white p-4">
          <p className="text-sm font-black">고객 직접 추가</p>
          <ProfileForm mentor={mentor} onDone={() => setOpen(null)} />
        </div>
      )}

      {shown.length === 0 ? (
        <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm text-mute">{contacts.length ? "조건에 맞는 고객이 없습니다." : "아직 모인 고객이 없습니다. 프로젝트 명단이나 담당자를 등록하면 자동으로 들어옵니다."}</p>
      ) : (
        <div className="@container">
          <ul className="grid grid-cols-1 gap-2.5 min-[460px]:grid-cols-2 @min-[36rem]:grid-cols-3 @min-[49rem]:grid-cols-5">
            {shown.slice(0, limit).map((c) => (
              <li key={c.key} className="min-w-0">
                <ContactCard c={c} today={today} onOpen={() => setOpen(c.key)} />
              </li>
            ))}
          </ul>
          {shown.length > limit && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs text-mute tabular-nums">{shown.length}명 중 {limit}명</span>
              <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-4 text-xs font-bold hover:border-planet-ink">{Math.min(PAGE, shown.length - limit)}명 더 보기</button>
              <button type="button" onClick={() => setLimit(shown.length)} className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-bold text-planet-ink hover:underline">모두 보기</button>
            </div>
          )}
        </div>
      )}
      </>)}
      {selected && (
        <ContactDialog
          key={selected.key}
          mentor={mentor}
          c={selected}
          today={today}
          onClose={() => setOpen(null)}
          onNewDeal={() => openDeal({ prefill: { org: selected.org, contact: selected.email, stage: "lead" } })}
          onOpenDeal={(id) => openDeal({ id })}
        />
      )}
    </section>
  );
}

/** 프로젝트 참가자 카드와 같은 모양: 이름 · 구분 / 소속·아이템 / 함께한 프로젝트 칸 / 최근 기록 */
function ContactCard({ c, today, onOpen }: { c: Contact; today: string; onOpen: () => void }) {
  const org = contactOrg(c);
  const title = org || c.person;
  const follow = c.nextAt ? followTone(c.nextAt, today) : null;
  const liveDeal = c.deals.find((d) => d.stage !== "done" && d.stage !== "lost");
  const sub = org ? [c.person, c.title].filter(Boolean).join(" ") : c.title;
  const latest = c.events[0];
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`${title} 고객 상세`}
      className="flex min-h-33 w-full min-w-0 flex-col gap-1.5 rounded-xl border border-ink/10 bg-white p-2.5 text-left transition-colors hover:border-planet-ink focus-visible:outline-2 focus-visible:outline-planet-ink sm:p-3"
    >
      <span className="flex w-full flex-wrap items-baseline justify-between gap-x-1.5">
        <span className="min-w-0 wrap-anywhere text-sm font-black">{title}</span>
        <span className={`shrink-0 text-[11px] font-bold ${c.kind === "org" ? "text-[#4f30b8]" : "text-planet-ink"}`}>{CONTACT_KIND_SHORT[c.kind]}</span>
      </span>
      <span className="block w-full min-w-0 space-y-0.5 text-[11px] leading-snug">
        <span className="block truncate font-semibold text-ink">{sub || (org ? "" : c.kind === "org" ? "기관명 미등록" : "회사명 미등록")}</span>
        <span className="block truncate text-mute">{c.item || c.expertise || c.met || CONTACT_SOURCE_LABEL[c.sources[0]]}</span>
      </span>
      <span className="grid w-full grid-cols-2 gap-1">
        {c.projects.slice(0, 2).map((p) => (
          <span key={`${p.id}-${p.role}`} className={`flex min-w-0 flex-col items-center rounded-md bg-sky-1 px-1 py-1 text-[10px] font-bold leading-tight text-planet-ink ${c.projects.length === 1 ? "col-span-2" : ""}`}>
            <span className="w-full truncate text-center">{p.name}</span>
            <span className="w-full truncate text-center">{projectLine(p)}</span>
          </span>
        ))}
        {c.projects.length === 0 && (
          <span className="col-span-2 flex flex-col items-center rounded-md bg-sky-0 px-1 py-1 text-[10px] font-bold leading-tight text-mute">
            <span>{c.inquiries ? `문의 ${c.inquiries}건` : "함께한 프로젝트"}</span>
            <span>{c.inquiries ? "프로젝트 전" : "없음"}</span>
          </span>
        )}
      </span>
      {c.tags.length > 0 && <span className="block truncate text-[11px] font-bold text-planet-ink">{c.tags.map((t) => `#${t}`).join(" ")}</span>}
      {(follow || liveDeal) && (
        <span className="flex w-full min-w-0 flex-wrap gap-1">
          {follow && <span className={`truncate rounded-full px-1.5 py-0.5 text-[10px] font-bold ${follow.tone}`}>연락 {follow.label}</span>}
          {liveDeal && <span className={`max-w-full truncate rounded-full px-1.5 py-0.5 text-[10px] font-bold ${STAGE_TONE[liveDeal.stage]}`}>영업 {DEAL_STAGE_LABEL[liveDeal.stage]}</span>}
        </span>
      )}
      <span className="mt-auto block truncate text-[11px] text-mute">{latest ? `${shortDate(latest.at).slice(5)} ${latest.text}` : `처음 ${shortDate(c.firstSeen)}`}</span>
    </button>
  );
}

/** 고객 상세: 참가자 상세와 같은 대화 상자 */
function ContactDialog({ mentor, c, today, onClose, onNewDeal, onOpenDeal }: { mentor: string; c: Contact; today: string; onClose: () => void; onNewDeal: () => void; onOpenDeal: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const org = contactOrg(c);
  const title = org || c.person;
  return (
    <dialog ref={dialog} onClose={onClose} aria-label={`${title} 고객 상세`} className="m-auto max-h-[calc(100dvh-2rem)] w-[min(60rem,calc(100%-1.5rem))] max-w-none overflow-y-auto rounded-3xl border border-ink/10 bg-white p-0 text-ink shadow-xl backdrop:bg-ink/45">
      <header className="holo holo-dots flex items-start justify-between gap-3 rounded-t-[inherit] border-b border-ink/10 px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="text-xs font-bold text-planet-ink">{CONTACT_KIND_LABEL[c.kind]}{c.tags.length ? ` · ${c.tags.map((t) => `#${t}`).join(" ")}` : ""}</p>
          <h3 className="mt-1 text-xl font-black wrap-anywhere">
            {title}
            {org && c.person && <span className="ml-2 text-base font-bold text-mute">{c.person}{c.title && ` ${c.title}`}</span>}
          </h3>
        </div>
        <button type="button" onClick={() => dialog.current?.close()} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink">닫기</button>
      </header>
      <ContactDetail mentor={mentor} c={c} today={today} onNewDeal={onNewDeal} onOpenDeal={onOpenDeal} />
    </dialog>
  );
}

function ContactDetail({ mentor, c, today, onNewDeal, onOpenDeal }: { mentor: string; c: Contact; today: string; onNewDeal: () => void; onOpenDeal: (id: string) => void }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="grid gap-4 border-t border-ink/10 p-3.5 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="min-w-0 space-y-3">
        {editing ? (
          <ProfileForm mentor={mentor} contact={c} onDone={() => setEditing(false)} />
        ) : (
          <>
            <dl className="grid gap-2 text-sm">
              <Row label="이메일">
                <a href={`mailto:${c.email}`} className="font-bold text-planet-ink wrap-anywhere">{c.email}</a>
                {c.oldEmails.length > 0 && <span className="mt-0.5 block text-xs text-mute wrap-anywhere">예전 주소: {c.oldEmails.join(", ")}</span>}
              </Row>
              <Row label="휴대폰">
                {c.phone ? <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b>{c.phone}</b><PhoneLinks phone={c.phone} name={c.person || c.org} /></span> : <span className="text-mute">미등록</span>}
              </Row>
              {c.extension && <Row label="내선번호"><a href={`tel:${c.extension.replace(/[^+\d]/g, "")}`} className="font-bold text-planet-ink">{c.extension}</a></Row>}
              {c.address && <Row label="주소">{c.address}</Row>}
              {c.item && <Row label="아이템·분야">{c.item}</Row>}
              {c.expertise && <Row label="전문분야">{c.expertise}</Row>}
              {c.unsubscribed && <Row label="메일"><span className="font-bold text-[#9a3030]">수신거부 · 고객 메일을 보내지 않습니다</span></Row>}
              <Row label="관계">{c.relation || <span className="text-mute">멘티, 선배기업, 투자사, 협력사 등 어떤 관계인지 적어 두세요</span>}</Row>
              <Row label="만난 곳">{c.met || <span className="text-mute">아직 적지 않았습니다 · 자동 출처: {c.sources.map((s) => CONTACT_SOURCE_LABEL[s]).join(", ")}</span>}</Row>
              <Row label="주요 특징">{c.traits ? <span className="whitespace-pre-wrap">{c.traits}</span> : <span className="text-mute">사람·기관의 성향, 관심사, 의사결정 방식 등을 적어 두세요</span>}</Row>
            </dl>
            {c.projects.length > 0 && (
              <div>
                <p className="text-xs font-black text-mute">함께한 프로젝트</p>
                <ul className="mt-1.5 grid gap-1.5">
                  {c.projects.map((p) => (
                    <li key={`${p.id}-${p.role}`} className="rounded-xl bg-sky-0 px-3 py-2 text-sm">
                      <b>{p.name}</b> <span className="text-mute">· {p.role === "manager" ? "기관 담당자" : [p.oneOnOne && `신청 ${p.booked}/${p.sessions}회 · 완료 ${p.done}회`, p.groups.length && `그룹 ${p.groups.join(", ")}`].filter(Boolean).join(" · ") || "그룹 신청 취소"}</span>
                      <span className="block text-xs text-mute">{period(p.from, p.until)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <p className="flex items-center justify-between gap-2 text-xs font-black text-mute">
                영업
                <button type="button" onClick={onNewDeal} className="text-xs font-bold text-planet-ink hover:underline">+ 영업 카드 만들기</button>
              </p>
              {c.deals.length === 0 ? (
                <p className="mt-1 text-xs text-mute">{c.kind === "org" ? "이 기관과 진행 중인 영업이 없습니다." : "영업 카드가 없습니다."}</p>
              ) : (
                <ul className="mt-1.5 grid gap-1.5">
                  {c.deals.map((d) => (
                    <li key={d.id}>
                      <button type="button" onClick={() => onOpenDeal(d.id)} className="flex w-full items-center gap-2 rounded-xl border border-ink/10 px-3 py-2 text-left text-sm hover:border-planet-ink">
                        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${STAGE_TONE[d.stage]}`}>{DEAL_STAGE_LABEL[d.stage]}</span>
                        <b className="min-w-0 flex-1 truncate">{d.title}</b>
                        {d.amount != null && <span className="shrink-0 text-xs font-bold tabular-nums text-mute">{won(d.amount)}</span>}
                        <span aria-hidden="true" className="text-mute">›</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setEditing(true)} className="rounded-full bg-planet-ink px-3.5 py-1.5 text-xs font-bold text-white hover:brightness-110">정보 수정</button>
            </div>
          </>
        )}
      </div>
      {/* 오른쪽: 다음에 할 일(다음 연락)을 지난 기록 위에 */}
      <div className="min-w-0 space-y-3">
        <FollowUpBox key={`${c.key}-${c.nextAt}-${c.nextText}`} mentor={mentor} c={c} today={today} />
        <Timeline mentor={mentor} c={c} />
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
      <dt className="pt-0.5 text-xs font-bold text-mute">{label}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </div>
  );
}

/** 기록: 자동 기록(참여·예약·진행·문의)과 멘토가 남긴 기록을 날짜순으로 */
function Timeline({ mentor, c }: { mentor: string; c: Contact }) {
  const [state, action, pending] = useActionState(addContactLog, {});
  const [, start] = useTransition();
  const [text, setText] = useState("");
  useOnChange(state, (r) => { if (r.ok) setText(""); });
  return (
    <div className="min-w-0">
      <p className="text-xs font-black text-mute">기록</p>
      <form
        className="mt-1.5 grid gap-1.5 rounded-xl bg-sky-0 p-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          start(() => action(data));
        }}
      >
        <Hidden mentor={mentor} c={c} />
        <div className="flex flex-wrap gap-1.5">
          <input name="at" type="date" defaultValue={todayKst()} required aria-label="기록 날짜" className="min-h-9 rounded-lg border border-ink/15 bg-white px-2 text-sm" />
          <input name="text" value={text} onChange={(e) => setText(e.target.value)} required maxLength={1000} placeholder="미팅·통화 내용, 소개받은 곳, 성과 등" aria-label="기록 내용" className="order-first min-h-10 min-w-0 flex-1 basis-full rounded-lg sm:order-none sm:min-h-9 sm:basis-0 border border-ink/15 bg-white px-3 text-sm outline-none focus:border-planet-ink" />
          <button type="submit" disabled={pending || !text.trim()} className="min-h-10 flex-1 rounded-lg bg-planet-ink px-3 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 sm:min-h-9 sm:flex-none">{pending ? "저장 중…" : "기록 남기기"}</button>
        </div>
        {state.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</p>}
      </form>
      {c.events.length === 0 ? (
        <p className="mt-2 text-sm text-mute">아직 기록이 없습니다.</p>
      ) : (
        <ol className="mt-2 grid gap-0 border-l-2 border-ink/10 pl-3">
          {c.events.map((e, i) => (
            <li key={`${e.at}-${i}`} className="relative py-1.5 text-sm">
              <span aria-hidden="true" className={`absolute -left-[1.06rem] top-3 size-2 rounded-full ${e.kind === "log" ? "bg-planet-ink" : "bg-ink/25"}`} />
              <span className="mr-2 font-mono text-xs tabular-nums text-mute">{shortDate(e.at)}</span>
              <span className={e.kind === "log" ? "font-semibold" : "text-ink/75"}>{e.text}</span>
              {e.kind === "auto" && <span className="ml-1.5 text-[10px] font-bold text-mute">자동</span>}
              {e.kind === "log" && e.logId && (
                <PendingButton action={deleteContactLog} formClassName="inline" inputs={<Hidden mentor={mentor} c={c} />} fields={{ log: e.logId }} confirm="이 기록을 지울까요?" pendingText="지우는 중…" className="ml-1.5 text-[10px] font-bold text-mute hover:text-[#b33d3d]">지우기</PendingButton>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function ProfileForm({ mentor, contact, onDone }: { mentor: string; contact?: Contact; onDone: () => void }) {
  const [state, action, pending] = useActionState(saveContact, {});
  const [kind, setKind] = useState<ContactKind>(contact?.kind ?? "company");
  const [org, setOrg] = useState(contact?.org ?? "");
  const [noOrg, setNoOrg] = useState(contact?.kind === "pre" && !contact.org);
  const [email, setEmail] = useState(contact?.email ?? "");
  const moving = Boolean(contact) && email.trim().toLowerCase() !== contact!.email.toLowerCase();
  const [, start] = useTransition();
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form
      className="mt-2 grid gap-2.5 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
    >
      <input type="hidden" name="mentor" value={mentor} />
      <label className="text-xs font-bold">이름<input name="person" defaultValue={contact?.person} maxLength={60} className={input} /></label>
      <label className="text-xs font-bold">직책<input name="title" defaultValue={contact?.title} maxLength={30} placeholder="예: 팀장, 대표" className={input} /></label>
      <label className="text-xs font-bold">
        이메일 *<input name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} className={input} />
        {contact && <input type="hidden" name="original_email" value={contact.email} />}
        {moving && <span className="mt-1 block text-[11px] font-normal leading-relaxed text-[#865510]">예전 주소({contact!.email})로 모인 명단·예약·문의 기록도 이 고객으로 이어집니다. 고객 메일은 새 주소로 갑니다. 프로젝트 명단·예약에 적힌 주소(일정 안내 메일)는 그대로라, 필요하면 그쪽도 고쳐 주세요.</span>}
      </label>
      <label className="text-xs font-bold">연락처<input name="phone" defaultValue={contact?.phone} maxLength={30} className={input} /></label>
      {/* 구분과 회사명을 한 줄에: 예비창업은 '회사명 없음'을 고르면 '예비창업'으로 보인다 */}
      <div className="sm:col-span-2">
        <p className="text-xs font-bold">구분 · 기관·회사명</p>
        <div className="mt-1 flex flex-wrap gap-1.5 sm:flex-nowrap">
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as ContactKind)} aria-label="구분" className={`${field} shrink-0`}>
            <option value="pre">예비창업</option>
            <option value="company">기업</option>
            <option value="org">기관(운영사)</option>
          </select>
          <input
            name="org"
            value={kind === "pre" && noOrg ? "" : org}
            onChange={(e) => setOrg(e.target.value)}
            disabled={kind === "pre" && noOrg}
            maxLength={120}
            aria-label="기관·회사명"
            placeholder={kind === "pre" && noOrg ? "‘예비창업’으로 표시됩니다" : kind === "org" ? "기관명" : "회사명"}
            className={`${field} flex-1 disabled:bg-sky-1 disabled:text-mute`}
          />
        </div>
        {kind === "pre" && (
          <label className="mt-1.5 flex items-center gap-2 text-xs font-bold">
            <input type="checkbox" name="noOrg" checked={noOrg} onChange={(e) => setNoOrg(e.target.checked)} className="size-4 accent-planet-ink" />
            회사명 없음 (아직 회사를 세우지 않았어요)
          </label>
        )}
      </div>
      <label className="text-xs font-bold">아이템·사업 분야<input name="item" defaultValue={contact?.item} maxLength={120} className={input} /></label>
      <label className="text-xs font-bold">내선번호<input name="extension" defaultValue={contact?.extension} maxLength={20} placeholder="예: 02-000-0000 (내선 123)" className={input} /></label>
      <label className="text-xs font-bold sm:col-span-2">주소<input name="address" defaultValue={contact?.address} maxLength={200} placeholder="명함에 있는 회사·기관 주소" className={input} /></label>
      <label className="text-xs font-bold sm:col-span-2">전문분야·전문성<input name="expertise" defaultValue={contact?.expertise} maxLength={300} placeholder="예: 창업 지원사업 운영, 투자 심사, 콘텐츠 산업" className={input} /></label>
      <label className="text-xs font-bold">태그 (쉼표로 구분)<input name="tags" defaultValue={contact?.tags.join(", ")} placeholder="예: IR, 예비창업, 관악" className={input} /></label>
      <label className="text-xs font-bold sm:col-span-2">관계 메모<input name="relation" defaultValue={contact?.relation} maxLength={100} placeholder="예: 멘티, 선배기업, 투자사, 협력사, 강연 연사" className={input} /></label>
      <label className="text-xs font-bold sm:col-span-2">만난 곳<input name="met" defaultValue={contact?.met} maxLength={200} placeholder="예: 관악중소벤처진흥원 IR 컨설팅 프로그램, ○○ 데모데이 소개" className={input} /></label>
      <label className="flex items-center gap-2 text-xs font-bold sm:col-span-2">
        <input type="checkbox" name="unsubscribed" defaultChecked={contact?.unsubscribed} className="size-4 accent-planet-ink" />
        안내·홍보 메일 수신거부 (체크하면 웹진·제안서 등 고객 메일에서 빠집니다)
      </label>
      <label className="text-xs font-bold sm:col-span-2">주요 특징 (사람·기관)<textarea name="traits" defaultValue={contact?.traits} maxLength={2000} rows={3} placeholder="예: 숫자 근거를 중시함, 의사결정은 팀장 → 원장 순, 연말 예산 집행 시기에 사업 공고" className={input} /></label>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">{pending ? "저장 중…" : "저장"}</button>
        <button type="button" onClick={onDone} className="rounded-full px-3 py-2 text-xs font-bold text-mute hover:text-ink">취소</button>
        {state.error && <span role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</span>}
        {contact?.id && (
          <button
            type="submit"
            formAction={deleteContact}
            formNoValidate
            name="id"
            value={contact.id}
            onClick={(e) => {
              if (!window.confirm(contact.sources.includes("manual") ? "이 고객을 목록에서 지울까요? 남긴 기록도 함께 지워집니다." : "직접 적은 만난 곳·특징·태그·기록을 모두 지울까요?\n자동으로 모인 정보와 자동 기록은 그대로 남습니다.")) e.preventDefault();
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
