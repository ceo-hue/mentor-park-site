import { describe, expect, it } from "vitest";
import { imageMime } from "./poster";

describe("imageMime", () => {
  it("knows JPG, PNG and WEBP by their first bytes", () => {
    expect(imageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0]))).toBe("image/jpeg");
    expect(imageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("image/png");
    expect(imageMime(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
  });
  it("refuses anything else", () => {
    expect(imageMime(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(imageMime(new Uint8Array([]))).toBeNull();
  });
});
