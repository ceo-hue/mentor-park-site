import { describe, expect, it } from "vitest";
import { nameTaken, readPost, sniff, split, webUrl, youtubeId } from "./talk";

const id = "abcdefghijklmnop";
describe("커뮤니티 글", () => {
  it("유튜브 주소의 여러 모양에서 영상 번호를 찾는다", () => {
    for (const url of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3", "https://youtu.be/dQw4w9WgXcQ?si=x", "https://m.youtube.com/shorts/dQw4w9WgXcQ", "https://youtube.com/live/dQw4w9WgXcQ"]) expect(youtubeId(url)).toBe("dQw4w9WgXcQ");
    for (const url of ["https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/@name", "https://youtu.be/short", "글"]) expect(youtubeId(url)).toBeNull();
  });
  it("웹 주소만 받는다", () => {
    expect(webUrl("onairplanet.com/about")).toBe("https://onairplanet.com/about");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "file:///c:/a", "https://a:b@site.kr", "http://localhost/x", "http://127.0.0.1", "두 단어", "", null]) expect(webUrl(bad)).toBeNull();
  });
  it("본문의 주소를 나누고 끝의 마침표는 글로 둔다", () => {
    expect(split("여기 https://site.kr/a. 끝")).toEqual([{ text: "여기 " }, { text: "https://site.kr/a", url: "https://site.kr/a" }, { text: ". 끝" }]);
  });
  it("글을 확인하고 본문의 유튜브 주소를 영상으로 붙인다", () => {
    const post = readPost({ board: 0, title: " 제목\u202e ", body: "보세요 https://youtu.be/dQw4w9WgXcQ", links: [{ url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }, { url: "javascript:1" }], media: [{ id, kind: "image", w: 10, h: 5, extra: 1 }] });
    expect(post).toMatchObject({ title: "제목", media: [{ id, kind: "image", w: 10, h: 5 }], links: [{ yt: "dQw4w9WgXcQ" }] });
    expect(post!.links).toHaveLength(1);
    expect(readPost({ board: 0, title: "제목" })).toBeNull();
    expect(readPost({ board: 9, title: "제목", body: "내용" })).toBeNull();
    expect(readPost({ board: 0, title: "제목", body: "", media: [{ id: "../x", kind: "image" }] })).toBeNull();
    expect(readPost({ board: 0, title: "제목", media: ["a", "b", "c"].map(x => ({ id: id + x, kind: "video" })) })).toBeNull();
  });
  it("파일은 머리를 보고 형식을 정한다", () => {
    const bytes = (s: string) => Uint8Array.from(s, c => c.charCodeAt(0));
    expect(sniff(bytes("\xff\xd8\xff\xe0aaaaaaaaaa"))).toBe("image/jpeg");
    expect(sniff(bytes("\0\0\0\x18ftypmp42aaaa"))).toBe("video/mp4");
    expect(sniff(bytes("\0\0\0\x14ftypqt  aaaa"))).toBe("video/quicktime");
    expect(sniff(bytes("\0\0\0\x14ftypheicaaaa"))).toBeNull();
    expect(sniff(bytes("<html><script>"))).toBeNull();
  });
  it("멘토나 운영자로 보이는 별명을 막는다", () => {
    for (const n of ["멘 토", "운영_자", "ON-AIR", "관리자1"]) expect(nameTaken(n)).toBe(true);
    expect(nameTaken("퇴근후공방")).toBe(false);
  });
});
