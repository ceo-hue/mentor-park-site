import type { Mentor } from "@/content/mentors";
import { brand, person } from "@/content/site";

/**
 * 디지털 명함: 멘토 프로필(관리 화면 '프로필 관리'에서 고친 값)에서 명함에 쓸 값만 뽑는다.
 * - 공개 명함 페이지: /mentoring/card/{멘토}
 * - 연락처 저장 파일(vCard): /mentoring/card/{멘토}/vcard
 */

export type BusinessCard = {
  slug: string;
  name: string;
  hanja: string;
  en: string;
  /** 대표 직함 (예: 스타트업 멘토) */
  title: string;
  /** 회사·직책 줄에서: 회사 이름과 직책 */
  org: string;
  role: string;
  phone: string;
  email: string;
  /** 멘토 본인 메일이 아니라 사이트 문의 메일(운영자 메일)인지: 멘토가 연락처를 공개하지 않았을 때 */
  siteEmail: boolean;
  web: string;
  photo: string;
  summary: string;
  sns: string[];
};

export const cardPath = (slug: string) => `/mentoring/card/${slug}`;
export const vcardPath = (slug: string) => `/mentoring/card/${slug}/vcard`;

const infoValue = (m: Mentor, label: string) => m.profile?.info.find((x) => x.label === label)?.value.trim() ?? "";

export function cardOf(m: Mentor): BusinessCard {
  // "온에어플래닛 · 대표" → 회사 "온에어플래닛", 직책 "대표"
  const [org = "", ...rest] = infoValue(m, "회사·직책").split(/\s*[·|/]\s*/);
  const web = infoValue(m, "웹사이트");
  const ownEmail = infoValue(m, "이메일");
  const email = ownEmail || m.publicEmail || m.email;
  // 운영자 메일로 대신 보이는 경우 (운영자 본인 명함은 제외)
  const siteEmail = !ownEmail && m.slug !== person.slug && email.trim().toLowerCase() === brand.email;
  return {
    slug: m.slug,
    name: m.name,
    hanja: m.hanja ?? "",
    en: m.en ?? "",
    title: m.title,
    org: org.trim(),
    role: rest.join(" · ").trim(),
    phone: infoValue(m, "전화") || m.phone || "",
    email,
    siteEmail,
    web: web && !/^https?:\/\//i.test(web) ? `https://${web}` : web,
    photo: m.photo,
    summary: m.summary,
    sns: (m.profile?.sns ?? []).map((s) => s.url).filter(Boolean),
  };
}

/** 전화 걸기·문자에 쓰는 숫자 (+ 와 숫자만) */
export const telDigits = (phone: string) => phone.replace(/[^\d+]/g, "");

/** vCard 글자: 역슬래시·쉼표·쌍반점·줄바꿈 */
const vText = (v: string) => v.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\r?\n/g, "\\n");

/** 75바이트마다 줄을 접는다 (vCard 3.0). 이 파일은 화면 쪽에서도 쓰므로 node 모듈 없이 */
const utf8 = new TextEncoder();
function foldLine(line: string) {
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = utf8.encode(ch).length;
    if (bytes + size > (out.length ? 74 : 75)) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

/** 휴대폰 '연락처에 저장'용 vCard 3.0 (아이폰·안드로이드 모두 읽는다) */
export function vcardOf(card: BusinessCard, site: string) {
  const profileUrl = `${site}/mentoring/mentors/${card.slug}`;
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    // 한국 이름은 성+이름을 붙여 쓰므로 표시 이름(FN)을 그대로 쓰고, N은 성/이름으로 나눈다
    `N:${vText(card.name.slice(0, 1))};${vText(card.name.slice(1))};;;`,
    `FN:${vText(card.name)}`,
    card.org ? `ORG:${vText(card.org)}` : "",
    card.role || card.title ? `TITLE:${vText(card.title.includes(card.role) ? card.title : [card.role, card.title].filter(Boolean).join(" · "))}` : "",
    card.phone ? `TEL;TYPE=CELL,VOICE:${telDigits(card.phone)}` : "",
    // 사이트 문의 메일은 멘토 연락처로 저장하지 않고 메모에 안내만 남긴다
    card.email && !card.siteEmail ? `EMAIL;TYPE=INTERNET,WORK:${card.email}` : "",
    card.web ? `URL;TYPE=WORK:${card.web}` : "",
    `URL;TYPE=PROFILE:${profileUrl}`,
    `NOTE:${vText([card.summary, `멘토 프로필: ${profileUrl}`, card.siteEmail ? `멘토링 문의(온에어플래닛): ${card.email}` : ""].filter(Boolean).join("\n"))}`,
    "END:VCARD",
  ].filter(Boolean);
  // 긴 줄은 75바이트마다 접는다 (vCard 3.0 규칙, 캘린더와 같다)
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** 받은 명함 (명함 교환 양식) */
export type ReceivedCard = { name: string; org: string; title: string; phone: string; email: string; memo: string };

export const CARD_LIMITS = { name: 30, org: 60, title: 40, phone: 30, email: 120, memo: 500 } as const;

/** 양식 값 검사. 틀리면 error */
export function readReceivedCard(get: (name: string) => string): ReceivedCard | { error: string } {
  const v = {
    name: get("name"),
    org: get("org"),
    title: get("title"),
    phone: get("phone"),
    email: get("email").toLowerCase(),
    memo: get("memo"),
  };
  if (!v.name) return { error: "이름을 입력해 주세요." };
  for (const [key, max] of Object.entries(CARD_LIMITS)) {
    if (v[key as keyof ReceivedCard].length > max) return { error: "입력한 내용이 너무 깁니다. 줄여서 다시 보내 주세요." };
  }
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v.email)) return { error: "이메일 주소를 확인해 주세요." };
  if (v.phone && (!/^[+\d().\s-]+$/.test(v.phone) || !/^\d{7,15}$/.test(v.phone.replace(/\D/g, "")))) return { error: "휴대폰 번호를 확인해 주세요." };
  return v;
}
