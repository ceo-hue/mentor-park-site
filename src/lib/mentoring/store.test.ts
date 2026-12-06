import { describe, expect, it } from "vitest";
import { ifMissing, missingTable } from "./store";

describe("ifMissing: 표가 아직 없을 때만 빈 값으로", () => {
  const missing = new Error('Supabase 404: {"code":"PGRST205","message":"Could not find the table \'public.mentor_deals\' in the schema cache"}');
  const down = new Error("Supabase 503: upstream connect error");

  it("표가 없으면 fallback", async () => {
    expect(missingTable(missing)).toBe(true);
    await expect(Promise.reject(missing).catch(ifMissing([]))).resolves.toEqual([]);
  });

  it("연결 오류 등은 숨기지 않고 그대로 던진다", async () => {
    expect(missingTable(down)).toBe(false);
    await expect(Promise.reject(down).catch(ifMissing([]))).rejects.toThrow("503");
  });
});
