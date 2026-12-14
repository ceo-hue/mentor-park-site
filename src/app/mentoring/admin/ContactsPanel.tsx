"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useOnChange } from "../useOnChange";
import { CONTACT_KIND_LABEL, CONTACT_KIND_SHORT, CONTACT_SOURCE_LABEL, contactOrg, shortDate, type Contact, type ContactKind, type ContactProject } from "@/lib/mentoring/contacts";
import { DEAL_STAGES, DEAL_STAGE_LABEL, won, type Deal, type DealStage } from "@/lib/mentoring/deals";
import { addContactLog, deleteContact, deleteContactLog, saveContact, tagContacts } from "./contact-actions";
import { CampaignTools } from "./CampaignTools";
import { EnvelopeIcon, MailToggle } from "./MailToggle";
import { CenterDialog, KeptDialog } from "./CenterDialog";
import { CAMPAIGN_KINDS, MAX_CAMPAIGN_RECIPIENTS, type CampaignKind } from "@/lib/mentoring/campaign";
import { PendingButton } from "./PendingButton";
import { ContactHidden as Hidden, FollowUpBox, followTone } from "./ContactBits";
import { DealBoard, type DealDraft, type ProjectLite } from "./DealBoard";
import type { Offer } from "@/lib/mentoring/offer";
import type { MentorDocument } from "@/lib/mentoring/documents";
import { PhoneLinks } from "./PhoneLinks";

/** 목록을 한 번에 그리는 수 */
const PAGE = 50;

const field = "min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";
const input = `mt-1 w-full ${field}`;
const todayKst = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const period = (from: string, until: string | null) => `${shortDate(from)} ~ ${until ? shortDate(until) : "진행 중"}`;
const STAGE_TONE = Object.fromEntries(DEAL_STAGES.map((s) => [s.stage, s.tone])) as Record<DealStage, string>;
/** 프로젝트 칸 아래 줄: 담당 · 1:1 회차 진행 · 그룹 */
const projectLine = (p: ContactProject) =>
  p.role === "manager" ? "담당" : p.oneOnOne ? `${p.done}/${p.sessions}회 완료${p.groups.length ? ` · ${p.groups.join(", ")}` : ""}` : p.groups.join(", ") || "그룹 신청 취소";

/** 왼쪽 묶음 메뉴. 고객 탭: 할 일 · 관계 · 구분 · 전체 / 영업 탭: 영업 보드 · 단계별 고객 · 영업 고객 */
type Segment = "picked" | "board" | "due" | "follow" | "active" | "managers" | "past" | "deals" | "inquiry" | `deal:${DealStage}` | ContactKind | "all";
type Tab = "contacts" | "deals";
type SegmentGroup = { section: string; items: { key: Segment; label: string; test: (c: Contact, today: string) => boolean }[] };
type Sort = "recent" | "name" | "next";
/** 목록 묶어 보기: 프로젝트별(첫 프로젝트 기준) · 구분별 */
type GroupBy = "none" | "project" | "kind";
type Section = { key: string; label: string; note: string; people: Contact[] };
/** 여러 태그: 하나라도 있으면(any) · 모두 있어야(all) */
type TagMode = "any" | "all";
const tagMatch = (c: Contact, sel: string[], mode: TagMode) => !sel.length || (mode === "all" ? sel.every((t) => c.tags.includes(t)) : sel.some((t) => c.tags.includes(t)));
const isLiveDeal = (d: { stage: DealStage }) => d.stage !== "done" && d.stage !== "lost";
const activeIn = (c: Contact) => c.projects.some((p) => p.role === "participant" && p.status === "active");
/** 고객 탭 메뉴 */
const CONTACT_SEGMENTS: SegmentGroup[] = [
  { section: "할 일", items: [
    { key: "due", label: "오늘 연락", test: (c, today) => !!c.nextAt && c.nextAt <= today },
    { key: "follow", label: "연락 예정", test: (c) => !!c.nextAt },
  ] },
  { section: "관계", items: [
    { key: "active", label: "진행 중 참가자", test: activeIn },
    { key: "managers", label: "기관 담당자", test: (c) => c.projects.some((p) => p.role === "manager") },
    { key: "past", label: "지난 참가자", test: (c) => !activeIn(c) && c.projects.some((p) => p.role === "participant") },
  ] },
  { section: "구분", items: (["org", "company", "pre"] as const).map((k) => ({ key: k, label: CONTACT_KIND_LABEL[k], test: (c: Contact) => c.kind === k })) },
  { section: "전체", items: [{ key: "all", label: "모든 고객", test: () => true }] },
];
/** 영업 탭 메뉴: 영업 보드(맨 위 따로) 아래, 단계마다 그 단계 영업이 있는 고객 */
const SALES_SEGMENTS: SegmentGroup[] = [
  { section: "단계별 고객", items: DEAL_STAGES.map((s) => ({ key: `deal:${s.stage}` as const, label: `${s.label} 단계`, test: (c: Contact) => c.deals.some((d) => d.stage === s.stage) })) },
  { section: "영업 고객", items: [
    { key: "deals", label: "영업 중 고객", test: (c) => c.deals.some(isLiveDeal) },
    { key: "inquiry", label: "문의한 고객", test: (c) => c.inquiries > 0 },
  ] },
];
const SEGMENTS = [...CONTACT_SEGMENTS, ...SALES_SEGMENTS];
const tabOf = (k: Segment): Tab => (k === "board" || SALES_SEGMENTS.some((g) => g.items.some((i) => i.key === k)) ? "deals" : "contacts");
const SEGMENT_LABEL = Object.fromEntries(SEGMENTS.flatMap((g) => g.items.map((i) => [i.key, i.label]))) as Record<Segment, string>;
SEGMENT_LABEL.picked = "고른 고객";
SEGMENT_LABEL.board = "영업 보드";
/** 연·월·일: 올해면 월.일만 */
const dayLabel = (iso: string, today: string) => {
  const d = shortDate(iso);
  return d.startsWith(today.slice(0, 4)) ? d.slice(5) : d.slice(2);
};

/** 넓은 화면(xl, 1280px 이상)인지: 넓으면 상세를 목록 오른쪽 패널에, 좁으면 대화 상자로 연다 */
const WIDE = "(min-width: 1280px)";
function useWide() {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}
/** 오른쪽 패널 상자: 머리 아래로 붙어 따라오고, 길면 안에서 넘긴다 */
const SIDE_BOX = "order-first min-w-0 xl:sticky xl:top-24 xl:order-last xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto xl:rounded-2xl";

