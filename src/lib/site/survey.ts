import { strFromU8, unzipSync } from "fflate";

/**
 * 행사 설문 응답 요약 (사이트 관리 → 행사 탭).
 * 구글 폼(CSV · 엑셀 · CSV 묶음 zip)이나 네이버 폼(엑셀)에서 내려받은 파일을 브라우저에서 읽고,
 * 이름 · 연락처 · 이메일 같은 칸은 빼고 질문별 요약만 만든다. 원본 파일은 서버로 보내지 않는다.
 * 서버는 받은 요약을 한 번 더 걸러(sanitizeSurvey) 저장한다.
 */

export type SurveyQuestion =
  | { kind: "scale"; title: string; answered: number; average: number; max: number; counts: number[] }
  | { kind: "choice"; title: string; answered: number; multi: boolean; options: { label: string; count: number }[] }
  | { kind: "text"; title: string; answered: number; answers: string[] };

export type SurveySummary = {
  fileName: string;
  uploadedAt: string;
  responses: number;
  questions: SurveyQuestion[];
  /** 개인정보라 뺀 칸 이름 */
  dropped: string[];
};

export const SURVEY_LIMITS = { questions: 60, title: 200, options: 30, label: 120, answers: 300, answer: 500, fileName: 120, bytes: 400_000 };

/* ───────────── 파일 읽기 ───────────── */

/** CSV (따옴표 · 줄바꿈 들어간 칸 포함) */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const ENT: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const unxml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e.toLowerCase()] ?? _),
  );
