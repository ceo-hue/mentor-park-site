"use client";

import { Orb } from "@/components/ui/Orb";
import { EnvelopeIcon } from "./MailToggle";
import { useActionState, useState, useTransition, type ReactNode } from "react";
import { previewInvite, sendInvites, type InviteState } from "../invite-actions";
import { ScheduleFields, ScheduleToggle, sendButtonLabel, scheduleLabel } from "./SendTiming";
import { ROUND_BODY_MAX, ROUND_SUBJECT_MAX, roundNotice } from "@/lib/mentoring/roundNotice";
import { DOCUMENT_KINDS, fileSize, kindOf, MAX_INVITE_DOCUMENTS, type MentorDocument } from "@/lib/mentoring/documents";
/** 본문 위 고정 인사: 받는 분이 한 명이면 그 이름, 여럿이면 ○○ (보낼 때 각자 이름) */
export const greetingFor = (names: string[]) => `${names.length === 1 ? names[0] : "○○"} 대표님, 안녕하세요.`;

/** rounds: 신청(확정·확인 대기)한 회차 번호 */
type Person = { name: string; email: string; rounds: number[] };

/** 멘토 관리: 명단 참가자에게 신청 안내 메일 보내기 (자동 발송 또는 Gmail로 직접 쓰기) */
export function InvitePanel({
  embedded = false,
  mailPassword = "",
  projectId,
  projectName,
  sessions,
  path,
  people,
  mentorEmail,
  mailReady,
  initialRound = 0,
  documents = null,
  mentor = "",
  initialEmails,
  emails,
  hideRoundChoice = false,
}: {
  /** 메일 보내기 칸이 위에서 종류(처음 안내·회차 안내)를 고를 때는 숨긴다 */
  hideRoundChoice?: boolean;
  /** 참가자 보드에서 체크한 사람만 처음에 골라 둔다 (없으면 전원) */
  initialEmails?: string[];
  /** 받는 사람을 참가자 보드의 체크로 정한다 (이 칸의 명단 체크는 숨김) */
  emails?: string[];
  /** 설정 → 자료함 (null이면 표가 없거나 불러오지 않음) */
  documents?: MentorDocument[] | null;
  /** 자료함 링크를 만들 멘토 */
  mentor?: string;
  /** 처음 고를 안내 (일정 탭 회차 카드에서 열 때 그 회차). 0이면 처음 안내 */
  initialRound?: number;
  /** 안내 메일에 넣을 시트 비밀번호 (멘토링 설정 → 시트 비밀번호에서 정한 값, 없으면 빈칸) */
  mailPassword?: string;
  embedded?: boolean;
  projectId: string;
  projectName: string;
  sessions: number;
  path: string;
  people: Person[];
  mentorEmail: string;
  mailReady: boolean;
}) {
  const [open, setOpen] = useState(embedded);
  const [ownPicked, setPicked] = useState<number[]>(() => people.flatMap((p, i) => (!initialEmails || initialEmails.includes(p.email.trim().toLowerCase()) ? [i] : [])));
  const picked = emails ? people.flatMap((p, i) => (emails.includes(p.email.trim().toLowerCase()) ? [i] : [])) : ownPicked;
  const password = mailPassword;
  const [state, action, pending] = useActionState<InviteState, FormData>(sendInvites, {});
  const [, start] = useTransition();
  const [preview, previewAction, previewing] = useActionState<{ html?: string; subject?: string; error?: string }, FormData>(previewInvite, {});
  const [showPreview, setShowPreview] = useState(false);
  const [sendAt, setSendAt] = useState("");
  const [docIds, setDocIds] = useState<string[]>([]);
  // 0: 처음 안내(전체 회차) / 2 이상: 그 회차 시작 안내
  const [round, setRound] = useState(initialRound >= 2 && initialRound <= sessions ? initialRound : 0);
  // 회차 시작 안내 문구: 기본 문구에서 시작해 고쳐 보낼 수 있다 (회차를 바꾸면 그 회차 기본 문구로)
  const [text, setText] = useState(() => roundNotice(projectName, round || 2));
  const pickRound = (n: number) => {
    setRound(n);
    if (n) setText(roundNotice(projectName, n));
  };
  const textDirty = round > 0 && (text.subject !== roundNotice(projectName, round).subject || text.body !== roundNotice(projectName, round).body);
  const roundChoices = Array.from({ length: Math.max(0, sessions - 1) }, (_, i) => i + 2);
  const notBooked = people.flatMap((p, i) => (round && !p.rounds.includes(round) ? [i] : []));
  const openPreview = () => {
    const data = new FormData();
    data.set("project", projectId);
    if (round) {
      data.set("round", String(round));
      data.set("subject", text.subject);
      data.set("body", text.body);
    }
    picked.forEach((i) => data.append("to", String(i)));
    docIds.forEach((id) => data.append("doc", id));
    setShowPreview(true);
    start(() => previewAction(data));
  };

  const submit = (test: boolean) => {
    const data = new FormData();
    data.set("project", projectId);
    if (round) {
      data.set("round", String(round));
      data.set("subject", text.subject);
      data.set("body", text.body);
    }
    if (test) data.set("test", "1");
    else if (sendAt) data.set("send_at", sendAt);
    picked.forEach((i) => data.append("to", String(i)));
    docIds.forEach((id) => data.append("doc", id));
    start(() => action(data));
  };

  const gmailUrl = () => {
    const url = new URL(path, window.location.origin).toString();
    const body = [
      "안녕하세요.",
      ...(round ? [text.body] : [`${projectName} 일정 신청 안내드립니다.`]),
      "",
      ...(round ? [] : [`- 진행: 팀당 ${sessions}회차, 1회 1시간`]),
      `- 신청 링크: ${url}`,
      `- 비밀번호: ${password || "[여기에 시트 비밀번호를 적어 주세요]"}`,
      "",
      round ? `페이지에서 본인 이름에 체크하고 ${round}회차에서 원하는 시간을 고르면 신청됩니다.` : "페이지에서 본인 이름에 체크하고 회차별로 원하는 시간을 고르면 바로 신청이 완료됩니다.",
      "(휴대폰은 첨부한 QR을 찍어도 신청 페이지가 열립니다)",
    ].join("\n");
    const q = new URLSearchParams({
      view: "cm",
      fs: "1",
      authuser: mentorEmail,
      bcc: picked.map((i) => people[i].email).join(","),
      su: round ? text.subject : `[온에어플래닛 멘토링] ${projectName} 일정 신청 안내`,
      body,
    });
    return `https://mail.google.com/mail/?${q}`;
  };

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-planet-ink px-4 text-xs font-bold text-white hover:brightness-110">
          <EnvelopeIcon className="size-5 shrink-0" />참가자에게 안내 메일
        </button>
        <span className="text-xs text-mute">명단 {people.length}명에게 신청 링크·QR·비밀번호를 보냅니다.</span>
      </div>
    );
  }

  const all = picked.length === people.length;
  return (
    <div className={embedded ? "" : "rounded-2xl border border-ink/10 bg-white p-4"}>
      <div className={embedded ? "hidden" : "flex flex-wrap items-center justify-between gap-2"}>
        <p className="text-sm font-black">참가자에게 안내 메일</p>
        <button type="button" onClick={() => setOpen(false)} className="text-xs font-bold text-mute hover:text-ink">
          닫기
        </button>
      </div>

      {!hideRoundChoice && roundChoices.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-bold text-mute">보낼 안내</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {[0, ...roundChoices].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={round === n}
                onClick={() => {
                  pickRound(n);
                  setShowPreview(false);
                }}
                className={`min-h-9 rounded-full px-4 text-xs font-bold transition ${round === n ? "bg-planet-ink text-white" : "border border-ink/15 bg-white hover:border-planet-ink"}`}
              >
                {n ? `${n}회차 시작 안내` : "처음 안내 (전체 회차)"}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-mute">
            {round
              ? `${round - 1}회차가 끝나고 ${round}회차를 시작한다는 안내입니다. ${round}회차 일정과 신청 링크·QR·비밀번호가 들어갑니다.`
              : "전체 회차 일정과 신청 링크·QR·비밀번호를 처음 안내합니다. 이 메일의 문구는 '멘토링 설정 → 메일 문구 → 신청 안내'에서 고칩니다."}
          </p>
        </div>
      )}

      {round > 0 && (
        <div className="mt-3 rounded-xl border border-ink/10 bg-sky-0 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-black">{round}회차 안내 문구 <span className="font-semibold text-mute">· 고쳐서 보낼 수 있습니다</span></p>
            {textDirty && <button type="button" onClick={() => { setText(roundNotice(projectName, round)); setShowPreview(false); }} className="text-xs font-bold text-planet-ink hover:text-ink">기본 문구로</button>}
          </div>
          <label className="mt-2 block text-xs font-bold text-mute">
            메일 제목
            <input value={text.subject} maxLength={ROUND_SUBJECT_MAX} onChange={(e) => { setText((t) => ({ ...t, subject: e.target.value })); setShowPreview(false); }} className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-2.5 py-2 text-sm font-normal text-ink" />
          </label>
          <label className="mt-2 block text-xs font-bold text-mute">
            본문
            <div className="mt-1 overflow-hidden rounded-lg border border-ink/15 bg-white focus-within:border-planet-ink">
              <p className="flex items-center justify-between gap-2 border-b border-dashed border-ink/10 bg-sky-0 px-2.5 py-2 text-sm font-normal text-ink/70"><span className="min-w-0 truncate">{greetingFor(picked.map((i) => people[i].name))}</span><span className="shrink-0 text-[10px] font-bold text-mute">🔒 고정 인사</span></p>
              <textarea value={text.body} rows={6} maxLength={ROUND_BODY_MAX} onChange={(e) => { setText((t) => ({ ...t, body: e.target.value })); setShowPreview(false); }} className="block w-full resize-y border-0 bg-white px-2.5 py-2 text-sm font-normal leading-relaxed text-ink focus:outline-none" />
            </div>
          </label>
          <p className="mt-1 text-[11px] text-mute">본문 아래에 {round}회차 일정, 신청 링크·QR·비밀번호가 붙습니다.</p>
        </div>
      )}

      {emails ? (
        /* 받는 사람은 창 제목에 이름으로 나온다. 아무도 없을 때만 알린다 */
        picked.length === 0 && <p className="mt-3 rounded-xl bg-[#fdecec] px-3 py-2 text-sm font-semibold text-[#9a3030]">받는 사람이 없습니다. 참가자 카드에서 체크해 주세요.</p>
      ) : (<>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-mute">받는 사람 ({picked.length}/{people.length})</p>
        <div className="flex gap-3">
          {round > 0 && notBooked.length > 0 && notBooked.length < people.length && (
            <button type="button" onClick={() => setPicked(notBooked)} className="text-xs font-bold text-planet-ink">
              {round}회차 미신청 {notBooked.length}명만
            </button>
          )}
          <button type="button" onClick={() => setPicked(all ? [] : people.map((_, i) => i))} className="text-xs font-bold text-planet-ink">
            {all ? "모두 해제" : "모두 선택"}
          </button>
        </div>
      </div>
      <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
        {people.map((p, i) => (
          <li key={p.email}>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-ink/10 px-3 py-2 text-sm has-[:checked]:border-planet-ink has-[:checked]:bg-sky-0">
              <input
                type="checkbox"
                checked={picked.includes(i)}
                onChange={(e) => setPicked((x) => (e.target.checked ? [...x, i].sort((a, b) => a - b) : x.filter((y) => y !== i)))}
                className="size-4 accent-planet-ink"
              />
              <b>{p.name}</b>
              <span className="min-w-0 truncate text-xs text-mute">{p.email}</span>
              {round ? (
                p.rounds.includes(round) && <span className="ml-auto shrink-0 rounded-full bg-[#edf8f1] px-2 py-0.5 text-[10px] font-bold text-[#1d6a45]">{round}회차 신청함</span>
              ) : (
                p.rounds.length > 0 && <span className="ml-auto shrink-0 rounded-full bg-[#edf8f1] px-2 py-0.5 text-[10px] font-bold text-[#1d6a45]">{p.rounds.length}회 신청</span>
              )}
            </label>
          </li>
        ))}
      </ul>
      </>)}

      <p className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold ${password ? "bg-[#edf8f1] text-[#1d6a45]" : "bg-[#fff5e4] text-[#865510]"}`}>
        {password ? <>2단계에 들어갈 시트 비밀번호: <b className="font-mono tracking-wider">{password}</b></> : "2단계에 비밀번호가 들어가지 않고 '따로 안내드린 비밀번호를 입력해 주세요'로 나갑니다. '멘토링 설정 → 시트 비밀번호'에서 비밀번호를 저장하고 '안내 메일에 넣기'를 체크하세요."}
      </p>

      {/* 자료는 맨 아래 */}
      <DocChoice
        mentor={mentor}
        documents={documents}
        ids={docIds}
        onChange={(ids) => {
          setDocIds(ids);
          setShowPreview(false);
        }}
      />

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={previewing}
          onClick={openPreview}
          className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink disabled:opacity-50"
        >
          {previewing ? "불러오는 중…" : "미리보기"}
        </button>
        <button
          type="button"
          disabled={!mailReady || pending || !picked.length}
          onClick={() => submit(true)}
          className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-bold hover:border-planet-ink disabled:opacity-50"
        >
          나에게 보내기
        </button>
        <button
          type="button"
          disabled={!mailReady || pending || !picked.length}
          onClick={() => {
            if (window.confirm(`${round ? `${round}회차 시작 안내를 ` : "안내 메일을 "}${sendAt ? `${picked.length}명에게 ${scheduleLabel(sendAt)}에 보내도록 예약할까요?` : `${picked.length}명에게 보냅니다. 보낼까요?`}`)) submit(false);
          }}
          className="rounded-full bg-planet-ink px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
        >
          {pending ? (sendAt ? "예약하는 중…" : "보내는 중…") : sendButtonLabel(sendAt, "메일 발송")}
        </button>
        {mailReady && <ScheduleToggle value={sendAt} onChange={setSendAt} disabled={pending} shape="rounded-full px-4 py-2 text-xs font-bold" />}
        <a
          href={picked.length ? gmailUrl() : undefined}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={!picked.length}
          className={`rounded-full border border-[#c9d9fb] bg-sky-0 px-4 py-2 text-xs font-bold text-planet-ink hover:border-planet-ink ${picked.length ? "" : "pointer-events-none opacity-50"}`}
        >
          Gmail로 쓰기<Orb small />
        </a>
      </div>
      {mailReady && (
        <div className="mt-2">
          <ScheduleFields value={sendAt} onChange={setSendAt} disabled={pending} />
        </div>
      )}

      {showPreview && (preview.html || preview.error) && (
        <div className="mt-3 overflow-hidden rounded-2xl border border-ink/10">
          <div className="flex items-center justify-between gap-2 bg-sky-0 px-3 py-2">
            <p className="min-w-0 truncate text-xs font-bold">{preview.subject ?? "미리보기"}</p>
            <button type="button" onClick={() => setShowPreview(false)} className="shrink-0 text-xs font-bold text-mute hover:text-ink">
              닫기
            </button>
          </div>
          {preview.error ? (
            <p className="p-3 text-xs font-semibold text-[#b33d3d]">{preview.error}</p>
          ) : (
            <iframe title="메일 미리보기" srcDoc={preview.html} sandbox="" className="h-[880px] w-full bg-[#eef3ff]" />
          )}
        </div>
      )}
      {!mailReady && (
        <p className="mt-2 text-xs leading-relaxed text-mute">
          자동 발송은 Gmail 앱 비밀번호를 등록하면 켜집니다. 지금은 <b>Gmail로 쓰기</b>로 받는 사람(숨은 참조)·제목·본문이 채워진 메일을 열어 QR 이미지를 첨부해 보내세요.
        </p>
      )}
      {state.error && (
        <p role="alert" className="mt-2 rounded-xl bg-[#fdecec] px-3 py-2 text-xs font-semibold text-[#b33d3d]">
          {state.error}
        </p>
      )}
      {state.sent && (
        <p role="status" className="mt-2 rounded-xl bg-[#edf8f1] px-3 py-2 text-xs font-semibold text-[#1d6a45]">
          {state.test ? "나에게 보냈습니다: " : state.scheduled ? `${state.sent.length}명에게 ${state.scheduled}에 보내도록 예약했습니다 ('예약메일' 탭에서 바꾸거나 취소할 수 있습니다): ` : `${state.sent.length}명에게 보냈습니다: `}
          {state.sent.join(", ")}
          {state.failed?.length ? ` · 실패: ${state.failed.join(", ")}` : ""}
        </p>
      )}
    </div>
  );
}

