"use client";

import { Orb } from "@/components/ui/Orb";
import { Constellation } from "@/components/ui/toggles/Constellation";
import fx from "@/components/ui/toggles/toggles.module.css";
import { useState, useTransition } from "react";
import { useOnChange } from "../useOnChange";
import { CAMPAIGN_KINDS, MAX_ARTICLES, MAX_CAMPAIGN_RECIPIENTS, MAX_PROFILE_MENTORS, MAX_REQUEST_ITEMS, QUICK_LINKS, REQUEST_PRESETS, emptyCampaign, profileSubject, type CampaignInput, type CampaignKind } from "@/lib/mentoring/campaign";
import type { Contact } from "@/lib/mentoring/contacts";
import { previewCampaign, sendCampaign } from "./campaign-actions";
import { ScheduleFields, ScheduleToggle, scheduleLabel, sendButtonLabel } from "./SendTiming";
import { OfferStudio } from "./OfferStudio";
import type { Offer } from "@/lib/mentoring/offer";
import { DOCUMENT_KINDS, fileSize, kindOf, MAX_DOCUMENT_RECIPIENTS, MAX_MAIL_DOCUMENT_BYTES, type MentorDocument } from "@/lib/mentoring/documents";

const input = "mt-1 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";
const btn = "inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-3.5 text-xs font-bold hover:border-planet-ink disabled:opacity-50";
const dark = "inline-flex min-h-9 items-center rounded-full bg-planet-ink px-3.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50";

/**
 * 고객에게 보내는 메일 작성 칸: 웹진 · 프로필 · 제안서 · 링크·QR · 서류 · 자료 요청.
 * 받는 사람은 고객 목록에서 봉투로 고른다 (이 칸에는 요약만 보인다).
 * 닫아도 쓰던 내용이 남도록 늘 그려 두고, 고른 종류가 없으면 아무것도 보이지 않는다.
 */
