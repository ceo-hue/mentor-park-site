/** 서버 액션이 화면에 돌려주는 기본 결과 */
export type FormState = { error?: string; ok?: boolean };

/** 폼 값 한 칸: 앞뒤 공백을 지우고 max 글자까지 */
export const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
