import { ifMissing, type AnyStore } from "@/lib/mentoring/store";
import { surveyKey, type SiteOverrideData } from "./overrides";

/** 실제 참석 인원으로 적을 수 있는 가장 큰 수, 지난 기록을 남기는 개수 */
export const ATTENDANCE_MAX = 100000;
export const ATTENDANCE_HISTORY_MAX = 20;

/** 행사 설문 기록(key "survey:<행사>")을 읽는다: 파일 요약과 실제 참석 인원이 함께 있다 */
export async function surveyRecord(store: AnyStore, slug: string): Promise<SiteOverrideData> {
  const all = await store.listSurveys().catch(ifMissing([]));
  return all.find((x) => x.key === surveyKey(slug))?.data ?? {};
}
