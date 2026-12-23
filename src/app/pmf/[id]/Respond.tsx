"use client";

import { LoginLink } from "@/components/member/LoginLink";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { MET, SWITCH, type Met, type Summary, type Switch } from "@/lib/pmf/showroom";
import planet from "@/components/ui/planet.module.css";
import { tone } from "../_ui/Shell";
import { ERRORS, postShowroom, showroomApi } from "../useShowroom";

type View = {
  member: { role: string; name: string } | null;
  own?: boolean;
  canNote?: boolean;
  mine?: { met: Met; now: string; switch: Switch; version: number } | null;
  voices?: { now: string; met: Met; switch: Switch }[] | null;
  versions?: { version: number; summary: Summary }[] | null;
};

const WEAK = {
  1: "상황에 공감하는 사람이 적어요. '이런 분께 · 이럴 때'를 더 좁고 구체적으로 바꿔 보세요.",
  3: "상황은 겪지만 바꿀 이유가 약해요. 지금 쓰는 방법보다 무엇이 나아지는지 숫자로 보여 주세요.",
} as const;

/** 상세페이지 오른쪽 아래: 회원은 경험으로 답하고, 올린 사람은 한 줄 경험과 버전별 점수를 본다 */
export function Respond({ id }: { id: string }) {
  const router = useRouter();
  const [view, setView] = useState<View | null>(null);
  const load = useCallback(() => {
    fetch(`${showroomApi}?post=${encodeURIComponent(id)}`, { credentials: "same-origin", cache: "no-store" })
      .then(r => r.json()).then(setView).catch(() => setView({ member: null }));
  }, [id]);
  useEffect(load, [load]);

  if (!view) return <div className="mt-4 h-40 animate-pulse rounded-3xl bg-sky-1" />;
  if (!view.member) return (
    <div className="mt-4 rounded-3xl border border-ink/15 p-5">
      <p className="font-bold">이 상황을 겪어 봤나요?</p>
      <p className="mt-1 text-sm text-mute">로그인하면 세 질문에 내 경험으로 답할 수 있어요. 1분이면 돼요.</p>
      <LoginLink className={`${planet.night} mt-4 inline-flex min-h-11 items-center rounded-full bg-[#112249] px-5 text-sm font-bold text-white`}>로그인하고 답하기</LoginLink>
    </div>
  );
  return (
    <>
      {view.own ? <Founder id={id} view={view} /> : <Answer id={id} mine={view.mine ?? null} done={() => { load(); router.refresh(); }} />}
      {view.canNote && <Note id={id} done={() => router.refresh()} />}
    </>
  );
}

function Answer({ id, mine, done }: { id: string; mine: View["mine"]; done: () => void }) {
  const [met, setMet] = useState<Met | "">(mine?.met ?? "");
  const [now, setNow] = useState(mine?.now ?? "");
  const [sw, setSw] = useState<Switch | "">(mine?.switch ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!met) { setMsg({ ok: false, text: "01번을 골라 주세요." }); return; }
    if (!sw) { setMsg({ ok: false, text: "03번을 골라 주세요." }); return; }
    setBusy(true);
    const r = await postShowroom({ action: "respond", post: id, met, now, switch: sw });
    setBusy(false);
    if (r.ok) { setMsg({ ok: true, text: "경험을 나눠 주셔서 고마워요. 창업자에게 큰 도움이 돼요." }); done(); }
    else setMsg({ ok: false, text: ERRORS[r.error ?? ""] ?? "보내지 못했어요. 잠시 뒤 다시 시도해 주세요." });
  }
  const chip = (on: boolean) => `cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-semibold ${on ? "border-ink bg-ink text-white" : "border-ink/15 text-mute hover:border-ink/40"}`;
  return (
    <form onSubmit={submit} className="mt-4 rounded-3xl border border-ink/15 p-5" noValidate>
      <p className="font-bold">{mine ? "내 응답 고치기" : "내 경험으로 답하기"}</p>
      <fieldset className="mt-4">
        <legend className="text-sm font-semibold">01 이런 상황을 겪어 봤나요?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(MET) as Met[]).map(k => <label key={k} data-fx="wave" style={{ "--tone": "#b04cf0" } as React.CSSProperties} className={chip(met === k)}><input type="radio" name="met" className="sr-only" checked={met === k} onChange={() => { setMet(k); setMsg(null); }} />{MET[k]}</label>)}
        </div>
      </fieldset>
      <label className="mt-4 block text-sm font-semibold" htmlFor={`now-${id}`}>02 지금은 어떻게 해결하나요? <span className="font-normal text-mute">(선택 · 창업자에게만 보여요)</span></label>
      <input id={`now-${id}`} maxLength={80} value={now} onChange={e => setNow(e.target.value)} placeholder="시술 끝나고 몰아서 답해요"
        className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-[15px] placeholder:text-mute/60 focus:border-planet-ink focus:outline-none" />
      <fieldset className="mt-4">
        <legend className="text-sm font-semibold">03 이 제품이면 바꾸시겠어요?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(SWITCH) as Switch[]).map(k => <label key={k} data-fx="wave" style={{ "--tone": "#b04cf0" } as React.CSSProperties} className={chip(sw === k)}><input type="radio" name="switch" className="sr-only" checked={sw === k} onChange={() => { setSw(k); setMsg(null); }} />{SWITCH[k]}</label>)}
        </div>
      </fieldset>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-4 text-sm ${msg.ok ? "text-[#0b7a63]" : "text-[#c2364b]"}`}>{msg.text}</p>}
      <button disabled={busy} className={`${planet.night} mt-5 inline-flex min-h-11 items-center rounded-full bg-[#112249] px-6 text-sm font-bold text-white disabled:opacity-60`}>
        {busy ? "보내는 중…" : mine ? "다시 보내기" : "경험 보내기"}
      </button>
    </form>
  );
}

