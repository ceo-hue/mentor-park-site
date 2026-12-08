"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { CAMPAIGN_KINDS, MAX_ARTICLES, MAX_CAMPAIGN_RECIPIENTS, MAX_REQUEST_ITEMS, QUICK_LINKS, REQUEST_PRESETS, emptyCampaign, type CampaignInput, type CampaignKind } from "@/lib/mentoring/campaign";
import type { Contact } from "@/lib/mentoring/contacts";
import { previewCampaign, sendCampaign } from "./campaign-actions";
import { ScheduleFields, ScheduleToggle, scheduleLabel, sendButtonLabel } from "./SendTiming";
import { OfferStudio } from "./OfferStudio";
import type { Offer } from "@/lib/mentoring/offer";
import { fileSize, MAX_DOCUMENT_RECIPIENTS, MAX_MAIL_DOCUMENT_BYTES, type MentorDocument } from "@/lib/mentoring/documents";

const input = "mt-1 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";
const btn = "inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-3.5 text-xs font-bold hover:border-planet-ink disabled:opacity-50";
const dark = "inline-flex min-h-9 items-center rounded-full bg-planet-ink px-3.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50";

/** 고객 탭 도구 모음: 웹진 · 프로필 · 제안서 · 링크·QR을 디자인된 메일로 만들어 고른 고객에게 보낸다 */
export function CampaignTools({ mentor, contacts, mailReady, offers, documents, mentorOptions, actions }: { mentor: string; contacts: Contact[]; mailReady: boolean; offers: Offer[]; documents: MentorDocument[] | null; mentorOptions: { slug: string; name: string }[]; /** 도구 줄 오른쪽 끝 버튼 (CSV 내려받기 · 직접 추가) */ actions?: ReactNode }) {
  const [active, setActive] = useState<CampaignKind | null>(null);
  const [drafts, setDrafts] = useState<Record<CampaignKind, CampaignInput>>(() => ({
    webzine: emptyCampaign("webzine"), profile: emptyCampaign("profile"), proposal: emptyCampaign("proposal"), qr: emptyCampaign("qr"), docs: emptyCampaign("docs"), request: emptyCampaign("request"),
  }));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<{ error?: string; text?: string }>({});
  const [sendAt, setSendAt] = useState("");
  const [preview, setPreview] = useState<{ html?: string; subject?: string } | null>(null);
  const [busy, start] = useTransition();
  // '고객에게 보내기' 메뉴: 누르면 열리고, 밖을 누르거나 Esc로 닫힌다
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const outside = (e: PointerEvent) => { if (!menuBox.current?.contains(e.target as Node)) setMenuOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [menuOpen]);
  const current = active ? drafts[active] : null;
  const meta = CAMPAIGN_KINDS.find((k) => k.kind === active);
  const set = (patch: Partial<CampaignInput>) => active && setDrafts((d) => ({ ...d, [active]: { ...d[active], ...patch } }));
  const pickable = useMemo(() => contacts.filter((c) => !c.unsubscribed), [contacts]);
  const chosen = contacts.filter((c) => picked.has(c.email));

  function toggle(email: string) {
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(email)) n.delete(email);
      else n.add(email);
      return n;
    });
  }
  function run(kind: "preview" | "test" | "send") {
    if (!current) return;
    setResult({});
    if (current.kind === "proposal" && !current.proposal.offerId) return setResult({ error: "보낼 제안서를 고르거나 새로 만들어 주세요." });
    if (current.kind === "docs" && !current.docs.ids.length) return setResult({ error: "보낼 서류를 하나 이상 골라 주세요." });
    if (current.kind === "request" && !current.request.items.some((x) => x.trim())) return setResult({ error: "요청할 자료를 하나 이상 적어 주세요." });
    if (current.kind === "docs" && kind === "send" && chosen.length > MAX_DOCUMENT_RECIPIENTS) return setResult({ error: `서류 메일은 한 번에 ${MAX_DOCUMENT_RECIPIENTS}명까지 보낼 수 있습니다.` });
    if (kind !== "preview" && !chosen.length) return setResult({ error: "받을 사람을 한 명 이상 골라 주세요." });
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
          r.sent?.length ? `${r.test ? "테스트: " : r.scheduled ? `${r.scheduled} 예약 ('예약보기' 탭에서 바꾸거나 취소): ` : "보냄: "}${r.sent.join(", ")}` : "",
          r.failed?.length ? `실패: ${r.failed.join(", ")}` : "",
          r.skipped?.length ? `수신거부로 뺌: ${r.skipped.join(", ")}` : "",
        ].filter(Boolean);
        setResult(r.failed?.length ? { error: parts.join(" / ") } : { text: parts.join(" / ") });
      } catch {
        setResult({ error: "처리하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요." });
      }
    });
  }

  return (
    <div className="rounded-2xl border border-ink/10 bg-white">
      {/* 한 줄: 왼쪽 '고객에게 보내기' 메뉴 버튼 (누르면 메일 종류 6가지가 열린다), 오른쪽 CSV·직접 추가 */}
      <div className="flex flex-wrap items-center gap-1.5 p-2">
        <div ref={menuBox} className="relative">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-bold sm:px-3.5 ${meta || menuOpen ? "holo text-planet-ink" : "bg-sky-0 text-ink hover:bg-sky-1"}`}
          >
            <span aria-hidden="true">{meta ? meta.icon : "✉️"}</span>
            {/* 휴대폰에서는 짧게 써서 CSV·직접 추가와 한 줄에 둔다 */}
            <span className="sm:hidden">{meta ? meta.label : "보내기"}</span>
            <span className="hidden sm:inline">{meta ? `${meta.label} 메일` : "고객에게 보내기"}</span>
            <span aria-hidden="true" className={`text-xs transition-transform ${menuOpen ? "rotate-180" : ""}`}>▾</span>
          </button>
          {menuOpen && (
            <div role="menu" aria-label="고객에게 보낼 메일 종류" className="absolute left-0 top-full z-30 mt-1.5 w-[min(21rem,calc(100vw-2.5rem))] rounded-2xl border border-ink/10 bg-white p-1.5 shadow-[0_18px_40px_-18px_rgba(10,15,28,0.35)]">
              {CAMPAIGN_KINDS.map((k) => {
                const on = k.kind === active;
                return (
                  <button
                    key={k.kind}
                    type="button"
                    role="menuitem"
                    aria-current={on ? "true" : undefined}
                    onClick={() => { setActive(k.kind); setMenuOpen(false); setPreview(null); setResult({}); }}
                    className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left ${on ? "holo text-planet-ink" : "hover:bg-sky-0"}`}
                  >
                    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky-0 text-base">{k.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">{k.label}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-mute">{k.hint}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {actions && <div className="ml-auto flex gap-1.5">{actions}</div>}
      </div>
      {current && meta && (
        <div role="region" aria-label={`${meta.label} 메일`} className="border-t border-ink/10">
          <div className="holo holo-dots flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 px-3 py-3 sm:px-4">
            <div className="min-w-0">
              <p className="text-sm font-black"><span aria-hidden="true">{meta.icon}</span> {meta.label} 메일</p>
              <p className="mt-0.5 text-xs text-ink/70">{meta.hint}</p>
            </div>
            <button type="button" onClick={() => { setActive(null); setPreview(null); setResult({}); }} className="inline-flex min-h-9 items-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink">닫기</button>
          </div>
          <div className="grid gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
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
              {active === "profile" && <p className="rounded-xl bg-sky-0 px-3 py-2 text-xs text-mute">멘토 사진, 소개, 전문 분야 3가지, 주요 경력 4줄과 &lsquo;프로필 전체 보기&rsquo; 버튼이 자동으로 들어갑니다.</p>}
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

            <div className="min-w-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-black text-mute">받는 사람 ({chosen.length}명 · 지금 목록 기준, 한 번에 {active === "docs" ? MAX_DOCUMENT_RECIPIENTS : MAX_CAMPAIGN_RECIPIENTS}명까지)</p>
                <div className="flex gap-2 text-[11px] font-bold text-planet-ink">
                  <button type="button" onClick={() => setPicked(new Set(pickable.map((c) => c.email)))}>모두 선택</button>
                  <button type="button" onClick={() => setPicked(new Set())}>모두 해제</button>
                </div>
              </div>
              <ul className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-ink/10 p-1.5">
                {contacts.map((c) => (
                  <li key={c.key}>
                    <label className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${c.unsubscribed ? "opacity-50" : "cursor-pointer hover:bg-sky-0"}`}>
                      <input type="checkbox" disabled={c.unsubscribed} checked={picked.has(c.email)} onChange={() => toggle(c.email)} className="size-4 accent-planet-ink" />
                      <b className="truncate">{c.org || c.person}</b>
                      <span className="min-w-0 truncate text-xs text-mute">{c.org ? `${c.person}${c.title ? ` ${c.title}` : ""}` : c.email}</span>
                      {c.unsubscribed && <span className="ml-auto shrink-0 text-[10px] font-bold text-[#9a3030]">수신거부</span>}
                    </label>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-mute">위쪽 검색·필터로 목록을 좁힌 뒤 &lsquo;모두 선택&rsquo;하면 편합니다. 보낸 뒤에는 고객마다 기록이 남습니다.</p>
              {!mailReady && <p className="text-xs font-semibold text-[#9a3030]">이 서버에 메일 발송 설정이 필요합니다.</p>}
              <div className="flex flex-wrap gap-1.5">
                <button type="button" disabled={busy} onClick={() => run("preview")} className={btn}>미리보기</button>
                <button type="button" disabled={busy || !mailReady} onClick={() => run("test")} className={btn}>나에게 테스트</button>
                <button type="button" disabled={busy || !mailReady || !chosen.length} onClick={() => run("send")} className={dark}>{busy ? "처리 중…" : sendButtonLabel(sendAt, `${chosen.length}명에게 보내기`)}</button>
                {mailReady && <ScheduleToggle value={sendAt} onChange={setSendAt} disabled={busy} shape="inline-flex min-h-9 items-center rounded-full px-3.5 text-xs font-bold" />}
              </div>
              {mailReady && <ScheduleFields value={sendAt} onChange={setSendAt} disabled={busy} />}
              {result.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{result.error}</p>}
              {result.text && <p role="status" className="text-xs font-semibold text-[#1d6a45]">✓ {result.text}</p>}
            </div>

            {preview?.html && (
              <div className="overflow-hidden rounded-2xl border border-ink/10 lg:col-span-2">
                <div className="flex items-center justify-between gap-2 bg-sky-0 px-3 py-2">
                  <p className="min-w-0 truncate text-xs font-bold">{preview.subject}</p>
                  <button type="button" onClick={() => setPreview(null)} className="shrink-0 text-xs font-bold text-mute hover:text-ink">미리보기 닫기</button>
                </div>
                <iframe title="메일 미리보기" srcDoc={preview.html} sandbox="" className="h-[70dvh] w-full bg-[#eef3ff]" />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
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
        올려 둔 서류가 없습니다. <a href={settings} className="underline underline-offset-2">설정 탭 → 보낼 서류</a>에서 먼저 올려 주세요.
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-bold">첨부할 서류</p>
        <a href={settings} className="text-[11px] font-bold text-planet-ink">서류 관리 →</a>
      </div>
      <ul className="space-y-1 rounded-xl border border-ink/10 p-1.5">
        {list.map((d) => (
          <li key={d.id}>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-sky-0">
              <input type="checkbox" checked={ids.includes(d.id)} onChange={() => toggle(d.id)} className="size-4 accent-planet-ink" />
              <b className="min-w-0 flex-1 truncate">{d.name}</b>
              <span className="shrink-0 text-xs text-mute">{fileSize(d.size)}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className={`text-[11px] ${total > MAX_MAIL_DOCUMENT_BYTES ? "font-bold text-[#9a3030]" : "text-mute"}`}>
        {ids.length}개 · 합계 {fileSize(total)} (한 통에 {fileSize(MAX_MAIL_DOCUMENT_BYTES)}까지) · 메일에 멘토 사진·소개와 &lsquo;멘토 프로필 보기&rsquo; 버튼이 함께 들어갑니다.
      </p>
    </div>
  );
}
