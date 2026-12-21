import fs from "node:fs";
import path from "node:path";
import { Document, Font, Image, Link, Page, Path, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Mentor } from "@/content/mentors";
import { specialties } from "@/content/site";
import { getStore } from "./store";

/**
 * 멘토 프로필 PDF (A4). 기관이 기안에 붙일 수 있게 프로필 페이지 내용을 문서 모양으로 다시 짠다.
 * 프로필을 고치면 다음 내려받기부터 바로 반영된다 (파일을 따로 올리지 않는다).
 */

const ROOT = process.cwd();
const FONTS = path.join(ROOT, "assets", "fonts");

let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  Font.register({
    family: "Pretendard",
    fonts: [
      { src: path.join(FONTS, "Pretendard-Regular.ttf"), fontWeight: 400 },
      { src: path.join(FONTS, "Pretendard-SemiBold.ttf"), fontWeight: 600 },
      { src: path.join(FONTS, "Pretendard-Bold.ttf"), fontWeight: 700 },
      { src: path.join(FONTS, "Pretendard-ExtraBold.ttf"), fontWeight: 800 },
    ],
  });
  Font.register({ family: "Anton", src: path.join(FONTS, "Anton-Regular.woff") });
  // 한글 낱말을 하이픈으로 끊지 않는다 (띄어쓰기 단위로만 줄을 바꾼다)
  Font.registerHyphenationCallback((word) => [word]);
  fontsReady = true;
}

/** 사이트 로고(영문 워드마크) 경로 한 줄 */
let logo: { d: string; w: number; h: number } | null | undefined;
function wordmark() {
  if (logo !== undefined) return logo;
  try {
    const svg = fs.readFileSync(path.join(ROOT, "public", "brand", "wordmark-en.svg"), "utf8");
    const box = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    const d = svg.match(/\sd="([^"]+)"/);
    logo = box && d ? { d: d[1], w: Number(box[1]), h: Number(box[2]) } : null;
  } catch {
    logo = null;
  }
  return logo;
}

const C = {
  ink: "#0a0f1c",
  text: "#33405a",
  muted: "#56607a",
  faint: "#8a93a8",
  brand: "#215a98",
  planet: "#4289d8",
  line: "#e3e9f6",
  surface: "#f8faff",
  tint: "#eef3ff",
  white: "#ffffff",
};

const s = StyleSheet.create({
  page: { paddingTop: 70, paddingBottom: 56, paddingHorizontal: 42, fontFamily: "Pretendard", fontSize: 9, color: C.text, lineHeight: 1.55 },
  header: { position: "absolute", top: 26, left: 42, right: 42, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: C.line },
  headerWord: { fontFamily: "Anton", fontSize: 11, letterSpacing: 1.6, color: C.brand },
  footer: { position: "absolute", top: 806, left: 42, right: 42, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: C.faint, paddingTop: 7, borderTopWidth: 1, borderTopColor: C.line },

  hero: { flexDirection: "row", gap: 20 },
  photo: { width: 112, height: 150, borderRadius: 8, objectFit: "cover" },
  photoBlank: { width: 112, height: 150, borderRadius: 8, backgroundColor: C.tint },
  heroBody: { flex: 1 },
  kicker: { fontFamily: "Anton", fontSize: 9, letterSpacing: 1.4, color: C.planet },
  nameRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 2 },
  name: { fontSize: 26, fontWeight: 800, color: C.ink, lineHeight: 1.15 },
  nameSub: { fontSize: 9.5, color: C.muted, marginBottom: 4 },
  title: { marginTop: 4, fontSize: 10.5, fontWeight: 700, color: C.brand },
  summary: { marginTop: 8, fontSize: 9.2, lineHeight: 1.65 },
  infoGrid: { marginTop: 10, flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderTopColor: C.line },
  infoCell: { width: "50%", flexDirection: "row", paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: C.line },
  infoLabel: { width: 52, fontFamily: "Anton", fontSize: 7.5, letterSpacing: 0.8, color: C.faint, paddingTop: 1.5 },
  infoValue: { flex: 1, fontSize: 8.6, fontWeight: 600, color: C.ink },

  section: { marginTop: 22 },
  sectionHead: { flexDirection: "row", alignItems: "flex-end", gap: 7, paddingBottom: 6, marginBottom: 8, borderBottomWidth: 1.4, borderBottomColor: C.brand },
  sectionEn: { fontFamily: "Anton", fontSize: 15, letterSpacing: 0.6, color: C.brand, lineHeight: 1.25 },
  sectionKo: { fontSize: 8.5, fontWeight: 700, color: C.muted, marginBottom: -2.5 },
  sectionAside: { marginLeft: "auto", fontSize: 8, color: C.muted, marginBottom: -2.5 },

  cards: { flexDirection: "row", gap: 8 },
  card: { flex: 1, padding: 10, borderRadius: 6, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
  cardNo: { fontFamily: "Anton", fontSize: 14, color: C.planet, lineHeight: 1 },
  cardTitle: { marginTop: 5, fontSize: 10.5, fontWeight: 800, color: C.ink },
  cardOutcome: { marginTop: 2, fontSize: 8.2, color: C.muted },
  bullet: { flexDirection: "row", marginTop: 3, fontSize: 8.2 },
  dot: { width: 9, fontSize: 7, color: C.planet, paddingTop: 0.6 },

  sub: { marginTop: 12 },
  subHead: { flexDirection: "row", alignItems: "flex-end", gap: 5, marginBottom: 4 },
  subEn: { fontFamily: "Anton", fontSize: 9, letterSpacing: 0.9, color: C.ink, lineHeight: 1.3 },
  subKo: { fontSize: 7.8, fontWeight: 600, color: C.muted, marginBottom: -2 },
  row: { flexDirection: "row", paddingVertical: 3.2, borderBottomWidth: 1, borderBottomColor: C.line, gap: 8 },
  thead: { flexDirection: "row", paddingVertical: 4, backgroundColor: C.tint, gap: 8, borderRadius: 3 },
  th: { fontSize: 7.5, fontWeight: 700, color: C.muted },
  cell: { fontSize: 8.1, lineHeight: 1.45 },
  strong: { fontWeight: 700, color: C.ink },
  period: { color: C.muted, fontSize: 7.8 },
  link: { color: C.brand, textDecoration: "none" },
});

