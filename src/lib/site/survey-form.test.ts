import { describe, expect, it } from "vitest";
import { events, type MentorEvent } from "@/content/events";
import { defaultSurveyMode, settingsOf, surveyModeOf } from "./overrides";
import { checkAnswers, sessionChoices, summarizeResponses, surveyQuestions } from "./survey-form";

const base = events[0];
const ev = (patch: Partial<MentorEvent>): MentorEvent => ({ ...base, ...patch });

describe("사이트 설문", () => {
  it("기본 질문: 만족도는 필수, 고를 만한 순서만 보기에 넣는다", () => {
    const qs = surveyQuestions(base);
    expect(qs[0]).toMatchObject({ id: "satisfaction", kind: "scale", required: true });
    expect(qs.at(-1)).toMatchObject({ id: "comment", kind: "text" });
    expect(sessionChoices(base).some((t) => /등록|점심|폐회/.test(t))).toBe(false);
    const extra = surveyQuestions(ev({ surveyQuestions: [{ id: "next", kind: "choice", title: "다음에도 오실 건가요?", options: ["네", "아니요"] }] }));
    expect(extra.at(-2)).toMatchObject({ id: "next" });
  });

  it("보낸 답을 질문에 맞춰 거르고, 필수 답이 없으면 알려 준다", () => {
    const qs = surveyQuestions(base);
    expect(checkAnswers(qs, { comment: "좋아요" })).toEqual({ missing: qs[0].title });
    const r = checkAnswers(qs, { satisfaction: "5", source: "지인 소개", mentoring: "없는 보기", comment: "  연락 010-1234-5678  ", hack: "x", best: [sessionChoices(base)[0], "가짜", sessionChoices(base)[0]] });
    expect(r).toEqual({ answers: { satisfaction: 5, source: "지인 소개", comment: "연락 (연락처 지움)", best: [sessionChoices(base)[0]] } });
    expect(checkAnswers(qs, { satisfaction: 9 })).toHaveProperty("missing");
  });

  it("답을 질문별로 센다", () => {
    const qs = surveyQuestions(base);
    const s = summarizeResponses(qs, [
      { event: base.slug, answers: { satisfaction: 5, source: "지인 소개", comment: "첫 답" }, updated_at: "2026-12-10T01:00:00Z" },
      { event: base.slug, answers: { satisfaction: 4, source: "지인 소개" }, updated_at: "2026-12-10T02:00:00Z" },
      { event: base.slug, answers: { satisfaction: 3, source: "기타", comment: "둘째 답" }, updated_at: "2026-12-10T03:00:00Z" },
    ]);
    expect(s.responses).toBe(3);
    expect(s.uploadedAt).toBe("2026-12-10T03:00:00Z");
    expect(s.questions[0]).toMatchObject({ kind: "scale", answered: 3, average: 4 });
    const source = s.questions.find((q) => q.title.includes("어떻게"));
    expect(source).toMatchObject({ answered: 3, options: expect.arrayContaining([{ label: "지인 소개", count: 2 }, { label: "기타", count: 1 }]) });
    expect(s.questions.at(-1)).toMatchObject({ kind: "text", answers: ["둘째 답", "첫 답"] });
  });

  it("설문 방식: 링크가 있으면 링크가 기본, 관리자가 바꾸면 그 값", () => {
    const withLink = ev({ slug: "a", wrapUp: { survey: "https://forms.gle/x", surveyQr: "/q.png" } });
    const noLink = ev({ slug: "b", wrapUp: undefined });
    const none = settingsOf([]);
    expect(defaultSurveyMode(withLink)).toBe("link");
    expect(surveyModeOf(noLink, none)).toBe("site");
    const s = settingsOf([
      { kind: "event", key: "a", data: { survey_mode: "site" }, updated_at: "" },
      { kind: "event", key: "b", data: { survey_mode: "link" }, updated_at: "" },
    ]);
    expect(surveyModeOf(withLink, s)).toBe("site");
    // 링크가 없는 행사는 링크를 골라도 사이트 설문
    expect(surveyModeOf(noLink, s)).toBe("site");
  });
});

describe("종이 설문 번호", () => {
  it("관리자가 넣은 번호만 종이로 보고, 브라우저 번호와는 섞이지 않는다", async () => {
    const { isPaperId } = await import("./survey-form");
    const { validVisitor } = await import("./rate-limit");
    expect(isPaperId("paper:AbCdEfGhIjKlMnOp")).toBe(true);
    expect(isPaperId("paper-AbCdEfGhIjKlMnOp")).toBe(false);
    expect(isPaperId("paper:")).toBe(false);
    // 브라우저 번호(쿠키)로는 ':'를 쓸 수 없다
    expect(validVisitor("paper:AbCdEfGhIjKlMnOp")).toBeNull();
  });
});
