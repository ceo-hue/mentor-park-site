/**
 * 기관이 직접 여는 프로그램 (화면 · 서버 모두 쓴다. 서버 전용 모듈을 불러오지 않는다).
 * - 기관 계정: 운영자가 기관 가입을 승인하면 생긴다. trusted(신뢰 기관)면 만든 프로그램이 승인 없이 바로 게시된다
 * - 검토: 신뢰 기관이 아니면 '검토 중'(닫힘)으로 저장되고, 운영자가 승인하면 공개된다
 * - 멘토 초대: 기관이 고른 멘토는 초대만 되고, 멘토가 수락해야 연사 · 멘토단에 들어간다
 */

export type OrgAccount = { name: string; org: string; title: string; at: string; trusted: boolean; trusted_at?: string | null };
export const ORG_ACCOUNT_KEY = "orgacct:";
export const orgAccountKey = (email: string) => `${ORG_ACCOUNT_KEY}${email.trim().toLowerCase()}`;

export type ProgramOwner = { kind: "org"; email: string; name: string; org: string };
export type ReviewStatus = "pending" | "approved" | "rejected";
export type ProgramReview = {
  status: ReviewStatus;
  at: string;
  /** 승인 · 반려한 사람 (admin · 멘토 slug), 신뢰 기관이라 바로 게시면 "trusted" */
  by?: string;
  note?: string;
  /** 승인 뒤 기관이 내용을 고친 때 (운영자가 다시 볼 수 있게) */
  edited_at?: string | null;
};
export type InviteRole = "mentor" | "speaker";
export type InviteStatus = "invited" | "accepted" | "declined";
export type MentorInvite = { mentor: string; role: InviteRole; status: InviteStatus; at: string; answered_at?: string };

export const REVIEW_LABEL: Record<ReviewStatus, string> = { pending: "검토 중", approved: "게시됨", rejected: "반려" };
export const INVITE_LABEL: Record<InviteStatus, string> = { invited: "수락 대기", accepted: "수락", declined: "거절" };

/** 새로 만든 프로그램의 게시 상태: 신뢰 기관이면 바로 공개, 아니면 검토 중(닫힘) */
export function firstPublish(trusted: boolean, now: string): { hidden: boolean; review: ProgramReview } {
  return trusted ? { hidden: false, review: { status: "approved", at: now, by: "trusted" } } : { hidden: true, review: { status: "pending", at: now } };
}

/** 기관이 고친 뒤의 검토 상태: 반려된 것은 다시 검토 중으로, 승인된 것은 그대로 두고 고친 때를 남긴다 (신뢰 기관은 표시하지 않는다) */
export function reviewAfterEdit(before: ProgramReview | undefined, trusted: boolean, now: string): { review: ProgramReview; reopen: boolean } {
  if (!before) return { review: firstPublish(trusted, now).review, reopen: !trusted };
  if (before.status === "rejected") return trusted ? { review: { status: "approved", at: now, by: "trusted" }, reopen: false } : { review: { status: "pending", at: now }, reopen: true };
  if (before.status === "approved" && !trusted) return { review: { ...before, edited_at: now }, reopen: false };
  return { review: before, reopen: false };
}

/**
 * 기관이 고른 연사 · 멘토단을 초대 목록에 맞춘다.
 * 수락한 멘토만 실제 연사 · 멘토단에 들어간다. 새로 고른 멘토 · 거절했다가 다시 고른 멘토는 새로 초대된다. 빼면 초대도 빠진다.
 */
export function reconcileInvites(before: readonly MentorInvite[], picked: { mentors: readonly string[]; speakers: readonly string[] }, now: string) {
  const invites: MentorInvite[] = [];
  const fresh: MentorInvite[] = [];
  for (const role of ["speaker", "mentor"] as const) {
    for (const mentor of role === "mentor" ? picked.mentors : picked.speakers) {
      if (invites.some((x) => x.mentor === mentor && x.role === role)) continue;
      const old = before.find((x) => x.mentor === mentor && x.role === role);
      if (old && old.status !== "declined") invites.push(old);
      else {
        const inv: MentorInvite = { mentor, role, status: "invited", at: now };
        invites.push(inv);
        fresh.push(inv);
      }
    }
  }
  const accepted = (role: InviteRole) => invites.filter((x) => x.role === role && x.status === "accepted").map((x) => x.mentor);
  return { invites, fresh, mentors: accepted("mentor"), speakers: accepted("speaker") };
}

/** 멘토가 초대에 답한다. 없는 초대면 null */
export function answerInvite(invites: readonly MentorInvite[], mentor: string, role: InviteRole, accept: boolean, now: string): MentorInvite[] | null {
  const i = invites.findIndex((x) => x.mentor === mentor && x.role === role && x.status === "invited");
  if (i < 0) return null;
  return invites.map((x, j) => (j === i ? { ...x, status: accept ? "accepted" : "declined", answered_at: now } : x));
}

/** 편집 화면에서 기관이 고른 사람: 수락한 사람 + 아직 답을 기다리는 사람 */
export function pickedOf(invites: readonly MentorInvite[], role: InviteRole) {
  return invites.filter((x) => x.role === role && x.status !== "declined").map((x) => x.mentor);
}

/**
 * 운영자가 사이트 관리에서 기관 프로그램의 연사 · 멘토단을 직접 고쳤을 때: 운영자가 넣은 멘토는 수락한 것으로 남기고,
 * 운영자가 뺀 멘토는 수락 목록에서 빠진다. 아직 답을 기다리는 초대 · 거절은 그대로 둔다.
 */
export function adminInvites(before: readonly MentorInvite[], lists: { mentors: readonly string[]; speakers: readonly string[] }, now: string): MentorInvite[] {
  const out = before.filter((x) => x.status !== "accepted" && !(x.role === "mentor" ? lists.mentors : lists.speakers).includes(x.mentor));
  for (const role of ["speaker", "mentor"] as const) {
    for (const mentor of role === "mentor" ? lists.mentors : lists.speakers) {
      const old = before.find((x) => x.mentor === mentor && x.role === role && x.status === "accepted");
      out.push(old ?? { mentor, role, status: "accepted", at: now, answered_at: now });
    }
  }
  return out;
}
