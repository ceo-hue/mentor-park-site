import { dateLabel, MEETING_MODE_LABEL, type ProjectGroup, type ProjectMentor } from "./config";

/**
 * 그룹 내용 변경: 무엇이 바뀌었는지 정확히 말한다 ("장소가 바뀌었습니다", "시간과 장소가 바뀌었습니다").
 * 저장 전 확인창(화면)과 변경 안내 메일(서버)이 같이 쓴다.
 */

/** 신청자에게 보이는 그룹 내용 (비교용 글자) */
export type GroupView = { name: string; date: string; time: string; mode: string; place: string; note: string; mentors: string };

export function groupView(g: ProjectGroup, crew: ProjectMentor[]): GroupView {
  const byId = new Map(crew.map((c) => [c.id, c]));
  return {
    name: g.name.trim(),
    date: g.date ? dateLabel(g.date) : "",
    time: g.start ? `${g.start}${g.end ? `~${g.end}` : ""}` : "",
    mode: g.mode ? MEETING_MODE_LABEL[g.mode] : "",
    place: (g.place ?? "").trim(),
    note: (g.note ?? "").trim(),
    mentors: g.mentors
      .map((id) => byId.get(id))
      .filter((c): c is ProjectMentor => Boolean(c))
      .map((c) => `${c.name}${c.org ? ` (${c.org})` : ""}`)
      .join(", "),
  };
}

/** 칸 이름 (이 순서로 말한다) */
export const CHANGE_LABEL: Record<keyof GroupView, string> = {
  name: "그룹 이름",
  date: "날짜",
  time: "시간",
  mode: "진행 방식",
  place: "장소",
  note: "안내 내용",
  mentors: "담당 멘토",
};
const ORDER = Object.keys(CHANGE_LABEL) as (keyof GroupView)[];

export type GroupChange = { field: keyof GroupView; label: string; before: string; after: string };

export function groupDiff(a: GroupView, b: GroupView): GroupChange[] {
  return ORDER.filter((k) => a[k] !== b[k]).map((k) => ({ field: k, label: CHANGE_LABEL[k], before: a[k], after: b[k] }));
}

/** 마지막 글자에 받침이 있나 (한글만 본다) */
const batchim = (w: string) => {
  const c = w.charCodeAt(w.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
};
/** 받침에 맞는 조사를 붙인다: josa("장소", "이", "가") → "장소가" */
export const josa = (w: string, after: string, plain: string) => `${w}${batchim(w) ? after : plain}`;

/** 여러 칸을 한 말로: ["시간", "장소"] → "시간과 장소", ["날짜", "시간", "장소"] → "날짜, 시간과 장소" */
export function joinLabels(labels: string[]) {
  if (labels.length <= 1) return labels[0] ?? "";
  const head = labels.slice(0, -1);
  return `${head.slice(0, -1).map((l) => `${l}, `).join("")}${josa(head[head.length - 1], "과", "와")} ${labels[labels.length - 1]}`;
}

/** 바뀐 칸들을 문장 주어로: "장소가", "시간과 장소가" */
export const changedSubject = (labels: string[]) => josa(joinLabels(labels), "이", "가");
/** 바뀐 칸들을 목적어로: "장소를", "시간과 장소를" */
export const changedObject = (labels: string[]) => josa(joinLabels(labels), "을", "를");

/** 여러 그룹의 바뀐 칸을 정해진 순서로 한 번씩 */
export const unionLabels = (lists: GroupChange[][]) => ORDER.map((k) => CHANGE_LABEL[k]).filter((l) => lists.some((x) => x.some((c) => c.label === l)));

/** 날짜·시간·방식·장소가 바뀌었나 (참석 여부에 영향) */
export const affectsAttendance = (changes: GroupChange[]) => changes.some((c) => c.field === "date" || c.field === "time" || c.field === "mode" || c.field === "place");
