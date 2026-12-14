"use server";

import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { findEventIn } from "@/lib/site/custom-events";
import { getStore, missingTable } from "@/lib/mentoring/store";
import { eventHidden, surveyModeOf } from "@/lib/site/overrides";
import { clientIp, rateLimiter, validVisitor, VISITOR_COOKIE } from "@/lib/site/rate-limit";
import { siteSettings } from "@/lib/site/settings";
import { checkAnswers, surveyQuestions } from "@/lib/site/survey-form";

export type SurveySubmitResult = { ok: true } | { error: string };

/**
 * 너무 자주 보내면 받지 않는다 (서버 한 대 기준 10분).
 * 브라우저마다 10번, 같은 주소(IP)는 300번: 행사장 와이파이처럼 여러 사람이 한 주소를 써도 걸리지 않게 넉넉하게.
 */
const over = rateLimiter(10 * 60_000);

/** 사이트 설문 답 보내기. 이름 · 연락처는 받지 않고, 같은 브라우저가 다시 보내면 고친다 */
export async function submitSurvey(slug: string, input: unknown, trap?: string): Promise<SurveySubmitResult> {
  const settings = await siteSettings();
  const e = findEventIn(String(slug ?? ""), settings);
  if (!e) return { error: "없는 행사입니다." };
  if (eventHidden(e.slug, settings) || surveyModeOf(e, settings) !== "site") return { error: "지금은 이 설문을 받지 않습니다." };
  // 사람에게는 보이지 않는 칸: 채워져 오면 자동 프로그램으로 보고 조용히 넘긴다
  if (trap) return { ok: true };

  const jar = await cookies();
  const known = validVisitor(jar.get(VISITOR_COOKIE)?.value);
  const h = await headers();
  const byIp = over(`ip:${clientIp(h)}`, 300);
  const byVisitor = known ? over(`v:${known}`, 10) : false;
  if (byIp || byVisitor) return { error: "잠시 뒤에 다시 보내 주세요." };

  const checked = checkAnswers(surveyQuestions(e), input);
  if ("missing" in checked) return { error: `'${checked.missing}'에 답해 주세요.` };

  const store = getStore();
  if (!store) return { error: "지금은 설문을 받을 수 없습니다. 잠시 뒤 다시 해 주세요." };
  let visitor = known;
  if (!visitor) {
    visitor = randomBytes(12).toString("base64url");
    jar.set(VISITOR_COOKIE, visitor, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 24 * 60 * 60 });
  }
  try {
    await store.saveSurveyResponse(e.slug, visitor, checked.answers);
  } catch (err) {
    if (!missingTable(err)) console.error("[event survey]", err);
    return { error: "지금은 설문을 받을 수 없습니다. 잠시 뒤 다시 해 주세요." };
  }
  return { ok: true };
}
