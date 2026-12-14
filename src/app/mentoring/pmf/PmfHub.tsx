"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { useOnChange } from "../useOnChange";
import {
  PMF_CAREER_MIN, PMF_FORMATS, PMF_FORMAT_LABEL, PMF_KIND_LABEL, PMF_LIMITS, PMF_STATUS_LABEL,
  type PmfKind, type PmfMember, type PmfPublicMember, type PmfRequestStatus,
} from "@/lib/mentoring/pmf";
import { answerPmfRequest, cancelPmfRequest, joinPmf, leavePmf, savePmfProfile, sendPmfRequest, setPmfShareHistory, setPmfStatus, type PmfState } from "./actions";
import type { History } from "@/lib/mentoring/network";
import { NetworkHistory } from "../NetworkHistory";

export type PmfRequestView = {
  id: string;
  /** 내가 보낸 요청이면 true */
  sent: boolean;
  status: PmfRequestStatus;
  message: string;
  reply: string;
  created_at: string;
  decided_at: string | null;
  /** 상대 (나갔으면 null) */
  other: PmfPublicMember | null;
};
type Prefill = { kind: PmfKind; name: string; company: string; title: string; item: string; phone: string };
type Tab = "people" | "received" | "sent" | "connected" | "profile";

const input = "mt-1 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";
const kst = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" });
const day = (iso: string) => kst.format(new Date(iso));
const STATUS_TONE: Record<PmfRequestStatus, string> = {
  requested: "bg-[#fff5e4] text-[#865510]",
  accepted: "bg-[#e7f6ee] text-[#1d6a45]",
  declined: "bg-ink/10 text-mute",
  cancelled: "bg-ink/10 text-mute",
};

/** 폼을 transition 안에서 보낸다 (useActionState와 함께) */
function useSubmit(action: (d: FormData) => void) {
  const [, start] = useTransition();
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    start(() => action(data));
  };
}

export function PmfHub({ token, email, me, prefill, members, requests, myHistory }: {
  token: string;
  email: string;
  me: PmfMember | null;
  prefill: Prefill | null;
  members: PmfPublicMember[];
  requests: PmfRequestView[];
  myHistory: History | null;
}) {
  const received = requests.filter((r) => !r.sent);
  const sent = requests.filter((r) => r.sent);
  const waiting = received.filter((r) => r.status === "requested");
  const connected = requests.filter((r) => r.status === "accepted" && r.other);
  const [tab, setTab] = useState<Tab>(waiting.length ? "received" : "people");

  if (!me) return <Join token={token} email={email} prefill={prefill} count={members.length} />;

  const tabs: [Tab, string, number?][] = [
    ["people", "참여자", members.length],
    ["received", "받은 요청", waiting.length || undefined],
    ["sent", "보낸 요청"],
    ["connected", "연결됨", connected.length || undefined],
    ["profile", "내 프로필"],
  ];
  return (
    <main className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-16 items-end overflow-hidden px-5 pb-1.5" aria-hidden="true">
          <span className="font-display text-4xl leading-none text-white/90">PMF NETWORK</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-2 px-5 pt-4 sm:px-6">
          <div>
            <p className="motion-kicker">PMF 인터뷰 네트워크</p>
            <h1 className="mt-1 text-xl font-black">{me.name}님{me.company ? ` · ${me.company}` : ""}</h1>
          </div>
          <p className="text-xs text-mute">참여자끼리만 프로필이 보이고, 연락처는 수락한 두 사람에게만 공개됩니다.</p>
        </div>
        {me.status === "paused" && <Paused token={token} />}
        <nav role="tablist" aria-label="PMF 네트워크 메뉴" className="mt-3 flex gap-1 overflow-x-auto border-b border-ink/10 px-3 sm:px-4">
          {tabs.map(([id, label, n]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm font-bold ${tab === id ? "holo rounded-t-xl border-planet-ink text-planet-ink" : "border-transparent text-mute hover:text-ink"}`}>
              {label}
              {n != null && <span className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${id === "received" ? "bg-[#865510] text-white" : "bg-sky-1 text-planet-ink"}`}>{n}</span>}
            </button>
          ))}
        </nav>
        <div className="p-4 sm:p-5">
          {tab === "people" && !me.share_history && (
            <p className="mb-3 rounded-xl bg-sky-0 px-3 py-2 text-xs leading-relaxed text-mute">
              <b className="text-ink">연결 기록</b> · 내 프로필에서 &lsquo;내 연결 기록 공개&rsquo;를 켜면, 공개한 참여자끼리 서로 어떤 프로그램에 참여했고 어느 멘토를 만났고 누구 소개로 연결됐는지 볼 수 있습니다.{" "}
              <button type="button" onClick={() => setTab("profile")} className="font-bold text-planet-ink hover:underline">설정하기 ›</button>
            </p>
          )}
          {tab === "people" && <People token={token} members={members} requests={requests} canRequest={me.status === "active"} onGo={setTab} />}
          {tab === "received" && <Received token={token} list={received} />}
          {tab === "sent" && <Sent token={token} list={sent} />}
          {tab === "connected" && <Connected list={connected} />}
          {tab === "profile" && <Profile token={token} me={me} myHistory={myHistory} />}
        </div>
      </section>
    </main>
  );
}