type Col<T> = { label: string; width: number | string; flex?: number; get: (row: T) => string; strong?: boolean; muted?: boolean; href?: (row: T) => string | undefined };

/**
 * 표: (작은 제목) + 머리 줄 + 행. 행은 쪽 사이에서 잘리지 않고,
 * 작은 제목·머리 줄은 첫 두 행과 붙여 두어 쪽 끝에 홀로 남지 않는다.
 */
function Table<T>({ rows, cols, title }: { rows: T[]; cols: Col<T>[]; title?: { en: string; ko: string } }) {
  const box = (c: Col<T>) => (c.flex ? { flex: c.flex } : { width: c.width });
  const row = (r: T, n: number) => (
    <View key={n} style={s.row} wrap={false}>
      {cols.map((c, i) => {
        const href = c.href?.(r);
        const style = [s.cell, box(c), c.strong ? s.strong : {}, c.muted ? s.period : {}, i === 0 ? { paddingLeft: 6 } : {}];
        return href ? (
          <Link key={c.label} src={href} style={[...style, s.link]}>{c.get(r)}</Link>
        ) : (
          <Text key={c.label} style={style}>{c.get(r)}</Text>
        );
      })}
    </View>
  );
  return (
    <View style={title ? s.sub : undefined}>
      <View wrap={false}>
        {title ? (
          <View style={s.subHead}>
            <Text style={s.subEn}>{title.en}</Text>
            <Text style={s.subKo}>{title.ko}</Text>
          </View>
        ) : null}
        <View style={s.thead}>
          {cols.map((c, i) => (
            <Text key={c.label} style={[s.th, box(c), i === 0 ? { paddingLeft: 6 } : {}]}>{c.label}</Text>
          ))}
        </View>
        {rows.slice(0, 2).map(row)}
      </View>
      {rows.slice(2).map((r, n) => row(r, n + 2))}
    </View>
  );
}