/** 자료함에서 함께 보낼 자료 고르기 (멘토 콘텐츠 먼저). 메일에 다운로드 버튼으로 들어간다 */
export function DocChoice({ mentor, documents, ids, onChange, startOpen = false, title = "자료 선택", gmailNote = true, extra, before }: { mentor: string; documents: MentorDocument[] | null; ids: string[]; onChange: (ids: string[]) => void; startOpen?: boolean; title?: string; gmailNote?: boolean; /** 제목 옆에 두는 것 (예: 공유한 자료 링크 넣기) */ extra?: ReactNode; /** 제목 아래, 고르기 전에 보이는 것 (예: 참가자에게 이미 가져온 멘토 자료) */ before?: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  if (documents === null) return null;
  const settings = `/mentoring/admin?mentor=${mentor}&tab=settings&sub=meeting`;
  const groups = [...DOCUMENT_KINDS].reverse().map((k) => ({ ...k, list: documents.filter((d) => kindOf(d) === k.kind) })).filter((g) => g.list.length);
  const chosen = documents.filter((d) => ids.includes(d.id));
  const toggle = (id: string) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= MAX_INVITE_DOCUMENTS ? ids : [...ids, id]);
  return (
    <div className="mt-3 rounded-xl border border-ink/10 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="text-xs font-black">{title}</p>
          {extra}
        </div>
        <span className="flex gap-3 text-xs font-bold">
          {documents.length > 0 && (
            <button type="button" onClick={() => setOpen((x) => !x)} className="text-planet-ink">
              {open ? "접기" : `자료 선택 (${ids.length}/${MAX_INVITE_DOCUMENTS})`}
            </button>
          )}
          <a href={settings} className="text-mute hover:text-ink">멘토 자료함<Orb small /></a>
        </span>
      </div>
      {before}
      {documents.length === 0 ? (
        !before && <p className="mt-1.5 text-xs text-mute">자료함이 비어 있습니다. 설정 → 자료함에 개인자료·멘토 콘텐츠를 올려 두면 여기서 골라 보낼 수 있습니다.</p>
      ) : !open ? (
        chosen.length ? (
          <p className="mt-1.5 text-xs text-ink">{chosen.map((d) => `📎 ${d.name}`).join("  ")}</p>
        ) : (
          !before && <p className="mt-1.5 text-xs text-mute">자료 없음</p>
        )
      ) : (
        <div className="mt-2 space-y-2">
          {groups.map((g) => (
            <div key={g.kind}>
              <p className="text-[11px] font-bold text-mute">{g.label}</p>
              <ul className="mt-1 space-y-1">
                {g.list.map((d) => (
                  <li key={d.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-sky-0 has-[:checked]:bg-sky-0">
                      <input type="checkbox" checked={ids.includes(d.id)} disabled={!ids.includes(d.id) && ids.length >= MAX_INVITE_DOCUMENTS} onChange={() => toggle(d.id)} className="size-4 accent-planet-ink" />
                      <b className="min-w-0 flex-1 truncate">{d.name}</b>
                      <span className="shrink-0 text-xs text-mute">{fileSize(d.size)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {ids.length > 0 && <p className="mt-1.5 text-[11px] text-mute">메일에 자료마다 &lsquo;다운로드&rsquo; 버튼이 들어갑니다 (보낸 날부터 90일).{gmailNote && <> 자동 발송·예약에만 들어가고, &lsquo;Gmail로 쓰기&rsquo;에는 들어가지 않습니다.</>}</p>}
    </div>
  );
}
