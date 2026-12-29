import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const at = vi.hoisted(() => ({ email: "", role: "company" }));
const folder = mkdtempSync(path.join(tmpdir(), "talk-"));
vi.spyOn(process, "cwd").mockReturnValue(folder);
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: () => undefined }));
vi.mock("@/lib/mentoring/auth", () => ({ siteAdminAccess: async () => at.role === "admin" }));
vi.mock("@/lib/mentoring/member", () => ({ memberSession: async () => at.email ? { member: { role: at.role, name: "가입 이름", home: "/" }, identity: "company:" + at.email, email: at.email } : null }));

const { GET, POST } = await import("./route");
const files = await import("./files/route");
const file = await import("./files/[id]/route");
const { talkStore } = await import("@/lib/talk/store");
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const site = "https://example.test", url = site + "/mentoring/me/talk";
const headers = { "Content-Type": "application/json", origin: site, host: "example.test" };
const as = (email: string, role = "company") => { at.email = email; at.role = role; };
const call = async (body: unknown, handler = POST, extra = {}) => { const r = await handler(new Request(url, { method: "POST", headers: { ...headers, ...extra }, body: JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
const read = async (query = "") => { const r = await GET(new Request(url + query)); return { status: r.status, ...(await r.json()) }; };
const post = async (extra = {}) => (await call({ action: "write", board: 0, title: "제목", body: "내용", ...extra })).post.id as string;
const JPEG = Buffer.from("ffd8ffe000104a46494600010100", "hex");
const params = (id: string) => ({ params: Promise.resolve({ id }) });
async function upload(bytes: Buffer = JPEG, mime = "image/jpeg") {
  const { id } = await call({ mime, size: bytes.length }, files.POST);
  await file.PUT(new Request(url, { method: "PUT", headers, body: new Uint8Array(bytes), duplex: "half" } as RequestInit), params(id));
  return { id, done: await call({ done: id }, files.POST) };
}
const see = async (id: string, range?: string) => file.GET(new Request(url, { headers: range ? { range } : {} }), params(id));

beforeEach(() => as("a@example.test"));

describe("커뮤니티 저장", () => {
  it("올린 글은 누구나 읽고, 누가 썼는지는 나가지 않는다", async () => {
    const id = await post({ title: "첫 글", name: "공방" });
    as("");
    const list = await read(), mine = list.posts.find((p: { id: string }) => p.id === id);
    expect(mine).toMatchObject({ title: "첫 글", by: "공방", same: 0, count: 0 });
    expect(JSON.stringify(list)).not.toMatch(/a@example|owner|가입 이름/);
    expect(mine.me).toBeUndefined();
    expect((await read("?q=" + encodeURIComponent("첫 글"))).posts).toHaveLength(1);
  });
  it("로그인하지 않았거나 다른 사이트에서 온 요청은 받지 않는다", async () => {
    expect((await call({ action: "write", board: 0, title: "가", body: "나" }, POST, { origin: "https://evil.test" })).status).toBe(403);
    as("");
    expect((await call({ action: "write", board: 0, title: "가", body: "나" })).status).toBe(401);
    expect((await call({ mime: "image/jpeg", size: 10 }, files.POST)).status).toBe(401);
  });
  it("남의 글은 고치거나 지울 수 없다", async () => {
    const id = await post();
    as("b@example.test");
    expect((await call({ action: "write", id, board: 1, title: "바꿈", body: "바꿈" })).status).toBe(404);
    expect((await call({ action: "remove", post: id })).status).toBe(404);
    as("a@example.test");
    expect((await call({ action: "write", id, board: 1, title: "바꿈", body: "바꿈" })).post).toMatchObject({ id, title: "바꿈", edited: true });
    expect((await call({ action: "remove", post: id })).status).toBe(200);
    expect((await read("?post=" + id)).status).toBe(404);
  });
  it("답과 답글, 공감을 남기고 답글이 달린 답은 자리만 남긴다", async () => {
    const id = await post();
    as("b@example.test");
    const first = (await call({ action: "reply", post: id, text: "답" })).reply;
    await call({ action: "like", post: id, on: true }); await call({ action: "like", post: id, on: true });
    as("a@example.test");
    expect((await call({ action: "like", post: id, on: true })).status).toBe(403);
    expect((await call({ action: "reply", post: id, text: "고맙습니다", to: first.id })).reply).toMatchObject({ to: first.id, op: true, me: true });
    expect((await call({ action: "unreply", id: first.id })).status).toBe(404);
    as("b@example.test");
    expect((await call({ action: "unreply", id: first.id })).status).toBe(200);
    const after = await read("?post=" + id);
    expect(after.post).toMatchObject({ same: 1, count: 1, liked: true });
    expect(after.replies[0]).toMatchObject({ gone: true, text: "" });
    expect((await read("?mine=1")).posts).toHaveLength(0);
  });
  it("별명은 한 계정만 쓰고, 멘토처럼 보이는 이름은 막는다", async () => {
    await post({ name: "질문노트" });
    as("b@example.test");
    expect(await call({ action: "write", board: 0, title: "가", body: "나", name: "질문노트" })).toMatchObject({ status: 409, error: "name" });
    expect(await call({ action: "write", board: 0, title: "가", body: "나", name: "멘토 김" })).toMatchObject({ error: "reserved" });
    as("m@example.test", "mentor");
    expect((await call({ action: "write", board: 0, title: "가", body: "나" })).post).toMatchObject({ by: "", role: "mentor" });
  });
  it("익명으로 쓴 글을 고쳐도 별명이 붙지 않는다", async () => {
    const id = await post();
    await post({ name: "나중별명" });
    expect((await call({ action: "write", id, board: 0, title: "바꿈", body: "나", name: "나중별명" })).post).toMatchObject({ title: "바꿈", by: "" });
  });
  it("세 계정이 신고하면 숨기고, 쓴 사람에게만 보인다", async () => {
    const id = await post();
    expect((await call({ action: "report", post: id })).status).toBe(403);
    for (const who of ["b", "b", "c"]) { as(who + "@example.test"); expect((await call({ action: "report", post: id })).hidden).toBe(false); }
    as("d@example.test");
    expect((await call({ action: "report", post: id })).hidden).toBe(true);
    expect((await read("?post=" + id)).status).toBe(404);
    expect((await call({ action: "reply", post: id, text: "답" })).status).toBe(404);
    as("a@example.test");
    expect((await read("?post=" + id)).post.hidden).toBe(true);
    expect((await call({ action: "write", id, board: 0, title: "가", body: "나" })).status).toBe(404);
  });
});

describe("사진과 영상", () => {
  it("올린 사진을 글에 붙이고, 글을 지우면 함께 지운다", async () => {
    const { id } = await upload();
    as("b@example.test");
    expect((await see(id)).status).toBe(404);
    expect(await call({ action: "write", board: 0, title: "가", body: "나", media: [{ id, kind: "image", w: 1, h: 1 }] })).toMatchObject({ status: 409, error: "file" });
    as("a@example.test");
    const p = await post({ media: [{ id, kind: "image", w: 4, h: 3 }] });
    as("");
    const seen = await see(id);
    expect(seen.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await seen.arrayBuffer())).toEqual(JPEG);
    const part = await see(id, "bytes=2-5");
    expect([part.status, part.headers.get("content-range")]).toEqual([206, "bytes 2-5/14"]);
    as("a@example.test");
    await call({ action: "remove", post: p });
    expect((await see(id)).status).toBe(404);
    expect(await talkStore()!.file(id)).toBeNull();
  });
  it("숨긴 글의 사진은 올린 사람과 사이트 관리자만 본다", async () => {
    const { id } = await upload(), p = await post({ media: [{ id, kind: "image" }] });
    await talkStore()!.setPostStatus(p, "hidden");
    expect((await see(id)).status).toBe(200);
    as("b@example.test"); expect((await see(id)).status).toBe(404);
    as("z@example.test", "admin"); expect((await see(id)).status).toBe(200);
  });
  it("내용이 다른 파일, 너무 큰 파일은 받지 않는다", async () => {
    const fake = await upload(Buffer.from("<html><script>alert(1)</script>"));
    expect(fake.done).toMatchObject({ status: 415, error: "type" });
    expect((await call({ mime: "text/html", size: 10 }, files.POST)).status).toBe(415);
    expect((await call({ mime: "video/mp4", size: 51 * 1024 * 1024 }, files.POST)).status).toBe(413);
  });
  it("고치면서 뺀 사진은 지운다", async () => {
    const one = await upload(), two = await upload();
    const id = await post({ media: [{ id: one.id, kind: "image" }] });
    await call({ action: "write", id, board: 0, title: "가", body: "나", media: [{ id: two.id, kind: "image" }] });
    expect(await talkStore()!.file(one.id)).toBeNull();
    expect((await talkStore()!.file(two.id))?.post).toBe(id);
  });
});
