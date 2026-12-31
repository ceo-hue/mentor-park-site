const api = "https://apis.data.go.kr/1721000/msitannouncementinfo/businessAnnouncMentList";

export async function msitPage(page: number, signal: AbortSignal) {
  const key = process.env.KSTARTUP_API_KEY?.trim();
  if (!key) throw Error("Missing data portal key");
  const params = new URLSearchParams({ ServiceKey: decodeURIComponent(key), pageNo: String(page), numOfRows: "10", returnType: "json" });
  const res = await fetch(api + "?" + params, { cache: "no-store", signal, redirect: "error" });
  if (!res.ok) throw Error("MSIT HTTP " + res.status);
  return parsePage(await res.json(), page);
}

export type MsitRecord = [number, string, string, string];

type Row = { viewUrl: string; subject: string; pressDt: string; deptName?: string };
type ResponseParts = { header?: { resultCode: string }; body?: {
  pageNo: number | string; totalCount: number; items: { item: Row }[];
} };

export function parsePage(data: { response?: ResponseParts[] }, page: number) {
  const parts = data?.response;
  if (!Array.isArray(parts) || parts.find(p => p.header)?.header?.resultCode !== "00") throw Error("Invalid MSIT response");
  const body = parts.find(p => p.body)?.body;
  if (!body || Number(body.pageNo) !== page || !Number.isSafeInteger(body.totalCount) || body.totalCount <= 0 ||
      !Array.isArray(body.items) || body.items.length !== Math.min(10, body.totalCount - (page - 1) * 10)) {
    throw Error("Incomplete MSIT page");
  }
  const records = body.items.map(({ item }): MsitRecord => {
    const url = new URL(item.viewUrl.replace(/&amp;/g, "&"));
    const no = Number(url.searchParams.get("nttSeqNo"));
    if (url.hostname !== "www.msit.go.kr" || url.pathname !== "/bbs/view.do" || url.searchParams.get("bbsSeqNo") !== "100" ||
        !Number.isSafeInteger(no) || no <= 0 || no >= 100_000_000 || !item.subject?.trim() || !/^\d{4}-\d\d-\d\d$/.test(item.pressDt)) {
      throw Error("Invalid MSIT notice");
    }
    const title = item.subject.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").trim();
    return [no, item.pressDt, title, item.deptName?.trim() ?? ""];
  });
  return { total: body.totalCount, records };
}
