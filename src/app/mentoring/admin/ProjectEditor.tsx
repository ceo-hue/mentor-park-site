"use client";

import { useActionState, useRef, useState, useTransition, type ReactNode } from "react";
import { GROUP_MODE_HINT, GROUP_MODE_LABEL, SESSION_NOTE_MAX, sessionModes, type GroupMode, type JoinMode, type ProjectGroup, ProjectMentor, RosterEntry, SessionPlan } from "@/lib/mentoring/config";
import { DEFAULT_MAIL, MAIL_KINDS, MAIL_VARS, mailTextFor, type MailKind, type MailText, type MailTexts } from "@/lib/mentoring/mailText";
import { previewMailText, saveMailText, saveProjectInfo, setJoinMode } from "../project-actions";
import type { FormState } from "@/lib/mentoring/form";
import { CrewForm, GroupRowsEditor, type GroupRow } from "./GroupEditor";
import { KeptDialog } from "./CenterDialog";
import { saveGroups } from "../group-actions";

type Props = {
  id: string;
  name: string;
  sessions: number;
  intro: string;
  plan: SessionPlan[];
  /** 멘토의 대면 장소 목록 (설정 → 기본 진행 정보) */
  places: string[];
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
              ["crew", `멘토진 (${props.crew.length})`],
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
        <SettingsForm {...props} />
      ) : tab === "crew" ? (
        <CrewForm id={props.id} crew={props.crew} />
      ) : (
        <MailForm {...props} />
      )}
    </div>
  );
}

