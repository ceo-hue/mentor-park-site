import { describe, expect, it } from "vitest";
import { programManagers } from "./program";

const key = () => "k-new";
const r = (email: string, name = "담당", extra: { org?: string; title?: string } = {}) => ({ name, email, at: "2026-12-01T00:00:00Z", ...extra });

describe("programManagers", () => {
  it("adds invited reporters to a linked mentoring", () => {
    const out = programManagers({ id: "p1", managers: [] }, "fest", true, [r("a@x.kr", "김", { org: "구청" })], key);
    expect(out).toEqual([{ name: "김", email: "a@x.kr", org: "구청", key: "k-new", program: "fest" }]);
  });

  it("keeps managers the mentor added and does not duplicate them", () => {
    const mine = { name: "이", email: "A@x.kr", key: "k1" };
    const out = programManagers({ id: "p1", managers: [mine] }, "fest", true, [r("a@x.kr")], key);
    expect(out).toBeNull();
  });

  it("removes program managers when the mentoring is unlinked or the reporter removed", () => {
    const via = { name: "김", email: "a@x.kr", key: "k1", program: "fest" };
    const other = { name: "박", email: "b@x.kr", key: "k2" };
    expect(programManagers({ id: "p1", managers: [via, other] }, "fest", false, [r("a@x.kr")], key)).toEqual([other]);
    expect(programManagers({ id: "p1", managers: [via, other] }, "fest", true, [], key)).toEqual([other]);
  });

  it("leaves another program's invite alone and updates name changes in place", () => {
    const fest = { name: "김", email: "a@x.kr", key: "k1", program: "fest" };
    const camp = { name: "최", email: "c@x.kr", key: "k3", program: "camp" };
    const out = programManagers({ id: "p1", managers: [fest, camp] }, "fest", true, [r("a@x.kr", "김민", { title: "주무관" })], key);
    expect(out).toEqual([{ name: "김민", email: "a@x.kr", key: "k1", program: "fest", title: "주무관" }, camp]);
  });
});
