/** 메일 본문 칸 맨 위의 인사. 화면 칸에 그대로 보이고, {이름}은 받는 분 이름으로 바뀐다 */
export const GREETING = "{이름} 대표님, 안녕하세요.";

/** 본문 칸에 보일 글: 인사 + 본문 */
export const withGreeting = (body: string) => `${GREETING}\n${body}`;

/**
 * 본문 칸의 글을 인사와 본문으로 나눈다.
 * 첫 줄이 인사({이름}이나 '안녕하세요'가 든 줄)면 그 줄을 인사로 쓰고,
 * 아니면(예전에 예약해 둔 메일 등) 기본 인사를 붙인다.
 */
export function splitGreeting(text: string, name: string) {
  const t = text.trim();
  const nl = t.indexOf("\n");
  const first = (nl < 0 ? t : t.slice(0, nl)).trim();
  if (first.includes("{이름}") || first.includes("안녕하세요")) {
    return { hello: first.replaceAll("{이름}", name), body: nl < 0 ? "" : t.slice(nl + 1).trim() };
  }
  return { hello: GREETING.replace("{이름}", name), body: t };
}
