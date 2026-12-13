import type { MentorEvent } from "@/content/events";
import { scrub, type SurveyQuestion, type SurveySummary } from "./survey";

/**
 * 사이트에서 직접 받는 행사 설문.
 * 질문은 모든 행사에 같은 기본 질문 + 행사마다 코드에 적은 질문(events.ts의 surveyQuestions)이다.
 * 이름 · 연락처는 묻지 않는다. 답은 브라우저마다 하나만 남는다(다시 보내면 고쳐진다).
 * 이 파일은 서버 전용 모듈을 불러오지 않는다 (화면에서도 쓴다).
 */

export type FormQuestion =
  | { id: string; kind: "scale"; title: string; low: string; high: string; required?: boolean }
  | { id: string; kind: "choice"; title: string; options: string[]; multi?: boolean; required?: boolean }
  | { id: string; kind: "text"; title: string; hint?: string; required?: boolean };

export type FormAnswer = number | string | string[];
export type FormAnswers = Record<string, FormAnswer>;
export type SurveyResponse = { event: string; answers: FormAnswers; updated_at: string; /** 현장 종이 설문을 관리자가 옮겨 적은 답 */ paper?: { id: string; by: string } };

/** 종이 설문 답의 번호. ':'는 브라우저 번호에 쓸 수 없는 글자라 사이트 응답과 섞이지 않는다 */
export const PAPER_PREFIX = "paper:";
export const isPaperId = (id: string) => id.startsWith(PAPER_PREFIX) && /^paper:[A-Za-z0-9_-]{8,32}$/.test(id);
/** 종이 설문 답에 함께 두는 '누가 옮겨 적었는지' (질문 번호와 겹치지 않는 이름) */
export const PAPER_BY = "_entered_by";

export const FORM_LIMITS = { text: 1000, questions: 30 };
export const SCALE_MAX = 5;

/** 시간표에서 고를 만한 순서 (등록 · 식사 · 이동 같은 순서는 뺀다) */
const NOT_A_SESSION = /등록|인사말|주의사항|점심|식사|휴식|이동|해산|제출|설문|폐회/;
export const sessionChoices = (e: MentorEvent) => [...new Set(e.sessions.map((s) => s.title.trim()).filter((t) => t && !NOT_A_SESSION.test(t)))];

export function surveyQuestions(e: MentorEvent): FormQuestion[] {
  const sessions = sessionChoices(e);
  const base: FormQuestion[] = [
    { id: "satisfaction", kind: "scale", title: "오늘 행사는 얼마나 만족스러우셨나요?", low: "아쉬웠어요", high: "아주 좋았어요", required: true },
    ...(sessions.length >= 2 ? [{ id: "best", kind: "choice" as const, title: "도움이 된 순서를 모두 골라 주세요", options: sessions, multi: true }] : []),
    { id: "source", kind: "choice", title: "행사를 어떻게 알게 되셨나요?", options: ["기관 · 센터 안내", "지인 소개", "SNS (인스타그램 등)", "홈페이지 · 검색", "기타"] },
    { id: "mentoring", kind: "choice", title: "멘토링을 더 받아 보고 싶으신가요?", options: ["네, 받아 보고 싶어요", "관심 있어요", "지금은 괜찮아요"] },
  ];
  const extra = (e.surveyQuestions ?? []).filter((q) => !base.some((b) => b.id === q.id) && q.id !== "comment");
  return [...base, ...extra, { id: "comment", kind: "text" as const, title: "좋았던 점, 아쉬웠던 점, 다음에 듣고 싶은 주제를 적어 주세요", hint: "자유롭게 적어 주세요 (선택)" }].slice(0, FORM_LIMITS.questions);
}

/** 보낸 답을 질문에 맞춰 고른다. 필수 질문에 답이 없으면 그 질문 제목을 돌려준다 */
export function checkAnswers(questions: readonly FormQuestion[], input: unknown): { answers: FormAnswers } | { missing: string } {
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const answers: FormAnswers = {};
  for (const q of questions) {
    const v = raw[q.id];
    if (q.kind === "scale") {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= SCALE_MAX) answers[q.id] = n;
    } else if (q.kind === "choice") {
      const picked = (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === "string" && q.options.includes(x));
      const unique = [...new Set(picked)];
      if (unique.length) answers[q.id] = q.multi ? unique : unique[0];
    } else {
      const t = scrub(String(v ?? "").trim()).slice(0, FORM_LIMITS.text);
      if (t) answers[q.id] = t;
    }
    if (q.required && answers[q.id] === undefined) return { missing: q.title };
  }
  return { answers };
}

/** 사이트 설문 답 → 질문별 요약 (파일로 올린 요약과 같은 모양) */
export function summarizeResponses(questions: readonly FormQuestion[], responses: readonly SurveyResponse[]): SurveySummary {
  const latest = responses.reduce((a, r) => (r.updated_at > a ? r.updated_at : a), "");
  const out: SurveyQuestion[] = questions.map((q) => {
    const values = responses.map((r) => r.answers[q.id]).filter((v) => v !== undefined);
    if (q.kind === "scale") {
      const ns = values.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= SCALE_MAX);
      const counts = Array.from({ length: SCALE_MAX + 1 }, (_, i) => ns.filter((n) => n === i).length);
      const average = ns.length ? Math.round((ns.reduce((a, b) => a + b, 0) / ns.length) * 100) / 100 : 0;
      return { kind: "scale", title: q.title, answered: ns.length, average, max: SCALE_MAX, counts };
    }
    if (q.kind === "choice") {
      const picks = values.flatMap((v) => (Array.isArray(v) ? v : [v])).map(String);
      const options = q.options.map((label) => ({ label, count: picks.filter((p) => p === label).length })).sort((a, b) => b.count - a.count);
      return { kind: "choice", title: q.title, answered: values.length, multi: Boolean(q.multi), options };
    }
    // 주관식: 최근 답부터
    const texts = [...responses]
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((r) => r.answers[q.id])
      .filter((v): v is string => typeof v === "string" && v.trim() !== "");
    return { kind: "text", title: q.title, answered: texts.length, answers: texts.slice(0, 300) };
  });
  return { fileName: "사이트 설문", uploadedAt: latest, responses: responses.length, questions: out, dropped: [] };
}