/** 멘토 관리 · 고객: 왼쪽 묶음 → 한 줄 목록 → 봉투로 고르기 → 아래 선택 막대에서 메일 쓰기 */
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
  const [dealEdit, setDealEdit] = useState<DealDraft | null>(null);
  // 왼쪽 탭(고객 | 영업)은 고른 메뉴에서 정해진다. 영업 보드도 영업 탭의 메뉴 하나
  const [segment, setSegment] = useState<Segment>(initialView === "deals" ? "board" : "all");
  const [sort, setSort] = useState<Sort>("recent");
  // 태그로 좁히기: 여러 개를 고르고, '하나라도 있음' 또는 '모두 있음'
  const [tagSel, setTagSel] = useState<string[]>([]);
  const [tagMode, setTagMode] = useState<TagMode>("any");
  const [tagOpen, setTagOpen] = useState(false);
  const [bulkTag, setBulkTag] = useState(false);
  const tag = tagSel.length ? `${tagMode}:${tagSel.join(",")}` : null;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(() => (initialContact ? contacts.find((c) => c.email.toLowerCase() === initialContact.toLowerCase())?.key ?? null : null)); // 상세를 연 고객 key, 또는 "new"
  // 메일 받을 사람 (이메일). 묶음을 옮겨도 남는다
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [composing, setComposing] = useState<CampaignKind | null>(null);
  // 메일 쓰기: 먼저 가운데 창에서 종류를 고르고(choosing), 확인을 누르면 가운데 메일 창(mailOpen)이 열린다
  const [choosing, setChoosing] = useState(false);
  const [mailOpen, setMailOpen] = useState(false);
  const listTop = useRef<HTMLDivElement>(null);

  // 고른 고객 묶음은 한 명이라도 있을 때만
  const seg: Segment = segment === "picked" && picked.size === 0 ? "all" : segment;
  const screen: Tab = tabOf(seg);
  // 오른쪽: 영업 보드를 골랐으면 보드, 아니면 고객 목록
  const showBoard = seg === "board";
  const counts = useMemo(() => {
    const n: Partial<Record<Segment, number>> = {};
    for (const g of SEGMENTS) for (const it of g.items) n[it.key] = contacts.filter((c) => it.test(c, today)).length;
    return n;
  }, [contacts, today]);
  const inSegment = useMemo(() => {
    if (seg === "picked") return contacts.filter((c) => picked.has(c.email));
    if (seg === "board") return [];
    const test = SEGMENTS.flatMap((g) => g.items).find((i) => i.key === seg)!.test;
    return contacts.filter((c) => test(c, today));
  }, [contacts, seg, picked, today]);
  // 이 묶음의 태그, 많이 쓴 순서로
  const tags = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of inSegment) for (const t of c.tags) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
  }, [inSegment]);

  // 검색까지 거른 목록 (태그는 아직): 태그 창의 '맞는 고객' 미리보기도 여기서 센다
  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    // '#IR'처럼 #로 시작하면 태그에서만 찾는다
    if (q.startsWith("#")) {
      const t = q.slice(1).trim();
      return inSegment.filter((c) => !t || c.tags.some((x) => x.toLowerCase().includes(t)));
    }
    return inSegment.filter((c) => !q || [c.org, c.person, c.title, c.email, c.item, c.phone, c.met, c.traits, c.relation, c.address, c.expertise, c.nextText, ...c.tags, ...c.projects.map((p) => p.name), ...c.deals.map((d) => d.title)].some((v) => v.toLowerCase().includes(q)));
  }, [inSegment, query]);
  const shown = useMemo(() => {
    const list = searched.filter((c) => tagMatch(c, tagSel, tagMode));
    if (sort === "name") return list.sort((a, b) => (a.person || a.org).localeCompare(b.person || b.org, "ko"));
    // 다음 연락: 가까운 날짜부터, 날짜 없는 고객은 뒤로
    if (sort === "next") return list.sort((a, b) => (a.nextAt ?? "9999").localeCompare(b.nextAt ?? "9999"));
    return list; // 이미 최근 활동 순
  }, [searched, tagSel, tagMode, sort]);
  // 목록은 처음에 PAGE명만 그린다. 검색·고르기·CSV는 전체 대상
  const [limit, setLimit] = useState(PAGE);
  // 묶어 보기: 묶음마다 펼침(직접 고친 것만)과 보여 줄 수
  const [groupBy, setGroupBy] = useState<GroupBy>("none");
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const [groupLimits, setGroupLimits] = useState<Record<string, number>>({});
  useOnChange(`${seg}|${tag}|${query}|${sort}|${groupBy}`, () => { setLimit(PAGE); setGroupLimits({}); });
  const sections = useMemo<Section[] | null>(() => {
    if (groupBy === "none") return null;
    const m = new Map<string, Section>();
    for (const c of shown) {
      const p = c.projects[0];
      const key = groupBy === "kind" ? `k:${c.kind}` : p ? `p:${p.id}` : "p:none";
      let sec = m.get(key);
      if (!sec) {
        sec = groupBy === "kind"
          ? { key, label: CONTACT_KIND_LABEL[c.kind], note: "", people: [] }
          : { key, label: p ? p.name : "프로젝트 없음", note: p ? (p.status === "active" ? "진행 중" : "완료") : "", people: [] };
        m.set(key, sec);
      }
      sec.people.push(c);
    }
    const order = (x: Section) => groupBy === "kind" ? ["k:org", "k:company", "k:pre"].indexOf(x.key) : x.key === "p:none" ? 2 : x.note === "진행 중" ? 0 : 1;
    // 같은 순서 안에서는 목록 순서(정렬 기준)대로 처음 나온 묶음부터
    return [...m.values()].map((x, i) => ({ x, i })).sort((a, b) => order(a.x) - order(b.x) || a.i - b.i).map(({ x }) => x);
  }, [shown, groupBy]);
  // 묶음은 처음에 모두 접어 둔다 (묶음이 하나뿐이면 펼친다)
  const isOpen = (sec: Section) => folds[sec.key] ?? sections?.length === 1;

  function pickSegment(k: Segment) {
    setSegment(k);
    setTagSel([]);
    // 할 일 묶음은 날짜 순서가 자연스럽다
    setSort(k === "due" || k === "follow" ? "next" : "recent");
  }
  function openDeal(draft: DealDraft) {
    setOpen(null);
    pickSegment("board");
    setDealEdit(draft);
  }
  const selected = open && open !== "new" ? contacts.find((c) => c.key === open) ?? null : null;
  // 넓은 화면의 고객 목록에서는 상세가 오른쪽 패널에 열린다 (영업 보드에서 누르면 대화 상자)
  const wide = useWide();
  const inPanel = wide && !showBoard && selected ? selected : null;
  // Esc로 패널 닫기
  useEffect(() => {
    if (!inPanel) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) setOpen(null); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [inPanel]);

  // ── 봉투로 고르기 ──
  const pickable = shown.filter((c) => !c.unsubscribed);
  const pickedHere = pickable.filter((c) => picked.has(c.email)).length;
  const allHere = pickable.length > 0 && (pickedHere === pickable.length || picked.size >= MAX_CAMPAIGN_RECIPIENTS && pickedHere > 0);
  function toggle(email: string) {
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(email)) n.delete(email);
      else n.add(email);
      return n;
    });
  }
  /** 이 사람들을 모두 골랐는지 (한 번에 보낼 수 있는 수를 채웠으면 고른 것으로) */
  const allIn = (list: Contact[]) => {
    const ok = list.filter((c) => !c.unsubscribed);
    const n = ok.filter((c) => picked.has(c.email)).length;
    return { n, ok: ok.length, all: ok.length > 0 && (n === ok.length || (picked.size >= MAX_CAMPAIGN_RECIPIENTS && n > 0)) };
  };
  /** 모두 고르기 / 풀기: 고를 때는 한 번에 보낼 수 있는 만큼만 (목록 순서대로) */
  function pickAll(list: Contact[]) {
    const ok = list.filter((c) => !c.unsubscribed);
    if (allIn(list).all) return setPicked((p) => new Set([...p].filter((e) => !ok.some((c) => c.email === e))));
    setPicked((p) => {
      const n = new Set(p);
      for (const c of ok) {
        if (n.size >= MAX_CAMPAIGN_RECIPIENTS) break;
        n.add(c.email);
      }
      return n;
    });
  }
  const toggleAll = () => pickAll(shown);
  // 다음 묶음: 지금 고른 사람 다음부터 다시 최대 수만큼
  const lastPicked = pickable.reduce((at, c, i) => (picked.has(c.email) ? i : at), -1);
  const rest = lastPicked >= 0 ? pickable.length - lastPicked - 1 : 0;
  const capped = picked.size >= MAX_CAMPAIGN_RECIPIENTS && rest > 0;
  function nextBatch() {
    setPicked(new Set(pickable.slice(lastPicked + 1, lastPicked + 1 + MAX_CAMPAIGN_RECIPIENTS).map((c) => c.email)));
  }
  const chosen = useMemo(() => contacts.filter((c) => picked.has(c.email)), [contacts, picked]);
  function showPicked() {
    setSegment("picked");
    setTagSel([]);
    setQuery("");
    listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function exportCsv(list: Contact[]) {
    const head = ["구분", "관계", "기관·회사", "이름", "직책", "이메일", "연락처", "내선번호", "주소", "아이템", "전문분야", "수신거부", "만난 곳", "주요 특징", "함께한 프로젝트", "문의", "영업", "다음 연락", "태그", "최근 기록"];
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = list.map((c) => [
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
  const meta = CAMPAIGN_KINDS.find((k) => k.kind === composing);

  return (
    <section aria-labelledby="contacts-heading" className="grid gap-3">
      {/* 제목은 화면 읽기용으로만 (탭 이름 '고객관리'가 이미 알려 준다) */}
      <h2 id="contacts-heading" className="sr-only">고객관리</h2>

      {/* 왼쪽 상자: 직접 추가 · [고객 | 영업] 탭 · 그 탭의 메뉴. 오른쪽은 고른 메뉴에 따라 고객 목록 또는 영업 보드 */}
      <div className="min-w-0 sm:grid sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-start sm:gap-5">
        <aside aria-label="고객관리 메뉴" className="mb-3 min-w-0 sm:sticky sm:top-24 sm:mb-0 sm:rounded-2xl sm:border sm:border-ink/10 sm:bg-white sm:p-2">
          <div className="flex gap-1.5 sm:flex-col">
            <button type="button" onClick={() => setOpen(open === "new" ? null : "new")} aria-expanded={open === "new"} className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-planet-ink px-3 text-sm font-bold text-white hover:brightness-110">+&nbsp;<span className="hidden sm:inline">직접&nbsp;</span>추가</button>
            <div role="group" aria-label="고객관리 보기" className="grid min-w-0 flex-1 grid-cols-2 gap-1 rounded-xl bg-ink/[0.05] p-1">
              {([["contacts", "고객", contacts.length, "all"], ["deals", "영업", liveDeals, "board"]] as const).map(([k, label, n, first]) => (
                <button key={k} type="button" aria-pressed={screen === k} onClick={() => { if (screen !== k) pickSegment(first); }} className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-bold transition-colors ${screen === k ? "bg-white text-planet-ink shadow-sm" : "text-ink/60 hover:text-ink"}`}>
                  {label}
                  <span className={`text-[11px] tabular-nums ${screen === k ? "text-planet-ink/70" : "text-mute"}`}>{n}</span>
                </button>
              ))}
            </div>
          </div>
          <SegmentMenu tab={screen} value={seg} counts={counts} picked={picked.size} boardCount={liveDeals} onPick={pickSegment} />
        </aside>

        <div className="grid min-w-0 gap-3">
        {open === "new" && (
          <div className="rounded-2xl border border-ink/10 bg-white p-4">
            <p className="text-sm font-black">고객 직접 추가</p>
            <ProfileForm mentor={mentor} onDone={() => setOpen(null)} />
          </div>
        )}

        {showBoard ? (
          <DealBoard mentor={mentor} deals={deals} contacts={contacts} offers={offers} projects={projects} today={today} editing={dealEdit} onEdit={setDealEdit} onOpenContact={(key) => setOpen(key)} />
        ) : (
        <div className={`min-w-0 ${inPanel ? "grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:items-start" : ""}`}>
          <div ref={listTop} className="@container min-w-0 scroll-mt-24">
            <div className="rounded-2xl border border-ink/10 bg-white">
              {/* 목록 머리: 모두 고르기 · 이 묶음 · 태그 · 정렬 · CSV */}
              <div className="relative flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-ink/10 px-2 py-2 sm:px-3">
                <MailToggle all label={allHere ? "이 목록 고르기 풀기" : `이 목록 모두 고르기 (한 번에 ${MAX_CAMPAIGN_RECIPIENTS}명까지)`} checked={allHere} mixed={!allHere && pickedHere > 0} onChange={toggleAll} className={pickable.length ? "relative" : "pointer-events-none relative opacity-40"} />
                <p className="min-w-0 text-sm font-black">
                  {SEGMENT_LABEL[seg]} <span className="tabular-nums text-mute">{shown.length}명</span>
                  {pickedHere > 0 && <span className="text-xs font-bold text-planet-ink"> · {pickedHere}명 고름</span>}
                </p>
                {tagSel.length > 0 && (
                  <span className="flex min-w-0 flex-wrap items-center gap-1">
                    {tagSel.length > 1 && <span className="text-[11px] font-bold text-mute">{tagMode === "all" ? "모두 있음" : "하나라도"}</span>}
                    {tagSel.map((t) => (
                      <button key={t} type="button" onClick={() => setTagSel((x) => x.filter((y) => y !== t))} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-planet-ink px-2.5 text-xs font-bold text-white" aria-label={`태그 ${t} 빼기`}>
                        #{t} <span aria-hidden="true">×</span>
                      </button>
                    ))}
                  </span>
                )}
                <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
                  <label className="sr-only" htmlFor="contact-sort">정렬</label>
                  <select id="contact-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="min-h-10 rounded-xl border border-ink/15 bg-white px-2 text-xs font-bold outline-none focus:border-planet-ink">
                    <option value="recent">최근 활동순</option>
                    <option value="name">이름순</option>
                    <option value="next">다음 연락순</option>
                  </select>
                  <label className="sr-only" htmlFor="contact-group">묶어 보기</label>
                  <select id="contact-group" value={groupBy} onChange={(e) => { setGroupBy(e.target.value as GroupBy); setFolds({}); }} className={`min-h-10 rounded-xl border px-2 text-xs font-bold outline-none focus:border-planet-ink ${groupBy === "none" ? "border-ink/15 bg-white" : "border-planet-ink/30 bg-sky-0 text-planet-ink"}`}>
                    <option value="none">묶지 않기</option>
                    <option value="project">프로젝트별</option>
                    <option value="kind">구분별</option>
                  </select>
                  <button type="button" disabled={!shown.length} onClick={() => exportCsv(shown)} title="이 목록을 엑셀용 CSV로 내려받기" className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold text-planet-ink hover:border-planet-ink disabled:opacity-40">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
                    CSV
                  </button>
                </div>
                {/* 검색: 글자로 찾거나 # 태그로 좁히기 (한 칸에 함께) */}
                <div className="flex w-full min-w-0 items-center rounded-full border border-ink/15 bg-white focus-within:border-planet-ink">
                  <span className="relative min-w-0 flex-1">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mute" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
                    <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이름·기관·특징 검색 · #태그" aria-label="고객 검색 (#로 시작하면 태그에서 찾기)" className="min-h-10 w-full min-w-0 rounded-full bg-transparent pl-9 pr-2 text-sm outline-none" />
                  </span>
                  <button type="button" onClick={() => setTagOpen(true)} aria-haspopup="dialog" title="태그로 좁히기" className={`m-1 inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-bold ${tagSel.length ? "bg-planet-ink text-white" : "bg-sky-0 text-planet-ink hover:bg-sky-1"}`}>
                    # 태그로 찾기
                    {tagSel.length > 0 && <span className="rounded-full bg-white px-1.5 text-[10px] leading-4 text-planet-ink tabular-nums">{tagSel.length}</span>}
                  </button>
                </div>
              </div>
              {capped && (
                <p className="flex flex-wrap items-center gap-x-2 border-b border-ink/10 bg-sky-0 px-3 py-2 text-xs font-semibold text-ink/80">
                  한 번에 {MAX_CAMPAIGN_RECIPIENTS}명까지 보낼 수 있어 앞에서부터 골랐습니다. 남은 {rest}명은 보낸 뒤에
                  <button type="button" onClick={nextBatch} className="font-black text-planet-ink hover:underline">다음 {Math.min(rest, MAX_CAMPAIGN_RECIPIENTS)}명 고르기 ›</button>
                </p>
              )}
              {/* 칸 이름: 넓을 때만 */}
              {shown.length > 0 && (
                <div aria-hidden="true" className="hidden border-b border-ink/10 py-1.5 pl-[3.25rem] pr-3 text-[11px] font-bold text-mute @[34rem]:grid @[34rem]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_3.5rem_4.5rem] @[34rem]:gap-x-3 sm:pl-[3.75rem]">
                  <span>이름 · 소속</span><span>함께한 프로젝트</span><span>최근</span><span className="text-right">다음 연락</span>
                </div>
              )}
              {shown.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-mute">{contacts.length ? "이 묶음에 맞는 고객이 없습니다." : "아직 모인 고객이 없습니다. 프로젝트 명단이나 담당자를 등록하면 자동으로 들어옵니다."}</p>
              ) : sections ? (
                sections.map((sec) => {
                  const on = isOpen(sec);
                  const pick = allIn(sec.people);
                  const max = groupLimits[sec.key] ?? PAGE;
                  return (
                    <div key={sec.key} className="border-b border-ink/10 last:border-b-0">
                      {/* 묶음 머리: 봉투(이 묶음 모두 고르기) · 이름 · 인원 · 접기 */}
                      <div className={`flex items-center gap-2 bg-sky-0/60 px-2 py-1 sm:px-3 ${on ? "border-b border-ink/[0.07]" : "last:rounded-b-2xl"}`}>
                        <MailToggle all label={pick.all ? `${sec.label} 고르기 풀기` : `${sec.label} 모두 고르기 (한 번에 ${MAX_CAMPAIGN_RECIPIENTS}명까지)`} checked={pick.all} mixed={!pick.all && pick.n > 0} onChange={() => pickAll(sec.people)} className={pick.ok ? "relative" : "pointer-events-none relative opacity-40"} />
                        <button type="button" aria-expanded={on} onClick={() => setFolds((f) => ({ ...f, [sec.key]: !on }))} className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left">
                          <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-4 shrink-0 text-mute transition-transform ${on ? "" : "-rotate-90"}`} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                          <span className="min-w-0 truncate text-sm font-black">{sec.label}</span>
                          {sec.note && <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${sec.note === "진행 중" ? "bg-[#ecf7f1] text-[#1f7a50]" : "bg-ink/[0.06] text-mute"}`}>{sec.note}</span>}
                          <span className="shrink-0 text-xs font-bold tabular-nums text-mute">{sec.people.length}명</span>
                          {pick.n > 0 && <span className="shrink-0 text-xs font-bold text-planet-ink">· {pick.n}명 고름</span>}
                        </button>
                      </div>
                      {on && (
                        <>
                          <ul>{sec.people.slice(0, max).map((c) => (<ContactRow key={c.key} c={c} today={today} picked={picked.has(c.email)} current={inPanel?.key === c.key} onPick={() => toggle(c.email)} onOpen={() => setOpen(inPanel?.key === c.key ? null : c.key)} />))}</ul>
                          {sec.people.length > max && (
                            <div className="flex flex-wrap items-center justify-center gap-2 border-t border-ink/[0.07] px-3 py-2">
                              <span className="text-xs tabular-nums text-mute">{sec.people.length}명 중 {max}명</span>
                              <button type="button" onClick={() => setGroupLimits((g) => ({ ...g, [sec.key]: max + PAGE }))} className="inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-4 text-xs font-bold hover:border-planet-ink">{Math.min(PAGE, sec.people.length - max)}명 더 보기</button>
                              <button type="button" onClick={() => setGroupLimits((g) => ({ ...g, [sec.key]: sec.people.length }))} className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-bold text-planet-ink hover:underline">모두 보기</button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })
              ) : (
                <ul>
                  {shown.slice(0, limit).map((c) => (<ContactRow key={c.key} c={c} today={today} picked={picked.has(c.email)} current={inPanel?.key === c.key} onPick={() => toggle(c.email)} onOpen={() => setOpen(inPanel?.key === c.key ? null : c.key)} />))}
                </ul>
              )}
              {!sections && shown.length > limit && (
                <div className="flex flex-wrap items-center justify-center gap-2 border-t border-ink/10 px-3 py-3">
                  <span className="text-xs tabular-nums text-mute">{shown.length}명 중 {limit}명</span>
                  <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-4 text-xs font-bold hover:border-planet-ink">{Math.min(PAGE, shown.length - limit)}명 더 보기</button>
                  <button type="button" onClick={() => setLimit(shown.length)} className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-bold text-planet-ink hover:underline">모두 보기</button>
                </div>
              )}
            </div>

            {/* 고른 사람이 있으면 아래에 떠 있는 막대: 무엇을 할지 고른다 */}
            {picked.size > 0 && (
              <div role="region" aria-label="고른 고객" className="sticky bottom-3 z-20 mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-planet-ink px-3 py-2 text-white shadow-[0_18px_40px_-18px_rgba(10,15,28,0.6)]">
                <button type="button" onClick={showPicked} className="rounded-lg px-1 text-sm font-black hover:underline" title="고른 고객만 보기">
                  <span className="tabular-nums">{picked.size}</span>명 고름
                </button>
                <button type="button" onClick={() => setChoosing(true)} aria-haspopup="dialog" className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-bold ${meta ? "bg-white text-planet-ink" : "border border-white/40 hover:bg-white/10"}`}>
                  <EnvelopeIcon className="size-5 shrink-0" />{meta ? `${meta.label} 메일` : "메일 쓰기"}
                </button>
                <button type="button" onClick={() => setBulkTag(true)} aria-haspopup="dialog" className="inline-flex min-h-10 items-center rounded-xl border border-white/40 px-3 text-xs font-bold hover:bg-white/10"># 태그 붙이기</button>
                <button type="button" onClick={() => exportCsv(chosen)} className="inline-flex min-h-10 items-center rounded-xl border border-white/40 px-3 text-xs font-bold hover:bg-white/10">CSV</button>
                <button type="button" onClick={() => setPicked(new Set())} aria-label="고르기 풀기" className="ml-auto inline-flex min-h-10 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-white/85 hover:bg-white/10">
                  <span className="hidden sm:inline">고르기 풀기</span> <span aria-hidden="true">✕</span>
                </button>
              </div>
            )}
          </div>

          {/* 고객 상세 (넓은 화면): 목록 오른쪽 */}
          {inPanel && (
            <aside aria-label={`${inPanel.person || contactOrg(inPanel)} 고객 상세`} className={`${SIDE_BOX} rounded-2xl border border-ink/10 bg-white`}>
              <ContactHead c={inPanel} onClose={() => setOpen(null)} />
              <ContactDetail key={inPanel.key} narrow mentor={mentor} c={inPanel} today={today} onNewDeal={() => openDeal({ prefill: { org: inPanel.org, contact: inPanel.email, stage: "lead" } })} onOpenDeal={(id) => openDeal({ id })} />
            </aside>
          )}

        </div>
        )}
        </div>
      </div>
      {/* 메일 종류 고르기 (가운데 창) */}
      {choosing && (
        <MailKindDialog
          current={composing}
          onClose={() => setChoosing(false)}
          onConfirm={(kind) => {
            setChoosing(false);
            setComposing(kind);
            setMailOpen(true);
          }}
        />
      )}
      {/* 메일 쓰기 (가운데 창). 닫아도 늘 붙어 있어 쓰던 내용이 남는다 */}
      <KeptDialog open={mailOpen && Boolean(meta)} wide label={`${meta?.label ?? ""} 메일 쓰기`} title={<>{meta && <span aria-hidden="true">{meta.icon} </span>}{meta?.label} 메일</>} hint={meta?.hint} onClose={() => setMailOpen(false)}>
        <CampaignTools
          bare
          mentor={mentor}
          chosen={chosen}
          active={composing}
          onClose={() => setMailOpen(false)}
          onEditRecipients={() => {
            // 받는 사람을 바꾸려면 창을 닫고 목록의 '고른 고객'을 보여 준다 (쓰던 내용은 남는다)
            setMailOpen(false);
            showPicked();
          }}
          mailReady={mailReady}
          offers={offers}
          documents={documents}
          mentorOptions={mentorOptions}
        />
      </KeptDialog>
      {bulkTag && chosen.length > 0 && <BulkTagDialog mentor={mentor} chosen={chosen} contacts={contacts} onClose={() => setBulkTag(false)} />}
      {tagOpen && (
        <TagDialog
          tags={tags}
          base={searched}
          initial={tagSel}
          initialMode={tagMode}
          onApply={(sel, mode) => { setTagSel(sel); setTagMode(mode); }}
          onClose={() => setTagOpen(false)}
        />
      )}
      {selected && !inPanel && (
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

/** 태그 창: 화면 가운데. 여러 태그를 고르면 맞는 고객 수와 이름이 바로 보이고, 확인을 누르면 목록에 적용한다 */
function TagDialog({ tags, base, initial, initialMode, onApply, onClose }: { tags: [string, number][]; base: Contact[]; initial: string[]; initialMode: TagMode; onApply: (sel: string[], mode: TagMode) => void; onClose: () => void }) {
  const [sel, setSel] = useState<string[]>(initial);
  const [mode, setMode] = useState<TagMode>(initialMode);
  const [find, setFind] = useState("");
  const matched = useMemo(() => (sel.length ? base.filter((c) => tagMatch(c, sel, mode)) : base), [base, sel, mode]);
  const q = find.trim().toLowerCase();
  const list = q ? tags.filter(([t]) => t.toLowerCase().includes(q)) : tags;
  const toggle = (t: string) => setSel((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  const done = useRef<HTMLButtonElement>(null);
  const btn = "inline-flex min-h-10 items-center justify-center rounded-xl px-3.5 text-sm font-bold";
  return (
    <CenterDialog
      label="태그로 고객 좁히기"
      title="# 태그로 좁히기"
      hint="여러 개를 고를 수 있습니다. 고르는 대로 맞는 고객이 아래에 바로 보이고, 확인을 누르면 목록에 적용됩니다."
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm font-black">맞는 고객 <span className="tabular-nums text-planet-ink">{matched.length}명</span></p>
          <button type="button" disabled={!sel.length} onClick={() => setSel([])} className={`${btn} text-mute hover:text-ink disabled:opacity-40`}>모두 풀기</button>
          <button
            ref={done}
            type="button"
            onClick={() => { onApply(sel, mode); done.current?.closest("dialog")?.close(); }}
            className={`${btn} bg-planet-ink text-white hover:brightness-110`}
          >
            확인{sel.length ? ` · ${matched.length}명 보기` : ""}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="relative min-w-0 flex-1 basis-48">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mute" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
            <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="태그 찾기" aria-label="태그 찾기" className="min-h-10 w-full rounded-full border border-ink/15 bg-white pl-9 pr-3 text-sm outline-none focus:border-planet-ink" />
          </span>
          {/* 여러 개를 고르면: 하나라도 있는 고객 / 모두 있는 고객 */}
          <span role="radiogroup" aria-label="여러 태그 조건" className="inline-flex rounded-xl border border-ink/15 bg-white p-0.5 text-xs font-bold">
            {([["any", "하나라도 있음"], ["all", "모두 있음"]] as const).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={`min-h-9 rounded-[10px] px-3 ${mode === k ? "bg-planet-ink text-white" : "text-mute hover:text-ink"}`}>{l}</button>
            ))}
          </span>
        </div>
        <div className="max-h-[min(40dvh,20rem)] overflow-y-auto rounded-2xl border border-ink/10 p-2.5">
          {list.length === 0 ? (
            <p className="py-4 text-center text-xs text-mute">{tags.length ? "맞는 태그가 없습니다." : "이 묶음의 고객에게는 아직 태그가 없습니다. 고객 상세의 '정보 수정'에서 태그를 붙일 수 있습니다."}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {list.map(([t, n]) => {
                const on = sel.includes(t);
                return (
                  <button key={t} type="button" aria-pressed={on} onClick={() => toggle(t)} className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-xs font-bold transition-colors ${on ? "border-planet-ink bg-planet-ink text-white" : "border-ink/10 bg-sky-0 text-ink hover:border-planet-ink"}`}>
                    {on && <span aria-hidden="true">✓</span>}#{t} <span className="tabular-nums opacity-60">{n}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {/* 바로 보이는 결과: 처음 몇 명 */}
        <div>
          <p className="mb-1.5 text-xs font-black text-mute">{sel.length ? `고른 태그 ${sel.length}개 · ${mode === "all" ? "모두 있는" : "하나라도 있는"} 고객` : "태그를 고르면 맞는 고객이 여기에 보입니다"}</p>
          {sel.length > 0 && (matched.length === 0 ? (
            <p className="rounded-xl bg-sky-0 px-3 py-3 text-xs text-mute">조건에 맞는 고객이 없습니다. {mode === "all" && "'하나라도 있음'으로 바꿔 보세요."}</p>
          ) : (
            <ul className="divide-y divide-ink/[0.07] rounded-xl border border-ink/10">
              {matched.slice(0, 6).map((c) => (
                <li key={c.key} className="flex min-w-0 items-baseline gap-2 px-3 py-2 text-sm">
                  <b className="shrink-0">{c.person || contactOrg(c)}</b>
                  {c.person && <span className="min-w-0 truncate text-xs text-mute">{contactOrg(c)}</span>}
                  <span className="ml-auto shrink-0 truncate text-[11px] font-bold text-planet-ink">{c.tags.filter((t) => sel.includes(t)).map((t) => `#${t}`).join(" ")}</span>
                </li>
              ))}
              {matched.length > 6 && <li className="px-3 py-2 text-xs font-semibold text-mute">외 {matched.length - 6}명</li>}
            </ul>
          ))}
        </div>
      </div>
    </CenterDialog>
  );
}

/** 태그 한꺼번에: 고른 고객에게 같은 태그를 붙이거나 뗀다. 쓰던 태그를 누르거나 새 태그를 적는다 */
function BulkTagDialog({ mentor, chosen, contacts, onClose }: { mentor: string; chosen: Contact[]; contacts: Contact[]; onClose: () => void }) {
  const [remove, setRemove] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ error?: string; ok?: boolean; changed?: number; full?: number } | null>(null);
  const done = useRef<HTMLButtonElement>(null);
  // 붙이기: 쓰던 모든 태그(많이 쓴 순서) · 떼기: 고른 고객에게 있는 태그만
  const pool = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of remove ? chosen : contacts) for (const t of c.tags) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
  }, [remove, chosen, contacts]);
  const has = (t: string) => chosen.filter((c) => c.tags.includes(t)).length;
  const toggle = (t: string) => setSel((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  function addDraft() {
    const fresh = draft.split(/[,，#]/).map((t) => t.trim().slice(0, 20)).filter(Boolean);
    if (fresh.length) setSel((x) => [...new Set([...x, ...fresh])].slice(0, 10));
    setDraft("");
  }
  function apply() {
    setResult(null);
    start(async () => {
      const r = await tagContacts({ mentor, remove, tags: sel, people: chosen.map((c) => ({ email: c.email, kind: c.kind, org: c.org, person: c.person, title: c.title, phone: c.phone, item: c.item })) });
      setResult(r);
      if (r.ok && !r.full) setTimeout(() => done.current?.closest("dialog")?.close(), 900);
    });
  }
  const custom = sel.filter((t) => !pool.some(([p]) => p === t));
  const btn = "inline-flex min-h-10 items-center justify-center rounded-xl px-3.5 text-sm font-bold";
  return (
    <CenterDialog
      label="고른 고객에게 태그 붙이기"
      title={`# 태그 ${remove ? "떼기" : "붙이기"} · ${chosen.length}명`}
      hint="검색용 태그를 고른 고객 모두에게 한 번에 붙이거나 뗍니다. 붙인 태그는 목록 위 검색창의 '# 태그로 찾기'나 '#태그'로 찾을 수 있습니다."
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className={`mr-auto text-xs font-bold ${result?.error ? "text-[#b33d3d]" : "text-planet-ink"}`}>
            {pending ? "저장하는 중…" : result?.error ? result.error : result?.ok ? `${result.changed}명 ${remove ? "뗐습니다" : "붙였습니다"}${result.full ? ` · ${result.full}명은 태그가 10개를 넘어 앞의 10개만 남겼습니다` : ""}` : sel.length ? `태그 ${sel.length}개를 ${chosen.length}명에게` : "태그를 골라 주세요"}
          </p>
          <button ref={done} type="button" onClick={() => done.current?.closest("dialog")?.close()} className={`${btn} text-mute hover:text-ink`}>{result?.ok ? "닫기" : "취소"}</button>
          <button type="button" disabled={!sel.length || pending} onClick={apply} className={`${btn} ${remove ? "bg-[#b33d3d]" : "bg-planet-ink"} text-white hover:brightness-110 disabled:opacity-40`}>
            {pending ? "저장 중…" : remove ? `${chosen.length}명에게서 떼기` : `${chosen.length}명에게 붙이기`}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <span role="radiogroup" aria-label="붙이기 또는 떼기" className="inline-flex rounded-xl border border-ink/15 bg-white p-0.5 text-xs font-bold">
          {([[false, "붙이기"], [true, "떼기"]] as const).map(([k, l]) => (
            <button key={l} type="button" role="radio" aria-checked={remove === k} onClick={() => { setRemove(k); setSel([]); setResult(null); }} className={`min-h-9 rounded-[10px] px-4 ${remove === k ? "bg-planet-ink text-white" : "text-mute hover:text-ink"}`}>{l}</button>
          ))}
        </span>
        {!remove && (
          <div className="flex gap-2">
            <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); addDraft(); } }} placeholder="새 태그 적기 (쉼표로 여러 개)" aria-label="새 태그" className="min-h-10 min-w-0 flex-1 rounded-xl border border-ink/15 bg-white px-3 text-sm outline-none focus:border-planet-ink" />
            <button type="button" disabled={!draft.trim()} onClick={addDraft} className={`${btn} border border-ink/15 bg-white hover:border-planet-ink disabled:opacity-40`}>추가</button>
          </div>
        )}
        <div className="max-h-[min(40dvh,18rem)] overflow-y-auto rounded-2xl border border-ink/10 p-2.5">
          {pool.length + custom.length === 0 ? (
            <p className="py-4 text-center text-xs text-mute">{remove ? "고른 고객에게 붙은 태그가 없습니다." : "아직 쓰던 태그가 없습니다. 위 칸에 새 태그를 적어 주세요."}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {[...custom.map((t) => [t, 0] as [string, number]), ...pool].map(([t]) => {
                const on = sel.includes(t);
                const n = has(t);
                return (
                  <button key={t} type="button" aria-pressed={on} onClick={() => toggle(t)} className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-xs font-bold transition-colors ${on ? (remove ? "border-[#b33d3d] bg-[#b33d3d] text-white" : "border-planet-ink bg-planet-ink text-white") : "border-ink/10 bg-sky-0 text-ink hover:border-planet-ink"}`}>
                    {on && <span aria-hidden="true">✓</span>}#{t}
                    <span className="tabular-nums opacity-60" title={`고른 ${chosen.length}명 중 ${n}명에게 있음`}>{n}/{chosen.length}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <p className="text-[11px] text-mute">태그 옆 숫자는 고른 {chosen.length}명 중 이미 그 태그가 있는 사람 수입니다.</p>
      </div>
    </CenterDialog>
  );
}

/** 왼쪽 묶음 메뉴: 넓은 화면은 세로(제목으로 나눔), 좁은 화면은 위에 가로로 한 줄 */
function SegmentMenu({ tab, value, counts, picked, boardCount, onPick }: { tab: Tab; value: Segment; counts: Partial<Record<Segment, number>>; picked: number; boardCount: number; onPick: (k: Segment) => void }) {
  // 접은 제목: 고객 탭은 처음에 모두 접어 두고 지금 고른 묶음만 보인다. 영업 탭은 펼쳐 둔다 (넓은 화면에서만: 휴대폰은 가로 한 줄이라 늘 다 보인다)
  const [folded, setFolded] = useState<Set<string>>(() => new Set(CONTACT_SEGMENTS.map((g) => g.section)));
  const groups = tab === "deals" ? SALES_SEGMENTS : CONTACT_SEGMENTS;
  const fold = (section: string) => setFolded((f) => {
    const n = new Set(f);
    if (n.has(section)) n.delete(section);
    else n.add(section);
    return n;
  });
  const item = (key: Segment, label: string, n: number, warn = false) => {
    const on = value === key;
    return (
      <button key={key} type="button" aria-pressed={on} onClick={() => onPick(key)} className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold transition-colors ${on ? "bg-sky-0 text-planet-ink" : n ? "text-ink/75 hover:bg-ink/[0.03] hover:text-ink" : "text-ink/35 hover:bg-ink/[0.03]"}`}>
        <span className="flex-1 whitespace-nowrap">{label}</span>
        <span className={`text-xs tabular-nums ${warn && n ? "rounded-full bg-[#fdf0e6] px-1.5 font-black text-[#9a4b14]" : "font-bold text-mute"}`}>{n}</span>
      </button>
    );
  };
  return (
    <nav aria-label={tab === "deals" ? "영업 메뉴" : "고객 묶음"} className="mt-2 flex gap-1 overflow-x-auto [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:none] sm:mt-1 sm:flex-col sm:overflow-visible sm:[mask-image:none]">
      {tab === "deals" && (
        <button type="button" aria-pressed={value === "board"} onClick={() => onPick("board")} className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold transition-colors sm:mt-1 ${value === "board" ? "bg-sky-0 text-planet-ink" : "text-ink/75 hover:bg-ink/[0.03] hover:text-ink"}`}>
          <span aria-hidden="true">📊</span>
          <span className="flex-1 whitespace-nowrap">영업 보드</span>
          <span className="text-xs font-bold tabular-nums text-mute">{boardCount}</span>
        </button>
      )}
      {picked > 0 && (
        <button type="button" aria-pressed={value === "picked"} onClick={() => onPick("picked")} className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold sm:mb-2 ${value === "picked" ? "holo text-planet-ink" : "bg-sky-0 text-planet-ink hover:bg-sky-1"}`}>
          <EnvelopeIcon className="size-5 shrink-0" />
          <span className="flex-1 whitespace-nowrap">고른 고객</span>
          <span className="text-xs font-black tabular-nums">{picked}</span>
        </button>
      )}
      {groups.map((g) => (
        <div key={g.section} className="contents sm:block">
          {(() => {
            const shut = folded.has(g.section);
            const total = g.items.reduce((n, it) => n + (counts[it.key] ?? 0), 0);
            return (
              <>
                <button type="button" aria-expanded={!shut} onClick={() => fold(g.section)} className="hidden w-full items-center gap-1 rounded-lg px-3 pb-1 pt-3 text-left text-[11px] font-black text-mute hover:text-ink sm:flex">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-3.5 shrink-0 transition-transform ${shut ? "-rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                  <span className="flex-1">{g.section}</span>
                  {shut && <span className="tabular-nums font-bold">{total}</span>}
                </button>
                {/* 접어도 지금 고른 묶음은 보인다 */}
                {g.items.map((it) => (
                  <div key={it.key} className={shut && value !== it.key ? "contents sm:hidden" : "contents"}>{item(it.key, it.label, counts[it.key] ?? 0, it.key === "due")}</div>
                ))}
              </>
            );
          })()}
        </div>
      ))}
    </nav>
  );
}

/** 고객 한 줄: 봉투 · 이름(소속) · 함께한 프로젝트 · 최근 · 다음 연락. 누르면 상세 */
function ContactRow({ c, today, picked, current, onPick, onOpen }: { c: Contact; today: string; picked: boolean; /** 오른쪽 패널에 열려 있는 고객 */ current: boolean; onPick: () => void; onOpen: () => void }) {
  const org = contactOrg(c);
  const name = c.person || org || c.email;
  const side = c.person ? org : "";
  const sub = [c.title, c.item || c.expertise].filter(Boolean).join(" · ");
  const follow = c.nextAt ? followTone(c.nextAt, today) : null;
  const project = c.projects[0];
  const liveDeal = c.deals.find(isLiveDeal);
  const latest = c.events[0];
  return (
    <li className={`relative flex items-center gap-2 border-b border-ink/[0.07] px-2 last:rounded-b-2xl last:border-b-0 sm:px-3 ${current ? "bg-sky-1/70 before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-planet-ink" : picked ? "bg-sky-0/70" : ""}`}>
      <MailToggle label={c.unsubscribed ? `${name}: 수신거부 (메일을 보낼 수 없음)` : `${name}에게 메일 보내기`} checked={picked} onChange={onPick} disabled={c.unsubscribed} />
      <button type="button" onClick={onOpen} aria-current={current || undefined} aria-label={`${name} 고객 상세`} className="grid min-h-14 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-planet-ink @[34rem]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_3.5rem_4.5rem] [&:hover_.nm]:text-planet-ink">
        <span className="min-w-0">
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className="nm shrink-0 truncate text-sm font-black text-[#101828]">{name}</span>
            {side && <span className="min-w-0 truncate text-xs font-semibold text-mute">{side}</span>}
            <span className={`shrink-0 text-[10px] font-bold ${c.kind === "org" ? "text-[#4f30b8]" : "text-planet-ink/70"}`}>{CONTACT_KIND_SHORT[c.kind]}</span>
          </span>
          {sub && <span className="block truncate text-[11px] text-ink/60">{sub}</span>}
        </span>
        <span className="hidden min-w-0 @[34rem]:block">
          {project ? (
            <span className="block truncate text-xs font-semibold text-ink/80" title={`${project.name} · ${projectLine(project)}`}>
              {project.name} <span className="text-mute">· {projectLine(project)}</span>
              {c.projects.length > 1 && <span className="text-mute"> 외 {c.projects.length - 1}</span>}
            </span>
          ) : liveDeal ? (
            <span className={`inline-block max-w-full truncate rounded-full px-1.5 py-0.5 text-[10px] font-bold ${STAGE_TONE[liveDeal.stage]}`}>영업 {DEAL_STAGE_LABEL[liveDeal.stage]}</span>
          ) : (
            <span className="text-xs text-ink/30">{c.inquiries ? `문의 ${c.inquiries}건` : "—"}</span>
          )}
        </span>
        <span className="hidden text-[11px] tabular-nums text-mute @[34rem]:block" title={latest ? `${shortDate(latest.at)} ${latest.text}` : `처음 ${shortDate(c.firstSeen)}`}>{dayLabel(c.lastActivity, today)}</span>
        <span className="text-right">
          {follow ? <span className={`inline-block whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-bold ${follow.tone}`} title={c.nextText || undefined}>{follow.label}</span> : <span className="text-xs text-ink/25">—</span>}
        </span>
      </button>
    </li>
  );
}

/** 고객 상세: 참가자 상세와 같은 대화 상자 */
function ContactDialog({ mentor, c, today, onClose, onNewDeal, onOpenDeal }: { mentor: string; c: Contact; today: string; onClose: () => void; onNewDeal: () => void; onOpenDeal: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const title = c.person || contactOrg(c);
  return (
    <dialog ref={dialog} onClose={onClose} aria-label={`${title} 고객 상세`} className="m-auto max-h-[calc(100dvh-2rem)] w-[min(60rem,calc(100%-1.5rem))] max-w-none overflow-y-auto rounded-3xl border border-ink/10 bg-white p-0 text-ink shadow-xl backdrop:bg-ink/45">
      <ContactHead c={c} onClose={() => dialog.current?.close()} />
      <ContactDetail mentor={mentor} c={c} today={today} onNewDeal={onNewDeal} onOpenDeal={onOpenDeal} />
    </dialog>
  );
}

/** 상세 머리: 이름(크게) · 소속 · 구분·태그 · 닫기 */
function ContactHead({ c, onClose }: { c: Contact; onClose: () => void }) {
  const org = contactOrg(c);
  return (
    <header className="holo holo-dots flex items-start justify-between gap-3 rounded-t-[inherit] border-b border-ink/10 px-4 py-4 sm:px-5">
      <div className="min-w-0">
        <p className="text-xs font-bold text-planet-ink">{CONTACT_KIND_LABEL[c.kind]}{c.tags.length ? ` · ${c.tags.map((t) => `#${t}`).join(" ")}` : ""}</p>
        <h3 className="mt-1 text-xl font-black wrap-anywhere">
          {c.person || org}
          {c.person && org && <span className="ml-2 text-sm font-bold text-mute">{org}{c.title && ` · ${c.title}`}</span>}
        </h3>
      </div>
      <button type="button" onClick={onClose} className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink">닫기</button>
    </header>
  );
}

function ContactDetail({ mentor, c, today, onNewDeal, onOpenDeal, narrow }: { mentor: string; c: Contact; today: string; onNewDeal: () => void; onOpenDeal: (id: string) => void; /** 오른쪽 패널처럼 좁은 곳: 한 줄로 쌓는다 */ narrow?: boolean }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className={`grid gap-4 p-3.5 sm:p-4 ${narrow ? "" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"}`}>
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
  // 넓은 칸(고객 직접 추가)에서는 12칸 격자로 촘촘하게, 좁은 칸(고객 상세·휴대폰)에서는 두 칸: 짧은 칸은 둘씩, 긴 칸은 한 줄 전체
  return (
    <div className="@container">
    <form
      className="mt-2 grid grid-cols-2 gap-x-2.5 gap-y-2 @min-[44rem]:grid-cols-12"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
    >
      <input type="hidden" name="mentor" value={mentor} />
      <label className="text-xs font-bold @min-[44rem]:col-span-3">이름<input name="person" defaultValue={contact?.person} maxLength={60} className={input} /></label>
      <label className="text-xs font-bold @min-[44rem]:col-span-2">직책<input name="title" defaultValue={contact?.title} maxLength={30} placeholder="예: 팀장, 대표" className={input} /></label>
      <label className="col-span-2 text-xs font-bold @min-[44rem]:col-span-4">
        이메일 *<input name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} className={input} />
        {contact && <input type="hidden" name="original_email" value={contact.email} />}
        {moving && <span className="mt-1 block text-[11px] font-normal leading-relaxed text-[#865510]">예전 주소({contact!.email})로 모인 명단·예약·문의 기록도 이 고객으로 이어집니다. 고객 메일은 새 주소로 갑니다. 프로젝트 명단·예약에 적힌 주소(일정 안내 메일)는 그대로라, 필요하면 그쪽도 고쳐 주세요.</span>}
      </label>
      <label className="text-xs font-bold @min-[44rem]:col-span-3">연락처<input name="phone" defaultValue={contact?.phone} maxLength={30} className={input} /></label>
      <label className="text-xs font-bold @min-[44rem]:col-span-3">내선번호<input name="extension" defaultValue={contact?.extension} maxLength={20} placeholder="예: 02-000-0000" className={input} /></label>
      {/* 구분과 회사명을 한 줄에: 예비창업은 '회사명 없음'을 고르면 '예비창업'으로 보인다 */}
      <div className="col-span-2 @min-[44rem]:col-span-5">
        <p className="text-xs font-bold">구분 · 기관·회사명</p>
        <div className="mt-1 flex gap-1.5">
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
            className={`${field} min-w-0 flex-1 disabled:bg-sky-1 disabled:text-mute`}
          />
        </div>
        {kind === "pre" && (
          <label className="mt-1.5 flex items-center gap-2 text-xs font-bold">
            <input type="checkbox" name="noOrg" checked={noOrg} onChange={(e) => setNoOrg(e.target.checked)} className="size-4 accent-planet-ink" />
            회사명 없음 (아직 회사를 세우지 않았어요)
          </label>
        )}
      </div>
      <label className="col-span-2 text-xs font-bold @min-[44rem]:col-span-4">아이템·사업 분야<input name="item" defaultValue={contact?.item} maxLength={120} className={input} /></label>
      <label className="text-xs font-bold col-span-2 @min-[44rem]:col-span-6">주소<input name="address" defaultValue={contact?.address} maxLength={200} placeholder="명함에 있는 회사·기관 주소" className={input} /></label>
      <label className="text-xs font-bold col-span-2 @min-[44rem]:col-span-6">전문분야·전문성<input name="expertise" defaultValue={contact?.expertise} maxLength={300} placeholder="예: 창업 지원사업 운영, 투자 심사, 콘텐츠 산업" className={input} /></label>
      <label className="text-xs font-bold @min-[44rem]:col-span-3">태그 (쉼표로 구분)<input name="tags" defaultValue={contact?.tags.join(", ")} placeholder="예: IR, 예비창업, 관악" className={input} /></label>
      <label className="text-xs font-bold @min-[44rem]:col-span-4">관계 메모<input name="relation" defaultValue={contact?.relation} maxLength={100} placeholder="예: 멘티, 투자사, 협력사" className={input} /></label>
      <label className="text-xs font-bold col-span-2 @min-[44rem]:col-span-5">만난 곳<input name="met" defaultValue={contact?.met} maxLength={200} placeholder="예: 관악중소벤처진흥원 IR 컨설팅 프로그램, ○○ 데모데이 소개" className={input} /></label>
      <label className="flex items-center gap-2 text-xs font-bold col-span-2 @min-[44rem]:col-span-12">
        <input type="checkbox" name="unsubscribed" defaultChecked={contact?.unsubscribed} className="size-4 accent-planet-ink" />
        안내·홍보 메일 수신거부 (체크하면 웹진·제안서 등 고객 메일에서 빠집니다)
      </label>
      <label className="text-xs font-bold col-span-2 @min-[44rem]:col-span-12">주요 특징 (사람·기관)<textarea name="traits" defaultValue={contact?.traits} maxLength={2000} rows={2} placeholder="예: 숫자 근거를 중시함, 의사결정은 팀장 → 원장 순, 연말 예산 집행 시기에 사업 공고" className={input} /></label>
      <div className="flex flex-wrap items-center gap-2 col-span-2 @min-[44rem]:col-span-12">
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
    </div>
  );
}

/** 보낼 메일 종류를 가운데 창에서 고른다. 확인을 누르면 메일 쓰기 창이 열린다 */
function MailKindDialog({ current, onClose, onConfirm }: { current: CampaignKind | null; onClose: () => void; onConfirm: (kind: CampaignKind) => void }) {
  const [kind, setKind] = useState<CampaignKind | null>(current);
  return (
    <CenterDialog
      label="보낼 메일 종류"
      title={<><span aria-hidden="true">✉️ </span>어떤 메일을 보낼까요?</>}
      hint="고른 다음 확인을 누르면 메일 쓰기 창이 열립니다."
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center rounded-xl border border-ink/15 bg-white px-4 text-sm font-bold hover:border-planet-ink">취소</button>
          <button type="button" disabled={!kind} onClick={() => kind && onConfirm(kind)} className="inline-flex min-h-10 items-center rounded-xl bg-planet-ink px-5 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">확인</button>
        </div>
      }
    >
      <fieldset>
        <legend className="sr-only">보낼 메일 종류</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {CAMPAIGN_KINDS.map((k) => (
            <label key={k.kind} className="flex min-h-16 cursor-pointer items-start gap-3 rounded-2xl border border-ink/10 bg-white p-3 hover:border-planet-ink/50 has-[:checked]:border-planet-ink has-[:checked]:bg-sky-0 has-[:checked]:ring-1 has-[:checked]:ring-planet-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-planet-ink">
              <input type="radio" name="mail-kind" value={k.kind} checked={kind === k.kind} onChange={() => setKind(k.kind)} onDoubleClick={() => onConfirm(k.kind)} className="sr-only" />
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-0 text-lg">{k.icon}</span>
              <span className="min-w-0">
                <span className="block text-sm font-black">{k.label}{k.kind === current && <span className="ml-1.5 text-[11px] font-bold text-planet-ink">쓰던 메일</span>}</span>
                <span className="mt-0.5 block text-xs leading-snug text-mute">{k.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </CenterDialog>
  );
}