function Section({ en, ko, aside, children, breakBefore }: { en: string; ko: string; aside?: string; children: React.ReactNode; breakBefore?: boolean }) {
  return (
    <View style={s.section} break={breakBefore}>
      <View style={s.sectionHead} minPresenceAhead={60} wrap={false}>
        <Text style={s.sectionEn}>{en}</Text>
        <Text style={s.sectionKo}>{ko}</Text>
        {aside ? <Text style={s.sectionAside}>{aside}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const INFO_EN: Record<string, string> = { "회사·직책": "COMPANY", 전화: "PHONE", 이메일: "EMAIL", 웹사이트: "WEB" };

const dateKey = (date: string) => {
  const m = date.match(/(\d{4})(?:\.(\d{2}))?/);
  return m ? Number(m[1]) * 100 + Number(m[2] ?? 0) : 0;
};
const newestFirst = <T extends { date: string }>(rows: T[]) => [...rows].sort((a, b) => dateKey(b.date) - dateKey(a.date));

function ProfileDocument({ m, photo, site, issued }: { m: Mentor; photo: Buffer | null; site: string; issued: string }) {
  const p = m.profile;
  const mark = wordmark();
  const pageUrl = `${site}/mentoring/mentors/${m.slug}`;
  const records = p?.records;
  return (
    <Document title={`${m.name} 멘토 프로필`} author="온에어플래닛" subject="멘토 프로필" language="ko">
      <Page size="A4" style={s.page}>
        {/* 머리: 로고 · MENTOR PROFILE (모든 쪽) */}
        <View style={s.header} fixed>
          {mark ? (
            <Svg viewBox={`0 0 ${mark.w} ${mark.h}`} style={{ width: (22 * mark.w) / mark.h, height: 22 }}>
              <Path d={mark.d} fill="#4089D8" />
            </Svg>
          ) : (
            <Text style={s.headerWord}>ONAIR PLANET</Text>
          )}
          <Text style={s.headerWord}>MENTOR PROFILE</Text>
        </View>

        {/* 바닥: 발행일 · 프로필 주소 · 쪽 번호 (모든 쪽) */}
        <View style={s.footer} fixed>
          <Text>
            온에어플래닛 멘토링 · <Link src={pageUrl} style={s.link}>{pageUrl.replace(/^https?:\/\//, "")}</Link>
          </Text>
          <Text render={({ pageNumber, totalPages }) => `${issued} 기준  ·  ${pageNumber} / ${totalPages}`} />
        </View>

        {/* 사진 · 이름 · 소개 · 연락처 */}
        <View style={s.hero}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          {photo ? <Image src={photo} style={s.photo} /> : <View style={s.photoBlank} />}
          <View style={s.heroBody}>
            <Text style={s.kicker}>MENTOR</Text>
            <View style={s.nameRow}>
              <Text style={s.name}>{m.name}</Text>
              {/* 한자는 글꼴에 없어 영문 이름만 */}
              {m.en ? <Text style={s.nameSub}>{m.en}</Text> : null}
            </View>
            <Text style={s.title}>{m.title}</Text>
            <Text style={s.summary}>{m.summary}</Text>
            {p?.info.length ? (
              <View style={s.infoGrid}>
                {p.info.map((x) => (
                  <View key={x.label} style={s.infoCell}>
                    <Text style={s.infoLabel}>{INFO_EN[x.label] ?? x.label}</Text>
                    <Text style={s.infoValue}>{x.value}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>

        {p?.specialties ? (
          <Section en="EXPERTISE" ko="전문 분야">
            <View style={s.cards}>
              {specialties.map((x, i) => (
                <View key={x.id} style={s.card} wrap={false}>
                  <Text style={s.cardNo}>{String(i + 1).padStart(2, "0")}</Text>
                  <Text style={s.cardTitle}>{x.title}</Text>
                  <Text style={s.cardOutcome}>{x.outcome}</Text>
                  {x.features.map((f) => (
                    <View key={f} style={s.bullet}>
                      <Text style={s.dot}>•</Text>
                      <Text style={{ flex: 1 }}>{f}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </Section>
        ) : null}

        {p ? (
          <Section en="CAREER" ko="멘토 이력">
            {p.startups?.length ? (
              <Table
                  title={{ en: "STARTUPS", ko: "창업 이력" }}
                  rows={p.startups}
                  cols={[
                    { label: "기간", width: 150, get: (r) => r.period, muted: true },
                    { label: "회사", width: 110, get: (r) => r.org, strong: true },
                    { label: "직책", flex: 1, width: 0, get: (r) => r.role },
                    { label: "분야", flex: 1, width: 0, get: (r) => r.field },
                  ]}
                />
            ) : null}
            {p.career.length ? (
              <Table
                  title={{ en: "EXPERIENCE", ko: "주요 경력" }}
                  rows={p.career}
                  cols={[
                    { label: "기간", width: 150, get: (r) => r.period, muted: true },
                    { label: "기관", width: 110, get: (r) => r.org, strong: true },
                    { label: "담당 업무", flex: 1.6, width: 0, get: (r) => r.duty },
                    { label: "직위", flex: 0.8, width: 0, get: (r) => r.pos },
                  ]}
                />
            ) : null}
            {p.education.length ? (
              <Table
                  title={{ en: "EDUCATION", ko: "학력 · 자격" }}
                  rows={p.education}
                  cols={[
                    { label: "기간", width: 150, get: (r) => r.period, muted: true },
                    { label: "학교 · 자격", flex: 1.6, width: 0, get: (r) => r.name, strong: true },
                    { label: "비고", flex: 1, width: 0, get: (r) => r.note },
                  ]}
                />
            ) : null}
            {p.pools.length ? (
              <Table
                  title={{ en: "POOLS", ko: "스타트업 멘토 풀 등록" }}
                  rows={p.pools}
                  cols={[
                    { label: "기간", width: 150, get: (r) => r.period, muted: true },
                    { label: "기관", width: 110, get: (r) => r.org, strong: true },
                    { label: "내용", flex: 1, width: 0, get: (r) => r.role },
                  ]}
                />
            ) : null}
          </Section>
        ) : null}

        {records && (records.mentoring.length || records.lecture.length) ? (
          <Section en="ACTIVITY" ko="기관 멘토링 · 강의" aside={`멘토링 ${records.mentoring.length}건 · 강의 ${records.lecture.length}건`}>
            {records.mentoring.length ? (
              <Table
                  title={{ en: "MENTORING", ko: "기관 멘토링" }}
                  rows={newestFirst(records.mentoring)}
                  cols={[
                    { label: "시기", width: 62, get: (r) => r.date || "-", muted: true },
                    { label: "기관", width: 128, get: (r) => r.org, strong: true, href: (r) => r.url },
                    { label: "프로그램", flex: 1.3, width: 0, get: (r) => r.program },
                    { label: "역할", flex: 1, width: 0, get: (r) => r.role },
                  ]}
                />
            ) : null}
            {records.lecture.length ? (
              <Table
                  title={{ en: "LECTURE", ko: "기관 강의" }}
                  rows={newestFirst(records.lecture)}
                  cols={[
                    { label: "시기", width: 62, get: (r) => r.date || "온라인", muted: true },
                    { label: "기관", width: 128, get: (r) => r.org, strong: true, href: (r) => r.url },
                    { label: "프로그램", flex: 1.3, width: 0, get: (r) => r.program },
                    { label: "역할", flex: 1, width: 0, get: (r) => r.role },
                  ]}
                />
            ) : null}
          </Section>
        ) : null}

        {p?.videos.length ? (
          <Section en="VIDEOS" ko="사업계획서 강의 영상">
            <Table
              rows={p.videos}
              cols={[
                { label: "채널", width: 140, get: (r) => r.channel, strong: true },
                { label: "강의", flex: 1.5, width: 0, get: (r) => r.topic, href: (r) => r.url },
                { label: "비고", flex: 0.6, width: 0, get: (r) => r.note, muted: true },
              ]}
            />
          </Section>
        ) : null}

      </Page>
    </Document>
  );
}

/** 사진: 저장된 사진(JPEG·PNG)이 있으면 그것, 아니면 사이트 기본 사진 */
async function photoOf(m: Mentor, stored: string | null): Promise<Buffer | null> {
  const match = stored?.match(/^data:image\/(?:jpeg|png);base64,(.+)$/);
  if (match) return Buffer.from(match[1], "base64");
  // 사이트 기본 사진은 public 폴더의 이미지 파일이다 (/mentoring/mentors/<slug>.jpg 같은 것)
  const file = m.photo.split("?")[0];
  if (!file.startsWith("/") || !/\.(?:jpe?g|png)$/i.test(file)) return null;
  const pub = path.join(ROOT, "public");
  const full = path.join(pub, file);
  if (!full.startsWith(pub + path.sep)) return null;
  try {
    return fs.readFileSync(full);
  } catch {
    return null;
  }
}

/** 오늘 날짜 (한국 시간) "2026.12.08" */
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()).replace(/-/g, ".");

export async function renderProfilePdf(m: Mentor, opts: { storedPhoto: string | null; site: string }) {
  registerFonts();
  const photo = await photoOf(m, opts.storedPhoto);
  return renderToBuffer(<ProfileDocument m={m} photo={photo} site={opts.site} issued={today()} />);
}

/**
 * 저장된 사진까지 불러와 PDF를 만든다. 고객 메일을 여러 통 보낼 때 매번 새로 그리지 않도록 1분 동안 같은 파일을 쓴다.
 */
const recent = new Map<string, { at: number; pdf: Promise<Buffer> }>();
export function profilePdfOf(m: Mentor, site: string): Promise<Buffer> {
  const key = `${m.slug}|${site}`;
  const hit = recent.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.pdf;
  const pdf = (async () => {
    const store = getStore();
    const storedPhoto = store ? await store.getProfilePhoto(m.slug).catch(() => null) : null;
    return renderProfilePdf(m, { storedPhoto, site });
  })();
  pdf.catch(() => recent.delete(key));
  recent.set(key, { at: Date.now(), pdf });
  return pdf;
}

/** 내려받기 파일 이름: "박용근_멘토프로필.pdf" */
export const profilePdfName = (m: Mentor) => `${m.name}_멘토프로필.pdf`;
