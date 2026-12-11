"use client";

import { useState, type ComponentProps } from "react";
import type { MentorDocument } from "@/lib/mentoring/documents";
import { BulkMaterials } from "./BulkMaterials";
import { FilesMailPanel, type FilesMailProps } from "./FilesMailPanel";
import { InvitePanel } from "./InvitePanel";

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
export function ProjectMailPanel({ files, invite, emails, kind: asked, initialShare = false }: { files: FilesMailProps; invite?: InviteKit; emails: string[]; kind: MailKind; initialShare?: boolean }) {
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
          <FilesMailPanel {...files} emails={emails} initialShare={initialShare} />
        ) : (
          <InvitePanel key={kind} embedded {...invite} initialRound={kind} hideRoundChoice emails={emails} />
        )}
      </div>
    </div>
  );
}

type Pick = MailKind | "materials";

/**
 * 메일 보내기 (한 곳): 보낼 것을 하나 고르면 그 화면이 아래에 열린다.
 * 신청 안내 · N회차 안내 · 일반 안내·자료(메일), 자료만 넣기(메일 없이 참가자 메모·자료에).
 */
export function MailComposer({ files, invite, emails, initialShare = false, materials }: {
  /** 명단이 있을 때만 메일 종류가 나온다 */
  files?: FilesMailProps;
  invite?: InviteKit;
  emails: string[];
  initialShare?: boolean;
  /** 자료만 넣기 (자료함 → 체크한 사람들의 메모·자료) */
  materials?: { projectId: string; mentor: string; library: MentorDocument[] | null; people: { name: string; email: string }[] };
}) {
  const options: { kind: Pick; label: string; note: string }[] = [
    ...(files
      ? mailChoices(invite).map((c) => ({
          kind: c.kind as Pick,
          label: c.label,
          note: c.kind === "general" ? "직접 쓴 문구 · 자료함 자료 · 일정·공유 자료 버튼" : c.kind === 0 ? "전체 회차 일정 · 신청 링크·QR·비밀번호" : `${c.kind}회차 일정 · 신청 링크·QR·비밀번호`,
        }))
      : []),
    ...(materials ? [{ kind: "materials" as Pick, label: "자료만 넣기", note: "메일 없이 자료함 자료를 각자의 메모·자료에" }] : []),
  ];
  const [pick, setPick] = useState<Pick>(options.some((o) => o.kind === "general") ? "general" : (options[0]?.kind ?? "general"));
  return (
    <div>
      <p className="text-xs font-bold text-mute">보낼 것 고르기</p>
      <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
        {options.map((o) => (
          <label key={String(o.kind)} className="flex cursor-pointer items-start gap-2 rounded-xl border border-ink/10 bg-white px-3 py-2 has-[:checked]:border-planet-ink has-[:checked]:bg-sky-0">
            <input type="radio" name="mail-pick" checked={pick === o.kind} onChange={() => setPick(o.kind)} className="mt-0.5 size-4 accent-planet-ink" />
            <span className="min-w-0">
              <b className="block text-sm">{o.kind === "materials" ? "📎" : "✉"} {o.label}</b>
              <span className="block text-xs text-mute">{o.note}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="mt-3 border-t border-ink/10 pt-3">
        {pick === "materials" && materials ? (
          <BulkMaterials projectId={materials.projectId} mentor={materials.mentor} library={materials.library} people={materials.people} />
        ) : files ? (
          <ProjectMailPanel key={String(pick)} files={files} invite={invite} emails={emails} kind={pick as MailKind} initialShare={initialShare} />
        ) : null}
      </div>
    </div>
  );
}