function Founder({ id, view }: { id: string; view: View }) {
  const current = view.versions?.at(-1)?.summary;
  return (
    <div className="mt-4 rounded-3xl border border-[#7b4fd6]/30 bg-[#f4eefe] p-5">
      <div className="flex items-center justify-between">
        <p className="font-bold">내가 올린 아이디어예요</p>
        <Link href={`/pmf/new?edit=${id}`} className="text-sm font-bold hover:underline">고쳐 올리기</Link>
      </div>
      {current?.weakest && <p className="mt-2 text-sm text-ink/80"><b style={{ color: tone }}>다음 한 걸음 · </b>{WEAK[current.weakest]}</p>}
      <h3 className="mt-4 text-sm font-semibold">지금 쓰는 방법 (한 줄 경험)</h3>
      {view.voices?.length ? (
        <ul className="mt-2 space-y-1.5 text-sm">
          {view.voices.map((v, i) => <li key={i} className="rounded-xl bg-sky-1 px-3 py-2">“{v.now}” <span className="text-xs text-mute">· {MET[v.met]} · {SWITCH[v.switch]}</span></li>)}
        </ul>
      ) : <p className="mt-1 text-sm text-mute">아직 한 줄 경험이 없어요.</p>}
      {view.versions && view.versions.length > 1 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">버전별 공명</h3>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {view.versions.map(v => <li key={v.version} className="rounded-full border border-ink/15 px-3 py-1">v{v.version} · {v.summary.resonance}% <span className="text-mute">({v.summary.responses}명)</span></li>)}
          </ul>
        </>
      )}
    </div>
  );
}

function Note({ id, done }: { id: string; done: () => void }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await postShowroom({ action: "note", post: id, text });
    setMsg(r.ok ? (text.trim() ? "한마디를 남겼어요." : "한마디를 지웠어요.") : ERRORS[r.error ?? ""] ?? "남기지 못했어요.");
    if (r.ok) done();
  }
  return (
    <form onSubmit={submit} className="mt-4 rounded-3xl border border-[#0b7a63]/25 p-5">
      <label htmlFor={`note-${id}`} className="font-bold text-[#0b7a63]">멘토 한마디 남기기</label>
      <textarea id={`note-${id}`} rows={3} maxLength={200} value={text} onChange={e => setText(e.target.value)} placeholder="노쇼 비용을 숫자로 보여 주면 '조건부'가 '살래요'로 바뀔 거예요."
        className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-3.5 py-2.5 text-[15px] placeholder:text-mute/60 focus:border-planet-ink focus:outline-none" />
      <div className="mt-3 flex items-center gap-3">
        <button className="rounded-full border border-[#0b7a63]/50 px-4 py-2 text-sm font-bold text-[#0b7a63]">남기기</button>
        <span role="status" className="text-sm text-mute">{msg}</span>
      </div>
      <p className="mt-2 text-xs text-mute">비우고 남기면 내 한마디가 지워져요.</p>
    </form>
  );
}
