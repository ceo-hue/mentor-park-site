import "server-only";
import { cache } from "react";
import extras from "../../../public/support/investor-extras.json";
import institutions from "../../../public/support/institutions.json";
import investors from "../../../public/support/investors.json";
import { spaceList } from "@/lib/support/spaces";
import { supportCatalog } from "@/lib/support/catalog-server";
import type { Institution } from "../support/institutions/institutions";
import { agencyPrograms } from "../support/investors/agencyPrograms";
import { kinds, type Extras, type Firm } from "../support/investors/finder";
import { placeText, programOffers, serviceOffers, withIr, withSeats, type Offer } from "../support/investors/offers";
import { seatsOf } from "../support/investors/seats";
import { kindName, kindOf, sizeText, spaceName, wonText } from "../support/spaces/range";
import type { First } from "./First";
import { FirstList, type FirstRow } from "./First";
import { GrantBar } from "./Origins";
import b from "./origins.module.css";
import w from "./rows.module.css";
import { FirmText } from "./FirmText";
import { firmRows, focusOf, ownOf, type FirmRow } from "./firm-rows";
import { firmPath } from "./names";
import type { Query } from "./pages";
import { koreaMinute } from "../support/catalog";

const rowOf = (x: Offer): FirstRow => ({ id: x.id, href: x.url, title: x.title, get: x.text || undefined, place: placeText(x.firm), who: x.by, badge: x.badge || undefined });

/** 투자사와 운영하는 것. 검색 정보와 첫 목록이 함께 쓴다 */
const investorBoard = cache(async () => {
  const { programs } = await supportCatalog().catch(() => ({ programs: [] })), more = extras as unknown as Extras;
  const firms = withSeats(withIr(investors.firms as Firm[], more), seatsOf(investors.firms, institutions.institutions as Institution[]));
  const services = serviceOffers(more.tools, firms);
  return { firms, services, rows: firmRows(firms, agencyPrograms(investors.firms, programs, koreaMinute()), services, investors.meta.built) };
});
/** 주소에 적힌 투자사 한 곳 */
export async function firmOf(query: Query): Promise<FirmRow | undefined> {
  if (query.tab !== "support" || query.group !== "investors" || typeof query.firm !== "string") return;
  return (await investorBoard()).rows.find(r => String(r.f.id) === query.firm);
}
const firmRow = (r: FirmRow): FirstRow => ({
  id: "f:" + r.f.id, href: firmPath(r.f.id), title: r.f.name, get: ownOf(r) || focusOf(r), place: r.f.region || "지역 확인 전",
  who: kinds.filter(k => r.f.kinds.includes(k.id)).map(k => k.label).join(" · "), badge: r.stage.source ? r.stage.label : undefined,
});

async function investorList(opened?: FirmRow) {
  const { firms, services, rows } = await investorBoard(), offered = programOffers(rows);
  const tabs = [["프로그램", offered.length], ["서비스", services.length], ["투자사", firms.length]];
  const bar = <GrantBar violet head={<div className={w.tabs + " " + b.tabs} data-bare="">{tabs.map(([name, count], i) => <button key={name} type="button" aria-pressed={i === (opened ? 2 : 0)}>{name}<b>{count}</b></button>)}</div>}/>;
  if (opened) return <>{bar}<FirstList violet label="투자사"
    rows={[{ ...firmRow(opened), inside: <FirmText row={opened}/> }, ...rows.filter(r => r.f.id !== opened.f.id).slice(0, 4).map(firmRow)]}/></>;
  const busy = new Set([...offered, ...services].map(x => x.firm?.id)), groups = new Map<string, string[]>();
  for (const { f } of rows) if (!busy.has(f.id)) { const at = f.region || "지역 확인 전"; groups.set(at, [...groups.get(at) ?? [], f.name]); }
  return <>{bar}<FirstList violet label="투자사의 프로그램과 서비스"
    rows={[...offered.map(rowOf), ...services.map(rowOf), ...rows.filter(r => busy.has(r.f.id)).map(firmRow)]}
    rest={{ title: "지역별 투자사", groups: [...groups].sort((a, b) => b[1].length - a[1].length) }}/></>;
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
export async function firstOf(query: Query): Promise<First> {
  if (query.tab !== "support") return {};
  try {
    if (query.group === "investors") return { investors: { list: await investorList(await firmOf(query)) } };
    if (query.group === "spaces") return { spaces: await spaceRows(typeof query.region === "string" ? query.region : undefined) };
  } catch { /* 첫 목록이 없어도 화면은 열려야 한다 */ }
  return {};
}
