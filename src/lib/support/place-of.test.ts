import { describe, expect, it } from "vitest";
import programs from "../../../public/support/programs.json";
import { placeReader } from "./place-of";

const read = placeReader(programs, [{ name: "광진경제허브센터", region: "서울", district: "광진구" }, { name: "한국토지주택공사", region: "경남", district: "진주시" }]);
const at = (name: string, host: string, region: string) => { const s = read({ name, host, agency: "", region }); return s && s.region + " " + s.district; };

describe("공고의 시·군·구", () => {
  it("온전히 적힌 이름과 아는 기관, 줄여 쓴 시 이름을 읽는다", () => {
    expect(at("신규 입주기업 모집", "광진구청", "서울")).toBe("서울 광진구");
    expect(at("[강동구 청년해냄센터] 상시 컨설팅", "강동구 청년해냄센터", "전국")).toBe("서울 강동구");
    expect(at("청년푸드스토어 모집", "서울특별시 서대문구청", "전국")).toBe("서울 서대문구");
    expect(at("2027년 광진경제허브센터 입주기업", "위탁사", "서울")).toBe("서울 광진구");
    expect(at("신규 입주기업 모집", "안양산업진흥원", "경기")).toBe("경기 안양시");
    expect(at("입주기업 모집(천안소재)", "남서울대학교 창업보육센터", "충남")).toBe("충남 천안시");
    expect(at("입주기업 모집", "(재)창원산업진흥원", "경남")).toBe("경남 창원시");
    expect(at("판교제2테크노밸리 임대공급", "한국토지주택공사", "경기")).toBe("경기 성남시");
  });
  it("시·도와 시·군·구 말고는 아무것도 돌려주지 않는다", () => {
    expect(read({ name: "모집", host: "광진구청", agency: "", region: "서울" })).toEqual({ region: "서울", district: "광진구" });
    expect(read({ name: "모집", host: "안양산업진흥원", agency: "", region: "경기" })).toEqual({ region: "경기", district: "안양시" });
  });
  it("여러 곳을 뜻하거나 근거가 없으면 비워 둔다", () => {
    expect(at("중구 입주기업 모집", "중구청", "전국")).toBeUndefined();
    expect(at("창업 지원", "포항공과대학교", "전국")).toBeUndefined();
    expect(at("창업 지원", "제주창조경제혁신센터", "제주")).toBeUndefined();
    expect(at("성동구 공유오피스", "서울특별시", "전국")).toBe("서울 성동구");
    expect(at("안양시 · 성남시 공동 모집", "경기도", "경기")).toBeUndefined();
  });
});
