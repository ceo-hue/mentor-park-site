import type { Mentor } from "@/content/mentors";
import { readChannel, type MentorChannel } from "./channel";

/**
 * 멘토 프로필 편집 값 (관리 화면 '프로필' 탭에서 고친다).
 * 저장된 값이 없으면 코드에 적힌 기본값(src/content)을 쓴다.
 * 이 파일은 화면(브라우저)에서도 쓰므로 서버 전용 모듈을 불러오지 않는다.
 */

export type ProfileRecord = { date: string; year: number | null; org: string; program: string; role: string; url?: string };

export type ProfileData = {
  name: string;
  hanja: string;
  en: string;
  title: string;
  summary: string;
  research: string;
  info: { label: string; value: string }[];
  career: { period: string; org: string; duty: string; pos: string }[];
  startups: { org: string; role: string; period: string; field: string }[];
  education: { period: string; name: string; note: string }[];
  pools: { period: string; org: string; role: string }[];
  videos: { channel: string; topic: string; note: string; url: string; image: string }[];
  records: { mentoring: ProfileRecord[]; lecture: ProfileRecord[] };
  sns: { url: string }[];
  /** 멘토 채널 (없으면 기본 모양 · 연락처 없음) */
  channel?: MentorChannel;
};

/** 화면에 보이는 멘토 정보에서 편집 값을 뽑는다 */
export function profileOf(m: Mentor): ProfileData {
  const p = m.profile;
  return {
    name: m.name,
    hanja: m.hanja ?? "",
    en: m.en ?? "",
    title: m.title,
    summary: m.summary,
    research: p?.research ?? "",
    info: (p?.info ?? []).map((x) => ({ ...x })),
    career: (p?.career ?? []).map((x) => ({ ...x })),
    startups: (p?.startups ?? []).map((x) => ({ ...x })),
    education: (p?.education ?? []).map((x) => ({ ...x })),
    pools: (p?.pools ?? []).map((x) => ({ ...x })),
    videos: (p?.videos ?? []).map((x) => ({ ...x })),
    records: { mentoring: (p?.records?.mentoring ?? []).map((x) => ({ ...x })), lecture: (p?.records?.lecture ?? []).map((x) => ({ ...x })) },
    sns: (p?.sns ?? []).map((x) => ({ ...x })),
    ...(m.channel ? { channel: { ...m.channel } } : {}),
  };
}

const LIMIT = { short: 200, long: 2000, rows: 300 };
const str = (v: unknown, max = LIMIT.short) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const rows = <T,>(v: unknown, pick: (x: Record<string, unknown>) => T, keep: (x: T) => boolean): T[] =>
  (Array.isArray(v) ? v : [])
    .slice(0, LIMIT.rows)
    .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
    .map(pick)
    .filter(keep);
const link = (v: unknown) => {
  const s = str(v, 500);
  return /^(https?:\/\/|\/)/.test(s) ? s : "";
};
const yearOf = (v: unknown, date: string) => {
  const n = typeof v === "number" ? v : Number(v);
  if (Number.isInteger(n) && n >= 1900 && n <= 2100) return n;
  const m = date.match(/(19|20)\d{2}/);
  return m ? Number(m[0]) : null;
};
const record = (x: Record<string, unknown>): ProfileRecord => {
  const date = str(x.date, 40);
  const url = link(x.url);
  return { date, year: yearOf(x.year, date), org: str(x.org), program: str(x.program), role: str(x.role), ...(url ? { url } : {}) };
};

/** 화면에서 보낸 값을 검사해 저장할 모양으로 만든다. 빈 줄은 뺀다 */
export function cleanProfile(raw: unknown): ProfileData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rec = (r.records && typeof r.records === "object" ? r.records : {}) as Record<string, unknown>;
  return {
    name: str(r.name, 40),
    hanja: str(r.hanja, 40),
    en: str(r.en, 80),
    title: str(r.title, 120),
    summary: str(r.summary, LIMIT.long),
    research: str(r.research, LIMIT.long),
    info: rows(r.info, (x) => ({ label: str(x.label, 40), value: str(x.value) }), (x) => Boolean(x.label && x.value)),
    career: rows(r.career, (x) => ({ period: str(x.period, 80), org: str(x.org), duty: str(x.duty), pos: str(x.pos) }), (x) => Boolean(x.org)),
    startups: rows(r.startups, (x) => ({ org: str(x.org), role: str(x.role), period: str(x.period, 80), field: str(x.field) }), (x) => Boolean(x.org)),
    education: rows(r.education, (x) => ({ period: str(x.period, 80), name: str(x.name), note: str(x.note) }), (x) => Boolean(x.name)),
    pools: rows(r.pools, (x) => ({ period: str(x.period, 80), org: str(x.org), role: str(x.role) }), (x) => Boolean(x.org)),
    videos: rows(r.videos, (x) => ({ channel: str(x.channel), topic: str(x.topic), note: str(x.note), url: link(x.url), image: link(x.image) }), (x) => Boolean(x.topic && x.url)),
    records: {
      mentoring: rows(rec.mentoring, record, (x) => Boolean(x.org && x.program)),
      lecture: rows(rec.lecture, record, (x) => Boolean(x.org && x.program)),
    },
    // 바깥 주소(https://)만 받는다
    sns: rows(r.sns, (x) => ({ url: /^https?:\/\//.test(str(x.url, 500)) ? str(x.url, 500) : "" }), (x) => Boolean(x.url)).slice(0, 10),
    ...(r.channel ? { channel: readChannel(r.channel) } : {}),
  };
}

/** 기본 멘토 정보에 저장된 편집 값을 덮어쓴 새 멘토 정보 */
export function withProfile(base: Mentor, d: ProfileData, photo?: string): Mentor {
  const phone = d.info.find((x) => x.label === "전화" || x.label === "휴대폰")?.value;
  const ch = d.channel;
  return {
    ...base,
    // 채널 이메일이 있으면 새 신청 알림·회신이 멘토 본인에게 간다. 숨기면 밖에는 원래(운영) 메일이 보인다
    email: ch?.email || base.email,
    publicEmail: ch?.email && !ch.showEmail ? base.email : undefined,
    channel: ch,
    name: d.name || base.name,
    hanja: d.hanja || undefined,
    en: d.en || undefined,
    title: d.title || base.title,
    summary: d.summary,
    phone: (ch?.showPhone ? ch.phone : "") || phone || base.phone,
    photo: photo ?? base.photo,
    profile: {
      ...(base.profile ?? { specialties: false }),
      info: d.info,
      career: d.career,
      startups: d.startups,
      education: d.education,
      pools: d.pools,
      videos: d.videos,
      records: d.records,
      research: d.research,
      sns: d.sns ?? base.profile?.sns ?? [],
    },
  };
}

/** 사진이 없는 강의 영상의 미리보기: 유튜브 주소면 유튜브 썸네일 */
export function videoImage(v: { url: string; image: string }) {
  if (v.image) return v.image;
  const id = v.url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/)?.[1];
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "";
}
