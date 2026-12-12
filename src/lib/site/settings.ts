import { getStore, missingTable } from "@/lib/mentoring/store";
import { EMPTY_SETTINGS, settingsOf, type SiteSettings } from "./overrides";

/**
 * 사이트 공개 설정을 읽는다 (서버 전용). 공개 화면마다 부르므로 잠깐(15초) 기억해 둔다.
 * 표가 아직 없거나(site_admin.sql 실행 전) 읽지 못하면 코드에 적힌 그대로 보인다.
 * 실패도 잠깐 기억해서, 표가 없거나 Supabase가 느릴 때 화면마다 다시 묻지 않는다.
 */
const FRESH_MS = 15_000;
/** 표가 없을 때는 1분에 한 번만 다시 확인 */
const MISSING_MS = 60_000;
/** 그 밖의 오류는 5초 뒤 다시 */
const ERROR_MS = 5_000;

type Cached = { until: number; value: SiteSettings };
const cache = globalThis as typeof globalThis & { onairSiteSettings?: Cached; onairSiteSettingsLoading?: Promise<SiteSettings> | null };

async function load(previous: SiteSettings | undefined): Promise<SiteSettings> {
  const store = getStore();
  if (!store) return EMPTY_SETTINGS;
  try {
    const value = settingsOf(await store.listSiteOverrides());
    cache.onairSiteSettings = { until: Date.now() + FRESH_MS, value };
    return value;
  } catch (e) {
    const missing = missingTable(e);
    if (!missing) console.error("[site settings]", e);
    // 잠깐 오류가 나도 공개 화면은 열려야 한다: 예전 값 또는 기본값
    const value = previous ?? EMPTY_SETTINGS;
    cache.onairSiteSettings = { until: Date.now() + (missing ? MISSING_MS : ERROR_MS), value };
    return value;
  }
}

export async function siteSettings(force = false): Promise<SiteSettings> {
  const hit = cache.onairSiteSettings;
  if (!force && hit && Date.now() < hit.until) return hit.value;
  // 같은 때 여러 곳(페이지 제목과 본문 등)에서 부르면 한 번만 읽는다
  if (!force && cache.onairSiteSettingsLoading) return cache.onairSiteSettingsLoading;
  const loading = load(hit?.value).finally(() => {
    if (cache.onairSiteSettingsLoading === loading) cache.onairSiteSettingsLoading = null;
  });
  cache.onairSiteSettingsLoading = loading;
  return loading;
}
