import "server-only";
import extras from "../../../public/support/investor-extras.json";
import institutions from "../../../public/support/institutions.json";
import investors from "../../../public/support/investors.json";
import { spaceList } from "@/lib/support/spaces";
import { supportCatalog } from "@/lib/support/catalog-server";
import type { Institution } from "../support/institutions/institutions";
import { agencyPrograms } from "../support/investors/agencyPrograms";
import type { Extras, Firm } from "../support/investors/finder";
import { placeText, programOffers, serviceOffers, withIr, withSeats, type Offer } from "../support/investors/offers";
import { seatsOf } from "../support/investors/seats";
import { kindName, kindOf, sizeText, spaceName, wonText } from "../support/spaces/range";
import { First, FirstList, FirstSplit, type FirstRow } from "./First";
import { firmRows } from "./firm-rows";
import { firmPath, noticePath } from "./names";

/** 공고로 이어지는 것은 광장의 공고 주소로 */
const open = (url: string) => { const id = url.match(/^\/support\?notice=(\d+)/)?.[1]; return id ? noticePath(id) : url; };
const rowOf = (x: Offer): FirstRow => ({ id: x.id, href: open(x.url), title: x.title, get: x.text || undefined, place: placeText(x.firm), who: x.by, badge: x.badge || undefined });

async function investorList() {
  const { programs } = await supportCatalog(), { koreaMinute } = await import("../support/catalog");
  const more = extras as unknown as Extras;
  const firms = withSeats(withIr(investors.firms as Firm[], more), seatsOf(investors.firms, institutions.institutions as Institution[]));
  const services = serviceOffers(more.tools, firms), rows = firmRows(firms, agencyPrograms(investors.firms, programs, koreaMinute()), services, investors.meta.built);
  const offered = programOffers(rows), busy = new Set([...offered, ...services].map(x => x.firm?.id));
  const groups = new Map<string, string[]>();
  for (const { f } of rows) if (!busy.has(f.id)) { const at = f.region || "지역 확인 전"; groups.set(at, [...groups.get(at) ?? [], f.name]); }
  const running = rows.filter(r => busy.has(r.f.id)).map(({ f, stage, sectors }): FirstRow => ({
    id: "f:" + f.id, href: firmPath(f.id), title: f.name, get: [sectors.slice(0, 4).join(" · "), stage.source && stage.label].filter(Boolean).join(" · ") || undefined, place: placeText(f), who: "투자사",
  }));
  return <FirstSplit><FirstList violet label="투자사의 프로그램과 서비스" tabs={[["프로그램", offered.length + "건"], ["서비스", services.length + "개"], ["투자사", firms.length + "곳"]]}
    rows={[...offered.map(rowOf), ...services.map(rowOf), ...running]}
    rest={{ title: "지역별 투자사", groups: [...groups].sort((a, b) => b[1].length - a[1].length) }}/></FirstSplit>;
}

async function spaceRows(region?: string): Promise<First["spaces"]> {
  // 처음 받을 때는 오래 걸릴 수 있다. 그때는 화면을 먼저 보내고 목록은 화면이 받는다
  const all = await Promise.race([spaceList(), new Promise<null>(done => setTimeout(done, 2500, null))]);
  if (!all?.length) return;
  const list = all.filter(b => !region || b.region === region).sort((a, b) => (b.open ?? 0) - (a.open ?? 0) || (b.count ?? 0) - (a.count ?? 0)), counts: Record<string, number> = { all: list.length };
  for (const b of list) { const k = kindOf(b.category); counts[k] = (counts[k] ?? 0) + 1; }
  return { counts, list: <FirstList label="창업 공간 목록" rows={list.map(b => ({
    id: String(b.id), href: b.home || "/?tab=support&group=spaces&region=" + encodeURIComponent(b.region), title: spaceName(b), place: [b.region, b.district].filter(Boolean).join(" "),
    get: [b.count ? `${b.seats ? "좌석" : "공간"} ${b.count}개` : "", b.size ? sizeText(b.size) : "", b.rent ? wonText(b.rent) + "부터" : "", b.free ?? ""].filter(Boolean).join(" · ") || undefined,
    who: [kindName[kindOf(b.category)], b.address].filter(Boolean).join(" · "), badge: b.open ? `예약 가능 ${b.open}` : undefined,
  }))}/> };
}

/** 주소로 바로 연 화면의 첫 목록. 만들지 못하면 비워 두고, 화면이 예전처럼 스스로 받는다 */
export async function firstOf(query: Record<string, string | string[] | undefined>): Promise<First> {
  if (query.tab !== "support") return {};
  try {
    if (query.group === "investors") return { investors: { list: await investorList() } };
    if (query.group === "spaces") return { spaces: await spaceRows(typeof query.region === "string" ? query.region : undefined) };
  } catch { /* 첫 목록이 없어도 화면은 열려야 한다 */ }
  return {};
}
