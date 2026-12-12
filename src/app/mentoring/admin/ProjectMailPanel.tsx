"use client";

import { useState, type ComponentProps } from "react";
import { FilesMailPanel, type FilesMailProps, type ParticipantFilesSlot } from "./FilesMailPanel";
import { InvitePanel } from "./InvitePanel";
import { EnvelopeIcon } from "./MailToggle";

export type InviteKit = Omit<ComponentProps<typeof InvitePanel>, "embedded" | "initialEmails" | "emails" | "initialRound" | "hideRoundChoice">;
/** 0: 처음 신청 안내 · 2 이상: 그 회차 시작 안내 · "general": 일반 안내(문구·자료) */
export type MailKind = number | "general";

/** 보낼 수 있는 메일 종류 (참가자 보드·카드에 버튼으로 바로 나온다) */
export function mailChoices(invite?: InviteKit): { kind: MailKind; label: string }[] {
  const rounds = invite ? Array.from({ length: Math.max(0, invite.sessions - 1) }, (_, i) => i + 2) : [];
  return [
    ...(invite ? [{ kind: 0 as MailKind, label: "신청 안내" }, ...rounds.map((n) => ({ kind: n as MailKind, label: `${n}회차 안내` }))] : []),
    { kind: "general", label: "일반 안내·자료" },
  ];
}

/**
 * 프로젝트 메일 보내기: 종류는 보드·카드의 버튼에서 이미 골랐고, 받는 사람은 체크한 사람으로 시작한다.
 * 신청·회차 안내는 링크·QR·비밀번호가 들어가는 안내 메일, 일반 안내는 멘토 문구 + 자료함 자료.
 */
export function ProjectMailPanel({ files, invite, emails, kind: asked, initialShare = false, own }: { files: FilesMailProps; invite?: InviteKit; emails: string[]; kind: MailKind; initialShare?: boolean; own?: ParticipantFilesSlot }) {
  const kind: MailKind = invite ? asked : "general";
  const help =
    kind === "general"
      ? "직접 쓴 안내와 고른 자료를 보냅니다."
      : kind === 0
        ? "전체 회차 일정과 신청 링크·QR·비밀번호를 안내합니다. 문구는 '프로젝트 설정 → 메일 문구 → 신청 안내'에서 고칩니다."
        : `${kind - 1}회차가 끝나고 ${kind}회차를 시작한다는 안내입니다. ${kind}회차 일정과 신청 링크·QR·비밀번호가 들어갑니다.`;
  return (
    <div>
      <p className="text-xs leading-relaxed text-mute">{help}</p>
      <div className="mt-2">
        {kind === "general" || !invite ? (
          <FilesMailPanel {...files} emails={emails} initialShare={initialShare} {...own} />
        ) : (
          <InvitePanel key={kind} embedded {...invite} initialRound={kind} hideRoundChoice emails={emails} />
        )}
      </div>
    </div>
  );
}

/** 메일 보내기 (한 곳): 신청 안내 · N회차 안내 · 일반 안내·자료 중 하나를 고르면 그 화면이 아래에 열린다 */
export function MailComposer({ files, invite, emails, initialShare = false, own }: { files: FilesMailProps; invite?: InviteKit; emails: string[]; initialShare?: boolean; /** 한 참가자: 그 사람 자료 칸 */ own?: ParticipantFilesSlot }) {
  const options = mailChoices(invite);
  const [pick, setPick] = useState<MailKind>("general");
  return (
    <div>
      <p className="text-xs font-bold text-mute">보낼 메일 고르기</p>
      {/* 편지 모양 버튼: 고른 것이 채워진다 */}
      <div role="group" aria-label="보낼 메일 고르기" className="mt-1.5 flex flex-wrap gap-2">
        {options.map((o) => {
          const on = pick === o.kind;
          return (
            <button
              key={String(o.kind)}
              type="button"
              aria-pressed={on}
              onClick={() => setPick(o.kind)}
              className={`inline-flex min-h-12 items-center gap-2.5 rounded-xl border px-4 text-sm font-bold transition-colors ${on ? "border-planet-ink bg-planet-ink text-white shadow-sm" : "border-ink/15 bg-white text-ink hover:border-planet-ink hover:text-planet-ink"}`}
            >
              <EnvelopeIcon className="size-6 shrink-0" />
              {o.label}
            </button>
          );
        })}
      </div>
      <div className="mt-3 border-t border-ink/10 pt-3">
        <ProjectMailPanel key={String(pick)} files={files} invite={invite} emails={emails} kind={pick} initialShare={initialShare} own={own} />
      </div>
    </div>
  );
}
