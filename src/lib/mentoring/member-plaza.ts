import { currentTickets, redoKey } from "./event-tickets";
import { createHash } from "node:crypto";
import { bookingTimeLabel, meetingModeLabel, teamKey, type Project } from "./config";
import { WAITLIST_NOTE } from "./inquiries";
import type { MemberActivity, Store } from "./stores/shared";

export type Appointment = {
  date: string;
  time: string;
  title: string;
  status: string;
  mentor: string;
  event?: string;
  redo?: string;
  cancelled?: boolean;
};

export type Choice = "liked" | "schedule" | "recorded";
export const ownerOf = (identity:string) => createHash("sha256").update("plaza:v1:"+identity).digest("hex");

// One private key per choice avoids lost updates when two devices edit different items.
// Keys use no emails, cannot be company addresses and are excluded from public site settings.
export function choiceKey(owner:string, kind:Choice, id:string) {
  return "plaza:"+owner+":"+kind+":"+id;
}

export function validChoice(kind:unknown, id:unknown) {
  if(typeof id!=="string"||id.length>75) return false;
  if(kind==="recorded") return /^(support:\d{1,10}|event:[a-z0-9-]{1,55})$/.test(id);
  if(kind!=="liked"&&kind!=="schedule") return false;
  if (/^(support:\d{1,10}|event:[a-z0-9-]{1,55}|idea:[A-Za-z0-9_-]{4,20})$/.test(id)) return true;
  // 3D 개인 공간에서 담는 관심 멘토 · 관심 투자사
  if (kind==="liked"&&/^(mentor:[a-z0-9-]{1,40}|investor:\d{1,7})$/.test(id)) return true;
  return kind==="liked"&&/^(diagnosis|crew)$/.test(id);
}

export function choices(owner:string, keys:string[]) {
  const result:Record<Choice,string[]>={liked:[],schedule:[],recorded:[]};
  for (const key of keys) {
    const [prefix,account,kind,...parts]=key.split(":");
    const id=parts.join(":");
    if(prefix!=="plaza"||account!==owner||!validChoice(kind,id)) continue;
    result[kind as Choice].push(id);
  }
  return result;
}

export async function appointments(store:Pick<Store,"memberActivity"|"getProject"|"listEventRequests">, email:string) {
  const account=teamKey(email);
  const {bookings,groups,requests}:MemberActivity=await store.memberActivity(account);
  const mine=(r:{email:string})=>teamKey(r.email)===account;
  const active=bookings.filter(b=>mine(b)&&(b.status==="confirmed"||b.status==="requested"));
  const signed=groups.filter(g=>mine(g)&&g.status==="confirmed");
  const projectIds=new Set([...signed,...active].flatMap(x=>x.project?[x.project]:[]));
  const projects=new Map<string,Project>();
  await Promise.all([...projectIds].map(async id=>{
    const p=await store.getProject(id);
    if(p) projects.set(id,p);
  }));

  // Never return contact data, notes, booking tokens or other attendees.
  const result:Appointment[]=active.map(b=>{
    const project=b.project?projects.get(b.project):null;
    return {
      date:b.date, time:bookingTimeLabel(b), mentor:b.mentor,
      title:[project?.name||"1:1 멘토링",b.session_no&&b.session_no+"회차",meetingModeLabel(b.meeting_mode)].filter(Boolean).join(" · "),
      status:b.session_done?"완료":b.status==="confirmed"?"예약 확정":"예약 신청",
    };
  });
  for (const g of signed) {
    const p=projects.get(g.project);
    const session=p?.groups?.find(x=>x.id===g.group_id);
    if(!p||!session) continue;
    result.push({mentor:g.mentor,date:session.date||"",time:[session.start,session.end].filter(Boolean).join(" ~ "),
      title:p.name+" · "+session.name,status:"그룹 신청 확정"});
  }
  const own = requests.filter(mine);
  const tickets = await currentTickets(store, own.flatMap(q => q.id && q.details?.event ? [q.details.event] : []));
  for (const original of own) {
    const row = original.id ? tickets.get(original.id) : undefined;
    const q = row?.q ?? original;
    const d = q.details;
    if (!d?.event || !mine(q)) continue;
    const number = row?.ticket ?? d.ticket;
    const prefix = number ? "신청 #" + number + " · " : "";
    const waiting = row?.waitlist ?? d.waitlist ?? q.note === WAITLIST_NOTE;
    const seat = waiting ? row ? "대기 " + row.position + "번" : "대기" : "";
    const key = row ? redoKey(row) : d.redoKey;
    const status = d.released ? d.released.waitlist ? "대기 신청 취소" : "신청 취소 · 티켓 반환"
      : d.cancelled ? (seat || "티켓 유지") + " · 멘토 변경 대기"
      : seat || (q.status === "done" ? "완료" : q.status === "reviewed" ? "멘토 확인" : "요청 접수");
    result.push({ event: d.event, mentor: q.mentor, date: "", time: "", title: "행사 멘토링", status: prefix + status,
      ...(d.released ? { cancelled: true } : d.cancelled && key ? { redo: key } : {}) });
  }
  return result;
}
