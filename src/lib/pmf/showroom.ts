/**
 * PMF 쇼룸: 창업자가 아이디어를 상품 상세페이지처럼 올리고, 회원이 PMF 세 질문에 자기 경험으로 답한다.
 * 화면과 서버가 같이 쓰는 순수 규칙 (저장은 store, 로그인 확인은 서버 라우트).
 */
export const STAGES = { idea: "아이디어", prototype: "시제품", launched: "출시" } as const;
export type Stage = keyof typeof STAGES;
export const MET = { often: "자주 겪어요", sometimes: "가끔 겪어요", never: "겪어 본 적 없어요" } as const;
export type Met = keyof typeof MET;
export const SWITCH = { buy: "살래요", maybe: "조건부", no: "안 바꿔요" } as const;
export type Switch = keyof typeof SWITCH;
export const STATUS = { pending: "확인 중", public: "공개", hidden: "숨김" } as const;
export type Status = keyof typeof STATUS;

/** 상세페이지에 채우는 칸 (글자 수 상한) */
export const FIELDS = {
  title: { label: "아이디어 이름", max: 40, hint: "1인 미용실 예약 비서" },
  tagline: { label: "한 줄 소개", max: 80, hint: "예약 문의에 대신 답하고, 전날 확인 메시지로 노쇼를 줄여요" },
  who: { label: "이런 분께", max: 60, hint: "혼자 운영하는 미용실 원장님" },
  when: { label: "이럴 때", max: 80, hint: "시술 중에 예약 카톡이 와서 바로 답하지 못할 때" },
  how: { label: "이렇게 해결해요", max: 400, hint: "카카오톡 예약 문의에 빈 시간을 바로 안내하고, 전날 저녁 확인 메시지를 보내요" },
  price: { label: "예상 가격", max: 30, hint: "월 9,900원" },
  region: { label: "지역", max: 20, hint: "서울" },
} as const;
export type Field = keyof typeof FIELDS;

export type ShowPost = {
  id: string;
  /** 올린 회원 (해시된 계정 키, 이메일 아님) */
  owner: string;
  /** 보여 줄 이름 (회사 이름) */
  author: string;
  stage: Stage;
  status: Status;
  /** 고쳐 올릴 때마다 1씩 오른다. 응답은 받은 버전을 기억한다 */
  version: number;
  notes: { mentor: string; name: string; text: string; at: string }[];
  created_at: string;
  updated_at: string;
} & Record<Field, string>;

export type ShowResponse = {
  post: string;
  owner: string;
  version: number;
  met: Met;
  /** 지금은 어떻게 해결하나요? (창업자에게만 보인다) */
  now: string;
  switch: Switch;
  created_at: string;
};

const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const cleanLong = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "";

/** 상세페이지 입력을 고르고, 빠진 칸이 있으면 그 칸 이름을 돌려준다 */
export function readPost(input: unknown): { ok: true; fields: Record<Field, string>; stage: Stage } | { ok: false; missing: Field | "stage" } {
  const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const fields = {} as Record<Field, string>;
  for (const key of Object.keys(FIELDS) as Field[]) {
    fields[key] = key === "how" ? cleanLong(body[key], FIELDS[key].max) : clean(body[key], FIELDS[key].max);
  }
  const required: Field[] = ["title", "tagline", "who", "when", "how"];
  const missing = required.find(key => fields[key].length < 2);
  if (missing) return { ok: false, missing };
  const stage = body.stage;
  if (typeof stage !== "string" || !(stage in STAGES)) return { ok: false, missing: "stage" };
  return { ok: true, fields, stage: stage as Stage };
}

/** 경험 응답 입력 */
export function readResponse(input: unknown): { met: Met; now: string; switch: Switch } | null {
  const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  if (typeof body.met !== "string" || !(body.met in MET)) return null;
  if (typeof body.switch !== "string" || !(body.switch in SWITCH)) return null;
  return { met: body.met as Met, now: clean(body.now, 80), switch: body.switch as Switch };
}

const metScore: Record<Met, number> = { often: 1, sometimes: 0.6, never: 0 };
const switchScore: Record<Switch, number> = { buy: 1, maybe: 0.5, no: 0 };

export type Summary = {
  responses: number;
  /** 0~100: 겪어 봤다 × 바꾸겠다의 평균 */
  resonance: number;
  met: Record<Met, number>;
  switch: Record<Switch, number>;
  /** 응답 중 지금 쓰는 방법을 적은 수 */
  told: number;
  /** 가장 약한 질문 (1 = 상황, 3 = 바꿀 이유). 응답이 3개 미만이면 null */
  weakest: 1 | 3 | null;
};

export function summarize(responses: Pick<ShowResponse, "met" | "switch" | "now">[]): Summary {
  const met = { often: 0, sometimes: 0, never: 0 } as Record<Met, number>;
  const sw = { buy: 0, maybe: 0, no: 0 } as Record<Switch, number>;
  let total = 0, metSum = 0, switchSum = 0, told = 0;
  for (const r of responses) {
    met[r.met]++; sw[r.switch]++;
    total += metScore[r.met] * switchScore[r.switch];
    metSum += metScore[r.met]; switchSum += switchScore[r.switch];
    if (r.now) told++;
  }
  const n = responses.length;
  return {
    responses: n,
    resonance: n ? Math.round((total / n) * 100) : 0,
    met, switch: sw, told,
    weakest: n < 3 ? null : metSum <= switchSum ? 1 : 3,
  };
}

/** 목록 정렬 */
export const SORTS = { new: "최신", resonance: "공명 높은 순", needs: "응답이 필요한 순" } as const;
export type Sort = keyof typeof SORTS;
export function sortPosts<T extends { created_at: string; summary: Summary }>(posts: T[], sort: Sort): T[] {
  const list = [...posts];
  if (sort === "resonance") return list.sort((a, b) => b.summary.resonance - a.summary.resonance || b.summary.responses - a.summary.responses);
  if (sort === "needs") return list.sort((a, b) => a.summary.responses - b.summary.responses || b.created_at.localeCompare(a.created_at));
  return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** 공개 목록·상세에 보내는 모양: 계정 키와 한 줄 경험은 빼고 숫자만 */
export type PublicPost = Omit<ShowPost, "owner"> & { summary: Summary };
export function publicPost(post: ShowPost, responses: ShowResponse[]): PublicPost {
  const { owner: _owner, ...rest } = post;
  void _owner;
  return { ...rest, summary: summarize(responses.filter(r => r.version === post.version)) };
}

/** 카드 색 (아이디어마다 고정) */
export function hueOf(id: string) {
  return [258, 168, 226, 300, 196, 20][[...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 6];
}
