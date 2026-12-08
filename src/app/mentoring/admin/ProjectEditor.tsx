"use client";

import { useActionState, useRef, useState, useTransition, type ReactNode } from "react";
import { JOIN_MODE_LABEL, type GroupMode, type JoinMode, type ProjectGroup, ProjectMentor, RosterEntry, SessionPlan } from "@/lib/mentoring/config";
import { DEFAULT_MAIL, MAIL_KINDS, MAIL_VARS, mailTextFor, type MailKind, type MailText, type MailTexts } from "@/lib/mentoring/mailText";
import { previewMailText, saveMailText, saveProjectInfo, saveRoster, setJoinMode } from "../project-actions";
import type { FormState } from "@/lib/mentoring/form";
import { CrewForm, GroupsForm } from "./GroupEditor";

type Props = {
  id: string;
  name: string;
  sessions: number;
  intro: string;
  plan: SessionPlan[];
  instant: boolean;
  mail: MailTexts;
  roster: RosterEntry[];
  /** 참가 방식 (joinModeOf로 정한 값) */
  joinMode: JoinMode;
  /** 이미 신청한 참가자의 이메일 (명단에서 빼거나 바꿀 수 없다) */
  bookedEmails: string[];
  /** 도구 모음 안에서 바로 펼친 채로 보인다 */
  embedded?: boolean;
  oneOnOne: boolean;
  groupMode: GroupMode | null;
  groups: ProjectGroup[];
  groupPick: number;
  crew: ProjectMentor[];
  /** 그룹별 확정 신청 수 */
  groupTaken: Record<string, number>;
  /** 메일 문구 뒤에 붙는 탭 (링크·QR, 시트 비밀번호 등) */
  extraTabs?: { id: string; label: string; node: ReactNode }[];
};

const INPUT = "mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";
const FIELDS: { key: keyof MailText; label: string; rows?: number }[] = [
  { key: "subject", label: "메일 제목 (받은편지함에 보이는 줄)" },
  { key: "title", label: "큰 제목" },
  { key: "sub", label: "부제" },
  { key: "greeting", label: "인사" },
  { key: "body", label: "본문 (빈 줄로 문단을 나눕니다)", rows: 6 },
];

/** 멘토 관리: 프로젝트 정보와 메일 문구를 고친다 (디자인은 그대로, 글만 바뀐다) */
export function ProjectEditor(props: Props) {
  const [open, setOpen] = useState(Boolean(props.embedded));
  const [tab, setTab] = useState<string>("info");
  const extra = (props.extraTabs ?? []).find((t) => t.id === tab);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 text-xs font-bold hover:border-planet-ink hover:text-planet-ink">
        ✎ 프로젝트 정보·메일 문구
      </button>
    );
  }
  return (
    <div className={props.embedded ? "" : "rounded-2xl border border-ink/10 bg-white p-4"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["info", "프로젝트 정보"],
              ["roster", `참가자 명단 (${props.roster.length})`],
              ["crew", `멘토진 (${props.crew.length})`],
              ["groups", props.groupMode ? `그룹 (${props.groups.length})` : "운영 방식·그룹"],
              ["mail", "메일 문구"],
              ...(props.extraTabs ?? []).map((t) => [t.id, t.label] as const),
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-full px-4 py-1.5 text-xs font-black ${tab === k ? "bg-planet-ink text-white" : "bg-sky-0 text-mute hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {!props.embedded && (
          <button type="button" onClick={() => setOpen(false)} className="text-xs font-bold text-mute hover:text-ink">
            닫기
          </button>
        )}
      </div>
      {extra ? (
        <div className="mt-4">{extra.node}</div>
      ) : tab === "info" ? (
        <InfoForm {...props} />
      ) : tab === "roster" ? (
        <RosterForm {...props} />
      ) : tab === "crew" ? (
        <CrewForm id={props.id} crew={props.crew} />
      ) : tab === "groups" ? (
        <GroupsForm id={props.id} oneOnOne={props.oneOnOne} groupMode={props.groupMode} groups={props.groups} groupPick={props.groupPick} crew={props.crew} taken={props.groupTaken} />
      ) : (
        <MailForm {...props} />
      )}
    </div>
  );
}

