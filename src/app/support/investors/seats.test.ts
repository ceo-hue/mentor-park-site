import { expect, it } from "vitest";
import institutions from "../../../../public/support/institutions.json";
import investors from "../../../../public/support/investors.json";
import type { Institution } from "../institutions/institutions";
import { districtAt } from "../korea";
import type { Firm } from "./finder";
import { pinsOf, seatOf, withSeats, type Offer } from "./offers";
import { seatsOf } from "./seats";

const firms = investors.firms as unknown as Firm[], seats = seatsOf(firms, institutions.institutions as Institution[]);

it("기관 자료에 있는 투자사는 시·군·구까지 안다", () => {
  expect(seats["대구창조경제혁신센터"]).toBe("북구");
  expect(seats["부산창조경제혁신센터"]).toBe("해운대구");
  // 이름이 비슷한 다른 곳에 잇지 않는다
  expect(seats["디지털헬스케어파트너스"]).toBeUndefined();
  for (const f of firms) if (seats[f.name]) expect(districtAt(f.region!, seats[f.name]), f.name).toBeTruthy();
});

it("지도에는 자리를 아는 만큼만 올린다", () => {
  const [a, b] = withSeats(firms.filter(f => ["대구창조경제혁신센터", "프라이머"].includes(f.name)), seats).sort((x, y) => x.name.localeCompare(y.name, "ko"));
  expect(seatOf(a)).toEqual({ region: "대구", district: "북구" });
  expect(seatOf(b)).toEqual({ region: "서울", district: "" });
  const offer = (firm?: Firm) => ({ id: "x", title: "t", firm }) as Offer;
  expect(pinsOf([offer(a), offer(), offer(b)]).map(p => [p.region, p.district])).toEqual([["대구", "북구"], ["서울", ""]]);
});
