import { defaultMentor, findMentor } from "@/content/mentors";
import { dateLabel, todayKST, type Booking, type MailLogKind } from "./config";

/** 문자 문구. 메일이 본편이고 문자는 "메일·페이지를 확인해 주세요"로 이끄는 짧은 알림이다 */

const HEAD = "[온에어플래닛]";
const time = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
const mentorName = (slug: string) => (findMentor(slug) ?? defaultMentor).name;

/** 오늘·내일이면 그 말로, 아니면 날짜로 */
export function dayWord(date: string, today = todayKST()) {
  if (date === today) return "오늘";
  const [y, m, d] = today.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return date === next ? "내일" : dateLabel(date);
}

/** 만나는 곳 한 줄: 대면이면 장소, 비대면이면 접속 링크가 있는 곳 */
function where(b: Pick<Booking, "meeting_mode" | "meeting_place">) {
  if (b.meeting_mode === "in_person" && b.meeting_place?.trim()) return ` 장소: ${b.meeting_place.trim()}.`;
  if (b.meeting_mode === "remote") return " 비대면이며 접속 링크는 아래 페이지에 있습니다.";
  return "";
}

/** 문자를 보내는 예약 메일 종류 */
export const TEXT_KINDS: readonly MailLogKind[] = ["confirmed", "declined", "cancelled", "updated"];

type TextBooking = Pick<Booking, "name" | "mentor" | "date" | "hour" | "meeting_mode" | "meeting_place">;

/** 예약 확정·거절·취소·진행 정보 변경 */
export function bookingText(b: TextBooking, kind: MailLogKind, url: string) {
  const when = `${dateLabel(b.date)} ${time(b.hour)}`;
  const hello = `${HEAD} ${b.name} 대표님,`;
  switch (kind) {
    case "confirmed":
      return `${hello} ${when} ${mentorName(b.mentor)} 멘토링이 확정되었습니다.${where(b)}\n${url}`;
    case "updated":
      return `${hello} ${when} 멘토링의 진행 정보가 바뀌었습니다. 확인해 주세요.\n${url}`;
    case "declined":
      return `${hello} 신청하신 ${when} 멘토링은 진행이 어려워 다른 시간을 부탁드립니다. 메일을 확인해 주세요.\n${url}`;
    case "cancelled":
      return `${hello} ${when} 멘토링이 취소되었습니다. 메일을 확인해 주세요.\n${url}`;
    default:
      return null;
  }
}

/** 1:1 멘토링 전날 알림 */
export function reminderText(b: TextBooking, url: string, today?: string) {
  return `${HEAD} ${b.name} 대표님, ${dayWord(b.date, today)} ${time(b.hour)} ${mentorName(b.mentor)} 멘토링이 있습니다.${where(b)}\n${url}`;
}

/** 그룹 멘토링 전날 알림 (그룹은 개인 페이지가 없어 메일로 안내한다) */
export function groupReminderText(args: { name: string; projectName: string; date: string; group: { name: string; when: string; mode?: "in_person" | "remote"; place?: string } }, today?: string) {
  const place = args.group.mode === "in_person" && args.group.place?.trim() ? ` 장소: ${args.group.place.trim()}.` : args.group.mode === "remote" ? " 비대면 접속 링크는 메일에 있습니다." : "";
  return `${HEAD} ${args.name} 대표님, ${dayWord(args.date, today)} ${args.projectName} ${args.group.name} 그룹 멘토링이 있습니다 (${args.group.when}).${place} 자세한 내용은 메일을 확인해 주세요.`;
}