function InfoForm({ id, name, sessions, intro, plan, instant, oneOnOne }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProjectInfo, {});
  const [, start] = useTransition();
  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
    >
      <p className="text-xs text-mute">여기 적은 글이 신청 페이지 맨 위와 메일의 {"{프로젝트}"}·{"{소개}"}·회차 카드에 그대로 들어갑니다.</p>
      <input type="hidden" name="id" value={id} />
      <label className="block text-xs font-bold">
        프로젝트 이름
        <input name="name" defaultValue={name} maxLength={60} required className={INPUT} />
      </label>
      <label className="block text-xs font-bold">
        소개 문구
        <textarea name="intro" defaultValue={intro} rows={6} maxLength={2000} className={INPUT} placeholder="운영 기관 인사, 프로그램 목적, 회차별 일정 등" />
      </label>
      {oneOnOne && (
      <>
      <div>
        <p className="text-xs font-bold">회차 계획 (팀당 {sessions}회차)</p>
        <div className="mt-1 grid gap-2">
          {Array.from({ length: sessions }, (_, i) => {
            const p = plan.find((x) => x.no === i + 1);
            return (
              <div key={i} className="grid gap-2 rounded-xl bg-sky-0 p-2.5 sm:grid-cols-[3rem_1fr_7rem_9rem_9rem] sm:items-center">
                <span className="font-mono text-xs font-bold text-planet-ink">{i + 1}회차</span>
                <input name={`title_${i + 1}`} defaultValue={p?.title ?? ""} placeholder="회차 내용 (예: 사업계획서 검토)" maxLength={120} className="rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm" />
                <select name={`mode_${i + 1}`} defaultValue={p?.mode ?? "in_person"} className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm">
                  <option value="remote">비대면</option>
                  <option value="in_person">대면</option>
                </select>
                <input type="date" name={`from_${i + 1}`} defaultValue={p?.from ?? ""} aria-label={`${i + 1}회차 시작일`} className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm" />
                <input type="date" name={`until_${i + 1}`} defaultValue={p?.until ?? ""} aria-label={`${i + 1}회차 마지막 날`} className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm" />
              </div>
            );
          })}
        </div>
        <p className="mt-1 text-[11px] text-mute">회차 내용을 비우면 그 회차는 계획 없이 신청을 받습니다. 기간은 비워 두어도 됩니다.</p>
      </div>
      <label className="flex items-center gap-2 text-xs font-bold">
        <input type="checkbox" name="instant" defaultChecked={instant} className="size-4 accent-planet-ink" />
        신청하면 바로 확정 (멘토 확인 없이)
      </label>
      </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-5 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
          {pending ? "저장 중…" : "프로젝트 정보 저장"}
        </button>
        {state.error && <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</span>}
        {state.ok && <span role="status" className="text-xs font-semibold text-planet-ink">저장했습니다.</span>}
      </div>
    </form>
  );
}

