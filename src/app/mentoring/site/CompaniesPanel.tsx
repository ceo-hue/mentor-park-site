"use client";

import Link from "next/link";
import { useId, useMemo, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { COMPANY_LIMITS } from "@/lib/mentoring/company";
import { CardLabel, Num, Pill, SectionLabel, T } from "../ui";
import { useOnChange } from "../useOnChange";
import { saveCompanyAdmin, type SiteActionResult } from "./actions";
import { ago, kstDot, num } from "./format";
import type { CompaniesData, CompanyRow } from "./types";

/** 목록을 한 번에 그리는 수 */
const PAGE = 30;

type Sort = "recent" | "name" | "bookings";
const SORTS: [Sort, string][] = [
  ["recent", "최근 활동순"],
  ["name", "이름순"],
  ["bookings", "예약 많은 순"],
];

/** 목록에 보일 이름: 회사 → 담당자 → 이메일 */
const nameOf = (r: CompanyRow) => r.company || r.person || r.email;
const bookingTotal = (r: CompanyRow) => r.bookings.confirmed + r.bookings.pending;
const isWebLink = (url: string) => /^https?:\/\//i.test(url);
/** 검색어가 어느 한 기업의 이메일과 똑같으면 그 기업을 펼친 채로 연다 */
const openFor = (rows: CompanyRow[], q: string) => {
  const key = q.trim().toLowerCase();
  const hit = key ? rows.filter((r) => r.email === key) : [];
  return new Set(hit.length === 1 ? [hit[0].email] : []);
};

const CONTROL = "min-h-10 rounded-xl border border-ink/15 bg-white outline-none focus:border-planet-ink";
const INPUT = `mt-1 block w-full min-w-0 px-3 py-2 text-base leading-snug ${CONTROL}`;
const CHIP = `inline-flex items-center rounded-full border border-ink/10 bg-sky-0 px-2.5 py-0.5 ${T.caption}`;

/** 사이트 관리 · 기업: 이메일 하나가 기업 하나. 여러 멘토에게서 모인 기록을 한 줄로 */
export function CompaniesPanel({ data, query }: { data: CompaniesData; query: string }) {
  const { rows, trafficReady } = data;
  const [search, setSearch] = useState(query);
  const [sort, setSort] = useState<Sort>("recent");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<Set<string>>(() => openFor(rows, query));

  // 주소의 검색어가 바뀌어 다시 들어오면 그 검색어로 새로 시작
  useOnChange(query, (q) => {
    setSearch(q);
    setLimit(PAGE);
    setOpen(openFor(rows, q));
  });

  const summary = useMemo(
    () => ({
      total: rows.length,
      withProfile: rows.filter((r) => r.profileSaved).length,
      upcoming: rows.filter((r) => r.bookings.upcoming > 0).length,
    }),
    [rows],
  );

  const q = search.trim().toLowerCase();
  const shown = useMemo(() => {
    const list = rows.filter(
      (r) => !q || [r.company, r.person, r.email, r.item, ...r.mentors.map((m) => m.name), ...r.projects.map((p) => p.name)].some((v) => v.toLowerCase().includes(q)),
    );
    const recent = (a: CompanyRow, b: CompanyRow) => b.lastActivity.localeCompare(a.lastActivity) || a.email.localeCompare(b.email);
    if (sort === "name") return list.sort((a, b) => nameOf(a).localeCompare(nameOf(b), "ko") || a.email.localeCompare(b.email));
    if (sort === "bookings") return list.sort((a, b) => bookingTotal(b) - bookingTotal(a) || b.bookings.upcoming - a.bookings.upcoming || recent(a, b));
    return list.sort(recent);
  }, [rows, q, sort]);
  const visible = shown.slice(0, limit);

  function toggle(email: string) {
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(email)) n.delete(email);
      else n.add(email);
      return n;
    });
  }

  return (
    <section aria-labelledby="companies-heading" className="grid gap-5">
      <SectionLabel id="companies-heading" en="COMPANIES" ko="멘토링에 참여한 기업" />

      {/* 요약 */}
      <ul className="grid grid-cols-3 gap-2 sm:gap-3">
        {([
          ["기업", summary.total],
          ["기업 정보 작성", summary.withProfile],
          ["다가오는 예약 있는 곳", summary.upcoming],
        ] as const).map(([label, n]) => (
          <li key={label} className="motion-surface flex min-w-0 flex-col justify-between gap-2 p-3 [--surface-radius:1.25rem] sm:p-4">
            <span className={`${T.small} text-mute`}>{label}</span>
            <span className="flex items-baseline gap-1">
              <Num className="text-ink">{num(n)}</Num>
              <span className={`${T.small} text-mute`}>곳</span>
            </span>
          </li>
        ))}
      </ul>

      {rows.length === 0 ? (
        <div className="motion-surface px-5 py-10 text-center">
          <p className={T.heading}>아직 멘토링에 참여한 기업이 없습니다</p>
          <p className={`mx-auto mt-2 max-w-md ${T.small} text-mute`}>
            멘토링을 예약하거나 그룹 멘토링을 신청한 기업, 멘토링 명단에 들어간 기업이 생기면 여기에 이메일별로 모입니다.
          </p>
        </div>
      ) : (
        <div className="@container motion-surface min-w-0 overflow-hidden [--surface-radius:1.25rem]">
          {/* 찾기 · 정렬 */}
          <div className="flex flex-wrap items-end gap-x-3 gap-y-2 border-b border-ink/10 p-3 sm:px-4">
            <label className="block min-w-0 flex-1 basis-40">
              <span className={`${T.small} text-mute`}>기업 찾기</span>
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setLimit(PAGE);
                }}
                placeholder="회사·담당자·이메일·아이템·멘토·멘토링"
                className={`${INPUT} rounded-full px-4`}
              />
            </label>
            <label className="block shrink-0">
              <span className={`${T.small} text-mute`}>정렬</span>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as Sort);
                  setLimit(PAGE);
                }}
                className={`mt-1 block px-3 text-base ${CONTROL}`}
              >
                {SORTS.map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </label>
            <p aria-live="polite" className={`basis-full ${T.small} text-mute`}>
              {q ? `${num(shown.length)}곳 찾음` : `모두 ${num(shown.length)}곳`}
              {!trafficReady && " · 마지막 접속은 방문 기록이 준비되면 이때부터 보입니다."}
            </p>
          </div>

          {shown.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className={T.strong}>&lsquo;{search.trim()}&rsquo;에 맞는 기업이 없습니다</p>
              <p className={`mt-1 ${T.small} text-mute`}>회사 이름, 담당자, 이메일, 아이템, 멘토 이름, 멘토링 이름으로 찾을 수 있습니다.</p>
              <button type="button" onClick={() => { setSearch(""); setLimit(PAGE); }} className={`mt-4 inline-flex min-h-10 items-center rounded-full border border-ink/15 bg-white px-4 text-planet-ink hover:border-planet-ink ${T.strong}`}>
                찾기 지우기
              </button>
            </div>
          ) : (
            <ul>
              {visible.map((r) => (
                <CompanyItem key={r.email} row={r} open={open.has(r.email)} onToggle={() => toggle(r.email)} />
              ))}
            </ul>
          )}

          {shown.length > limit && (
            <div className="flex flex-wrap items-center justify-center gap-3 border-t border-ink/10 px-3 py-3">
              <span className={`${T.caption} text-mute`}>{num(shown.length)}곳 중 {num(limit)}곳</span>
              <button type="button" onClick={() => setLimit((n) => n + PAGE)} className={`inline-flex min-h-10 items-center rounded-full border border-ink/15 bg-white px-5 hover:border-planet-ink ${T.strong}`}>
                더 보기 ({num(Math.min(PAGE, shown.length - limit))}곳)
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** 기업 한 줄: 누르면 아래로 자세한 정보와 고치기 칸이 열린다 */
function CompanyItem({ row, open, onToggle }: { row: CompanyRow; open: boolean; onToggle: () => void }) {
  const detailId = useId();
  const name = nameOf(row);
  const sub = [row.company ? row.person : "", row.title].filter(Boolean).join(" · ");
  const projectNames = row.projects.map((p) => p.name);
  const projectLine = projectNames.length > 2 ? `${projectNames.slice(0, 2).join(", ")} 외 ${projectNames.length - 2}` : projectNames.join(", ");
  const b = row.bookings;

  return (
    <li className="border-b border-ink/10 last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? detailId : undefined}
        onClick={onToggle}
        className={`flex w-full min-w-0 items-start gap-3 px-3 py-3 text-left transition-colors sm:px-4 ${open ? "bg-sky-0" : "hover:bg-sky-0"}`}
      >
        <span className="grid min-w-0 flex-1 gap-2 @min-[40rem]:grid-cols-[minmax(0,1fr)_15rem] @min-[40rem]:gap-5">
          {/* 왼쪽: 누구인지 */}
          <span className="block min-w-0">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`min-w-0 wrap-anywhere ${T.strong}`}>{name}</span>
              {row.profileSaved && <Pill tone="blue">정보 작성함</Pill>}
            </span>
            {sub && <span className={`block wrap-anywhere ${T.small} text-mute`}>{sub}</span>}
            {name !== row.email && <span className={`block break-all ${T.caption} text-mute`}>{row.email}</span>}
            {row.mentors.length > 0 && (
              <span className="mt-1.5 flex flex-wrap gap-1">
                {row.mentors.map((m) => (
                  <span key={m.slug} className={CHIP}>{m.name}</span>
                ))}
              </span>
            )}
            {projectLine && <span className={`mt-1 block wrap-anywhere ${T.small} text-mute`}>멘토링 · {projectLine}</span>}
          </span>

          {/* 오른쪽: 예약과 최근 */}
          <span className={`block min-w-0 ${T.small} text-mute @min-[40rem]:text-right`}>
            <span className="block">
              예약 확정 {num(b.confirmed)} · 대기 {num(b.pending)} · 다가오는 {num(b.upcoming)}
              {row.groups > 0 && ` · 그룹 ${num(row.groups)}`}
            </span>
            <span className={`block ${T.caption}`}>
              마지막 활동 {kstDot(row.lastActivity)}
              {row.lastSeen && (
                <>
                  {" · 마지막 접속 "}
                  <span suppressHydrationWarning>{ago(row.lastSeen)}</span>
                </>
              )}
            </span>
          </span>
        </span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className={`mt-0.5 size-5 shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div id={detailId} className="border-t border-ink/[0.07] bg-sky-0/60 px-3 py-4 sm:px-4">
          <CompanyDetail row={row} />
          <CompanyEditForm row={row} />
        </div>
      )}
    </li>
  );
}

function CompanyDetail({ row }: { row: CompanyRow }) {
  const mentorName = (slug: string) => row.mentors.find((m) => m.slug === slug)?.name ?? "";
  const empty = <span className="text-mute">적지 않음</span>;
  const info: [string, ReactNode][] = [
    ["전화", row.phone ? <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`} className="text-planet-ink hover:underline">{row.phone}</a> : empty],
    [
      "웹사이트",
      row.website ? (
        isWebLink(row.website) ? (
          <a href={row.website} target="_blank" rel="noopener noreferrer" className="break-all text-planet-ink hover:underline">{row.website}</a>
        ) : (
          <span className="break-all">{row.website}</span>
        )
      ) : empty,
    ],
    ["아이템", row.item || empty],
    ["고객", row.target || empty],
    ["소개", row.intro ? <span className="whitespace-pre-line">{row.intro}</span> : empty],
  ];

  return (
    <div className="grid gap-5 @min-[48rem]:grid-cols-2">
      <div className="min-w-0">
        <CardLabel
          en="PROFILE"
          ko={[
            row.profileSaved ? `기업이 적은 정보 · ${kstDot(row.updatedAt)}` : row.adminEditedAt ? "기업 정보" : "예약·신청 때 적은 정보",
            row.adminEditedAt ? `관리자가 고침 · ${kstDot(row.adminEditedAt)}` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <dl className={`mt-2 grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 ${T.body}`}>
          {info.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className={`${T.small} pt-0.5 text-mute`}>{label}</dt>
              <dd className="min-w-0 wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="grid min-w-0 content-start gap-4">
        <div>
          <CardLabel en="MENTORS" ko="함께한 멘토" />
          {row.mentors.length ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {row.mentors.map((m) => (
                <li key={m.slug}>
                  <Link href={`/mentoring/admin?mentor=${encodeURIComponent(m.slug)}`} className={`inline-flex min-h-10 items-center gap-1 rounded-full border border-ink/15 bg-white px-3.5 text-planet-ink hover:border-planet-ink ${T.small}`}>
                    {m.name} 멘토 <span aria-hidden="true">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={`mt-2 ${T.small} text-mute`}>아직 함께한 멘토가 없습니다.</p>
          )}
        </div>

        <div>
          <CardLabel en="PROJECTS" ko="참여한 멘토링" />
          {row.projects.length ? (
            <ul className={`mt-2 grid gap-1 ${T.body}`}>
              {row.projects.map((p) => {
                const who = mentorName(p.mentor);
                return (
                  <li key={p.id} className="min-w-0 wrap-anywhere">
                    {p.name}
                    {who && <span className="text-mute"> · {who}</span>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={`mt-2 ${T.small} text-mute`}>멘토링 프로그램 없이 1:1 멘토링만 예약했습니다.</p>
          )}
        </div>

        <div>
          <Link
            href={`/mentoring/site?tab=traffic&period=30&user=${encodeURIComponent(`company:${row.email}`)}`}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full bg-planet-ink px-4 text-white hover:brightness-110 ${T.strong}`}
          >
            방문 기록 보기 <span aria-hidden="true">→</span>
          </Link>
          <p className={`mt-1 ${T.caption} text-mute`}>최근 30일 동안 이 기업이 로그인한 채 본 페이지</p>
        </div>
      </div>
    </div>
  );
}

type Fields = Record<keyof typeof COMPANY_LIMITS, string>;
const FIELDS: { key: keyof Fields; label: string; type?: string; inputMode?: "url"; wide?: boolean; area?: boolean; placeholder?: string }[] = [
  { key: "company", label: "회사 이름", placeholder: "예비창업이면 비워 두세요" },
  { key: "person", label: "담당자 이름" },
  { key: "title", label: "직함", placeholder: "예: 대표" },
  { key: "phone", label: "휴대폰", type: "tel" },
  { key: "item", label: "아이템", wide: true, placeholder: "무엇을 만드는지 한 줄" },
  { key: "target", label: "타깃 고객", wide: true, placeholder: "누구의 어떤 문제를 푸는지" },
  { key: "website", label: "웹사이트", inputMode: "url", wide: true, placeholder: "https://" },
  { key: "intro", label: "회사 소개", wide: true, area: true },
];
const fieldsOf = (r: CompanyRow): Fields => ({ company: r.company, person: r.person, title: r.title, phone: r.phone, item: r.item, target: r.target, website: r.website, intro: r.intro });

/** 기업 정보 고치기: 기업이 직접 적는 정보와 같은 칸 */
function CompanyEditForm({ row }: { row: CompanyRow }) {
  const headingId = useId();
  const initial = useMemo(() => fieldsOf(row), [row]);
  const [v, setV] = useState<Fields>(initial);
  const [result, setResult] = useState<SiteActionResult | null>(null);
  const [pending, start] = useTransition();
  // 저장 뒤 새로 받은 값(주소 앞 https:// 등)으로 칸을 맞춘다
  useOnChange(JSON.stringify(initial), () => setV(initial));

  const changed = (Object.keys(v) as (keyof Fields)[]).some((k) => v[k] !== initial[k]);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResult(null);
    start(async () => {
      try {
        setResult(await saveCompanyAdmin(row.email, v));
      } catch {
        // 연결이 끊겼거나 새로 배포되어 화면이 오래된 경우: 적은 내용은 그대로 둔다
        setResult({ error: "저장하지 못했습니다. 인터넷 연결을 확인하고, 안 되면 화면을 새로 고친 뒤 다시 해 주세요." });
      }
    });
  }

  return (
    <form onSubmit={submit} aria-labelledby={headingId} className="mt-6 rounded-2xl border border-ink/10 bg-white p-3 sm:p-4">
      <h4 id={headingId} className={T.heading}>기업 정보 고치기</h4>
      <p className={`mt-0.5 ${T.small} text-mute`}>저장하면 그 기업이 로그인했을 때 보는 기업 정보도 바뀝니다.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <label key={f.key} className={`block min-w-0 ${f.wide ? "sm:col-span-2" : ""}`}>
            <span className={`${T.small} text-mute`}>{f.label}</span>
            {f.area ? (
              <textarea
                rows={4}
                maxLength={COMPANY_LIMITS[f.key]}
                value={v[f.key]}
                onChange={(e) => {
                  setV({ ...v, [f.key]: e.target.value });
                  setResult(null);
                }}
                className={`${INPUT} resize-y`}
              />
            ) : (
              <input
                type={f.type ?? "text"}
                inputMode={f.inputMode}
                maxLength={COMPANY_LIMITS[f.key]}
                value={v[f.key]}
                placeholder={f.placeholder}
                onChange={(e) => {
                  setV({ ...v, [f.key]: e.target.value });
                  setResult(null);
                }}
                className={INPUT}
              />
            )}
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending || !changed} className={`inline-flex min-h-10 items-center rounded-full bg-planet-ink px-6 text-white hover:brightness-110 disabled:opacity-50 ${T.strong}`}>
          {pending ? "저장하는 중…" : "저장"}
        </button>
        {changed && !pending && (
          <button
            type="button"
            onClick={() => {
              setV(initial);
              setResult(null);
            }}
            className={`inline-flex min-h-10 items-center rounded-full px-4 text-mute hover:text-ink ${T.strong}`}
          >
            되돌리기
          </button>
        )}
        <div role="status" className="min-w-0 basis-full sm:basis-auto">
          {result?.error ? (
            <p className={`rounded-xl bg-[#fdecec] px-3 py-2 text-[#b33d3d] ${T.small}`}>{result.error}</p>
          ) : result?.message ? (
            <p className={`rounded-xl bg-[#e7f6ee] px-3 py-2 text-[#1d6a45] ${T.small}`}>{result.message}</p>
          ) : null}
        </div>
      </div>
    </form>
  );
}
