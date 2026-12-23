"use client";

import { Satellite } from "@/components/ui/toggles/Satellite";
import { Saturn } from "@/components/ui/toggles/Marks";
import { useActionState, useRef, useState, useTransition, type ReactNode } from "react";
import { ROUND_GROUP_TYPE_LABEL, ROUND_KIND_LABEL, SESSION_NOTE_MAX, sessionModes, type GroupMode, type JoinMode, type ProjectGroup, type RoundGroupType, type RoundKind, ProjectMentor, RosterEntry, SessionPlan } from "@/lib/mentoring/config";
import { DEFAULT_MAIL, MAIL_KINDS, MAIL_VARS, mailTextFor, type MailKind, type MailText, type MailTexts } from "@/lib/mentoring/mailText";
import { previewMailText, saveMailText, setJoinMode } from "../project-actions";
import type { FormState } from "@/lib/mentoring/form";
import { ChangeConfirm, CrewForm, GroupRowsEditor, roundOf, savedText, type GroupRow, type PoolMentor } from "./GroupEditor";
import { KeptDialog } from "./CenterDialog";
import { saveProjectSettings, type SaveState } from "../group-actions";
import { changedSubject, groupDiff, groupView } from "@/lib/mentoring/groupChange";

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
  /** 멘토진에 고를 수 있는 등록 멘토 */
  mentorPool?: PoolMentor[];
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

