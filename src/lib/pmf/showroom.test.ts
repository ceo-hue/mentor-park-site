import { describe, expect, it } from "vitest";
import { publicPost, readPost, readResponse, sortPosts, summarize, type ShowPost } from "./showroom";

const full = { title: "예약 비서", tagline: "노쇼를 줄여요", who: "1인 원장님", when: "시술 중 문의", how: "빈 시간을 안내해요", stage: "idea" };

describe("readPost", () => {
  it("accepts a filled page and trims text", () => {
    const r = readPost({ ...full, title: "  예약\n비서  ", price: "월 9,900원" });
    expect(r.ok && r.fields.title).toBe("예약 비서");
    expect(r.ok && r.fields.price).toBe("월 9,900원");
  });
  it("names the first missing field", () => {
    expect(readPost({ ...full, who: " " })).toEqual({ ok: false, missing: "who" });
    expect(readPost({ ...full, stage: "unicorn" })).toEqual({ ok: false, missing: "stage" });
  });
  it("caps lengths", () => {
    const r = readPost({ ...full, title: "가".repeat(200) });
    expect(r.ok && r.fields.title.length).toBe(40);
  });
});

describe("readResponse", () => {
  it("needs both choices", () => {
    expect(readResponse({ met: "often", switch: "buy", now: " 수첩 " })).toEqual({ met: "often", switch: "buy", now: "수첩" });
    expect(readResponse({ met: "often" })).toBeNull();
    expect(readResponse({ met: "always", switch: "buy" })).toBeNull();
  });
});

describe("summarize", () => {
  it("scores resonance and finds the weakest question", () => {
    const s = summarize([
      { met: "often", switch: "buy", now: "수첩" },
      { met: "often", switch: "no", now: "" },
      { met: "sometimes", switch: "maybe", now: "네이버" },
    ]);
    expect(s.responses).toBe(3);
    expect(s.resonance).toBe(Math.round(((1 + 0 + 0.3) / 3) * 100));
    expect(s.told).toBe(2);
    expect(s.weakest).toBe(3);
  });
  it("waits for three answers before naming a weak spot", () => {
    expect(summarize([{ met: "never", switch: "no", now: "" }]).weakest).toBeNull();
  });
});

describe("publicPost", () => {
  it("drops the owner key and counts only the current version", () => {
    const post = { id: "p1", owner: "secret", version: 2, created_at: "2026-12-18" } as ShowPost;
    const out = publicPost(post, [
      { post: "p1", owner: "a", version: 1, met: "often", switch: "buy", now: "", created_at: "" },
      { post: "p1", owner: "b", version: 2, met: "often", switch: "buy", now: "", created_at: "" },
    ]);
    expect("owner" in out).toBe(false);
    expect(out.summary.responses).toBe(1);
  });
});

describe("sortPosts", () => {
  it("orders by resonance or by fewest answers", () => {
    const mk = (id: string, created_at: string, resonance: number, responses: number) =>
      ({ id, created_at, summary: { resonance, responses } as never });
    const list = [mk("a", "2026-12-01", 80, 9), mk("b", "2026-12-03", 20, 1), mk("c", "2026-12-02", 50, 4)];
    expect(sortPosts(list, "new").map(p => p.id)).toEqual(["b", "c", "a"]);
    expect(sortPosts(list, "resonance").map(p => p.id)).toEqual(["a", "c", "b"]);
    expect(sortPosts(list, "needs").map(p => p.id)).toEqual(["b", "c", "a"]);
  });
});