function MailForm({ id, mail }: Props) {
  const [kind, setKind] = useState<MailKind>("invite");
  const [texts, setTexts] = useState<Record<MailKind, MailText>>(() => Object.fromEntries(MAIL_KINDS.map((k) => [k.kind, mailTextFor(k.kind, mail)])) as Record<MailKind, MailText>);
  const [state, action, pending] = useActionState<FormState, FormData>(saveMailText, {});
  const [preview, previewAction, previewing] = useActionState<{ html?: string; subject?: string; error?: string }, FormData>(previewMailText, {});
  const [showPreview, setShowPreview] = useState(false);
  const [, start] = useTransition();
  const focused = useRef<{ key: keyof MailText; el: HTMLInputElement | HTMLTextAreaElement } | null>(null);
  const t = texts[kind];
  const info = MAIL_KINDS.find((k) => k.kind === kind)!;
  const changed = (Object.keys(t) as (keyof MailText)[]).some((f) => t[f] !== DEFAULT_MAIL[kind][f]);

  const set = (key: keyof MailText, value: string) => setTexts((x) => ({ ...x, [kind]: { ...x[kind], [key]: value } }));
  const insertVar = (v: string) => {
    const f = focused.current;
    const key = f?.key ?? "body";
    const el = f?.el;
    const cur = t[key];
    const token = `{${v}}`;
    if (el && el.selectionStart !== null) {
      const s = el.selectionStart;
      const e = el.selectionEnd ?? s;
      set(key, cur.slice(0, s) + token + cur.slice(e));
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(s + token.length, s + token.length);
      });
    } else set(key, cur + token);
  };
  const formData = (extra: Record<string, string> = {}) => {
    const data = new FormData();
    data.set("id", id);
    data.set("kind", kind);
    (Object.keys(t) as (keyof MailText)[]).forEach((f) => data.set(f, t[f]));
    Object.entries(extra).forEach(([k, v]) => data.set(k, v));
    return data;
  };

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {MAIL_KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            onClick={() => {
              setKind(k.kind);
              setShowPreview(false);
            }}
            className={`rounded-full border px-3 py-1 text-xs font-bold ${kind === k.kind ? "border-planet-ink bg-sky-1 text-planet-ink" : "border-ink/10 bg-white text-mute hover:text-ink"}`}
          >
            {k.label}
          </button>
        ))}
      </div>
      <p className="rounded-xl bg-sky-0 px-3 py-2 text-xs leading-relaxed text-mute">
        <b className="text-ink">보내는 때</b> {info.when}
        <br />
        <b className="text-ink">고정 디자인</b> {info.fixed} (홀로그램 띠·로고·서명 포함, 글을 바꿔도 그대로 유지)
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-mute">자리표시 넣기</span>
        {MAIL_VARS.map((v) => (
          <button key={v.key} type="button" title={v.desc} onMouseDown={(e) => e.preventDefault()} onClick={() => insertVar(v.key)} className="rounded-md border border-planet/30 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-planet-ink hover:bg-sky-0">
            {`{${v.key}}`}
          </button>
        ))}
      </div>

      {FIELDS.map((f) => (
        <label key={f.key} className="block text-xs font-bold">
          {f.label}
          {f.rows ? (
            <textarea value={t[f.key]} rows={f.rows} onFocus={(e) => (focused.current = { key: f.key, el: e.currentTarget })} onChange={(e) => set(f.key, e.target.value)} className={INPUT} />
          ) : (
            <input value={t[f.key]} onFocus={(e) => (focused.current = { key: f.key, el: e.currentTarget })} onChange={(e) => set(f.key, e.target.value)} className={INPUT} />
          )}
        </label>
      ))}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={previewing}
          onClick={() => {
            setShowPreview(true);
            start(() => previewAction(formData()));
          }}
          className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink disabled:opacity-50"
        >
          {previewing ? "불러오는 중…" : "미리보기"}
        </button>
        <button type="button" disabled={pending} onClick={() => start(() => action(formData()))} className="rounded-full bg-planet-ink px-5 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
          {pending ? "저장 중…" : "이 문구 저장"}
        </button>
        {changed && (
          <button
            type="button"
            onClick={() => {
              setTexts((x) => ({ ...x, [kind]: { ...DEFAULT_MAIL[kind] } }));
              start(() => action(formData({ reset: "1" })));
            }}
            className="text-xs font-bold text-mute hover:text-ink"
          >
            기본 문구로 되돌리기
          </button>
        )}
        {state.error && <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</span>}
        {state.ok && <span role="status" className="text-xs font-semibold text-planet-ink">저장했습니다. 다음 메일부터 이 문구로 나갑니다.</span>}
      </div>

      {showPreview && (preview.html || preview.error) && (
        <div className="overflow-hidden rounded-2xl border border-ink/10">
          <div className="flex items-center justify-between gap-2 bg-sky-0 px-3 py-2">
            <p className="min-w-0 truncate text-xs font-bold">제목: {preview.subject ?? "미리보기"}</p>
            <button type="button" onClick={() => setShowPreview(false)} className="shrink-0 text-xs font-bold text-mute hover:text-ink">
              닫기
            </button>
          </div>
          {preview.error ? (
            <p className="p-3 text-xs font-semibold text-[#b33d3d]">{preview.error}</p>
          ) : (
            <iframe title="메일 미리보기" srcDoc={preview.html} sandbox="" className="h-[900px] w-full bg-[#eef3ff]" />
          )}
        </div>
      )}
    </div>
  );
}

type Row = RosterEntry & { key: number };