/** 멘토 관리: 멘토링 정보와 메일 문구를 고친다 (디자인은 그대로, 글만 바뀐다) */
export function ProjectEditor(props: Props) {
  const [open, setOpen] = useState(Boolean(props.embedded));
  const [tab, setTab] = useState<string>("info");
  const extra = (props.extraTabs ?? []).find((t) => t.id === tab);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 text-xs font-bold hover:border-planet-ink hover:text-planet-ink">
        ✎ 멘토링 정보·메일 문구
      </button>
    );
  }
  return (
    <div className={props.embedded ? "" : "rounded-2xl border border-ink/10 bg-white p-4"}>
      <div className="flex items-end justify-between gap-2 border-b border-ink/10">
        <div role="tablist" aria-label="멘토링 설정" className="relative flex flex-wrap gap-x-5">
          {(
            [
              ["info", "멘토링 정보"],
              ["mail", "메일 문구"],
              ...(props.extraTabs ?? []).map((t) => [t.id, t.label] as const),
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`-mb-px border-b-2 pb-2.5 pt-1 text-sm font-black transition-colors ${tab === k ? "border-planet-ink text-planet-ink" : "border-transparent text-mute hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
          <Satellite at={tab} track tone="var(--color-planet-ink)" />
        </div>
        {!props.embedded && (
          <button type="button" onClick={() => setOpen(false)} className="pb-2.5 text-xs font-bold text-mute hover:text-ink">
            닫기
          </button>
        )}
      </div>
      {extra ? (
        <div className="mt-4">{extra.node}</div>
      ) : tab === "info" ? (
        <SettingsForm {...props} />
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

/** 회차마다 [1:1 | 그룹], 그룹이면 [팀으로 | 시간대 그룹] */
type RoundSetup = { kind: RoundKind; type: RoundGroupType };

/** 처음 고를 값. 회차별 형태를 저장한 적 없는 예전 멘토링은 예전 설정(1:1 받기, 그룹 방식)에서 옮겨 온다 */
function initialSetup({ sessions, plan, oneOnOne, groupMode, groups }: Pick<Props, "sessions" | "plan" | "oneOnOne" | "groupMode" | "groups">) {
  const modern = plan.some((p) => p.kind);
  // 예전 그룹 전용 멘토링: 모든 회차가 그룹 (세션형 그룹은 1회차의 시간대 그룹으로)
  const allGroup = !modern && Boolean(groupMode) && !oneOnOne;
  const legacyType: RoundGroupType = groupMode === "session" ? "slot" : "team";
  const rounds: RoundSetup[] = Array.from({ length: sessions }, (_, i) => {
    const p = plan.find((x) => x.no === i + 1);
    return { kind: p?.kind ?? (allGroup ? "group" : "one_on_one"), type: p?.group_type ?? legacyType };
  });
  const rows = groups.map((g) => (allGroup && groupMode === "session" && !g.round ? { ...g, round: 1 } : g));
  // 예전 1:1 + 그룹 멘토링: 그룹 회차를 정하기 전까지 그룹 설정을 그대로 둔다
  const keepLegacy = !modern && Boolean(groupMode) && oneOnOne;
  return { rounds, rows, keepLegacy };
}

/** 신청자가 있는 그룹에서 바뀌는 것 (저장 전 확인창에 보인다): "그룹 B (신청 2명): 시간과 장소가 바뀝니다". 지운 그룹은 서버가 막는다 */
function groupChanges(saved: GroupRow[], rows: GroupRow[], taken: Record<string, number>, crew: ProjectMentor[]) {
  return saved.flatMap((old) => {
    const count = taken[old.id] ?? 0;
    const now = rows.find((g) => g.id === old.id);
    if (!count || !now) return [];
    const changes = groupDiff(groupView(old, crew), groupView(now, crew));
    return changes.length ? [`${old.name || "이름 없는 그룹"} (신청 ${count}명): ${changedSubject(changes.map((c) => c.label))} 바뀝니다`] : [];
  });
}

/** 멘토진 id → 그 멘토가 맡은, 신청자가 있는 그룹 ("그룹 A (신청 2명)") */
function busyMentors(groups: ProjectGroup[], taken: Record<string, number>) {
  const out: Record<string, string[]> = {};
  for (const g of groups) {
    const count = taken[g.id] ?? 0;
    if (!count) continue;
    for (const m of g.mentors) (out[m] ??= []).push(`${g.name} (신청 ${count}명)`);
  }
  return out;
}

/** 멘토링 정보 탭: 기본 정보 · 회차 계획(회차마다 1:1 | 그룹) · 팀 · 신청 방법을 한 폼에 담아 맨 아래 저장 하나로 저장한다 (saveProjectSettings) */
function SettingsForm(props: Props) {
  const { id, name, sessions, intro, plan, places, instant: savedInstant, joinMode: savedJoin, groupPick, crew, groupTaken, mentorPool = [] } = props;
  const [init] = useState(() => initialSetup(props));
  const [rounds, setRounds] = useState<RoundSetup[]>(init.rounds);
  const [rows, setRowsState] = useState<GroupRow[]>(init.rows);
  const [savedRows, setSavedRows] = useState<GroupRow[]>(init.rows);
  const [ask, setAsk] = useState<{ data: FormData; lines: string[] } | null>(null);
  const [join, setJoin] = useState<JoinMode>(savedJoin);
  const [joinSaved, setJoinSaved] = useState<JoinMode>(savedJoin);
  const [instant, setInstant] = useState(savedInstant);
  const [teamOpen, setTeamOpen] = useState(false);
  const [slotOpen, setSlotOpen] = useState(0);
  const [view, setView] = useState<"basic" | "ops" | "crew">("basic");
  const [dirty, setDirty] = useState(false);
  const [state, setState] = useState<SaveState>({});
  const [pending, start] = useTransition();
  const touch = () => { setDirty(true); setState({}); };
  const setRows = (next: GroupRow[]) => { setRowsState(next); touch(); };
  const setRound = (no: number, patch: Partial<RoundSetup>) => { setRounds((x) => x.map((r, i) => (i === no - 1 ? { ...r, ...patch } : r))); touch(); };

  const groupRounds = rounds.map((r, i) => ({ ...r, no: i + 1 })).filter((r) => r.kind === "group");
  const teamRounds = groupRounds.filter((r) => r.type === "team");
  const hasOneOnOne = groupRounds.length < sessions;
  const keepLegacy = init.keepLegacy && !groupRounds.length;
  const showTeams = teamRounds.length > 0 || keepLegacy;
  const teams = rows.filter((r) => roundOf(r) === 0);
  const teamCap = teams.reduce((n, r) => n + (Number(r.capacity) || 0), 0);

  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    // 신청자가 있는 그룹의 일정·장소·담당 멘토 등이 바뀌면 먼저 묻는다
    const lines = groupChanges(savedRows, rows, groupTaken, crew);
    if (lines.length) setAsk({ data, lines });
    else send(data);
  };
  const send = (data: FormData) => {
    const sent = rows;
    start(async () => {
      try {
        if (join !== joinSaved) {
          const r = await setJoinMode(id, join);
          if (r.error) return setState(r);
          setJoinSaved(join);
        }
        const r = await saveProjectSettings({}, data);
        if (r.error) return setState(r);
        setState({ ok: true, notified: r.notified, mailFailed: r.mailFailed });
        setSavedRows(sent);
        setDirty(false);
        setTeamOpen(false);
        setSlotOpen(0);
      } catch {
        setState({ error: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." });
      }
    });
  };
  const status = state.error ? <span role="alert" className="text-xs font-semibold text-[#b33d3d]">{state.error}</span>
    : state.ok ? <span role="status" className="text-xs font-semibold text-planet-ink">{savedText(state, "저장했습니다. 신청 페이지에 바로 반영됩니다.")}</span>
    : dirty ? <span className="text-xs font-semibold text-mute">바뀐 내용이 있습니다</span> : null;
  const saveButton = (text: string) => (
    <button type="submit" disabled={pending} className="rounded-full bg-planet-ink px-5 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
      {pending ? "저장 중…" : text}
    </button>
  );
  const footer = <div className="flex flex-wrap items-center gap-2">{saveButton("저장하고 닫기")}{status}</div>;
  let no = 0;
  const tabs = [["basic", "기본 정보", ""], ["ops", "운영 방식", ""], ["crew", "멘토진", String(crew.length)]] as const;

  return (
    <div className={SIDE_GRID}>
      <SideMenu label="멘토링 정보" numbered value={view} onPick={setView} items={tabs.map(([k, label, count]) => ({ key: k, label, note: count }))} />

      <div className="min-w-0">

    {/* 멘토진은 따로 저장한다 (자기 폼). 기본 정보·운영 방식은 한 폼이라 숨긴 탭도 함께 저장된다 */}
    {view === "crew" && <CrewForm id={id} crew={crew} pool={mentorPool} busy={busyMentors(props.groups, groupTaken)} />}
    {/* 닫힌 창 안의 칸도 함께 저장되므로 브라우저 검사 대신 서버가 알려 준다 */}
    <form hidden={view === "crew"} noValidate onSubmit={save} onChange={touch} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {instant && <input type="hidden" name="instant" value="on" />}
      {keepLegacy && <input type="hidden" name="keep_groups" value="1" />}

      {/* 두 탭의 칸은 늘 폼 안에 있다 (숨긴 탭도 함께 저장된다) */}
      <div role="tabpanel" hidden={view !== "basic"}>
      <section className="rounded-2xl border border-ink/10 p-3 sm:p-4">
        <label className="block text-xs font-bold">
          멘토링 이름
          <input name="name" defaultValue={name} maxLength={60} className={INPUT} />
        </label>
        <label className="mt-3 block text-xs font-bold">
          소개 문구
          <textarea name="intro" defaultValue={intro} rows={5} maxLength={2000} className={INPUT} placeholder="운영 기관 인사, 프로그램 목적, 회차별 일정 등" />
        </label>
        <p className="mt-1 text-[11px] text-mute">여기 적은 글이 신청 페이지 맨 위와 메일의 {"{멘토링}"}·{"{소개}"}에 그대로 들어갑니다.</p>
      </section>
      </div>

      <div role="tabpanel" hidden={view !== "ops"} className="space-y-3">

      <Card no={++no} title={`회차 계획 (팀당 ${sessions}회차)`}>
        <p className="mb-2 text-[11px] text-mute">회차마다 1:1과 그룹 중 하나를 고릅니다. 줄을 누르면 그 회차를 고칩니다.</p>
        {keepLegacy && <p className="mb-2 rounded-xl bg-[#fff5e4] px-3 py-2 text-[11px] font-semibold text-[#865510]">이 멘토링은 예전 방식(1:1 + {props.groupMode === "session" ? "세션형" : "팀형"} 그룹)으로 만들었습니다. 그룹으로 진행할 회차를 &lsquo;그룹&rsquo;으로 바꿔 주세요. 바꾸기 전까지 그룹 설정은 그대로 유지됩니다.</p>}
        <div className="grid gap-1.5">
          {rounds.map((r, i) => (
            <RoundPlanRow
              key={i}
              no={i + 1}
              plan={plan.find((x) => x.no === i + 1)}
              places={places}
              setup={r}
              onSetup={(patch) => setRound(i + 1, patch)}
              slots={rows.filter((g) => roundOf(g) === i + 1)}
              taken={groupTaken}
              onSlots={() => setSlotOpen(i + 1)}
            />
          ))}
        </div>
        <details className="mt-1.5 text-[11px] text-mute">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 font-bold text-planet-ink [&::-webkit-details-marker]:hidden">ⓘ 회차 계획 도움말<Saturn size={18} /></summary>
          <p className="mt-1">1:1 회차: 참가자가 기간 안에서 시간 칸을 골라 예약합니다. 회차 내용을 비우면 그 회차는 계획 없이 신청을 받습니다. 기간은 비워 두어도 됩니다. &lsquo;대면 (비대면도 가능)&rsquo;을 고르면 참가자가 신청할 때 대면·비대면 중 하나를 고릅니다 (일정 탭에서 그 시간에 두 방식을 모두 체크해 두세요). 대면 장소를 정하면 참가자는 고르지 않고 그 장소로 안내됩니다. 장소 목록은 설정 → 기본 진행 정보에서 바꿉니다. 회차 안내에 적은 글은 신청 페이지와 안내 메일의 그 회차 카드에 바로 보입니다. 일정이나 방식이 바뀌면 여기만 고쳐 저장하세요.</p>
          <p className="mt-1">그룹 회차: &lsquo;팀으로&rsquo;는 아래 팀이 그 회차를 함께 진행하고, &lsquo;이 회차 시간대 그룹&rsquo;은 그 회차 안에서 날짜·시간이 다른 그룹을 만들어 참가자가 하나를 고릅니다.</p>
        </details>
      </Card>

      {showTeams && (
        <Card no={++no} title="팀">
          <p className="text-[11px] text-mute">{teamRounds.length ? `${teamRounds.map((r) => r.no).join("·")}회차를 이 팀으로 진행합니다. 참가자는 처음에 팀을 고릅니다.` : "예전 방식의 그룹입니다."}</p>
          <p className="mt-2 text-xs font-bold tabular-nums">팀 {teams.length}개 · 총 정원 {teamCap}명</p>
          {teams.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {teams.map((r) => (
                <li key={r.id} className="rounded-full border border-ink/10 bg-white px-2.5 py-1 text-[11px] font-bold">
                  {r.name || "이름 없음"} <span className="font-semibold tabular-nums text-mute">{groupTaken[r.id] ?? 0}/{r.capacity}</span>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => setTeamOpen(true)} className="mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-planet-ink px-4 text-xs font-bold text-white hover:brightness-110">
            ✎ 팀 설정
          </button>
        </Card>
      )}

      <Card no={++no} title="신청 방법">
        <Row label="누가 신청하나요">
          <Seg label="참가 방식" value={join} options={[["roster", "명단에 있는 사람만"], ["open", "누구나 (공개 참가)"]] as const} onPick={(v) => { setJoin(v); touch(); }} />
          <p className="mt-1.5 text-[11px] text-mute">{JOIN_MODE_HINT[join]}</p>
        </Row>
        {hasOneOnOne && (
          <Row label="1:1 신청하면">
            <Seg label="확정 방식" value={instant ? "now" : "check"} options={[["check", "멘토가 확인 후 확정"], ["now", "바로 확정"]] as const} onPick={(v) => { setInstant(v === "now"); touch(); }} />
          </Row>
        )}
        {showTeams ? (
          <Row label="1인당 신청">
            <span className="flex items-center gap-2 text-xs font-bold text-mute">
              <input name="group_pick" type="number" defaultValue={groupPick} aria-label="1인당 신청 팀 수" className="w-20 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-planet-ink" />
              팀까지
            </span>
          </Row>
        ) : <input type="hidden" name="group_pick" value={groupPick} />}
      </Card>
      </div>

      {/* 팀·시간대 그룹 창: 늘 붙어 있어 닫혀 있어도 칸이 폼에 남는다 (지우지 않는 한 저장된 그룹이 사라지지 않는다) */}
      <KeptDialog open={teamOpen} onClose={() => setTeamOpen(false)} wide label="팀 설정" title="✎ 팀 설정" hint="팀 이름·정원·방식·담당 멘토를 정합니다" footer={footer}>
        <GroupRowsEditor rows={rows} setRows={setRows} crew={crew} taken={groupTaken} />
      </KeptDialog>
      {rounds.map((_, i) => (
        <KeptDialog key={i} open={slotOpen === i + 1} onClose={() => setSlotOpen(0)} wide label={`${i + 1}회차 시간대 그룹`} title={`✎ ${i + 1}회차 시간대 그룹`} hint="이 회차에서 참가자가 고를 그룹(날짜·시간·장소)을 만듭니다" footer={footer}>
          <GroupRowsEditor round={i + 1} rows={rows} setRows={setRows} crew={crew} taken={groupTaken} />
        </KeptDialog>
      ))}

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-2 border-t border-ink/10 bg-white px-1 py-3">
        {saveButton("저장")}
        {status}
      </div>
      <ChangeConfirm key={ask ? "ask" : "idle"} lines={ask?.lines ?? null} onClose={() => setAsk(null)} onSave={(notify) => { if (ask) { if (notify) ask.data.set("notify", "on"); send(ask.data); } setAsk(null); }} />
    </form>
      </div>
    </div>
  );
}

/** 설정 창의 하위 메뉴: 넓은 화면은 왼쪽 세로 메뉴, 좁은 화면은 위에 가로로 놓인다. 바깥은 SIDE_GRID 격자. */
const SIDE_GRID = "mt-4 sm:grid sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-5";
function SideMenu<K extends string>({ label, items, value, onPick, numbered }: { label: string; items: { key: K; label: string; note?: string; dot?: boolean }[]; value: K; onPick: (k: K) => void; numbered?: boolean }) {
  return (
    <div role="tablist" aria-orientation="vertical" aria-label={label} className="relative mb-3 flex flex-wrap gap-1 sm:sticky sm:top-0 sm:mb-0 sm:flex-col sm:flex-nowrap sm:self-start sm:border-r sm:border-ink/10 sm:pr-3">
      {items.map((it, i) => {
        const on = value === it.key;
        return (
          <button key={it.key} type="button" role="tab" aria-selected={on} onClick={() => onPick(it.key)} className={`flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[13px] font-bold transition-colors sm:px-3 sm:py-2 sm:text-sm ${on ? "bg-sky-0 text-planet-ink" : "text-mute hover:bg-ink/[0.03] hover:text-ink"}`}>
            {numbered && <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-black ${on ? "bg-planet-ink text-white" : "bg-ink/[0.06] text-mute"}`}>{i + 1}</span>}
            <span className="flex-1">{it.label}</span>
            {it.note && <span className="text-xs font-bold text-mute">{it.note}</span>}
            {it.dot && <span title="문구를 바꿈" aria-label="문구를 바꿈" className="h-1.5 w-1.5 shrink-0 rounded-full bg-planet" />}
          </button>
        );
      })}
      <Satellite at={value} track tone="var(--color-planet-ink)" />
    </div>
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
    <div className={SIDE_GRID}>
      <SideMenu
        label="메일 종류"
        value={kind}
        onPick={(k) => {
          setKind(k);
          setShowPreview(false);
        }}
        items={MAIL_KINDS.map((k) => ({ key: k.kind, label: k.label, dot: (Object.keys(texts[k.kind]) as (keyof MailText)[]).some((f) => texts[k.kind][f] !== DEFAULT_MAIL[k.kind][f]) }))}
      />
      <div className="min-w-0 space-y-3">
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
    </div>
  );
}

