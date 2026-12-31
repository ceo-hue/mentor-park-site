import "server-only";
import { unstable_cache } from "next/cache";
import { periodOf, stageOf } from "./feed";
import type { Program } from "@/app/support/catalog";

const endpoint = "https://api.odcloud.kr/api/15173368/v1/uddi:5841c96b-8650-4b35-b9f1-b60d5d30fd4d";
const provider = "소상공인시장진흥공단";
export const semasSource = provider + " 공고 현황 (2026. 10. 19. 기준)";

// 이 자료에는 별도의 소재지 항목이 없다. 지역 소공인특화지원센터는 공고명 앞에 소재지를 적는다.
const cities: Record<string, string> = {
  청주: "충북", 성남: "경기", 군포: "경기", 안양: "경기", 부천: "경기", 시흥: "경기",
  포천: "경기", 김해: "경남", 무안: "전남", 전주: "전북",
};
export function locationOf(name: string) {
  const [place] = name.split(/\s/);
  if (name.includes("소공인특화지원센터")) {
    const province = cities[place];
    if (province) return { region: province, district: place + (place === "무안" ? "군" : "시") };
    if (/^(서울|부산|대구|광주|대전|전북)$/.test(place)) return { region: place, district: "" };
    if (place === "수도권") return { region: "서울 · 경기 · 인천", district: "" };
    if (place === "충청호남권") return { region: "충북 · 충남 · 대전 · 세종 · 광주 · 전북 · 전남", district: "" };
  }
  return { region: "전국", district: "" };
}

type Row = {
  공고일련번호: number;
  공고명: string;
  모집유형: string;
  접수시작일: string;
  접수종료일: string;
  사업시작일자: string;
};

export function fromSemas(row: Row) {
  const serial = row.공고일련번호;
  const name = row.공고명.trim();
  if (!name || !Number.isSafeInteger(serial) || serial < 1 || serial >= 100_000_000) throw Error("Invalid notice");
  const target = row.모집유형.trim();
  const dates = periodOf(row.접수시작일 + " ~ " + row.접수종료일);
  return {
    id: 300_000_000 + serial, name, ...locationOf(name), target,
    stage: stageOf(target), form: "", host: provider, agency: "", contact: "",
    source: semasSource, url: "https://www.sbiz24.kr/#/pbanc/" + serial,
    benefit: "모집 유형은 " + target + "입니다. 지원 조건과 접수 마감 시각은 소상공인24 공고에서 확인해 주세요.",
    semas: { serial, businessStart: row.사업시작일자, receptionYear: row.접수시작일.slice(0, 4) },
    ...dates, period: dates.end ? dates.period : "기간 확인 필요",
  };
}

export type SemasNotice = Program & { semas: NonNullable<Program["semas"]> };

export const semasNotices = unstable_cache(async () => {
  const key = process.env.KSTARTUP_API_KEY?.trim();
  if (!key) throw Error("Missing data portal key");
  const notices = new Map<number, SemasNotice>();
  const signal = AbortSignal.timeout(6500);
  for (let page = 1; page <= 10; page++) {
    const response = await fetch(endpoint + "?perPage=1000&page=" + page, {
      headers: { Authorization: "Infuser " + decodeURIComponent(key) }, cache: "no-store", signal,
    });
    if (!response.ok) throw Error("SEMAS HTTP " + response.status);
    const { data, totalCount } = await response.json();
    if (!Array.isArray(data) || !data.length || !Number.isInteger(totalCount)) break;
    for (const row of data) {
      const notice = fromSemas(row);
      notices.set(notice.id, notice);
    }
    if (notices.size === totalCount) {
      return Array.from(notices.values()).sort((a, b) => (b.end ?? "").localeCompare(a.end ?? "") || b.id - a.id);
    }
  }
  throw Error("Incomplete SEMAS response");
}, ["semas-15173368-20261019"], { revalidate: 86400 });
