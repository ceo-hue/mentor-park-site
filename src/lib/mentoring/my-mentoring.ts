import { bookingTimeLabel, dateLabel, meetingModeLabel } from "./config";
import { companyOverview, type CompanyRound } from "./company-access";
import { canPreviewMaterial, roundName, type SessionLog } from "./participants";
import type { getStore } from "./store";

type Store = NonNullable<ReturnType<typeof getStore>>;

/** 참가자 MY의 '내 멘토링': 회차마다 일정과 멘토링 일지, 그리고 공유받은 자료. 멘토 메모는 읽지도 않는다 */
export type MyRound = {
  key: string; name: string; title: string; when: string; state: "" | "완료" | "확정" | "신청 접수";
  mode: string; place: string; link: string; note: string;
  /** 예약한 신청서 주소 */
  request: string;
  log: Pick<SessionLog, "covered" | "next"> | null;
};
export type MyMentoring = {
  id: string; name: string; done: boolean;
  mentor: { slug: string; name: string } | null;
  /** 아직 고르지 않은 회차의 일정을 고르는 곳. 끝난 멘토링이면 없다 */
  sheet: string;
  rounds: MyRound[];
  files: { id: string; name: string; preview: boolean; href: string }[];
};

const isLink = (s: string) => /^https?:\/\//i.test(s);
const said = (log?: SessionLog) => log ? { covered: log.covered, next: log.next } : null;

function roundOf(r: CompanyRound, i: number, name: string, log?: SessionLog): MyRound {
  const b = r.booking;
  return {
    key: `r${r.no ?? `x${i}`}`, name, title: r.title,
    when: b ? `${dateLabel(b.date)} ${bookingTimeLabel(b)}` : r.period,
    state: !b ? "" : b.done ? "완료" : b.status === "confirmed" ? "확정" : "신청 접수",
    mode: b?.mode ?? r.planMode ? meetingModeLabel(b?.mode ?? r.planMode) : "",
    place: b?.place ?? "", link: b && isLink(b.link) ? b.link : "", note: "",
    request: b ? `/mentoring/request/${b.token}` : "", log: said(log),
  };
}

export async function myMentoring(store: Store, email: string): Promise<MyMentoring[]> {
  const { projects, single } = await companyOverview(store, email);
  const list = projects.map((p): MyMentoring => {
    const logs = new Map(p.logs.map((l) => [l.no, l]));
    const take = (no: number | null | undefined) => {
      const log = no == null ? undefined : logs.get(no);
      if (log) logs.delete(log.no);
      return log;
    };
    const rows: (MyRound & { at: number })[] = p.rounds.map((r, i) => ({ ...roundOf(r, i, r.no ? roundName(r.no) : "1:1", take(r.no)), at: r.no ?? 98 }));
    p.groups.forEach((g, i) => rows.push({
      key: `g${i}`, name: g.round ? roundName(g.round) : "그룹", title: g.title,
      when: g.date ? [dateLabel(g.date), g.start && (g.end ? `${g.start} ~ ${g.end}` : g.start)].filter(Boolean).join(" ") : "",
      state: "", mode: g.mode ? meetingModeLabel(g.mode) : "", place: isLink(g.place) ? "" : g.place, link: isLink(g.place) ? g.place : "",
      note: g.note, request: "", log: said(take(g.round)), at: g.round ?? 97,
    }));
    // 일정 줄이 없는 회차의 일지도 빠뜨리지 않는다
    for (const log of logs.values()) rows.push({
      key: `l${log.no}`, name: log.no ? roundName(log.no) : "전체", title: p.titles[log.no] ?? "", when: "", state: "", mode: "", place: "", link: "", note: "", request: "",
      log: said(log), at: log.no || 99,
    });
    return {
      id: p.id, name: p.name, done: p.status === "completed",
      mentor: p.mentor.name ? { slug: p.mentor.slug, name: p.mentor.name } : null,
      sheet: p.status === "completed" ? "" : p.sheet,
      rounds: rows.sort((a, b) => a.at - b.at).map(({ at: _, ...row }) => row),
      files: p.files.map((f) => ({ id: f.id, name: f.name, preview: canPreviewMaterial(f.mime), href: `/mentoring/company/files/${p.id}/${f.id}` })),
    };
  });
  if (single.length) list.push({
    id: "single", name: "개별 멘토링", done: false, mentor: null, sheet: "", files: [],
    rounds: single.map((r, i) => roundOf({ ...r, title: r.mentor.name ? `${r.mentor.name} 멘토` : "" }, i, "1:1")),
  });
  return list;
}
