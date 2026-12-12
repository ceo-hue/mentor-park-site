/**
 * 사이트 방문 기록 (사이트 관리 > 트래픽).
 * 페이지를 열 때마다 한 줄: 익명 방문자 번호(쿠키) · 로그인한 사람이면 누구인지 · 주소 · 유입 · 기기.
 * IP는 남기지 않는다. 주소의 비밀 링크 부분(신청 상태·자료 링크 등)은 ':token'으로 지운다.
 * 이 파일은 서버 전용 모듈을 불러오지 않는다 (테스트와 화면에서 함께 쓴다).
 */

export type SiteVisit = {
  /** 익명 방문자 번호 (브라우저 쿠키 op_vid) */
  visitor: string;
  /** 로그인한 사람: "mentor:slug" · "admin" · "company:이메일" (모르면 null) */
  who: string | null;
  path: string;
  /** 다른 사이트에서 왔으면 그 주소의 호스트 (예: m.search.naver.com) */
  referrer: string;
  /** "모바일 · Chrome" 같은 한 줄 */
  device: string;
  /** 나라 코드 (Vercel이 알려 줄 때만) */
  country: string;
  created_at: string;
};

export const VISIT_LIMITS = { visitor: 40, who: 160, path: 300, referrer: 200, device: 40, country: 8 } as const;

/** 주소 한 칸이 비밀 링크처럼 보이면 true (긴 무작위 문자열, 서명이 붙은 토큰) */
function secretSegment(seg: string) {
  if (seg.length >= 20 && /^[A-Za-z0-9_.~-]+$/.test(seg)) return true;
  // 만료.이메일.서명 같은 토큰 (company·pmf 로그인 링크)
  return seg.includes(".") && seg.length >= 16 && !/\.(?:jpg|jpeg|png|gif|webp|svg|pdf|ico|txt|xml|json|webmanifest)$/i.test(seg);
}

/** 기록할 주소: 쿼리·해시를 빼고, 비밀 링크 칸은 :token, 길이 제한. 기록하지 않을 주소면 null */
export function cleanPath(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) return null;
  let p = raw.split(/[?#]/)[0];
  try {
    p = decodeURI(p);
  } catch {
    // 잘못 인코딩된 주소는 그대로 둔다
  }
  if (p.startsWith("/_next") || p.startsWith("/api/") || p === "/mentoring/visit") return null;
  const segs = p.split("/").map((s) => (secretSegment(s) ? ":token" : s));
  const out = segs.join("/").replace(/\/+$/, "") || "/";
  return out.slice(0, VISIT_LIMITS.path);
}

/** 다른 사이트에서 왔을 때만 그 호스트 (같은 사이트 안 이동·직접 입력은 빈칸) */
export function refHost(raw: unknown, ownHost: string | null): string {
  if (typeof raw !== "string" || !raw) return "";
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    const host = u.hostname.replace(/^www\./, "");
    const own = (ownHost ?? "").split(":")[0].replace(/^www\./, "");
    if (!host || host === own || host === "localhost") return "";
    return host.slice(0, VISIT_LIMITS.referrer);
  } catch {
    return "";
  }
}

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|python|curl|wget|axios|node-fetch|vercel|uptime|monitor/i;

/** 검색 로봇·미리보기·점검 도구는 세지 않는다 */
export function isBot(ua: string | null) {
  return !ua || BOT.test(ua);
}

/** "모바일 · Chrome" */
export function deviceOf(ua: string | null): string {
  const u = ua ?? "";
  const kind = /iPad|Tablet|SM-T|Tab(?!le)/i.test(u) ? "태블릿" : /Mobi|Android|iPhone|iPod/i.test(u) ? "모바일" : "PC";
  const browser = /KAKAOTALK/i.test(u)
    ? "카카오톡"
    : /NAVER\(|NaverSearch|Whale/i.test(u)
      ? /Whale/i.test(u) ? "웨일" : "네이버앱"
      : /SamsungBrowser/i.test(u)
        ? "삼성인터넷"
        : /Edg\//.test(u)
          ? "Edge"
          : /Firefox|FxiOS/i.test(u)
            ? "Firefox"
            : /CriOS|Chrome\//.test(u)
              ? "Chrome"
              : /Safari/i.test(u)
                ? "Safari"
                : "기타";
  return `${kind} · ${browser}`;
}
