import { teamKey, type Booking, type Project } from "./config";

export const MAX_PARTICIPANT_FILE_BYTES = 4 * 1024 * 1024;
export const PARTICIPANT_FILE_ACCEPT = ".pdf,.hwp,.hwpx,.docx,.pptx,.xlsx,.png,.jpg,.jpeg";

export type Participant = {
  email: string;
  name: string;
  company: string;
  item: string;
  phone: string;
  rounds: Pick<Booking, "id" | "date" | "hour" | "status" | "session_no" | "session_done">[];
};

export type ParticipantMaterial = {
  id: string;
  name: string;
  mime: string;
  size: number;
  shared: boolean;
};

export const canPreviewMaterial = (mime: string) => ["application/pdf", "image/png", "image/jpeg"].includes(mime);

export function projectParticipants(project: Project, bookings: Booking[]): Participant[] {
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
  return [...participants.values()];
}