const JOIN_MODE_HINT: Record<JoinMode, string> = {
  roster: "명단에 있는 사람만 이름을 골라 신청합니다. 명단은 멘토링 카드 위쪽 참가자 카드의 '+ 참가자 추가'로 채웁니다.",
  open: "비밀번호를 아는 누구나 참가 등록할 수 있고, 등록한 사람은 명단에 자동으로 들어옵니다.",
};


const MODE_SHORT: Record<string, string> = { remote: "비대면", in_person: "대면", both_in_person: "대면·비대면", both_remote: "비대면·대면" };
const shortDate = (d: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");

/** 회차 계획 한 줄: 평소엔 요약(형태 · 내용 · 방식 · 기간)만, 누르면 그 회차만 펼쳐 고친다. 접혀 있어도 칸은 폼에 남아 함께 저장된다 */
function RoundPlanRow({ no, plan: p, places, setup, onSetup, slots, taken, onSlots }: {
  no: number;
  plan?: SessionPlan;
  places: string[];
  setup: RoundSetup;
  onSetup: (patch: Partial<RoundSetup>) => void;
  /** 이 회차의 시간대 그룹 */
  slots: GroupRow[];
  taken: Record<string, number>;
  onSlots: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(p?.title ?? "");
  const [mode, setMode] = useState(p ? (sessionModes(p).length > 1 ? `both_${p.mode}` : p.mode) : "in_person");
  const [from, setFrom] = useState(p?.from ?? "");
  const [until, setUntil] = useState(p?.until ?? "");
  const [note, setNote] = useState(p?.note ?? "");
  const [noteOpen, setNoteOpen] = useState(Boolean(p?.note));
  const [place, setPlace] = useState(p?.place && places.includes(p.place) ? p.place : "");
  const group = setup.kind === "group";
  const slot = group && setup.type === "slot";
  const dates = from || until ? `${shortDate(from) || "?"} ~ ${shortDate(until) || "?"}` : "기간 없음";
  const badge = !group ? "1:1" : slot ? `그룹 · 시간대 ${slots.length}개` : "그룹 · 팀";
  return (
    <div className={`rounded-xl border ${open ? "border-planet-ink/40 bg-sky-0" : "border-ink/10 bg-white"}`}>
      <input type="hidden" name={`kind_${no}`} value={setup.kind} />
      <input type="hidden" name={`gtype_${no}`} value={setup.type} />
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full min-w-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-sky-0">
        <span className="shrink-0 font-mono text-xs font-bold text-planet-ink">{no}회차</span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${group ? "bg-[#efe9ff] text-[#5b3fb5]" : "bg-sky-0 text-planet-ink"}`}>{badge}</span>
        <span className={`min-w-0 flex-1 truncate ${title ? "font-bold" : "text-mute"}`}>{title || "내용 미정"}</span>
        {!group && <span className="hidden shrink-0 text-xs text-mute sm:inline">{MODE_SHORT[mode] ?? ""}</span>}
        <span className={`shrink-0 text-xs tabular-nums ${from || until ? "text-ink" : "text-mute"}`}>{dates}</span>
        {note && <span aria-label="회차 안내 있음" className="shrink-0 text-xs">📝</span>}
        <span aria-hidden="true" className="flex shrink-0 items-center gap-1 text-xs text-mute">{open ? "접기" : "✎"}<Saturn size={18} /></span>
      </button>
      <div hidden={!open} className="space-y-2 border-t border-ink/10 p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-mute">진행 형태</span>
          <Seg label={`${no}회차 진행 형태`} value={setup.kind} options={[["one_on_one", ROUND_KIND_LABEL.one_on_one], ["group", ROUND_KIND_LABEL.group]] as const} onPick={(v) => onSetup({ kind: v })} />
          {group && (
            <>
              <span className="text-[11px] font-bold text-mute">그룹 방식</span>
              <Seg label={`${no}회차 그룹 방식`} value={setup.type} options={[["team", ROUND_GROUP_TYPE_LABEL.team], ["slot", ROUND_GROUP_TYPE_LABEL.slot]] as const} onPick={(v) => onSetup({ type: v })} />
            </>
          )}
        </div>
        <input name={`title_${no}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={group ? "회차 내용 (예: IR 피칭 리허설)" : "회차 내용 (예: 사업계획서 검토)"} maxLength={120} aria-label={`${no}회차 내용`} className="w-full rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm" />
        <div className="grid grid-cols-2 gap-2">
          {/* 그룹 회차는 방식·장소를 그룹마다 정한다 (칸은 숨겨 두고 값만 함께 보낸다) */}
          <select hidden={group} name={`mode_${no}`} value={mode} onChange={(e) => setMode(e.target.value)} aria-label={`${no}회차 방식`} className="col-span-2 rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm">
            <option value="remote">비대면</option>
            <option value="in_person">대면</option>
            <option value="both_in_person">대면 (비대면도 가능)</option>
            <option value="both_remote">비대면 (대면도 가능)</option>
          </select>
          <input type="date" name={`from_${no}`} value={from} onChange={(e) => setFrom(e.target.value)} aria-label={`${no}회차 시작일`} className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm" />
          <input type="date" name={`until_${no}`} value={until} onChange={(e) => setUntil(e.target.value)} aria-label={`${no}회차 마지막 날`} className="rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm" />
        </div>
        {places.length > 0 && (
          <label hidden={group} className="flex flex-wrap items-center gap-2 text-xs font-bold text-mute">
            대면 장소
            <select name={`place_${no}`} value={place} onChange={(e) => setPlace(e.target.value)} aria-label={`${no}회차 대면 장소`} className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm font-normal text-ink">
              <option value="">{places.length > 1 ? `참가자가 고름 (${places.length}곳 중)` : places[0]}</option>
              {places.length > 1 && places.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
        )}
        {group && !slot && <p className="rounded-lg bg-white px-2.5 py-2 text-[11px] font-semibold text-mute">아래 &lsquo;팀&rsquo;에서 정한 팀이 이 회차를 함께 진행합니다.</p>}
        {slot && (
          <div className="rounded-lg bg-white px-2.5 py-2">
            {slots.length ? (
              <ul className="mb-2 flex flex-wrap gap-1.5">
                {slots.map((g) => (
                  <li key={g.id} className="rounded-full border border-ink/10 px-2.5 py-1 text-[11px] font-bold">
                    {g.name || "이름 없음"}{g.date ? ` · ${shortDate(g.date)}${g.start ? ` ${g.start}` : ""}` : ""} <span className="font-semibold tabular-nums text-mute">{taken[g.id] ?? 0}/{g.capacity}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mb-2 text-[11px] font-semibold text-[#865510]">아직 시간대 그룹이 없습니다.</p>}
            <button type="button" onClick={onSlots} className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-planet-ink px-3.5 text-xs font-bold text-white hover:brightness-110">
              ✎ 시간대 그룹 설정
            </button>
          </div>
        )}
        {noteOpen ? (
          <label className="flex flex-wrap items-start gap-2 text-xs font-bold text-mute">
            회차 안내
            <textarea name={`note_${no}`} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={SESSION_NOTE_MAX} aria-label={`${no}회차 안내·변경사항`} placeholder="변경사항·안내 (예: 11~13일은 비대면, 14·15일은 대면입니다)" className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm font-normal text-ink" />
          </label>
        ) : (
          <>
            <input type="hidden" name={`note_${no}`} value="" />
            <button type="button" onClick={() => setNoteOpen(true)} className="text-xs font-bold text-planet-ink hover:underline">+ 회차 안내 쓰기</button>
          </>
        )}
      </div>
    </div>
  );
}
