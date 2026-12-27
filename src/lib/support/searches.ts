/**
 * 지원사업 검색 기록: 어떤 말을 찾았고 몇 건이 나왔는지만 날짜별로 센다 (사이트 관리 → 지원사업 AI).
 * 누가 찾았는지는 받지도 남기지도 않는다: 방문자 번호 · 로그인 · IP · 시각이 없다.
 * 이 파일은 서버 전용 모듈을 불러오지 않는다 (테스트와 화면에서 함께 쓴다).
 */
export type SearchCount = { day: string; words: string; found: number; times: number };

export const MAX_WORDS = 40;

/** 기록할 말. 연락처나 주소처럼 사람을 알아볼 수 있는 것, 적다 만 글자, 긴 문장은 버린다 */
export function cleanWords(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const words = raw.normalize("NFC").replace(/[\p{C}\s]+/gu, " ").trim().toLowerCase();
  if (!words || words.length > MAX_WORDS || words.length < 2 && !/[가-힣]/.test(words)) return null;
  if (/[@＠]|https?:|www\.|[ㄱ-ㅎㅏ-ㅣ]/.test(words) || /\d{5}/.test(words.replace(/[\s().,\-–+/]/g, ""))) return null;
  return words;
}

/** 오늘까지 days일의 첫날 (한국 날짜) */
export const firstDay = (days: number, now = Date.now()) => new Date(now + 9 * 3600e3 - (days - 1) * 864e5).toISOString().slice(0, 10);

/** 여러 날을 합친다. 건수는 가장 최근 것 */
export function rankWords(rows: SearchCount[], size = 20) {
  const all = new Map<string, SearchCount>();
  for (const row of [...rows].sort((a, b) => b.day.localeCompare(a.day))) {
    const kept = all.get(row.words);
    if (kept) kept.times += row.times; else all.set(row.words, { ...row });
  }
  const list = [...all.values()].sort((a, b) => b.times - a.times || b.day.localeCompare(a.day) || a.words.localeCompare(b.words, "ko"));
  return { missed: list.filter(w => !w.found).slice(0, size), popular: list.filter(w => w.found).slice(0, size) };
}
