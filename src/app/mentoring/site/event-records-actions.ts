"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { findEventIn } from "@/lib/site/custom-events";
import { siteSettings } from "@/lib/site/settings";
import { siteAdminAccess } from "@/lib/mentoring/auth";
import { getStore, missingTable } from "@/lib/mentoring/store";
import { ATTENDANCE_HISTORY_MAX, ATTENDANCE_MAX, surveyRecord } from "@/lib/site/event-records";
import { surveyKey, type Attendance } from "@/lib/site/overrides";
import { checkAnswers, PAPER_BY, PAPER_PREFIX, isPaperId, surveyQuestions } from "@/lib/site/survey-form";
import type { SiteActionResult } from "./actions";

/**
 * 행사 기록: 실제 참석 인원과 현장 종이 설문.
 * 모두 실제로 있었던 일을 옮겨 적는 칸이다. 누가 언제 적었는지 함께 남긴다.
 */
async function prepare(slug: string) {
  const access = await siteAdminAccess();
  if (!access) return { error: "권한이 없습니다. 다시 로그인해 주세요." } as const;
  const e = findEventIn(String(slug ?? ""), await siteSettings());
  if (!e) return { error: "없는 행사입니다." } as const;
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." } as const;
  // 관리자 비밀번호로 들어왔으면 "admin", 사이트 관리자 멘토면 그 멘토
  return { e, store, who: access.self?.slug ?? "admin" } as const;
}

async function run(work: () => Promise<void>, message: string, table: string): Promise<SiteActionResult> {
  try {
    await work();
  } catch (err) {
    if (missingTable(err)) return { error: `${table} 표가 아직 없습니다. Supabase에서 표를 먼저 만들어 주세요.` };
    console.error("[event records]", err);
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." };
  }
  revalidatePath("/mentoring/site");
  return { ok: true, message };
}

/** 실제 참석 인원을 적거나(숫자) 지운다(null). 바꾸기 전 값은 기록으로 남긴다 */
export async function setEventAttendance(slug: string, count: number | null): Promise<SiteActionResult> {
  const r = await prepare(slug);
  if ("error" in r) return { error: r.error };
  if (count !== null && !(Number.isInteger(count) && count >= 0 && count <= ATTENDANCE_MAX)) return { error: "참석 인원은 0 이상의 숫자로 적어 주세요." };
  return run(
    async () => {
      const record = await surveyRecord(r.store, r.e.slug);
      const before = record.attendance;
      if ((before?.count ?? null) === count) return;
      const history = before ? [{ count: before.count, by: before.by, at: before.at }, ...(before.history ?? [])].slice(0, ATTENDANCE_HISTORY_MAX) : [];
      const attendance: Attendance = { count, by: r.who, at: new Date().toISOString(), history };
      await r.store.saveSiteOverride("event", surveyKey(r.e.slug), { ...record, attendance });
    },
    count === null ? "참석 인원을 지웠습니다. 바꾼 기록은 남아 있습니다." : `실제 참석 인원을 ${count}명으로 적었습니다.`,
    "사이트 관리",
  );
}

/** 현장 종이 설문 한 장을 옮겨 적는다. 사이트 설문과 같은 질문, '종이' 표시와 적은 사람이 함께 남는다 */
export async function addPaperSurvey(slug: string, input: unknown): Promise<SiteActionResult> {
  const r = await prepare(slug);
  if ("error" in r) return { error: r.error };
  const checked = checkAnswers(surveyQuestions(r.e), input);
  if ("missing" in checked) return { error: `'${checked.missing}'에 답을 넣어 주세요.` };
  if (!Object.keys(checked.answers).length) return { error: "답을 하나 이상 넣어 주세요." };
  const id = `${PAPER_PREFIX}${randomBytes(12).toString("base64url")}`;
  return run(() => r.store.saveSurveyResponse(r.e.slug, id, { ...checked.answers, [PAPER_BY]: r.who }), "종이 설문 한 장을 넣었습니다.", "행사 설문");
}

/** 잘못 넣은 종이 설문 한 장을 지운다 (사이트에서 받은 답은 지울 수 없다) */
export async function deletePaperSurvey(slug: string, id: string): Promise<SiteActionResult> {
  const r = await prepare(slug);
  if ("error" in r) return { error: r.error };
  if (!isPaperId(String(id ?? ""))) return { error: "종이 설문만 지울 수 있습니다." };
  return run(() => r.store.deletePaperSurveyResponse(r.e.slug, id), "종이 설문 한 장을 지웠습니다.", "행사 설문");
}