/* ---------- 참여 전: 안내 + 동의 + 프로필 ---------- */
function Join({ token, email, prefill, count }: { token: string; email: string; prefill: Prefill | null; count: number }) {
  return (
    <main className="mx-auto max-w-2xl px-5 pt-8 md:px-8">
      <section className="motion-surface overflow-hidden">
        <div className="holo relative flex h-20 items-end overflow-hidden px-6 pb-2" aria-hidden="true">
          <span className="font-display text-5xl leading-none text-white/90">PMF</span>
          <span className="dots absolute inset-0 opacity-40" />
        </div>
        <div className="p-6 md:p-8">
          <p className="motion-kicker">PMF 인터뷰 네트워크 참여</p>
          <h1 className="mt-2 text-2xl font-black">{prefill?.name ? `${prefill.name}님, ` : ""}서로의 고객이 되어 주세요</h1>
          <p className="mt-3 text-sm leading-relaxed text-mute">
            지금 {count}명이 참여하고 있습니다. 프로필을 공개하면 다른 참여자가 내 경력과 아이템을 보고 인터뷰를 요청하고, 나도 다른 참여자에게 요청할 수 있습니다.
          </p>
          <ul className="mt-4 grid gap-1.5 rounded-2xl bg-sky-0 p-4 text-sm">
            <li>✓ 공개: 이름, 회사·직함, 아이템, 타깃 고객, <b>상세 경력</b>, 알고 싶은 것, 도울 수 있는 것</li>
            <li>✓ 비공개: 이메일({email}), 휴대폰 — <b>인터뷰를 수락한 상대에게만</b> 알려 드립니다</li>
            <li>✓ 언제든 잠시 쉬거나 나갈 수 있습니다</li>
          </ul>
          <ProfileForm token={token} initial={prefill ? { ...prefill, target: "", career: "", ask: "", offer: "", formats: ["remote"] } : null} join />
        </div>
      </section>
    </main>
  );
}

type ProfileValues = Pick<PmfMember, "name" | "company" | "title" | "item" | "target" | "career" | "ask" | "offer" | "formats" | "phone">;

