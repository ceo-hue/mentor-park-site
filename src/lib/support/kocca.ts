import "server-only";
import { unstable_cache } from "next/cache";
import type { Program } from "@/app/support/catalog";
import { areaOf, formOf, periodOf, stageOf } from "./feed";

const origin = "https://www.kocca.kr";
const rss = origin + "/xml/rss/rss_pims.xml";
const provider = "한국콘텐츠진흥원";
export type KoccaNotice = Program & { kocca: NonNullable<Program["kocca"]> };

const plain = (html: string) => html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
  .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/\s+/g, " ").trim();

// RSS의 예전 /cop/ 링크로 직접 요청하지 않고 사업번호로 공식 상세 주소를 만든다.
export function koccaCodes(xml: string) {
  if (!/<channel\b/i.test(xml) || !/<\/rss>\s*$/i.test(xml)) throw Error("Invalid KOCCA feed");
  const ids = new Set<string>();
  const items = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) ?? [];
  if (items.length !== (xml.match(/<item\b/gi) ?? []).length) throw Error("Incomplete KOCCA feed");
  for (const item of items) {
    const link = item.match(/<link>\s*(?:<!\[CDATA\[)?([^<\]]+)/i)?.[1]?.trim().replace(/&amp;/g, "&");
    const url = new URL(link || "", origin);
    const code = url.searchParams.get("intcNo")?.toUpperCase();
    if (!/^(www\.)?kocca\.kr$/.test(url.hostname) || !code || !/^[A-Z0-9]{5,32}$/.test(code)) throw Error("Invalid KOCCA id");
    ids.add(code);
  }
  return [...ids];
}

const detailUrl = (code: string) => origin + "/kocca/pims/view.do?intcNo=" + code + "&menuNo=204104";

// 사업번호에는 영문자가 있으므로 관심 목록에 쓸 숫자 ID를 일정하게 만든다.
function noticeId(code: string) {
  let id = 0;
  for (const c of code) id = (id * 131 + c.charCodeAt(0)) % 100_000_000;
  return 700_000_000 + id;
}

function dayOf(value: string) {
  const match = value.match(/^(?:20)?(\d{2})[.-](\d{1,2})[.-](\d{1,2})\.?$/);
  if (!match) return "";
  const [, yy, mm, dd] = match;
  const iso = "20" + yy + "-" + mm.padStart(2, "0") + "-" + dd.padStart(2, "0");
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : "";
}

// 교육·설명회 시각은 제외하고, 접수 기간에 적힌 마감일과 상세 표의 날짜가 맞을 때만 사용한다.
function deadline(body: string, end: string) {
  const times = new Set<string>();
  const range = /(?:접수|신청|모집)\s*(?:기\s*간|일\s*정)\s*[):：]?\s*[^~∼～]{0,52}[~∼～]\s*['’‘]?(?:(\d{2,4})[.년/-]\s*)?(\d{1,2})[.월/-]\s*(\d{1,2})[.일]?\s*(?:\([월화수목금토일]\))?\s*([01]?\d|2[0-3]):([0-5]\d)/g;
  for (const [, y, m, d, h, min] of body.matchAll(range)) {
    if ((y && (y.length === 2 ? "20" + y : y) !== end.slice(0, 4)) ||
        +m !== +end.slice(5, 7) || +d !== +end.slice(8, 10)) continue;
    times.add(h.padStart(2, "0") + ":" + min);
  }
  return times.size === 1 ? [...times][0] : "";
}

export function parseKocca(code: string, html: string): KoccaNotice {
  const name = plain(html.match(/class=["']board_title["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? "");
  const info = html.split(/class=["']board_info["']/i)[1]?.split("</ul>")[0] || "";
  // 일부 공고는 사업번호 뒤의 닫는 태그가 빠져 있다.
  const field = (key: string) => plain(info.match(new RegExp("<strong>\\s*" + key + "\\s*</strong>\\s*<span>([^<]*)", "i"))?.[1] ?? "");
  const number = field("사업번호");
  const category = field("분류");
  const start = dayOf(field("접수시작일")), end = dayOf(field("접수마감일"));
  if (!name || number.replace(/[-\s]/g, "").toUpperCase() !== code) throw Error("KOCCA detail mismatch");
  const section = (html.split(/class=["']board_cont["']/i)[1] || "").split(/<script|class=["']board_file/i)[0].slice(0, 45000);
  const body = plain(section.replace(/<h[345]\b[^>]*>/gi, " □ "));
  const dates = start && end && start <= end ? periodOf(start + " ~ " + end) : { period: "기간 확인 필요" };
  const time = dates.end ? deadline(body, end) : "";
  if (time) {
    dates.end = end.replace(/-/g, "") + time.replace(":", "");
    dates.period += " " + time;
  }
  const excerpt = (value?: string) => {
    const sentence = value?.split(/\s+-\s+/)[0]?.trim().replace(/^-\s*/, "") || "";
    return sentence.length > 150 ? sentence.slice(0, 149).trimEnd() + "…" : sentence;
  };
  const target = excerpt(body.match(/(?:참가신청 대상 및 자격|(?:신청|지원)\s*자격(?: 및 역량)?|(?:모집|지원|참가)\s*대상)\s*[:：]?\s*ㅇ?\s*([^□※＊ㅇ]{4,240})/)?.[1]);
  const purpose = excerpt(body.match(/(?:사업목적|공모목적\)|ㅇ 목적)\s*[:：]?\s*ㅇ?\s*([^□※＊ㅇ]{6,240})/)?.[1]);
  const address = name.includes("입주") && body.match(/위치\s*[:：]\s*(\S+)\s+([가-힣]+[시군구])\s/);
  return {
    id: noticeId(code), name, source: provider + " 지원사업 공고", host: provider, agency: "", contact: "",
    region: address ? areaOf(address[1]) : "전국", district: address ? address[2] : "",
    target: target ? target + " (세부 자격은 원문 확인)" : "지원 자격은 원문에서 확인해 주세요.",
    benefit: purpose || "지원 내용과 신청 방법은 한국콘텐츠진흥원 공고에서 확인해 주세요.",
    stage: stageOf(name + " " + (target || "")), form: formOf(category, name), url: detailUrl(code),
    kocca: { code, number, category, posted: dayOf(field("공고일")), time }, ...dates,
  };
}

async function read(url: string, signal: AbortSignal) {
  const res = await fetch(url, { cache: "no-store", redirect: "error", signal });
  if (!res.ok) throw Error("KOCCA HTTP " + res.status);
  return res.text();
}

export async function collectKocca() {
  const signal = AbortSignal.timeout(15000);
  const codes = koccaCodes(await read(rss, signal));
  const notices: KoccaNotice[] = [];
  for (let i = 0; i < codes.length; i += 3) {
    notices.push(...await Promise.all(codes.slice(i, i + 3).map(async code =>
      parseKocca(code, await read(detailUrl(code), signal)))));
  }
  if (new Set(notices.map(p => p.id)).size !== notices.length) throw Error("Duplicate KOCCA id");
  return { notices, at: Date.now() };
}

// 상세 페이지가 불완전하면 이전 정상 목록을 유지한다.
export const koccaFeed = unstable_cache(collectKocca, ["kocca-pims-v1"], { revalidate: 3600 });
