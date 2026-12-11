import { describe, expect, it } from "vitest";
import { verifiedMime } from "./upload";

describe("verifiedMime", () => {
  it("마크다운 글자 파일은 내려받기 형식으로 받는다", () => {
    expect(verifiedMime("IR 가이드.md", Buffer.from("# 제목\n\n- 항목", "utf8"))).toBe("application/octet-stream");
    expect(verifiedMime("notes.MARKDOWN", Buffer.from("text", "utf8"))).toBe("application/octet-stream");
  });
  it("글자가 아닌 파일에 .md를 붙이면 받지 않는다", () => {
    expect(verifiedMime("x.md", Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x01]))).toBeNull();
    expect(verifiedMime("x.md", Buffer.from([0xff, 0xfe, 0xfd]))).toBeNull();
  });
  it("PDF는 그대로", () => {
    expect(verifiedMime("a.pdf", Buffer.from("%PDF-1.7"))).toBe("application/pdf");
    expect(verifiedMime("a.md", Buffer.from("%PDF-1.7"))).toBe("application/octet-stream");
    expect(verifiedMime("a.txt", Buffer.from("hello"))).toBeNull();
  });
});
