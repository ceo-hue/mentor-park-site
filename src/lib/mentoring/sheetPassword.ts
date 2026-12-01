import type { Project } from "./config";
import { seal, unseal } from "./secretBox";

/**
 * 프로젝트 시트 비밀번호의 읽을 수 있는 사본 (서버 비밀값으로 암호화해 mail_password 열에 둔다).
 * 멘토 관리 화면에 비밀번호를 보여 주고, 안내 메일에 넣을지(inMail)도 함께 기억한다.
 */
export type SheetPassword = { password: string | null; inMail: boolean };

export const sealSheetPassword = (password: string, inMail: boolean) => seal(JSON.stringify({ p: password, m: inMail }));

export function readSheetPassword(project: Pick<Project, "mail_password">): SheetPassword {
  const raw = unseal(project.mail_password);
  if (raw === null) return { password: null, inMail: true };
  try {
    const v = JSON.parse(raw) as { p?: unknown; m?: unknown };
    if (typeof v?.p === "string") return { password: v.p, inMail: v.m !== false };
  } catch {
    // 예전 형식: 비밀번호 문자열만 저장 (메일에 넣는 것으로 저장했었다)
  }
  return { password: raw, inMail: true };
}
