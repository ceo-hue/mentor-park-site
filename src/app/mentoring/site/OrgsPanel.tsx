"use client";

import { useState, useTransition } from "react";
import { Pill, SectionLabel, T } from "@/app/mentoring/ui";
import { approveOrgApplication, dismissApplication, setOrgAccount, type SiteActionResult } from "./actions";
import { dotDate } from "./format";
import type { ApplicationRow, OrgPersonRow, OrgsData } from "./types";

/**
 * 사이트 관리 → 기관 탭.
 * - 가입 신청: 회원이 MY에서 보낸 기관 · 멘토 신청. 기관은 프로그램을 골라 승인하면 그 프로그램 보고 담당자로 초대된다
 * - 기관 담당자: 프로그램 보고 초대와 멘토링 담당자를 사람별로 모아 본다
 */
export function OrgsPanel({ data }: { data: OrgsData }) {
  const waiting = data.applications.filter((a) => !a.done);
  const done = data.applications.filter((a) => a.done);
  return (
    <section aria-labelledby="site-orgs-heading">
      <SectionLabel id="site-orgs-heading" en="AGENCIES" ko="기관 가입 신청과 담당자를 관리합니다" />

      <h3 className={`mt-6 ${T.heading}`}>가입 신청 <span className="tabular-nums text-mute">{waiting.length}건</span></h3>
      {waiting.length ? (
        <ul className="mt-3 grid gap-3">
          {waiting.map((a) => (
            <li key={`${a.kind}:${a.email}`}>
              <Application a={a} options={data.programOptions} disabled={!data.settingsReady} />
            </li>
          ))}
        </ul>
      ) : (
        <p className={`motion-surface mt-3 px-5 py-6 ${T.small} text-mute`}>새 가입 신청이 없습니다. 회원이 MY에서 기관 · 멘토 신청을 보내면 여기에 보입니다.</p>
      )}

      <h3 className={`mt-10 ${T.heading}`}>기관 담당자 <span className="tabular-nums text-mute">{data.people.length}명</span></h3>
      <p className={`mt-1 ${T.small} text-mute`}>기관 계정이 있으면 기관 워크스페이스에서 프로그램을 직접 엽니다. <b>신뢰 기관</b>을 켜면 그 기관이 연 프로그램은 운영자 승인 없이 바로 게시됩니다 (정부사업 운영 기관처럼 사업성 정보를 올리지 않는 곳).</p>
      {data.people.length ? (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {data.people.map((p) => (
            <li key={p.email} className="motion-surface min-w-0 p-4 sm:p-5">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className={T.strong}>{p.name}</span>
                <span className={`${T.small} text-mute`}>{[p.org, p.title].filter(Boolean).join(" · ")}</span>
              </p>
              <p className={`mt-0.5 truncate ${T.caption} text-mute`}>{p.email}</p>
              <AccountControls p={p} disabled={!data.settingsReady} />
              {p.programs.length > 0 && (
                <div className="mt-3">
                  <p className={`${T.caption} font-bold text-mute`}>보고 받는 프로그램</p>
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {p.programs.map((x) => <li key={x.slug}><Pill tone="blue">{x.name}</Pill></li>)}
                  </ul>
                </div>
              )}
              {p.mentorings.length > 0 && (
                <div className="mt-3">
                  <p className={`${T.caption} font-bold text-mute`}>담당 멘토링</p>
                  <ul className="mt-1 grid gap-1">
                    {p.mentorings.map((m) => (
                      <li key={m.id} className={`${T.small}`}>
                        {m.name} <span className="text-mute">· {m.mentorName}{m.via ? ` · ${m.via}에서` : ""}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className={`motion-surface mt-3 px-5 py-6 ${T.small} text-mute`}>아직 기관 담당자가 없습니다.</p>
      )}

      {done.length > 0 && (
        <details className="mt-10">
          <summary className={`cursor-pointer ${T.strong} text-mute`}>처리한 신청 {done.length}건</summary>
          <ul className="mt-3 grid gap-2">
            {done.map((a) => (
              <li key={`${a.kind}:${a.email}`} className={`flex flex-wrap items-baseline gap-x-2 rounded-xl border border-ink/10 px-4 py-2.5 ${T.small}`}>
                <Pill tone={a.done?.how === "approved" ? "blue" : "soft"}>{a.done?.how === "approved" ? "승인" : "넘김"}</Pill>
                <span className="font-bold">{a.name}</span>
                <span className="text-mute">{a.kind === "org" ? "기관" : "멘토"} · {a.org}</span>
                {a.done?.program && <span className="text-mute">· {a.done.program}</span>}
                <span className="ml-auto text-mute">{dotDate(a.done?.at.slice(0, 10))}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Application({ a, options, disabled }: { a: ApplicationRow; options: OrgsData["programOptions"]; disabled: boolean }) {
  const open = options.filter((o) => !o.done);
  const [program, setProgram] = useState("");
  const [trusted, setTrusted] = useState(false);
  const [result, setResult] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();
  const approve = () => {
    const name = options.find((o) => o.slug === program)?.name ?? "";
    if (!window.confirm(`${a.name} 님을 기관 회원으로 승인할까요?${name ? ` '${name}' 보고 담당자로도 초대합니다.` : ""}${trusted ? " 신뢰 기관이라 만든 프로그램이 바로 게시됩니다." : ""} 안내 메일이 갑니다.`)) return;
    setResult(null);
    start(async () => setResult(await approveOrgApplication(a.email, program, trusted)));
  };
  const dismiss = () => {
    setResult(null);
    start(async () => setResult(await dismissApplication(a.kind, a.email)));
  };
  const button = `inline-flex min-h-10 items-center rounded-full px-4 ${T.small} font-bold disabled:opacity-50`;
  return (
    <article className="motion-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={a.kind === "org" ? "blue" : "ink"}>{a.kind === "org" ? "기관 담당자" : "멘토"}</Pill>
        <span className={`${T.caption} text-mute`}>{dotDate(a.at.slice(0, 10))} 신청</span>
      </div>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <span className={T.heading}>{a.name}</span>
        <span className={`${T.small} text-mute`}>{[a.org, a.title].filter(Boolean).join(" · ")}</span>
      </p>
      <p className={`mt-1 ${T.small} text-mute`}>{[a.email, a.phone].filter(Boolean).join(" · ")}</p>
      {a.note && <p className={`mt-2 whitespace-pre-wrap rounded-xl bg-sky-0 px-3 py-2 ${T.small}`}>{a.note}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {a.kind === "org" ? (
          <>
            <select value={program} onChange={(e) => setProgram(e.target.value)} disabled={disabled || pending} aria-label="보고 초대할 프로그램 (선택)"
              className={`min-h-10 max-w-full rounded-xl border border-ink/15 bg-white px-3 ${T.small}`}>
              <option value="">프로그램 보고 초대 없이</option>
              {[...open, ...options.filter((o) => o.done)].map((o) => <option key={o.slug} value={o.slug}>{o.name}{o.done ? " (지난 프로그램)" : ""}</option>)}
            </select>
            <label className={`inline-flex min-h-10 items-center gap-2 ${T.small} font-semibold`}>
              <input type="checkbox" checked={trusted} onChange={(e) => setTrusted(e.target.checked)} className="size-4 accent-planet-ink" />
              신뢰 기관 (승인 없이 바로 게시)
            </label>
            <button type="button" onClick={approve} disabled={disabled || pending} className={`${button} bg-planet-ink text-white hover:brightness-110`}>
              {pending ? "처리 중…" : "기관 승인"}
            </button>
          </>
        ) : (
          <p className={`${T.small} text-mute`}>멘토 탭에서 멘토를 등록하고 로그인 이메일을 넣으면 승인됩니다.</p>
        )}
        <button type="button" onClick={dismiss} disabled={disabled || pending} className={`${button} border border-ink/15 bg-white text-mute hover:text-ink`}>
          {a.kind === "org" ? "넘기기" : "처리함으로"}
        </button>
      </div>
      {result && <p role={result.error ? "alert" : "status"} className={`mt-2 ${T.small} font-semibold ${result.error ? "text-[#9a3030]" : "text-[#1d6a45]"}`}>{result.error ?? result.message}</p>}
    </article>
  );
}

/** 기관 계정 만들기 · 신뢰 기관 스위치 */
function AccountControls({ p, disabled }: { p: OrgPersonRow; disabled: boolean }) {
  const [trusted, setTrusted] = useState(Boolean(p.account?.trusted));
  const [result, setResult] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();
  const create = () => {
    if (!window.confirm(`${p.name} 님에게 기관 계정을 만들까요? 기관 워크스페이스에서 프로그램을 직접 열 수 있게 됩니다.`)) return;
    setResult(null);
    start(async () => setResult(await setOrgAccount(p.email, { create: { name: p.name, org: p.org, title: p.title } })));
  };
  const toggle = () => {
    const next = !trusted;
    if (next && !window.confirm(`${p.org || p.name}을 신뢰 기관으로 정할까요? 이 기관이 여는 프로그램은 운영자 승인 없이 바로 게시됩니다.`)) return;
    setTrusted(next);
    setResult(null);
    start(async () => {
      const r = await setOrgAccount(p.email, { trusted: next });
      setResult(r);
      if (r.error) setTrusted(!next);
    });
  };
  return (
    <div className="mt-3 rounded-xl bg-sky-0 px-3 py-2.5">
      {p.account ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`${T.small}`}>
            <b>기관 계정</b> <span className="text-mute">· 연 프로그램 {p.opened}개</span>
          </span>
          <button type="button" role="switch" aria-checked={trusted} disabled={disabled || pending} onClick={toggle}
            className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 ${T.small} font-bold disabled:opacity-50 ${trusted ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white text-mute hover:text-ink"}`}>
            <span aria-hidden="true" className={`relative inline-block h-4 w-7 rounded-full ${trusted ? "bg-white/40" : "bg-ink/15"}`}>
              <span className={`absolute top-0.5 size-3 rounded-full bg-white shadow transition-all ${trusted ? "left-3.5" : "left-0.5"}`} />
            </span>
            신뢰 기관 {trusted ? "· 바로 게시" : "· 검토 후 게시"}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`${T.small} text-mute`}>보고만 받는 담당자 (프로그램을 열 수 없음)</span>
          <button type="button" disabled={disabled || pending} onClick={create} className={`inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-3 ${T.small} font-bold hover:border-planet-ink disabled:opacity-50`}>기관 계정 만들기</button>
        </div>
      )}
      {result && <p role={result.error ? "alert" : "status"} className={`mt-1.5 ${T.caption} font-semibold ${result.error ? "text-[#9a3030]" : "text-[#1d6a45]"}`}>{result.error ?? result.message}</p>}
    </div>
  );
}
