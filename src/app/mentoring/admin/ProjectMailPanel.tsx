"use client";

import type { ComponentProps } from "react";
import { FilesMailPanel, type FilesMailProps } from "./FilesMailPanel";
import { InvitePanel } from "./InvitePanel";

export type InviteKit = Omit<ComponentProps<typeof InvitePanel>, "embedded" | "initialEmails" | "initialRound" | "hideRoundChoice">;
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
export function ProjectMailPanel({ files, invite, initialEmails, kind: asked, initialShare = false }: { files: FilesMailProps; invite?: InviteKit; initialEmails?: string[]; kind: MailKind; initialShare?: boolean }) {
  const kind: MailKind = invite ? asked : "general";
  const help =
    kind === "general"
      ? "직접 쓴 안내 문구에 자료함 자료(다운로드 버튼)와 일정·공유 자료 버튼을 넣어 보냅니다."
      : kind === 0
        ? "전체 회차 일정과 신청 링크·QR·비밀번호를 안내합니다. 문구는 '프로젝트 설정 → 메일 문구 → 신청 안내'에서 고칩니다."
        : `${kind - 1}회차가 끝나고 ${kind}회차를 시작한다는 안내입니다. ${kind}회차 일정과 신청 링크·QR·비밀번호가 들어갑니다.`;
  return (
    <div>
      <p className="text-xs leading-relaxed text-mute">{help}</p>
      <div className="mt-2">
        {kind === "general" || !invite ? (
          <FilesMailPanel {...files} initialEmails={initialEmails} initialShare={initialShare} />
        ) : (
          <InvitePanel key={kind} embedded {...invite} initialRound={kind} hideRoundChoice initialEmails={initialEmails} />
        )}
      </div>
    </div>
  );
}