/** 참가자 명단: 이름·이메일·연락처·아이템. 신청 페이지에는 이름만 보이고 연락처는 서버에서만 쓴다 */
function RosterForm({ id, roster, bookedEmails, joinMode }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveRoster, {});
  const [, start] = useTransition();
  const [rows, setRows] = useState<Row[]>(() => (roster.length ? roster : [{ name: "", email: "", phone: "" }]).map((r, i) => ({ ...r, key: i })));
  const nextKey = useRef(rows.length);
  const booked = new Set(bookedEmails.map((e) => e.trim().toLowerCase()));
  const isBooked = (r: Row) => roster.some((o) => o.email === r.email) && booked.has(r.email.trim().toLowerCase());
  const set = (key: number, field: keyof RosterEntry, value: string) => setRows((x) => x.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  const cell = "min-w-0 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-planet-ink disabled:bg-sky-0 disabled:text-mute";

  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => action(data));
      }}
    >
      <input type="hidden" name="id" value={id} />
      <JoinModePicker id={id} mode={joinMode} />
      <p className="text-xs text-mute">신청 페이지에는 이름만 보입니다. 이메일로 회차가 이어지므로, 이미 신청한 사람의 이메일은 바꾸거나 뺄 수 없습니다.</p>
      <div className="grid gap-1.5">
        <div className="hidden grid-cols-[2rem_1fr_1.4fr_1fr_1.1fr_1.4fr_2.25rem] gap-1.5 px-1 text-[11px] font-bold text-mute md:grid">
          <span>#</span>
          <span>이름 *</span>
          <span>이메일 *</span>
          <span>연락처</span>
          <span>회사명</span>
          <span>아이템명</span>
          <span />
        </div>
        {rows.map((r, i) => {
          const locked = isBooked(r);
          return (
            <div key={r.key} className="grid grid-cols-2 gap-1.5 rounded-xl bg-sky-0 p-2 md:grid-cols-[2rem_1fr_1.4fr_1fr_1.1fr_1.4fr_2.25rem] md:items-center md:bg-transparent md:p-0">
              <span className="col-span-2 font-mono text-xs font-bold text-mute md:col-span-1">
                {i + 1}
                {locked && <span className="ml-1 text-[#1d6a45]">신청함</span>}
                {r.self && <span className="ml-1 text-planet-ink md:ml-0 md:block md:text-[10px]" title={r.joined_at ? `${r.joined_at.slice(0, 10)} 직접 등록` : "직접 등록"}>직접</span>}
              </span>
              <input name="name" value={r.name} onChange={(e) => set(r.key, "name", e.target.value)} placeholder="이름" maxLength={40} className={cell} aria-label={`${i + 1}번 이름`} />
              <input name="email" type="email" value={r.email} onChange={(e) => set(r.key, "email", e.target.value)} readOnly={locked} placeholder="이메일" maxLength={120} className={`${cell} ${locked ? "bg-sky-0 text-mute" : ""}`} aria-label={`${i + 1}번 이메일`} />
              <input name="phone" value={r.phone} onChange={(e) => set(r.key, "phone", e.target.value)} placeholder="010-0000-0000" maxLength={30} className={cell} aria-label={`${i + 1}번 연락처`} />
              <input name="company" value={r.company ?? ""} onChange={(e) => set(r.key, "company", e.target.value)} placeholder="회사명" maxLength={120} className={cell} aria-label={`${i + 1}번 회사명`} />
              <input name="item" value={r.item ?? ""} onChange={(e) => set(r.key, "item", e.target.value)} placeholder="아이템명" maxLength={120} className={cell} aria-label={`${i + 1}번 아이템명`} />
              <button
                type="button"
                disabled={locked}
                onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}
                aria-label={`${i + 1}번 빼기`}
                title={locked ? "신청한 참가자는 뺄 수 없습니다" : "명단에서 빼기"}
                className="grid size-9 place-items-center rounded-lg text-mute hover:bg-white hover:text-[#b33d3d] disabled:opacity-30"
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setRows((x) => [...x, { name: "", email: "", phone: "", key: nextKey.current++ }])}
          className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink"
        >
          + 참가자 추가
        </button>
        <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-5 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
          {pending ? "저장 중…" : "명단 저장"}
        </button>
        {state.error && <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</span>}
        {state.ok && <span role="status" className="text-xs font-semibold text-planet-ink">저장했습니다. 신청 페이지와 안내 메일 명단에 바로 반영됩니다.</span>}
      </div>
    </form>
  );
}

const JOIN_MODE_HINT: Record<JoinMode, string> = {
  roster: "명단에 있는 사람만 이름을 골라 신청합니다. 명단은 여기서 직접 채웁니다.",
  open: "비밀번호를 아는 누구나 참가 등록할 수 있고, 등록한 사람은 명단에 자동으로 들어옵니다.",
};

/** 참가 방식: 고르면 바로 저장된다 */
function JoinModePicker({ id, mode }: { id: string; mode: JoinMode }) {
  const [value, setValue] = useState(mode);
  const [state, setState] = useState<FormState>({});
  const [pending, start] = useTransition();
  const pick = (next: JoinMode) => {
    if (next === value || pending) return;
    const prev = value;
    setValue(next);
    start(async () => {
      const r = await setJoinMode(id, next);
      if (r.error) setValue(prev);
      setState(r);
    });
  };
  return (
    <fieldset className="rounded-2xl border border-ink/10 bg-sky-0 p-3">
      <legend className="sr-only">참가 방식</legend>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-mute">참가 방식</span>
        {(["roster", "open"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={value === m}
            onClick={() => pick(m)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold ${value === m ? "bg-planet-ink text-white" : "border border-ink/15 bg-white text-mute hover:text-ink"}`}
          >
            {JOIN_MODE_LABEL[m]}
          </button>
        ))}
        {pending && <span className="text-xs text-mute">저장 중…</span>}
        {state.error && <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</span>}
      </div>
      <p className="mt-2 text-xs text-mute">{JOIN_MODE_HINT[value]}</p>
    </fieldset>
  );
}
