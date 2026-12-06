import { mentorLoginOptions, mentors, type Mentor } from "@/content/mentors";
import { profileOf, withProfile } from "./profileData";
import { missingTable, type Store, type StoredProfile } from "./stores/shared";

/**
 * 관리 화면에서 고친 멘토 프로필을 멘토 목록(src/content/mentors.ts)에 덮어쓴다.
 * 화면·메일은 지금처럼 findMentor()로 읽고, 여기서 그 멘토 정보를 저장된 값으로 바꿔 둔다.
 * 화면·메일을 만들기 전(mentorsReady)에는 2초보다 오래된 값이면 다시 읽고,
 * 그 밖에 저장소를 열 때(getStore)는 30초에 한 번 뒤에서 읽어 둔다.
 */

/** 다시 읽기 전까지 쓰는 시간: 화면·메일 직전 / 뒤에서 미리 */
export const FRESH = 2_000;
export const BACKGROUND = 30_000;
/** 코드에 적힌 기본값 (되돌리기와 덮어쓰기의 바탕) */
const defaults = new Map<string, Mentor>(mentors.map((m) => [m.slug, structuredClone(m)]));
let loadedAt = 0;
let running: Promise<void> | null = null;
let started = 0;

/** 올린 사진 주소. 바뀌면 v 가 바뀌어 메일·브라우저가 새 사진을 받는다 */
export const photoPath = (slug: string, at: string) => `/mentoring/mentors/${slug}/photo?v=${Date.parse(at) || 0}`;

/** 멘토 객체를 제자리에서 바꾼다 (defaultMentor 처럼 미리 잡아 둔 참조도 새 값을 본다) */
function replace(target: Mentor, next: Mentor) {
  for (const k of Object.keys(target)) delete (target as Record<string, unknown>)[k];
  Object.assign(target, next);
}

function apply(rows: StoredProfile[]) {
  for (const m of mentors) {
    const base = defaults.get(m.slug);
    if (!base) continue;
    const row = rows.find((r) => r.mentor === m.slug);
    const photo = row?.photo_at ? photoPath(m.slug, row.photo_at) : undefined;
    replace(m, row && (row.data || photo) ? withProfile(base, row.data ?? profileOf(base), photo) : structuredClone(base));
    const login = mentorLoginOptions.find((x) => x.slug === m.slug);
    if (login) login.name = m.name;
  }
}

export function syncMentorProfiles(store: Store, maxAge: number = BACKGROUND): Promise<void> {
  if (Date.now() - loadedAt < maxAge) return Promise.resolve();
  if (running && maxAge > 0) return running;
  const seq = ++started;
  const run: Promise<void> = (async () => {
    try {
      const rows = await store.listProfiles();
      // 나중에 시작한 읽기가 있으면 그 값이 더 새롭다 (저장 직전에 시작한 읽기가 덮어쓰지 않게)
      if (seq !== started) return;
      apply(rows);
      loadedAt = Date.now();
    } catch (e) {
      // 프로필 표를 아직 만들지 않았으면 코드 기본값 그대로
      if (missingTable(e)) loadedAt = Date.now();
      else console.error("[mentor profiles]", e);
    }
  })().finally(() => {
    if (running === run) running = null;
  });
  running = run;
  return run;
}

/** 코드 기본값 (관리 화면의 '기본값으로 되돌리기' 비교용) */
export const defaultProfile = (slug: string) => {
  const base = defaults.get(slug);
  return base ? profileOf(base) : null;
};
