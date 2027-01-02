import { isGroupRound, teamKey, todayKST, usesRoundKinds, type Booking, type GroupSignup, type Project } from "./config";

export const MAX_PARTICIPANT_FILE_BYTES = 4 * 1024 * 1024;
export const PARTICIPANT_FILE_ACCEPT = ".pdf,.hwp,.hwpx,.docx,.pptx,.xlsx,.md,.markdown,.png,.jpg,.jpeg";
/** 한 번에 고를 수 있는 파일 수 (한 개씩 차례로 올린다) */
export const MAX_PARTICIPANT_FILES_AT_ONCE = 10;

export type Participant = {
  email: string;
  name: string;
  company: string;
  item: string;
  phone: string;
  rounds: ParticipantRound[];
};
/** 한 회차 칸. 1:1은 예약 그대로, 그룹 회차는 신청한 팀·그룹 이름(group)이 붙고 날짜가 지나면 완료로 본다 */
export type ParticipantRound = Pick<Booking, "id" | "date" | "hour" | "status" | "session_no" | "session_done"> & { group?: string };

export type ParticipantMaterial = {
  id: string;
  name: string;
  mime: string;
  size: number;
  shared: boolean;
};

/**
 * 멘토링 일지: 회차마다 다룬 내용과 다음 할 일. 저장하면 그 참가자의 MY에 쌓인다.
 * 멘토만 보는 '멘토 메모'와는 이름도, 칸도, 저장하는 곳도 따로다.
 */
export type SessionLog = {
  /** 회차 번호. 0은 회차 없이 진행한 그룹 멘토링 전체 */
  no: number;
  covered: string;
  next: string;
  updated: string;
};
export const SESSION_LOG_LIMIT = { covered: 3000, next: 1000 } as const;
export const roundName = (no: number) => no ? `${no}회차` : "멘토링 전체";

export const canPreviewMaterial = (mime: string) => ["application/pdf", "image/png", "image/jpeg"].includes(mime);

export function projectParticipants(project: Project, bookings: Booking[], signups: GroupSignup[] = [], today = todayKST()): Participant[] {
  const participants = new Map<string, Participant>();
  for (const person of project.roster ?? []) {
    const email = teamKey(person.email);
    participants.set(email, { email, name: person.name, company: person.company ?? "", item: person.item ?? "", phone: person.phone, rounds: [] });
  }
  for (const booking of bookings) {
    if (booking.project !== project.id || (booking.status !== "requested" && booking.status !== "confirmed")) continue;
    const email = teamKey(booking.email);
    const participant = participants.get(email) ?? { email, name: booking.name, company: booking.org, item: "", phone: booking.phone, rounds: [] };
    const { id, date, hour, status, session_no, session_done } = booking;
    participant.rounds.push({ id, date, hour, status, session_no, session_done });
    participants.set(email, participant);
  }
  // 회차별 형태를 정한 멘토링: 그룹 신청을 그 그룹 회차의 칸으로 넣는다
  if (usesRoundKinds(project)) {
    const rounds = (project.plan ?? []).filter(isGroupRound);
    for (const signup of signups) {
      if (signup.project !== project.id || signup.status !== "confirmed") continue;
      const group = project.groups?.find((g) => g.id === signup.group_id);
      if (!group) continue;
      const email = teamKey(signup.email);
      const participant = participants.get(email) ?? { email, name: signup.name, company: signup.company, item: signup.item, phone: signup.phone, rounds: [] };
      for (const r of rounds.filter((x) => (group.round ? x.no === group.round && x.group_type === "slot" : x.group_type !== "slot"))) {
        const date = group.round ? group.date ?? "" : r.until ?? "";
        const hour = group.round && group.start ? Number(group.start.slice(0, 2)) : -1;
        participant.rounds.push({ id: `group-${signup.id}`, date, hour, status: "confirmed", session_no: r.no, session_done: Boolean(date && date < today), group: group.name });
      }
      participants.set(email, participant);
    }
  }
  return [...participants.values()];
}