export function CampaignTools({ mentor, chosen, active, onClose, onEditRecipients, mailReady, offers, documents, mentorOptions, bare = false }: {
  /** 가운데 창 안에 넣을 때: 창이 제목과 닫기 버튼을 보여 주므로 테두리와 머리를 그리지 않는다 */
  bare?: boolean;
  mentor: string;
  /** 목록에서 고른 받는 사람 (수신거부는 고를 수 없다) */
  chosen: Contact[];
  active: CampaignKind | null;
  onClose: () => void;
  /** '목록에서 바꾸기': 목록으로 눈을 돌린다 */
  onEditRecipients: () => void;
  mailReady: boolean;
  offers: Offer[];
  documents: MentorDocument[] | null;
  mentorOptions: { slug: string; name: string }[];
}) {
  const [drafts, setDrafts] = useState<Record<CampaignKind, CampaignInput>>(() => ({
    webzine: emptyCampaign("webzine"), profile: emptyCampaign("profile", mentorOptions.find((o) => o.slug === mentor)), proposal: emptyCampaign("proposal"), qr: emptyCampaign("qr"), docs: emptyCampaign("docs"), request: emptyCampaign("request"),
  }));
  const [result, setResult] = useState<{ error?: string; text?: string }>({});
  const [sendAt, setSendAt] = useState("");
  const [preview, setPreview] = useState<{ html?: string; subject?: string } | null>(null);
  const [busy, start] = useTransition();
  // 다른 종류를 고르면 지난 미리보기·결과는 지운다
  useOnChange(active, () => { setPreview(null); setResult({}); });
  const current = active ? drafts[active] : null;
  const meta = CAMPAIGN_KINDS.find((k) => k.kind === active);
  const set = (patch: Partial<CampaignInput>) => active && setDrafts((d) => ({ ...d, [active]: { ...d[active], ...patch } }));
  const max = active === "docs" ? MAX_DOCUMENT_RECIPIENTS : MAX_CAMPAIGN_RECIPIENTS;
  const over = chosen.length > max;

  function run(kind: "preview" | "test" | "send") {
    if (!current) return;
    setResult({});
    if (current.kind === "proposal" && !current.proposal.offerId) return setResult({ error: "보낼 제안서를 고르거나 새로 만들어 주세요." });
    if (current.kind === "docs" && !current.docs.ids.length) return setResult({ error: "보낼 서류를 하나 이상 골라 주세요." });
    if (current.kind === "request" && !current.request.items.some((x) => x.trim())) return setResult({ error: "요청할 자료를 하나 이상 적어 주세요." });
    if (kind !== "preview" && !chosen.length) return setResult({ error: "받을 사람을 목록에서 한 명 이상 골라 주세요." });
    if (kind === "send" && over) return setResult({ error: `${meta?.label ?? ""} 메일은 한 번에 ${max}명까지 보낼 수 있습니다. 목록에서 ${chosen.length - max}명을 빼 주세요.` });
    if (kind === "send" && !window.confirm(`${chosen.length}명에게 '${current.subject}' 메일을 ${sendAt ? `${scheduleLabel(sendAt)}에 보내도록 예약할까요?` : "보낼까요?"}${current.promo ? "\n광고성 메일로 (광고) 표시와 수신거부 링크가 붙습니다." : ""}`)) return;
    start(async () => {
      try {
        if (kind === "preview") {
          const r = await previewCampaign(mentor, current, chosen[0]?.email);
          if (r.error) setResult({ error: r.error });
          else setPreview(r);
          return;
        }
        const r = await sendCampaign(mentor, current, chosen.map((c) => c.email), kind === "test", kind === "send" && sendAt ? sendAt : undefined);
        if (r.error) return setResult({ error: r.error });
        if (r.scheduled) setSendAt("");
        const parts = [
          r.sent?.length ? `${r.test ? "테스트: " : r.scheduled ? `${r.scheduled} 예약 ('예약메일' 탭에서 바꾸거나 취소): ` : "보냄: "}${r.sent.join(", ")}` : "",
          r.failed?.length ? `실패: ${r.failed.join(", ")}` : "",
          r.skipped?.length ? `수신거부로 뺌: ${r.skipped.join(", ")}` : "",
        ].filter(Boolean);
        setResult(r.failed?.length ? { error: parts.join(" / ") } : { text: parts.join(" / ") });
      } catch {
        setResult({ error: "처리하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요." });
      }
    });
  }

  if (!current || !meta) return null;
  const shown = chosen.slice(0, 6).map((c) => c.person || c.org);
  return (
    <section role="region" aria-label={`${meta.label} 메일 쓰기`} className={bare ? "min-w-0" : "min-w-0 rounded-2xl border border-ink/10 bg-white"}>
      {!bare && <div className="holo holo-dots flex items-start justify-between gap-3 rounded-t-[inherit] border-b border-ink/10 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-black"><span aria-hidden="true">{meta.icon}</span> {meta.label} 메일</p>
          <p className="mt-0.5 text-xs text-ink/70">{meta.hint}</p>
        </div>
        <button type="button" onClick={onClose} className="inline-flex min-h-9 shrink-0 items-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink">닫기</button>
      </div>}
      <div className={bare ? "space-y-4" : "space-y-4 p-4"}>
        {/* ① 받는 사람: 목록에서 고른 사람의 요약 */}
        <div className={`rounded-xl px-3 py-2.5 text-xs ${over ? "bg-[#fdecec]" : "bg-sky-0"}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="font-black">받는 사람 <span className="tabular-nums">{chosen.length}명</span><span className="font-semibold text-mute"> · 한 번에 {max}명까지</span></p>
            <button type="button" onClick={onEditRecipients} className="shrink-0 font-bold text-planet-ink hover:underline">목록에서 바꾸기</button>
          </div>
          <p className="mt-1 text-ink/75">{chosen.length ? `${shown.join(", ")}${chosen.length > shown.length ? ` 외 ${chosen.length - shown.length}명` : ""}` : "목록의 봉투를 눌러 받을 사람을 고르세요."}</p>
          {over && <p className="mt-1 font-bold text-[#9a3030]">{chosen.length - max}명이 넘습니다. 목록에서 빼 주세요.</p>}
        </div>
        <div className="min-w-0 space-y-2.5">
          <p className="text-xs text-mute">디자인(머리 띠·매칭 멘토·회사 푸터)은 다른 메일과 같고, 받는 사람마다 &lsquo;이름 + 직책 + 님&rsquo;으로 인사합니다.</p>
              <label className="block text-xs font-bold">메일 제목<input value={current.subject} onChange={(e) => set({ subject: e.target.value })} maxLength={150} className={input} /></label>
              <label className="block text-xs font-bold">인사 다음 첫 문단 (선택)<textarea value={current.message} onChange={(e) => set({ message: e.target.value })} rows={3} maxLength={3000} className={input} /></label>
              {active === "webzine" && (
                <>
                  <label className="block text-xs font-bold">웹진 제목<input value={current.webzine.title} onChange={(e) => set({ webzine: { ...current.webzine, title: e.target.value } })} placeholder="예: 온에어플래닛 웹진 12월호" maxLength={120} className={input} /></label>
                  <label className="block text-xs font-bold">여는 글<textarea value={current.webzine.intro} onChange={(e) => set({ webzine: { ...current.webzine, intro: e.target.value } })} rows={2} maxLength={2000} className={input} /></label>
                  {current.webzine.articles.map((a, i) => {
                    const put = (patch: Partial<typeof a>) => set({ webzine: { ...current.webzine, articles: current.webzine.articles.map((x, j) => (j === i ? { ...x, ...patch } : x)) } });
                    return (
                      <div key={i} className="rounded-xl bg-sky-0 p-2.5">
                        <div className="flex items-center justify-between"><p className="text-xs font-black text-planet-ink">기사 {i + 1}</p>
                          {current.webzine.articles.length > 1 && <button type="button" onClick={() => set({ webzine: { ...current.webzine, articles: current.webzine.articles.filter((_, j) => j !== i) } })} className="text-[11px] font-bold text-mute hover:text-[#b33d3d]">빼기</button>}
                        </div>
                        <input value={a.title} onChange={(e) => put({ title: e.target.value })} placeholder="기사 제목" maxLength={120} className={input} />
                        <textarea value={a.body} onChange={(e) => put({ body: e.target.value })} placeholder="내용 (빈 줄로 문단 나눔)" rows={3} maxLength={2000} className={input} />
                        <input value={a.link} onChange={(e) => put({ link: e.target.value })} placeholder="자세히 보기 링크 (선택, https://)" maxLength={500} className={input} />
                      </div>
                    );
                  })}
                  {current.webzine.articles.length < MAX_ARTICLES && (
                    <button type="button" onClick={() => set({ webzine: { ...current.webzine, articles: [...current.webzine.articles, { title: "", body: "", link: "" }] } })} className={btn}>+ 기사 추가</button>
                  )}
                </>
              )}
              {active === "profile" && (
                <ProfilePicker
                  sender={mentor}
                  options={mentorOptions}
                  value={current.profile?.mentors ?? []}
                  onChange={(next) => {
                    const nameOf = (s: string) => mentorOptions.find((o) => o.slug === s)?.name ?? "";
                    // 제목을 손대지 않았으면 고른 멘토 이름으로 같이 바꾼다
                    const auto = current.subject === profileSubject((current.profile?.mentors ?? []).map(nameOf));
                    set({ profile: { mentors: next }, ...(auto ? { subject: profileSubject(next.map(nameOf)) } : {}) });
                  }}
                />
              )}
              {active === "proposal" && (
                <OfferStudio mentor={mentor} offers={offers} mentorOptions={mentorOptions} selected={current.proposal.offerId} onSelect={(id) => set({ proposal: { offerId: id } })} />
              )}
              {active === "docs" && <DocPicker mentor={mentor} documents={documents} ids={current.docs.ids} onChange={(ids) => set({ docs: { ids } })} />}
              {active === "request" && <RequestEditor value={current.request} onChange={(request) => set({ request })} />}
              {active === "qr" && (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_LINKS.map((l) => (
                      <button key={l.path} type="button" onClick={() => set({ qr: { url: `${window.location.origin}${l.path}`, label: l.label } })} className={btn}>{l.label}</button>
                    ))}
                  </div>
                  <label className="block text-xs font-bold">링크 주소<input value={current.qr.url} onChange={(e) => set({ qr: { ...current.qr, url: e.target.value } })} placeholder="https://" maxLength={500} className={input} /></label>
                  <label className="block text-xs font-bold">링크 이름 (버튼·제목)<input value={current.qr.label} onChange={(e) => set({ qr: { ...current.qr, label: e.target.value } })} maxLength={80} className={input} /></label>
                </>
              )}
              {active !== "docs" && active !== "request" && <label className="flex items-start gap-2 rounded-xl bg-[#fff5e4] px-3 py-2 text-xs font-semibold text-[#865510]">
                <input type="checkbox" checked={current.promo} onChange={(e) => set({ promo: e.target.checked })} className="mt-0.5 size-4 accent-planet-ink" />
                <span>광고성 메일 (새 프로그램 홍보·소식 등) · 제목에 &lsquo;(광고)&rsquo;와 수신거부 링크가 붙습니다. 진행 중인 멘토링 안내라면 체크를 풀어도 됩니다. 밤 9시~아침 8시에는 보내지 마세요.</span>
              </label>}
        </div>
        {/* ② 확인 → ③ 보내기 */}
        <div className="space-y-2 border-t border-ink/10 pt-4">
          <p className="text-[11px] text-mute">보낸 뒤에는 고객마다 기록이 남습니다.</p>
              {!mailReady && <p className="text-xs font-semibold text-[#9a3030]">이 서버에 메일 발송 설정이 필요합니다.</p>}
              <div className="flex flex-wrap gap-1.5">
                <button type="button" disabled={busy} onClick={() => run("preview")} className={btn}>미리보기</button>
                <button type="button" disabled={busy || !mailReady} onClick={() => run("test")} className={btn}>나에게 보내기</button>
                <button type="button" disabled={busy || !mailReady || !chosen.length} onClick={() => run("send")} className={dark}>{busy ? "처리 중…" : sendButtonLabel(sendAt, "메일 발송")}</button>
                {mailReady && <ScheduleToggle value={sendAt} onChange={setSendAt} disabled={busy} shape="inline-flex min-h-9 items-center rounded-full px-3.5 text-xs font-bold" />}
              </div>
              {mailReady && <ScheduleFields value={sendAt} onChange={setSendAt} disabled={busy} />}
              {result.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{result.error}</p>}
              {result.text && <p role="status" className="text-xs font-semibold text-[#1d6a45]">✓ {result.text}</p>}
        </div>
        {preview?.html && (
          <div className="overflow-hidden rounded-2xl border border-ink/10">
            <div className="flex items-center justify-between gap-2 bg-sky-0 px-3 py-2">
              <p className="min-w-0 truncate text-xs font-bold">{preview.subject}</p>
              <button type="button" onClick={() => setPreview(null)} className="shrink-0 text-xs font-bold text-mute hover:text-ink">미리보기 닫기</button>
            </div>
            <iframe title="메일 미리보기" srcDoc={preview.html} sandbox="" className="h-[70dvh] w-full bg-[#eef3ff]" />
          </div>
        )}
      </div>
    </section>
  );
}

/** 자료 요청 메일: 받을 자료 목록(자주 받는 자료는 눌러서 추가)과 회신 기한 */
function RequestEditor({ value, onChange }: { value: CampaignInput["request"]; onChange: (v: CampaignInput["request"]) => void }) {
  const { items, due } = value;
  const [today] = useState(() => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10));
  const full = items.length >= MAX_REQUEST_ITEMS;
  const put = (next: string[]) => onChange({ ...value, items: next });
  const has = (name: string) => items.some((x) => x.trim() === name);
  return (
    <div className="space-y-2.5">
      <div className="space-y-1.5">
        <p className="text-xs font-bold">요청할 자료 ({items.length}/{MAX_REQUEST_ITEMS})</p>
        {items.map((it, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="w-6 shrink-0 text-center text-xs font-black text-planet-ink">{String(i + 1).padStart(2, "0")}</span>
            <input value={it} onChange={(e) => put(items.map((x, j) => (j === i ? e.target.value : x)))} placeholder="예: 사업계획서 (최신본)" maxLength={100} aria-label={`요청 자료 ${i + 1}`} className={input.replace("mt-1 ", "")} />
            <button type="button" onClick={() => put(items.filter((_, j) => j !== i))} aria-label={`${it || `자료 ${i + 1}`} 빼기`} className="shrink-0 text-[11px] font-bold text-mute hover:text-[#b33d3d]">빼기</button>
          </div>
        ))}
        {!full && <button type="button" onClick={() => put([...items, ""])} className={btn}>+ 항목 추가</button>}
      </div>
      <div>
        <p className="text-xs font-bold">자주 받는 자료 <span className="font-normal text-mute">· 누르면 목록에 더해집니다</span></p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {REQUEST_PRESETS.map((p) => {
            const on = has(p);
            return (
              <button key={p} type="button" disabled={on || full} onClick={() => put([...items.filter((x) => x.trim()), p])} className={`inline-flex min-h-8 items-center rounded-full px-3 text-xs font-bold ${on ? "bg-sky-1 text-planet-ink" : "bg-sky-0 text-ink hover:bg-sky-1 disabled:opacity-50"}`}>
                {on ? "✓ " : "+ "}{p}
              </button>
            );
          })}
        </div>
      </div>
      <div className="rounded-xl bg-sky-0 p-2.5">
        <div className="flex flex-wrap items-end gap-2">
          <label className="block text-xs font-bold">회신 기한 (선택)<input type="date" value={due} min={today} onChange={(e) => onChange({ ...value, due: e.target.value })} className={`${input.replace("w-full ", "")} block`} /></label>
          {due && <button type="button" onClick={() => onChange({ ...value, due: "" })} className={btn}>기한 비우기</button>}
        </div>
        <p className="mt-1.5 text-[11px] text-mute">{due ? "보내면 이 날짜가 고객마다 '다음 연락'으로 잡혀, 그날 일정 탭 '처리할 일'에 자료 회신 확인이 뜹니다. (더 이른 다음 연락이 있으면 그대로 둡니다.)" : "기한을 비우면 메일에 '준비되는 대로'로 나가고, 다음 연락은 잡지 않습니다."}</p>
      </div>
    </div>
  );
}

/** 서류 메일: 설정 탭에 올려 둔 서류 중 첨부할 것을 고른다 */
function DocPicker({ mentor, documents, ids, onChange }: { mentor: string; documents: MentorDocument[] | null; ids: string[]; onChange: (ids: string[]) => void }) {
  const list = documents ?? [];
  const settings = `?mentor=${mentor}&tab=settings&sub=meeting`;
  const total = list.filter((d) => ids.includes(d.id)).reduce((n, d) => n + d.size, 0);
  const toggle = (id: string) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  if (!list.length) {
    return documents === null ? (
      <p className="rounded-xl bg-[#fff5e4] px-3 py-2 text-xs font-semibold text-[#865510]">서류를 저장할 표가 아직 없습니다. Supabase에서 mentor_documents.sql을 먼저 실행해 주세요.</p>
    ) : (
      <p className="rounded-xl bg-[#fff5e4] px-3 py-2 text-xs font-semibold text-[#865510]">
        올려 둔 자료가 없습니다. <a href={settings} className="underline underline-offset-2">설정 탭 → 자료함</a>에서 먼저 올려 주세요.
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-bold">첨부할 서류</p>
        <a href={settings} className="text-[11px] font-bold text-planet-ink">자료함 관리<Orb small /></a>
      </div>
      <div className="space-y-1 rounded-xl border border-ink/10 p-1.5">
        {DOCUMENT_KINDS.map((k) => ({ ...k, docs: list.filter((d) => kindOf(d) === k.kind) })).filter((g) => g.docs.length).map((g) => (
          <div key={g.kind}>
            <p className="px-2 pt-1 text-[11px] font-bold text-mute">{g.label}</p>
            <ul className="space-y-1">
              {g.docs.map((d) => (
                <li key={d.id}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-sky-0">
                    <input type="checkbox" checked={ids.includes(d.id)} onChange={() => toggle(d.id)} className="size-4 accent-planet-ink" />
                    <b className="min-w-0 flex-1 truncate">{d.name}</b>
                    <span className="shrink-0 text-xs text-mute">{fileSize(d.size)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className={`text-[11px] ${total > MAX_MAIL_DOCUMENT_BYTES ? "font-bold text-[#9a3030]" : "text-mute"}`}>
        {ids.length}개 · 합계 {fileSize(total)} (한 통에 {fileSize(MAX_MAIL_DOCUMENT_BYTES)}까지) · 메일에 멘토 사진·소개와 &lsquo;멘토 프로필 보기&rsquo; 버튼이 함께 들어갑니다.
      </p>
    </div>
  );
}

/**
 * 프로필 메일에 소개할 멘토: 나 자신 또는 추천할 다른 멘토 (여러 명이면 고른 순서대로 한 통에 담긴다).
 * 멘토마다 사진 · 소개 · 전문 분야 · 멘토 풀 · 최근 활동 카드와 프로필 PDF가 들어간다.
 */
function ProfilePicker({ sender, options, value, onChange }: { sender: string; options: { slug: string; name: string }[]; value: string[]; onChange: (next: string[]) => void }) {
  const picked = value.length ? value : [sender];
  const full = picked.length >= MAX_PROFILE_MENTORS;
  const ordered = [...options].sort((a, b) => Number(b.slug === sender) - Number(a.slug === sender));
  return (
    <fieldset className="rounded-xl bg-sky-0 px-3 py-2.5">
      <legend className="sr-only">소개할 멘토</legend>
      <p className="text-xs font-black">소개할 멘토 <span className="font-semibold text-mute">· 한 통에 {MAX_PROFILE_MENTORS}명까지 · 고른 순서대로 들어갑니다</span></p>
      <div className={`mt-2 flex flex-wrap gap-1.5 ${fx.sky}`}>
        {ordered.map((o) => {
          const on = picked.includes(o.slug);
          const order = picked.indexOf(o.slug) + 1;
          return (
            <button
              key={o.slug}
              type="button"
              aria-pressed={on}
              disabled={!on && full}
              onClick={() => {
                if (on) {
                  // 마지막 한 명은 뺄 수 없다 (최소 한 명)
                  if (picked.length > 1) onChange(picked.filter((s) => s !== o.slug));
                } else onChange([...picked, o.slug]);
              }}
              className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${on ? "bg-planet-ink text-white" : "bg-white ring-1 ring-ink/10 hover:ring-planet-ink"}`}
            >
              {on && picked.length > 1 && <span className="tabular-nums">{order}</span>}
              {o.name}
              {o.slug === sender && <span className={on ? "text-white/75" : "text-mute"}>(나)</span>}
            </button>
          );
        })}
        <Constellation />
      </div>
      <p className="mt-2 text-xs text-mute">
        {picked.length === 1 && picked[0] !== sender
          ? "다른 멘토를 추천하는 메일입니다. 보내는 사람과 회신은 그대로 나에게 옵니다. 첫 문단에 추천하는 이유를 적어 주면 좋습니다."
          : "멘토마다 사진, 소개, 전문 분야, 멘토 풀 · 자격, 최근 활동과 프로필 버튼이 들어가고 프로필 PDF가 첨부됩니다."}
      </p>
    </fieldset>
  );
}