/** 한 줄짜리 고르기 버튼 묶음 (참가 방식·확정 방식·1:1·그룹 방식) */
function Seg<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return (
    <span role="group" aria-label={label} className="inline-flex flex-wrap rounded-full border border-ink/15 bg-white p-0.5">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)} className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${value === v ? "bg-planet-ink text-white" : "text-mute hover:text-ink"}`}>
          {text}
        </button>
      ))}
    </span>
  );
}

function Card({ no, title, children }: { no: number; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-ink/10 p-3 sm:p-4">
      <h4 className="mb-3 flex items-center gap-2 text-sm font-black"><span className="grid size-5 place-items-center rounded-full bg-sky-0 text-[11px] text-planet-ink">{no}</span>{title}</h4>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5 border-t border-ink/10 py-2.5 first:border-t-0 first:pt-0 @xl:grid-cols-[8rem_1fr] @xl:items-center">
      <span className="text-xs font-bold text-mute">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** 프로젝트 정보 탭: 기본 정보 · 운영 방식(신청 방법, 1:1 | 그룹)을 한 폼에 담고, 맨 아래 저장 하나로 함께 저장한다.
 *  칸 이름이 겹치지 않아 같은 폼 데이터를 saveGroups(운영 방식·그룹) → saveProjectInfo(정보·회차 계획) 순서로 넘긴다 */
function SettingsForm({ id, name, sessions, intro, plan, places, instant: savedInstant, oneOnOne: savedOneOnOne, joinMode: savedJoin, groupMode, groups, groupPick, crew, groupTaken }: Props) {
  const [join, setJoin] = useState<JoinMode>(savedJoin);
  const [joinSaved, setJoinSaved] = useState<JoinMode>(savedJoin);
  const [instant, setInstant] = useState(savedInstant);
  const [oneOnOne, setOneOnOne] = useState(savedOneOnOne);
  const [mode, setMode] = useState<GroupMode | "">(groupMode ?? "");
  const [rows, setRows] = useState<GroupRow[]>(groups);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [state, setState] = useState<FormState>({});
  const [pending, start] = useTransition();
  const touch = () => { setDirty(true); setState({}); };
  const totalCap = rows.reduce((n, r) => n + (Number(r.capacity) || 0), 0);

  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    start(async () => {
      try {
        if (join !== joinSaved) {
          const r = await setJoinMode(id, join);
          if (r.error) return setState(r);
          setJoinSaved(join);
        }
        const g = await saveGroups({}, data);
        if (g.error) return setState(g);
        const i = await saveProjectInfo({}, data);
        if (i.error) return setState(i);
        setState({ ok: true });
        setDirty(false);
        setGroupsOpen(false);
      } catch {
        setState({ error: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." });
      }
    });
  };
  const status = state.error ? <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</span>
    : state.ok ? <span role="status" className="text-xs font-semibold text-planet-ink">저장했습니다. 신청 페이지에 바로 반영됩니다.</span>
    : dirty ? <span className="text-xs font-semibold text-mute">바뀐 내용이 있습니다</span> : null;
  const saveButton = (text: string) => (
    <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-5 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
      {pending ? "저장 중…" : text}
    </button>
  );

  return (
    <form onSubmit={save} onChange={touch} className="mt-4 space-y-3">
      <input type="hidden" name="id" value={id} />
      {oneOnOne && <input type="hidden" name="one_on_one" value="on" />}
      <input type="hidden" name="group_mode" value={mode} />
      {instant && <input type="hidden" name="instant" value="on" />}

      <Card no={1} title="기본 정보">
        <label className="block text-xs font-bold">
          프로젝트 이름
          <input name="name" defaultValue={name} maxLength={60} required className={INPUT} />
        </label>
        <label className="mt-3 block text-xs font-bold">
          소개 문구
          <textarea name="intro" defaultValue={intro} rows={5} maxLength={2000} className={INPUT} placeholder="운영 기관 인사, 프로그램 목적, 회차별 일정 등" />
        </label>
        <p className="mt-1 text-[11px] text-mute">여기 적은 글이 신청 페이지 맨 위와 메일의 {"{프로젝트}"}·{"{소개}"}에 그대로 들어갑니다.</p>
      </Card>

      <Card no={2} title="운영 방식">
        <div className="mb-3 rounded-2xl border border-ink/10 p-3">
          <p className="mb-2 text-sm font-black">신청 방법</p>
          <Row label="누가 신청하나요">
            <Seg label="참가 방식" value={join} options={[["roster", "명단에 있는 사람만"], ["open", "누구나 (공개 참가)"]] as const} onPick={(v) => { setJoin(v); touch(); }} />
            <p className="mt-1.5 text-[11px] text-mute">{JOIN_MODE_HINT[join]}</p>
          </Row>
          {oneOnOne && (
            <Row label="1:1 신청하면">
              <Seg label="확정 방식" value={instant ? "now" : "check"} options={[["check", "멘토가 확인 후 확정"], ["now", "바로 확정"]] as const} onPick={(v) => { setInstant(v === "now"); touch(); }} />
            </Row>
          )}
          {mode ? (
            <Row label="1인당 신청">
              <span className="flex items-center gap-2 text-xs font-bold text-mute">
                <input name="group_pick" type="number" min={1} max={20} defaultValue={groupPick} aria-label="1인당 신청 그룹 수" className="w-20 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-planet-ink" />
                그룹까지
              </span>
            </Row>
          ) : <input type="hidden" name="group_pick" value={groupPick} />}
        </div>
        <div className="grid items-start gap-3 @3xl:grid-cols-2">
          <div className={`min-w-0 rounded-2xl border p-3 ${oneOnOne ? "border-planet-ink/30 bg-sky-0/60" : "border-ink/10"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-black">1:1 회차 예약</p>
              <Seg label="1:1 회차 예약" value={oneOnOne ? "on" : "off"} options={[["on", "받기"], ["off", "안 받기"]] as const} onPick={(v) => { setOneOnOne(v === "on"); touch(); }} />
            </div>
            <div hidden={!oneOnOne} className="mt-3">
              <p className="text-xs font-bold">회차 계획 (팀당 {sessions}회차) <span className="font-semibold text-mute">· 줄을 누르면 고칩니다</span></p>
              <div className="mt-1.5 grid gap-1.5">
                {Array.from({ length: sessions }, (_, i) => (
                  <RoundPlanRow key={i} no={i + 1} plan={plan.find((x) => x.no === i + 1)} places={places} />
                ))}
              </div>
              <details className="mt-1.5 text-[11px] text-mute">
                <summary className="cursor-pointer font-bold text-planet-ink">ⓘ 회차 계획 도움말</summary>
                <p className="mt-1">회차 내용을 비우면 그 회차는 계획 없이 신청을 받습니다. 기간은 비워 두어도 됩니다. &lsquo;대면 (비대면도 가능)&rsquo;을 고르면 참가자가 신청할 때 대면·비대면 중 하나를 고릅니다 (일정 탭에서 그 시간에 두 방식을 모두 체크해 두세요). 대면 장소를 정하면 참가자는 고르지 않고 그 장소로 안내됩니다. 장소 목록은 설정 → 기본 진행 정보에서 바꿉니다. 회차 안내에 적은 글은 신청 페이지와 안내 메일의 그 회차 카드에 바로 보입니다. 일정이나 방식이 바뀌면 여기만 고쳐 저장하세요.</p>
              </details>
            </div>
            {!oneOnOne && <p className="mt-2 text-xs text-mute">1:1 회차 예약을 받지 않습니다. 저장된 회차 계획은 그대로 남습니다.</p>}
          </div>

          <div className={`min-w-0 rounded-2xl border p-3 ${mode ? "border-planet-ink/30 bg-sky-0/60" : "border-ink/10"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-black">그룹 멘토링</p>
              <Seg label="그룹 멘토링" value={mode || "none"} options={[["none", "안 함"], ["session", GROUP_MODE_LABEL.session], ["team", GROUP_MODE_LABEL.team]] as const} onPick={(v) => { setMode(v === "none" ? "" : v); touch(); }} />
            </div>
            {mode ? (
              <div className="mt-3 space-y-2">
                <p className="text-[11px] text-mute">{GROUP_MODE_HINT[mode]}</p>
                <p className="text-xs font-bold tabular-nums">그룹 {rows.length}개 · 총 정원 {totalCap}명</p>
                {rows.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {rows.map((r) => (
                      <li key={r.id} className="rounded-full border border-ink/10 bg-white px-2.5 py-1 text-[11px] font-bold">
                        {r.name || "이름 없음"} <span className="font-semibold tabular-nums text-mute">{groupTaken[r.id] ?? 0}/{r.capacity}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <button type="button" onClick={() => setGroupsOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-planet-ink px-4 text-xs font-bold text-white hover:brightness-110">
                  ✎ 그룹 설정
                </button>
              </div>
            ) : <p className="mt-2 text-xs text-mute">그룹 없이 진행합니다.</p>}
          </div>
        </div>
        {mode && (
          <KeptDialog
            open={groupsOpen}
            onClose={() => setGroupsOpen(false)}
            wide
            label="그룹 설정"
            title={<>✎ 그룹 설정 <span className="text-sm font-bold text-ink/60">· {GROUP_MODE_LABEL[mode]}</span></>}
            hint="그룹 이름·정원·방식·담당 멘토를 정합니다"
            footer={<div className="flex flex-wrap items-center gap-2">{saveButton("저장하고 닫기")}{status}</div>}
          >
            <GroupRowsEditor mode={mode} rows={rows} setRows={(u) => { setRows(u); touch(); }} crew={crew} taken={groupTaken} />
          </KeptDialog>
        )}
      </Card>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-2 border-t border-ink/10 bg-white px-1 py-3">
        {saveButton("저장")}
        {status}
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

const JOIN_MODE_HINT: Record<JoinMode, string> = {
  roster: "명단에 있는 사람만 이름을 골라 신청합니다. 명단은 프로젝트 카드 위쪽 참가자 카드의 '+ 참가자 추가'로 채웁니다.",
  open: "비밀번호를 아는 누구나 참가 등록할 수 있고, 등록한 사람은 명단에 자동으로 들어옵니다.",
};


const MODE_SHORT: Record<string, string> = { remote: "비대면", in_person: "대면", both_in_person: "대면·비대면", both_remote: "비대면·대면" };
const shortDate = (d: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");

/** 회차 계획 한 줄: 평소엔 요약(내용 · 방식 · 기간)만, 누르면 그 회차만 펼쳐 고친다. 접혀 있어도 칸은 폼에 남아 함께 저장된다 */
function RoundPlanRow({ no, plan: p, places }: { no: number; plan?: SessionPlan; places: string[] }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(p?.title ?? "");
  const [mode, setMode] = useState(p ? (sessionModes(p).length > 1 ? `both_${p.mode}` : p.mode) : "in_person");
  const [from, setFrom] = useState(p?.from ?? "");
  const [until, setUntil] = useState(p?.until ?? "");
  const [note, setNote] = useState(p?.note ?? "");
  const [noteOpen, setNoteOpen] = useState(Boolean(p?.note));
  const [place, setPlace] = useState(p?.place && places.includes(p.place) ? p.place : "");
  const dates = from || until ? `${shortDate(from) || "?"} ~ ${shortDate(until) || "?"}` : "기간 없음";
  return (
    <div className={`rounded-xl border ${open ? "border-planet-ink/40 bg-sky-0" : "border-ink/10 bg-white"}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-sm hover:bg-sky-0">
        <span className="shrink-0 font-mono text-xs font-bold text-planet-ink">{no}회차</span>
        <span className={`min-w-0 flex-1 truncate ${title ? "font-bold" : "text-mute"}`}>{title || "내용 미정"}</span>
        <span className="hidden shrink-0 text-xs text-mute sm:inline">{MODE_SHORT[mode] ?? ""}</span>
        <span className={`shrink-0 text-xs tabular-nums ${from || until ? "text-ink" : "text-mute"}`}>{dates}</span>
        {note && <span aria-label="회차 안내 있음" className="shrink-0 text-xs">📝</span>}
        <span aria-hidden="true" className="shrink-0 text-xs text-mute">{open ? "접기" : "✎"}</span>
      </button>
      <div hidden={!open} className="grid grid-cols-2 gap-2 border-t border-ink/10 p-2.5">
        <input name={`title_${no}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="회차 내용 (예: 사업계획서 검토)" maxLength={120} aria-label={`${no}회차 내용`} className="col-span-2 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm" />
        <select name={`mode_${no}`} value={mode} onChange={(e) => setMode(e.target.value)} aria-label={`${no}회차 방식`} className="col-span-2 rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm">
          <option value="remote">비대면</option>
          <option value="in_person">대면</option>
          <option value="both_in_person">대면 (비대면도 가능)</option>
          <option value="both_remote">비대면 (대면도 가능)</option>
        </select>
        <input type="date" name={`from_${no}`} value={from} onChange={(e) => setFrom(e.target.value)} aria-label={`${no}회차 시작일`} className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm" />
        <input type="date" name={`until_${no}`} value={until} onChange={(e) => setUntil(e.target.value)} aria-label={`${no}회차 마지막 날`} className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm" />
        {places.length > 0 && (
          <label className="col-span-2 flex flex-wrap items-center gap-2 text-xs font-bold text-mute">
            대면 장소
            <select name={`place_${no}`} value={place} onChange={(e) => setPlace(e.target.value)} aria-label={`${no}회차 대면 장소`} className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm font-normal text-ink">
              <option value="">{places.length > 1 ? `참가자가 고름 (${places.length}곳 중)` : places[0]}</option>
              {places.length > 1 && places.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
        )}
        {noteOpen ? (
          <label className="col-span-2 flex flex-wrap items-start gap-2 text-xs font-bold text-mute">
            회차 안내
            <textarea name={`note_${no}`} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={SESSION_NOTE_MAX} aria-label={`${no}회차 안내·변경사항`} placeholder="변경사항·안내 (예: 11~13일은 비대면, 14·15일은 대면입니다)" className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm font-normal text-ink" />
          </label>
        ) : (
          <>
            <input type="hidden" name={`note_${no}`} value="" />
            <button type="button" onClick={() => setNoteOpen(true)} className="col-span-2 justify-self-start text-xs font-bold text-planet-ink hover:underline">+ 회차 안내 쓰기</button>
          </>
        )}
      </div>
    </div>
  );
}
