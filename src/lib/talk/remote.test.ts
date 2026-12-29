import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { inspect, removeFiles, show, uploadUrl } from "./files";
import { NameTakenError, talkStore } from "./store";

/** 운영에서 Supabase에 보내는 요청의 모양 (실제로 보내지는 않는다) */
const sent: { url: string; method: string; body?: string; headers: Record<string, string> }[] = [];
let answer: () => Response;
beforeEach(() => {
  sent.length = 0;
  vi.stubEnv("SUPABASE_URL", "https://db.test"); vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_x");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => { sent.push({ url, method: init.method ?? "GET", body: init.body as string, headers: init.headers as Record<string, string> }); return answer(); });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("커뮤니티 저장 (Supabase)", () => {
  it("검색어의 기호는 조건으로 새지 않는다", async () => {
    answer = () => Response.json([]);
    await talkStore()!.posts({ words: "강남,status.eq.hidden) *" });
    expect(decodeURIComponent(sent[0].url)).toBe("https://db.test/rest/v1/talk_list?select=*&order=created_at.desc&limit=100&status=eq.public&words=ilike.*강남*&words=ilike.*status*&words=ilike.*eq*&words=ilike.*hidden*");
  });
  it("겹친 별명은 따로 알린다", async () => {
    answer = () => new Response('duplicate key value violates unique constraint "talk_people_name"', { status: 409 });
    await expect(talkStore()!.saveName("o", "이름")).rejects.toBeInstanceOf(NameTakenError);
  });
  it("영상은 브라우저가 바로 올릴 주소를 받고, 볼 때는 짧게 쓰는 주소로 보낸다", async () => {
    answer = () => Response.json({ url: "/object/upload/sign/talk/abc?token=t" });
    expect(await uploadUrl("abc")).toBe("https://db.test/storage/v1/object/upload/sign/talk/abc?token=t");
    answer = () => Response.json({ signedURL: "/object/sign/talk/abc?token=s" });
    const res = await show({ id: "abc", owner: "o", post: "p", mime: "video/mp4", size: 1, ready: true, created_at: "" }, null);
    expect([res.status, res.headers.get("location")]).toEqual([302, "https://db.test/storage/v1/object/sign/talk/abc?token=s"]);
  });
  it("올라온 파일은 앞부분만 읽어 크기와 형식을 본다", async () => {
    answer = () => new Response(new Uint8Array([255, 216, 255]), { status: 206, headers: { "Content-Range": "bytes 0-31/9000" } });
    expect(await inspect("abc")).toMatchObject({ size: 9000 });
    expect(sent[0].headers.Range).toBe("bytes=0-31");
  });
  it("내용을 지우지 못하면 기록을 남긴다", async () => {
    answer = () => new Response("", { status: 500 });
    await expect(removeFiles(talkStore()!, ["abc"])).rejects.toThrow();
    expect(sent.filter(s => s.url.includes("/rest/"))).toHaveLength(0);
  });
});
