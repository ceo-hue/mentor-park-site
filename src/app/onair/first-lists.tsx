import "server-only";
import { cache, type ReactNode } from "react";
import extras from "../../../public/support/investor-extras.json";
import institutions from "../../../public/support/institutions.json";
import investors from "../../../public/support/investors.json";
import { spaceList } from "@/lib/support/spaces";
import { supportCatalog } from "@/lib/support/catalog-server";
import type { Institution } from "../support/institutions/institutions";
import { agencyPrograms } from "../support/investors/agencyPrograms";
import type { Extras, Firm } from "../support/investors/finder";
import { programOffers, serviceOffers, withIr, withSeats } from "../support/investors/offers";
import { seatsOf } from "../support/investors/seats";
import { kindName, kindOf, spaceKinds } from "../support/spaces/range";
import { firmFace, offerFace, spaceFace } from "./faces";
import { Card, Opened, Shelf, type Face } from "./Shelf";
import f from "./first.module.css";
import g from "./grants.module.css";
import { FirmText } from "./FirmText";
import { branches, firmId, firmRows, inBranch, spread, type FirmRow } from "./firm-rows";
import type { Query } from "./pages";
import { koreaMinute } from "../support/catalog";

/** 한 줄에 놓는 카드 수. 화면과 같다 */
const page = 12;
/** 주소로 바로 연 화면의 첫 목록 */
export type First = { investors?: ReactNode; spaces?: ReactNode };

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
/** 화면이 자료를 받기 전에 서버가 먼저 보내는 목록. 기다리는 사람과, 화면을 실행하지 않는 검색 로봇과 AI가 같은 내용을 읽는다 */
type One = { id: string; face: Face; inside?: ReactNode };
const Lines = ({ list }: { list: { id: string; name: string; by?: string; unit: string; count: number; items: One[] }[] }) => <div className={g.folds}>{list.filter(x => x.count).map(x => {
  const on = x.items.find(one => one.inside);
  return <Shelf key={x.id} id={x.id} name={x.name} by={x.by} count={x.count} unit={x.unit} chosen={on?.id} opened={on && <Opened title={on.face.title}>{on.inside}</Opened>}
    cards={x.items.map(one => ({ id: one.id, card: <Card key={one.id} id={one.id} on={one === on} {...one.face}/> }))}/>;
})}</div>;

async function investorList(opened?: FirmRow) {
  const { services, rows } = await investorBoard(), offers = { program: programOffers(rows), service: services };
  const firms = branches.map(b => rows.filter(r => inBranch(r.f, b.id))), spun = spread(firms, page), at = opened && branches.findIndex(b => inBranch(opened.f, b.id));
  const firmOne = (r: FirmRow): One => ({ id: firmId(r.f), face: firmFace(r) });
  const list = branches.map((b, i) => {
    if (b.id === "program" || b.id === "service") return { ...b, count: offers[b.id].length, items: offers[b.id].map((x): One => ({ id: x.id, face: offerFace(x, rows.find(r => r.f.id === x.firm?.id)) })) };
    const items = spun[i].items.slice(0, page).map(firmOne);
    return { ...b, count: firms[i].length, items: i === at ? [{ ...firmOne(opened!), inside: <FirmText row={opened!}/> }, ...items.filter(x => x.id !== firmId(opened!.f))] : items };
  });
  // 주소로 연 투자사가 있는 줄을 먼저 보인다
  const shown = new Set(list.flatMap(x => x.items.map(one => one.id))), groups = new Map<string, string[]>();
  for (const { f } of rows) if (!shown.has(firmId(f))) { const place = f.region || "지역 확인 전"; groups.set(place, [...groups.get(place) ?? [], f.name]); }
  return <>
    <Lines list={at === undefined ? list : [list[at], ...list.filter((_, i) => i !== at)]}/>
    <div className={f.rest}><h4>지역별 투자사</h4>{[...groups].sort((a, b) => b[1].length - a[1].length).map(([place, names]) => <p key={place}><b>{place} {names.length}곳</b> {names.join(", ")}</p>)}</div>
  </>;
}

async function spaceRows(region?: string): Promise<First["spaces"]> {
  // 처음 받을 때는 오래 걸릴 수 있다. 그때는 화면을 먼저 보내고 목록은 화면이 받는다
  const all = await Promise.race([spaceList(), new Promise<null>(done => setTimeout(done, 2500, null))]);
  if (!all?.length) return;
  const list = all.filter(b => !region || b.region === region).sort((a, b) => (b.open ?? 0) - (a.open ?? 0) || (b.count ?? 0) - (a.count ?? 0));
  return <Lines list={spaceKinds.map(id => {
    const items = list.filter(b => kindOf(b.category) === id).map((b): One => ({ id: String(b.id), face: { ...spaceFace(b), href: b.home || spaceFace(b).href } }));
    return { id, name: kindName[id], unit: "곳", count: items.length, items };
  })}/>;
}

/** 주소로 바로 연 화면의 첫 목록. 만들지 못하면 비워 두고, 화면이 예전처럼 스스로 받는다 */
export async function firstOf(query: Query): Promise<First> {
  if (query.tab !== "support") return {};
  try {
    if (query.group === "investors") return { investors: await investorList(await firmOf(query)) };
    if (query.group === "spaces") return { spaces: await spaceRows(typeof query.region === "string" ? query.region : undefined) };
  } catch { /* 첫 목록이 없어도 화면은 열려야 한다 */ }
  return {};
}