function ProfileForm({ token, initial, join }: { token: string; initial: ProfileValues | null; join?: boolean }) {
  const [state, action, pending] = useActionState<PmfState, FormData>(join ? joinPmf : savePmfProfile, {});
  const [career, setCareer] = useState(initial?.career ?? "");
  const submit = useSubmit(action);
  return (
    <form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="token" value={token} />
      <label className="text-xs font-bold">이름 *<input name="name" required maxLength={PMF_LIMITS.name} defaultValue={initial?.name} className={input} /></label>
      <label className="text-xs font-bold">회사<input name="company" maxLength={PMF_LIMITS.company} defaultValue={initial?.company} className={input} /></label>
      <label className="text-xs font-bold">직함<input name="title" maxLength={PMF_LIMITS.title} defaultValue={initial?.title} placeholder="예: 대표, CTO" className={input} /></label>
      <label className="text-xs font-bold">아이템·사업 한 줄<input name="item" maxLength={PMF_LIMITS.item} defaultValue={initial?.item} placeholder="예: 소상공인 세무 자동화 앱" className={input} /></label>
      <label className="text-xs font-bold sm:col-span-2">타깃 고객<input name="target" maxLength={PMF_LIMITS.target} defaultValue={initial?.target} placeholder="예: 직원 5명 이하 음식점 사장님, B2B SaaS 구매 담당자" className={input} /></label>
      <label className="text-xs font-bold sm:col-span-2">
        상세 경력 * <span className="font-semibold text-mute">· 다른 참여자가 이걸 보고 인터뷰를 요청합니다</span>
        <textarea name="career" required rows={6} maxLength={PMF_LIMITS.career} value={career} onChange={(e) => setCareer(e.target.value)} placeholder={"예:\n2018~2022 ○○카드 B2B 영업 (가맹점 300곳 관리)\n2022~ 세무 자동화 스타트업 창업, 예비창업패키지 선정\n외식업 사장님 인터뷰 40회 진행"} className={input} />
        <span className={`mt-0.5 block text-right text-[11px] tabular-nums ${career.trim().length < PMF_CAREER_MIN ? "text-[#9a4b14]" : "text-mute"}`}>{career.trim().length}자{career.trim().length < PMF_CAREER_MIN ? ` · ${PMF_CAREER_MIN}자 이상` : ""}</span>
      </label>
      <label className="text-xs font-bold">인터뷰에서 알고 싶은 것<textarea name="ask" rows={3} maxLength={PMF_LIMITS.ask} defaultValue={initial?.ask} placeholder="예: 지금 세무를 어떻게 처리하는지, 월 얼마까지 낼 의향이 있는지" className={input} /></label>
      <label className="text-xs font-bold">인터뷰 상대로 도울 수 있는 것<textarea name="offer" rows={3} maxLength={PMF_LIMITS.offer} defaultValue={initial?.offer} placeholder="예: 카드사·금융 B2B 구매 결정 과정, 외식업 현장 경험" className={input} /></label>
      <fieldset className="text-xs font-bold">
        <legend>인터뷰 방식</legend>
        <div className="mt-1.5 flex flex-wrap gap-3">
          {PMF_FORMATS.map((f) => (
            <label key={f} className="inline-flex items-center gap-1.5 font-semibold">
              <input type="checkbox" name="formats" value={f} defaultChecked={(initial?.formats ?? ["remote"]).includes(f)} className="size-4 accent-planet-ink" />
              {PMF_FORMAT_LABEL[f]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="text-xs font-bold">휴대폰 <span className="font-semibold text-mute">· 수락한 상대에게만</span><input name="phone" maxLength={PMF_LIMITS.phone} defaultValue={initial?.phone} placeholder="선택" className={input} /></label>
      {join && (
        <label className="flex items-start gap-2 rounded-xl bg-[#fffaf5] p-3 text-xs font-semibold leading-relaxed sm:col-span-2">
          <input type="checkbox" name="consent" required className="mt-0.5 size-4 shrink-0 accent-planet-ink" />
          위 프로필(이름·회사·직함·아이템·타깃 고객·상세 경력 등)이 PMF 네트워크에 참여한 멘토·멘티에게 공개되는 데 동의합니다. 이메일과 휴대폰은 내가 수락한 인터뷰 상대에게만 공개됩니다.
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <button type="submit" disabled={pending} className="min-h-11 rounded-full bg-ink px-6 text-sm font-bold text-white hover:bg-planet-ink disabled:opacity-60">{pending ? "저장 중…" : join ? "동의하고 참여하기" : "프로필 저장"}</button>
        {state.error && <span role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</span>}
        {state.message && <span role="status" className="text-xs font-semibold text-[#1d6a45]">{state.message}</span>}
      </div>
    </form>
  );
}

/* ---------- 참여자 목록 ---------- */
function People({ token, members, requests, canRequest, onGo }: { token: string; members: PmfPublicMember[]; requests: PmfRequestView[]; canRequest: boolean; onGo: (t: Tab) => void }) {
  const [kind, setKind] = useState<"all" | PmfKind>("all");
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return members.filter((m) => (kind === "all" || m.kind === kind) && (!s || [m.name, m.company, m.title, m.item, m.target, m.career, m.ask, m.offer].some((v) => v.toLowerCase().includes(s))));
  }, [members, kind, q]);
  /** 이 참여자와의 관계: 가장 최근 요청 기준 */
  const relation = (id: string) => requests.find((r) => r.other?.id === id && (r.status === "requested" || r.status === "accepted"));
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {(["all", "mentee", "mentor"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3.5 text-xs font-bold ${kind === k ? "bg-ink text-white" : "border border-ink/15 bg-white text-mute hover:text-ink"}`}>
            {k === "all" ? "전체" : PMF_KIND_LABEL[k]} <span className="tabular-nums opacity-70">{members.filter((m) => k === "all" || m.kind === k).length}</span>
          </button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="경력·아이템·고객 검색 (예: 외식업, B2B)" aria-label="참여자 검색" className="ml-auto min-h-9 w-full rounded-full border border-ink/15 bg-white px-3.5 text-sm outline-none focus:border-planet-ink sm:w-72" />
      </div>
      {shown.length === 0 ? (
        <p className="rounded-2xl bg-sky-0 px-4 py-8 text-center text-sm text-mute">{members.length ? "조건에 맞는 참여자가 없습니다." : "아직 다른 참여자가 없습니다. 함께한 멘티들에게 PMF 네트워크를 알려 주세요."}</p>
      ) : (
        <ul className="grid gap-2.5 md:grid-cols-2">
          {shown.map((m) => (
            <li key={m.id} className="min-w-0">
              <MemberCard token={token} m={m} relation={relation(m.id)} canRequest={canRequest} onGo={onGo} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MemberCard({ token, m, relation, canRequest, onGo }: { token: string; m: PmfPublicMember; relation?: PmfRequestView; canRequest: boolean; onGo: (t: Tab) => void }) {
  const [more, setMore] = useState(false);
  const [asking, setAsking] = useState(false);
  const [state, action, pending] = useActionState<PmfState, FormData>(sendPmfRequest, {});
  const submit = useSubmit(action);
  useOnChange(state, (r) => { if (r.ok) setAsking(false); });
  const long = m.career.length > 160 || m.career.split("\n").length > 4;
  return (
    <article className="flex h-full flex-col gap-2 rounded-2xl border border-ink/10 bg-white p-3.5">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-planet-ink">{PMF_KIND_LABEL[m.kind]}{m.formats.length ? ` · ${m.formats.map((f) => PMF_FORMAT_LABEL[f]).join("·")}` : ""}</p>
          <h3 className="text-base font-black wrap-anywhere">{m.name}{m.title && <span className="text-sm font-bold text-mute">{" "}{m.title}</span>}</h3>
          {m.company && <p className="text-xs font-semibold text-mute">{m.company}</p>}
        </div>
      </header>
      {(m.item || m.target) && (
        <dl className="grid gap-1 rounded-xl bg-sky-0 px-3 py-2 text-xs">
          {m.item && <div><dt className="inline font-bold text-mute">아이템 </dt><dd className="inline font-semibold">{m.item}</dd></div>}
          {m.target && <div><dt className="inline font-bold text-mute">타깃 고객 </dt><dd className="inline font-semibold">{m.target}</dd></div>}
        </dl>
      )}
      <div className="text-sm">
        <p className="text-[11px] font-black text-mute">경력</p>
        <p className={`mt-0.5 whitespace-pre-wrap leading-relaxed ${!more && long ? "line-clamp-4" : ""}`}>{m.career}</p>
        {long && <button type="button" onClick={() => setMore((v) => !v)} className="mt-0.5 text-xs font-bold text-planet-ink hover:underline">{more ? "접기" : "경력 더 보기"}</button>}
      </div>
      {m.ask && <p className="text-xs leading-relaxed"><b className="text-mute">알고 싶은 것 </b>{m.ask}</p>}
      {m.offer && <p className="text-xs leading-relaxed"><b className="text-mute">도울 수 있는 것 </b>{m.offer}</p>}
      {m.history && (m.history.programs.length > 0 || m.history.mentors.length > 0 || m.history.intros.length > 0) && (
        <details className="rounded-xl border border-ink/10 px-3 py-2 text-xs">
          <summary className="cursor-pointer font-bold text-planet-ink">
            연결 기록 · 프로그램 {m.history.programs.length} · 멘토 {m.history.mentors.length}
          </summary>
          <div className="mt-2"><NetworkHistory history={m.history} /></div>
        </details>
      )}
      <div className="mt-auto border-t border-ink/10 pt-2">
        {m.contact ? (
          <ContactLine c={m.contact} />
        ) : relation?.status === "requested" && relation.sent ? (
          <p className="text-xs font-bold text-[#865510]">요청을 보냈습니다 · 답을 기다리는 중</p>
        ) : relation?.status === "requested" ? (
          <button type="button" onClick={() => onGo("received")} className="text-xs font-bold text-planet-ink hover:underline">이 참여자가 인터뷰를 요청했습니다 · 답하기 ›</button>
        ) : asking ? (
          <form onSubmit={submit} className="grid gap-1.5">
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="to" value={m.id} />
            <textarea name="message" required minLength={10} maxLength={PMF_LIMITS.message} rows={4} autoFocus placeholder={`예: 안녕하세요, 저는 ○○를 만들고 있습니다. ${m.name}님의 경험에서 ○○를 어떻게 결정하는지 30분 정도 여쭙고 싶습니다. 화상으로 편한 시간에 뵐 수 있을까요?`} aria-label={`${m.name}님에게 보낼 요청 메시지`} className={input} />
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" disabled={pending} className="min-h-9 rounded-full bg-ink px-4 text-xs font-bold text-white hover:bg-planet-ink disabled:opacity-60">{pending ? "보내는 중…" : "요청 보내기"}</button>
              <button type="button" onClick={() => setAsking(false)} className="min-h-9 px-2 text-xs font-bold text-mute hover:text-ink">취소</button>
              {state.error && <span role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</span>}
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!canRequest} onClick={() => setAsking(true)} className="min-h-9 rounded-full bg-ink px-4 text-xs font-bold text-white hover:bg-planet-ink disabled:opacity-50">PMF 인터뷰 요청</button>
            {!canRequest && <span className="text-[11px] text-mute">잠시 쉬는 중에는 요청할 수 없습니다</span>}
            {state.message && <span role="status" className="text-xs font-semibold text-[#1d6a45]">{state.message}</span>}
          </div>
        )}
      </div>
    </article>
  );
}

function ContactLine({ c }: { c: { email: string; phone: string } }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span className="rounded-full bg-[#e7f6ee] px-2 py-0.5 font-bold text-[#1d6a45]">연결됨</span>
      <a href={`mailto:${c.email}`} className="font-bold text-planet-ink wrap-anywhere">{c.email}</a>
      {c.phone && <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="font-bold text-planet-ink">{c.phone}</a>}
    </p>
  );
}

/* ---------- 요청 ---------- */
function Who({ r }: { r: PmfRequestView }) {
  return r.other ? (
    <p className="text-sm"><b>{r.other.name}</b>{r.other.title && <span className="text-mute"> {r.other.title}</span>}{r.other.company && <span className="text-mute"> · {r.other.company}</span>} <span className="text-[11px] font-bold text-planet-ink">{PMF_KIND_LABEL[r.other.kind]}</span></p>
  ) : (
    <p className="text-sm text-mute">네트워크를 나간 참여자</p>
  );
}

function Received({ token, list }: { token: string; list: PmfRequestView[] }) {
  if (!list.length) return <p className="rounded-2xl bg-sky-0 px-4 py-8 text-center text-sm text-mute">받은 요청이 없습니다.</p>;
  const ordered = [...list].sort((a, b) => Number(b.status === "requested") - Number(a.status === "requested"));
  return (
    <ul className="grid gap-2.5">
      {ordered.map((r) => (
        <li key={r.id} className="rounded-2xl border border-ink/10 bg-white p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <Who r={r} />
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[r.status]}`}>{r.status === "requested" ? "답해 주세요" : PMF_STATUS_LABEL[r.status]} · {day(r.created_at)}</span>
          </div>
          {r.other && (r.other.item || r.other.career) && (
            <details className="mt-1.5 text-xs">
              <summary className="cursor-pointer font-bold text-planet-ink">경력·아이템 보기</summary>
              {r.other.item && <p className="mt-1"><b className="text-mute">아이템 </b>{r.other.item}</p>}
              {r.other.target && <p><b className="text-mute">타깃 고객 </b>{r.other.target}</p>}
              <p className="mt-1 whitespace-pre-wrap leading-relaxed">{r.other.career}</p>
            </details>
          )}
          <p className="mt-2 whitespace-pre-wrap rounded-xl bg-sky-0 px-3 py-2 text-sm leading-relaxed">{r.message}</p>
          {r.status === "requested" && <Answer token={token} id={r.id} />}
          {r.status === "accepted" && r.other?.contact && <div className="mt-2"><ContactLine c={r.other.contact} /></div>}
        </li>
      ))}
    </ul>
  );
}

function Answer({ token, id }: { token: string; id: string }) {
  const [state, action, pending] = useActionState<PmfState, FormData>(answerPmfRequest, {});
  const [declining, setDeclining] = useState(false);
  const submit = useSubmit(action);
  return (
    <form onSubmit={submit} className="mt-2 grid gap-1.5">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="request" value={id} />
      {declining ? (
        <>
          <input type="hidden" name="decision" value="decline" />
          <input name="reply" maxLength={PMF_LIMITS.reply} autoFocus placeholder="남길 말 (선택) · 예: 이번 달은 일정이 어려워요" aria-label="거절할 때 남길 말" className={input} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={pending} className="min-h-9 rounded-full border border-ink/15 bg-white px-4 text-xs font-bold hover:border-[#b33d3d] hover:text-[#b33d3d] disabled:opacity-60">{pending ? "보내는 중…" : "이번엔 어렵다고 답하기"}</button>
            <button type="button" onClick={() => setDeclining(false)} className="min-h-9 px-2 text-xs font-bold text-mute hover:text-ink">취소</button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="decision" value="accept" />
          <button type="submit" disabled={pending} className="min-h-9 rounded-full bg-ink px-4 text-xs font-bold text-white hover:bg-planet-ink disabled:opacity-60">{pending ? "처리 중…" : "수락하고 연락처 공개"}</button>
          <button type="button" onClick={() => setDeclining(true)} className="min-h-9 rounded-full px-3 text-xs font-bold text-mute hover:text-ink">이번엔 어려워요</button>
        </div>
      )}
      {state.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</p>}
    </form>
  );
}

function Sent({ token, list }: { token: string; list: PmfRequestView[] }) {
  if (!list.length) return <p className="rounded-2xl bg-sky-0 px-4 py-8 text-center text-sm text-mute">보낸 요청이 없습니다. &lsquo;참여자&rsquo;에서 경력을 보고 인터뷰를 요청해 보세요.</p>;
  return (
    <ul className="grid gap-2.5">
      {list.map((r) => (
        <li key={r.id} className="rounded-2xl border border-ink/10 bg-white p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <Who r={r} />
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[r.status]}`}>{PMF_STATUS_LABEL[r.status]} · {day(r.decided_at ?? r.created_at)}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap rounded-xl bg-sky-0 px-3 py-2 text-sm leading-relaxed">{r.message}</p>
          {r.status === "declined" && r.reply && <p className="mt-1.5 text-xs text-mute">남긴 말: {r.reply}</p>}
          {r.status === "accepted" && r.other?.contact && <div className="mt-2"><ContactLine c={r.other.contact} /></div>}
          {r.status === "requested" && <CancelRequest token={token} id={r.id} />}
        </li>
      ))}
    </ul>
  );
}

function CancelRequest({ token, id }: { token: string; id: string }) {
  const [state, action, pending] = useActionState<PmfState, FormData>(cancelPmfRequest, {});
  const submit = useSubmit(action);
  return (
    <form onSubmit={(e) => { if (!window.confirm("이 요청을 취소할까요?")) return e.preventDefault(); submit(e); }} className="mt-1.5 flex items-center gap-2">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="request" value={id} />
      <button type="submit" disabled={pending} className="text-xs font-bold text-mute hover:text-[#b33d3d]">요청 취소</button>
      {state.error && <span role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</span>}
    </form>
  );
}

function Connected({ list }: { list: PmfRequestView[] }) {
  if (!list.length) return <p className="rounded-2xl bg-sky-0 px-4 py-8 text-center text-sm text-mute">아직 연결된 참여자가 없습니다. 요청이 수락되면 여기에서 연락처를 볼 수 있습니다.</p>;
  return (
    <ul className="grid gap-2.5 md:grid-cols-2">
      {list.map((r) => (
        <li key={r.id} className="rounded-2xl border border-ink/10 bg-white p-3.5">
          <Who r={r} />
          {r.other?.item && <p className="mt-1 text-xs text-mute">{r.other.item}</p>}
          <p className="mt-1 text-[11px] text-mute">{r.sent ? "내가 요청" : "내가 수락"} · {day(r.decided_at ?? r.created_at)} 연결</p>
          {r.other?.contact && <div className="mt-2"><ContactLine c={r.other.contact} /></div>}
        </li>
      ))}
    </ul>
  );
}

/* ---------- 내 프로필 ---------- */
function Profile({ token, me, myHistory }: { token: string; me: PmfMember; myHistory: History | null }) {
  const [shareState, shareAction, sharing] = useActionState<PmfState, FormData>(setPmfShareHistory, {});
  const submitShare = useSubmit(shareAction);
  const [statusState, statusAction, switching] = useActionState<PmfState, FormData>(setPmfStatus, {});
  const [leaveState, leaveAction, leaving] = useActionState<PmfState, FormData>(leavePmf, {});
  const submitStatus = useSubmit(statusAction);
  const submitLeave = useSubmit(leaveAction);
  return (
    <div className="grid gap-4">
      <ProfileForm token={token} initial={me} />
      <section className="grid gap-3 rounded-2xl border border-ink/10 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-black">
              내 연결 기록 공개 <span className={me.share_history ? "text-planet-ink" : "text-mute"}>· {me.share_history ? "공개" : "비공개"}</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-mute">
              온에어플래닛에서 참여한 프로그램, 만난 멘토, 누구 소개로 연결됐는지를 공개를 켠 참여자끼리 서로 보여 줍니다. 공개를 켜야 다른 참여자의 기록도 보입니다. 연락처와 메모는 보이지 않습니다.
            </p>
          </div>
          <form onSubmit={submitShare}>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="share" value={me.share_history ? "off" : "on"} />
            <button type="submit" disabled={sharing} className={`min-h-9 rounded-full px-4 text-xs font-bold disabled:opacity-60 ${me.share_history ? "border border-ink/15 bg-white hover:border-[#b33d3d]" : "bg-planet-ink text-white hover:brightness-110"}`}>
              {me.share_history ? "비공개로 바꾸기" : "공개하기"}
            </button>
          </form>
        </div>
        {(shareState.error || shareState.message) && <p role={shareState.error ? "alert" : "status"} className={`text-xs font-semibold ${shareState.error ? "text-[#9a3030]" : "text-[#1d6a45]"}`}>{shareState.error || shareState.message}</p>}
        {myHistory && (
          <details className="text-xs">
            <summary className="cursor-pointer font-bold text-planet-ink">내 연결 기록 미리 보기 (공개하면 이렇게 보입니다)</summary>
            <div className="mt-2"><NetworkHistory history={myHistory} /></div>
          </details>
        )}
      </section>
      <div className="flex flex-wrap items-center gap-3 border-t border-ink/10 pt-4">
        <form onSubmit={submitStatus}>
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="status" value={me.status === "active" ? "paused" : "active"} />
          <button type="submit" disabled={switching} className="min-h-9 rounded-full border border-ink/15 bg-white px-4 text-xs font-bold hover:border-planet-ink disabled:opacity-60">
            {me.status === "active" ? "잠시 쉬기 (목록에서 숨기기)" : "다시 참여하기"}
          </button>
        </form>
        <form onSubmit={(e) => { if (!window.confirm("PMF 네트워크에서 나갈까요? 내 프로필이 지워지고, 답을 기다리는 요청은 닫힙니다.")) return e.preventDefault(); submitLeave(e); }}>
          <input type="hidden" name="token" value={token} />
          <button type="submit" disabled={leaving} className="min-h-9 px-2 text-xs font-bold text-mute hover:text-[#b33d3d]">네트워크에서 나가기</button>
        </form>
        {(statusState.error || leaveState.error) && <span role="alert" className="text-xs font-semibold text-[#9a3030]">{statusState.error || leaveState.error}</span>}
      </div>
    </div>
  );
}

function Paused({ token }: { token: string }) {
  const [state, action, pending] = useActionState<PmfState, FormData>(setPmfStatus, {});
  const submit = useSubmit(action);
  return (
    <form onSubmit={submit} className="mx-4 mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#fff5e4] px-3 py-2 text-xs font-semibold text-[#865510] sm:mx-5">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="status" value="active" />
      잠시 쉬는 중입니다. 다른 참여자에게 내 프로필이 보이지 않고 새 요청을 받지 않습니다.
      <button type="submit" disabled={pending} className="ml-auto rounded-full bg-ink px-3 py-1 font-bold text-white disabled:opacity-60">다시 참여하기</button>
      {state.error && <span role="alert">{state.error}</span>}
    </form>
  );
}