/** <si> · <is> 안의 글자 (읽는 법 표기 rPh는 뺀다) */
const runText = (xml: string) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join("");
const colIndex = (ref: string) => {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? "";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

/** 엑셀(.xlsx)의 첫 번째 시트 */
export function parseXlsx(bytes: Uint8Array): string[][] {
  const files = unzipSync(bytes);
  const read = (p: string) => (files[p] ? strFromU8(files[p]) : "");
  const shared = [...read("xl/sharedStrings.xml").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => runText(m[1]));
  // 첫 번째 시트의 파일 이름: workbook.xml → rels
  const firstId = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(read("xl/workbook.xml"))?.[1];
  const target = firstId ? new RegExp(`<Relationship\\b[^>]*Id="${firstId}"[^>]*Target="([^"]+)"`).exec(read("xl/_rels/workbook.xml.rels"))?.[1] ?? new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${firstId}"`).exec(read("xl/_rels/workbook.xml.rels"))?.[1] : undefined;
  const sheetPath = target ? (target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`) : Object.keys(files).filter((f) => /^xl\/worksheets\/[^/]+\.xml$/.test(f)).sort()[0];
  const sheet = sheetPath ? read(sheetPath) : "";
  if (!sheet) throw new Error("엑셀 파일에서 시트를 찾지 못했습니다.");
  const rows: string[][] = [];
  for (const rm of sheet.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rIdx = Number(/\br="(\d+)"/.exec(rm[1])?.[1] ?? rows.length + 1) - 1;
    const row: string[] = [];
    let next = 0;
    for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1];
      const ref = /\br="([A-Z]+\d+)"/i.exec(attrs)?.[1];
      const idx = ref ? colIndex(ref) : next;
      next = idx + 1;
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1];
      const inner = cm[2] ?? "";
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      let value = "";
      if (type === "s") value = shared[Number(v)] ?? "";
      else if (type === "inlineStr") value = runText(inner);
      else if (v !== undefined) value = unxml(v);
      while (row.length < idx) row.push("");
      row[idx] = value;
    }
    while (rows.length < rIdx) rows.push([]);
    rows[rIdx] = row;
  }
  return rows;
}

/** 글자 파일: UTF-8이 아니면 한글 엑셀이 쓰는 EUC-KR로 읽는다 */
function decodeText(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}

/** 내려받은 파일 → 표 (CSV · 엑셀 · CSV가 든 zip) */
export function readSurveyBytes(name: string, bytes: Uint8Array): string[][] {
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (zip) {
    const files = unzipSync(bytes);
    if (files["xl/workbook.xml"]) return parseXlsx(bytes);
    const csv = Object.keys(files).find((f) => /\.csv$/i.test(f) && !f.startsWith("__MACOSX"));
    if (csv) return parseCsv(decodeText(files[csv]));
    throw new Error("zip 안에 CSV나 엑셀 파일이 없습니다.");
  }
  if (/\.xls$/i.test(name)) throw new Error("예전 엑셀(.xls)은 읽지 못합니다. 엑셀에서 .xlsx나 CSV로 다시 저장해 주세요.");
  return parseCsv(decodeText(bytes));
}

/* ───────────── 요약 만들기 ───────────── */

const PII_HEADER = /이름|성명|성함|연락처|전화|휴대|핸드폰|폰\s*번호|이메일|메일|e-?mail|주소|생년|주민|카톡\s*id|카카오\s*id|아이디|계좌/i;
const SKIP_HEADER = /타임스탬프|timestamp|제출\s*(일시|시간|시각)|응답\s*(일시|시간|시각)|작성\s*(일시|시간)|참여\s*(일시|시간)|^\s*(일시|번호|no\.?|순번|응답\s*번호|응답\s*id|id)\s*$/i;
const PHONE = /(?:\+?82[-\s]?)?0?1[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const looksPii = (v: string) => /^\s*(?:(?:\+?82[-\s]?)?0?1[016789][-\s.]?\d{3,4}[-\s.]?\d{4}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\s*$/.test(v);
/** 주관식 답 안의 전화번호 · 이메일은 지운다 */
export const scrub = (s: string) => s.replace(EMAIL, "(이메일 지움)").replace(PHONE, "(연락처 지움)");

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const SCALE_VALUE = /^\s*(\d{1,2})\s*(점)?\s*$/;

/** 제목 줄: 앞쪽 10줄 중 칸이 가장 많이 찬 줄 (네이버 폼 엑셀은 위에 안내 줄이 있을 수 있다) */
function headerRow(rows: string[][]) {
  const filled = (r: string[]) => r.filter((c) => c.trim()).length;
  const head = rows.slice(0, 10);
  const most = Math.max(0, ...head.map(filled));
  const i = head.findIndex((r) => filled(r) >= Math.max(2, most * 0.8));
  return i < 0 ? 0 : i;
}

export function summarizeSurvey(rows: string[][], fileName: string, now = new Date().toISOString()): SurveySummary {
  const h = headerRow(rows);
  const header = (rows[h] ?? []).map((c) => c.trim());
  const body = rows.slice(h + 1).filter((r) => r.some((c) => c.trim()));
  const dropped: string[] = [];
  const questions: SurveyQuestion[] = [];

  header.forEach((rawTitle, col) => {
    const title = clip(rawTitle.replace(/\s+/g, " ") || `${col + 1}번째 칸`, SURVEY_LIMITS.title);
    const values = body.map((r) => (r[col] ?? "").trim()).filter(Boolean);
    if (SKIP_HEADER.test(rawTitle)) return;
    if (PII_HEADER.test(rawTitle) || (values.length && values.filter(looksPii).length / values.length > 0.5)) {
      dropped.push(title);
      return;
    }
    if (!values.length) return;

    // 점수 (1~5, 1~10)
    const nums = values.map((v) => SCALE_VALUE.exec(v)?.[1]);
    if (nums.every((n) => n !== undefined)) {
      const ns = nums.map(Number);
      const top = Math.max(...ns);
      if (Math.min(...ns) >= 0 && top <= 10) {
        const max = top <= 5 ? 5 : top <= 7 ? 7 : 10;
        const counts = Array.from({ length: max + 1 }, (_, i) => ns.filter((n) => n === i).length);
        questions.push({ kind: "scale", title, answered: ns.length, average: Math.round((ns.reduce((a, b) => a + b, 0) / ns.length) * 100) / 100, max, counts });
        return;
      }
    }

    const tally = (list: string[]) => {
      const m = new Map<string, number>();
      for (const v of list) m.set(v, (m.get(v) ?? 0) + 1);
      return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    };
    const distinct = new Set(values).size;
    // 여러 개 고르기 (구글 폼은 ", "로 잇는다)
    if (values.some((v) => v.includes(", "))) {
      const tokens = values.flatMap((v) => v.split(", ").map((t) => t.trim()).filter(Boolean));
      const t = tally(tokens);
      if (t.length <= 20 && t.length < tokens.length * 0.7) {
        questions.push({ kind: "choice", title, answered: values.length, multi: true, options: t.slice(0, SURVEY_LIMITS.options).map(([label, count]) => ({ label: clip(scrub(label), SURVEY_LIMITS.label), count })) });
        return;
      }
    }
    // 하나 고르기: 답이 몇 가지로 모인다
    if (distinct <= 15 && distinct <= Math.max(2, values.length * 0.7) && values.every((v) => v.length <= 80)) {
      questions.push({ kind: "choice", title, answered: values.length, multi: false, options: tally(values).slice(0, SURVEY_LIMITS.options).map(([label, count]) => ({ label: clip(scrub(label), SURVEY_LIMITS.label), count })) });
      return;
    }
    // 주관식
    questions.push({ kind: "text", title, answered: values.length, answers: values.slice(0, SURVEY_LIMITS.answers).map((v) => clip(scrub(v), SURVEY_LIMITS.answer)) });
  });

  return { fileName: clip(fileName, SURVEY_LIMITS.fileName), uploadedAt: now, responses: body.length, questions: questions.slice(0, SURVEY_LIMITS.questions), dropped };
}

/* ───────────── 서버에서 다시 거르기 ───────────── */

const str = (v: unknown, n: number) => clip(scrub(String(v ?? "").trim()), n);
const int = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(1_000_000, Math.round(Number(v)))) : 0);

/** 브라우저에서 온 요약을 믿지 않고 모양 · 길이 · 개인정보를 다시 맞춘다. 모양이 틀리면 null */
export function sanitizeSurvey(input: unknown): SurveySummary | null {
  if (!input || typeof input !== "object") return null;
  const s = input as Record<string, unknown>;
  if (!Array.isArray(s.questions)) return null;
  const questions: SurveyQuestion[] = [];
  for (const raw of s.questions.slice(0, SURVEY_LIMITS.questions)) {
    if (!raw || typeof raw !== "object") continue;
    const q = raw as Record<string, unknown>;
    const title = str(q.title, SURVEY_LIMITS.title);
    const answered = int(q.answered);
    if (q.kind === "scale" && Array.isArray(q.counts)) {
      const max = [5, 7, 10].includes(Number(q.max)) ? Number(q.max) : 5;
      const counts = Array.from({ length: max + 1 }, (_, i) => int((q.counts as unknown[])[i]));
      const n = counts.reduce((a, b) => a + b, 0);
      const average = n ? Math.round((counts.reduce((a, c, i) => a + c * i, 0) / n) * 100) / 100 : 0;
      questions.push({ kind: "scale", title, answered: n, average, max, counts });
    } else if (q.kind === "choice" && Array.isArray(q.options)) {
      const options = q.options.slice(0, SURVEY_LIMITS.options).map((o) => ({ label: str((o as Record<string, unknown>)?.label, SURVEY_LIMITS.label), count: int((o as Record<string, unknown>)?.count) }));
      questions.push({ kind: "choice", title, answered, multi: Boolean(q.multi), options });
    } else if (q.kind === "text" && Array.isArray(q.answers)) {
      const answers = q.answers.slice(0, SURVEY_LIMITS.answers).map((a) => str(a, SURVEY_LIMITS.answer)).filter(Boolean);
      questions.push({ kind: "text", title, answered, answers });
    }
  }
  const out: SurveySummary = {
    fileName: str(s.fileName, SURVEY_LIMITS.fileName),
    uploadedAt: new Date().toISOString(),
    responses: int(s.responses),
    questions,
    dropped: Array.isArray(s.dropped) ? s.dropped.slice(0, 30).map((d) => str(d, SURVEY_LIMITS.title)) : [],
  };
  return JSON.stringify(out).length <= SURVEY_LIMITS.bytes ? out : null;
}
